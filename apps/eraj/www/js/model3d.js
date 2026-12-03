/* 3D-модель (owner 2026-12-03: "для 3D фигурки — настоящий Blender"): a .glb / .vrm file from the phone becomes a layer.
 * The model's own skeleton is posed in the Кости screen: every part has 3 turns (keys "b3.<part>.x|y|z", degrees,
 * on top of the file's rest pose or of a built-in motion), a camera (keys "cam.yaw|pitch|zoom") and VRM hair/skirt
 * physics (spring bones, simulated over the last second each frame, so the export matches the preview).
 * Rendered by three.js into a square canvas and placed like the other 3D objects. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { getProp } from "./keyframes.js";
import { getMedia } from "./media.js";

/* parts: [id, chip name, VRM bone(s), Mixamo/other name pattern, pad = [vertical axis, horizontal axis]] */
const FINGERS = (s) => ["Thumb", "Index", "Middle", "Ring", "Little"].flatMap((f) => ["Proximal", "Intermediate", "Distal"].map((k) => `${s}${f}${k}`));
export const PARTS3 = [
  ["hips", "Таз", ["hips"], /hips$/i, ["x", "y"]],
  ["spine", "Живот", ["spine"], /spine$/i, ["x", "y"]],
  ["chest", "Грудь", ["chest", "upperChest"], /spine1$|chest$/i, ["x", "y"]],
  ["neck", "Шея", ["neck"], /neck$/i, ["x", "y"]],
  ["head", "Голова", ["head"], /head$/i, ["x", "y"]],
  ["lUpperArm", "Плечо Л", ["leftUpperArm"], /left_?(upper_?)?arm$/i, ["z", "y"]],
  ["lLowerArm", "Локоть Л", ["leftLowerArm"], /left_?(fore|lower)_?arm$/i, ["z", "y"]],
  ["lHand", "Кисть Л", ["leftHand"], /left_?hand$/i, ["z", "y"]],
  ["lFingers", "Пальцы Л", FINGERS("left"), /lefthand(thumb|index|middle|ring|pinky)\d$/i, ["z", "y"]],
  ["rUpperArm", "Плечо П", ["rightUpperArm"], /right_?(upper_?)?arm$/i, ["z", "y"]],
  ["rLowerArm", "Локоть П", ["rightLowerArm"], /right_?(fore|lower)_?arm$/i, ["z", "y"]],
  ["rHand", "Кисть П", ["rightHand"], /right_?hand$/i, ["z", "y"]],
  ["rFingers", "Пальцы П", FINGERS("right"), /righthand(thumb|index|middle|ring|pinky)\d$/i, ["z", "y"]],
  ["lUpperLeg", "Бедро Л", ["leftUpperLeg"], /left_?(up_?leg|upper_?leg|thigh)$/i, ["x", "z"]],
  ["lLowerLeg", "Колено Л", ["leftLowerLeg"], /left_?(leg|lower_?leg|calf|shin)$/i, ["x", "z"]],
  ["lFoot", "Стопа Л", ["leftFoot"], /left_?foot$/i, ["x", "z"]],
  ["rUpperLeg", "Бедро П", ["rightUpperLeg"], /right_?(up_?leg|upper_?leg|thigh)$/i, ["x", "z"]],
  ["rLowerLeg", "Колено П", ["rightLowerLeg"], /right_?(leg|lower_?leg|calf|shin)$/i, ["x", "z"]],
  ["rFoot", "Стопа П", ["rightFoot"], /right_?foot$/i, ["x", "z"]],
];
/** Body part of a bone from its name: Mixamo, Blender (Arm.L), 3ds Max (Bip001 L UpperArm), Unity, Meshy, Tripo and others. */
export function partOfName(name) {
  let n = String(name || "").toLowerCase().replace(/^.*mixamorig\d*:?/, "").replace(/^(def|org|mch|j_bip|bip\d*|bone|cc_base|rig|valvebiped\.bip01)[_ .:-]+/g, "").replace(/[\s.:-]+/g, "_");
  if (/(^|_)(end|nub|null|twist|roll|ik|pole|target|ctrl|helper)(_|\d|$)|_end$|end$/.test(n)) return null;
  let side = "";
  if (/left/.test(n) || /(^|_)l(_|\d|$)/.test(n)) side = "l";
  else if (/right/.test(n) || /(^|_)r(_|\d|$)/.test(n)) side = "r";
  n = n.replace(/left|right/g, "").replace(/(^|_)[lr](?=_|\d|$)/g, "$1").replace(/_+/g, "_").replace(/^_|_$/g, "");
  const S = (base) => (side ? side + base : null);
  if (/thumb|index|middle|ring|pinky|little|finger/.test(n)) return S("Fingers");
  if (/toe|clavicle|collar|shoulder|eye|jaw|tongue|teeth|breast|hair|skirt|tail/.test(n)) return null;
  if (/hand|wrist|palm/.test(n)) return S("Hand");
  if (/forearm|lower_?arm|low_?arm|elbow/.test(n)) return S("LowerArm");
  if (/upper_?arm|up_?arm|(^|_)arm\d?$/.test(n)) return S("UpperArm");
  if (/foot|ankle/.test(n)) return S("Foot");
  if (/thigh|upper_?leg|up_?leg/.test(n)) return S("UpperLeg");
  if (/calf|shin|knee|lower_?leg|low_?leg|(^|_)leg\d?$/.test(n)) return S("LowerLeg");
  if (side) return null;
  if (/head/.test(n)) return "head";
  if (/neck/.test(n)) return "neck";
  if (/upper_?chest|chest|spine_?0?[2-9]|spine_?1$|torso/.test(n)) return "chest";
  if (/spine|abdomen|waist|belly/.test(n)) return "spine";
  if (/hips|pelvis|(^|_)hip$/.test(n)) return "hips";
  return null;
}
export const AXES = [["x", "Наклон"], ["y", "Поворот"], ["z", "Крен"]];

