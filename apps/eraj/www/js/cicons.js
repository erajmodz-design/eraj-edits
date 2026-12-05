/* Coloured tool icons (owner 2026-12-05: «золото везде раздражает», «новый дизайн с новыми значками»; approved sketch
   prototypes/icons-v1.html, Маска from the owner's own drawing, Стоп-кадр = frame on pause). Own drawings, 32×32 grid.
   Every icon is wrapped in a <g> with its own stroke settings: the global `svg {}` rule styles only the outer element. */
const G = (inner, w = 2.2) => `<g fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
const SQ = '<rect x="4" y="4" width="24" height="24" rx="4"/>';
export const CICON = {
  anim: G('<defs><linearGradient id="ci-an" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f8bff"/><stop offset="1" stop-color="#b56bff"/></linearGradient></defs><path d="M16 2c1 7 7 13 14 14-7 1-13 7-14 14-1-7-7-13-14-14C9 15 15 9 16 2z" fill="url(#ci-an)" stroke="none"/>'),
  fxlayer: G('<ellipse cx="11" cy="11" rx="8" ry="5" transform="rotate(45 11 11)" fill="#ff4fa3" fill-opacity=".9" stroke="none"/><ellipse cx="21" cy="11" rx="8" ry="5" transform="rotate(-45 21 11)" fill="#ffb13d" fill-opacity=".9" stroke="none"/><ellipse cx="11" cy="21" rx="8" ry="5" transform="rotate(-45 11 21)" fill="#3dc8ff" fill-opacity=".9" stroke="none"/><ellipse cx="21" cy="21" rx="8" ry="5" transform="rotate(45 21 21)" fill="#5ee07a" fill-opacity=".9" stroke="none"/>'),
  filter: G('<circle cx="12" cy="12" r="8" fill="#ff4f6d" fill-opacity=".85" stroke="none"/><circle cx="20" cy="12" r="8" fill="#4fd17a" fill-opacity=".75" stroke="none"/><circle cx="16" cy="19" r="8" fill="#4f8bff" fill-opacity=".75" stroke="none"/>'),
  adjust: G('<path d="M5 9h22M5 16h22M5 23h22" stroke="#5d6370" stroke-width="2.4"/><circle cx="20" cy="9" r="3.4" fill="#4fb8ff" stroke="none"/><circle cx="11" cy="16" r="3.4" fill="#4fb8ff" stroke="none"/><circle cx="23" cy="23" r="3.4" fill="#4fb8ff" stroke="none"/>'),
  split: G('<circle cx="9" cy="23" r="4" stroke="#ff8a3d"/><circle cx="23" cy="23" r="4" stroke="#ff8a3d"/><path d="M12 20 24 4M20 20 8 4" stroke="#e8e2d6"/>', 2.4),
  curve: G('<rect x="3" y="3" width="26" height="26" rx="5" stroke="#3a3d45" stroke-width="1.5"/><path d="M5 26C14 26 12 6 27 6" stroke="#ff8a3d" stroke-width="2.8"/><circle cx="5" cy="26" r="2.4" fill="#fff" stroke="none"/><circle cx="27" cy="6" r="2.4" fill="#fff" stroke="none"/>'),
  mblur: G('<path d="M3 11h9M2 16h10M3 21h9" stroke="#b56bff" stroke-width="2.4" stroke-opacity=".7"/><circle cx="21" cy="16" r="8" fill="#b56bff" stroke="none"/>'),
  // owner's drawing (2026-12-05): a square, an even diagonal band, the circle in the centre; colour C = cyan
  mask: G(`<defs><clipPath id="ci-mk"><rect x="4" y="4" width="24" height="24" rx="4"/></clipPath></defs><g stroke="#3df5ff">${SQ}<g clip-path="url(#ci-mk)"><path d="M10 1 31 22M1 10l21 21"/></g><circle cx="16" cy="16" r="3.2"/></g>`),
  track: G('<path d="M4 10V4h6M22 4h6v6M28 22v6h-6M10 28H4v-6" stroke="#3df59a" stroke-width="2.4"/><circle cx="16" cy="16" r="3.5" fill="#3df59a" stroke="none"/>'),
  volume: G('<path d="M4 12h5l7-6v20l-7-6H4z" fill="#5ee07a" stroke="none"/><path d="M21 11c2 3 2 7 0 10M25 7c4 5 4 13 0 18" stroke="#5ee07a" stroke-width="2.4"/>'),
  audio: G('<path d="M5 13v6M10 9v14M15 5v22M20 10v12M25 13v6" stroke="#5ee07a" stroke-width="2.6"/>'),
  freeze: G('<rect x="3" y="6" width="26" height="20" rx="3" stroke="#7fd6ff"/><rect x="12" y="11" width="3" height="10" rx="1" fill="#7fd6ff" stroke="none"/><rect x="17" y="11" width="3" height="10" rx="1" fill="#7fd6ff" stroke="none"/>'),
  speed: G('<path d="M5 23a11 11 0 1 1 22 0" stroke="#3a3d45" stroke-width="3.2"/><path d="M5 23a11 11 0 0 1 15-10" stroke="#ff4f4f" stroke-width="3.2"/><path d="M16 23l7-8" stroke="#e8e2d6" stroke-width="2.4"/><circle cx="16" cy="23" r="2.4" fill="#e8e2d6" stroke="none"/>'),
  twixtor: G('<path d="M8 3h16M8 29h16" stroke="#e8e2d6" stroke-width="2.4"/><path d="M10 4c0 7 12 7 12 12s-12 5-12 12h12c0-7-12-7-12-12S22 11 22 4z" stroke="#e8e2d6" stroke-width="2"/><path d="M12 27c1-3 7-3 8 0zM13 8h6l-3 4z" fill="#ff4f4f" stroke="none"/>'),
  grid: G('<rect x="3" y="3" width="12" height="12" rx="3" fill="#ffb13d" stroke="none"/><rect x="17" y="3" width="12" height="12" rx="3" fill="#ffb13d" fill-opacity=".55" stroke="none"/><rect x="3" y="17" width="12" height="12" rx="3" fill="#ffb13d" fill-opacity=".55" stroke="none"/><rect x="17" y="17" width="12" height="12" rx="3" fill="#ffb13d" stroke="none"/>'),
  bass: G('<path d="M16 9c-1.6-3.2-3.6-5.6-5.4-6-.6 2.6 0 5.4 1.2 7.4M16 9c1.6-3.2 3.6-5.6 5.4-6 .6 2.6 0 5.4-1.2 7.4" stroke="#8fb4ff" stroke-width="2.2"/><circle cx="16" cy="18" r="8.5" fill="#15151d" stroke="#8fb4ff" stroke-width="2.2"/><path d="M12 18h1.5l1-3 1.5 6 1.5-4.5 1 1.5H20" stroke="#e8e2d6" stroke-width="1.8"/>'),
  bop: G('<circle cx="16" cy="14" r="7" fill="#e8e2d6" stroke="none"/><path d="M6 15a10 10 0 0 1 20 0" stroke="#ff4fa3" stroke-width="2.6"/><rect x="3.5" y="13" width="5" height="8" rx="2.5" fill="#ff4fa3" stroke="none"/><rect x="23.5" y="13" width="5" height="8" rx="2.5" fill="#ff4fa3" stroke="none"/><path d="M10 27l2-3 2 3 2-3 2 3 2-3 2 3" stroke="#ff4fa3" stroke-width="2"/>'),
  beat: G('<path d="M2 16h5l3-8 5 16 4-12 2.5 6 2-3H30" stroke="#5ee07a" stroke-width="2.4"/>'),
  bones: G('<path d="M16 7v10l-6 7M16 17l6 7M9 12h14" stroke="#e8e2d6" stroke-width="2.4"/><circle cx="16" cy="5" r="3" fill="#ffd23f" stroke="none"/><circle cx="16" cy="17" r="2.2" fill="#ffd23f" stroke="none"/><circle cx="10" cy="24" r="2.2" fill="#ffd23f" stroke="none"/><circle cx="22" cy="24" r="2.2" fill="#ffd23f" stroke="none"/>'),
  // owner 2026-12-05: «Удалить фон с человечком» - a person cut out of a checkered (transparent) background
  bgcut: G('<defs><pattern id="ci-ck" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#3a3d45"/><rect width="3" height="3" fill="#5d6370"/><rect x="3" y="3" width="3" height="3" fill="#5d6370"/></pattern></defs><rect x="3" y="3" width="26" height="26" rx="5" fill="url(#ci-ck)" stroke="none"/><circle cx="16" cy="12" r="5" fill="#5ee07a" stroke="none"/><path d="M6.5 29c0-6 4.3-10 9.5-10s9.5 4 9.5 10z" fill="#5ee07a" stroke="none"/>'),
  reverse: G('<path d="M26 16a10 10 0 1 1-3-7" stroke="#7fd6ff" stroke-width="2.6"/><path d="M19 3l5 6-7 2z" fill="#7fd6ff" stroke="none"/>'),
  blend: G('<circle cx="12" cy="13" r="8" fill="#9d8fff" fill-opacity=".8" stroke="none"/><circle cx="20" cy="19" r="8" fill="#5cc0ff" fill-opacity=".7" stroke="none"/>'),
  mirror: G('<path d="M13 8 4 24h9z" fill="#5cc0ff" stroke="none"/><path d="M19 8l9 16h-9z" stroke="#5cc0ff"/><path d="M16 4v24" stroke="#e8e2d6" stroke-dasharray="2 2.5"/>'),
  fade: G('<defs><linearGradient id="ci-fd" x1="0" x2="1"><stop offset="0" stop-color="#e8e2d6"/><stop offset="1" stop-color="#e8e2d6" stop-opacity="0"/></linearGradient></defs><rect x="4" y="7" width="24" height="18" rx="3" fill="url(#ci-fd)" stroke="#5d6370" stroke-width="1.5"/>'),
  border: G('<rect x="5" y="5" width="22" height="22" rx="4" stroke="#ffb13d" stroke-width="3"/><rect x="10" y="10" width="12" height="12" rx="2" fill="#3a3d45" stroke="none"/>'),
  fit: G('<path d="M4 11V4h7M21 4h7v7M28 21v7h-7M11 28H4v-7" stroke="#e8e2d6" stroke-width="2.2"/><rect x="10" y="10" width="12" height="12" rx="2" fill="#5cc0ff" stroke="none"/>'),
  replace: G('<path d="M6 12a10 10 0 0 1 18-4l2 2" stroke="#ff8a3d" stroke-width="2.4"/><path d="M27 4v6h-6" stroke="#ff8a3d" stroke-width="2.4"/><path d="M26 20a10 10 0 0 1-18 4l-2-2" stroke="#e8e2d6" stroke-width="2.4"/><path d="M5 28v-6h6" stroke="#e8e2d6" stroke-width="2.4"/>'),
  chroma: G('<rect x="4" y="4" width="24" height="24" rx="5" fill="#3ddc6a" stroke="none"/><path d="M11 22c0-5 3-8 5-12 2 4 5 7 5 12a5 5 0 0 1-10 0z" fill="#0e0f12" stroke="none"/>'),
  stab: G('<path d="M4 11V4h7M21 4h7v7M28 21v7h-7M11 28H4v-7" stroke="#7fd6ff" stroke-width="2.2"/><path d="M9 16h14M16 9v14" stroke="#e8e2d6" stroke-width="2"/>'),
  denoise: G('<path d="M3 16h4l2-6 3 12 3-14 3 16 3-10 2 4h6" stroke="#5ee07a" stroke-width="2.2"/>'),
  voice: G('<rect x="12" y="3" width="8" height="16" rx="4" fill="#5ee07a" stroke="none"/><path d="M7 15a9 9 0 0 0 18 0M16 24v5" stroke="#e8e2d6" stroke-width="2.2"/>'),
  autosubs: G('<rect x="3" y="6" width="26" height="20" rx="4" stroke="#e8e2d6" stroke-width="2"/><path d="M8 20h8M19 20h5M8 15h4M15 15h9" stroke="#ffd23f" stroke-width="2.4"/>'),
  text: G('<path d="M6 9V6h20v3M16 6v20M12 26h8" stroke="#ffd23f" stroke-width="2.8"/>'),
  style: G('<path d="M16 3a13 13 0 1 0 0 26c2 0 2-2 1-3s-1-3 1-3h4a7 7 0 0 0 7-7C29 9 23 3 16 3z" fill="#2a2c33" stroke="none"/><circle cx="10" cy="13" r="2.5" fill="#ff4fa3" stroke="none"/><circle cx="15" cy="8.5" r="2.5" fill="#ffd23f" stroke="none"/><circle cx="21.5" cy="10" r="2.5" fill="#5cc0ff" stroke="none"/><circle cx="9.5" cy="20" r="2.5" fill="#5ee07a" stroke="none"/>'),
  drop: G('<path d="M16 29a9 9 0 0 0 9-9c0-3-1.5-5-4-7.5S16.7 7 16 3c-.7 4-2.5 7-5 9.5S7 17 7 20a9 9 0 0 0 9 9z" fill="#ff5fae" stroke="none"/><path d="M12 20a4 4 0 0 0 4 4" stroke="#fff" stroke-width="2" stroke-opacity=".7"/>'),
  spark: G('<path d="M16 3l2.6 7.4L26 13l-7.4 2.6L16 23l-2.6-7.4L6 13l7.4-2.6z" fill="#ffd23f" stroke="none"/><circle cx="25" cy="25" r="2" fill="#ffd23f" stroke="none"/><circle cx="7" cy="25" r="1.4" fill="#ffd23f" stroke="none"/>'),
  cube: G('<path d="M16 3 28 9.5v13L16 29 4 22.5v-13z" fill="#2a2c33" stroke="#5cc0ff" stroke-width="2"/><path d="M4 9.5 16 16l12-6.5M16 16v13" stroke="#5cc0ff" stroke-width="2"/>'),
  spin: G('<path d="M26 16a10 10 0 1 1-3-7" stroke="#9d8fff" stroke-width="2.6"/><path d="M19 3l5 6-7 2z" fill="#9d8fff" stroke="none"/><circle cx="16" cy="16" r="3" fill="#e8e2d6" stroke="none"/>'),
  up: G('<path d="M16 26V7M8 14l8-8 8 8" stroke="#e8e2d6" stroke-width="2.6"/>'),
  down: G('<path d="M16 6v19M8 18l8 8 8-8" stroke="#e8e2d6" stroke-width="2.6"/>'),
};
/** tool id -> section colour (html[data-sec]) for the window it opens */
export const TOOL_SEC = {
  anim: "anim", curves: "edit", split: "edit", replace: "edit", fit: "edit", transform: "edit",
  efx: "fx", mblur: "fx", blend: "fx", grid: "fx", border: "fx", mirror: "fx", fade: "fx", fxedit: "fx", fxswap: "fx",
  magic: "magic", rig: "magic", bop: "magic", bass: "magic",
  filters: "color", adjust: "color", color: "color", "text-style": "color", glow: "color",
  speed: "time", twixtor: "time", freeze: "time", reverse: "time",
  volume: "sound", beats: "sound", wbeats: "sound", beatedit: "sound", autosubs: "sound",
  mask: "mask", bgcut: "mask", chroma: "mask", track: "mask",
};
export const cicon = (k, fallback) => (CICON[k] ? `<svg viewBox="0 0 32 32" class="ci">${CICON[k]}</svg>` : fallback);
