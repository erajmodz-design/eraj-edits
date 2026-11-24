/* Transform properties and keyframes for clips and layers.
   Clips keep their transform in clip.tf; layers keep x/y/scale|size/rotation/opacity on themselves.
   item.kf = { prop: [{ t, v }] } with t in seconds from the item's start; values ease in-out between keys. */

export const isClipItem = (item) => !!item && item.mediaId && !("start" in item) && item.type === undefined;

/** Which field holds the size: text layers use `size`, everything else `scale`. */
export const scaleKey = (item) => (item.type === "text" ? "size" : "scale");
export const PROPS = (item) => ["x", "y", scaleKey(item), "rotation", "opacity"];

const holder = (item) => {
  if (isClipItem(item)) {
    item.tf ??= { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };
    return item.tf;
  }
  return item;
};

const DEFAULTS = { x: 0.5, y: 0.5, scale: 1, size: 0.1, rotation: 0, opacity: 1 };
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

function interp(keys, t) {
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.t && t <= b.t) return a.v + (b.v - a.v) * ease((t - a.t) / (b.t - a.t || 1));
  }
  return last.v;
}

/** Value of `prop` at `local` seconds into the item, with keyframes applied. */
export function getProp(item, prop, local) {
  const keys = item.kf?.[prop];
  if (keys?.length) return interp(keys, local);
  const v = holder(item)[prop];
  return v ?? DEFAULTS[prop];
}

/** All transform values at `local` seconds. */
export function transformAt(item, local) {
  const out = {};
  for (const p of PROPS(item)) out[p] = getProp(item, p, local);
  return out;
}

/** A layer copy with keyframed values baked in, for drawing and hit-testing. */
export function layerAt(l, local) {
  if (!l.kf) return l;
  return { ...l, ...transformAt(l, local) };
}

const near = (a, b, fps) => Math.abs(a - b) < 0.5 / fps;

/**
 * Sets `prop` at `local`. If the property is keyframed (or `forceKey`), the key at this time is created
 * or updated; otherwise the plain value changes.
 */
export function setProp(item, prop, value, local, fps, forceKey = false) {
  const keys = item.kf?.[prop];
  if (keys?.length || forceKey) {
    item.kf ??= {};
    const list = (item.kf[prop] ??= []);
    const k = list.find((x) => near(x.t, local, fps));
    if (k) k.v = value;
    else { list.push({ t: local, v: value }); list.sort((a, b) => a.t - b.t); }
  } else holder(item)[prop] = value;
}

/** Times (local) of all keyframes of an item, merged. */
export function keyTimes(item, fps) {
  const out = [];
  for (const list of Object.values(item.kf || {}))
    for (const k of list) if (!out.some((t) => near(t, k.t, fps))) out.push(k.t);
  return out.sort((a, b) => a - b);
}

export const hasKeyAt = (item, local, fps) => keyTimes(item, fps).some((t) => near(t, local, fps));

/** ◆ button: adds a key for every transform property at `local`, or removes them if there is one. */
export function toggleKey(item, local, fps) {
  if (hasKeyAt(item, local, fps)) {
    for (const p of Object.keys(item.kf)) {
      item.kf[p] = item.kf[p].filter((k) => !near(k.t, local, fps));
      if (!item.kf[p].length) {
        delete item.kf[p];
      }
    }
    if (!Object.keys(item.kf).length) delete item.kf;
    return false;
  }
  for (const p of PROPS(item)) setProp(item, p, getProp(item, p, local), local, fps, true);
  return true;
}

/** Resets transform (and removes keyframes) to defaults. */
export function resetTransform(item) {
  delete item.kf;
  if (isClipItem(item)) item.tf = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };
  else { item.x = 0.5; item.y = 0.5; item.rotation = 0; item.opacity = 1; }
}