const cache = new Map();   // mediaId -> { ready, err, root, vrm, parts: { id: [bones] }, rest: Map(bone -> quaternion), clips, mixer, box }
let onReady = () => {};
export const onModelReady = (fn) => { onReady = fn; };
export const modelInfo = (id) => cache.get(id);

/** Loads (once) the model stored as media `id`. */
export function loadModel(id) {
  let m = cache.get(id);
  if (m) return m.promise;
  m = { ready: false };
  cache.set(id, m);
  m.promise = (async () => {
    try {
      const blob = await getMedia(id);
      if (!blob) throw new Error("нет файла");
      const loader = new GLTFLoader();
      loader.register((p) => new VRMLoaderPlugin(p));
      const gltf = await loader.parseAsync(await blob.arrayBuffer(), "");
      const vrm = gltf.userData.vrm || null;
      if (vrm) { VRMUtils.removeUnnecessaryVertices?.(gltf.scene); VRMUtils.rotateVRM0(vrm); }
      const root = vrm ? vrm.scene : gltf.scene;
      root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const all = [];
      root.traverse((o) => { if (o.isBone || o.type === "Bone") all.push(o); });
      const parts = {};
      if (vrm) for (const [pid, , vrmNames] of PARTS3) {
        const bones = vrmNames.map((n) => vrm.humanoid.getNormalizedBoneNode(n)).filter(Boolean);
        if (bones.length) parts[pid] = bones;
      }
      if (!vrm || Object.keys(parts).length < 3) {   // any other skeleton: guess each part from the bone's name (owner 2026-12-03)
        for (const k of Object.keys(parts)) delete parts[k];
        for (const b of all) { const pid = partOfName(b.name); if (pid && (!parts[pid] || /Fingers$/.test(pid))) (parts[pid] ??= []).push(b); }
      }
      let list = PARTS3.filter(([id]) => parts[id]);
      if (list.length < 3 && all.length) {   // names we do not know: offer the file's own bones by their names
        for (const k of Object.keys(parts)) delete parts[k];
        list = all.filter((b) => !/(_end|end|nub|null)$/i.test(b.name)).slice(0, 60).map((b, i) => {
          parts["bn" + i] = [b];
          return ["bn" + i, (b.name || "Кость " + (i + 1)).replace(/^mixamorig\d*:/i, "").slice(0, 18), [], null, ["x", "y"]];
        });
      }
      const rest = new Map();
      for (const list of Object.values(parts)) for (const b of list) rest.set(b, b.quaternion.clone());
      const mixer = gltf.animations.length ? new THREE.AnimationMixer(root) : null;
      root.updateMatrixWorld(true);
      if (vrm) vrm.update(0);
      const box = new THREE.Box3().setFromObject(root);
      Object.assign(m, { ready: true, root, vrm, parts, list, bones: all.length, rest, clips: gltf.animations, mixer, box, actions: new Map() });
    } catch (e) { m.err = String(e?.message || e); }
    onReady(id);
    return m;
  })();
  return m.promise;
}

/** A relaxed start pose for a VRM (its file stands in a T-pose): arms down. */
export const VRM_REST = { "lUpperArm.z": -68, "rUpperArm.z": 68, "lLowerArm.y": -8, "rLowerArm.y": 8 };

