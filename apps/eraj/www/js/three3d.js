/* Ready-made 3D objects (three.js), rendered to a transparent square canvas and composited like any other layer. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const SHAPES = [
  { id: "cube", name: "Куб" },
  { id: "sphere", name: "Сфера" },
  { id: "torus", name: "Тор" },
  { id: "knot", name: "Узел" },
  { id: "pyramid", name: "Пирамида" },
  { id: "crystal", name: "Кристалл" },
  { id: "diamond", name: "Алмаз" },
  { id: "star", name: "Звезда" },
  { id: "heart", name: "Сердце" },
  { id: "ring", name: "Кольцо" },
];

export const MATERIALS = [
  { id: "chrome", name: "Хром", swatch: "linear-gradient(135deg,#fff,#8a8a96 45%,#fff 55%,#55555f)" },
  { id: "redchrome", name: "Красный хром", swatch: "linear-gradient(135deg,#ff8a9b,#ff1f3d 45%,#ffd1d8 55%,#7a0014)" },
  { id: "neon", name: "Неон", swatch: "radial-gradient(#fff,#ff1f3d 60%,#3a000a)" },
  { id: "gold", name: "Золото", swatch: "linear-gradient(135deg,#fff3c4,#d4a017 50%,#7a5a00)" },
  { id: "matte", name: "Матовый", swatch: "#d9d9e0" },
  { id: "wire", name: "Каркас", swatch: "repeating-linear-gradient(45deg,#ff1f3d 0 2px,transparent 2px 7px)" },
];

let renderer, scene, camera, mesh, geoCache = new Map(), matCache = new Map();

function init() {
  const canvas = document.createElement("canvas");
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 3, 4);
  const rim = new THREE.DirectionalLight(0xff1f3d, 3);
  rim.position.set(-3, -1, -2);
  scene.add(key, rim);
  camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 4.2);
  mesh = new THREE.Mesh();
  scene.add(mesh);
}

function starShape(points = 5, outer = 0.75, inner = 0.32) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const r = i % 2 ? inner : outer, a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.7);
  s.bezierCurveTo(-0.15, -0.5, -0.8, -0.15, -0.8, 0.25);
  s.bezierCurveTo(-0.8, 0.6, -0.4, 0.8, 0, 0.45);
  s.bezierCurveTo(0.4, 0.8, 0.8, 0.6, 0.8, 0.25);
  s.bezierCurveTo(0.8, -0.15, 0.15, -0.5, 0, -0.7);
  return s;
}

function geometry(id) {
  if (geoCache.has(id)) return geoCache.get(id);
  const extrude = { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 24 };
  const g = {
    cube: () => new THREE.BoxGeometry(1.1, 1.1, 1.1),
    sphere: () => new THREE.SphereGeometry(0.8, 64, 32),
    torus: () => new THREE.TorusGeometry(0.62, 0.24, 32, 96),
    knot: () => new THREE.TorusKnotGeometry(0.5, 0.17, 160, 24),
    pyramid: () => new THREE.ConeGeometry(0.85, 1.3, 4),
    crystal: () => new THREE.IcosahedronGeometry(0.85, 0),
    diamond: () => new THREE.OctahedronGeometry(0.9, 0),
    star: () => new THREE.ExtrudeGeometry(starShape(), extrude).center(),
    heart: () => new THREE.ExtrudeGeometry(heartShape(), extrude).center(),
    ring: () => new THREE.TorusGeometry(0.72, 0.07, 24, 128),
  }[id]?.() ?? new THREE.BoxGeometry(1, 1, 1);
  geoCache.set(id, g);
  return g;
}

function material(id, color) {
  const key = `${id}|${color}`;
  if (matCache.has(key)) return matCache.get(key);
  const c = new THREE.Color(color || "#ffffff");
  const m = {
    chrome: () => new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.08 }),
    redchrome: () => new THREE.MeshStandardMaterial({ color: 0xff1f3d, metalness: 1, roughness: 0.14 }),
    neon: () => new THREE.MeshStandardMaterial({ color: 0x220006, emissive: 0xff1f3d, emissiveIntensity: 2.2, roughness: 0.4 }),
    gold: () => new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.2 }),
    matte: () => new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.55 }),
    wire: () => new THREE.MeshBasicMaterial({ color: 0xff1f3d, wireframe: true }),
  }[id]?.() ?? new THREE.MeshStandardMaterial({ color: c });
  matCache.set(key, m);
  return m;
}

/** Renders a 3D layer at layer-local time `t` into a square canvas of `px` pixels and returns that canvas. */
export function render3D(layer, t, px) {
  if (!renderer) init();
  const o = layer.obj;
  px = Math.max(16, Math.min(2048, Math.round(px)));
  renderer.setSize(px, px, false);
  mesh.geometry = geometry(o.shape);
  mesh.material = material(o.material, o.color);
  const turn = t * (o.spin ?? 0.5) * Math.PI * 2;
  mesh.rotation.set(0.35 + Math.sin(t * 1.3) * (o.wobble ?? 0.25), turn, Math.sin(t * 0.9) * (o.wobble ?? 0.25) * 0.5);
  renderer.render(scene, camera);
  return renderer.domElement;
}
