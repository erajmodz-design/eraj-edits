/* Timeline maths and frame drawing, shared by the live preview and the export renderer. */

export const MIN_CLIP = 0.1; // seconds

export const clipLength = (c) => (c.kind === "video" ? c.out - c.in : c.duration);

/** Start time of every clip and the total duration. */
export function layout(clips) {
  const starts = [];
  let t = 0;
  for (const c of clips) { starts.push(t); t += clipLength(c); }
  return { starts, total: t };
}

/** Which clip plays at time t; `local` is seconds since the clip's start on the timeline. */
export function locate(clips, t) {
  const { starts, total } = layout(clips);
  if (!clips.length) return null;
  if (t >= total) {
    const i = clips.length - 1;
    return { clip: clips[i], index: i, start: starts[i], local: clipLength(clips[i]) };
  }
  for (let i = clips.length - 1; i >= 0; i--)
    if (t >= starts[i]) return { clip: clips[i], index: i, start: starts[i], local: t - starts[i] };
  return { clip: clips[0], index: 0, start: 0, local: 0 };
}

/** Draws a source (video, image, canvas) into a W×H frame: "cover" fills the frame, "contain" shows the whole picture. */
export function drawFit(ctx, src, sw, sh, W, H, fit) {
  if (!sw || !sh) return;
  const s = fit === "contain" ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
  const w = sw * s, h = sh * s;
  ctx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
}

export function fmtTime(t, fps) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const f = Math.floor((t - Math.floor(t)) * fps + 1e-6);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(f).padStart(2, "0")}`;
}

/** Length of the whole edit: the main track or the last layer, whichever ends later. */
export function projectDuration(p) {
  let end = layout(p.clips || []).total;
  for (const l of p.layers || []) end = Math.max(end, l.start + l.duration);
  return end;
}

/**
 * Every object on its own row (owner's correction 6, like Alight Motion): old projects kept video/photo in one
 * sequence `clips`; they become full-frame media layers at the bottom, starting where they played. Returns true if changed.
 */
export function migrateClips(p) {
  if (!p.clips?.length) return false;
  const { starts } = layout(p.clips);
  const rows = p.clips.map((c, i) => {
    const { tf = {}, out, ...rest } = c;
    return {
      ...rest, ...tf, type: "media", start: starts[i], duration: clipLength(c), in: c.kind === "video" ? c.in || 0 : 0,
      srcDuration: c.srcDuration || 0, fit: c.fit || "contain", w: c.w || c.width, h: c.h || c.height,
      x: tf.x ?? 0.5, y: tf.y ?? 0.5, scale: tf.scale ?? 1, rotation: tf.rotation ?? 0, opacity: tf.opacity ?? 1,
    };
  });
  p.layers = [...rows, ...(p.layers || [])];
  p.clips = [];
  return true;
}