let R = null;
function renderer() {
  if (R) return R;
  const canvas = document.createElement("canvas");
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444450, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 3, 4);
  const rim = new THREE.DirectionalLight(0xe2c99c, 1.2); rim.position.set(-3, 2, -3);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  R = { r, scene, camera, cur: null };
  return R;
}

const eul = new THREE.Euler(), q = new THREE.Quaternion();
const D = Math.PI / 180;
/** Puts the pose of layer `l` at `local` seconds on the model (motion first, then the turns from the keys). */
function pose(m, l, local) {
  for (const [b, rq] of m.rest) b.quaternion.copy(rq);
  if (m.mixer && l.clip != null && m.clips[l.clip]) {
    const clip = m.clips[l.clip];
    let a = m.actions.get(clip);
    if (!a) { a = m.mixer.clipAction(clip); m.actions.set(clip, a); }
    m.mixer.stopAllAction(); a.reset().play();
    m.mixer.setTime((local * (l.clipSpeed || 1)) % Math.max(0.01, clip.duration));
  }
  for (const [pid, bones] of Object.entries(m.parts)) {
    const x = val(l, pid, "x", local), y = val(l, pid, "y", local), z = val(l, pid, "z", local);
    if (!x && !y && !z) continue;
    const finger = /Fingers$/.test(pid);
    for (const b of bones) {
      // fingers: the whole hand curls together, thumbs a bit less
      const k = finger && /thumb/i.test(b.name) ? 0.5 : 1;
      eul.set(x * D * k, y * D * k, z * D * k, "XYZ");
      b.quaternion.multiply(q.setFromEuler(eul));
    }
  }
}
const val = (l, pid, ax, local) => getProp(l, `b3.${pid}.${ax}`, local) || 0;

/** Renders model layer `l` at `local` seconds into a square canvas of `px` pixels; null while the file is loading. */
export function renderModel(l, local, px) {
  const m = cache.get(l.mediaId);
  if (!m) { loadModel(l.mediaId); return null; }
  if (!m.ready) return null;
  const { r, scene, camera } = renderer();
  if (R.cur !== m.root) { if (R.cur) scene.remove(R.cur); scene.add(m.root); R.cur = m.root; }
  px = Math.max(16, Math.min(2048, Math.round(px)));
  r.setSize(px, px, false);
  const vrm = m.vrm;
  if (vrm?.springBoneManager && (l.physics ?? true)) {   // hair and skirt swing: replay the last second at 30 steps
    const T = 1, N = 30;
    pose(m, l, local - T); vrm.humanoid.update(); m.root.updateMatrixWorld(true);
    vrm.springBoneManager.reset();
    for (let i = 1; i <= N; i++) {
      pose(m, l, local - T + (T * i) / N); vrm.humanoid.update(); m.root.updateMatrixWorld(true);
      vrm.springBoneManager.update(T / N);
    }
  } else {
    pose(m, l, local);
    if (vrm) vrm.humanoid.update();
  }
  m.root.updateMatrixWorld(true);
  // camera: frame the whole figure, then orbit / zoom from the keys
  const c = m.box.getCenter(new THREE.Vector3()), size = m.box.getSize(new THREE.Vector3());
  const yaw = (getProp(l, "cam.yaw", local) || 0) * D, pitch = (getProp(l, "cam.pitch", local) || 0) * D, zoom = Math.max(0.2, getProp(l, "cam.zoom", local) || 1);
  const dist = (Math.max(size.y, size.x * 1.1) / 2 / Math.tan(15 * D)) * 1.12 / zoom;
  camera.position.set(c.x + dist * Math.sin(yaw) * Math.cos(pitch), c.y + dist * Math.sin(pitch), c.z + dist * Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(c);
  camera.updateMatrixWorld();
  r.render(scene, camera);
  // where each part is on the picture (0..1), for the circles and taps in the Кости screen
  const pts = {}, v = new THREE.Vector3();
  for (const [pid, bones] of Object.entries(m.parts)) {
    bones[0].getWorldPosition(v); v.project(camera);
    pts[pid] = { u: (v.x + 1) / 2, v: (1 - v.y) / 2 };
  }
  m.pts ??= new Map(); m.pts.set(l.id, pts);
  return r.domElement;
}
/** Last drawn place of every part of layer `l` (box parts), or null. */
export const partPoints = (l) => cache.get(l.mediaId)?.pts?.get(l.id) || null;
export const modelParts = (l) => { const m = cache.get(l.mediaId); return m?.ready ? m.list : []; };
/** How many bones the file has at all (0 = a statue: an AI generator's model without a rig). */
export const modelBones = (l) => cache.get(l.mediaId)?.bones ?? 0;
export const modelClips = (l) => cache.get(l.mediaId)?.clips || [];
