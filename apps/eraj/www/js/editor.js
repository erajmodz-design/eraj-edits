/* Editor: gallery import (with permission), preview player, timeline (main track + layer rows),
   clip and layer tools, + menu, 3D objects, text/subtitles, adjustments, project settings. */
import { importFile, importAudio, putDrawing, mediaUrl, getMedia, proxyOf, proxyFailed, setProxy } from "./media.js";
import { MIN_CLIP, clipLength, layout, locate, drawFit, fmtTime, projectDuration, migrateClips } from "./timeline.js";
import { drawLayer, drawMain, hitLayer, layerActive, layerBox, ADJUST, TEXT_STYLES, TS_DEFAULT, maskPath, hasMask, matteIds, drawMatted, penToBezier, MASK_FONTS, mbOn, drawLayerMB, mbTrail, mbWindow, mbK, TEXT_FONTS, fontCss } from "./layers.js";
import { curveFn, CURVE_CH, HSL_COLORS, LOOKS, applyGL, fadeLook, lookFading } from "./glfx.js";
import { SHAPES_2D, SHAPE_CATS, shapeSvg } from "./shapes.js";
import { ANIMS, FILTERS, TEXT_LOOPS } from "./anim.js";
import { mountProjectForm } from "./projectform.js";
import { isClipItem, scaleKey, getProp, setProp, layerAt, toggleKey, toggleKeyProp, hasKeyAt, hasBaseKeyAt, splitBaseKeys, setKeyZone, keyNear, keyTimes, segmentAt, curvedProps, CURVE_PRESETS, CURVE_TYPES, SMOOTH, easeOf, resetTransform, srcTime, speedAt, maskList, maskOf, maskPre, magicList, magicOf, magicPre, MG_KEYS, TS_KEYS, removeMask, penPointsEdit, setTrackCtx, frameQuad, mediaBox, fxBox } from "./keyframes.js";
import { SHAPES, MATERIALS, render3D } from "./three3d.js";
import { loadModel, modelInfo, modelParts, modelBones, modelClips, partPoints, onModelReady, VRM_REST } from "./model3d.js";
import { putMedia } from "./media.js";
import { soundVol, volChanges, setElVol, peaksOf, peakAt, VOL_MAX } from "./volume.js";
import { makeRig, resetTemplate, rigParts, rigProps, isHair, drawRigOverlay, jointNear, partNear, pullTo, paintAt, frameToBox, boxToFrame, setRigRest } from "./rig.js";
import { isNative, Media, Gallery, App, Proxy, Filesystem, Share } from "./native.js";
import { reverseMedia } from "./reverse.js";
import { velFrames, forgetVelMedia } from "./mbframes.js";
import { flowBlur, flowLive } from "./flowblur.js";
import { twxOn, sfOf, twxWindow, twxFrame, sourceFps } from "./twixtor.js";
import { BOP_DEF, BOP_SHAPES, bopZones, bopOn, bopFrame, bopEnv, zoneAt } from "./bop.js";
import { BASS_DEF, BASS_FORMS, BASS_COLORS, BASS_TPL, bassOn, bassFrame, bassSpec, setBassRedraw } from "./bass.js";
import { TRANSITIONS, TR_CATS, trById, trOf, myTr, myClean, MY_DEF, trStateOf, drawTr, trWarm, trSnap, TRS_ST, TRS_MID, TRS_EN } from "./transitions.js";
import { FX_KINDS, FX_ORDER, FX_SOON, newFxLayer, applyFx, fxDefaults } from "./fxlayers.js";
import { bfxOn, bfxRender, bfxWarm, BFX_TYPES, BFX_PRESETS, presetPath, applyPreset, SCH_START, SCH_MID, SCH_END, SCH_DEF, schemeKeys, schemeEase, schemeName } from "./blurfx.js";
import { findScenes } from "./scenes.js";
import { BEAT_MODES, BEAT_ACTS, beatsFromUrl, pickBeats, projectBeats, rulerBeats, applyBeatLayer } from "./beats.js";
import { EFFECTS, EFX_CATS, EFX_CAT_ART, EFX_ORDER, newEfx, efxDefaults, efxRender, efxWarm, efxActive, efxGetter, applyEfxLayer } from "./effects.js";
let bfxCv = null;
/** A cleared frame-size picture to draw one layer into (for the blur effect). */
let bfxWarmQ = false;
const needsGl = (l) => !!(l.tr || l.type === "fx" || l.bfx?.on || l.efx?.length);
const efxIds = () => [...new Set((project?.layers || []).flatMap((l) => (l.efx || []).map((e) => e.id)))];
function bfxScratch(c) {
  bfxCv ??= document.createElement("canvas");
  if (bfxCv.width !== c.width || bfxCv.height !== c.height) { bfxCv.width = c.width; bfxCv.height = c.height; }
  const x = bfxCv.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
  return x;
}
const mbOpts = (l) => ({ max: l.mblur.max ?? 8, detail: l.mblur.detail ?? 50, smooth: l.mblur.smooth ?? 2, protect: l.mblur.protect, thr: l.mblur.thr, rgb: l.mblur.rgb, edge: l.mblur.edge });
const mbShow = { id: null, arrows: false, brush: false, hold: false };
import { AI_ENABLED, runCut, deleteCut, freeCutEngine, setCutRedraw, cutThumb, runTap, tapPrepare, tapMask, tapMaskMulti, tapForget, freeSam } from "./segment.js";   // AI_ENABLED = false: ИИ отложен (docs/eframe/ii-potom/README.md)
import { MAGIC_TYPES, MAGIC_COLORS, MAGIC_APPEAR, MAGIC_PRESETS, SYM_MODES, magicDefaults, magicZoneBox } from "./magic.js";
import { cicon, TOOL_SEC } from "./cicons.js";
import { efxIconTile } from "./efxicons.js";
import { lutLibrary, importCube, loadCube, forgetCube, setCubeReady } from "./luts.js";

const $ = (s) => document.querySelector(s);
let ui; // { save, toast, buzz, dialog, uid, frameSize, seg, settings, aspectOf }
let project = null;
let sel = null; // { type: "clip" | "layer", id }
let pxPerSec = 60;
let t = 0;
let playing = false;
let activeClipId = null;
let lastFrameTs = 0;
let lastScrollSet = -1, lastScrollLeft = 0;
let pickMode = "main"; // what the file picker adds: "main" clips or an "overlay" layer
const elements = new Map(); // mediaId -> <video>|<img> for the main track
const layerEls = new Map(); // layerId -> <video>|<img> for overlay media

const canvas = () => $("#preview");
const total = () => projectDuration(project);
const getClip = () => (sel?.type === "clip" ? project.clips.find((c) => c.id === sel.id) : null);
const getLayer = () => (sel?.type === "layer" ? project.layers.find((l) => l.id === sel.id) : null);

const ICON = {
  dots: '<circle cx="6" cy="7" r="1.6"/><circle cx="15" cy="5" r="1"/><circle cx="18" cy="13" r="1.8"/><circle cx="9" cy="15" r="1.2"/><circle cx="13" cy="19.5" r="1"/><circle cx="4.5" cy="19" r="0.8"/>',
  autocut: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14M15 5v14M3 9.5h2M3 14.5h2M19 9.5h2M19 14.5h2"/>',
  beat: '<path d="M2 12h3l2.5-7 4 14 3.5-10 2 5 1.5-2H22"/>',
  trjoint: '<path d="M4 8h12l-3-3M20 16H8l3 3"/>',
  fxlayer: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.6L12 15l-1.8-4.4L5.5 9l4.7-1.4z"/><path d="M4 19h16"/><path d="M7 16v6M17 16v6" stroke-dasharray="2 2"/>',
  shake: '<rect x="7" y="6" width="10" height="12" rx="2"/><path d="M3 9v6M21 9v6M5 7l-1 2M19 17l1-2"/>',
  rgb: '<circle cx="9" cy="10" r="5"/><circle cx="15" cy="10" r="5" stroke-dasharray="2.5 2"/><circle cx="12" cy="15" r="5" stroke-dasharray="1 2"/>',
  zoomblur: '<circle cx="12" cy="12" r="2.5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  echo: '<rect x="8" y="8" width="8" height="8" rx="1.5"/><rect x="5" y="5" width="14" height="14" rx="2.5" stroke-dasharray="2 2.5"/><rect x="2" y="2" width="20" height="20" rx="3.5" stroke-dasharray="1 3"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  glitch: '<path d="M3 6h12M7 10h14M3 14h9M9 18h12"/>',
  wave: '<path d="M2 12c3-5 5-5 7 0s4 5 7 0 4-5 6 0"/>',
  vignette: '<rect x="3" y="5" width="18" height="14" rx="3"/><ellipse cx="12" cy="12" rx="5" ry="3.5"/>',
  tv: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M8 2l4 4 4-4M6 11h12M6 14h12"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2" /> <path d="M12 3v18M3 12h9" />',
  mblur: '<circle cx="15" cy="12" r="5" /> <path d="M3 9h6M2 12h6M3 15h6" />',
  done: '<path d="M20 6 9 17l-5-5" />',
  adjust: '<line x1="21" x2="14" y1="4" y2="4" /> <line x1="10" x2="3" y1="4" y2="4" /> <line x1="21" x2="12" y1="12" y2="12" /> <line x1="8" x2="3" y1="12" y2="12" /> <line x1="21" x2="16" y1="20" y2="20" /> <line x1="12" x2="3" y1="20" y2="20" /> <line x1="14" x2="14" y1="2" y2="6" /> <line x1="8" x2="8" y1="10" y2="14" /> <line x1="16" x2="16" y1="18" y2="22" />',
  trim: '<path d="M6 2v14a2 2 0 0 0 2 2h14" /> <path d="M18 22V8a2 2 0 0 0-2-2H2" />',
  clock: '<line x1="10" x2="14" y1="2" y2="2" /> <line x1="12" x2="15" y1="14" y2="11" /> <circle cx="12" cy="14" r="8" />',
  split: '<circle cx="6" cy="6" r="3" /> <path d="M8.12 8.12 12 12" /> <path d="M20 4 8.12 15.88" /> <circle cx="6" cy="18" r="3" /> <path d="M14.8 14.8 20 20" />',
  fit: '<path d="M3 7V5a2 2 0 0 1 2-2h2" /> <path d="M17 3h2a2 2 0 0 1 2 2v2" /> <path d="M21 17v2a2 2 0 0 1-2 2h-2" /> <path d="M7 21H5a2 2 0 0 1-2-2v-2" />',
  volume: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" /> <path d="M16 9a5 5 0 0 1 0 6" /> <path d="M19.364 18.364a9 9 0 0 0 0-12.728" />',
  left: '<path d="m15 18-6-6 6-6" />',
  right: '<path d="m9 18 6-6-6-6" />',
  up: '<path d="m5 12 7-7 7 7" /> <path d="M12 19V5" />',
  down: '<path d="M12 5v14" /> <path d="m19 12-7 7-7-7" />',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" /> <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',
  del: '<path d="M3 6h18" /> <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /> <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /> <line x1="10" x2="10" y1="11" y2="17" /> <line x1="14" x2="14" y1="11" y2="17" />',
  size: '<path d="M12 2v20" /> <path d="m15 19-3 3-3-3" /> <path d="m19 9 3 3-3 3" /> <path d="M2 12h20" /> <path d="m5 9-3 3 3 3" /> <path d="m9 5 3-3 3 3" />',
  text: '<polyline points="4 7 4 4 20 4 20 7" /> <line x1="9" x2="15" y1="20" y2="20" /> <line x1="12" x2="12" y1="4" y2="20" />',
  style: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /> <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /> <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /> <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /> <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />',
  cube: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /> <path d="m3.3 7 8.7 5 8.7-5" /> <path d="M12 22V12" />',
  spin: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /> <path d="M21 3v5h-5" />',
  media: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2" /> <circle cx="9" cy="9" r="2" /> <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />',
  overlay: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" /> <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" /> <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />',
  subs: '<rect width="18" height="14" x="3" y="5" rx="2" ry="2" /> <path d="M7 15h4M15 15h2M7 11h2M13 11h4" />',
  filter: '<circle cx="12" cy="12" r="10" /> <path d="m14.31 8 5.74 9.94" /> <path d="M9.69 8h11.48" /> <path d="m7.38 12 5.74-9.94" /> <path d="M9.69 16 3.95 6.06" /> <path d="M14.31 16H2.83" /> <path d="m16.62 12-5.74 9.94" />',
  anim: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" /> <path d="M20 3v4" /> <path d="M22 5h-4" /> <path d="M4 17v2" /> <path d="M5 18H3" />',
  drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" />',
  spark: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />',
  curve: '<path d="M3 3v16a2 2 0 0 0 2 2h16" /> <path d="M7 16c.5-2 1.5-7 4-7 2 0 2 3 4 3 2.5 0 4.5-5 5-7" />',
  fade: '<circle cx="12" cy="12" r="4" /> <path d="M12 4h.01" /> <path d="M20 12h.01" /> <path d="M12 20h.01" /> <path d="M4 12h.01" /> <path d="M17.657 6.343h.01" /> <path d="M17.657 17.657h.01" /> <path d="M6.343 17.657h.01" /> <path d="M6.343 6.343h.01" />',
  mirror: '<path d="m3 7 5 5-5 5V7" /> <path d="m21 7-5 5 5 5V7" /> <path d="M12 20v2" /> <path d="M12 14v2" /> <path d="M12 8v2" /> <path d="M12 2v2" />',
  freeze: '<line x1="2" x2="22" y1="12" y2="12" /> <line x1="12" x2="12" y1="2" y2="22" /> <path d="m20 16-4-4 4-4" /> <path d="m4 8 4 4-4 4" /> <path d="m16 4-4 4-4-4" /> <path d="m8 20 4-4 4 4" />',
  blend: '<circle cx="9" cy="9" r="7" /> <circle cx="15" cy="15" r="7" />',
  border: '<path d="M5 3a2 2 0 0 0-2 2" /> <path d="M19 3a2 2 0 0 1 2 2" /> <path d="M21 19a2 2 0 0 1-2 2" /> <path d="M5 21a2 2 0 0 1-2-2" /> <path d="M9 3h1" /> <path d="M9 21h1" /> <path d="M14 3h1" /> <path d="M14 21h1" /> <path d="M3 9v1" /> <path d="M21 9v1" /> <path d="M3 14v1" /> <path d="M21 14v1" />',
  replace: '<path d="M14 4a2 2 0 0 1 2-2" /> <path d="M16 10a2 2 0 0 1-2-2" /> <path d="M20 2a2 2 0 0 1 2 2" /> <path d="M22 8a2 2 0 0 1-2 2" /> <path d="m3 7 3 3 3-3" /> <path d="M6 10V5a3 3 0 0 1 3-3h1" /> <rect x="2" y="14" width="8" height="8" rx="2" />',
  glue: '<path d="m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15" /> <path d="m5 8 4 4" /> <path d="m12 15 4 4" />',
  speed: '<path d="m12 14 4-4" /> <path d="M3.34 19a10 10 0 1 1 17.32 0" />',
  bgcut: '<path d="M2 21a8 8 0 0 1 11.873-7" /> <circle cx="10" cy="8" r="5" /> <path d="m17 17 5 5" /> <path d="m22 17-5 5" />',
  chroma: '<path d="m2 22 1-1h3l9-9" /> <path d="M3 21v-3l9-9" /> <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />',
  mask: '<path d="M10.1 2.182a10 10 0 0 1 3.8 0" /> <path d="M13.9 21.818a10 10 0 0 1-3.8 0" /> <path d="M17.609 3.721a10 10 0 0 1 2.69 2.7" /> <path d="M2.182 13.9a10 10 0 0 1 0-3.8" /> <path d="M20.279 17.609a10 10 0 0 1-2.7 2.69" /> <path d="M21.818 10.1a10 10 0 0 1 0 3.8" /> <path d="M3.721 6.391a10 10 0 0 1 2.7-2.69" /> <path d="M6.391 20.279a10 10 0 0 1-2.69-2.7" />',
  stab: '<circle cx="12" cy="12" r="3" /> <path d="M3 7V5a2 2 0 0 1 2-2h2" /> <path d="M17 3h2a2 2 0 0 1 2 2v2" /> <path d="M21 17v2a2 2 0 0 1-2 2h-2" /> <path d="M7 21H5a2 2 0 0 1-2-2v-2" />',
  reverse: '<polygon points="11 19 2 12 11 5 11 19" /> <polygon points="22 19 13 12 22 5 22 19" />',
  audio: '<path d="M2 10v3" /> <path d="M6 6v11" /> <path d="M10 3v18" /> <path d="M14 8v7" /> <path d="M18 5v13" /> <path d="M22 10v3" />',
  denoise: '<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2" />',
  voice: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /> <path d="M19 10v2a7 7 0 0 1-14 0v-2" /> <line x1="12" x2="12" y1="19" y2="22" />',
  autosubs: '<rect width="18" height="14" x="3" y="5" rx="2" ry="2" /> <path d="M7 15h4M15 15h2M7 11h2M13 11h4" />',
  track: '<circle cx="12" cy="12" r="10" /> <line x1="22" x2="18" y1="12" y2="12" /> <line x1="6" x2="2" y1="12" y2="12" /> <line x1="12" x2="12" y1="6" y2="2" /> <line x1="12" x2="12" y1="22" y2="18" />',
  plus: '<path d="M5 12h14" /> <path d="M12 5v14" />',
  eyeoff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" /> <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /> <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /> <path d="m2 2 20 20" />',
  speedo: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  trimL: '<path d="M14 4v16"/><path d="M18 7h3v10h-3"/><path d="M3 7h7v10H3" stroke-dasharray="2.5 2.5"/>',
  cut: '<path d="M12 3v18"/><path d="M3 7h6v10H3"/><path d="M21 7h-6v10h6"/>',
  // glue: solid block = the piece it sticks to, dashed block = the selected piece, joined at the seam (owner's 4 buttons)
  glueL: '<rect x="12.5" y="7" width="8.5" height="10" rx="1.5"/><rect x="3" y="7" width="8.5" height="10" rx="1.5" stroke-dasharray="2.4 2"/><path d="M6 3.5h3M6 3.5l1.5-1.5M6 3.5 7.5 5"/>',
  glueR: '<rect x="3" y="7" width="8.5" height="10" rx="1.5"/><rect x="12.5" y="7" width="8.5" height="10" rx="1.5" stroke-dasharray="2.4 2"/><path d="M18 3.5h-3M18 3.5 16.5 2M18 3.5 16.5 5"/>',
  magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4"/><path d="M10 4v8a2 2 0 0 0 4 0V4"/><path d="M6 7.5h4M14 7.5h4"/>',
  glueN: '<rect x="2.5" y="8" width="7.5" height="8" rx="1.5" stroke-dasharray="2.2 1.8"/><rect x="14" y="8" width="7.5" height="8" rx="1.5" stroke-dasharray="2.2 1.8"/><path d="M12 4v16"/><path d="M10 12H7.5M14 12h2.5"/>',
  glueU: '<rect x="3" y="13" width="9" height="7" rx="1.5"/><rect x="12" y="4" width="9" height="7" rx="1.5" stroke-dasharray="2.4 2"/><path d="M12 11v2"/>',
  glueD: '<rect x="3" y="4" width="9" height="7" rx="1.5"/><rect x="12" y="13" width="9" height="7" rx="1.5" stroke-dasharray="2.4 2"/><path d="M12 11v2"/>',
  trimR: '<path d="M10 4v16"/><path d="M6 7H3v10h3"/><path d="M21 7h-7v10h7" stroke-dasharray="2.5 2.5"/>',
  mute: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /> <circle cx="12" cy="12" r="3" />',
};
const KEY_STAR = "M12 1.6Q15.4 8.6 22.4 12Q15.4 15.4 12 22.4Q8.6 15.4 1.6 12Q8.6 8.6 12 1.6Z";   // owner's drawing: 4-point star, curved sides
/* the star key = the star of our logo (owner 2026-12-01: «ключик на всех» - one key for every section) */
const LOGO_STAR = "M12.00 1.00 L13.31 8.89 L16.83 7.17 L15.11 10.69 L23.00 12.00 L15.11 13.31 L16.83 16.83 L13.31 15.11 L12.00 23.00 L10.69 15.11 L7.17 16.83 L8.89 13.31 L1.00 12.00 L8.89 10.69 L7.17 7.17 L10.69 8.89Z";
const STAR_SVG = `<svg viewBox="0 0 24 24" class="star-ico"><path d="${LOGO_STAR}"/></svg>`;
const KEY_SVG = `<svg viewBox="0 0 24 24" class="key-ico"><path class="kd" d="${KEY_STAR}"/><path class="kp" d="M12 9.3v5.4M9.3 12h5.4"/><path class="km" d="M9.3 12h5.4"/></svg>`;
ICON.bones = '<circle cx="12" cy="4.5" r="2.2"/><path d="M12 7v6.5M12 13.5l-3.5 7M12 13.5l3.5 7M12 9l-5 3.5M12 9l4.5-2.5"/><circle cx="16.5" cy="6.5" r="1.3"/>';
const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;

/** Leaving the app (home button, another app, screen off) stops every sound and video (owner 2026-12-01:
 *  music kept playing in the background until he came back or swiped the app away). */
function stopForBackground() {
  if (playing) pause();
  try { stopListening(); } catch {}
  document.querySelectorAll("video, audio").forEach((el) => { if (!el.paused) el.pause(); });
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stopForBackground(); });
window.addEventListener("pagehide", stopForBackground);
App?.addListener?.("appStateChange", (st) => { if (!st?.isActive) stopForBackground(); });
App?.addListener?.("pause", stopForBackground);

export function initEditor(api) {
  { const sp = document.getElementById("sheet-pick"); if (sp) new MutationObserver(() => secIdle()).observe(sp, { attributes: true, attributeFilter: ["class"] }); }
  ui = api;
  window.__ef = { get t() { return t; }, els: layerEls, get layers() { return project?.layers || []; } };   // read-only hook for the playback tests
  setCubeReady(() => { if (!playing) draw(); });
  setCutRedraw(() => { if (!playing) draw(); });
  setBassRedraw(() => { if (!playing && project) draw(); });   // «Бас»: the music has been read   // Вырезать героя: a mask came from storage
  $("#file-input").addEventListener("change", onFilesPicked);
  { let lp = 0; const pb = $("#play-btn");
    pb.addEventListener("pointerdown", () => { clearTimeout(lp); lp = setTimeout(() => { lpPlay = true; navigator.vibrate?.(15); copyReport(); }, 700); });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) pb.addEventListener(ev, () => clearTimeout(lp)); }
  $("#tl-scroll").addEventListener("scroll", onScroll, { passive: true });
  $("#track").addEventListener("click", onTrackClick);
  $("#layer-rows").addEventListener("click", onLayerRowClick);
  $("#obj-panel").addEventListener("click", onSelTool);
  $("#pick-body").addEventListener("click", onPick);
  setupPinch(); setupTrim(); setupKeyDrag(); setupRowDrag();
  setupRigStage();
  onModelReady(() => { if (!project) return; draw(); if (rigMode && tfItem?.type === "model3d") renderTransform(); });
  setupStageGestures();
  $("#audio-input").addEventListener("change", onAudioPicked);
  $("#add-panel").addEventListener("click", onAddPanel);
  setupDrawing();
  setupTransformPanel();
  setupCurves();
  setupGalleryFull();
  setupEaseSheet();
  setupMediaPreview();
  window.addEventListener("resize", () => { if (project) { fitStage(); renderTimeline(); } });
}

export function openEditor(p) {
  project = p;
  project.clips ??= [];
  project.layers ??= [];
  if (migrateClips(project)) ui.save(project);   // every object on its own row (correction 6)
  { const had = project.layers.some((l) => l.bk); project.layers.forEach((l) => splitBaseKeys(l, project.fps));
    if (!had && project.layers.some((l) => l.bk)) ui.save(project); }   // quick keys apart from section keys
  knownRows = new Set(project.layers.map((l) => l.id));
  sel = null;
  t = 0;
  pause();
  history = { undo: [], redo: [], last: snapshot() };
  updateUndoButtons();
  closeAddPanel(); closeGalleryFull();
  gal.visual = gal.audio = null;
  galDone.visual = galDone.audio = galBusy.visual = galBusy.audio = false;   // a new project starts with a clean gallery
  $("#screen-editor").classList.remove("mk-mode", "tf-layer", "keydrag", "trimming", "panel-open");   // nothing left over from the last project
  refreshHeader();
  requestAnimationFrame(() => { fitStage(); renderTimeline(); seek(0); });
  setTimeout(ensureProxies, 800);
}

/* «Лёгкая копия» (owner 2026-12-04: everything lagged on his 10-min 1080p anime - a key frame only every 2-10 s).
   Every video of 20 s or longer gets a 540p copy made by the phone (ProxyPlugin); one at a time, a small pill shows the
   progress over the picture. The editor switches to the copy when it is ready; the export keeps the original. */
const PX_MIN = 20;
const galleryUris = new Map();   // file name -> the gallery item it was added from (the copy reads it directly)
let pxBusy = false;
async function ensureProxies() {
  if (!isNative || !Proxy || pxBusy || !project) return;
  const seen = new Set();
  const all = [...project.clips, ...project.layers].filter((x) => x.kind === "video" && x.mediaId && (x.srcDuration || 0) >= PX_MIN);
  const todo = all.filter((x) => !seen.has(x.mediaId) && seen.add(x.mediaId) && !proxyOf(x.mediaId) && !proxyFailed(x.mediaId));
  if (!todo.length) return;
  pxBusy = true;
  const pill = document.createElement("div");
  pill.id = "px-pill"; pill.innerHTML = '<span>Лёгкая копия</span><b>0%</b><i><em></em></i>';
  document.querySelector("#screen-editor .stage-wrap")?.appendChild(pill);
  const sub = await Proxy.addListener("progress", (e) => {
    const p = Math.round((e.p || 0) * 100);
    pill.querySelector("b").textContent = `${p}%`; pill.querySelector("em").style.width = `${p}%`;
  });
  try {
    for (const x of todo) {
      pill.querySelector("b").textContent = "0%"; pill.querySelector("em").style.width = "0%";
      try {
        const blob = await getMedia(x.mediaId);
        const { path } = await Proxy.make({ id: x.mediaId, uri: galleryUris.get(x.name) || "", name: x.name || "", size: blob?.size || 0, height: 540 });
        setProxy(x.mediaId, { url: fileUrl(path) });
        swapToProxy(x.mediaId);
        ui.toast("Лёгкая копия готова: перемотка без лагов");
      } catch (err) {
        console.warn("proxy failed", err);
        setProxy(x.mediaId, { failed: true });   // not asked again for this video
        ui.dialog({ title: "Лёгкая копия не получилась", text: `${x.name || "Видео"}: ${err.message || err}\nМонтировать можно и так, просто медленнее. Пришли скрин этого окна.`, ok: "Понятно" });
      }
    }
  } finally {
    sub?.remove?.(); pill.classList.add("out"); setTimeout(() => pill.remove(), 300); pxBusy = false;
  }
}
/** Players already open on the original switch to the light copy at the same moment. */
async function swapToProxy(mediaId) {
  forgetVelMedia(mediaId);
  const url = await mediaUrl(mediaId);
  const els = [elements.get(mediaId), ...project.layers.filter((l) => l.mediaId === mediaId).map((l) => layerEls.get(l.id))];
  for (const el of els) {
    if (!el || el.tagName !== "VIDEO") continue;
    const at = el.currentTime, was = !el.paused;
    el.src = url;
    el.addEventListener("loadeddata", () => { el.currentTime = at; if (was) el.play().catch(() => {}); else el.addEventListener("seeked", () => draw(), { once: true }); }, { once: true });
  }
}

export function closeEditor() {
  pause();
  if (revJob) { revJob.cancelled = true; revJob = null; $("#rev-card").classList.add("hidden"); }
  try { if (drawing) stopDrawing(false); } catch {}
  closeTransform(); closeCurves(); closeAddPanel(); closeGalleryFull(); select(null);
  for (const el of [...elements.values(), ...layerEls.values()]) if (el.tagName === "VIDEO") { el.pause(); el.removeAttribute("src"); el.load(); }
  elements.clear();
  layerEls.clear();
  project = null;
}

export const currentProject = () => project;

function refreshHeader() {
  const p = project;
  $("#editor-name").textContent = p.name;
  $("#editor-meta").textContent = `${p.width}×${p.height} · ${p.fps} fps`;
  const q = { 1440: "2K", 2160: "4K" }[p.quality] || `${p.quality}p`;
  $("#proj-chip-text").textContent = ui.isCustomAspect(p.aspect) ? `${p.width}×${p.height}` : q;
}

/* ---------- gallery permission + import ---------- */
function androidVersion() {
  const m = navigator.userAgent.match(/Android (\d+)/);
  return m ? Number(m[1]) : 0;
}

/** Asks Android for access to photos and videos before opening the gallery. */
async function ensureGalleryPermission() {
  if (!isNative) return true;
  const alias = androidVersion() >= 13 ? "publicStorage13Plus" : "publicStorage";
  try {
    const st = await Media.checkPermissions();
    if (st[alias] === "granted" || st[alias] === "limited") return true;
    const ok = await ui.dialog({ title: "Доступ к галерее", ok: "Разрешить",
      text: "Eframe нужен доступ к фото и видео, чтобы добавлять их в проект. Файлы остаются на телефоне и никуда не отправляются." });
    if (!ok) return false;
    const res = await Media.requestPermissions({ permissions: [alias] });
    if (res[alias] === "granted" || res[alias] === "limited") return true;
  } catch (err) {
    console.error(err);
  }
  await ui.dialog({ title: "Нет доступа к галерее", ok: "Понятно",
    text: "Открой Настройки → Приложения → Eframe → Разрешения → «Фото и видео» → Разрешить. Потом нажми + ещё раз." });
  return false;
}

let replaceTarget = null, slotKey = null;
async function pickMedia(mode) {
  pause();
  if (!(await ensureGalleryPermission())) return;
  pickMode = mode;
  const input = $("#file-input");
  input.multiple = mode === "main";
  input.value = "";
  input.click();
}

async function onFilesPicked(e) { await addFiles([...e.target.files]); }

async function addFiles(files) {
  if (!files.length || !project) return;
  ui.toast(files.length > 1 ? `Добавляю ${files.length} файла…` : "Добавляю…");
  const added = [], errors = [];
  for (const file of files) {
    try {
      const mediaId = ui.uid();
      added.push({ mediaId, info: await importFile(file, mediaId) });
    } catch (err) {
      errors.push(err.message || String(err));
    }
  }
  if (pickMode === "replace" && added[0]) {   // new media, same row, place and length
    const c = project.layers.find((x) => x.id === replaceTarget);
    if (c) {
      const { mediaId, info } = added[0];
      const old = layerEls.get(c.id);
      if (old?.tagName === "VIDEO") old.pause();
      layerEls.delete(c.id);
      Object.assign(c, { mediaId, kind: info.kind, name: info.name, w: info.width, h: info.height, thumb: info.thumb, srcDuration: info.srcDuration, hasAudio: info.hasAudio, freeze: false, in: 0 });
      if (info.kind === "video") c.duration = Math.min(info.srcDuration, c.duration);
      commit(); select({ type: "layer", id: c.id }); draw();
      return ui.toast("Заменено");
    }
  }
  if (pickMode === "slot" && added[0]) {   // Импорт XML / шаблон: the picked file goes into every piece of this slot
    const { mediaId, info } = added[0], key = slotKey;
    for (const c of project.layers.filter((x) => x.slot === key)) {
      const old = layerEls.get(c.id); if (old?.tagName === "VIDEO") old.pause(); layerEls.delete(c.id);
      Object.assign(c, { mediaId, kind: info.kind, name: info.name, w: info.width, h: info.height, thumb: info.thumb, srcDuration: info.srcDuration, hasAudio: info.hasAudio, freeze: false, in: 0, slotDone: true });
      if (info.kind === "video" && info.srcDuration < c.duration) c.freeze = false;
    }
    commit(); renderTimeline(); draw(); slotPaint();
    return ui.toast("Вставлено");
  }
  if (pickMode === "overlay" && added[0]) {
    const { mediaId, info } = added[0];
    const len = info.kind === "video" ? Math.min(info.srcDuration, 5) : 3;
    addLayer({ type: "media", mediaId, kind: info.kind, name: info.name, w: info.width, h: info.height, thumb: info.thumb,
      srcDuration: info.srcDuration, in: 0, duration: len, x: 0.5, y: 0.5, scale: 0.55, rotation: 0, opacity: 1 });
  } else if (added.length) {   // full-frame pictures, each on its own row, starting at the line (owner's choice)
    const start = project.layers.length ? Math.min(t, total()) : 0;
    const rows = added.map(({ mediaId, info }) => ({ id: ui.uid(), type: "media", mediaId, kind: info.kind, name: info.name, w: info.width, h: info.height,
      thumb: info.thumb, srcDuration: info.srcDuration, hasAudio: info.hasAudio, in: 0, duration: info.kind === "video" ? info.srcDuration : 3,
      start, fit: "contain", volume: 1, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 }));
    project.layers.push(...rows);
    commit();
    select({ type: "layer", id: rows[rows.length - 1].id });
    seek(start + 0.01);
  }
  if (errors.length) await ui.dialog({ title: "Не всё добавилось", text: errors.join("\n"), ok: "Понятно" });
  else if (added.length) ui.toast(`Добавлено: ${added.length}`);
  if (added.some((a) => a.info.kind === "video" && a.info.srcDuration >= PX_MIN)) setTimeout(ensureProxies, 600);
}

/* ---------- layers ---------- */
function addLayer(l) {
  l.id = ui.uid();
  l.start ??= Math.min(t, Math.max(0, total() - 0.1));
  if (!project.clips.length && !project.layers.length) l.start = 0;
  if (l.type === "audio") project.layers.unshift(l);   // music and sounds go to the bottom row, under the picture (owner, like CapCut)
  else project.layers.push(l);   // pictures, text, shapes: the top row, drawn over everything
  commit();
  select({ type: "layer", id: l.id });
  seek(l.start + 0.01);
}

/* ---------- Ввод текста (owner 2026-12-05: «дай дизайн когда печатаешь на клавиатуре, там неудобно»): a bar right above the
   keyboard, the picture stays visible over it and the text changes there as you type; Enter = new line; ✕ undoes, ✓ keeps;
   chips under the field open the text's own windows after ✓. */
function textBar(l, { fresh = false, hint = "Текст" } = {}) {
  const old = l.text, bar = $("#tbar"), ta = $("#tbar-in"), scr = $("#screen-editor");
  ta.value = fresh ? "" : old; ta.placeholder = hint; $("#tbar-t").textContent = "";
  const grow = () => { ta.style.height = "auto"; ta.style.height = `${Math.min(ta.scrollHeight, 104)}px`; $("#tbar-n").textContent = ta.value.length ? String(ta.value.length) : ""; };
  const live = () => { l.text = ta.value.trim() ? ta.value.replace(/\s+$/, "") : (fresh ? hint : old); grow(); draw(); };
  const fit = () => requestAnimationFrame(() => { scr.style.setProperty("--tb-h", `${bar.offsetHeight}px`); fitStage(); });
  bar.querySelectorAll("[data-tbcase]").forEach((b) => b.classList.toggle("on", false));
  return new Promise((res) => {
    const done = (ok, then) => {
      bar.classList.add("hidden"); scr.classList.remove("tb-mode"); removeEventListener("resize", fit); ta.blur();
      bar.onclick = ta.oninput = null;
      if (ok && ta.value.trim()) { l.text = ta.value.replace(/[ \t]+\n/g, "\n").trim(); }
      else if (fresh) { project.layers.splice(project.layers.indexOf(l), 1); select(null); renderTimeline(); ok = false; }
      else { l.text = old; ok = false; }
      requestAnimationFrame(() => { fitStage(); draw(); });
      res(ok); if (ok) { commit(); if (then) setTimeout(() => layerTool(then, l), 60); }
    };
    bar.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return; ui.buzz();
      if (b.dataset.tb === "x") return done(false);
      if (b.dataset.tb === "ok") return done(true);
      if (b.dataset.tbgo) return done(true, b.dataset.tbgo);
      if (b.dataset.tbcase) { const up = ta.value === ta.value.toUpperCase(); ta.value = up ? ta.value.toLowerCase() : ta.value.toUpperCase(); live(); ta.focus(); return; }
    };
    ta.oninput = live;
    scr.classList.add("tb-mode"); bar.classList.remove("hidden"); grow(); fit();
    addEventListener("resize", fit);
    setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 60);
  });
}
/** Any short field (Символ, numbers): the same bar over the keyboard, the window under it hides so the picture is seen;
    live(v) shows each letter at once; resolves the text, or null on ✕ (live gets the old value back). */
function inputBar({ value = "", title = "", hint = "", max = 200, numeric = false, live = null } = {}) {
  const bar = $("#tbar"), ta = $("#tbar-in"), scr = $("#screen-editor"), sheet = $("#sheet-pick"), old = String(value);
  bar.classList.add("tb-plain"); $("#tbar-t").textContent = title; ta.maxLength = max; ta.inputMode = numeric ? "decimal" : "text";
  ta.value = old; ta.placeholder = hint; sheet.classList.add("tb-hide");
  const grow = () => { ta.style.height = "auto"; ta.style.height = `${Math.min(ta.scrollHeight, 104)}px`; $("#tbar-n").textContent = ""; };
  const fit = () => requestAnimationFrame(() => { scr.style.setProperty("--tb-h", `${bar.offsetHeight}px`); fitStage(); });
  return new Promise((res) => {
    const done = (ok) => {
      bar.classList.add("hidden"); bar.classList.remove("tb-plain"); sheet.classList.remove("tb-hide"); scr.classList.remove("tb-mode");
      removeEventListener("resize", fit); ta.blur(); bar.onclick = ta.oninput = ta.onkeydown = null; ta.maxLength = 200; ta.inputMode = "text";
      if (!ok) live?.(old);
      requestAnimationFrame(() => { fitStage(); draw(); });
      res(ok ? ta.value.replace(/\n/g, " ").trim() : null);
    };
    bar.onclick = (e) => { const b = e.target.closest("[data-tb]"); if (!b) return; ui.buzz(); done(b.dataset.tb === "ok"); };
    ta.oninput = () => { if (ta.value.includes("\n")) { ta.value = ta.value.replace(/\n/g, ""); return done(true); } grow(); live?.(ta.value); };
    ta.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); done(true); } };
    scr.classList.add("tb-mode"); bar.classList.remove("hidden"); grow(); fit(); addEventListener("resize", fit);
    setTimeout(() => { ta.focus(); ta.select(); }, 60);
  });
}
export async function addText(kind = "text") {
  pause();
  const subs = kind === "subs", st = Math.min(t, Math.max(0, total() - 0.1));
  const l = { id: ui.uid(), type: "text", text: subs ? "Субтитр" : "Текст", style: "classic", size: subs ? 0.062 : 0.11, x: 0.5, y: subs ? 0.8 : 0.45, rotation: 0, opacity: 1, duration: subs ? 2 : 3,
    start: !project.clips.length && !project.layers.length ? 0 : st };
  project.layers.push(l);   // committed only on ✓, so ✕ leaves no undo step
  select({ type: "layer", id: l.id }); seek(l.start + 0.01); renderTimeline();
  await textBar(l, { fresh: true, hint: subs ? "Субтитр" : "Текст" });
}

/* ---------- preview ---------- */
function fitStage() {
  const wrap = $(".stage-wrap");
  const availW = wrap.clientWidth - 28, availH = wrap.clientHeight - 28;
  const s = Math.min(availW / project.width, availH / project.height);
  const w = Math.floor(project.width * s), h = Math.floor(project.height * s);
  const stage = $("#stage");
  stage.style.width = `${w}px`;
  stage.style.height = `${h}px`;
  stage.classList.toggle("no-grid", !ui.settings().safeGrid);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas().width = Math.min(project.width, Math.round(w * dpr));
  canvas().height = Math.min(project.height, Math.round(h * dpr));
  draw();
}

function makeVideo(url) {
  const el = document.createElement("video");
  el.playsInline = true;
  el.preload = "auto";
  el.src = url;
  el.addEventListener("seeked", () => { if (el._pendingSeek != null) { const v = el._pendingSeek; el._pendingSeek = null; el.currentTime = v; } else draw(); });
  el.addEventListener("loadeddata", () => draw());
  el.addEventListener("seeking", () => { if (playing) perfNote("видео перемотка"); });
  el.addEventListener("waiting", () => { if (playing) perfNote("видео ждёт данные"); });
  el.addEventListener("error", () => { if (!el._warned) { el._warned = true; ui.toast("Это видео телефон не может показать. Пришли его мне — разберусь"); } });
  return el;
}

const blackCv = document.createElement("canvas"); blackCv.width = blackCv.height = 4;
const blackX = blackCv.getContext("2d", { willReadFrequently: true });
const lum = (src) => { blackX.clearRect(0, 0, 4, 4); blackX.drawImage(src, 0, 0, 4, 4); const d = blackX.getImageData(0, 0, 4, 4).data; let m = 0; for (let i = 0; i < 64; i += 4) m += d[i] + d[i + 1] + d[i + 2]; return m / 48; };
/** the video shows (near) black while the still we hold has a picture: the decoder has not given a real frame yet */
function vidBlack(el, still) {
  try { if (still._lum == null) still._lum = lum(still); return still._lum > 12 && lum(el) < 4; } catch { return false; }
}
/** play() that never shows black: Android WebView draws a starting video as black/stale for up to ~0.9 s (owner's
 *  recording 2026-12-04: 0.86 s black after ▶). A still of the current frame is shown until the first new frame arrives. */
function startVid(el) {
  if (!el.paused) return Promise.resolve();
  el._moved = false; el._lastMove = null; el._lastCT = null; el._startAt = performance.now();   // the stall watch starts afresh
  if (el.readyState >= 2 && el.videoWidth) {
    const k = Math.min(1, 720 / Math.max(el.videoWidth, el.videoHeight));
    const c = el._still ?? document.createElement("canvas");
    c.width = Math.round(el.videoWidth * k); c.height = Math.round(el.videoHeight * k);
    try { c.getContext("2d").drawImage(el, 0, 0, c.width, c.height); c._lum = null; el._still = c; el._holdStill = true; } catch { el._holdStill = false; }
  }
  // owner 2026-12-05 (still black on ▶ in 0.21.25): the first «new» frame on his phone can itself be an empty black one,
  // so the still is released only when the frame really has a picture (a 4x4 sample), or after 1.4 s (his black lasted 0.86 s)
  const release = () => { el._holdStill = false; draw(); };
  const check = () => {
    if (!el._holdStill) return;
    if (performance.now() - el._startAt > 1400 || !el._still || !vidBlack(el, el._still)) return release();
    if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(check); else setTimeout(check, 60);
  };
  if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(check);
  else el.addEventListener("playing", () => setTimeout(check, 120), { once: true });
  setTimeout(() => { if (el._holdStill) release(); }, 1500);   // never hold forever (a real cut to black shows after 1.4 s at most)
  return el.play();
}

const loadingEl = new Map();   // one <video> per media even while IndexedDB is still reading (bug hunt #4)
function elementFor(clip) {
  const el = elements.get(clip.mediaId);
  if (el) return Promise.resolve(el);
  if (!loadingEl.has("c" + clip.mediaId)) loadingEl.set("c" + clip.mediaId, elementForLoad(clip).finally(() => loadingEl.delete("c" + clip.mediaId)));
  return loadingEl.get("c" + clip.mediaId);
}
async function elementForLoad(clip) {
  let el;
  const url = await mediaUrl(clip.mediaId);
  if (!url) return null;
  if (clip.kind === "image") { el = new Image(); el.src = url; el.onload = () => draw(); }
  else el = makeVideo(url);
  elements.set(clip.mediaId, el);
  return el;
}

function layerElement(l) {
  const el = layerEls.get(l.id);
  if (el) return Promise.resolve(el);
  if (!loadingEl.has("l" + l.id)) loadingEl.set("l" + l.id, layerElementLoad(l).finally(() => loadingEl.delete("l" + l.id)));
  return loadingEl.get("l" + l.id);
}
async function layerElementLoad(l) {
  let el;
  const url = await mediaUrl(l.mediaId);
  if (!url) return null;
  if (l.type === "audio") { el = new Audio(url); el.preload = "auto";
    el.addEventListener("seeking", () => { if (playing) perfNote("МУЗЫКА перемотка"); });
    el.addEventListener("waiting", () => { if (playing) perfNote("музыка ждёт данные"); }); }
  else if (l.kind === "image") { el = new Image(); el.src = url; el.onload = () => draw(); }
  else { el = makeVideo(url); el.muted = true; }
  layerEls.set(l.id, el);
  return el;
}

function mediaSource(el) {
  if (!el) return null;
  if (el.tagName === "IMG") return el.complete && el.naturalWidth ? { img: el, w: el.naturalWidth, h: el.naturalHeight } : null;
  if (el._holdStill && el._still) return { img: el._still, w: el.videoWidth, h: el.videoHeight };   // starting: last still, not black
  if (el.readyState >= 2) { el._seen = true; return { img: el, w: el.videoWidth, h: el.videoHeight }; }
  return el._seen && el.videoWidth ? { img: el, w: el.videoWidth, h: el.videoHeight } : null;   // seeking: keep the last picture, no black flash
}

/* owner 2026-12-05 «перед запуском плеера чёрный фон»: until a video has decoded its first frame, its saved thumbnail stands
   in (blurry for a moment instead of black) */
const posters = new Map();
function posterSource(l) {
  if (!l.thumb || layerEls.get(l.id)?._seen) return null;
  let im = posters.get(l.thumb);
  if (!im) { im = new Image(); im.onload = () => { if (!playing) draw(); }; im.src = l.thumb; posters.set(l.thumb, im); if (posters.size > 40) posters.delete(posters.keys().next().value); }
  return im.complete && im.naturalWidth ? { img: im, w: l.w || im.naturalWidth, h: l.h || im.naturalHeight } : null;
}
/** Picture of another row with the same file (the other half after a cut), used until a new row's own video is ready. */
function twinSource(l) {
  for (const o of project.layers) {
    if (o === l || o.mediaId !== l.mediaId) continue;
    const src = mediaSource(layerEls.get(o.id));
    if (src) return src;
  }
  return null;
}

let snapGuides = null;
function draw() {
  if (!playing && !bfxWarmQ && project?.layers.some(needsGl)) { bfxWarmQ = true; setTimeout(() => { bfxWarm(); if (project?.layers.some((l) => l.tr)) trWarm(); efxWarm(efxIds()); }, 300); }   // compile the GL part while the user looks, not at the first joint
  if (!project) return;
  const c = canvas(), ctx = c.getContext("2d");
  const W = c.width, H = c.height;
  ctx.fillStyle = project.background;
  ctx.fillRect(0, 0, W, H);
  const main = layout(project.clips).total;
  if (t < main || (t === main && main > 0 && !playing)) {
    const hit = locate(project.clips, Math.min(t, main - 1e-4));
    const src = hit && (mediaSource(elements.get(hit.clip.mediaId)) || (!elements.get(hit.clip.mediaId)?._seen && hit.clip.thumb ? posterSource({ ...hit.clip, id: "_" }) : null));
    if (src) drawMain(ctx, hit.clip, src, hit.local, W, H);
  }
  const selLayer = getLayer();
  setTrackCtx(project.layers, project.width, project.height);   // Захват объекта
  const mattes = matteIds(project.layers);   // layers used as «Маска слоем» are not drawn themselves
  const srcOf = (l) => {
    let src = l.type === "media" ? mediaSource(layerEls.get(l.id)) : null;
    if (l.type === "media" && !src) src = twinSource(l);   // split/copy: borrow the twin's picture while its own video loads
    if (l.type === "media" && !src) { layerElement(l); src = posterSource(l); }
    return src;
  };
  for (const l of project.layers) {
    if (l.type === "audio" || l.hidden || !layerActive(l, t) || mattes.has(l.id)) continue;
    if (l.type === "fx") { if (l.fx?.kind === "beat") applyBeatLayer(ctx, l, t, projectBeats(project.layers), project.fps, project.background, getProp, playing); else if (l.fx?.kind === "efx") applyEfxLayer(ctx, l, t - l.start, getProp, project.background, playing || performance.now() < mbQuietUntil); else applyFx(ctx, l, t - l.start, (k) => getProp(l, "fx." + k, t - l.start), project.fps, project.background, playing); continue; }   // Эффект-слой
    let src = srcOf(l);
    if (l.type === "media" && !src) continue;
    if (twxOn(l) && !playing && performance.now() >= mbQuietUntil && !(mbShow.hold && mbShow.id === l.id)) {   // Twixtor: the in-between frame on pause
      const sf = sfOf(l), s = Math.max(0, Math.min(srcTime(l, t - l.start), (l.srcDuration || 1e9) - 0.001)), w = twxWindow(s, sf, l.srcDuration);
      const fr = velFrames(l.mediaId, w.idx.map((i) => (i + 0.25) / sf), () => { if (!playing) draw(); });
      const out = fr?.length >= 8 ? twxFrame(fr, s, sf, l.twx.mode) : null;
      if (out) src = out;
    }
    if (bopOn(l) && !(bopWin && bopWin.hold && bopWin.l === l && bopWin.kind !== "bass")) { const demo = bopWin?.l === l && bopWin.kind !== "bass" && !playing;   // window open on pause: it keeps bopping at 120 BPM so every change is seen
      src = bopFrame(src, l.bop, demo ? performance.now() / 1000 : t, demo ? null : projectBeats(project.layers), l.id, playing || demo ? 960 : 1280, l.kind === "video" ? srcTime(l, t - l.start) : null); }   // Вайб: zones nod on the beat
    if (bassOn(l) && !(bopWin && bopWin.hold && bopWin.l === l && bopWin.kind === "bass")) {   // «Бас»: the zone grows with the music
      const demo = bopWin?.l === l && bopWin.kind === "bass" && !playing, mus = bassMusic(l), spec = mus ? bassSpec(mus.mediaId, mediaUrl) : null;
      const tt = demo ? t + ((performance.now() / 1000) % 2) : t, ms = mus ? (tt - mus.start) * (mus.speed || 1) + (mus.in || 0) : null;
      src = bassFrame(src, l.bass, { ms, spec, beat: bopEnv(tt, projectBeats(project.layers).length ? projectBeats(project.layers) : null), st: l.kind === "video" ? srcTime(l, t - l.start) : null, key: "bs" + l.id, maxSide: playing || demo ? 960 : 1280 });
    }
    // Блюр-эффект (blurfx.js): the layer is drawn into a frame-size picture first, then smeared in one GPU pass
    const fxA = bfxOn(l) && !(mbShow.hold && mbShow.id === l.id) ? getProp(l, "bfx.amt", t - l.start) : 0;
    const trS = trStateOf(l, t, project.layers, project.fps);   // Переход на стыке: this piece's half of it
    const useFx = fxA > 0.5 || (fxA > 0 && l.bfx.type === "rgb"), useE = efxActive(l);
    const dc = useFx || trS || useE ? bfxScratch(ctx.canvas) : ctx;
    const m = l.matte?.id && project.layers.find((x) => x.id === l.matte.id && x.id !== l.id);
    if (m) drawMatted(dc, l, m, W, H, t, src, m.type === "media" ? srcOf(m) : null);
    else if (mbOn(l) && mbShow.hold && mbShow.id === l.id) drawLayer(dc, l, W, H, t, src);   // finger held on the picture: before (no blur)
    else if (mbOn(l) && (playing || performance.now() < mbQuietUntil)) {   // owner 2026-12-04: LIGHT blur while playing/scrubbing (half size, 6 samples), full on pause
      let srcs = src;
      if (l.mblur.inner && l.type === "media" && l.kind === "video" && !l.freeze)
        srcs = flowLive(l.id, src, srcTime(l, t - l.start), project.fps, mbK(l, t), l.mblur.phase, mbOpts(l));
      drawLayerMB(dc, l, W, H, t, srcs, { fps: project.fps, max: 6 });
    }
    else if (mbOn(l)) {   // Моушн-блюр: full on pause and in the export
      let srcs = src;
      if ((l.mblur.inner || l.mblur.vel) && l.type === "media" && l.kind === "video" && !l.freeze) {   // «Видео»: motion inside the video (flowblur.js)
        const st = (x) => Math.max(0, Math.min(srcTime(l, x - l.start), (l.srcDuration || 1e9) - 0.001));
        const times = [0, 1, 2, 3].map((i) => st(t + i / project.fps));   // this frame + 3 ahead: anime repeats drawings
        if (Math.abs(times[3] - times[0]) > 1e-4) {
          const fr = velFrames(l.mediaId, times, () => { if (!playing) draw(); });
          if (fr?.length >= 2) srcs = flowBlur(fr, mbK(l, t), l.mblur.phase, { ...mbOpts(l), arrows: mbShow.arrows && mbShow.id === l.id, brush: mbShow.brush && mbShow.id === l.id });
        }
      }
      drawLayerMB(dc, l, W, H, t, srcs, { fps: project.fps, max: 12 });
    }
    else drawLayer(dc, l, W, H, t, src);
    if (dc !== ctx) {
      const lite = playing || performance.now() < mbQuietUntil;
      let pic = useFx ? bfxRender(dc.canvas, l.bfx, fxA, lite) : dc.canvas;
      if (useE) pic = efxRender(pic, l.efx, t - l.start, efxGetter(l, t - l.start, getProp), lite, fxBox(l, t - l.start, W, H));   // Эффекты stack (like Alight Motion)
      const gco = ctx.globalCompositeOperation; if (l.blend) ctx.globalCompositeOperation = l.blend;   // Наложение survives the effects pass (was lost: drawn source-over)
      if (trS) drawTr(ctx, pic, trS, lite); else ctx.drawImage(pic, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.globalCompositeOperation = gco;
    }
  }
  if (snapGuides && (snapGuides.v || snapGuides.h)) {
    ctx.save(); ctx.strokeStyle = SNAP_RED; ctx.lineWidth = Math.max(1.5, W / 400);
    ctx.beginPath();
    if (snapGuides.v) { ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); }
    if (snapGuides.h) { ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); }
    ctx.stroke(); ctx.restore();
  }
  drawMotionPath(ctx, W, H);
  if (rigMode && tfItem?.rig && !playing && layerActive(tfItem, t)) {   // Кости: skeleton over the picture (never exported)
    const local = t - tfItem.start, l = layerAt(tfItem, local);
    drawRigOverlay(ctx, l, layerBox(ctx, l, W, H), W, H, local, tfTool, rigSel);
  }
  if (rigMode && tfItem?.type === "model3d" && tfTool === "bone3" && !playing && layerActive(tfItem, t)) drawModelDots(ctx, W, H);
  if (false && selLayer && selLayer.type !== "audio" && layerActive(selLayer, t)) {   // no dashed outline around the selected object (owner 2026-11-29)
    const cur = layerAt(selLayer, t - selLayer.start);
    const box = layerBox(ctx, cur, W, H);
    ctx.save();
    ctx.translate(cur.x * W, cur.y * H);
    ctx.rotate(((cur.rotation || 0) * Math.PI) / 180);
    ctx.strokeStyle = "#d8bd8a"; ctx.lineWidth = Math.max(2, W / 300); ctx.setLineDash([W / 60, W / 90]);
    const bw = box.w * (cur.sx ?? 1), bh = box.h * (cur.sy ?? 1);
    ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
  }
}

/** Thin red trajectory of the selected item while it has position keys (owner: "ниточка" like Alight Motion). */
function drawMotionPath(ctx, W, H) {
  const it = getLayer() || getClip();
  if (!it || playing || !(it.kf?.x?.length > 1 || it.kf?.y?.length > 1 || it.bk?.x?.length > 1 || it.bk?.y?.length > 1)) return;
  const len = isClipItem(it) ? clipLength(it) : it.duration;
  ctx.save();
  ctx.strokeStyle = SNAP_RED; ctx.lineWidth = Math.max(1.2, W / 500); ctx.globalAlpha = 0.9;
  ctx.beginPath();
  const N = Math.min(240, Math.max(30, Math.round(len * 30)));
  for (let i = 0; i <= N; i++) {
    const l = (len * i) / N, x = getProp(it, "x", l) * W, y = getProp(it, "y", l) * H;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#fff";
  for (const k of keyTimes(it, project.fps)) {
    const x = getProp(it, "x", k) * W, y = getProp(it, "y", k) * H, r = Math.max(3, W / 160);
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** Jump to time `to` (seconds) while paused. */
export async function seek(to, { scroll = true } = {}) {
  if (!project) return;
  t = Math.max(0, Math.min(to, total()));
  updateClock(scroll);
  syncLayerVideos(false);
  const main = layout(project.clips).total;
  const hit = t < main ? locate(project.clips, t) : null;
  if (!hit) return draw();
  const el = await elementFor(hit.clip);
  if (!el) return;
  if (hit.clip.kind === "video") {
    const target = hit.clip.freeze ? hit.clip.in : Math.min(hit.clip.in + hit.local, hit.clip.out - 0.001);
    if (Math.abs(el.currentTime - target) > 0.5 / project.fps) {
      if (el.seeking) el._pendingSeek = target; else el.currentTime = target;
    } else draw();
  } else draw();
}

/** The piece right before `l` that plays the same file without a gap (a plain cut): `l` can simply keep its player.
 *  Owner 2026-12-04 (0.21.12, Redmi): with transitions on every joint playback stopped at the first joint and the music
 *  stuttered; even the screen recorder failed. Every piece had its own <video> of the same file (2-3 decoders at once,
 *  pre-rolled), and a phone that runs out of decoders freezes one of them - the frozen one held the clock forever. */
const plainVid = (l) => l.type === "media" && l.kind === "video" && !l.freeze && !(l.kf?.speed?.length);
let chainMemo = new Map();   // cleared every sync: 50 pieces x their chains every frame would cost the phone ~1-2 ms
function chainPrev(l) {
  if (chainMemo.has(l)) return chainMemo.get(l);
  const r = chainPrevFind(l); chainMemo.set(l, r); return r;
}
function chainPrevFind(l) {
  if (!plainVid(l)) return null;
  for (const o of project.layers) {
    if (o === l || o.mediaId !== l.mediaId || !plainVid(o) || (o.speed || 1) !== (l.speed || 1)) continue;
    if (Math.abs(o.start + o.duration - l.start) < 0.02 && Math.abs(srcTime(o, o.duration) - srcTime(l, 0)) < 0.06) return o;
  }
  return null;
}
/** Some earlier piece of the same unbroken run already has a player (it will be handed on, piece by piece). */
function chainHasPlayer(l) {
  for (let p = chainPrev(l), n = 0; p && n < 64; p = chainPrev(p), n++) if (layerEls.get(p.id) || loadingEl.has("l" + p.id)) return true;
  return false;
}
/** Hands the player of a finished piece to the piece that continues it: no new decoder, no seek, no start at the cut. */
function handOverPlayers() {
  for (const l of project.layers) {
    if (!layerActive(l, t) || !plainVid(l)) continue;
    const prev = chainPrev(l), pe = prev && layerEls.get(prev.id);
    if (!pe || layerActive(prev, t) || pe === layerEls.get(l.id)) {
      // after a jump back (or any jump) the piece has no player but another piece of the same file holds an idle one:
      // borrow it and seek, instead of opening one more decoder
      if (layerEls.get(l.id) || loadingEl.has("l" + l.id)) continue;
      const o = project.layers.find((o) => o !== l && o.mediaId === l.mediaId && plainVid(o) && layerEls.get(o.id)?.tagName === "VIDEO"
        && !layerActive(o, t) && !(o.start > t && o.start - t < 1.5));
      if (!o) continue;
      const el = layerEls.get(o.id); layerEls.delete(o.id); layerEls.set(l.id, el);
      const want = Math.min(srcTime(l, t - l.start), l.srcDuration - 0.001);
      if (Math.abs(el.currentTime - want) > 0.05) { if (el.seeking) el._pendingSeek = want; else el.currentTime = want; }
      continue;
    }
    const own = layerEls.get(l.id);
    if (own && own.tagName === "VIDEO") { own.pause(); own.removeAttribute("src"); own.load(); }
    layerEls.set(l.id, pe); layerEls.delete(prev.id);
  }
}

/** Keeps overlay videos at the right frame: seeks when paused, plays muted while the timeline plays. */
function syncLayerVideos(isPlaying) {
  chainMemo = new Map();
  handOverPlayers();
  for (const l of project.layers) {
    const isAudio = l.type === "audio";
    if (!isAudio && (l.type !== "media" || l.kind !== "video")) continue;
    const el = layerEls.get(l.id);
    // PRE-ROLL (owner 2026-12-04 screen recording: playback stalled ~0.5 s at every cut). Each piece after a cut has its own
    // player, and it was created and seeked only when the line reached it. Now the next piece (starting within 1.5 s) gets
    // its player early, parked on its first frame, so the cut only has to press play.
    const soon = !isAudio && l.start > t && l.start - t < 1.5 && !chainHasPlayer(l);   // a plain cut: it takes over the running player, no pre-roll
    if (!el) { if (layerActive(l, t) || soon) layerElement(l); continue; }
    if (soon && !layerActive(l, t)) {
      const first = l.freeze ? l.in : Math.min(srcTime(l, 0), l.srcDuration - 0.001);
      // Owner's recording 2026-12-04: after every joint the new piece stood still 0.3-0.6 s - the phone needs that long
      // to start a paused video. Now it already plays (muted, unseen) 0.6 s before its cut, from the frame that lands
      // exactly on the cut, so at the cut it is running. Only when the file has those frames before its start.
      // the player stands still for startLag after play() (learned on this phone), so it is started that much earlier,
      // from the frame that will be showing when it starts to move: at the cut it is exactly on its first frame
      const lead = l.start - t, sp = Math.max(0.1, Math.min(10, speedAt(l, 0))), want = first - (lead - startLag) * sp;
      if (isPlaying && !l.freeze && lead < startLag + 0.4 && want >= 0 && !(l.kf?.speed?.length)) {
        el.muted = true; el.playbackRate = sp;
        if (el.paused) { if (Math.abs(el.currentTime - want) > 0.08) el.currentTime = want; startVid(el).catch(() => {}); }
        else if (!el.seeking && !starting(el) && Math.abs(el.currentTime - (first - lead * sp)) > 0.25) el.currentTime = first - lead * sp;   // running but off
        continue;
      }
      if (!el.paused) el.pause();
      if (!el.seeking && Math.abs(el.currentTime - first) > 0.5 / project.fps) el.currentTime = first;
      continue;
    }
    if (!layerActive(l, t)) {
      if (!el.paused) el.pause();
      // far from the line: free the player (phones have few video decoders; 10 pieces = 10 players of one 1080p file)
      // owner 2026-12-04: the screen recorder failed ONLY inside Eframe - every idle player still holds one of the phone's
      // few hardware video codecs, and the recorder needs one too. Now any piece away from the line lets its player go
      // (playing or paused, however few there are); a piece about to start keeps it (pre-roll / hand-over).
      if (!isAudio && (t > l.start + l.duration + 0.5 || l.start - t > 2)) { el.removeAttribute("src"); el.load(); layerEls.delete(l.id); }
      continue;
    }
    const vol = soundVol(l, t - l.start, l.duration);   // up to 200 %, fades of the sound (owner 2026-12-03)
    if (isAudio) setElVol(el, vol);
    else { el.muted = !!el._noSound || !!l.hidden || !!l.muted || !l.hasAudio || vol === 0 || !!l.freeze; setElVol(el, vol); if (!isPlaying || el.paused || el.seeking) el.playbackRate = Math.max(0.1, Math.min(10, speedAt(l, t - l.start))); }   // video rows play their own sound; while running the drift nudge below sets the speed
    if (l.hidden && isAudio) setElVol(el, 0);
    if (isAudio) { el.muted = !!l.muted || !!l.hidden; el.playbackRate = Math.max(0.1, Math.min(10, speedAt(l, t - l.start))); }
    const target = l.freeze ? l.in : Math.min(srcTime(l, t - l.start), l.srcDuration - 0.001);
    if (l.freeze) { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - target) > 0.5 / project.fps) el.currentTime = target; continue; }
    if (isPlaying) {
      if (isAudio && el.paused && startHold()) continue;   // ▶: the music waits until the picture moves (max 1.5 s)
      if (el.paused) {
        if (Math.abs(el.currentTime - target) > 0.15) el.currentTime = target;   // a pre-rolled piece already stands there: no second seek
        // the phone may refuse to start a video with sound: then play it muted rather than leave it frozen
        // only a real "sound not allowed" mutes it; any other refusal (a seek or pause racing the start, common after the end
        // on Android) is retried with sound - it used to mute the row forever (owner 2026-12-01: sound gone on replay)
        startVid(el).catch((err) => {
          if (err?.name === "NotAllowedError" && !el.muted) { el.muted = true; el._noSound = true; el.play().catch(() => {}); }
          else if (playing) setTimeout(() => { if (playing && el.paused && layerActive(l, t)) el.play().catch(() => {}); }, 60);
        });
      }
      else if (!isAudio && (stalled(el), starting(el))) { /* still starting: a seek now would only restart the wait */ }
      else if (Math.abs(el.currentTime - target) > (isAudio ? 1.2 : 0.6) && !el.seeking) { el.currentTime = target; if (!isAudio) el._startAt = performance.now(), el._moved = false, el._lastCT = null; }   // re-seeking every frame made the sound cut out
      else if (!isAudio && !el.seeking) {   // a small drift: catch up by speed (a seek would stall the picture again)
        const sp = Math.max(0.1, Math.min(10, speedAt(l, t - l.start))), d = target - el.currentTime;
        el.playbackRate = Math.abs(d) > 0.06 ? Math.max(0.1, sp * (1 + Math.max(-0.25, Math.min(0.25, d * 1.5)))) : sp;
      }
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - target) > 0.5 / project.fps) { if (el.seeking) el._pendingSeek = target; else el.currentTime = target; }
    }
  }
}

function updateClock(scroll) {
  setKeyZone(playing ? 0 : KEY_ZONE_PX / pxPerSec);   // the key zone follows the zoom
  updateKfButton();
  const lc = (getLayer() || getClip()) && localOf(getLayer() || getClip());
  document.querySelectorAll(".kf-mark").forEach((m) => {
    const on = keyNear(Number(m.dataset.kt), lc, project.fps);
    if (on && !m.classList.contains("on")) {   // the line has just reached this key: a tick, no animation (owner)
      if (!playing && navigator.vibrate && ui.settings().haptics) navigator.vibrate(4);
    }
    m.classList.toggle("on", on);
  });
  if (tfItem) paintTransform(true);
  openMask._repaint?.();   // the mask frame follows the object while the line moves
  openTrackWin._repaint?.();
  openVolume._repaint?.();
  openFlipRot._repaint?.();
  if (cvItem) { const from = currentSeg()?.from || null; if (from !== updateClock._seg) { updateClock._seg = from; renderCurves(); } }
  $("#timecode").textContent = `${fmtTime(t, project.fps)} / ${fmtTime(total(), project.fps)}`;
  if (scroll) {
    const sc = $("#tl-scroll");
    const x = Math.round(t * pxPerSec);
    if (Math.abs(sc.scrollLeft - x) >= 1) { lastScrollSet = x; sc.scrollLeft = x; }
  }
}

/* ---------- playback ---------- */
/* «Отчёт» (owner 2026-12-04: lags/pauses on his phone, screen recording impossible): every ▶ collects what went wrong -
   slow frames, seeks (a seek = a stumble), players held, errors. Hold ▶ 0.7 s: the report is copied to paste in the chat. */
let perf = null, lpPlay = false;
const perfNote = (kind, extra = "") => { if (perf && perf.ev.length < 400) perf.ev.push(`${t.toFixed(2)} ${kind}${extra ? " " + extra : ""}`); };
function perfReport() {
  if (!perf) return "Сначала нажми ▶ и дай видео поиграть";
  const f = perf.ft.slice().sort((a, b) => a - b), q = (k) => f[Math.min(f.length - 1, Math.floor(f.length * k))] || 0;
  const tr = project.layers.filter((l) => l.tr).length, fx = project.layers.filter((l) => l.efx?.length || l.bfx?.on || l.mblur?.on).length;
  return [`Eframe ${window.EFRAME_VERSION || ""} отчёт`, navigator.userAgent.replace(/.*Android/, "Android").slice(0, 60),
    `проект ${project.width}x${project.height} ${project.fps}fps, кусков ${project.layers.length}, переходов ${tr}, с эффектами ${fx}`,
    `кадров ${f.length} за ${perf.secs.toFixed(1)} с; кадр p50 ${q(0.5).toFixed(0)} мс, p95 ${q(0.95).toFixed(0)}, макс ${q(1).toFixed(0)}`,
    `медленных (>60 мс): ${f.filter((x) => x > 60).length}, плееров макс ${perf.maxEls}`,
    ...perf.ev].join("\n");
}
async function copyReport() {
  const txt = perfReport();
  try { await navigator.clipboard.writeText(txt); ui.toast("Отчёт скопирован: вставь его в чат"); }
  catch { ui.dialog({ title: "Отчёт", text: txt + "\n\nСделай скрин этого окна", ok: "Понятно" }); }
}
export function togglePlay() { if (lpPlay) { lpPlay = false; return; } playing ? pause() : play(); }

function play() {
  if (!project || total() <= 0) return ui.toast("Сначала добавь видео: кнопка +");
  if (t >= total() - 0.01) t = 0;
  for (const el of layerEls.values()) el._noSound = false;   // every ▶ gives the sound a fresh chance
  if (project.layers.some(needsGl)) bfxWarm(canvas().width, canvas().height);   // GL canvas at the playback size now, not at the first joint
  if (project.layers.some((l) => l.tr)) trWarm(canvas().width, canvas().height);
  efxWarm(efxIds());
  playing = true;
  perf = { ft: [], ev: [], secs: 0, maxEls: 0 }; playStartTs = performance.now();
  activeClipId = null;
  lastFrameTs = performance.now();
  setPlayIcon();
  requestAnimationFrame(tick);
}

export function pause() {
  playing = false; playStopAt = null;
  for (const el of [...elements.values(), ...layerEls.values()]) if ((el.tagName === "VIDEO" || el.tagName === "AUDIO") && !el.paused) el.pause();
  activeClipId = null;
  if (project) { setPlayIcon(); requestAnimationFrame(() => { if (project && !playing) draw(); }); }   // full motion blur on the still frame
}

function setPlayIcon() {
  $("#play-btn .i-play").classList.toggle("hidden", playing);
  $("#play-btn .i-pause").classList.toggle("hidden", !playing);
}

/* A frame that throws must never stop playback (owner 2026-12-04: the picture froze at a transition while the sound went
   on). The error is shown once so a screenshot tells what broke on the phone. */
let tickErr = "";
async function tick(now) {
  if (!playing || !project) return;
  try { await tickBody(now); }
  catch (err) {
    console.error(err);
    const m = String(err?.message || err).slice(0, 160);
    perfNote("ошибка", m);
    if (m !== tickErr) { tickErr = m; ui.toast("Ошибка кадра: " + m); }
    if (playing) requestAnimationFrame(tick);
  }
}
async function tickBody(now) {
  if (perf && perf.ft.length < 20000) { const ms = now - lastFrameTs; perf.ft.push(ms); perf.secs += ms / 1000; if (ms > 120) perfNote("пауза", Math.round(ms) + " мс"); perf.maxEls = Math.max(perf.maxEls, layerEls.size + elements.size); }
  const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
  lastFrameTs = now;
  const end = total();
  const main = layout(project.clips).total;
  const hit = t < main ? locate(project.clips, t) : null;
  const el = hit && elements.get(hit.clip.mediaId);
  if (hit && !el) { await elementFor(hit.clip); requestAnimationFrame(tick); return; }

  if ((hit?.clip.id ?? null) !== activeClipId) {
    for (const other of elements.values()) if (other !== el && other.tagName === "VIDEO" && !other.paused) other.pause();
    activeClipId = hit?.clip.id ?? null;
    if (hit?.clip.kind === "video") {
      el.currentTime = hit.clip.freeze ? hit.clip.in : hit.clip.in + hit.local;
      setElVol(el, soundVol(hit.clip, hit.local, clipLength(hit.clip)));
      el.muted = (hit.clip.volume ?? 1) === 0 && !volChanges(hit.clip);
      if (hit.clip.freeze) el.pause(); else el.play().catch(() => {});
    }
  }

  if (hit?.clip.kind === "video" && volChanges(hit.clip)) setElVol(el, soundVol(hit.clip, hit.local, clipLength(hit.clip)));   // keys / fades follow the clock
  if (hit?.clip.kind === "video" && !hit.clip.freeze && !el.paused && !el.seeking && el.readyState >= 2) {
    t = hit.start + (el.currentTime - hit.clip.in);
    if (el.currentTime >= hit.clip.out - 0.02 || el.ended) t = hit.start + clipLength(hit.clip) + 1e-4;
  } else if (!hit || hit.clip.kind === "image" || hit.clip.freeze) {
    // a playing video row drives the clock (like the old main track): the picture never fights a separate timer
    const m = videoMaster();
    if (m) {
      const nt = m.l.start + (m.el.currentTime - (m.l.in || 0)) / (m.l.speed || 1);
      t = nt > t - 0.5 && nt < t + 0.5 ? Math.max(t, nt) : t + dt;   // never jumps back; a stalled video holds the line
    } else if (!startHold()) t += dt;
  }

  if (t >= end) { t = end; pause(); updateClock(true); draw(); return; }
  if (playStopAt && t >= playStopAt.t) { const f = playStopAt.then; playStopAt = null; clearTimeout(trPlayTimer); pause(); f?.(); return; }
  syncLayerVideos(true);
  updateClock(true);
  draw();
  requestAnimationFrame(tick);
}

/** The video row that plays right now and can lead the clock (constant speed, not frozen, picture ready). */
function videoMaster() {
  // MUSIC leads when it plays (owner 2026-12-04, 0.21.13: «у музыки проблема, при некоторых переходах играет заново или
  // обрывается»): a video that stumbled at a transition used to lead, and the music was re-seeked after it. Sound is cheap
  // for the phone and never stumbles; videos follow it (syncLayerVideos nudges their speed instead of seeking).
  for (const audioPass of [true, false]) for (let i = project.layers.length - 1; i >= 0; i--) {
    const l = project.layers[i];
    const isVid = l.type === "media" && l.kind === "video";
    if (audioPass ? l.type !== "audio" || l.muted : !isVid) continue;
    if (l.hidden || l.freeze || l.kf?.speed?.length || !layerActive(l, t)) continue;
    const el = layerEls.get(l.id);
    if (el && !el.paused && !el.seeking && el.readyState >= 2 && !stalled(el)) return { l, el };
  }
  return null;
}
let playStartTs = 0;
/** Right after ▶ the line and the music wait for the videos under the line to really move (a phone needs up to ~0.9 s),
 *  so the first seconds are not out of step; never longer than 1.5 s. */
function startHold() {
  if (performance.now() - playStartTs > 1500) return false;
  return project.layers.some((l) => { const el = l.type === "media" && l.kind === "video" && !l.hidden && !l.freeze && layerActive(l, t) && layerEls.get(l.id);
    return el && (el.paused || el.seeking || el.readyState < 2 || starting(el)); });
}
let startLag = 0.5;   // seconds this phone needs from play() to the first moving frame (learned; Redmi ~0.3-0.9)
const starting = (el) => el._startAt && !el._moved && performance.now() - el._startAt < 1600;
/** A player that says "playing" but whose time has not moved for 0.3 s (a phone short of decoders): it must not hold
 *  the clock - the line runs on, and syncLayerVideos re-seeks / restarts it. */
function stalled(el) {
  const now = performance.now();
  if (el._lastMove == null) el._lastMove = now;
  if (el.currentTime !== el._lastCT) {
    if (el._lastCT != null && !el._moved) {   // first real movement since ▶: learn how long this phone takes to start a player
      el._moved = true;
      if (el._startAt && !el.paused) { const lag = (now - el._startAt) / 1000; startLag = Math.max(0.05, Math.min(1.5, startLag * 0.7 + lag * 0.3)); perfNote("старт плеера", Math.round(lag * 1000) + " мс"); }
    }
    el._lastCT = el.currentTime; el._lastMove = now; return false;
  }
  const st = now - el._lastMove > (el._moved ? 300 : 1500);   // a player still starting gets 1.5 s (Android needs up to ~0.9 s)
  if (st && !el._stNoted) { el._stNoted = true; perfNote(el.tagName === "AUDIO" ? "МУЗЫКА застряла" : "видео застряло"); } else if (!st) el._stNoted = false;
  return st;
}

/* ---------- timeline ---------- */
/** Beat marks stay on the music bar after «Найти биты» (owner 2026-12-04: «он должен оставить эти следы», like CapCut). */
function beatTicks(l) {
  if (l.type !== "audio" || !l.beats?.list?.length) return "";
  const on = new Set(projectBeats(project.layers).map((x) => Math.round(x * 100))), sp = l.speed || 1;
  let h = "";
  for (const [s0] of l.beats.list) {
    const tt = l.start + (s0 - (l.in || 0)) / sp;
    if (tt < l.start || tt > l.start + l.duration) continue;
    h += `<i class="bar-beat${on.has(Math.round(tt * 100)) ? " on" : ""}" style="left:${(tt - l.start) * pxPerSec}px"></i>`;
  }
  return h;
}
function renderTimeline() {
  $("#screen-editor").classList.toggle("empty-project", !project?.clips.length && !project?.layers.length);
  if (!project) return;
  const sc = $("#tl-scroll");
  const half = sc.clientWidth / 2;
  const end = total();
  $("#tl-inner").style.width = `${half * 2 + end * pxPerSec}px`;
  const track = $("#track");
  track.style.left = `${half}px`;
  track.innerHTML = project.clips.map((c) => {
    const len = clipLength(c);
    const on = sel?.type === "clip" && sel.id === c.id;
    return `<div class="clip ${on ? "sel" : ""} ${on && c.id !== lastSelDrawn ? "fresh-sel" : ""}" data-id="${c.id}" style="width:${Math.max(4, len * pxPerSec - 2)}px;background-image:url(${c.thumb})">
      <span class="clip-kind">${c.kind === "video" ? (c.hasAudio ? "♪ видео" : "видео") : "фото"}</span>
      <span class="clip-len">${len.toFixed(1)}s</span>${on ? '<i class="trim-h l" data-trim="l"></i><i class="trim-h r" data-trim="r"></i>' : ""}</div>`;
  }).join("");
  const rows = [];   // top row = drawn on top; pieces with one lane (Магнит) share a row, like CapCut's line
  for (const l of [...project.layers].reverse()) { const k = laneOf(l), r = rows.find((x) => x.key === k); if (r) r.items.push(l); else rows.push({ key: k, items: [l] }); }
  const fresh = new Set(rows.filter((r) => knownRows && !knownRows.has(r.key)).map((r) => r.key));
  knownRows = new Set(rows.map((r) => r.key));
  const ICO = { text: "text", shape: "spark", shape3d: "cube", model3d: "bones", audio: "audio", media: "media", fx: "fxlayer" };
  const barOf = (l) => {
    const on = sel?.type === "layer" && sel.id === l.id;
    const label = l.type === "fx" ? `<i class="fx-ic">${svg("fxlayer")}</i>${escapeHtml(fxName(l))}`
      : l.type === "text" ? escapeHtml(l.text.split("\n")[0]).slice(0, 24)
      : l.type === "shape3d" ? `3D ${SHAPES.find((s) => s.id === l.obj.shape)?.name || ""}`
      : l.type === "model3d" ? "3D-модель"
      : l.type === "shape" ? (SHAPES_2D.find((s) => s.id === l.shape)?.name || "Фигура")
      : l.type === "audio" ? escapeHtml(l.name || "Звук").slice(0, 26)
      : l.drawing ? "Рисунок" : l.fit ? (l.kind === "video" ? "Видео" : "Фото") : "Наложение";
    const bg = l.type === "media" ? `background-image:url(${l.thumb})` : "";
    const thumb = l.type === "media" && l.thumb ? `<i class="lthumb" style="background-image:url(${l.thumb})"></i>` : `<i class="lthumb ico">${svg(ICO[l.type] || "media")}</i>`;
    return { thumb, html: `<div class="lbar ${l.type} ${on ? "sel" : ""} ${on && l.id !== lastSelDrawn ? "fresh-sel" : ""}" data-lid="${l.id}" style="left:${half + l.start * pxPerSec}px;width:${Math.max(24, l.duration * pxPerSec)}px;${bg}"><span>${l.rev ? `<i class="rev-mark">${svg("reverse")}</i>` : ""}${label}</span>${revJob?.lid === l.id && revJob.hidden ? revBadge() : ""}${beatTicks(l)}${on && l.id !== trEditId ? '<i class="trim-h l" data-trim="l"></i><i class="trim-h r" data-trim="r"></i>' : ""}</div>` };
  };
  $("#layer-rows").innerHTML = rows.map(({ key, items }) => {
    const first = items[0], on = items.some((l) => sel?.type === "layer" && sel.id === l.id), bars = items.map(barOf);
    const byTime = [...items].sort((a, b) => a.start - b.start);   // joints between pieces end to end (CapCut's transition marks)
    const isSel = (x) => sel?.type === "layer" && sel.id === x.id;   // the selected piece shows its trim handles there instead
    const joints = byTime.slice(1).filter((l, i) => Math.abs(byTime[i].start + byTime[i].duration - l.start) < 1.5 / project.fps && ((!isSel(l) && !isSel(byTime[i])) || l.id === trEditId))
      .map((l) => `<button class="ljoint ${trOf(l.tr) ? "has-tr" : ""}" data-joint="${l.id}" style="left:${half + l.start * pxPerSec}px" aria-label="Переход">${trOf(l.tr) ? svg("trjoint") : "<i></i>"}</button>`).join("");
    return `<div class="lrow ${on ? "cur" : ""} ${items.every((l) => l.hidden) ? "off" : ""} ${fresh.has(key) ? "row-in" : ""}" data-row="${key}">
      <div class="lhead"><button class="leye" data-eye="${first.id}" aria-label="Показать или скрыть">${svg(first.hidden ? "eyeoff" : "eye")}</button>${bars[0].thumb}</div>
      ${bars.map((b) => b.html).join("")}${joints}
      <button class="lgrip" data-grip="${first.id}" aria-label="Переставить"><svg viewBox="0 0 24 24"><path d="M4 8h16M4 12h16M4 16h16"/></svg></button></div>`;
  }).join("");
  lastSelDrawn = sel?.id ?? null;   // edge handles pop in only for a newly picked object, not on every rebuild (audit 2026-11-30)
  $("#tl-inner").style.height = `${36 + rows.length * 30 + 70}px`;   // rows = lines, not pieces
  drawRuler(half, end);
  renderKeyMarks();
  paintVolRow();
  rowPaint?.();
  const empty = !project.clips.length && !project.layers.length;


  updateSelBar();
  updateClock(true);
}

let knownRows = null, lastSelDrawn = null;   // rows already on screen: only new ones animate in
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function drawRuler(half, end) {
  const ruler = $("#ruler");
  ruler.style.width = $("#tl-inner").style.width;
  const every = pxPerSec >= 120 ? 0.5 : pxPerSec >= 50 ? 1 : pxPerSec >= 25 ? 2 : 5;
  let html = "";
  const stop = Math.max(end, 1) + every;
  for (let s = 0; s <= stop; s += every) {
    const x = half + s * pxPerSec;
    html += `<i class="major" style="left:${x}px"></i><em style="left:${x}px">${Number.isInteger(s) ? s : s.toFixed(1)}s</em>`;
    html += `<i style="left:${x + (every * pxPerSec) / 2}px"></i>`;
  }
  // Метки бита: sand dots = picked by the mode, grey = skipped; tap one in the Биты window to remove it
  for (const b of rulerBeats(project.layers)) html += `<b class="beat-dot${b.on ? " on" : ""}" data-bdot="${b.id}:${b.s}" style="left:${half + b.t * pxPerSec}px"></b>`;
  ruler.innerHTML = html;
}

let mbQuietUntil = 0, mbQuietT = 0;
function onScroll() {
  const sc = $("#tl-scroll");
  if (sc.scrollLeft === lastScrollLeft) return; // vertical scroll only
  lastScrollLeft = sc.scrollLeft;
  mbQuietUntil = performance.now() + 200; clearTimeout(mbQuietT); mbQuietT = setTimeout(() => { if (!playing && project) draw(); }, 230);
  if (Math.abs(sc.scrollLeft - lastScrollSet) < 1) return;
  lastScrollSet = -1;
  if (playing) pause();
  seek(sc.scrollLeft / pxPerSec, { scroll: false });
  // key zone (owner): when the line stops near a key of the selected object, it slides onto the key, so every
  // change made now lands on that key
}
let keyCatchT = 0;
const KEY_ZONE_PX = 14;
function catchKey() {
  if (playing || keyDrag || trimDrag || !project) return;
  const it = getLayer() || getClip();
  if (!it) return;
  const start = t - localOf(it);
  let best = null;
  for (const k of sectionKeyTimes(it)) {
    const d = Math.abs(start + k - t) * pxPerSec;
    if (d > 0.5 && d < KEY_ZONE_PX && (!best || d < best.d)) best = { d, at: start + k };
  }
  if (!best) return;
  if (navigator.vibrate && ui.settings().haptics) navigator.vibrate(5);
  glideTo(best.at);
}

/** Moves just the selected bar (and its keys) while a finger drags; the full timeline is rebuilt when the finger lets go. */
let geomRaf = 0;
function updateBarGeom(it) {
  if (geomRaf) return;
  geomRaf = requestAnimationFrame(() => {
    geomRaf = 0;
    const bar = document.querySelector(`.lbar[data-lid="${it.id}"]`);
    if (!bar) return renderTimeline();
    const half = $("#tl-scroll").clientWidth / 2;
    bar.style.left = `${half + it.start * pxPerSec}px`;
    bar.style.width = `${Math.max(24, it.duration * pxPerSec)}px`;
    const end = total(), inner = $("#tl-inner");
    const need = half * 2 + end * pxPerSec;
    if (parseFloat(inner.style.width) < need) inner.style.width = `${need}px`;
    renderKeyMarks();
    draw();
  });
}
/** Snaps a time to the line and to the edges of other rows (8 px), with a light tick. */
function snapTime(v, it, state) {
  const pts = [0, t, ...project.layers.filter((x) => x !== it).flatMap((x) => [x.start, x.start + x.duration]), ...projectBeats(project.layers)];
  let hit = null;
  for (const p of pts) if (Math.abs(v - p) * pxPerSec < 6) { hit = p; break; }
  if (hit !== null && state.snap !== hit && navigator.vibrate && ui.settings().haptics) navigator.vibrate(6);
  state.snap = hit;
  return hit ?? v;
}

/* trim by dragging the edges of the selected item (owner: no "Длина" button, like CapCut) */
let trimDrag = null, trimEndAt = 0;
function setupTrim() {
  const sc = $("#tl-scroll");
  sc.addEventListener("pointerdown", (e) => {
    const h = e.target.closest("[data-trim]");
    if (!h || !project) return;
    e.preventDefault(); e.stopPropagation();
    pause();
    const it = getClip() || getLayer();
    if (!it) return;
    trimDrag = { side: h.dataset.trim, x: e.clientX, id: e.pointerId, it, t0: t, s: structuredClone({ in: it.in, out: it.out, duration: it.duration, start: it.start, kf: it.kf, bk: it.bk }) };
    h.setPointerCapture?.(e.pointerId);
    $("#screen-editor").classList.add("trimming");
  }, true);
  sc.addEventListener("pointermove", (e) => {
    if (!trimDrag || e.pointerId !== trimDrag.id) return;
    e.preventDefault();
    let d = (e.clientX - trimDrag.x) / pxPerSec;
    const { it, s, side } = trimDrag;
    if (!project.clips.includes(it)) {   // the moving edge sticks to the line / other rows
      const edge = side === "l" ? s.start + d : s.start + s.duration + d;
      d += snapTime(edge, it, trimDrag) - edge;
    }
    const isClip = !!project.clips.includes(it);
    if (isClip && it.kind === "video") {
      if (side === "l") it.in = Math.max(0, Math.min(s.out - MIN_CLIP, s.in + d));
      else it.out = Math.max(s.in + MIN_CLIP, Math.min(it.srcDuration || s.out, s.out + d));
    } else if (isClip) {
      it.duration = Math.max(MIN_CLIP, Math.min(60, s.duration + (side === "l" ? -d : d)));
    } else if (side === "l") {
      const nd = Math.max(MIN_CLIP, Math.min(s.duration + s.start, s.duration - d));
      it.start = s.start + (s.duration - nd); it.duration = nd;
      if (it.kind === "video" && s.in != null) it.in = Math.max(0, s.in + (s.duration - nd) * (it.speed || 1));
    } else {
      const max = (it.kind === "video" || it.type === "audio") && it.srcDuration ? (it.srcDuration - (it.in || 0)) / (it.speed || 1) : 600;
      it.duration = Math.max(MIN_CLIP, Math.min(max, s.duration + d));
    }
    // left edge: the keys stay where they were in the picture, so they shift inside the item
    const shift = side !== "l" ? 0 : isClip ? (it.kind === "video" ? (it.in || 0) - (s.in || 0) : 0) : it.start - s.start;
    if (s.kf) it.kf = Object.fromEntries(Object.entries(s.kf).map(([p, list]) => [p, list.map((k) => ({ ...k, t: k.t - shift }))]));
    if (s.bk) it.bk = Object.fromEntries(Object.entries(s.bk).map(([p, list]) => [p, list.map((k) => ({ ...k, t: k.t - shift }))]));
    const start = isClip ? layout(project.clips).starts[project.clips.indexOf(it)] : it.start;
    const len = isClip ? clipLength(it) : it.duration;
    const info = $("#kd-info");
    info.innerHTML = `<span><small>Начало</small> ${fmtTime(start, project.fps)}</span><span><small>Конец</small> ${fmtTime(start + len, project.fps)}</span><span><small>Длина</small> ${fmtTime(len, project.fps)}</span>`;
    info.classList.remove("hidden");
    $("#screen-editor").classList.add("trimming");
    updateBarGeom(it);
    if (!project.clips.includes(it)) {   // show the frame at the edge being dragged, never a black picture
      const edgeT = side === "l" ? it.start + 0.001 : it.start + it.duration - 1 / project.fps;
      trimDrag.edgeT = edgeT;
      if (!trimDrag.seekT) trimDrag.seekT = setTimeout(() => { if (trimDrag) { trimDrag.seekT = 0; seek(trimDrag.edgeT, { scroll: false }); } }, 120);
    }
  }, { capture: true, passive: false });
  const end = (e) => {
    if (!trimDrag || e.pointerId !== trimDrag.id) return;
    const back = trimDrag.t0;
    clearTimeout(trimDrag.seekT);
    trimDrag = null; trimEndAt = Date.now();
    setTimeout(() => seek(Math.min(back, total()), { scroll: false }), 40);   // the line returns where it was
    $("#kd-info").classList.add("hidden");
    $("#screen-editor").classList.remove("trimming");
    commit(); renderTimeline(); draw();
  };
  sc.addEventListener("pointerup", end, true);
  sc.addEventListener("pointercancel", end, true);
}

function onTrackClick(e) {
  if (Date.now() - trimEndAt < 300 || e.target.closest("[data-trim]")) return;
  const el = e.target.closest(".clip");
  if (!el) return;
  ui.buzz();
  select(sel?.type === "clip" && sel.id === el.dataset.id ? null : { type: "clip", id: el.dataset.id });
}

function onLayerRowClick(e) {
  if (Date.now() - trimEndAt < 300 || e.target.closest("[data-trim]") || e.target.closest("[data-grip]")) return;
  const jt = e.target.closest("[data-joint]");
  if (jt) { ui.buzz(); const b = project.layers.find((x) => x.id === jt.dataset.joint); return b && openTrWin(b); }
  const eye = e.target.closest("[data-eye]");
  if (eye) {   // eye off: stays on its row, but not drawn, not exported, muted (correction 6)
    ui.buzz();
    const l = project.layers.find((x) => x.id === eye.dataset.eye);
    const hide = !l.hidden;
    for (const x of project.layers.filter((y) => laneOf(y) === laneOf(l))) { if (hide) x.hidden = true; else delete x.hidden; }
    commit(); syncLayerVideos(false); draw();
    return ui.toast(l.hidden ? "Скрыто: не видно и не попадёт в видео" : "Снова видно");
  }
  const el = e.target.closest(".lbar") || e.target.closest(".lrow")?.querySelector(".lbar");
  if (!el) return;
  ui.buzz();
  const id = el.dataset.lid;
  if (sel?.type === "layer" && sel.id === id) return select(null);
  select({ type: "layer", id });
  const l = getLayer();
  if (l && !layerActive(l, t)) seek(l.start + 0.01);
}

function select(s) {
  if (tfItem && !(s && s.id === tfItem.id)) closeTransform();
  if (cvItem && !(s && s.id === cvItem.id)) closeCurves();
  sel = s;
  document.querySelectorAll("#track .clip").forEach((c) => c.classList.toggle("sel", s?.type === "clip" && c.dataset.id === s.id));
  document.querySelectorAll("#layer-rows .lbar").forEach((c) => c.classList.toggle("sel", s?.type === "layer" && c.dataset.lid === s.id));
  updateSelBar();
  updateKfButton();
  renderKeyMarks();
  draw();
}

/** Panel slides down; only then the layout changes, once, and the picture, transport and timeline glide to their new places. */
function closeObjPanel(delay = 180) {
  const panel = $("#obj-panel");
  panel._hiding = true;
  if (!panel.classList.contains("hidden")) panel.classList.add("closing");
  clearTimeout(panel._hide);
  panel._hide = setTimeout(() => {
    panel._hiding = false;
    panel.classList.remove("closing");
    if (getLayer() || getClip()) return;   // something was picked meanwhile
    relayoutSmooth(() => { panel.classList.add("hidden"); $("#screen-editor").classList.remove("has-sel"); });
  }, panel.classList.contains("hidden") ? 0 : delay);
}

/** FLIP: measure, change the layout, then animate from the old places so nothing jumps. */
function relayoutSmooth(apply) {
  const scr = $("#screen-editor");
  const els = [$("#stage"), $(".transport"), $(".timeline")];
  const before = els.map((e) => e.getBoundingClientRect());
  apply();
  fitStage(); renderTimeline();
  if (scr.classList.contains("tf-mode") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const after = els.map((e) => e.getBoundingClientRect());
  const opt = { duration: 280, easing: "cubic-bezier(.2,.9,.3,1)" };
  const [b, a] = [before[0], after[0]];
  if (a.width && b.width) {
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    els[0].animate([{ transform: `translate(${dx}px, ${dy}px) scale(${b.width / a.width})` }, { transform: "none" }], opt);
  }
  for (const i of [1, 2]) {
    const dy = before[i].top - after[i].top;
    if (Math.abs(dy) > 0.5) els[i].animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], opt);
  }
}

function updateSelBar() {
  const bar = $("#toolbar-sel");
  const clip = getClip(), layer = getLayer();
  const item = clip || layer;
  const scr = $("#screen-editor");
  const was = scr.classList.contains("has-sel");
  if (item) scr.classList.add("has-sel");   // removed only once the panel is gone (closeObjPanel): no double jump (owner, delete bug)
  const panel = $("#obj-panel");
  if (item) {
    const opening = panel.classList.contains("hidden") || panel._hiding;   // copy / delete / re-select must not replay the entrance (owner)
    panel.classList.remove("closing"); clearTimeout(panel._hide); panel._hiding = false; panel.classList.remove("hidden");
    if (opening) { panel.classList.add("opening"); clearTimeout(panel._open); panel._open = setTimeout(() => panel.classList.remove("opening"), 450); }
  }
  else if (!panel._hiding && (was || !panel.classList.contains("hidden"))) closeObjPanel();
  if (item && !was) requestAnimationFrame(() => { fitStage(); renderTimeline(); });
  if (!item) return;
  let tools = [];
  const SOON = (id, ic, name) => [id, ic, name, "soon"];
  if (clip) {
    $("#obj-name").textContent = clip.kind === "video" ? "Видео" : "Фото";   // never the file name (owner)
    tools = [["split", "split", "Разрезать"], ["curves", "curve", "Кривые"], ["anim", "anim", "Анимация"], ["adjust", "adjust", "Настроить"],
      ["filters", "filter", "Фильтры"], ...(clip.kind === "video" ? [["volume", "volume", "Громкость"], ["freeze", "freeze", "Стоп-кадр"]] : []),
      ["blend", "blend", "Наложение"], ["mirror", "mirror", "Отразить"], ["fade", "fade", "Затемнение"], ["border", "border", "Граница"],
      ["fit", "fit", clip.fit === "cover" ? "Вписать" : "Заполнить"], ["replace", "replace", "Заменить"],
      ["magic", "magic", "Колдовать", "magic"],
      SOON("bgcut", "bgcut", "Удалить фон"), SOON("chroma", "chroma", "Хромакей"), SOON("mask", "mask", "Маска"), SOON("reverse", "reverse", "Реверс"),
      SOON("stab", "stab", "Стабилизация"), SOON("speed", "speed", "Twixtor"), SOON("track", "track", "Захват объекта"),
      ...(clip.kind === "video" ? [SOON("extract", "audio", "Извлечь звук"), SOON("denoise", "denoise", "Шумоподавление"), SOON("voice", "voice", "Отделить голос")] : []),
      SOON("autosubs", "autosubs", "Автосубтитры")];
  } else if (layer.type === "audio") {
    $("#obj-name").textContent = "Звук";
    tools = [["split", "split", "Разрезать"], ["beats", "beat", "Биты", layer.beats?.list?.length ? "on" : ""], ["volume", "volume", "Громкость"],
      AI_ENABLED ? ["autosubs", "autosubs", "Автосубтитры"] : SOON("autosubs", "autosubs", "Автосубтитры"), SOON("denoise", "denoise", "Шумоподавление"), SOON("voice", "voice", "Отделить голос")];
  } else if (layer.type === "fx") {   // Эффект-слой: changes everything under it
    $("#obj-name").textContent = fxName(layer);
    tools = layer.fx?.kind === "beat" ? [["beatedit", "beat", "Настройки"], ...(layer.fx.act === "efx" ? [["efx", "fxlayer", "Эффект"]] : []), ["up", "up", "Выше"], ["down", "down", "Ниже"]]
      : layer.fx?.kind === "efx" ? [["efx", "fxlayer", "Эффекты"], ["up", "up", "Выше"], ["down", "down", "Ниже"]]
      : [["fxedit", "adjust", "Настройки"], ["fxswap", "fxlayer", "Другой эффект"], ["up", "up", "Выше"], ["down", "down", "Ниже"]];
  } else if (layer.type === "media" && !layer.drawing) {   // video/photo rows: everything the old main track had
    const v = layer.kind === "video";
    $("#obj-name").textContent = layer.fit ? (v ? "Видео" : "Фото") : "Наложение";
    tools = [["efx", "fxlayer", "Эффекты", layer.efx?.length ? "on" : ""], ["split", "split", "Разрезать"], ["curves", "curve", "Кривые"], ["anim", "anim", "Анимация"], ["mblur", "mblur", "Моушн-блюр"], ["adjust", "adjust", "Настроить"],
      ["filters", "filter", "Фильтры"], ["grid", "grid", "Сетка", layer.grid ? "on" : ""], ...(v ? [["volume", "volume", "Громкость"], ["freeze", "freeze", "Стоп-кадр"]] : []),
      ["blend", "blend", "Наложение"], ["mirror", "mirror", "Отразить"], ["fade", "fade", "Затемнение"], ["border", "border", "Граница"],
      ...(layer.fit ? [["fit", "fit", layer.fit === "cover" ? "Вписать" : "Заполнить"]] : []), ["replace", "replace", "Заменить"],
      ...(v ? [] : [["rig", "bones", "Кости"]]), ["magic", "magic", "Колдовать", "magic"], ["bop", "beat", "Вайб", layer.bop?.on ? "on" : ""], ["bass", "beat", "Бас", layer.bass?.on ? "on" : ""],
      AI_ENABLED ? ["bgcut", "bgcut", "Удалить фон", layer.cut?.n ? "on" : ""] : SOON("bgcut", "bgcut", "Удалить фон"), ["chroma", "chroma", "Хромакей", layer.efx?.some((e) => e.id === "ckey") ? "on" : ""], ["mask", "mask", "Маска"], ...(v ? [["reverse", "reverse", "Реверс", layer.rev ? "on" : ""]] : []),
      SOON("stab", "stab", "Стабилизация"), ...(v ? [["twixtor", "speed", "Twixtor", layer.twx?.on ? "on" : ""]] : []), v ? ["track", "track", "Захват объекта", layer.trk?.s?.length ? "on" : ""] : ["track", "track", "Захват объекта"],
      ...(v ? [SOON("extract", "audio", "Извлечь звук"), SOON("denoise", "denoise", "Шумоподавление"), SOON("voice", "voice", "Отделить голос")] : []),
      ...(v ? [AI_ENABLED ? ["autosubs", "autosubs", "Автосубтитры"] : SOON("autosubs", "autosubs", "Автосубтитры")] : [])];
  } else {
    const names = { text: "Текст", shape: "Фигура", shape3d: "3D-объект", model3d: "3D-модель", media: layer.drawing ? "Рисунок" : "Наложение" };
    $("#obj-name").textContent = names[layer.type];
    const fx = [["filters", "filter", "Фильтры"], ["adjust", "adjust", "Настроить"]];   // text and shapes get them too (owner 2026-11-30)
    const specific = layer.type === "text" ? [["edit-text", "text", "Текст"], ["text-style", "style", "Стиль"], ["color", "drop", "Цвет"], ["wbeats", "beat", "По битам"], ...fx]
      : layer.type === "shape3d" ? [["obj3d", "cube", "Объект"], ["spin", "spin", "Вращение"]]
      : layer.type === "model3d" ? [["rig", "bones", "Кости"]]
      : layer.type === "shape" ? [["color", "drop", "Цвет и заливка"], ["outline", "fit", layer.outline ? "Заливка" : "Контур"], ["glow", "spark", layer.glow ? "Без свечения" : "Свечение"], ...fx]
      : [["filters", "filter", "Фильтры"], ["adjust", "adjust", "Настроить"]];
    tools = [["efx", "fxlayer", "Эффекты", layer.efx?.length ? "on" : ""], ...specific, ["split", "split", "Разрезать"], ["curves", "curve", "Кривые"], ["anim", "anim", "Анимация"], ["mblur", "mblur", "Моушн-блюр"],
      ["blend", "blend", "Наложение"], ["mirror", "mirror", "Отразить"], ["fade", "fade", "Затемнение"], ["border", "border", "Граница"],
      ["up", "up", "Выше"], ["down", "down", "Ниже"], ...(layer.type === "media" && layer.kind !== "video" ? [["rig", "bones", "Кости"]] : []),
      ["magic", "magic", "Колдовать", "magic"], ["mask", "mask", "Маска"], ["track", "track", "Захват объекта", layer.pin ? "on" : ""]];
  }
  // quick row like Alight Motion: speed, cut before / cut / cut after the line, mute, ◆ key
  const it = clip || layer, isVid = it.kind === "video" || it.type === "audio";
  // owner 2026-11-30: the short Перемещение pill takes the cut buttons' place; the cut + glue buttons get the pill's row
  const q = [...(isVid ? [["speed", "speedo", "Скорость"]] : []), ...(isVid ? [["mute", "mute", it.muted ? "Включить звук" : "Без звука"]] : [])];
  const pill = layer?.type === "audio" || layer?.type === "fx" ? "" : `<button class="move-pill short" data-tool="transform">${svg("size")}<span>Перемещение</span></button>`;
  const btn = ([id, ic, name]) => `<button data-tool="${id}" class="${id === "mute" && it.muted ? "on" : ""}${id === "magnet" && project.magnet ? " mag-on" : ""}" aria-label="${name}">${svg(ic)}</button>`;
  $("#obj-quick").innerHTML = pill;   // top row: only Перемещение (owner); speed, sound and the key went down to the cut row
  const keyBtn = it.type === "audio" ? "" : `<button data-tool="key" id="kf-btn" class="kf-btn star-btn" aria-label="Ключ на всё">${STAR_SVG}</button>`;
  const cuts = [["trimL", "trimL", "Убрать до линии"], ["split", "cut", "Разрезать"], ["trimR", "trimR", "Убрать после линии"]];
  // owner 2026-12-01: ← and → became one «по линии» button (side = where the line is) + a magnet that gathers split pieces
  const glues = [["magnet", "magnet", "Магнит: куски в одной строке"], ["glueN", "glueN", "Склеить по линии"], ["glueU", "glueU", "Склеить сверху"], ["glueD", "glueD", "Склеить снизу"]];
  tools = tools.filter((x) => x[0] !== "split" && x[0] !== "curves");   // Разрезать is in the quick row; Кривые removed (owner: the transport button + Перемещение cover it)
  $("#obj-move").innerHTML = `<div class="cut-row">${q[0] ? btn(q[0]) : ""}${cuts.map(btn).join("")}${q.slice(1).map(btn).join("")}${keyBtn}<i class="cut-sep"></i>${glues.map(btn).join("")}</div>`;
  bar.innerHTML = tools.map(([id, ic, name, kind]) => kind === "magic"
    ? `<button data-tool="magic" class="magic"><img src="img/mark-clear.svg" alt=""><span>${name}</span></button>`
    : `<button data-tool="${id}" class="${kind || ""}">${cicon({ twixtor: "twixtor", bop: "bop", bass: "bass" }[id] || ic, svg(ic))}<span>${name}</span>${kind === "soon" ? "<i>скоро</i>" : ""}</button>`).join("");
}

function setupPinch() {
  const sc = $("#tl-scroll");
  let startDist = 0, startPx = 0;
  const dist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  sc.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { startDist = dist(e); startPx = pxPerSec; } }, { passive: true });
  sc.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 2 || !startDist) return;
    e.preventDefault();
    pxPerSec = Math.max(8, Math.min(400, startPx * (dist(e) / startDist)));
    renderTimeline();
  }, { passive: false });
  sc.addEventListener("touchend", () => { startDist = 0; });
}

/* ---------- moving layers (and the selected clip) with fingers on the preview ---------- */
/** Seconds since the item started, at the playhead. */
function localOf(item) {
  if (!item) return 0;
  if (isClipItem(item)) return t - (layout(project.clips).starts[project.clips.indexOf(item)] ?? 0);
  return t - item.start;
}

function setupStageGestures() {
  const stage = $(".stage-wrap");   // the whole picture area: fingers set wide to SHRINK land beside a narrow picture (owner, 4th bug)
  const pts = new Map();
  let drag = null;
  const toFrame = (e) => {
    const r = canvas().getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas().width, y: ((e.clientY - r.top) / r.height) * canvas().height };
  };
  const startDrag = (item, e) => {
    const local = localOf(item);
    drag = { item, local, sx: e.clientX, sy: e.clientY, x0: getProp(item, "x", local), y0: getProp(item, "y", local), moved: false };
  };
  let missTap = false;
  let pending = null;   // another object under the first finger: picked only on a tap or a one-finger drag, never stolen by a pinch
  let raf = 0;   // one redraw per screen frame, not per finger event (pinch stutter on the phone)
  const redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw(); if (!$("#tf-panel").classList.contains("hidden")) paintTransform(); }); };
  stage.addEventListener("pointerdown", (e) => {
    if (!project || drawing) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      const p = toFrame(e), ctx = canvas().getContext("2d");
      const W = canvas().width, H = canvas().height;
      const inside = p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H;   // beside the picture nothing is picked, only a pinch or a deselect
      const hit = (l) => inside && l.type !== "audio" && l.type !== "fx" && layerActive(l, t) && hitLayer(ctx, layerAt(l, t - l.start), W, H, p.x, p.y);
      let target = getLayer();
      if (!(target && hit(target))) target = [...project.layers].reverse().find(hit) || null;
      if (target && getLayer() && getLayer() !== target) {
        drag = null;
        pending = { target, e: { clientX: e.clientX, clientY: e.clientY } };
      } else if (target) {
        if (!(sel?.type === "layer" && sel.id === target.id)) select({ type: "layer", id: target.id });   // a tap keeps it playing
        startDrag(target, e);
      } else if (getClip() && t < layout(project.clips).total) {
        startDrag(getClip(), e); // the selected clip moves like a layer (CapCut-style)
      } else {
        drag = null;
        missTap = sel?.type === "layer";   // deselect only if it stays a one-finger tap (a pinch may follow)
      }
    } else if (pts.size === 2 && !drag && getLayer()) {   // to SHRINK, fingers start wide - outside a small object (owner)
      missTap = false; pending = null;
      startDrag(getLayer(), e);
      const [a, b] = [...pts.values()], sk = scaleKey(drag.item);
      drag.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x),
        scale0: getProp(drag.item, sk, drag.local), rot0: getProp(drag.item, "rotation", drag.local) };
    } else if (pts.size === 2 && drag) {
      missTap = false;
      const [a, b] = [...pts.values()];
      const sk = scaleKey(drag.item);
      drag.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x),
        scale0: getProp(drag.item, sk, drag.local), rot0: getProp(drag.item, "rotation", drag.local) };
    }
  });
  stage.addEventListener("pointermove", (e) => {
    if (pending && pts.size === 1 && pts.has(e.pointerId) && Math.hypot(e.clientX - pending.e.clientX, e.clientY - pending.e.clientY) > 8) {
      const { target, e: e0 } = pending; pending = null;   // a one-finger drag on another object: pick it and move it
      pause(); select({ type: "layer", id: target.id }); startDrag(target, e0);
    }
    if (!pts.has(e.pointerId) || !drag) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (playing && !drag.moved && (pts.size > 1 || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6)) {   // moving the picture stops it, a tap does not
      pause(); drag.local = localOf(drag.item);
      if (drag.pinch) Object.assign(drag.pinch, { scale0: getProp(drag.item, scaleKey(drag.item), drag.local), rot0: getProp(drag.item, "rotation", drag.local) });
    }
    if (pts.size === 1 && !drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) <= 6) return;   // finger tremble on a tap is not a move
    const r = canvas().getBoundingClientRect();
    const { item, local } = drag;
    if (pts.size === 1) {
      let x = drag.x0 + (e.clientX - drag.sx) / r.width;
      let y = drag.y0 + (e.clientY - drag.sy) / r.height;
      // snap to the centre lines and show red guides while snapped
      snapGuides = { v: Math.abs(x - 0.5) < 0.015, h: Math.abs(y - 0.5) < 0.015 };
      if (snapGuides.v) x = 0.5;
      if (snapGuides.h) y = 0.5;
      if (snapGuides.v && navigator.vibrate && !drag.snapV) navigator.vibrate(4);
      drag.snapV = snapGuides.v;
      setProp(item, "x", x, local, project.fps);
      setProp(item, "y", y, local, project.fps);
    } else if (pts.size === 2 && drag.pinch) {
      const [a, b] = [...pts.values()];
      const k = Math.hypot(a.x - b.x, a.y - b.y) / drag.pinch.d0;
      let ang = ((Math.atan2(b.y - a.y, b.x - a.x) - drag.pinch.a0) * 180) / Math.PI;
      ang = ((ang + 540) % 360) - 180;
      // zooming must not twist it (owner): rotation starts only after a clear 12° turn, then follows without a jump
      if (!drag.pinch.rotOn && Math.abs(ang) > 12) drag.pinch.rotOn = Math.sign(ang) * 12;
      // finger tremble: scale follows a smoothed distance, so it does not shake back and forth
      drag.pinch.k = drag.pinch.k == null ? k : drag.pinch.k + (k - drag.pinch.k) * 0.5;
      const sk = scaleKey(item), kk = drag.pinch.k;
      const v = sk === "size" ? Math.max(0.015, Math.min(0.4, drag.pinch.scale0 * kk)) : Math.max(0.03, Math.min(5, drag.pinch.scale0 * kk));
      setProp(item, sk, v, local, project.fps);
      if (drag.pinch.rotOn) setProp(item, "rotation", Math.round((drag.pinch.rot0 + ang - drag.pinch.rotOn) * 10) / 10, local, project.fps);
    }
    drag.moved = true;
    redraw();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size === 0 && pending) { const { target } = pending; pending = null; select({ type: "layer", id: target.id }); }   // a plain tap picks it
    if (pts.size === 0 && missTap) { missTap = false; select(null); }
    if (pts.size === 0 && drag) { snapGuides = null; if (drag.moved) commit(); drag = null; draw(); }
    else if (drag && pts.size === 1) {
      const [p] = [...pts.values()];
      Object.assign(drag, { sx: p.x, sy: p.y, x0: getProp(drag.item, "x", drag.local), y0: getProp(drag.item, "y", drag.local), pinch: null });
    }
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
}

/* ---------- Перемещение и изменение: own screen (owner's correction 7, like Alight Motion) ----------
   Header "← Перемещение и изменение" + zoom, only the selected row on the timeline with ‹ › between keys,
   left column (back, ◆+, curve, •••), right column tools (move, rotate, scale, skew); 3D and opacity in •••. */
let tfItem = null, tfTool = "move", tfCurve = false, tfZoom = 1, tfLink = true, tfActive = "w", tfClip = null;
const SNAP_RED = "#c96a5b";   // guides: muted brick from the owner's red chart, still visible over video
const TF_ZOOMS = [1, 1.5, 2, 3];
const TF_PRESETS = [
  { id: "linear", name: "Линейно", e: [0, 0, 1, 1] },
  { id: "in", name: "Плавный старт", e: [0.42, 0, 1, 1] },
  { id: "out", name: "Плавный стоп", e: [0, 0, 0.58, 1] },
  { id: "inout", name: "Плавно", e: SMOOTH },
];
const TOOL_NAMES = { speed: "Скорость", move: "Положение", rotate: "Поворот", scale: "Размер", skew: "Наклон", tilt: "3D-поворот", opacity: "Прозрачность" };
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

/** Parameter definitions: how a stored value shows in the panel. */
function propDefs(item) {
  const W = project.width, H = project.height, sk = scaleKey(item);
  const isText = sk === "size";
  return {
    x: { label: "X", unit: "", min: -W * 3, max: W * 3, per: 1, toUi: (v) => Math.round((v - 0.5) * W), fromUi: (u) => 0.5 + u / W },
    y: { label: "Y", unit: "", min: -H * 3, max: H * 3, per: 1, toUi: (v) => Math.round((0.5 - v) * H), fromUi: (u) => 0.5 - u / H },
    z: { label: "Z", unit: "", min: -2000, max: 2000, per: 1, toUi: (v) => Math.round(v), fromUi: (u) => u },
    rotation: { label: "Угол", unit: "°", min: -3600, max: 3600, per: 4, toUi: (v) => Math.round(v * 10) / 10, fromUi: (u) => u },
    [sk]: isText
      ? { label: "Размер", unit: "", min: 5, max: 400, per: 4, toUi: (v) => Math.round(v * 1000), fromUi: (u) => u / 1000 }
      : { label: "Масштаб", unit: "%", min: 1, max: 1000, per: 4, toUi: (v) => Math.round(v * 100), fromUi: (u) => u / 100 },
    skewX: { label: "Наклон X", unit: "°", min: -70, max: 70, per: 6, toUi: (v) => Math.round(v * 10) / 10, fromUi: (u) => u },
    skewY: { label: "Наклон Y", unit: "°", min: -70, max: 70, per: 6, toUi: (v) => Math.round(v * 10) / 10, fromUi: (u) => u },
    rotX: { label: "3D X", unit: "°", min: -85, max: 85, per: 6, toUi: (v) => Math.round(v * 10) / 10, fromUi: (u) => u },
    rotY: { label: "3D Y", unit: "°", min: -85, max: 85, per: 6, toUi: (v) => Math.round(v * 10) / 10, fromUi: (u) => u },
    opacity: { label: "Видимость", unit: "%", min: 0, max: 100, per: 6, toUi: (v) => Math.round(v * 100), fromUi: (u) => u / 100 },
    speed: { label: "Скорость", unit: "×", min: 0.1, max: 10, per: 1, toUi: (v) => Math.round(v * 100) / 100, fromUi: (u) => u },
  };
}

/** Channels = what a field, ruler or touchpad edits, in panel units. Ширина/Высота combine the size with sx/sy. */
function tfChannel(id) {
  if (id?.[0] === "-") { const c = tfChannel(id.slice(1)); return { ...c, get: () => -c.get(), set: (u) => c.set(-u) }; }   // mirrored pad axis
  const it = tfItem, defs = propDefs(it), sk = scaleKey(it), fps = project.fps;
  if (/^b3[xyz]$/.test(id) || /^cam(yaw|pitch|zoom)$/.test(id)) {   // 3D-модель: turns of the chosen part, camera
    const cam = id.startsWith("cam"), ax = cam ? id.slice(3) : id[2], prop = cam ? "cam." + ax : `b3.${rigSel}.${ax}`, zoom = ax === "zoom";
    const label = cam ? { yaw: "Облёт", pitch: "Высота", zoom: "Зум" }[ax] : AXES3[ax];
    return { label, unit: zoom ? "%" : "°", min: zoom ? 20 : -360, max: zoom ? 400 : 360, per: 4, keys: [prop],
      get: () => zoom ? Math.round((getProp(it, prop, localOf(it)) || 1) * 100) : Math.round((getProp(it, prop, localOf(it)) || 0) * 10) / 10,
      set: (u) => setProp(it, prop, zoom ? clampN(u, 20, 400) / 100 : Math.round(clampN(u, -360, 360) * 10) / 10, localOf(it), fps) };
  }
  if (id === "ang") {   // Кости: angle of the chosen part
    const prop = "bone." + rigSel;
    return { label: "Угол", unit: "°", min: -720, max: 720, per: 4, keys: [prop],
      get: () => Math.round(getProp(it, prop, localOf(it)) * 10) / 10,
      set: (u) => setProp(it, prop, Math.round(clampN(u, -720, 720) * 10) / 10, localOf(it), fps) };
  }
  if (id === "w" || id === "h") {
    const d = defs[sk], axis = id === "w" ? "sx" : "sy", other = id === "w" ? "sy" : "sx";
    const base = () => d.toUi(getProp(it, sk, localOf(it)));
    return {
      label: id === "w" ? "Ширина" : "Высота", unit: d.unit, min: d.min, max: d.max * 2, per: d.per, keys: [sk, "sx", "sy"],
      get: () => Math.round(base() * getProp(it, axis, localOf(it))),
      set: (u) => {
        u = clampN(u, 1, d.max * 2);
        const local = localOf(it);
        if (tfLink) setProp(it, sk, d.fromUi(clampN(u / getProp(it, axis, local), d.min, d.max)), local, fps);
        else setProp(it, axis, Math.max(0.01, u / Math.max(1e-6, base())), local, fps);
        void other;
      },
    };
  }
  const d = defs[id];
  return { label: d.label, unit: d.unit, min: d.min, max: d.max, per: d.per, keys: [id],
    get: () => d.toUi(getProp(it, id, localOf(it))),
    set: (u) => setProp(it, id, d.fromUi(clampN(u, d.min, d.max)), localOf(it), fps) };
}

/** What each tool shows: value fields, and the control under them. */
const TF_TOOLS = {
  move: { fields: ["x", "y", "z"], view: "pad", pad: ["x", "y"], hint: "Проведите здесь, чтобы двигать" },
  rotate: { fields: ["rotation"], view: "dial" },
  scale: { fields: ["w", "h"], view: "ruler", link: true },
  skew: { fields: [], view: "rulers", rows: ["skewX", "skewY"] },
  tilt: { fields: ["rotY", "rotX"], view: "pad", pad: ["rotY", "rotX"], hint: "Проведите здесь — 3D-поворот" },
  opacity: { fields: ["opacity"], view: "ruler" },
  speed: { fields: [], rows: ["speed"], view: "speed" },
  bone: { fields: ["ang"], view: "rig", pad: ["ang"], hint: "Тяни здесь или прямо за сустав на картинке", rig: true },
  rigset: { fields: [], view: "rigset", rig: true },
  rigbrush: { fields: [], view: "rigbrush", rig: true },
  bone3: { fields: ["b3x", "b3y", "b3z"], view: "rig", hint: "Тяни здесь или прямо по картинке", rig: true },
  cam3: { fields: ["camyaw", "campitch", "camzoom"], view: "rig", hint: "Тяни — камера облетает модель", rig: true },
  anim3: { fields: [], view: "rig", rig: true },
};
/** Pad channels [horizontal, vertical] for the open tool (3D parts: the natural axes of that part). */
function padOf() {
  if (tfTool === "bone3") {   // the right side of a body mirrors the left: "up" on the pad lifts both arms
    const p = modelParts(tfItem).find((x) => x[0] === rigSel)?.[4] || ["x", "y"], flip = /^r[A-Z]/.test(rigSel) && p[0] === "z" ? "-" : "";
    return ["b3" + p[1], flip + "b3" + p[0]];
  }
  if (tfTool === "cam3") return ["camyaw", "campitch"];
  return TF_TOOLS[tfTool].pad;
}
const toolChannels = (tool) => { const d = TF_TOOLS[tool]; return [...d.fields, ...(d.rows || [])]; };
function toolKeys(tool, item) {
  const keep = tfItem;
  if (item) tfItem = item;
  try { return [...new Set(toolChannels(tool).flatMap((c) => tfChannel(c).keys))]; } finally { tfItem = keep; }
}
const rulerChannel = () => (tfTool === "scale" ? tfActive : TF_TOOLS[tfTool].fields[0]);

/* ---------- Кости (owner 2026-12-03, "мини-блендер"): the transform screen with its own right column ----------
   Двигать = pick a part on the left (or tap a bone), pull a joint on the picture or turn on the pad, ◆ = key;
   Кости = drag the circles onto the joints; Кисть = paint what belongs to the chosen part; Сброс. */
const AXES3 = { x: "Наклон", y: "Поворот", z: "Крен" };
let rigMode = false, rigSel = "shL", rigErase = false, tfRightHtml = null;
const RIG_ICONS = {
  bone: '<path d="M12 2v20M2 12h20"/><path d="m15 19-3 3-3-3M19 9l3 3-3 3M5 9l-3 3 3 3M9 5l3-3 3 3"/>',
  rigset: ICON.bones,
  rigbrush: '<path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  bone3: '<path d="M12 2v20M2 12h20"/><path d="m15 19-3 3-3-3M19 9l3 3-3 3M5 9l-3 3 3 3M9 5l3-3 3 3"/>',
  cam3: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  anim3: '<circle cx="13" cy="4" r="1.6"/><path d="m7 21 3-6 3 2v5M10 15l1-5-3 1-2 3M11 10l4 3 3-1"/>',
};
function rigRight(on) {
  const r = document.querySelector("#tf-panel .tf-right");
  tfRightHtml ??= r.innerHTML;
  const b = (id, name, attr) => `<button ${attr}="${id}" aria-label="${name}"><svg viewBox="0 0 24 24">${RIG_ICONS[id]}</svg><span>${name}</span></button>`;
  r.innerHTML = on === "3d" ? b("bone3", "Двигать", "data-tool2") + b("cam3", "Камера", "data-tool2") + b("anim3", "Движение", "data-tool2") + b("reset", "Сброс", 'data-tf="rigreset" data-x')
    : on ? b("bone", "Двигать", "data-tool2") + b("rigset", "Кости", "data-tool2") + b("rigbrush", "Кисть", "data-tool2") + b("reset", "Сброс", 'data-tf="rigreset" data-x') : tfRightHtml;
}
function openRig(item) {
  if (item.type === "model3d") {   // 3D-модель: its own skeleton, nothing to place
    rigMode = true;
    loadModel(item.mediaId).then(() => { const ps = modelParts(item); if (ps.length && !ps.some(([id]) => id === rigSel)) { rigSel = ps.find(([id]) => id === "lUpperArm")?.[0] || ps[0][0]; if (tfItem === item) { renderTransform(); draw(); } } });
    if (!TF_TOOLS[tfTool]?.rig || !["bone3", "cam3", "anim3"].includes(tfTool)) tfTool = "bone3";
    rigRight("3d");
    loadModel(item.mediaId);
    return openTransform(item);
  }
  if (!item.rig) { item.rig = makeRig(); commit(); }
  rigMode = true;
  if (!rigParts(item.rig).some((j) => j.id === rigSel)) rigSel = "shL";
  if (TF_TOOLS[tfTool]?.rig && ["bone3", "cam3", "anim3"].includes(tfTool)) tfTool = "bone";
  tfTool = item.rig.ready ? "bone" : "rigset";
  rigRight(true);
  openTransform(item);
}
const partName = (id) => tfItem?.rig?.j.find((j) => j.id === id)?.name || "";
function rigCenter(fields) {
  const keep = $("#rig-parts")?.scrollTop || 0;
  rigCenter._keep = keep;
  if (tfItem.type === "model3d") return rigCenter3(fields);
  const rig = tfItem.rig;
  const chips = rigParts(rig).map((j) => `<button data-rigp="${j.id}" class="${j.id === rigSel ? "on" : ""}${rigProps(tfItem).includes("bone." + j.id) && tfItem.kf?.["bone." + j.id]?.length ? " keyed" : ""}"></button>`).join("");
  let main = "";
  if (tfTool === "bone") {
    main = fields + (isHair(rigSel) ? `<div class="rig-sway"><small>Покачивание</small><input type="range" class="range" id="rig-sway" min="0" max="100" step="1"><b id="rig-sway-v"></b></div>` : "")
      + `<div id="tf-pad" class="tf-pad"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><span>${TF_TOOLS.bone.hint}</span></div>`;
  } else if (tfTool === "rigset") {
    main = `<div class="rig-hint"><b>Поставь кости</b><p>Перетащи кружки на суставы: плечи, локти, кисти, колени, голову и пряди волос. Пока ставишь — картинка не гнётся.</p>
      <div class="rig-btns"><button data-rigx="template">Шаблон заново</button><button data-rigx="ready" class="primary">Готово</button></div></div>`;
  } else {
    main = `<div class="rig-hint"><b id="rig-brush-t"></b><p>Проведи пальцем по картинке там, что должно двигаться вместе с этой частью. Если гнётся лишнее (бок кофты за рукой) — закрась его частью «Тело».</p>
      <div class="rig-btns"><button data-rigx="erase" class="${rigErase ? "on" : ""}">Ластик</button><button data-rigx="clearpaint">Стереть всё</button></div></div>`;
  }
  return `<div class="rig-parts" id="rig-parts">${chips}</div><div class="rig-main">${main}</div>`;
}
const PAD_HTML = (hint) => `<div id="tf-pad" class="tf-pad"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><span>${hint}</span></div>`;
function rigCenter3(fields) {
  const m = modelInfo(tfItem.mediaId);
  if (!m?.ready) return `<div class="rig-main"><div class="rig-hint"><b>${m?.err ? "Не открылась модель" : "Загружаю модель…"}</b><p>${m?.err ? "Файл повреждён или это не .glb / .vrm." : "Большие модели открываются несколько секунд."}</p></div></div>`;
  const parts = modelParts(tfItem);
  if (!parts.length && tfTool !== "cam3") return `<div class="rig-main"><div class="rig-hint"><b>В модели нет костей</b><p>Это «статуя»: так отдают модели нейросети (Meshy, Tripo и другие). Сделай там <b>Rig</b> (авто-риг) и скачай модель снова в GLB, тогда руки, ноги и голова задвигаются. Камера работает и без костей.</p></div></div>`;
  const chips = parts.map(([id]) => `<button data-rigp="${id}" class="${id === rigSel ? "on" : ""}${tfItem.kf && ["x", "y", "z"].some((a) => tfItem.kf[`b3.${id}.${a}`]?.length) ? " keyed" : ""}"></button>`).join("");
  let main;
  if (tfTool === "anim3") {
    const clips = modelClips(tfItem);
    main = `<div class="rig-hint"><b>Движение из файла</b><p>${clips.length ? "Готовое движение модели. Сверху можно двигать части — они добавятся к движению." : "В этом файле нет готовых движений. Возьми модель с движениями (например, из Mixamo) или двигай части ключами."}</p>
      <div class="rig-btns clips"><button data-clip="-1" class="${tfItem.clip == null ? "on" : ""}">Без движения</button>${clips.map((c, i) => `<button data-clip="${i}" class="${tfItem.clip === i ? "on" : ""}"></button>`).join("")}</div></div>`;
  } else {
    const phys = tfTool === "bone3" && m.vrm?.springBoneManager ? `<button class="rig-toggle ${tfItem.physics ?? true ? "on" : ""}" data-rigx="physics">Волосы и одежда качаются сами</button>` : "";
    main = fields + phys + PAD_HTML(TF_TOOLS[tfTool].hint);
  }
  return `${tfTool === "cam3" ? "" : `<div class="rig-parts" id="rig-parts">${chips}</div>`}<div class="rig-main">${main}</div>`;
}
/** Fills the text parts after the HTML is in place (names go in as text, never as HTML). */
function bindRig() {
  if (tfItem.type === "model3d") {
    const parts = modelParts(tfItem), list = $("#rig-parts");
    if (list) {
      list.querySelectorAll("[data-rigp]").forEach((b, i) => { b.textContent = parts[i][1]; });
      list.scrollTop = rigCenter._keep || 0;
      list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
    }
    const clips = modelClips(tfItem);
    document.querySelectorAll("#tf-center [data-clip]").forEach((b) => { const i = Number(b.dataset.clip); if (i >= 0) b.textContent = clips[i]?.name || `Движение ${i + 1}`; });
    return;
  }
  const rig = tfItem.rig, list = $("#rig-parts");
  if (list) {
    const parts = rigParts(rig);
    list.querySelectorAll("[data-rigp]").forEach((b, i) => { b.textContent = parts[i].name; });
    list.scrollTop = rigCenter._keep || 0;
    list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }
  const bt = $("#rig-brush-t");
  if (bt) bt.textContent = `Кисть: «${partName(rigSel)}»`;
  const sw = $("#rig-sway");
  if (sw) {
    sw.value = rig.sway ?? 50; $("#rig-sway-v").textContent = sw.value;
    sw.addEventListener("input", () => { rig.sway = Number(sw.value); $("#rig-sway-v").textContent = sw.value; draw(); });
    sw.addEventListener("change", () => commit());
  }
}
/** Removes every key of every bone (and the plain pose). */
function dropBoneKeys(item) {
  for (const store of [item.kf, item.bk]) if (store) for (const p of Object.keys(store)) if (/^(bone|b3)\./.test(p)) delete store[p];
  for (const p of Object.keys(item)) if (p.startsWith("b3.")) delete item[p];
  if (item.type === "model3d" && modelInfo(item.mediaId)?.vrm) Object.assign(item, VRM_REST);
  if (item.kf && !Object.keys(item.kf).length) delete item.kf;
  if (item.rig) item.rig.ang = {};
}
async function rigReset(pose = false) {
  const rig = tfItem?.rig;
  if (!rig) return;
  if (tfTool === "rigbrush" && !pose) {
    const ok = await ui.dialog({ title: "Стереть закраску?", text: "Все части снова будут двигаться сами по ближайшей кости.", ok: "Стереть", danger: true });
    if (ok) { rig.paint = {}; rig.v++; commit(); draw(); }
    return;
  }
  if (tfTool === "rigset" && !pose) {
    const ok = await ui.dialog({ title: "Поставить скелет заново?", text: "Кружки вернутся на места шаблона.", ok: "Заново" });
    if (ok) { resetTemplate(rig); commit(); draw(); }
    return;
  }
  if (tfTool === "cam3") {
    const ok = await ui.dialog({ title: "Сбросить камеру?", text: "Камера вернётся прямо на модель, её ключи удалятся.", ok: "Сбросить", danger: true });
    if (!ok) return;
    for (const store of [tfItem.kf, tfItem.bk]) if (store) for (const p of Object.keys(store)) if (p.startsWith("cam.")) delete store[p];
    for (const p of ["cam.yaw", "cam.pitch", "cam.zoom"]) delete tfItem[p];
    commit(); renderKeyMarks(); renderTransform(); return draw();
  }
  const ok = await ui.dialog({ title: "Сбросить позу?", text: "Все части вернутся на место, ключи костей удалятся.", ok: "Сбросить", danger: true });
  if (!ok) return;
  dropBoneKeys(tfItem); commit(); renderKeyMarks(); renderTransform(); draw();
}
/** Circles on the joints of a 3D model (from its last render); the chosen part is bigger. */
function drawModelDots(ctx, W, H) {
  const l = layerAt(tfItem, t - tfItem.start), pts = partPoints(tfItem);
  if (!pts) return;
  const box = layerBox(ctx, l, W, H), unit = W / 400;
  ctx.save();
  for (const [id, p] of Object.entries(pts)) {
    const [x, y] = boxToFrame(l, box, W, H, p.u, p.v), on = id === rigSel;
    ctx.fillStyle = "#1b1813"; ctx.strokeStyle = on ? "#e6cfa2" : "rgba(243,239,228,.75)"; ctx.lineWidth = (on ? 2.4 : 1.6) * unit;
    ctx.beginPath(); ctx.arc(x, y, (on ? 6 : 3.8) * unit, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (on) { ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(x, y, 13 * unit, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  ctx.restore();
}
/** 3D-модель: «+» → 3D → Модель: a .glb / .vrm file from the phone becomes a layer. */
function pickModel() {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".glb,.vrm,model/gltf-binary,application/octet-stream";
  inp.onchange = async () => {
    const f = inp.files?.[0];
    if (!f) return;
    if (!/\.(glb|vrm)$/i.test(f.name)) return ui.toast("Нужен файл .glb или .vrm");
    const mediaId = ui.uid();
    try { await putMedia(mediaId, f); } catch { return ui.toast("Не хватает места на телефоне"); }
    ui.toast("Открываю модель…");
    const m = await loadModel(mediaId);
    if (!m?.ready) return ui.toast("Не открылась: файл повреждён или это не модель");
    const l = { type: "model3d", mediaId, name: f.name.replace(/\.(glb|vrm)$/i, ""), duration: 5, x: 0.5, y: 0.52, scale: 1.35, rotation: 0, opacity: 1 };
    if (m.vrm) Object.assign(l, VRM_REST);   // VRM files stand in a T-pose: arms down to start
    const idle = m.clips.findIndex((c) => /idle/i.test(c.name));
    if (idle >= 0) l.clip = idle;
    addLayer(l);
  };
  inp.click();
}
/** Fingers on the picture in the Кости screen: pull joints, place them, or paint. Nothing else moves the layer here. */
function setupRigStage() {
  const scr = $("#screen-editor"), wrap = $(".stage-wrap");
  let g = null, raf = 0;
  const live = (e) => rigMode && (tfItem?.rig || tfItem?.type === "model3d") && !tfCurve && e.target.closest?.(".stage-wrap");
  const frameOf = (e) => {
    const c = canvas(), r = c.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height, c.width / r.width];
  };
  const scene = () => {
    const c = canvas(), local = localOf(tfItem), l = layerAt(tfItem, local);
    return { l, local, box: layerBox(c.getContext("2d"), l, c.width, c.height), W: c.width, H: c.height };
  };
  const redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw(); paintTransform(false); }); };
  const brush = (e) => {
    const [px, py] = frameOf(e), { l, box, W, H } = scene(), [u, v] = frameToBox(l, box, W, H, px, py);
    return paintAt(tfItem.rig, box.w / box.h, u, v, 0.05, rigErase ? null : rigSel);
  };
  scr.addEventListener("pointerdown", (e) => {
    if (!live(e)) return;
    e.stopPropagation(); e.preventDefault();
    if (g || !layerActive(tfItem, t)) return;
    pause();
    const [px, py, k] = frameOf(e), { l, local, box, W, H } = scene(), reach = 28 * k;
    if (tfItem.type === "model3d") {   // tap a circle = that part; drag anywhere = turn it like on the pad (camera in Камера)
      const pts = tfTool === "bone3" && partPoints(tfItem);
      let best = null, bd = reach;
      if (pts) for (const [id, p] of Object.entries(pts)) { const [x, y] = boxToFrame(l, box, W, H, p.u, p.v), d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = id; } }
      if (best && best !== rigSel) { ui.buzz(); rigSel = best; renderKeyMarks(); renderTransform(); draw(); }
      if (tfTool === "anim3") return;
      const [a, b] = padOf();
      g = { mode: "turn", x: e.clientX, y: e.clientY, a: tfChannel(a).get(), b: tfChannel(b).get(), ch: [a, b], id: e.pointerId };
      try { wrap.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    if (tfTool === "rigbrush") { g = { mode: "brush" }; brush(e); redraw(); }
    else {
      const j = jointNear(l, box, W, H, local, tfTool, px, py, reach);
      if (!j) {   // a tap on a bone picks that part
        const p = tfTool === "bone" && partNear(l, box, W, H, local, px, py, reach);
        if (p && p.id !== rigSel) { ui.buzz(); rigSel = p.id; renderKeyMarks(); renderTransform(); draw(); }
        return;
      }
      g = { mode: tfTool === "rigset" ? "set" : "pull", j };
      if (g.mode === "set") { rigSel = j.name ? j.id : rigSel; }
      ui.buzz();
    }
    g.id = e.pointerId;
    try { wrap.setPointerCapture(e.pointerId); } catch {}
  }, true);
  scr.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    e.stopPropagation();
    if (g.mode === "brush") { if (brush(e)) redraw(); g.moved = true; return; }
    if (g.mode === "turn") {
      g.a += (e.clientX - g.x) * 0.45; g.b -= (e.clientY - g.y) * 0.45; g.x = e.clientX; g.y = e.clientY;
      tfChannel(g.ch[0]).set(g.a); tfChannel(g.ch[1]).set(g.b);
      g.moved = true; return redraw();
    }
    const [px, py] = frameOf(e), { l, local, box, W, H } = scene(), [u, v] = frameToBox(l, box, W, H, px, py);
    if (g.mode === "set") { g.j.u = clampN(u, -0.4, 1.4); g.j.v = clampN(v, -0.4, 1.4); tfItem.rig.v++; }
    else {
      const ang = {};
      for (const j of rigParts(tfItem.rig)) ang[j.id] = getProp(tfItem, "bone." + j.id, local);
      const res = pullTo(tfItem.rig, ang, box.w / box.h, g.j.id, u, v);
      for (const [id, a] of Object.entries(res)) setProp(tfItem, "bone." + id, a, local, project.fps);
      const first = Object.keys(res)[0];
      if (first && first !== rigSel && !g.picked) { g.picked = true; rigSel = first; renderTransform(); renderKeyMarks(); }
    }
    g.moved = true;
    redraw();
  }, true);
  const up = (e) => {
    if (!g || e.pointerId !== g.id) return;
    e.stopPropagation();
    const moved = g.moved; g = null;
    if (moved) { commit(); renderKeyMarks(); paintTransform(true); }
    draw();
  };
  scr.addEventListener("pointerup", up, true);
  scr.addEventListener("pointercancel", up, true);
}

function openTransform(item) {
  pause(); setSec("edit");
  tfItem = item; tfCurve = false;
  if (!TF_TOOLS[tfTool]) tfTool = "move";
  closeAddPanel();
  closeCurves();
  const scr = $("#screen-editor");
  scr.classList.add("tf-mode");
  scr.classList.toggle("tf-clip", !!isClipItem(item));
  scr.classList.toggle("tf-layer", !isClipItem(item));
  $("#tf-panel").classList.remove("hidden");
  $("#tf-top").classList.remove("hidden");
  renderTransform();
  requestAnimationFrame(() => { fitStage(); renderTimeline(); });
}

function closeTransform() {
  if ($("#tf-panel").classList.contains("hidden")) return false;
  $("#tf-panel").classList.add("hidden"); setTimeout(secIdle, 0);
  $("#tf-top").classList.add("hidden");
  $("#tf-menu").classList.add("hidden");
  $("#screen-editor").classList.remove("tf-mode", "tf-clip", "tf-layer");
  setTfZoom(1);
  if (tfTool === "speed" || TF_TOOLS[tfTool]?.rig) tfTool = "move";
  if (rigMode) { rigMode = false; setRigRest(null); rigRight(false); }
  tfItem = null;
  commit();
  requestAnimationFrame(() => { if (project) { fitStage(); renderTimeline(); } });
  return true;
}

function setTfZoom(z) {
  tfZoom = z;
  const st = $("#stage");
  if (z === 1) { st.style.transform = ""; st.style.transformOrigin = ""; }
  else {
    const it = tfItem, local = it ? localOf(it) : 0;
    const ox = it ? clampN(getProp(it, "x", local), 0, 1) : 0.5, oy = it ? clampN(getProp(it, "y", local), 0, 1) : 0.5;
    st.style.transformOrigin = `${ox * 100}% ${oy * 100}%`;
    st.style.transform = `scale(${z})`;
  }
  $("#tf-zoom-v").textContent = z === 1 ? "" : `×${z}`;
  $("#tf-zoom")?.classList.toggle("on", z !== 1);
}

const fieldHtml = (c) => {
  const ch = tfChannel(c);
  return `<div class="tf-val ${tfTool === "scale" && c === tfActive && !tfLink ? "act" : ""}" data-ch="${c}"><button class="num" data-num="${c}"><small>${ch.label}</small><b data-v="${c}"></b></button>
    <button class="pk" data-pk="${c}" aria-label="Ключ"><svg viewBox="0 0 24 24"><path d="M12 4l7 8-7 8-7-8z"/></svg></button></div>`;
};
const rulerHtml = (c) => {
  const ch = tfChannel(c), span = (ch.max - ch.min) * ch.per;
  return `<div class="dial"><div class="dial-scroll" data-dial="${c}"><div class="dial-strip" style="width:calc(100% + ${span}px);--minor:${ch.per * (ch.per >= 4 ? 1 : 10)}px;--major:${ch.per * (ch.per >= 4 ? 10 : 100)}px;background-position-x:calc(50% - ${span / 2}px)"></div></div><i class="dial-needle"></i></div>`;
};
const LINK_ICON = (on) => on
  ? '<svg viewBox="0 0 24 24"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/></svg>'
  : '<svg viewBox="0 0 24 24"><path d="M9 17H7A5 5 0 0 1 7 7"/><path d="M15 7h2a5 5 0 0 1 4 8"/><line x1="8" x2="12" y1="12" y2="12"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';

function renderTransform() {
  if (!tfItem) return;
  $("#tf-top b").textContent = rigMode ? "Кости" : tfTool === "speed" ? "Скорость" : "Перемещение и изменение";
  setRigRest(rigMode && tfTool === "rigset" ? tfItem.id : null);
  $("#tf-panel").classList.toggle("speed", tfTool === "speed");
  document.querySelectorAll("#tf-panel [data-tool2]").forEach((b) => b.classList.toggle("on", b.dataset.tool2 === tfTool));
  $("#tf-more").classList.toggle("on", tfTool === "tilt" || tfTool === "opacity");
  $("#tf-curve").classList.toggle("on", tfCurve);
  const box = $("#tf-center");
  box.classList.toggle("curve", tfCurve);
  if (tfCurve) { renderTfCurve(); return; }
  box.classList.remove("still");
  const def = TF_TOOLS[tfTool];
  let html = "";
  if (def.fields.length) {
    const fields = def.fields.map(fieldHtml);
    if (def.link) fields.splice(1, 0, `<button class="tf-link ${tfLink ? "on" : ""}" data-tf="link" aria-label="Связать ширину и высоту">${LINK_ICON(tfLink)}</button>`);
    html += `<div class="tf-values">${fields.join("")}</div>`;
  }
  if (def.rig) { box.classList.add("rigc"); box.innerHTML = rigCenter(html); bindTfControls(); bindRig(); paintTransform(true); return; }
  box.classList.remove("rigc");
  if (def.view === "pad") html += `<div id="tf-pad" class="tf-pad"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><span>${def.hint}</span></div>`;
  if (def.view === "speed") html += `<div class="spc-tabs"><button data-spc="plain" class="${tfItem.scurve ? "" : "on"}">Обычная</button><button data-spc="curve" class="${tfItem.scurve ? "on" : ""}">Кривая</button></div>`;
  if (def.view === "speed" && tfItem.scurve) { box.innerHTML = html + spcHtml(); bindTfControls(); bindSpc(); paintTransform(true); return; }
  if (def.view === "speed") html += `<div class="spd-modes">${SPD_MODES.map(([id, name, ic]) => `<button data-spm="${id}" class="${id === tfSpeedMode ? "on" : ""}" aria-label="${name}">${ic}</button>`).join("")}</div>
    <div class="spd"><b id="spd-v"></b><div class="spd-row"><i class="spd-ico">${SPD_SLOW}</i>
    <div class="spd-track"><input type="range" id="spd-r" min="-1" max="1" step="0.005"><div class="spd-ticks">${[0.1, 0.25, 0.5, 1, 2, 4, 10].map((v) => `<i style="left:${((Math.log10(v) + 1) / 2) * 100}%"><em>${v}×</em></i>`).join("")}</div></div>
    <i class="spd-ico">${SPD_FAST}</i></div><small id="spd-len"></small></div>`;
  if (def.view === "dial") html += `<div class="rot-wrap"><svg id="tf-rot" class="rot-dial" viewBox="0 0 120 120"></svg></div>`;
  if (def.view === "ruler") html += `<div class="tf-rulers">${rulerHtml(rulerChannel())}</div>`;
  if (def.view === "rulers") html += `<div class="tf-rulers rows">${def.rows.map((c) => `<div class="ruler-row">${fieldHtml(c)}${rulerHtml(c)}</div>`).join("")}</div>`;
  box.innerHTML = html;
  bindTfControls();
  paintTransform(true);
}

/** Wires the ruler strips, touchpad and rotation dial that renderTransform just drew. */
function bindTfControls() {
  const box = $("#tf-center");
  box.querySelectorAll("[data-dial]").forEach((sc) => {
    const ch = tfChannel(sc.dataset.dial);
    let lastTick = null;
    sc.addEventListener("scroll", () => {
      if (sc._programmatic) { sc._programmatic = false; return; }
      const u = clampN(Math.round(ch.min + sc.scrollLeft / ch.per), ch.min, ch.max);
      ch.set(u);
      const tick = Math.round(u / 10);
      if (tick !== lastTick) { lastTick = tick; if (ui.settings().haptics && navigator.vibrate) navigator.vibrate(2); }
      paintTransform(false); draw();
    }, { passive: true });
    sc.addEventListener("pointerup", () => commit());
    sc.addEventListener("touchend", () => setTimeout(commit, 400), { passive: true });
  });
  const pad = $("#tf-pad");
  if (pad) setupPad(pad);
  const spd = $("#spd-r");
  if (spd) {
    spd.addEventListener("input", () => {
      let v = Math.pow(10, Number(spd.value));
      if (Math.abs(v - 1) < 0.04) v = 1;   // sticks to normal speed
      v = Math.round(v * 100) / 100;
      const it = tfItem, local = localOf(it);
      spdBefore ??= remapSnapshot(it);
      if (it.kf?.speed?.length) setProp(it, "speed", v, local, project.fps);
      else { it.speed = v; if (v === 1) delete it.speed; }   // length is set when the finger lets go (applySpeedMode)
      paintTransform(false); draw();
    });
    spd.addEventListener("pointerdown", () => { spdBefore = remapSnapshot(tfItem); });
    spd.addEventListener("change", () => { if (spdBefore) applySpeedMode(tfItem, spdBefore); spdBefore = null; commit(); renderKeyMarks(); renderTimeline(); paintTransform(true); draw(); });
  }
  const rot = $("#tf-rot");
  if (rot) setupRotDial(rot);
}

function setupPad(pad) {
  const pts = new Map();
  let last = null, raw = null;
  pad.addEventListener("pointerdown", (e) => {
    pad.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    const [a, b] = padOf();
    raw = { a: tfChannel(a).get(), b: b ? tfChannel(b).get() : 0 };
    pad.classList.add("active");
    pad.classList.toggle("fine", pts.size >= 2);
  });
  pad.addEventListener("pointermove", (e) => {
    if (!tfItem || !pts.has(e.pointerId) || !last || e.pointerId !== last.id) return;
    const fine = pts.size >= 2 ? 0.1 : 1;
    const dx = (e.clientX - last.x) * fine, dy = (e.clientY - last.y) * fine;
    last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    const [a, b] = padOf(), ca = tfChannel(a), cb = b && tfChannel(b);
    if (!cb) { raw.a += (dx - dy) * 0.5; ca.set(raw.a); }   // Кости: one angle, any direction turns it
    else if (tfTool === "move") {
      const k = project.width / (canvas().getBoundingClientRect().width || 1) * 0.6;
      raw.a += dx * k; raw.b -= dy * k;
      // snap to the centre lines; red guides while snapped
      const tol = project.width * 0.015;
      snapGuides = { v: Math.abs(raw.a) < tol, h: Math.abs(raw.b) < tol };
      if (snapGuides.v && navigator.vibrate && !pad._snapV) navigator.vibrate(4);
      pad._snapV = snapGuides.v;
      ca.set(snapGuides.v ? 0 : raw.a); cb.set(snapGuides.h ? 0 : raw.b);
    } else {
      raw.a += dx * 0.35; raw.b -= dy * 0.35;
      ca.set(raw.a); cb.set(raw.b);
    }
    paintTransform(true);
    draw();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    pad.classList.toggle("fine", pts.size >= 2);
    if (!pts.size) { pad.classList.remove("active"); last = null; snapGuides = null; draw(); commit(); }
    else { const [id, p] = [...pts.entries()][0]; last = { x: p.x, y: p.y, id }; }
  };
  pad.addEventListener("pointerup", up);
  pad.addEventListener("pointercancel", up);
}

/** Round rotation dial: drag around the centre; turns add up past 360°. */
function setupRotDial(svgEl) {
  let drag = null;
  const ang = (e) => { const r = svgEl.getBoundingClientRect(); return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI; };
  svgEl.addEventListener("pointerdown", (e) => {
    if (e.target.closest("[data-num]")) return;
    svgEl.setPointerCapture(e.pointerId);
    drag = { a: ang(e), v: tfChannel("rotation").get(), tick: null };
  });
  svgEl.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const a = ang(e);
    let d = a - drag.a;
    if (d > 180) d -= 360; if (d < -180) d += 360;
    drag.a = a; drag.v += d;
    let v = Math.round(drag.v * 10) / 10;
    const near45 = Math.round(v / 45) * 45;
    if (Math.abs(v - near45) < 1.5) v = near45;   // light snap to 0/45/90…
    tfChannel("rotation").set(v);
    const tick = Math.round(v / 15);
    if (tick !== drag.tick) { drag.tick = tick; if (ui.settings().haptics && navigator.vibrate) navigator.vibrate(2); }
    paintTransform(false); draw();
  });
  const end = () => { if (drag) { drag = null; commit(); } };
  svgEl.addEventListener("pointerup", end);
  svgEl.addEventListener("pointercancel", end);
}

function paintRotDial(v) {
  const svgEl = $("#tf-rot");
  if (!svgEl) return;
  let ticks = "";
  for (let i = 0; i < 72; i++) {
    const a = (i * 5 * Math.PI) / 180, long = i % 9 === 0, r1 = long ? 47 : 50;
    ticks += `<line x1="${60 + Math.cos(a) * r1}" y1="${60 + Math.sin(a) * r1}" x2="${60 + Math.cos(a) * 54}" y2="${60 + Math.sin(a) * 54}" stroke="${long ? "#c9ccd6" : "#ffffff40"}" stroke-width="${long ? 1.4 : 0.8}"/>`;
  }
  const a = ((v - 90) * Math.PI) / 180;
  const kx = 60 + Math.cos(a) * 40, ky = 60 + Math.sin(a) * 40;
  const turns = Math.trunc(v / 360);
  svgEl.innerHTML = `<circle cx="60" cy="60" r="44" fill="#ffffff08" stroke="#ffffff1c"/>${ticks}
    <line x1="${60 + Math.cos(a) * 20}" y1="${60 + Math.sin(a) * 20}" x2="${kx}" y2="${ky}" stroke="#d8bd8a" stroke-width="2" stroke-linecap="round"/>
    <circle cx="${kx}" cy="${ky}" r="7" fill="#fff" stroke="#d8bd8a" stroke-width="2.5"/>
    <text x="60" y="64" text-anchor="middle" fill="#fff" font-size="13" font-weight="600">${v}°</text>
    ${turns ? `<text x="60" y="78" text-anchor="middle" fill="#8e8f99" font-size="8">${turns > 0 ? "+" : ""}${turns} об.</text>` : ""}`;
}

/** Updates numbers, green "keyed" states, ♦ and (when `scroll`) ruler positions from the item's current values. */
function paintTransform(scroll = true) {
  if (tfItem) {   // a change may have made a new star (CapCut-like): light the star button and show it on the row at once
    const n = keyTimes({ kf: tfItem.bk }, project.fps).length;
    if (n !== paintTransform._stars) { paintTransform._stars = n; renderKeyMarks(); }
    updateKfButton();
  }
  if (!tfItem) return;
  const local = localOf(tfItem), fps = project.fps;
  if (tfCurve) { const s = tfSeg(); const sig = s ? `${s.prop}:${s.index}` : ""; if (sig !== paintTransform._seg) { paintTransform._seg = sig; renderTfCurve(); } else if (s) drawTfCurve(s); }
  for (const c of toolChannels(tfTool)) {
    const ch = tfChannel(c), u = ch.get();
    const el = document.querySelector(`#tf-center [data-v="${c}"]`);
    if (el) countTo(el, u, ch.unit);
    const on = ch.keys.slice(0, c === "w" || c === "h" ? 1 : 99).every((p) => hasKeyAt(tfItem, local, fps, p));
    document.querySelector(`#tf-center [data-ch="${c}"]`)?.classList.toggle("keyed", on);
    document.querySelector(`#tf-center [data-pk="${c}"]`)?.classList.toggle("on", on);
  }
  if (scroll) document.querySelectorAll("#tf-center [data-dial]").forEach((sc) => {
    const ch = tfChannel(sc.dataset.dial); sc._programmatic = true; sc.scrollLeft = (ch.get() - ch.min) * ch.per;
  });
  if (tfTool === "rotate" && !tfCurve) paintRotDial(tfChannel("rotation").get());
  if (tfTool === "speed" && !tfCurve && tfItem.scurve) paintSpc();
  if (tfTool === "speed" && !tfCurve && $("#spd-r")) {
    const v = speedAt(tfItem, local);
    $("#spd-v").textContent = `${v.toFixed(2)}×`;
    if (scroll) $("#spd-r").value = Math.log10(v);
    $("#spd-len").textContent = tfItem.kf?.speed?.length ? "Скорость меняется по ключам" : `Длина ${tfItem.duration.toFixed(2)} с`;
  }
  const keys = toolKeys(tfTool);
  $("#tf-key").classList.toggle("on", keys.length > 0 && keys.every((p) => hasKeyAt(tfItem, local, fps, p)));
}

/* the 4 buttons above the speed slider (Alight's time remap): what stays in place when the speed changes */
let tfSpeedMode = "center", spdBefore = null;
const spIco = (p) => `<svg viewBox="0 0 32 24"><path d="${p}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SPD_MODES = [
  ["start", "Начало на месте, ключи справа сдвигаются", spIco("M4 4v16M18 8l4 4-4 4-4-4zM12 12H7M9 9.5 6.5 12 9 14.5")],
  ["center", "Ключ на месте, соседи раздвигаются", spIco("M16 4v16M23 8l4 4-4 4-4-4zM9 8l4 4-4 4-4-4z")],
  ["end", "Конец на месте, ключи слева сдвигаются", spIco("M28 4v16M14 8l4 4-4 4-4-4zM20 12h5M23 9.5 25.5 12 23 14.5")],
  ["none", "Ничего не сдвигается, длина та же", spIco("M4 4v16M28 4v16M16 8l4 4-4 4-4-4z")],
];
/** What the picture is at each speed key and at the end, before the change. */
function remapSnapshot(l) {
  const keys = l.kf?.speed || [];
  return { start: l.start, duration: l.duration, speed: l.speed || 1, src: keys.map((k) => srcTime(l, k.t)), end: srcTime(l, l.duration), keys: keys.map((k) => k) };
}
/** After a speed change: moves the other speed keys / edges so the chosen side stays (owner: like Alight Motion). */
function applySpeedMode(l, b) {
  if (tfSpeedMode === "none") return;
  const keys = l.kf?.speed || [];
  const solve = (target, lo) => {   // timeline time where the picture reaches `target`
    const keep = l.duration; l.duration = Math.max(keep, b.duration) * 12 + 20;
    let a = lo, z = l.duration;
    for (let i = 0; i < 40; i++) { const m = (a + z) / 2; if (srcTime(l, m) < target) a = m; else z = m; }
    l.duration = keep;
    return (a + z) / 2;
  };
  if (keys.length) {   // keep the picture under every key after the one that changed
    const local = localOf(l);
    let prev = 0;
    keys.forEach((k, i) => {
      if (k.t > local + 0.5 / project.fps && b.src[b.keys.indexOf(k)] != null) k.t = solve(b.src[b.keys.indexOf(k)], prev);
      prev = k.t;
    });
  }
  const newDur = Math.max(MIN_CLIP, solve(b.end, 0));
  const grow = newDur - b.duration;
  l.duration = newDur;
  if (tfSpeedMode === "end") l.start = Math.max(0, b.start - grow);
  if (tfSpeedMode === "center") l.start = Math.max(0, b.start - grow / 2);
  if (l.start !== b.start && (l.kf || l.bk)) {   // the edge moved: keys keep their place on the timeline
    const d = l.start - b.start;
    for (const p of Object.keys(l.kf)) if (p !== "speed") l.kf[p] = l.kf[p].map((k) => ({ ...k, t: k.t - d }));
    if (l.bk) for (const p of Object.keys(l.bk)) l.bk[p] = l.bk[p].map((k) => ({ ...k, t: k.t - d }));
  }
}

/* ---------- Кривая скорости like CapCut (owner 2026-12-04): points on a 0.1×-10× graph over the whole clip, ready curves,
   length before -> after. Stored as l.scurve = { pts: [[u 0..1, speed]], span (source seconds), name }; turned into speed
   keys at u × length, the length chosen so the whole source piece plays (length = span / mean speed). ---------- */
const SPC_PRESETS = [["own", "Своя", [[0, 1], [1, 1]]],
  ["montage", "Монтаж", [[0, 0.6], [0.2, 0.6], [0.35, 3], [0.65, 3], [0.8, 0.6], [1, 0.6]]],
  ["hero", "Герой", [[0, 2.5], [0.35, 2.5], [0.5, 0.3], [0.65, 2.5], [1, 2.5]]],
  ["bullet", "Пуля", [[0, 2], [0.35, 2], [0.45, 0.2], [0.6, 0.2], [0.7, 2], [1, 2]]],
  ["jump", "Прыжок", [[0, 1], [0.3, 1], [0.4, 4], [0.55, 0.3], [0.7, 1], [1, 1]]],
  ["in", "Вход", [[0, 5], [0.35, 1], [1, 1]]], ["out", "Выход", [[0, 1], [0.65, 1], [1, 5]]]];
let spcSel = -1;
const spcY = (v) => 1 - (Math.log10(clampN(v, 0.1, 10)) + 1) / 2;   // 0 = top (10×), 1 = bottom (0.1×)
const spcV = (y) => Math.round(Math.pow(10, (1 - clampN(y, 0, 1)) * 2 - 1) * 100) / 100;
/** Mean speed over the curve (with the same easing the keys use). */
function spcMean(pts) {
  const keys = pts.map(([u, v]) => ({ t: u, v })); let acc = 0; const N = 400;
  for (let i = 0; i < N; i++) acc += getProp({ kf: { speed: keys } }, "speed", (i + 0.5) / N);
  return acc / N;
}
function applySpc(l) {
  const c = l.scurve, D = Math.max(MIN_CLIP, c.span / Math.max(0.05, spcMean(c.pts)));
  l.kf ??= {}; l.kf.speed = c.pts.map(([u, v]) => ({ t: u * D, v })); delete l.speed; l.duration = D;
}
function spcHtml() {
  const c = tfItem.scurve;
  return `<div class="spc"><div class="spc-top"><span id="spc-len"></span><button class="spc-play" data-spcx="play" aria-label="Смотреть"></button><button class="spc-tog" data-spcx="tog"></button></div>
    <svg id="spc-g" class="spc-g"></svg>
    <div class="mw-ch mw-scroll spc-pre">${SPC_PRESETS.map(([id, n]) => `<button data-spcp="${id}" class="${c.name === id ? "on" : ""}">${n}</button>`).join("")}</div></div>`;
}
function paintSpc() {
  const g = $("#spc-g"); if (!g || !tfItem?.scurve) return;
  const c = tfItem.scurve, W = g.clientWidth || 320, H = g.clientHeight || 130, pad = 10;
  g.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const X = (u) => pad + u * (W - 2 * pad), Y = (v) => pad + spcY(v) * (H - 2 * pad);
  const keys = c.pts.map(([u, v]) => ({ t: u, v }));
  let d = ""; for (let i = 0; i <= 120; i++) { const u = i / 120; d += `${i ? "L" : "M"}${X(u).toFixed(1)} ${Y(getProp({ kf: { speed: keys } }, "speed", u)).toFixed(1)}`; }
  const line = clampN(localOf(tfItem) / (tfItem.duration || 1), 0, 1);
  g.innerHTML = `<text x="${W - pad - 4}" y="${pad + 9}" class="spc-l" text-anchor="end">10×</text><text x="${W - pad - 4}" y="${H - pad - 3}" class="spc-l" text-anchor="end">0.1×</text>
    <line x1="${pad}" x2="${W - pad}" y1="${Y(1)}" y2="${Y(1)}" class="spc-one"/><text x="${W - pad - 4}" y="${Y(1) - 4}" class="spc-l" text-anchor="end">1×</text>
    <line x1="${X(line)}" x2="${X(line)}" y1="${pad}" y2="${H - pad}" class="spc-now"/>
    <path d="${d}" class="spc-c"/>${c.pts.map(([u, v], i) => `<circle cx="${X(u)}" cy="${Y(v)}" r="7" class="spc-p ${i === spcSel ? "sel" : ""}" data-sp="${i}"/>`).join("")}`;
  const len = $("#spc-len");
  if (len) len.innerHTML = `Длина ${(c.span).toFixed(1)} с → <b>${tfItem.duration.toFixed(1)} с</b>${spcSel >= 0 ? ` · ${c.pts[spcSel][1].toFixed(2)}×` : ""}`;
  const ti = spcAtLine(), tog = $(".spc-tog");   // like CapCut: «+ / − точка» right where the white line stands
  if (tog) { tog.textContent = ti >= 0 ? "− Точка" : "+ Точка"; tog.classList.toggle("del", ti >= 0); }
  const pl = $(".spc-play"); if (pl) pl.innerHTML = playing ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>';
}
/** Index of the inner point under the white line (the ends cannot be removed), or -1. */
function spcAtLine() {
  const c = tfItem?.scurve; if (!c) return -1;
  const u = clampN(localOf(tfItem) / (tfItem.duration || 1), 0, 1);
  return c.pts.findIndex(([a], i) => i > 0 && i < c.pts.length - 1 && Math.abs(a - u) < 0.03);
}
function bindSpc() {
  const g = $("#spc-g"); if (!g) return;
  let drag = null;
  const at = (e) => { const r = g.getBoundingClientRect(); return [clampN((e.clientX - r.left - 10) / (r.width - 20), 0, 1), clampN((e.clientY - r.top - 10) / (r.height - 20), 0, 1)]; };
  g.addEventListener("pointerdown", (e) => {
    const c = tfItem.scurve, [u, y] = at(e); g.setPointerCapture(e.pointerId); pause();
    let i = e.target.dataset?.sp != null ? Number(e.target.dataset.sp) : -1;
    if (i < 0) {   // a tap on the line adds a point there; anywhere else the finger drags the white line (like CapCut)
      const keys = c.pts.map(([a, v]) => ({ t: a, v })), v = getProp({ kf: { speed: keys } }, "speed", u);
      if (Math.abs(spcY(v) - y) > 0.18) { spcSel = -1; drag = { scrub: true }; seek(tfItem.start + u * tfItem.duration); paintSpc(); return; }
      i = c.pts.findIndex(([a]) => a > u); if (i < 0) i = c.pts.length;
      c.pts.splice(i, 0, [u, v]); c.name = "own"; ui.buzz();
    }
    spcSel = i; drag = { i }; paintSpc();
  });
  /* owner 2026-12-04 «много лагов»: the finger sends up to 120 moves a second on his phone; only the newest one is used,
     once per screen frame (the curve, the clip length and the picture), the save + timeline only on release */
  let pend = null, raf = 0;
  const flush = () => {
    raf = 0; const e = pend; pend = null; if (!e || !drag) return;
    if (drag.scrub) { const [u] = at(e); seek(tfItem.start + Math.min(u, 0.999) * tfItem.duration); paintSpc(); return; }
    const c = tfItem.scurve, [u, y] = at(e), i = drag.i, n = c.pts.length;
    const lo = i === 0 ? 0 : c.pts[i - 1][0] + 0.02, hi = i === n - 1 ? 1 : c.pts[i + 1][0] - 0.02;
    let v = spcV(y); if (Math.abs(v - 1) < 0.06) v = 1;   // sticks to 1×
    c.pts[i] = [i === 0 ? 0 : i === n - 1 ? 1 : clampN(u, lo, hi), v]; c.name = "own";
    applySpc(tfItem); paintSpc(); draw();
  };
  g.addEventListener("pointermove", (e) => {
    if (!drag) return;
    pend = { clientX: e.clientX, clientY: e.clientY };
    if (!raf) raf = requestAnimationFrame(flush);
  });
  const up = () => { if (!drag) return; if (raf) { cancelAnimationFrame(raf); flush(); } if (drag.scrub) { drag = null; return; } drag = null; applySpc(tfItem); commit(); renderTimeline(); renderKeyMarks(); paintSpc(); draw(); };
  g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
  paintSpc();
}
const SPD_SLOW = '<svg viewBox="0 0 24 24"><path d="M3 15h1.5a5 5 0 0 1 4.9-4h3.2a5 5 0 0 1 4.9 4H20a1.5 1.5 0 0 0 0-3h-.5"/><path d="M6 15v3M16 15v3"/><path d="M19.5 12a2 2 0 1 0 0-4"/></svg>';
const SPD_FAST = '<svg viewBox="0 0 24 24"><path d="M13 16a3 3 0 0 1 2.24 5"/><path d="M18 12h.01"/><path d="M18 21h-8a4 4 0 0 1-4-4 7 7 0 0 1 7-7h.2L9.6 6.4a1 1 0 1 1 2.8-2.8L15.8 7h.2c3.3 0 6 2.7 6 6v1a2 2 0 0 1-2 2h-1a3 3 0 0 0-3 3"/><path d="M20 8.54V4a2 2 0 1 0-4 0v3"/></svg>';

/** Number on the transform screen: counts to the new value when it jumps (key / undo), follows at once under a finger. */
let fingerDown = false;
document.addEventListener("pointerdown", () => { fingerDown = true; }, true);
document.addEventListener("pointerup", () => { fingerDown = false; }, true);
document.addEventListener("pointercancel", () => { fingerDown = false; }, true);
function countTo(el, to, unit) {
  const from = Number(el.dataset.n);
  el.dataset.n = to;
  cancelAnimationFrame(el._raf);
  if (fingerDown || !Number.isFinite(from) || from === to) { el.textContent = `${to}${unit}`; return; }
  const t0 = performance.now(), D = 200, dec = Number.isInteger(to) && Number.isInteger(from) ? 0 : 1;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
    el.textContent = p < 1 ? `${(from + (to - from) * e).toFixed(dec)}${unit}` : `${to}${unit}`;
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

/* curve view inside the screen: types, presets, Bézier graph, segment name with ‹ › */
const nearT = (a, b) => Math.abs(a - b) < 0.5 / project.fps;
/* owner 2026-12-05 «ключи есть, а пишет нужны»: keys set with the STAR live in item.bk, the section curve only read item.kf.
   When the section has no two keys of its own but the star has, those star keys become the section's keys (same values). */
function starToSection(item, tool) {
  const props = toolKeys(tool, item);
  if (props.some((p) => item.kf?.[p]?.length >= 2)) return true;
  const got = props.filter((p) => item.bk?.[p]?.length >= 2);
  if (!got.length) return false;
  item.kf ??= {};
  for (const p of got) { item.kf[p] = item.bk[p].map((k) => ({ ...k })); delete item.bk[p]; }
  if (item.bk && !Object.keys(item.bk).length) delete item.bk;
  commit(); return true;
}
function tfSeg() {
  const props = toolKeys(tfTool).filter((p) => tfItem.kf?.[p]?.length >= 2);
  if (!props.length) return null;
  const s = segmentAt(tfItem, props[0], localOf(tfItem));
  return s && { ...s, prop: props[0], props, keys: tfItem.kf[props[0]] };
}
/** Applies `fn(key)` to the segment start key of every keyed prop of the tool at the same time. */
function eachSegKey(s, fn) {
  for (const p of s.props) {
    const list = tfItem.kf[p], i = list.findIndex((k) => nearT(k.t, s.from.t));
    if (i >= 0 && i < list.length - 1) fn(list[i]);
  }
}
function renderTfCurve() {
  const box = $("#tf-center"), s = tfSeg();
  if (!s) {
    box.innerHTML = `<div class="tfc-empty"><b>Нужно 2 ключа ◆</b>Поставь ключ (◆+ слева), передвинь линию времени, измени объект — между ключами появится кривая.</div>`;
    return;
  }
  // a refresh of the curve already on screen must not replay the rise-in animation (owner's video: the panel blinked
  // after every release of a handle)
  box.classList.toggle("still", !!box.querySelector("#tfc-graph"));
  const typesScroll = box.querySelector(".tfc-types")?.scrollLeft || 0;   // the type row keeps its place (it jumped back to Безье)
  const c = s.from.c || "bezier", e = s.from.e || SMOOTH;
  const side = c === "bezier"
    ? TF_PRESETS.map((p) => `<button data-tfpre="${p.id}" class="${JSON.stringify(p.e) === JSON.stringify(e) ? "on" : ""}">${presetIcon(p.e)}<span>${p.name}</span></button>`).join("")
    : ["steps", "esteps", "random"].includes(c) ? `<div class="tfc-steps"><small>Шагов</small><div><button data-tf="steps-">−</button><b>${Math.max(2, s.from.n || (c === "random" ? 8 : 4))}</b><button data-tf="steps+">+</button></div></div>` : "";
  box.innerHTML = `<div class="tfc-types v3">${CURVE_TYPES.map((t) => `<button data-tfc="${t.id}" class="${t.id === c ? "on" : ""}">${t.name}</button>`).join("")}</div>
    <div class="tfc-main"><div class="tfc-graph" id="tfc-graph"><svg viewBox="-10 -40 120 180" preserveAspectRatio="none" id="tfc-svg"></svg></div>${side ? `<div class="tfc-side">${side}</div>` : ""}</div>
    <div class="tfc-seg"><button data-tf="sprev" aria-label="Прошлый отрезок" ${s.index > 0 ? "" : "disabled"}>${svg("left")}</button>
      <span><b>${TOOL_NAMES[tfTool]}</b> · ключ ${s.index + 1} → ${s.index + 2} <small>${s.from.t.toFixed(2)}–${s.to.t.toFixed(2)} с</small></span>
      <button data-tf="snext" aria-label="Следующий отрезок" ${s.index < s.keys.length - 2 ? "" : "disabled"}>${svg("right")}</button></div>`;
  drawTfCurve(s);
  setupTfGraph();
  const row = box.querySelector(".tfc-types"), on = row?.querySelector(".on");
  if (row) {
    row.scrollLeft = typesScroll;
    if (on && (on.offsetLeft < row.scrollLeft || on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth))   // chosen type always in sight
      row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
    // a sideways swipe over the row must not pick the type under the finger when it lifts
    row.addEventListener("pointerdown", (ev) => { row._x = ev.clientX; row._moved = false; row._down = true; });
    row.addEventListener("pointermove", (ev) => { if (row._down && Math.abs(ev.clientX - row._x) > 8) row._moved = true; });
    row.addEventListener("scroll", () => { if (row._down) row._moved = true; }, { passive: true });
    for (const t of ["pointerup", "pointercancel"]) row.addEventListener(t, () => { setTimeout(() => { row._down = false; }, 0); });
    row.addEventListener("click", (ev) => { if (row._moved) { ev.stopPropagation(); ev.preventDefault(); row._moved = false; } }, true);
  }
}
/* graph in real pixels so the handles are round; everything stays inside the box (owner: "у кривой есть пределы") */
const TFC_PAD = 16;
function tfcGeom() {
  const g = $("#tfc-graph"), r = g.getBoundingClientRect();
  const w = Math.max(60, r.width), h = Math.max(60, r.height);
  const f = tfSeg()?.from, over = !!f?.o || ["elastic", "esteps"].includes(f?.c), lo = over ? -0.45 : 0, hi = over ? 1.45 : 1;   // elastic swings past the box: show the whole swing   // overshoot: more room above and below
  const sy = (h - 2 * TFC_PAD) / (hi - lo);
  return { r, w, h, X: (v) => TFC_PAD + v * (w - 2 * TFC_PAD), Y: (v) => h - TFC_PAD - (v - lo) * sy,
    inv: (cx, cy) => [(cx - r.left - TFC_PAD) / (w - 2 * TFC_PAD), (h - TFC_PAD - (cy - r.top)) / sy + lo] };
}
function drawTfCurve(s) {
  const svgEl = $("#tfc-svg");
  if (!svgEl) return;
  const { w, h, X, Y } = tfcGeom();
  svgEl.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svgEl.setAttribute("preserveAspectRatio", "none");
  // calm look (owner: no bright colours, plain, pretty and clear; the grid stays): one soft accent, quiet grid
  const c = s.from.c || "bezier", e = s.from.e || SMOOTH;
  const val = (p) => (c === "bezier" ? easeOf({ t: 0, e }, p) : Math.max(-0.45, Math.min(1.45, easeOf(s.from, p))));
  let d = "";
  if (c === "bezier") d = `M${X(0)} ${Y(0)}C${X(e[0])} ${Y(e[1])} ${X(e[2])} ${Y(e[3])} ${X(1)} ${Y(1)}`;
  else for (let i = 0; i <= 120; i++) { const p = i / 120; d += `${i ? "L" : "M"}${X(p).toFixed(1)} ${Y(val(p)).toFixed(1)}`; }
  let grid = "";
  for (let i = 0; i <= 8; i++) { const gx = X(i / 8), gy = Y(i / 8); grid += `<path d="M${gx} ${Y(0)}V${Y(1)}M${X(0)} ${gy}H${X(1)}" stroke="#ffffff${i % 4 ? "0a" : "17"}" stroke-width="1"/>`; }
  const levels = `<text x="${X(0) + 4}" y="${Y(1) - 5}" class="tfc-lv" stroke="none">конец</text><text x="${X(0) + 4}" y="${Y(0) + 13}" class="tfc-lv" stroke="none">начало</text>`;
  let body = `<path d="${d}" fill="none" stroke="#e2c99c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (c === "bezier") body += `<path d="M${X(0)} ${Y(0)}L${X(e[0])} ${Y(e[1])}M${X(1)} ${Y(1)}L${X(e[2])} ${Y(e[3])}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${X(e[0])}" cy="${Y(e[1])}" r="13" fill="#fff" stroke="none"/><circle cx="${X(e[2])}" cy="${Y(e[3])}" r="13" fill="#fff" stroke="none"/>`;   // handles as before (owner)
  const dia = (x, y) => `<path d="M${x} ${y - 6}L${x + 6} ${y}L${x} ${y + 6}L${x - 6} ${y}Z" fill="#e6e8ee" stroke="#16181f" stroke-width="2"/>`;
  const pos = (localOf(tfItem) - s.from.t) / ((s.to.t - s.from.t) || 1);
  const now = pos > 0 && pos < 1 ? `<path d="M${X(pos)} ${Y(0)}V${Y(1)}" stroke="#ffffff70" stroke-width="1.2" stroke-dasharray="4 3"/>` : "";
  svgEl.innerHTML = `${grid}${levels}${now}${body}${dia(X(0), Y(0))}${dia(X(1), Y(1))}`;
}
function setupTfGraph() {
  const graph = $("#tfc-graph");
  if (!graph) return;
  let drag = null;
  graph.addEventListener("pointerdown", (ev) => {
    const s = tfSeg();
    if (!s || (s.from.c || "bezier") !== "bezier") return;
    const geo = tfcGeom();
    const [px, py] = geo.inv(ev.clientX, ev.clientY);
    const e = s.from.e || SMOOTH;
    const h = Math.hypot(px - e[0], py - e[1]) <= Math.hypot(px - e[2], py - e[3]) ? 1 : 2;
    const hx = e[h === 1 ? 0 : 2], hy = e[h === 1 ? 1 : 3];
    drag = { h, s, geo, ox: hx - px, oy: hy - py };   // the handle keeps its distance to the finger (no jump)
    graph.setPointerCapture(ev.pointerId);
  });
  graph.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const [x, y] = drag.geo.inv(ev.clientX, ev.clientY);
    const e = [...(drag.s.from.e || SMOOTH)];
    const over = !!drag.s.from.o;   // "Выход за пределы" (Alight's Enable Overshoot) lets the handles leave the box
    const cx = clampN(x + drag.ox, 0, 1), cy = over ? clampN(y + drag.oy, -0.45, 1.45) : clampN(y + drag.oy, 0, 1);
    if (drag.h === 1) { e[0] = cx; e[1] = cy; } else { e[2] = cx; e[3] = cy; }
    const ee = e.map((v) => Math.round(v * 1000) / 1000);
    eachSegKey(drag.s, (k) => { k.e = [...ee]; delete k.c; if (over) k.o = true; });
    drawTfCurve(drag.s); draw();
  });
  const end = () => { if (drag) { drag = null; commit(); renderTfCurve(); } };
  graph.addEventListener("pointerup", end);
  graph.addEventListener("pointercancel", end);
}

/** Jumps the playhead to the previous/next keyframe of the item (any parameter). */
function jumpKey(dir) {
  const it = tfItem || getLayer() || getClip();
  if (!it) return;
  pause();
  const local = localOf(it), start = t - local, eps = 0.5 / project.fps;
  const ks = markTimes(it).map((x) => x.t);   // star keys too
  const k = dir < 0 ? [...ks].reverse().find((x) => x < local - eps) : ks.find((x) => x > local + eps);
  if (k === undefined) return ui.toast(ks.length ? (dir < 0 ? "Это первый ключ" : "Это последний ключ") : "Ключей пока нет — нажми ◆+");
  ui.buzz();
  glideTo(start + k);
}
/** Moves the line smoothly to `to` (about 0.22 s) instead of jumping. */
let glideRaf = 0;
function glideTo(to) {
  cancelAnimationFrame(glideRaf);
  const from = t, t0 = performance.now(), D = 220;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
    seek(from + (to - from) * e);
    if (p < 1) glideRaf = requestAnimationFrame(step);
  };
  glideRaf = requestAnimationFrame(step);
}

function setupTransformPanel() {
  const onClick = async (e) => {
    const tool = e.target.closest("[data-tool2]");
    if (tool) { ui.buzz(); tfTool = tool.dataset.tool2; tfCurve = false; $("#tf-menu").classList.add("hidden"); renderKeyMarks(); return renderTransform(); }
    const m = e.target.closest("[data-tfm]");
    if (m) {
      ui.buzz(); $("#tf-menu").classList.add("hidden");
      if (m.dataset.tfm === "reset") {
        const ok = await ui.dialog({ title: "Сбросить всё?", text: "Положение, размер, поворот, наклон и их ключи вернутся к началу.", ok: "Сбросить", danger: true });
        if (ok) { resetTransform(tfItem); commit(); draw(); renderTransform(); renderKeyMarks(); }
        return;
      }
      const s = tfSeg(), cm = m.dataset.tfm;
      const curveOf = (k) => ({ c: k.c, e: k.e && [...k.e], n: k.n, o: k.o });
      const putCurve = (k, c) => { for (const f of ["c", "e", "n", "o"]) { if (c[f] === undefined) delete k[f]; else k[f] = Array.isArray(c[f]) ? [...c[f]] : c[f]; } };
      if (cm === "ccopy") { if (s) { tfClip = curveOf(s.from); ui.toast("Кривая скопирована"); } return; }
      if (cm === "cpaste" || cm === "cpasteall") {
        if (!tfClip) return ui.toast("Сначала скопируй кривую");
        if (!s) return;
        if (cm === "cpaste") eachSegKey(s, (k) => putCurve(k, tfClip));
        else for (const p of s.props) tfItem.kf[p].slice(0, -1).forEach((k) => putCurve(k, tfClip));   // every pair of this section
        commit(); draw(); renderTfCurve();
        return ui.toast(cm === "cpaste" ? "Кривая вставлена" : "Кривая вставлена во все ключи");
      }
      if (cm === "cover") {
        if (!s) return;
        const on = !s.from.o;
        eachSegKey(s, (k) => { if (on) k.o = true; else { delete k.o; if (k.e) k.e = [k.e[0], clampN(k.e[1], 0, 1), k.e[2], clampN(k.e[3], 0, 1)]; } });
        commit(); draw(); renderTfCurve();
        return ui.toast(on ? "Выход за пределы: включён" : "Выход за пределы: выключен");
      }
      if (cm === "rigpose") return rigReset(true);
      if (cm === "rigoff") {
        const ok = await ui.dialog({ title: "Убрать кости?", text: "Скелет, поза и ключи костей удалятся, картинка станет обычной.", ok: "Убрать", danger: true });
        if (!ok) return;
        dropBoneKeys(tfItem); delete tfItem.rig; commit(); closeTransform(); return draw();
      }
      tfTool = cm; tfCurve = false; renderKeyMarks(); return renderTransform();
    }
    const rp = e.target.closest("[data-rigp]");
    if (rp) { ui.buzz(); rigSel = rp.dataset.rigp; tfCurve = false; paintTransform._seg = null; renderKeyMarks(); renderTransform(); return draw(); }
    const cl = e.target.closest("[data-clip]");
    if (cl) { ui.buzz(); const i = Number(cl.dataset.clip); if (i < 0) delete tfItem.clip; else tfItem.clip = i; commit(); renderTransform(); return draw(); }
    const rx = e.target.closest("[data-rigx]");
    if (rx) {
      ui.buzz();
      const rig = tfItem.rig, x = rx.dataset.rigx;
      if (x === "ready") { rig.ready = true; tfTool = "bone"; commit(); renderKeyMarks(); renderTransform(); return draw(); }
      if (x === "template") {
        const ok = await ui.dialog({ title: "Поставить скелет заново?", text: "Кружки вернутся на места шаблона, закраска кистью сотрётся. Поза и ключи останутся.", ok: "Заново" });
        if (ok) { resetTemplate(rig); commit(); draw(); }
        return;
      }
      if (x === "erase") { rigErase = !rigErase; return renderTransform(); }
      if (x === "physics") { tfItem.physics = !(tfItem.physics ?? true); commit(); renderTransform(); return draw(); }
      if (x === "clearpaint") return rigReset();
      return;
    }
    const pk = e.target.closest("[data-pk]");
    if (pk) {
      ui.buzz();
      const local = localOf(tfItem), keys = tfChannel(pk.dataset.pk).keys;
      const all = keys.slice(0, 1).every((p) => hasKeyAt(tfItem, local, project.fps, p));
      for (const p of keys) if (all === hasKeyAt(tfItem, local, project.fps, p)) toggleKeyProp(tfItem, p, local, project.fps);
      commit(); draw(); paintTransform(true); renderKeyMarks();
      return ui.toast(all ? "Ключ удалён" : "◆ Ключ");
    }
    const num = e.target.closest("[data-num]");
    if (num) {
      const c = num.dataset.num, ch = tfChannel(c);
      if (tfTool === "scale" && !tfLink && tfActive !== c) { ui.buzz(); tfActive = c; return renderTransform(); }
      const v = await inputBar({ title: ch.label, value: String(ch.get()), hint: `${ch.min} … ${ch.max}`, numeric: true, max: 12 });
      const n = Number(String(v).replace(",", "."));
      if (v !== null && v !== true && Number.isFinite(n)) { ch.set(n); commit(); draw(); paintTransform(true); }
      return;
    }
    const spc = e.target.closest("[data-spc],[data-spcp],[data-spcx]");
    if (spc && tfItem) {
      ui.buzz(); const it = tfItem;
      if (spc.dataset.spc === "curve" && !it.scurve) {   // the curve keeps the whole piece of video that plays now
        const span = srcTime(it, it.duration) - (it.in || 0);
        it.scurve = { pts: structuredClone(SPC_PRESETS[0][2]), span, name: "own" }; spcSel = -1; applySpc(it);
      } else if (spc.dataset.spc === "plain" && it.scurve) {
        const span = it.scurve.span; delete it.scurve; if (it.kf) delete it.kf.speed; delete it.speed; it.duration = Math.max(MIN_CLIP, span);
      } else if (spc.dataset.spcp) {
        const pr = SPC_PRESETS.find((x) => x[0] === spc.dataset.spcp); it.scurve.pts = structuredClone(pr[2]); it.scurve.name = pr[0]; spcSel = -1; applySpc(it);
      } else if (spc.dataset.spcx === "play" && it.scurve) {   // ▶ plays this clip from the start
        if (playing) pause(); else { const lc = localOf(it); if (lc < 0 || lc >= it.duration - 0.05) seek(it.start); play(); }
        return paintSpc();
      } else if (spc.dataset.spcx === "tog" && it.scurve) {
        const c = it.scurve, ti = spcAtLine(), u = clampN(localOf(it) / (it.duration || 1), 0, 1);
        if (ti >= 0) { c.pts.splice(ti, 1); spcSel = -1; }
        else if (u > 0.01 && u < 0.99) {
          const keys = c.pts.map(([a, v]) => ({ t: a, v })), v = Math.round(getProp({ kf: { speed: keys } }, "speed", u) * 100) / 100;
          let i = c.pts.findIndex(([a]) => a > u); if (i < 0) i = c.pts.length;
          c.pts.splice(i, 0, [u, v]); spcSel = i;
        } else return ui.toast("Края — уже точки");
        c.name = "own"; applySpc(it);
      } else return;
      commit(); renderTimeline(); renderKeyMarks(); draw(); return renderTransform();
    }
    const spm = e.target.closest("[data-spm]");
    if (spm) {
      ui.buzz(); tfSpeedMode = spm.dataset.spm;
      document.querySelectorAll("#tf-center [data-spm]").forEach((x) => x.classList.toggle("on", x === spm));
      return ui.toast(SPD_MODES.find((m) => m[0] === tfSpeedMode)[1]);
    }
    const tc = e.target.closest("[data-tfc]");
    if (tc) {
      const s = tfSeg(); if (!s) return;
      ui.buzz();
      eachSegKey(s, (k) => { if (tc.dataset.tfc === "bezier") delete k.c; else k.c = tc.dataset.tfc; });
      commit(); draw(); return renderTfCurve();
    }
    const pre = e.target.closest("[data-tfpre]");
    if (pre) {
      const s = tfSeg(); if (!s) return;
      ui.buzz();
      const ee = TF_PRESETS.find((p) => p.id === pre.dataset.tfpre).e;
      eachSegKey(s, (k) => { k.e = [...ee]; delete k.c; });
      commit(); draw(); return renderTfCurve();
    }
    const b = e.target.closest("[data-tf]");
    if (b && !tfItem && $("#screen-editor").classList.contains("mk-mode") && (b.dataset.tf === "kprev" || b.dataset.tf === "knext")) return jumpKey(b.dataset.tf === "kprev" ? -1 : 1);
    if (!b || !tfItem) return;
    ui.buzz();
    const v = b.dataset.tf;
    if (v === "done") return closeTransform();
    if (v === "zoom") return setTfZoom(TF_ZOOMS[(TF_ZOOMS.indexOf(tfZoom) + 1) % TF_ZOOMS.length]);
    if (v === "more") {
      const menu = $("#tf-menu"), s = tfCurve && tfSeg();
      menu.innerHTML = s
        ? `<button data-tfm="ccopy">Копировать кривую</button><button data-tfm="cpaste">Вставить кривую</button>
           <button data-tfm="cpasteall">Вставить кривую во все ключи</button>
           <button data-tfm="cover" class="${s.from.o ? "on" : ""}">Выход за пределы ${s.from.o ? "✓" : ""}</button>`
        : rigMode ? `<button data-tfm="rigpose">Сбросить позу</button><button data-tfm="rigoff">Убрать кости</button>`
        : `<button data-tfm="tilt">3D-поворот</button><button data-tfm="opacity">Прозрачность</button><button data-tfm="reset">Сбросить всё</button>`;
      return menu.classList.toggle("hidden");
    }
    if (v === "curves") {
      if (!tfCurve && !tfSeg() && !(starToSection(tfItem, tfTool) && tfSeg())) return needKeysDialog();   // like Alight Motion: a window instead of an empty graph
      tfCurve = !tfCurve; paintTransform._seg = null; return renderTransform();
    }
    if (v === "link") { tfLink = !tfLink; tfActive = "w"; return renderTransform(); }
    if (v === "kprev" || v === "knext") return jumpKey(v === "kprev" ? -1 : 1);
    if (v === "sprev" || v === "snext") {
      const s = tfSeg(); if (!s) return;
      const i = s.index + (v === "sprev" ? -1 : 1);
      if (i < 0 || i > s.keys.length - 2) return;
      pause();
      return seek(t - localOf(tfItem) + s.keys[i].t + 1e-3);
    }
    if (v === "steps-" || v === "steps+") {
      const s = tfSeg(); if (!s) return;
      const n = clampN(Math.max(2, s.from.n || (s.from.c === "random" ? 8 : 4)) + (v === "steps+" ? 1 : -1), 2, 30);
      eachSegKey(s, (k) => { k.n = n; });
      commit(); draw(); return renderTfCurve();
    }
    if (v === "star" && tfTool === "speed") {   // owner 2026-12-04: the star did nothing here - on Скорость it keys the speed
      if (tfItem.scurve) return ui.toast("В «Кривой» точки ставятся на графике");
      const local = localOf(tfItem), on = toggleKeyProp(tfItem, "speed", local, project.fps);
      commit(); draw(); paintTransform(true); renderKeyMarks(); updateKfButton(); $("#tf-star")?.classList.toggle("on", on);
      return;
    }
    if (v === "star") {   // the star key: one key for every section at once (owner 2026-12-01)
      const local = localOf(tfItem);
      const added = toggleKey(tfItem, local, project.fps);
      commit(); draw(); paintTransform(true); renderKeyMarks(); updateKfButton();
      return;   // no caption (owner 2026-12-01): the star lighting up says it
    }
    if (v === "rigreset") return rigReset();
    if (v === "key") {
      const local = localOf(tfItem), props = toolKeys(tfTool);
      if (!props.length) return ui.toast("Ключи ставятся в «Двигать»");
      const all = props.every((p) => hasKeyAt(tfItem, local, project.fps, p));
      for (const p of props) if (all === hasKeyAt(tfItem, local, project.fps, p)) toggleKeyProp(tfItem, p, local, project.fps);
      commit(); draw(); paintTransform(true); renderKeyMarks();
      return ui.toast(all ? "Ключ удалён" : "◆ Ключ");
    }
  };
  $("#tf-panel").addEventListener("click", onClick);
  $("#tf-top").addEventListener("click", onClick);
  document.querySelectorAll(".kf-nav").forEach((b) => b.addEventListener("click", onClick));
}

/* ---------- curves: parameters on the left, a small Bézier graph on the right ---------- */
let cvItem = null, cvProp = null, cvClipboard = null;
const PROP_NAMES = { x: "Положение X", y: "Положение Y", z: "Глубина Z", scale: "Масштаб", size: "Размер", rotation: "Поворот",
  opacity: "Прозрачность", skewX: "Наклон X", skewY: "Наклон Y", rotX: "3D X", rotY: "3D Y" };
/** Eframe's own curve look (owner: «too much like Alight Motion — change the design, not the convenience»). */
const SHORT_TYPE = { bezier: "Кривая", bounce: "Отскок", elastic: "Пружина", steps: "Шаги", esteps: "Пр.шаги", random: "Хаос" };
const typeGlyph = (id) => {
  const k = { t: 0, c: id === "bezier" ? undefined : id, e: SMOOTH, n: 4 };
  let d = "";
  for (let i = 0; i <= 32; i++) { const p = i / 32, v = Math.max(-0.3, Math.min(1.3, easeOf(k, p))); d += `${i ? "L" : "M"}${(2 + p * 20).toFixed(1)} ${(19 - v * 14).toFixed(1)}`; }
  return `<svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
};
const presetIcon = (e) => `<svg viewBox="-2 -6 28 36"><path d="M0 24C${e[0] * 24} ${24 - e[1] * 24} ${e[2] * 24} ${24 - e[3] * 24} 24 0" fill="none" stroke="currentColor"/></svg>`;

/** Same words as Alight Motion when there is no curve yet. */
const needKeysDialog = () => ui.dialog({ title: "Требуются ключевые кадры", ok: "OK", single: true,
  text: "Перед настройкой замедления анимации нужно сначала создать как минимум два ключевых кадра ◆.\n\nЕсли ключевые кадры уже есть в другом свойстве (Поворот, Размер, Наклон), выбери это свойство справа перед настройкой замедления." });

/** "Кривые" tool: needs two keys (Alight Motion asks the same), then opens the curve view of the transform screen. */
function openCurvesTool(item) {
  pause();
  const keyed = Object.keys(TF_TOOLS).filter((tool) => !TF_TOOLS[tool].rig).find((tool) => toolKeys.call(null, tool, item).some((p) => item.kf?.[p]?.length >= 2))
    || Object.keys(TF_TOOLS).filter((tool) => !TF_TOOLS[tool].rig).find((tool) => starToSection(item, tool));
  if (!keyed) return needKeysDialog();
  tfTool = keyed;
  openTransform(item);
  tfCurve = true; paintTransform._seg = null;
  renderTransform();
}

function openCurves(item) {
  cvItem = item;
  const props = curvedProps(item);
  if (!props.includes(cvProp)) cvProp = props[0] || null;
  $("#curve-panel").classList.remove("hidden");
  renderCurves();
}
function closeCurves() {
  if ($("#curve-panel").classList.contains("hidden")) return false;
  $("#curve-panel").classList.add("hidden");
  $("#curve-panel").classList.remove("big");
  cvItem = null;
  commit();
  return true;
}

function currentSeg() { return cvItem && cvProp ? segmentAt(cvItem, cvProp, localOf(cvItem)) : null; }

function renderCurves() {
  const props = curvedProps(cvItem);
  $("#cv-params").innerHTML = props.length
    ? props.map((p) => `<button class="cv-param ${p === cvProp ? "on" : ""}" data-cvp="${p}">${PROP_NAMES[p] || p}<i>♦ ${cvItem.kf[p].length}</i></button>`).join("")
    : `<p class="cv-empty"><b>Как сделать плавное движение</b>1. Поставь линию в начало и нажми ◆ внизу<br>2. Передвинь линию, измени объект (Перемещение и изменение)<br>3. Вернись сюда — здесь появится кривая скорости между ключами</p>`;
  const seg = currentSeg();
  const e = seg?.from.e || SMOOTH;
  $("#cv-presets").innerHTML = CURVE_PRESETS.map((c) => `<button data-cvpre="${c.id}" class="${seg && JSON.stringify(c.e) === JSON.stringify(e) ? "on" : ""}">${presetIcon(c.e)}${c.name}</button>`).join("");
  drawCurve();
}

function drawCurve() {
  const svgEl = $("#cv-svg");
  const seg = currentSeg();
  if (!seg) { svgEl.innerHTML = `<text x="50" y="55" text-anchor="middle" fill="#8e8f99" font-size="9">—</text>`; return; }
  const e = seg.from.e || SMOOTH;
  const X = (v) => v * 100, Y = (v) => 100 - v * 100;
  const grid = [0, 25, 50, 75, 100].map((g) => `<path d="M${g} -40V140M-10 ${g}H110" stroke="#ffffff10" stroke-width=".6"/>`).join("");
  svgEl.innerHTML = `${grid}<rect x="0" y="0" width="100" height="100" fill="none" stroke="#ffffff22" stroke-width=".8"/>
    <path d="M${X(0)} ${Y(0)}L${X(e[0])} ${Y(e[1])}M${X(1)} ${Y(1)}L${X(e[2])} ${Y(e[3])}" stroke="#d8bd8a99" stroke-width="1"/>
    <path d="M${X(0)} ${Y(0)}C${X(e[0])} ${Y(e[1])} ${X(e[2])} ${Y(e[3])} ${X(1)} ${Y(1)}" fill="none" stroke="#d8bd8a" stroke-width="2.4" vector-effect="non-scaling-stroke"/>
    <circle cx="0" cy="100" r="3" fill="#fff"/><circle cx="100" cy="0" r="3" fill="#fff"/>
    <circle data-h="1" cx="${X(e[0])}" cy="${Y(e[1])}" r="6" fill="#d8bd8a" stroke="#fff" stroke-width="1.5"/>
    <circle data-h="2" cx="${X(e[2])}" cy="${Y(e[3])}" r="6" fill="#d8bd8a" stroke="#fff" stroke-width="1.5"/>`;
}

function setupCurves() {
  const panel = $("#curve-panel");
  panel.addEventListener("click", (ev) => {
    const p = ev.target.closest("[data-cvp]");
    if (p) { ui.buzz(); cvProp = p.dataset.cvp; return renderCurves(); }
    const pre = ev.target.closest("[data-cvpre]");
    if (pre) {
      const seg = currentSeg();
      if (!seg) return ui.toast("Сначала поставь 2 ключа ◆ — в начале и в конце движения");
      ui.buzz();
      seg.from.e = [...CURVE_PRESETS.find((c) => c.id === pre.dataset.cvpre).e];
      commit(); draw(); return renderCurves();
    }
    const b = ev.target.closest("[data-cv]");
    if (!b) return;
    ui.buzz();
    if (b.dataset.cv === "close") return closeCurves();
    const seg = currentSeg();
    if (b.dataset.cv === "copy") { if (!seg) return ui.toast("Нет кривой"); cvClipboard = [...(seg.from.e || SMOOTH)]; return ui.toast("Кривая скопирована"); }
    if (b.dataset.cv === "paste") {
      if (!cvClipboard || !seg) return ui.toast(cvClipboard ? "Нет кривой" : "Сначала скопируй кривую");
      seg.from.e = [...cvClipboard]; commit(); draw(); renderCurves(); return ui.toast("Кривая вставлена");
    }
  });
  const graph = $("#cv-graph");
  let drag = null, lastTap = 0;
  graph.addEventListener("pointerdown", (ev) => {
    const now = Date.now();
    if (now - lastTap < 300) { panel.classList.toggle("big"); lastTap = 0; setTimeout(drawCurve, 220); return; }
    lastTap = now;
    const seg = currentSeg();
    if (!seg) return;
    const r = graph.getBoundingClientRect();
    const toBox = (cx, cy) => [(((cx - r.left) / r.width) * 120 - 10) / 100, 1 - (((cy - r.top) / r.height) * 180 - 40) / 100];
    const [px, py] = toBox(ev.clientX, ev.clientY);
    const e = seg.from.e || SMOOTH;
    const d1 = Math.hypot(px - e[0], py - e[1]), d2 = Math.hypot(px - e[2], py - e[3]);
    drag = { h: d1 <= d2 ? 1 : 2, seg, toBox };
    graph.setPointerCapture(ev.pointerId);
  });
  graph.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const [x, y] = drag.toBox(ev.clientX, ev.clientY);
    const e = [...(drag.seg.from.e || SMOOTH)];
    const cx = Math.max(0, Math.min(1, x)), cy = Math.max(-0.6, Math.min(1.6, y));
    if (drag.h === 1) { e[0] = cx; e[1] = cy; } else { e[2] = cx; e[3] = cy; }
    drag.seg.from.e = e.map((v) => Math.round(v * 1000) / 1000);
    drawCurve(); draw();
  });
  const end = () => { if (drag) { drag = null; commit(); renderCurves(); } };
  graph.addEventListener("pointerup", end);
  graph.addEventListener("pointercancel", end);
}

/** ◆: add or remove a keyframe for the selected item at the playhead. */
function keyframeAction() {
  pause();
  const item = getLayer() || getClip();
  if (!item || item.type === "audio") return ui.toast("Выбери клип или слой");
  const local = localOf(item);
  const len = isClipItem(item) ? clipLength(item) : item.duration;
  if (local < 0 || local > len) return ui.toast("Линия вне выбранного клипа");
  const added = toggleKey(item, local, project.fps);
  commit();
  draw();
  if (tfItem === item) paintTransform(true);
  void added;   // no caption (owner): the lit star says it
}

function updateKfButton() {
  const btn = $("#kf-btn");
  if (!btn || !project) return;
  const item = getLayer() || getClip();
  const usable = item && item.type !== "audio";
  btn.classList.toggle("off", !usable);
  btn.classList.toggle("on", !!(usable && hasBaseKeyAt(item, localOf(item), project.fps)));
  btn.setAttribute("aria-label", btn.classList.contains("on") ? "Удалить ключ" : "Добавить ключ");
  const ts = $("#tf-star");
  if (ts) ts.classList.toggle("on", !!(usable && (tfItem === item && tfTool === "speed" ? hasKeyAt(item, localOf(item), project.fps, "speed") : hasBaseKeyAt(item, localOf(item), project.fps))));
}
/** Key marks for the row: star keys (item.bk, every section) as stars, section keys as diamonds. */
function markTimes(item) {
  const eps = 0.5 / project.fps;
  const stars = keyTimes({ kf: item.bk }, project.fps);
  const sec = tfItem === item ? sectionKeyTimes(item) : keyTimes({ kf: item.kf }, project.fps);
  const out = stars.map((t) => ({ t, star: true }));
  for (const t of sec) if (!stars.some((x) => Math.abs(x - t) < eps)) out.push({ t, star: false });
  return out.sort((a, b) => a.t - b.t);
}

/** Gives children of `el` an index so they fade in one after another (0.04 s apart). */
function stagger(el) {
  if (!el) return;
  el.classList.add("stagger");
  [...el.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 14)));
}

/* ---------- toolbar actions ---------- */
/** The clip under the playhead, or the selected item if there is one. */
function targetItem() {
  const sel_ = getLayer() || getClip();
  if (sel_) return sel_;
  const hit = [...project.layers].reverse().find((l) => l.type !== "audio" && l.type !== "fx" && !l.hidden && layerActive(l, t));
  if (!hit) return null;
  select({ type: "layer", id: hit.id });
  return hit;
}

export function mainAction(a) {
  if (!project) return;
  if (a === "curves-sheet") return openEaseSheet();
  if (a === "add-menu") return openAddPanel();
  if (a === "overlay") return pickMedia("overlay");
  if (a === "add-3d") return openAddPanel("3d");
  if (a === "subtitles") return addText("subs");
  if (a === "add-text") return addText("text");
  if (a === "music") return pickAudio();
  if (a === "keyframe") return keyframeAction();
  if (a === "fullscreen") {
    const on = $("#screen-editor").classList.toggle("big-preview");
    $("#fs-btn").classList.toggle("on", on);
    return requestAnimationFrame(() => { fitStage(); renderTimeline(); });
  }
  if (a === "undo") return undo();
  if (a === "redo") return redo();
  if (a === "to-start") { pause(); return glideTo(0); }
  if (a === "to-end") { pause(); return glideTo(total()); }
  if (a === "project-settings") return openProjectSheet();
  if (["adjust", "filters", "anim"].includes(a)) {
    const item = targetItem();
    if (!item) return ui.toast("Сначала добавь видео: кнопка +");
    if (a === "adjust") return openAdjust(item);
    if (a === "filters") return openFilters(item);
    return openAnims(item);
  }
}

/* ---------- undo / redo ---------- */
let history = { undo: [], redo: [], last: "" };
const snapshot = () => JSON.stringify({ clips: project.clips, layers: project.layers, aspect: project.aspect, quality: project.quality,
  fps: project.fps, width: project.width, height: project.height, background: project.background });

function recordHistory() {
  const now = snapshot();
  if (now === history.last) return;
  history.undo.push(history.last);
  if (history.undo.length > 60) history.undo.shift();
  history.redo = [];
  history.last = now;
  updateUndoButtons();
}

function restore(state) {
  closeTransform(); closeCurves();   // they held the old objects; edits after undo were lost (bug hunt #2)
  Object.assign(project, JSON.parse(state));
  history.last = state;
  sel = null;
  ui.save(project);
  refreshHeader();
  fitStage();
  renderTimeline();
  seek(Math.min(t, total()));
  updateUndoButtons();
}

function undo() {
  pause();
  if (!history.undo.length) return ui.toast("Нечего отменять");
  history.redo.push(history.last);
  restore(history.undo.pop());
  historyFlash();
}
function historyFlash() {
  const scr = $("#screen-editor");
  scr.classList.remove("histo"); void scr.offsetWidth; scr.classList.add("histo");
  setTimeout(() => scr.classList.remove("histo"), 320);
}

function redo() {
  pause();
  if (!history.redo.length) return ui.toast("Нечего повторять");
  history.undo.push(history.last);
  restore(history.redo.pop());
  historyFlash();
}

function updateUndoButtons() {
  $("#undo-btn").disabled = !history.undo.length;
  $("#redo-btn").disabled = !history.redo.length;
}

/* ---------- + panel ---------- */
let apTab = "media", ap3DMat = "redchrome";
export function openAddPanel(tab) {
  pause();
  if (tab) apTab = tab;
  select(null);
  $("#add-panel").classList.remove("hidden");
  $("#screen-editor").classList.add("panel-open");
  renderAddTab();
}
function closeAddPanel() { stopListening?.(); closeMediaPreview?.(); $("#add-panel").classList.add("hidden"); $("#screen-editor").classList.remove("panel-open"); }

let shapeCat = "basic";
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

function pagesHtml(pages, cls = "") {
  return `<div class="pages">${pages.map((p) => `<div class="page ${cls}">${p}</div>`).join("")}</div>
    <div class="dots">${pages.length > 1 ? pages.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("") : ""}</div>`;
}

/** Each tab is built once into its own pane and then only shown/hidden: switching tabs never redraws the gallery
 *  or the music list, thumbnails and scroll stay (owner, 0.20.7). force = rebuild the current tab (material, permission). */
function renderAddTab(force = false) {
  document.querySelectorAll("#add-panel [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === apTab));
  const host = $("#ap-body");
  let body = host.querySelector(`:scope > .ap-pane[data-pane="${apTab}"]`);
  if (!host.querySelector(":scope > .ap-pane")) host.innerHTML = "";
  host.querySelectorAll(":scope > .ap-pane").forEach((x) => { if (x !== body) x.hidden = true; });
  if (body && !force) {
    if (body.hidden) { body.hidden = false; body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" }); }
    return;
  }
  if (!body) { body = document.createElement("div"); body.className = "ap-pane"; body.dataset.pane = apTab; host.append(body);
    body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" }); }
  body.hidden = false;
  if (apTab === "shape") {
    // all shapes on pages of 6×3, swiped sideways with dots - no category chips (owner: like Alight Motion)
    const shapes = SHAPE_CATS.flatMap((c) => c.ids).map((id) => SHAPES_2D.find((x) => x.id === id)).filter(Boolean);
    body.innerHTML = pagesHtml(chunk(shapes, 18).map((p) => p.map((x) => `<button data-shape="${x.id}" aria-label="${x.name}">${shapeSvg(x)}</button>`).join("")));
  }
  if (apTab === "media" || apTab === "sound") renderGalleryTab(body, apTab === "sound" ? "audio" : "visual");
  if (apTab === "3d") {
    const mats = MATERIALS.map((m) => `<button data-mat="${m.id}" class="${m.id === ap3DMat ? "on" : ""}"><i class="sw" style="background:${m.swatch}"></i>${m.name}</button>`).join("");
    const objs = [`<button class="obj3 model-btn" data-model3d="1"><i class="model-ico">${svg("bones")}</i>Модель .glb/.vrm</button>`,
      ...SHAPES.map((x) => `<button class="obj3" data-obj="${x.id}"><img src="${thumb3D(x.id, ap3DMat)}" alt="">${x.name}</button>`)];
    body.innerHTML = `<div class="mat-row">${mats}</div>` + pagesHtml(chunk(objs, 10).map((p) => p.join("")), "cols5");
  }
  if (apTab === "fx") {   // Эффект-слой (owner 2026-12-04, like Blurrr): a bar over the video from the line
    body.innerHTML = `<div class="efx-chips">${EFX_CATS.map(([k, n]) => `<button data-apefcat="${k}" class="${k === efxCat ? "on" : ""}">${n}</button>`).join("")}</div>
      <div class="efx-grid ap">${EFX_ORDER.filter((id) => efxCat === "all" || EFFECTS[id].cat === efxCat).map((id) => `<button data-efnew="${id}"><img src="${efxTile(id)}" alt=""><span>${escapeHtml(efxShort(id))}</span></button>`).join("")}</div>
      <p class="efx-sub">Полоски-эффекты</p>
      <div class="fx-add">${FX_ORDER.map((k) => `<button data-fxk="${k}"><i>${svg(FX_KINDS[k].ic)}</i>${FX_KINDS[k].name}</button>`).join("")}</div>
      <p class="fx-add-note">Полоска эффекта действует на всё, что под ней</p>`;
  }
  if (apTab === "tpl") {
    const anims = ANIMS.filter((x) => x.id !== "none").map((x) => `<button data-tpl="${x.id}"><i class="tpl-${x.id}"></i>${x.name}</button>`);
    body.innerHTML = pagesHtml(chunk(anims, 8).map((p) => `<div class="tpl-row">${p.join("")}</div>`), "block");
  }
  const pages = body.querySelector(".pages");
  if (pages) pages.onscroll = () => {
    const i = Math.round(pages.scrollLeft / pages.clientWidth);
    body.querySelectorAll(".dots i").forEach((d, k) => d.classList.toggle("on", k === i));
  };
}

async function onAddPanel(e) {
  const tab = e.target.closest("[data-tab]");
  if (tab) { ui.buzz(); apTab = tab.dataset.tab; return renderAddTab(); }
  const cat = e.target.closest("[data-cat]");
  if (cat) { ui.buzz(); shapeCat = cat.dataset.cat; return renderAddTab(true); }
  const side = e.target.closest("[data-side]");
  if (side) {
    ui.buzz();
    const v = side.dataset.side;
    closeAddPanel();
    if (v === "draw") return startDrawing();
    if (v === "text") return addText("text");
    if (v === "subs") return addText("subs");
    return;
  }
  const shape = e.target.closest("[data-shape]");
  if (shape) {
    ui.buzz();
    closeAddPanel();
    return addLayer({ type: "shape", shape: shape.dataset.shape, color: "#ff1f3d", outline: false, glow: false, duration: 3, x: 0.5, y: 0.5, scale: 0.35, rotation: 0, opacity: 1 });
  }
  if (await onGalleryClick(e)) return;
  const ap = e.target.closest("[data-ap]");
  if (ap) {
    ui.buzz();
    closeAddPanel();
    if (ap.dataset.ap === "music") return pickAudio();
    return pickMedia(ap.dataset.ap);
  }
  const fxk = e.target.closest("[data-fxk]");
  if (fxk) {
    ui.buzz(); closeAddPanel();
    const kind = fxk.dataset.fxk, tl = total();
    const start = Math.max(0, Math.min(t, tl - 0.2)), dur = Math.max(0.3, Math.min(kind === "shake" ? 1.5 : 2, (tl || 2) - start));
    addLayer(Object.assign(newFxLayer(kind, start, dur), {}));
    return openFxWin(getLayer());
  }
  const apc = e.target.closest("[data-apefcat]");
  if (apc) { ui.buzz(); efxCat = apc.dataset.apefcat; return renderAddTab(true); }
  const efn = e.target.closest("[data-efnew]");
  if (efn) {   // a new-engine effect as a bar over everything under it
    ui.buzz(); closeAddPanel();
    const tl = total(), start = Math.max(0, Math.min(t, tl - 0.2)), dur = Math.max(0.3, Math.min(2, (tl || 2) - start)), ef = newEfx(efn.dataset.efnew);
    addLayer({ type: "fx", fx: { kind: "efx" }, efx: [ef], start, duration: dur, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 });
    efxWarm([ef.id]);
    return openEfxWin(getLayer(), { page: "par", uid: ef.uid });
  }
  if (e.target.closest("[data-fxsoon]")) { ui.buzz(); return ui.toast("Скоро: делаем по порядку"); }
  const mat = e.target.closest("[data-mat]");
  if (mat) { ui.buzz(); ap3DMat = mat.dataset.mat; return renderAddTab(true); }
  if (e.target.closest("[data-model3d]")) { ui.buzz(); closeAddPanel(); return pickModel(); }
  const obj = e.target.closest("[data-obj]");
  if (obj) {
    ui.buzz();
    closeAddPanel();
    return addLayer({ type: "shape3d", obj: { shape: obj.dataset.obj, material: ap3DMat, spin: 0.35, wobble: 0.25 }, duration: 3, x: 0.5, y: 0.5, scale: 0.6, rotation: 0, opacity: 1 });
  }
  const tpl = e.target.closest("[data-tpl]");
  if (tpl) {
    ui.buzz();
    const item = targetItem();
    if (!item) return ui.toast("Сначала добавь видео или слой");
    item.anim = { id: tpl.dataset.tpl, dur: item.anim?.dur || (/^(letters|flick)$/.test(tpl.dataset.tpl) ? 0.7 : 0.4) };
    commit();
    closeAddPanel();
    previewAnim(item);
    return ui.toast(`Анимация: ${ANIMS.find((x) => x.id === tpl.dataset.tpl).name}`);
  }
}

/* ---------- phone gallery inside the + panel (owner's correction 2: no jump to the system gallery) ---------- */
let apDest = "main";   // Медиа tab: to the main track or as an overlay
const gal = { visual: null, audio: null };   // recent items, cached while the editor is open
const galFull = { kind: "visual", bucket: null, items: [], done: false, loading: false };
const fmtDur = (s) => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const fileUrl = (path) => window.Capacitor?.convertFileSrc?.(path) || path;
const permAlias = (kind) => (androidVersion() >= 13 ? (kind === "audio" ? "audio" : "visual") : "storage");

async function galleryState(kind) {
  if (!isNative || !Gallery) return "web";
  try {
    const st = await Gallery.checkPermissions();
    const v = st[permAlias(kind)];
    return v === "granted" || v === "limited" ? "ok" : "ask";
  } catch { return "web"; }
}
async function askGallery(kind) {
  try {
    const res = await Gallery.requestPermissions({ permissions: [permAlias(kind)] });
    const v = res[permAlias(kind)];
    if (v === "granted" || v === "limited") return true;
  } catch (err) { console.error(err); }
  await ui.dialog({ title: "Нет доступа", ok: "Понятно",
    text: `Открой Настройки → Приложения → Eframe → Разрешения → «${kind === "audio" ? "Музыка и аудио" : "Фото и видео"}» → Разрешить.` });
  return false;
}

const visualTile = (it, i, src) => `<div class="gal-tile" data-gv="${i}" role="button" aria-label="${escapeHtml(it.name || "")}"><img data-tid="${it.id}" alt=""${src ? ` src="${src}"` : ""}>${it.type === "video" ? `<i>${fmtDur(it.duration)}</i>` : ""}<button class="gal-add" data-gi="${i}" aria-label="Добавить">${svg("plus")}</button></div>`;
const audioRow = (it, i) => `<div class="mus ${listen?.id === it.id && !listen.audio.paused ? "playing" : ""}" data-ai="${i}"><span class="mus-ico"><i class="mi-wave">${svg("audio")}</i><i class="mi-play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></i><i class="mi-pause"><svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></i></span>
  <span class="mus-t"><b>${escapeHtml(it.title || it.name || "Звук")}</b><small>${escapeHtml(it.artist && it.artist !== "<unknown>" ? it.artist + " · " : "")}${fmtDur(it.duration)}</small></span>
  <button class="mus-add" data-ai-add="${i}" aria-label="Добавить">${svg("plus")}</button></div>`;

async function renderGalleryTab(body, kind) {
  const audio = kind === "audio";
  const head = audio ? "" : `<div class="gal-dest"><button data-dest="main" class="${apDest === "main" ? "on" : ""}">На дорожку</button><button data-dest="overlay" class="${apDest === "overlay" ? "on" : ""}">Наложением</button></div>`;
  const allBtn = audio ? `<button class="mus-all" data-gal="all">${svg("audio")}<span>Показать все</span>${svg("right")}</button>`
    : `<button class="gal-all" data-gal="all">${svg("media")}<span>Все</span></button>`;
  const state = await galleryState(kind);   // writes into its own pane, so a tab switch meanwhile is fine
  if (state === "web") {   // browser preview: no phone gallery, the system picker opens instead
    body.innerHTML = head + (audio ? `<div class="mus-list">${allBtn}</div>` : `<div class="gal-grid">${allBtn}</div>`);
    return;
  }
  if (state === "ask") {
    body.innerHTML = head + `<div class="gal-perm"><b>${audio ? "Музыка с телефона" : "Фото и видео с телефона"}</b><small>Покажем последние файлы прямо здесь. Они остаются на телефоне.</small><button data-gal="perm">Разрешить доступ</button></div>`;
    return;
  }
  if (!gal[kind]) {
    body.innerHTML = head + `<div class="gal-loading">Загружаю…</div>`;
    // owner 2026-12-05: right after «Создать проект» the list came back short/empty and stayed so until a restart (an
    // empty or failed answer was cached for the whole editor session) - retry a few times and never cache a failure
    let got = null;
    for (let a = 0; a < 3 && !got?.length; a++) {
      if (a) await new Promise((r) => setTimeout(r, 400 * a));
      try { got = (await Gallery.list({ kind, limit: 60 })).items || []; } catch (err) { console.error(err); }
    }
    galBusy[kind] = false;
    if (!got) { body.innerHTML = head + `<div class="gal-perm"><b>Галерея не открылась</b><small>Нажми, чтобы попробовать ещё раз</small><button data-gal="retry">Обновить</button></div>`; return; }
    gal[kind] = got.length ? got : null;   // empty = ask again next time (a fresh phone answer, not a stale one)
    galDone[kind] = got.length < 60;
  }
  const items = gal[kind] || [];
  if (audio) body.innerHTML = `<div class="mus-list">${allBtn}${items.map(audioRow).join("") || `<p class="gal-none">На телефоне нет музыки</p>`}</div>`;
  else {
    body.innerHTML = head + `<div class="gal-grid">${allBtn}${items.map((it, i) => visualTile(it, i)).join("")}</div>`;
    loadThumbs(items, body);
  }
  // all files, not only the newest: more load while scrolling (sideways for media, down for music)
  const box = body.querySelector(audio ? ".mus-list" : ".gal-grid");
  box?.addEventListener("scroll", () => {
    const near = box.scrollTop + box.clientHeight > box.scrollHeight - 300;   // both lists scroll down now (owner)
    if (near) galMore(kind, box);
  }, { passive: true });
}

const galDone = { visual: false, audio: false }, galBusy = { visual: false, audio: false };
async function galMore(kind, box) {
  if (galDone[kind] || galBusy[kind] || !gal[kind]) return;
  galBusy[kind] = true;
  try {
    const from = gal[kind].length;
    const { items } = await Gallery.list({ kind, limit: 60, offset: from });
    if (items.length < 60) galDone[kind] = true;
    gal[kind].push(...items);
    box.insertAdjacentHTML("beforeend", items.map((it, i) => (kind === "audio" ? audioRow(it, from + i) : visualTile(it, from + i, thumbCache.get(it.id)))).join(""));
    if (kind !== "audio") loadThumbs(items, box);
  } catch (err) { console.error(err); galDone[kind] = true; }
  galBusy[kind] = false;
}

const thumbCache = new Map();
async function loadThumbs(items, root) {
  const need = items.filter((it) => !thumbCache.has(it.id));
  const paint = () => root.querySelectorAll("img[data-tid]").forEach((img) => { const p = thumbCache.get(Number(img.dataset.tid)); if (p && !img.src) img.src = p; });
  paint();
  for (let i = 0; i < need.length; i += 12) {
    try {
      const { paths } = await Gallery.thumbs({ items: need.slice(i, i + 12).map((it) => ({ id: it.id, type: it.type })) });
      for (const [id, p] of Object.entries(paths)) thumbCache.set(Number(id), fileUrl(p));
    } catch (err) { console.error(err); }
    paint();
  }
}

/** Copies the phone file into the app and adds it like a picked file. */
async function addFromGallery(it) {
  ui.toast("Добавляю…");
  let file;
  try {
    const { path } = await Gallery.copy({ uri: it.uri, name: it.name || "media" });
    if (it.name) galleryUris.set(it.name, it.uri);
    const blob = await (await fetch(fileUrl(path))).blob();
    file = new File([blob], it.name || "media", { type: it.mime || blob.type });
  } catch (err) {
    return ui.dialog({ title: "Файл не открылся", text: err.message || String(err), ok: "Понятно" });
  }
  closeAddPanel(); closeGalleryFull();
  if (it.type === "audio") return addAudioFile(file);
  pickMode = apDest;
  return addFiles([file]);
}

/* full list with folders ("Все" / "Показать все") */
async function openGalleryFull(kind) {
  if (!isNative || !Gallery) { closeAddPanel(); return kind === "audio" ? pickAudio() : pickMedia(apDest); }
  Object.assign(galFull, { kind, bucket: null, items: [], done: false, loading: false });
  const el = $("#gal-full");
  el.classList.toggle("audio", kind === "audio");
  $("#gal-title").textContent = kind === "audio" ? "Музыка" : "Фото и видео";
  $("#gal-items").innerHTML = "";
  $("#gal-folders").innerHTML = "";
  el.classList.remove("hidden");
  try {
    const { buckets } = await Gallery.buckets({ kind });
    $("#gal-folders").innerHTML = `<button data-bucket="" class="on">Все</button>` + buckets.map((b) => `<button data-bucket="${escapeHtml(b.name)}">${escapeHtml(b.name)} <small>${b.count}</small></button>`).join("");
  } catch (err) { console.error(err); }
  loadMoreFull();
}
function closeGalleryFull() {
  stopListening();
  const el = $("#gal-full");
  if (!el || el.classList.contains("hidden")) return false;
  el.classList.add("hidden");
  return true;
}
async function loadMoreFull() {
  if (galFull.loading || galFull.done) return;
  galFull.loading = true;
  const audio = galFull.kind === "audio";
  try {
    const { items } = await Gallery.list({ kind: galFull.kind, limit: 60, offset: galFull.items.length, ...(galFull.bucket ? { bucket: galFull.bucket } : {}) });
    const from = galFull.items.length;
    galFull.items.push(...items);
    if (items.length < 60) galFull.done = true;
    const box = $("#gal-items");
    box.insertAdjacentHTML("beforeend", items.map((it, i) => (audio ? audioRow(it, from + i) : visualTile(it, from + i, thumbCache.get(it.id)))).join(""));
    if (!galFull.items.length) box.innerHTML = `<p class="gal-none">Здесь пусто</p>`;
    if (!audio) loadThumbs(items, box);
  } catch (err) { console.error(err); galFull.done = true; }
  galFull.loading = false;
}
function setupGalleryFull() {
  const el = $("#gal-full");
  el.addEventListener("click", async (e) => {
    if (e.target.closest("[data-galx]")) { ui.buzz(); return closeGalleryFull(); }
    const b = e.target.closest("[data-bucket]");
    if (b) {
      ui.buzz();
      el.querySelectorAll("[data-bucket]").forEach((x) => x.classList.toggle("on", x === b));
      Object.assign(galFull, { bucket: b.dataset.bucket || null, items: [], done: false });
      $("#gal-items").innerHTML = "";
      $("#gal-items").scrollTop = 0;
      return loadMoreFull();
    }
    const lis = e.target.closest(".mus[data-ai]");
    if (lis && !e.target.closest("[data-ai-add]")) { ui.buzz(); return listenTrack(galFull.items[Number(lis.dataset.ai)], lis); }
    const pv = e.target.closest("[data-gv]");
    if (pv && !e.target.closest("[data-gi]")) { ui.buzz(); return openMediaPreview(galFull.items[Number(pv.dataset.gv)]); }
    const t = e.target.closest("[data-gi], [data-ai], [data-ai-add]");
    if (t) { ui.buzz(); stopListening(); const i = Number(t.dataset.gi ?? t.dataset.ai ?? t.dataset.aiAdd); return addFromGallery(galFull.items[i]); }
  });
  $("#gal-items").addEventListener("scroll", (e) => {
    const sc = e.currentTarget;
    if (sc.scrollTop + sc.clientHeight > sc.scrollHeight - 400) loadMoreFull();
  }, { passive: true });
}

/* watch a video / see a photo before adding it (owner): a player over the preview, "Добавить" adds it */
let mediaPrev = null;
async function openMediaPreview(it) {
  if (!it) return;
  if (mediaPrev === it) return closeMediaPreview();   // tap the same tile again = stop the preview
  stopListening(); closeMediaPreview(); pause();
  const box = $("#gal-prev");
  mediaPrev = it;
  box.querySelector(".gp-name").textContent = it.name || "";
  // only over the editor's picture, the size of the preview (owner: not the whole screen)
  const full = !$("#gal-full").classList.contains("hidden");
  const sw = $(".stage-wrap").getBoundingClientRect(), sc = $("#screen-editor").getBoundingClientRect();
  box.classList.toggle("full", full);
  if (!full) {   // plays right in the editor's picture, exactly where the project shows (owner)
    const st = $("#stage").getBoundingClientRect();
    Object.assign(box.style, { top: `${st.top - sc.top}px`, left: `${st.left - sc.left}px`, width: `${st.width}px`, height: `${st.height}px`, bottom: "auto", right: "auto" });
  } else Object.assign(box.style, { top: "", left: "", width: "", height: "", bottom: "", right: "" });
  document.querySelectorAll("[data-gv]").forEach((x) => x.classList.toggle("previewing", Number(x.dataset.gv) >= 0 && (full ? galFull.items : gal.visual)?.[Number(x.dataset.gv)] === it));
  const stage = box.querySelector(".gp-stage");
  stage.innerHTML = `<div class="gp-wait">Загружаю…</div>`;
  box.classList.remove("hidden");
  try {
    const url = isNative && Gallery ? fileUrl((await Gallery.copy({ uri: it.uri, name: it.name || "media" })).path) : it.uri;
    if (mediaPrev !== it) return;
    stage.innerHTML = it.type === "video" ? `<video src="${url}" autoplay playsinline loop></video>` : `<img src="${url}" alt="">`;
  } catch (err) { console.error(err); stage.innerHTML = `<div class="gp-wait">Этот файл не открывается</div>`; }
}
function closeMediaPreview() {
  const box = $("#gal-prev");
  if (!box || box.classList.contains("hidden")) return false;
  box.querySelector("video")?.pause();
  box.querySelector(".gp-stage").innerHTML = "";
  box.classList.add("hidden");
  document.querySelectorAll(".previewing").forEach((x) => x.classList.remove("previewing"));
  mediaPrev = null;
  return true;
}
function setupMediaPreview() {
  $("#gal-prev").addEventListener("click", (e) => {
    const b = e.target.closest("[data-gp]");
    if (!b) return;
    ui.buzz();
    if (b.dataset.gp === "add" && mediaPrev) { const it = mediaPrev; closeMediaPreview(); return addFromGallery(it); }
    closeMediaPreview();
  });
}

/* listen to a track before adding it: tap the row = play / pause, "+" adds (owner) */
let listen = null;   // { audio, id, row }
function stopListening() {
  if (!listen) return;
  listen.audio.pause(); listen.audio.removeAttribute("src"); listen.audio.load();
  listen.row?.classList.remove("playing");
  listen = null;
}
async function listenTrack(it, row) {
  if (!it) return;
  if (listen?.id === it.id) {   // same row: pause / play
    if (listen.audio.paused) { listen.audio.play().catch(() => {}); row.classList.add("playing"); }
    else { listen.audio.pause(); row.classList.remove("playing"); }
    return;
  }
  stopListening();
  pause();
  row.classList.add("playing", "loading");
  const audio = new Audio();
  listen = { audio, id: it.id, row };
  try {
    let url;
    if (isNative && Gallery) url = fileUrl((await Gallery.copy({ uri: it.uri, name: it.name || "track" })).path);
    else url = it.uri;
    if (listen?.audio !== audio) return;
    audio.src = url;
    audio.onended = () => { row.classList.remove("playing"); };
    await audio.play();
  } catch (err) { console.error(err); ui.toast("Этот трек не проигрывается"); stopListening(); }
  row.classList.remove("loading");
}

/** Clicks inside the Медиа / Звук tabs. Returns true when handled. */
async function onGalleryClick(e) {
  const d = e.target.closest("[data-dest]");
  if (d) { ui.buzz(); apDest = d.dataset.dest; document.querySelectorAll("#ap-body [data-dest]").forEach((x) => x.classList.toggle("on", x === d)); return true; }
  const g = e.target.closest("[data-gal]");
  if (g) {
    ui.buzz();
    const kind = apTab === "sound" ? "audio" : "visual";
    if (g.dataset.gal === "perm") { if (await askGallery(kind)) { gal[kind] = null; renderAddTab(true); } return true; }
    if (g.dataset.gal === "all") { openGalleryFull(kind); return true; }
    if (g.dataset.gal === "retry") { gal[kind] = null; renderAddTab(true); return true; }
  }
  const lis = e.target.closest(".mus[data-ai]");
  if (lis && !e.target.closest("[data-ai-add]")) { ui.buzz(); listenTrack(gal.audio?.[Number(lis.dataset.ai)], lis); return true; }
  const pv = e.target.closest("[data-gv]");
  if (pv && !e.target.closest("[data-gi]")) { ui.buzz(); openMediaPreview(gal.visual?.[Number(pv.dataset.gv)]); return true; }
  const t = e.target.closest("[data-gi], [data-ai], [data-ai-add]");
  if (t) {
    ui.buzz();
    stopListening();
    const kind = t.dataset.gi != null ? "visual" : "audio";
    const it = gal[kind]?.[Number(t.dataset.gi ?? t.dataset.ai ?? t.dataset.aiAdd)];
    if (it) addFromGallery(it);
    return true;
  }
  return false;
}

/** Plays the first second of an item so the new animation is visible right away. */
function previewAnim(item, out = false) {
  const start = item.start ?? layout(project.clips).starts[project.clips.indexOf(item)] ?? 0;
  const d = (out ? item.animOut?.dur : item.anim?.dur) || 0.4, from = out ? Math.max(start, start + (item.duration || 0) - d - 0.4) : start;
  seek(from).then(() => play());
  setTimeout(() => { if (playing) pause(); }, Math.max(1200, d * 1000 + 500));
}

/* ---------- music ---------- */
function pickAudio() {
  pause();
  const input = $("#audio-input");
  input.value = "";
  input.click();
}

async function onAudioPicked(e) { await addAudioFile(e.target.files[0]); }

async function addAudioFile(file) {
  if (!file || !project) return;
  ui.toast("Добавляю звук…");
  try {
    const mediaId = ui.uid();
    const info = await importAudio(file, mediaId);
    addLayer({ type: "audio", mediaId, name: info.name, srcDuration: info.srcDuration, in: 0,
      duration: info.srcDuration, volume: 1 });   // the whole track (owner: a 3-minute song must not be cut)
    ui.toast("Звук добавлен");
  } catch (err) {
    ui.dialog({ title: "Звук не добавился", text: err.message || String(err), ok: "Понятно" });
  }
}

/* ---------- filters, animations, colours ---------- */
/* ---------- Маска (owner 2026-12-01): CapCut shapes + Перо (own shape by finger), finger on the picture + exact numbers,
   keyed through the star. A yellow frame on the picture: drag = move, two fingers = size/turn, side handles = width/
   height, the arrow below = feather; in Перо a tap adds a point, drag moves it, double tap removes it. ---------- */
const MASK_SHAPES = [["none", "Нет", '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>'],
  ["line", "Линия", '<path d="M3 12h18"/><path d="M5 12v7h14v-7" stroke-dasharray="2 2.4"/>'],
  ["mirror", "Зеркало", '<path d="M3 8h18M3 16h18"/>'], ["circle", "Круг", '<circle cx="12" cy="12" r="8"/>'],
  ["rect", "Прямоуг.", '<rect x="4" y="6" width="16" height="12" rx="2"/>'],
  ["heart", "Сердце", '<path d="M12 19s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 7.6a3.8 3.8 0 0 1 7 2.2C19 14.6 12 19 12 19z"/>'],
  ["star", "Звезда", '<path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.4 9.8l6-.7z"/>'],
  ["pen", "Перо", '<path d="M4 20l4-1 10.5-10.5-3-3L5 16z"/><path d="M14 7l3 3"/>'],
  ["text", "Текст", '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>']];
const MASK_SYMBOLS = ["★", "♥", "⚡", "☾", "✦", "✿", "☠", "♛", "😈", "🔥", "👁", "💀"];   // quick shapes for the text mask
let maskTab = "feather", maskClip = null;   // copied mask (Копировать / Вставить) stays while the app is open
const MK_MODES = [["add", "Добавить", '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'],
  ["sub", "Вычесть", '<circle cx="9" cy="12" r="6"/><path d="M15 6a6 6 0 0 1 0 12" stroke-dasharray="2 2"/>'],
  ["isect", "Пересечь", '<path d="M12 7.2a6 6 0 0 1 0 9.6a6 6 0 0 1 0-9.6z" fill="currentColor"/><circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>']];
const MK_LAYER_IC = '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5" />';
function openMask(item) {
  moreLater("mask", item);
  const sheet = $("#sheet-pick"), body = $("#pick-body");
  const fps = project.fps, local = () => localOf(item);
  let sel = 0, penSel = -1;   // selected mask (number, or "matte" for Маска слоем) and selected pen point
  const cur = () => (sel === "matte" ? null : maskOf(item, sel));
  const count = () => maskList(item).length;
  const pre = () => maskPre(sel === "matte" ? 0 : sel);
  const val = (k) => getProp(item, pre() + k, local());
  let rafQ = 0;   // phone lag (owner 2026-12-02): many changes per frame -> one redraw per frame
  const redraw = () => { if (rafQ) return; rafQ = requestAnimationFrame(() => { rafQ = 0; draw(); paintOv(); paint(); }); };
  const set = (k, v) => { if (cur()) { setProp(item, pre() + k, v, local(), fps); redraw(); } };
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  /* variant A (owner 2026-12-01): thin shape icons, chips with values, one ruler dial like Перемещение */
  const PRM = { x: ["X", -100, 100, 100, "%"], y: ["Y", -100, 100, 100, "%"], w: ["Ширина", 2, 300, 100, "%"], h: ["Высота", 2, 300, 100, "%"],
    rot: ["Поворот", -180, 180, 1, "°"], feather: ["Растушёвка", 0, 100, 1, ""], round: ["Скругление", 0, 100, 1, ""],
    op: ["Прозрачность", 0, 100, 1, "%"], exp: ["Расширение", -100, 100, 1, ""] };
  const chipsFor = (t) => t === "text" ? ["x", "y", "h", "w", "rot", "feather", "exp", "op"] : t === "line" || t === "pen" ? ["x", "y", "rot", "feather", "exp", "op"] : t === "mirror" ? ["x", "y", "h", "rot", "feather", "exp", "op"]
    : ["x", "y", "w", "h", "rot", "feather", ...(t === "rect" ? ["round"] : []), "exp", "op"];
  const INV = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>';
  const CP = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
  const PS = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3h6v2"/><path d="M9 12h6M9 16h4"/></svg>';
  const DEL = '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  const fresh = (t) => ({ type: t, mode: "add", x: 0, y: 0, w: t === "mirror" ? 1 : 0.6, h: t === "mirror" ? 0.3 : 0.6, rot: 0, feather: 0, round: 0, op: 100, exp: 0, invert: false, pts: [], ...(t === "pen" ? { bz: 1 } : {}), ...(t === "text" ? { w: 1, h: 0.3, text: "EFRAME", font: "Russo One" } : {}) });
  for (const m of maskList(item)) if (m.type === "pen" && !m.bz) { m.pts = penToBezier(m.pts || []); m.bz = 1; }   // old pen: same outline, now with handles
  const layerName = (l) => l.type === "text" ? `Текст «${String(l.text || "").slice(0, 12)}»` : { media: l.kind === "video" ? "Видео" : "Фото", shape: "Фигура", shape3d: "3D" }[l.type] || "Слой";
  body.dataset.title = "mask";
  body.innerHTML = `<div class="fx-head"><b>Маска</b><button class="mk-ib" data-mk="delpt" aria-label="Удалить точку" hidden>${DEL}</button><button class="mk-ib" data-mk="copy" aria-label="Копировать маску">${CP}</button><button class="mk-ib" data-mk="paste" aria-label="Вставить маску">${PS}</button>
      <button class="mk-invp mk-inv" data-mk="invert">${INV}<span>Инверсия</span></button><button class="mk-ib mk-star" data-mk="star" aria-label="Ключ">${STAR_SVG}</button><button class="adj-ok" data-mk="done" aria-label="Готово">${OK}</button></div>
    <div class="mk-list" id="mk-list"></div>
    <div class="mk-row">${MASK_SHAPES.map(([k, n, ic]) => `<button data-mshape="${k}"><svg viewBox="0 0 24 24">${ic}</svg><span>${n}</span></button>`).join("")}<button data-mshape="layer"><svg viewBox="0 0 24 24">${MK_LAYER_IC}</svg><span>Слой</span></button></div>
    <div class="mk-layers hidden" id="mk-layers"></div>
    <div class="mk-text hidden" id="mk-text"><input id="mk-text-in" type="text" maxlength="40" autocomplete="off" placeholder="Слово, символ или эмодзи">
      <div class="mk-fonts">${MASK_FONTS.map(([f, n]) => `<button data-mfont="${f}" style="font-family:'${f}'">${n}</button>`).join("")}</div>
      <div class="mk-syms">${MASK_SYMBOLS.map((c) => `<button data-msym="${c}">${c}</button>`).join("")}</div></div>
    <div class="mk-chips" id="mk-chips"></div>
    <div class="mk-dialbox"><div class="mk-dial" id="mk-dial"><div class="mk-strip" id="mk-strip"></div></div><i class="mk-needle"></i></div>
    <p class="mk-hint" id="mk-hint"></p>`;
  const PER = 4;   // ruler: px per unit
  const dial = $("#mk-dial"), strip = $("#mk-strip"), listEl = $("#mk-list"), layersEl = $("#mk-layers");
  { const inp = $("#mk-text-in");   // Маска-текст: typed letters redraw at once, one undo step when the keyboard closes
    inp.oninput = () => { if (cur()?.type !== "text") return; cur().text = inp.value; redraw(); };
    inp.onchange = () => { if (cur()?.type === "text") commit(); };
    inp.onkeydown = (e) => { if (e.key === "Enter") inp.blur(); }; }
  const fmtV = (k) => { const [, , , mul, u] = PRM[k]; return `${Math.round(val(k) * mul)}${u}`; };
  const paintList = () => {   // Маска 1 · Маска 2 · Слой · +   (tap = choose, hold = delete); mode buttons for the chosen one
    const n = count(), ms = maskList(item);
    if (sel !== "matte" && sel >= n) sel = Math.max(0, n - 1);
    if (sel === "matte" && !item.matte) sel = 0;
    const modeIc = (m) => `<svg viewBox="0 0 24 24">${MK_MODES.find((x) => x[0] === (m.mode || "add"))[2]}</svg>`;
    listEl.innerHTML = (n || item.matte ? ms.map((m, i) => `<button data-mi="${i}" class="${sel === i ? "on" : ""}">${n > 1 ? modeIc(m) : ""}Маска ${i + 1}</button>`).join("")
      + (item.matte ? `<button data-mi="matte" class="${sel === "matte" ? "on" : ""}"><svg viewBox="0 0 24 24">${MK_LAYER_IC}</svg>Слой</button>` : "")
      + (n ? `<button data-mi="add" class="mk-add" aria-label="Ещё маска"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>` : "") : "")
      + (n > 1 && sel !== "matte" ? `<span class="mk-modes">${MK_MODES.map(([k, nm, ic]) => `<button data-mmode="${k}" class="${(cur()?.mode || "add") === k ? "on" : ""}" aria-label="${nm}"><svg viewBox="0 0 24 24">${ic}</svg></button>`).join("")}</span>` : "");
    listEl.classList.toggle("hidden", !n && !item.matte);
  };
  const paint = () => {
    paintList();
    const m = cur(), mt = sel === "matte", type = mt ? "layer" : m?.type || "none";
    body.querySelectorAll("[data-mshape]").forEach((b) => b.classList.toggle("on", b.dataset.mshape === type));
    { const tb = $("#mk-text"), inp = $("#mk-text-in");
      tb.classList.toggle("hidden", type !== "text");
      if (type === "text") { if (document.activeElement !== inp) inp.value = m.text || ""; tb.querySelectorAll("[data-mfont]").forEach((b) => b.classList.toggle("on", b.dataset.mfont === (m.font || "Russo One"))); } }
    body.querySelector(".mk-inv").classList.toggle("on", mt ? !!item.matte?.invert : !!m?.invert);
    body.querySelector("[data-mk=invert]").disabled = !m && !mt;
    body.querySelector("[data-mk=copy]").disabled = !m;
    body.querySelector(".mk-star").classList.toggle("on", hasBaseKeyAt(item, local(), fps));
    body.querySelector("[data-mk=paste]").disabled = !maskClip;
    body.querySelector("[data-mk=delpt]").hidden = !(m?.type === "pen" && penSel >= 0 && penSel < (m.pts?.length || 0));
    const chips = $("#mk-chips");
    if (mt) {   // Маска слоем: by transparency or by brightness
      const sig = "matte:" + item.matte.by;
      if (chips.dataset.sig !== sig) { chips.dataset.sig = sig; chips.innerHTML = [["alpha", "По прозрачности"], ["luma", "По яркости"]].map(([k, n]) => `<button data-mby="${k}" class="${item.matte.by === k ? "on" : ""}">${n}</button>`).join(""); }
      dial.classList.add("off");
      const src = project.layers.find((x) => x.id === item.matte.id);
      $("#mk-hint").textContent = src ? `Видно только внутри: ${layerName(src)}. Сам слой спрятан` : "Слой удалён — выбери другой";
      return;
    }
    const list = m ? chipsFor(type) : [];
    if (!list.includes(maskTab)) maskTab = list.includes("feather") ? "feather" : list[0] || "x";
    if (chips.dataset.sig !== type) { chips.dataset.sig = type; chips.innerHTML = list.map((k) => `<button data-mkp="${k}">${PRM[k][0]}<b></b></button>`).join(""); }
    chips.querySelectorAll("[data-mkp]").forEach((b) => { b.classList.toggle("on", b.dataset.mkp === maskTab); b.querySelector("b").textContent = fmtV(b.dataset.mkp); });
    dial.classList.toggle("off", !m);
    if (m) {
      const [, mn, mx, mul] = PRM[maskTab];
      const w = (mx - mn) * PER;
      if (strip.dataset.k !== maskTab) {   // ticks every 5 units, long ones every 25; the needle sits in the middle
        strip.dataset.k = maskTab;
        const cw = dial.clientWidth || 360;
        strip.style.width = `${cw + w}px`;
        let html = "";
        for (let u = Math.ceil(mn / 5) * 5; u <= mx; u += 5) html += `<i style="left:${cw / 2 + (u - mn) * PER}px" class="${u % 25 === 0 ? "l" : ""}${u === 0 ? " z" : ""}"></i>`;
        strip.innerHTML = html;
      }
      const want = (clampN(val(maskTab) * mul, mn, mx) - mn) * PER;
      if (!dial._touch && Math.abs(dial.scrollLeft - want) > 1) { dial._prog = true; dial.scrollLeft = want; }
    }
    $("#mk-hint").textContent = !m ? "Выбери форму" : type === "pen" ? (val("pts").length < 3 ? "Нажми — острая точка, нажми и тяни — плавная (минимум 3)" : "Тащи точки и ручки. Двойной тап — острая/плавная")
      : "Тащи рамку пальцем, два пальца — размер и поворот";
  };
  dial.addEventListener("scroll", () => {
    if (dial._prog) { dial._prog = false; return; }
    if (!cur()) return;
    const [, mn, mx, mul] = PRM[maskTab];
    const u = clampN(Math.round(mn + dial.scrollLeft / PER), mn, mx);
    if (Math.round(val(maskTab) * mul) !== u) { set(maskTab, u / mul); if (ui.settings().haptics && navigator.vibrate && u % 10 === 0) navigator.vibrate(2); }
  }, { passive: true });
  dial.addEventListener("pointerdown", () => { dial._touch = true; });
  dial.addEventListener("pointerup", () => { dial._touch = false; commit(); });
  dial.addEventListener("touchend", () => { dial._touch = false; setTimeout(commit, 300); }, { passive: true });
  /* hold a mask chip = delete it */
  let holdT = 0;
  listEl.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("[data-mi]"); if (!b || b.dataset.mi === "add") return;
    holdT = setTimeout(() => {
      holdT = -1; ui.buzz();
      if (b.dataset.mi === "matte") delete item.matte; else { removeMask(item, Number(b.dataset.mi)); sel = 0; }
      penSel = -1; commit(); draw(); paintOv(); paint(); ui.toast("Маска удалена");
    }, 520);
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) listEl.addEventListener(ev, () => { if (holdT > 0) clearTimeout(holdT); });
  /* ---- the frame on the picture ---- */
  let ov = $("#mask-ov");
  if (!ov) { ov = document.createElementNS("http://www.w3.org/2000/svg", "svg"); ov.id = "mask-ov"; $(".stage-wrap").appendChild(ov); }
  ov.classList.remove("hidden");
  const geo = () => {   // layer box on screen: centre, rotation, scale from frame px to screen px
    const c = canvas(), W = c.width, H = c.height, r = c.getBoundingClientRect(), wr = $(".stage-wrap").getBoundingClientRect();
    const L = layerAt(item, local()), box = layerBox(c.getContext("2d"), L, W, H), k = r.width / W;
    return { cx: r.left - wr.left + L.x * W * k, cy: r.top - wr.top + L.y * H * k, rot: (L.rotation || 0) * Math.PI / 180, sx: (L.sx ?? 1) * k, sy: (L.sy ?? 1) * k, bw: box.w, bh: box.h };
  };
  const toScr = (g, bx, by) => { const x = bx * g.sx, y = by * g.sy; return [g.cx + x * Math.cos(g.rot) - y * Math.sin(g.rot), g.cy + x * Math.sin(g.rot) + y * Math.cos(g.rot)]; };
  const toBox = (g, X, Y) => { const dx = X - g.cx, dy = Y - g.cy; const x = dx * Math.cos(-g.rot) - dy * Math.sin(-g.rot), y = dx * Math.sin(-g.rot) + dy * Math.cos(-g.rot); return [x / g.sx, y / g.sy]; };
  // mask space (parts of the box around the mask centre, unturned) <-> screen
  const mkScr = (g, a, b, i = sel) => { const pr = maskPre(i), L = local();
    const mx = getProp(item, pr + "x", L) * g.bw, my = getProp(item, pr + "y", L) * g.bh, mr = getProp(item, pr + "rot", L) * Math.PI / 180, ek = Math.max(0.02, 1 + getProp(item, pr + "exp", L) / 100);
    const px = a * g.bw * ek, py = b * g.bh * ek;
    return toScr(g, px * Math.cos(mr) - py * Math.sin(mr) + mx, px * Math.sin(mr) + py * Math.cos(mr) + my); };
  const scrMk = (g, X, Y) => { const [bx, by] = toBox(g, X, Y), mx = val("x") * g.bw, my = val("y") * g.bh, mr = -val("rot") * Math.PI / 180, ek = Math.max(0.02, 1 + val("exp") / 100);
    const dx = bx - mx, dy = by - my; return [(dx * Math.cos(mr) - dy * Math.sin(mr)) / g.bw / ek, (dx * Math.sin(mr) + dy * Math.cos(mr)) / g.bh / ek]; };
  const outline = (g, i, cls) => {
    const pr = maskPre(i), L = local(), m = maskOf(item, i);
    const mm = { ...m, ...Object.fromEntries(["w", "h", "round", "exp", "pts"].map((k) => [k, getProp(item, pr + k, L)])) };
    if (!hasMask(mm)) return "";
    const mx = getProp(item, pr + "x", L) * g.bw, my = getProp(item, pr + "y", L) * g.bh, mr = getProp(item, pr + "rot", L) * Math.PI / 180;
    const local2 = (px, py) => toScr(g, px * Math.cos(mr) - py * Math.sin(mr) + mx, px * Math.sin(mr) + py * Math.cos(mr) + my);
    const path = new Path2DRecorder(); maskPath(path, mm, g.bw, g.bh);
    return `<path d="${path.svg(local2, Math.max(g.bw, g.bh))}" class="${cls}"/>`;
  };
  function paintOv() {
    const m = cur(), g = geo();
    const ghosts = maskList(item).map((_, i) => (i === sel ? "" : outline(g, i, "mk-ghost"))).join("");   // the other masks, faint
    if (!m) { ov.innerHTML = ghosts; return; }
    if (m.type === "pen") { ov.innerHTML = ghosts + outline(g, sel, "mk-line") + penDots(g); return; }
    const mx = val("x") * g.bw, my = val("y") * g.bh, mr = val("rot") * Math.PI / 180;
    const local2 = (px, py) => { const x = px * Math.cos(mr) - py * Math.sin(mr) + mx, y = px * Math.sin(mr) + py * Math.cos(mr) + my; return toScr(g, x, y); };
    const base = Math.min(g.bw, g.bh), ek = Math.max(0.02, 1 + val("exp") / 100), w = val("w") * base * ek, h = val("h") * (m.type === "mirror" ? g.bh : base) * ek;
    const hw = local2(w / 2 + 14 / g.sx, 0), hh = local2(0, -h / 2 - 14 / g.sy), c = local2(0, 0);
    const fe = local2(0, (m.type === "line" ? 0 : h / 2) + (26 + val("feather") * 0.5) / g.sy);
    ov.innerHTML = `${ghosts}${outline(g, sel, "mk-line")}<circle cx="${c[0]}" cy="${c[1]}" r="4" class="mk-c"/>
      ${["circle", "rect", "heart", "star"].includes(m.type) ? `<circle cx="${hw[0]}" cy="${hw[1]}" r="7" class="mk-h" data-h="w"/>` : ""}
      ${["circle", "rect", "heart", "star", "mirror"].includes(m.type) ? `<circle cx="${hh[0]}" cy="${hh[1]}" r="7" class="mk-h" data-h="h"/>` : ""}
      <path d="M${fe[0] - 7} ${fe[1] - 4}L${fe[0]} ${fe[1] + 4}L${fe[0] + 7} ${fe[1] - 4}" class="mk-f" data-h="f"/><circle cx="${fe[0]}" cy="${fe[1]}" r="14" class="mk-hit" data-h="f"/>`;
  }
  function penDots(g) {   // points; the chosen one shows its two handles (in = mirrored out)
    const P = val("pts");
    let out = "";
    if (penSel >= 0 && P[penSel] && (P[penSel][2] || P[penSel][3])) {
      const [a, b, c, d] = P[penSel], o = mkScr(g, a, b), h1 = mkScr(g, a + c, b + d), h2 = mkScr(g, a - c, b - d);
      out += `<path d="M${h2[0]} ${h2[1]}L${o[0]} ${o[1]}L${h1[0]} ${h1[1]}" class="mk-arm"/><circle cx="${h1[0]}" cy="${h1[1]}" r="6" class="mk-hd" data-hd="1"/><circle cx="${h2[0]}" cy="${h2[1]}" r="6" class="mk-hd" data-hd="-1"/>`;
    }
    return out + P.map(([a, b, c, d], i) => { const [X, Y] = mkScr(g, a, b);
      return `<rect x="${X - 6}" y="${Y - 6}" width="12" height="12" rx="${c || d ? 6 : 1.5}" class="mk-pt${i === penSel ? " on" : ""}" data-pt="${i}"/><circle cx="${X}" cy="${Y}" r="16" class="mk-hit" data-pt="${i}"/>`; }).join("");
  }
  /* pen editing goes through the keys (owner: points on keys): every change writes a NEW array */
  const setPts = (fn) => set("pts", fn(structuredClone(val("pts"))));
  const autoHandle = (P, i) => { const n = P.length, a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; return [(b[0] - a[0]) / 6, (b[1] - a[1]) / 6]; };
  /* gestures on the frame */
  const pts = new Map(); let drag = null, lastTap = { t: 0, i: -1 };
  ov.onpointerdown = (e) => {
    e.stopPropagation(); const m = cur(); if (!m) return;
    ov.setPointerCapture(e.pointerId);
    const wr = $(".stage-wrap").getBoundingClientRect(), X = e.clientX - wr.left, Y = e.clientY - wr.top;
    pts.set(e.pointerId, { X, Y });
    const g = geo();
    if (pts.size === 2) {   // two fingers: size and turn
      const [a, b] = [...pts.values()];
      drag = { kind: "pinch", d0: Math.hypot(a.X - b.X, a.Y - b.Y), a0: Math.atan2(b.Y - a.Y, b.X - a.X), w0: val("w"), h0: val("h"), r0: val("rot"), e0: val("exp") };
      return;
    }
    const hd = e.target.dataset?.h, pi = e.target.dataset?.pt, hn = e.target.dataset?.hd;
    if (hn != null) { drag = { kind: "hd", s: Number(hn) }; return; }
    if (pi != null) {
      const i = Number(pi), now = performance.now();
      if (now - lastTap.t < 320 && lastTap.i === i) {   // double tap: sharp <-> smooth
        setPts((P) => { const p = P[i]; if (p[2] || p[3]) { p[2] = 0; p[3] = 0; } else { const [c, d] = autoHandle(P, i); p[2] = c; p[3] = d; } return P; });
        ui.buzz(); commit(); drag = null; lastTap = { t: 0, i: -1 }; return;
      }
      lastTap = { t: now, i }; penSel = i; paintOv(); paint();
      drag = { kind: "pt", i, X0: X, Y0: Y }; return;
    }
    if (hd) { drag = { kind: hd, X0: X, Y0: Y, w0: val("w"), h0: val("h"), f0: val("feather") }; return; }
    if (m.type === "pen") {   // tap = sharp point; tap and pull = smooth point with handles (like Illustrator / Alight)
      const [a, b] = scrMk(g, X, Y), n = val("pts").length;
      penPointsEdit(item, sel, (P) => { const q = P[P.length - 1], r = P[0]; P.push(q && r ? [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2, 0, 0] : [a, b, 0, 0]); return P; });
      setPts((P) => { if (P.length === n) P.push([a, b, 0, 0]); else P[n] = [a, b, 0, 0]; return P; });
      penSel = n; ui.buzz(); paint(); drag = { kind: "new", i: n, X0: X, Y0: Y }; return;
    }
    drag = { kind: "move", X0: X, Y0: Y, x0: val("x"), y0: val("y") };
  };
  ov.onpointermove = (e) => {
    if (!pts.has(e.pointerId) || !drag) return;
    e.stopPropagation();
    const wr = $(".stage-wrap").getBoundingClientRect(), X = e.clientX - wr.left, Y = e.clientY - wr.top;
    pts.set(e.pointerId, { X, Y });
    const g = geo();
    if (drag.kind === "pinch" && pts.size === 2) {
      const [a, b] = [...pts.values()], k = Math.hypot(a.X - b.X, a.Y - b.Y) / drag.d0;
      let ang = ((Math.atan2(b.Y - a.Y, b.X - a.X) - drag.a0) * 180) / Math.PI; ang = ((ang + 540) % 360) - 180;
      if (cur().type === "pen") set("exp", clampN(Math.round(((1 + drag.e0 / 100) * k - 1) * 100), -100, 100));   // pen: two fingers grow the whole shape
      else { set("w", clampN(drag.w0 * k, 0.02, 2)); set("h", clampN(drag.h0 * k, 0.02, 2)); }
      set("rot", Math.round((drag.r0 + ang) * 10) / 10);
      return;
    }
    if (drag.kind === "move") {
      const [b0x, b0y] = toBox(g, drag.X0, drag.Y0), [b1x, b1y] = toBox(g, X, Y);
      set("x", clampN(drag.x0 + (b1x - b0x) / g.bw, -1, 1)); set("y", clampN(drag.y0 + (b1y - b0y) / g.bh, -1, 1)); return;
    }
    if (drag.kind === "pt") {
      if (Math.hypot(X - drag.X0, Y - drag.Y0) < 4 && !drag.moved) return;
      drag.moved = true;
      const [a, b] = scrMk(g, X, Y); setPts((P) => { P[drag.i][0] = a; P[drag.i][1] = b; return P; }); return;
    }
    if (drag.kind === "new") {   // pulling right after the tap: the point gets handles towards the finger
      if (Math.hypot(X - drag.X0, Y - drag.Y0) < 8 && !drag.moved) return;
      drag.moved = true;
      const [a, b] = scrMk(g, X, Y);
      setPts((P) => { const p = P[drag.i]; p[2] = a - p[0]; p[3] = b - p[1]; return P; }); return;
    }
    if (drag.kind === "hd") {
      const [a, b] = scrMk(g, X, Y);
      setPts((P) => { const p = P[penSel]; p[2] = (a - p[0]) * drag.s; p[3] = (b - p[1]) * drag.s; return P; }); return;
    }
    const [b0x, b0y] = toBox(g, drag.X0, drag.Y0), [b1x, b1y] = toBox(g, X, Y), mr = -val("rot") * Math.PI / 180;
    const ddx = (b1x - b0x) * Math.cos(mr) - (b1y - b0y) * Math.sin(mr), ddy = (b1x - b0x) * Math.sin(mr) + (b1y - b0y) * Math.cos(mr);
    const base = Math.min(g.bw, g.bh);
    if (drag.kind === "w") set("w", clampN(drag.w0 + (2 * ddx) / base, 0.02, 3));
    if (drag.kind === "h") set("h", clampN(drag.h0 - (2 * ddy) / (cur().type === "mirror" ? g.bh : base), 0.02, 3));
    if (drag.kind === "f") set("feather", clampN(drag.f0 + ddy * g.sy * 0.6, 0, 100));
  };
  ov.onpointerup = ov.onpointercancel = (e) => { pts.delete(e.pointerId); if (!pts.size) { if (drag) commit(); drag = null; } };
  const pickLayer = () => {   // «Слой»: which layer cuts this object
    const opts = project.layers.filter((l) => l.id !== item.id && l.type !== "audio" && l.type !== "fx");
    layersEl.innerHTML = opts.length ? `<button data-mlayer="">Нет</button>` + opts.map((l, i) => `<button data-mlayer="${i + 1}" class="${item.matte?.id === l.id ? "on" : ""}"></button>`).join("")
      : `<p class="mk-hint">Добавь сверху текст или фигуру — видео будет видно только внутри неё</p>`;
    opts.forEach((l, i) => { layersEl.querySelectorAll("[data-mlayer]")[i + 1].textContent = layerName(l); });   // user text only as textContent
    layersEl._opts = opts;
    layersEl.classList.toggle("hidden");
  };
  body.onclick = (e) => {
    const lb = e.target.closest("[data-mlayer]");
    if (lb) {
      ui.buzz(); layersEl.classList.add("hidden");
      if (!lb.dataset.mlayer) { delete item.matte; sel = 0; }
      else { item.matte = { id: layersEl._opts[Number(lb.dataset.mlayer) - 1].id, by: item.matte?.by || "alpha", invert: !!item.matte?.invert }; sel = "matte"; }
      commit(); draw(); paintOv(); paint(); return;
    }
    const mi = e.target.closest("[data-mi]");
    if (mi) {
      if (holdT === -1) { holdT = 0; return; }   // the hold already deleted it
      ui.buzz(); layersEl.classList.add("hidden"); penSel = -1;
      if (mi.dataset.mi === "add") {   // another mask (adds; the mode buttons change it)
        (item.masks ??= []).push(fresh("circle")); sel = count() - 1;
        commit(); draw();
      } else sel = mi.dataset.mi === "matte" ? "matte" : Number(mi.dataset.mi);
      paintOv(); paint(); return;
    }
    const mm = e.target.closest("[data-mmode]");
    if (mm && cur()) { ui.buzz(); cur().mode = mm.dataset.mmode; commit(); draw(); paint(); return; }
    const by = e.target.closest("[data-mby]");
    if (by && item.matte) { ui.buzz(); item.matte.by = by.dataset.mby; $("#mk-chips").dataset.sig = ""; commit(); draw(); paint(); return; }
    const mf = e.target.closest("[data-mfont]");
    if (mf && cur()?.type === "text") { ui.buzz(); cur().font = mf.dataset.mfont; document.fonts?.load?.(`40px "${mf.dataset.mfont}"`).then(() => { draw(); paintOv(); }); commit(); draw(); paintOv(); paint(); return; }
    const sy = e.target.closest("[data-msym]");
    if (sy && cur()?.type === "text") { ui.buzz(); cur().text = sy.dataset.msym; $("#mk-text-in").value = cur().text; commit(); draw(); paintOv(); paint(); return; }
    const sh = e.target.closest("[data-mshape]");
    if (sh) {
      ui.buzz();
      const t = sh.dataset.mshape;
      if (t === "layer") return pickLayer();
      layersEl.classList.add("hidden");
      penSel = -1;
      if (t === "none") { if (sel === "matte") delete item.matte; else removeMask(item, sel); sel = 0; commit(); draw(); paintOv(); paint(); return; }
      if (sel === "matte") sel = count();   // from the matte chip, a shape makes a new shape mask
      if (!cur()) { if (!item.mask) { item.mask = fresh(t); sel = 0; } else { (item.masks ??= []).push(fresh(t)); sel = count() - 1; } }
      else { const m = cur(); if (t === "pen" && m.type !== "pen") { m.bz = 1; m.pts = []; }
        if (t === "text" && m.type !== "text") { set("w", 1); set("h", 0.3); } else if (t !== "text" && m.type === "text") { set("w", 0.6); set("h", 0.6); }
        m.type = t; }
      if (cur()?.type === "mirror" && val("h") > 1) set("h", 0.3);
      if (cur()?.type === "text") { const m = cur(); m.text ??= "EFRAME"; m.font ??= "Russo One"; }
      commit(); draw(); paintOv(); paint();
      if (t === "text") setTimeout(() => { const i = $("#mk-text-in"); i.focus(); i.select(); }, 60);   // the keyboard opens at once
      return;
    }
    const cp = e.target.closest("[data-mkp]");
    if (cp) { ui.buzz(); maskTab = cp.dataset.mkp; return paint(); }
    const a = e.target.closest("[data-mk]")?.dataset.mk;
    if (a === "copy" && cur()) { ui.buzz(); maskClip = structuredClone(cur()); paint(); return ui.toast("Маска скопирована"); }
    if (a === "paste" && maskClip) {
      ui.buzz();
      if (!item.mask) { item.mask = structuredClone(maskClip); sel = 0; }
      else if (cur()) { const all = maskList(item); all[sel] = { ...structuredClone(maskClip), mode: cur().mode }; item.mask = all[0]; item.masks = all.slice(1); if (!item.masks.length) delete item.masks; }
      else { (item.masks ??= []).push(structuredClone(maskClip)); sel = count() - 1; }
      commit(); draw(); paintOv(); paint(); return ui.toast("Маска вставлена");
    }
    if (a === "invert" && sel === "matte" && item.matte) { ui.buzz(); item.matte.invert = !item.matte.invert; commit(); draw(); paint(); return; }
    if (a === "invert" && cur()) { ui.buzz(); cur().invert = !cur().invert; commit(); draw(); paint(); return; }
    if (a === "delpt" && cur()?.type === "pen" && penSel >= 0) {
      ui.buzz(); const i = penSel, n = val("pts").length;
      penPointsEdit(item, sel, (P) => { P.splice(i, 1); return P; });
      if (val("pts").length === n) setPts((P) => { P.splice(i, 1); return P; });   // no keys: the plain shape
      penSel = -1; commit(); draw(); paintOv(); paint(); return;
    }
    if (a === "star") {   // the star key, like in Перемещение: every setting incl. the mask remembered here
      ui.buzz(); toggleKey(item, local(), fps); commit(); draw(); paintOv(); paint(); renderKeyMarks(); updateKfButton(); return;
    }
    if (a === "done") { ui.buzz(); closePick(); }
  };
  sheet.classList.add("fx-mode", "mask-mode");
  sheet.classList.remove("hidden");
  const scr = $("#screen-editor");
  scr.classList.add("mk-mode", "tf-layer");
  const fitAbove = () => { const h = sheet.querySelector(".sheet")?.offsetHeight || 300; scr.style.setProperty("--mk-h", `${h}px`); fitStage(); renderTimeline(); paintOv(); };
  requestAnimationFrame(() => requestAnimationFrame(fitAbove));
  $("#sheet-pick")._target = item;
  $("#sheet-pick")._onHide = () => {
    ov.classList.add("hidden"); ov.innerHTML = ""; sheet.classList.remove("mask-mode"); openMask._repaint = null; commit();
    if (!tfItem) scr.classList.remove("tf-layer"); scr.classList.remove("mk-mode");
    requestAnimationFrame(() => { if (project) { fitStage(); renderTimeline(); } });
  };
  if (!sheet._maskObs) {   // closed any other way (tap beside, back): the frame goes too
    sheet._maskObs = new MutationObserver(() => { if (sheet.classList.contains("hidden")) { sheet._onHide?.(); sheet._onHide = null; } });
    sheet._maskObs.observe(sheet, { attributes: true, attributeFilter: ["class"] });
  }
  paint(); paintOv();
  openMask._repaint = () => { paintOv(); body.querySelector(".mk-star")?.classList.toggle("on", hasBaseKeyAt(item, local(), fps)); };
}
/** Records canvas path calls so the same mask outline can be drawn as an SVG frame on the picture. */
class Path2DRecorder {
  constructor() { this.ops = []; }
  moveTo(x, y) { this.ops.push(["M", x, y]); } lineTo(x, y) { this.ops.push(["L", x, y]); } closePath() { this.ops.push(["Z"]); }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  roundRect(x, y, w, h, r) { const n = 6; r = Math.min(r, w / 2, h / 2); const c = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]];
    c.forEach(([cx, cy, a0], i) => { for (let k = 0; k <= n; k++) { const a = (a0 + (90 * k) / n) * Math.PI / 180; (i || k ? this.lineTo : this.moveTo).call(this, cx + r * Math.cos(a), cy + r * Math.sin(a)); } }); this.closePath(); }
  ellipse(cx, cy, rx, ry) { for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; (k ? this.lineTo : this.moveTo).call(this, cx + rx * Math.cos(a), cy + ry * Math.sin(a)); } this.closePath(); }
  quadraticCurveTo(qx, qy, x, y) { const [px, py] = this.last(); for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; this.lineTo(u * u * px + 2 * u * t * qx + t * t * x, u * u * py + 2 * u * t * qy + t * t * y); } }
  bezierCurveTo(a, b, c, d, x, y) { const [px, py] = this.last(); for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; this.lineTo(u * u * u * px + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * x, u * u * u * py + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * y); } }
  last() { for (let i = this.ops.length - 1; i >= 0; i--) if (this.ops[i].length === 3) return [this.ops[i][1], this.ops[i][2]]; return [0, 0]; }
  svg(map, big) { const lim = 3 * big; return this.ops.map(([o, x, y]) => o === "Z" ? "Z" : `${o}${map(clampN(x, -lim, lim), clampN(y, -lim, lim)).map((v) => v.toFixed(1)).join(" ")}`).join(""); }
}

/* Фильтры (owner 2026-12-01): 12 looks from his list on our shader + the old 11 in «База»; tags on top, a strip of
   tiles showing this frame, strength slider for looks; the picture glides into a new look (0.25 s). */
const FX_TAGS = [["all", "Все"], ["lut", "LUT"], ["edit", "Эдиты"], ["mood", "Атмосфера"], ["winter", "Зима"], ["base", "База"]];
let fxTag = "all";
function lookThumb(src, id, a = { look: id, lookAmt: 100 }) {
  const out = applyGL(src, src.width, src.height, a);
  const c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
  c.getContext("2d").drawImage(out || src, 0, 0);
  return c.toDataURL("image/jpeg", 0.75);
}
/* Owner's photoreal preview pictures (2026-12-01): used when the frame is too dark or empty, one per tab. */
const FX_PICS = { edit: "football", mood: "lake", winter: "winter", base: "neon", "*": "winter" };
const fxPicImg = Object.fromEntries([...new Set(Object.values(FX_PICS))].map((n) => { const im = new Image(); im.src = `img/fx/${n}.jpg`; return [n, im]; }));
function fxPicCanvas(tag) {
  const im = fxPicImg[FX_PICS[tag] || "winter"];
  if (!im?.complete || !im.naturalWidth) return null;
  const c = document.createElement("canvas"); c.width = 120; c.height = 120;
  c.getContext("2d").drawImage(im, 0, 0, 120, 120);
  return c;
}
/** True when a thumbnail source shows almost nothing (black start, fade, empty project). */
function frameIsEmpty(c) {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let sum = 0, sq = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { const l = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255; sum += l; sq += l * l; n++; }
  const mean = sum / n, varr = sq / n - mean * mean;
  return mean < 0.1 || varr < 0.002;
}
function fadeLoop() { draw(); if (lookFading()) requestAnimationFrame(fadeLoop); }
function openFilters(item) {
  moreLater("fx", item);
  const sheet = $("#sheet-pick"), body = $("#pick-body");
  const keep = item.adjust;   // thumbnails show this frame without the object's own filter
  item.adjust = { ...(keep || {}) }; delete item.adjust.look; delete item.adjust.cube; draw();
  const src = filterThumbSource();
  item.adjust = keep; draw();
  const curOf = () => (item.adjust?.look ? `look:${item.adjust.look}` : `filter:${item.filter && !item.filter.startsWith("look") ? item.filter : "none"}`);
  const usePics = frameIsEmpty(src);   // dark or empty frame: the owner's pictures instead
  const srcFor = (tag) => (usePics && fxPicCanvas(tag)) || src;
  const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  const tiles = [{ id: "cube:add", name: "Загрузить .cube", tag: "lut", add: true },
    { id: "cube:none", name: "Без LUT", tag: "lut", img: filterThumb(srcFor("lut"), FILTERS[0]) },
    ...lutLibrary().map((x) => ({ id: `cube:${x.id}`, name: x.name, tag: "lut", lut: x.id })),
    { id: "filter:none", name: "Оригинал", tag: "*", img: filterThumb(srcFor("*"), FILTERS[0]) },
    ...LOOKS.map((l) => ({ id: `look:${l.id}`, name: l.name, tag: l.tag, img: lookThumb(srcFor(l.tag), l.id) })),
    ...FILTERS.slice(1).map((f) => ({ id: `filter:${f.id}`, name: f.name, tag: "base", img: filterThumb(srcFor("base"), f) }))];
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  body.dataset.title = "fx";
  body.innerHTML = `<div class="fx-head"><b>Фильтры</b><button class="adj-ok" data-fxact="done" aria-label="Готово">${OK}</button></div>
    <div class="fx-tags">${FX_TAGS.map(([k, n]) => `<button data-fxtag="${k}" class="${k === fxTag ? "on" : ""}">${n}</button>`).join("")}<i class="fx-ink"></i></div>
    <div class="fx-strip">${tiles.map((x, k) => `<button data-fx="${escapeHtml(x.id)}" data-tag="${x.tag}" class="${x.add ? "fx-add" : ""}" style="--i:${Math.min(k, 10)}"><span class="fx-img">${x.add ? PLUS : `<img src="${x.img || ""}" alt="">`}</span><span class="fx-name">${escapeHtml(x.name)}</span></button>`).join("")}</div>
    <div class="fx-amt"><span>Сила</span><input type="range" class="range adj-range" id="fx-amt" min="0" max="100" step="1"><b id="fx-amt-v"></b></div>`;
  const strip = body.querySelector(".fx-strip"), ink = body.querySelector(".fx-ink"), amt = body.querySelector("#fx-amt");
  const cubeCur = () => `cube:${item.adjust?.cube?.id || "none"}`;
  const lutThumbs = () => tiles.filter((x) => x.lut && !x.img).forEach((x) => loadCube(x.lut).then((d) => {
    if (!d) return;
    x.img = lookThumb(srcFor("lut"), null, { cube: { id: x.lut }, cubeAmt: 100 });
    const im = body.querySelector(`[data-fx="cube:${x.lut}"] img`); if (im) im.src = x.img;
  }).catch(() => {}));
  const amtProp = () => (fxTag === "lut" ? "adj.cubeAmt" : "adj.lookAmt");
  const paint = () => {
    const cur = curOf(), cc = cubeCur();
    body.querySelectorAll("[data-fx]").forEach((b) => b.classList.toggle("on", b.dataset.fx === cur || b.dataset.fx === cc));
    const isLook = fxTag === "lut" ? cc !== "cube:none" : cur.startsWith("look:");
    body.querySelector(".fx-amt").classList.toggle("open", isLook);
    if (isLook) {
      const v = Math.round(getProp(item, amtProp(), localOf(item)));
      amt.value = v; $("#fx-amt-v").textContent = `${v}%`;
      amt.style.setProperty("--a", "0%"); amt.style.setProperty("--b", `${v}%`);
    }
  };
  const showTag = (anim) => {
    body.querySelectorAll("[data-fxtag]").forEach((b) => b.classList.toggle("on", b.dataset.fxtag === fxTag));
    body.querySelectorAll("[data-fx]").forEach((b) => { const t = b.dataset.tag; b.hidden = fxTag === "lut" ? t !== "lut" : t === "lut" ? true : !(fxTag === "all" || t === "*" || t === fxTag); });
    paint();
    const on = body.querySelector(`[data-fxtag="${fxTag}"]`);
    if (on) { ink.style.width = `${on.offsetWidth - 16}px`; ink.style.transform = `translateX(${on.offsetLeft + 8}px)`; }
    if (anim) { strip.scrollLeft = 0; strip.animate([{ opacity: 0, transform: "translateX(14px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.9,.3,1)" }); }
  };
  body.onclick = (e) => {
    const tg = e.target.closest("[data-fxtag]");
    if (tg) { ui.buzz(); fxTag = tg.dataset.fxtag; return showTag(true); }
    if (e.target.closest("[data-fxact]")) { ui.buzz(); return closePick(); }
    const b = e.target.closest("[data-fx]");
    if (!b || b.classList.contains("on")) return;
    ui.buzz();
    const [kind, id] = b.dataset.fx.split(":");
    if (kind === "cube") {
      if (id === "add") return pickCube(item, () => openFilters(item));
      const ad = { ...(item.adjust || {}) };
      if (id === "none") { delete ad.cube; delete ad.cubeAmt; if (item.kf) delete item.kf["adj.cubeAmt"]; if (item.bk) delete item.bk["adj.cubeAmt"]; }
      else { const x = lutLibrary().find((l) => l.id === id); if (!x) return; ad.cube = { id: x.id, name: x.name }; ad.cubeAmt = 100; }
      item.adjust = ad;
      commit(); draw(); paint(); renderKeyMarks();
      return b.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
    }
    fadeLook(item.id, item.adjust?.look, item.adjust?.lookAmt);   // the picture glides from the old look
    if (kind === "look") { item.adjust = { ...(item.adjust || {}), look: id, lookAmt: 100 }; item.filter = undefined; }
    else { const f = FILTERS.find((x) => x.id === id), cb = item.adjust?.cube; item.filter = id; item.adjust = { ...f.a, ...(cb ? { cube: cb, cubeAmt: item.adjust.cubeAmt } : {}) }; }
    commit(); fadeLoop(); paint();
    b.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  };
  amt.oninput = () => { setProp(item, amtProp(), Number(amt.value), localOf(item), project.fps); paint(); draw(); renderKeyMarks(); };
  /* hold a LUT tile = remove it from the list (objects using it keep their colour) */
  let holdT = 0;
  body.onpointerdown = (e) => {
    const b = e.target.closest('[data-fx^="cube:lut_"]'); if (!b) return;
    holdT = setTimeout(async () => {
      ui.buzz(); const id = b.dataset.fx.slice(5);
      const ok = await ui.dialog({ title: "Убрать LUT из списка?", text: "Объекты, где он уже стоит, его сохранят.", ok: "Убрать", danger: true });
      if (ok) { forgetCube(id); b.remove(); }
    }, 550);
  };
  body.onpointerup = body.onpointercancel = body.onpointerleave = () => clearTimeout(holdT);
  lutThumbs();
  amt.onchange = () => commit();
  sheet.classList.add("fx-mode");
  sheet.classList.remove("hidden");
  $("#sheet-pick")._target = item;
  paint();
  requestAnimationFrame(() => { showTag(false); body.querySelector("[data-fx].on")?.scrollIntoView({ inline: "center", block: "nearest" }); });
}

/** «Загрузить .cube»: the phone's file picker; the file is parsed as numbers only (luts.js), then put on the object. */
function pickCube(item, done) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".cube,text/plain,application/octet-stream";
  inp.onchange = async () => {
    const f = inp.files?.[0];
    if (!f) return;
    try {
      const x = await importCube(f);
      item.adjust = { ...(item.adjust || {}), cube: x, cubeAmt: 100 };
      commit(); draw(); ui.toast(`LUT «${x.name}» добавлен`); done?.();
    } catch (err) { ui.toast(err.message === "QuotaExceededError" ? "Не хватает места на телефоне" : String(err.message || "Файл не открылся")); }
  };
  inp.click();
}

function filterThumbSource() {
  const c = document.createElement("canvas");
  const src = canvas();
  c.width = 90; c.height = Math.round((90 * src.height) / src.width);
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
  return c;
}

function filterThumb(srcCanvas, f) {
  const c = document.createElement("canvas");
  c.width = srcCanvas.width; c.height = srcCanvas.height;
  const ctx = c.getContext("2d");
  ctx.filter = filterCss(f.a);
  ctx.drawImage(srcCanvas, 0, 0);
  return c.toDataURL("image/jpeg", 0.7);
}

const filterCss = (a) => {
  const f = [];
  if (a.brightness) f.push(`brightness(${1 + a.brightness / 100})`);
  if (a.contrast) f.push(`contrast(${1 + a.contrast / 100})`);
  if (a.saturation) f.push(`saturate(${1 + a.saturation / 100})`);
  if (a.hue) f.push(`hue-rotate(${a.hue}deg)`);
  if (a.bw) f.push(`grayscale(${a.bw / 100})`);
  if (a.sepia) f.push(`sepia(${a.sepia / 100})`);
  return f.join(" ") || "none";
};

/** Анимация появления: compact window (owner 2026-12-04: a window never fills the screen), one sliding row of tiles. */
let animGroup = "";
function openAnims(item) {
  const txt = item.type === "text";
  const GROUPS = txt ? [["", "Появление"], ["Буквы", "Буквы"], ["Слова", "Слова"], ["Эдит", "Эдит"], ["out", "Исчезновение"], ["loop", "Постоянные"]] : [["", "Появление"], ["out", "Исчезновение"]];
  if (!txt && animGroup !== "out") animGroup = "";
  const isOut = () => animGroup === "out";
  const A = () => (isOut() ? item.animOut : item.anim);
  const list = () => ANIMS.filter((x) => (!x.text || txt) && (isOut() || !txt ? true : animGroup === "" ? !x.g : x.g === animGroup));
  const durOf = (id) => ANIMS.find((x) => x.id === id)?.dur || (/^(letters|flick)$/.test(id) ? 0.7 : 0.4);
  openMkWindow(item, {
    title: "Анимация",
    html: `<div class="an-win">${GROUPS ? `<div class="mw-ch mw-scroll an-groups">${GROUPS.map(([k, n]) => `<button data-ag="${k}">${n}</button>`).join("")}</div>` : ""}<div class="an-row"></div>
      <div class="mw-card an-dur"><span class="mw-l">Длина</span><input type="range" class="range" id="anim-dur" min="0.1" max="2" step="0.1"><em id="anim-dur-v"></em></div></div>`,
    paint: (b) => {
      b.querySelectorAll("[data-ag]").forEach((x) => x.classList.toggle("on", x.dataset.ag === animGroup));
      const r = b.querySelector(".an-row"), keep = r.dataset.g === animGroup ? r.scrollLeft : 0, d = A()?.dur || 0.4;
      r.dataset.g = animGroup;
      if (animGroup === "loop") {
        const cur = item.tloop || "";
        r.innerHTML = TEXT_LOOPS.map((x) => `<button data-al="${x.id}" class="${x.id === cur ? "on" : ""}"><i class="an-txt an-l-${x.id || "none"}">Аа</i><span>${x.name}</span></button>`).join("");
      } else {
        const cur = A()?.id || "none";
        r.innerHTML = list().map((x) => `<button data-an="${x.id}" class="${x.id === cur ? "on" : ""}"><i class="tpl-${x.id}${x.g ? " an-txt" : ""}">${x.g ? "Аа" : ""}</i><span>${x.name}</span></button>`).join("");
      }
      r.scrollLeft = keep;
      b.querySelector(".an-dur").classList.toggle("hidden", animGroup === "loop");
      const rg = b.querySelector("#anim-dur"); rg.value = d; rg.style.setProperty("--p", `${((d - 0.1) / 1.9) * 100}%`);
      b.querySelector("#anim-dur-v").textContent = `${d.toFixed(1)} с`;
    },
    click: (e) => {
      const g = e.target.closest("[data-ag]")?.dataset.ag;
      if (g != null) { animGroup = g; return true; }
      const lp = e.target.closest("[data-al]")?.dataset.al;
      if (lp != null) { if (lp) item.tloop = lp; else delete item.tloop; return true; }
      const id = e.target.closest("[data-an]")?.dataset.an;
      if (!id) return false;
      const nv = id === "none" ? null : { id, dur: A()?.id === id ? A().dur : durOf(id) };
      if (isOut()) { if (nv) item.animOut = nv; else delete item.animOut; } else item.anim = nv;
      if (nv) previewAnim(item, isOut());
      return true;
    },
    input: (e) => {
      if (e.target.id !== "anim-dur") return false;
      const nv = { id: A()?.id || "none", dur: Number(e.target.value) };
      if (isOut()) item.animOut = nv; else item.anim = nv;
      return true;
    },
    reset: () => { item.anim = null; delete item.tloop; delete item.animOut; },
  });
}

const PALETTE = ["#ff1f3d", "#ffffff", "#000000", "#ffe600", "#ff7a00", "#00e5ff", "#2f6bff", "#b026ff", "#ff2bd6", "#00ff66", "#9a9aa8", "#ffd1d8"];
function openColors(item) {
  const cur = item.color || "#ffffff";
  openPick("Цвет", `<div class="color-grid">${PALETTE.map((c) => `<button data-pick="color:${c}" class="${c === cur ? "on" : ""}" style="background:${c}" aria-label="${c}"></button>`).join("")}
    <label title="Свой цвет"><input type="color" id="own-color" value="${cur}"></label></div>`);
  $("#sheet-pick")._target = item;
  $("#own-color").oninput = (e) => { item.color = e.target.value; draw(); };
  $("#own-color").onchange = () => commit();
}

function openPick(title, html) {
  const body = $("#pick-body");
  $("#sheet-pick").classList.remove("fx-mode", "mask-mode"); body.onclick = null;
  $("#sheet-pick")._onHide?.(); $("#sheet-pick")._onHide = null;
  const wasOpen = !$("#sheet-pick").classList.contains("hidden");
  if (wasOpen && body.dataset.title === title) {   // a choice inside the open window: update only the marks, never redraw it (audit 2026-11-30)
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    const a = [...body.querySelectorAll("*")], b = [...tmp.querySelectorAll("*")];
    if (a.length === b.length && a.every((e, i) => e.tagName === b[i].tagName)) {
      a.forEach((e, i) => {
        if (e.getAttribute("class") !== b[i].getAttribute("class")) e.setAttribute("class", b[i].getAttribute("class") || "");
        if (!e.children.length && e.tagName !== "IMG" && e.textContent !== b[i].textContent) e.textContent = b[i].textContent;
        if (e.tagName === "INPUT" && e.value !== b[i].value && document.activeElement !== e) e.value = b[i].value;
      });
      return;
    }
  }
  body.dataset.title = title; body.classList.remove("efx-page");
  $("#pick-title").textContent = title;
  body.innerHTML = html;
  if (!wasOpen) $("#pick-body").querySelectorAll(".pick-grid, .filter-grid, .tpl-grid, .color-grid").forEach(stagger);
  $("#sheet-pick").classList.remove("hidden");
}
const closePick = () => { const s = $("#sheet-pick"); s.classList.add("hidden"); s._onHide?.(); s._onHide = null; setTimeout(secIdle, 0); };

let edit3D = null; // layer being edited in the 3D picker, or null when adding
const thumbs3D = new Map();
function thumb3D(shape, material) {
  const key = `${shape}|${material}`;
  if (!thumbs3D.has(key)) {
    const c = render3D({ obj: { shape, material, spin: 0, wobble: 0 } }, 0.6, 108);
    thumbs3D.set(key, c.toDataURL());
  }
  return thumbs3D.get(key);
}

function open3DPicker(layer) {
  pause();
  edit3D = layer;
  const cur = layer?.obj || { shape: "cube", material: "redchrome" };
  const shapes = SHAPES.map((s) => `<button class="tile ${s.id === cur.shape && layer ? "on" : ""}" data-pick="shape:${s.id}"><img src="${thumb3D(s.id, cur.material)}" width="54" height="54" alt="">${s.name}</button>`).join("");
  const mats = MATERIALS.map((m) => `<button class="tile ${m.id === cur.material ? "on" : ""}" data-pick="mat:${m.id}"><span class="sw" style="background:${m.swatch}"></span>${m.name}</button>`).join("");
  openPick(layer ? "3D-объект" : "Добавить 3D-объект", `<div class="pick-label">Материал</div><div class="pick-grid cols3">${mats}</div>
    <div class="pick-label">Форма${layer ? "" : " — нажми, чтобы добавить"}</div><div class="pick-grid">${shapes}</div>`);
  $("#sheet-pick")._mat = cur.material;
}

/* Стиль текста: compact window over the timeline (owner 2026-12-04, «панель не должна заполнять весь экран»):
   the picture and the text's row stay visible, only as tall as its content. */
let tsTab = "tpl", tsProp = "f";
const TS_PRESETS_KEY = "eframe.textPresets";
const tsPresets = () => { try { const v = JSON.parse(localStorage.getItem(TS_PRESETS_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && typeof x.ts === "object").slice(0, 30) : []; } catch { return []; } };
const TS_PROPS = [["f", "Заливка", "f", null], ["f2", "Градиент", "f2", null], ["sw", "Обводка", "sc", 40], ["sh", "Тень", "shc", 30], ["gl", "Свечение", "gc", 100], ["ed", "3D", "ec", 30]];
const TS_COLORS = ["#ffffff", "#000000", "#ff1f3d", "#ff7a1a", "#ffe600", "#3df5ff", "#3d7bff", "#b84dff", "#ff2bd6", "#3dff7a"];
function openTextStyles(layer) {
  const chips = (k, list, cur) => `<div class="tarc">${list.map(([v, n]) => `<button data-ts="${k}:${v}" class="${cur(v) ? "on" : ""}">${n}</button>`).join("")}</div>`;
  const html = () => {
    const tabs = `<div class="mw-ch ts-tabs">${[["tpl", "Шаблоны"], ["style", "Свой"], ["font", "Шрифт"], ["form", "Форма"]].map(([k, n]) => `<button data-tst="${k}" class="${tsTab === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
    if (tsTab === "font") return `<div class="ts-win">${tabs}<div class="tf-fonts ts-fonts"></div></div>`;
    if (tsTab === "form") return `<div class="ts-win">${tabs}<div class="ts-l">По кругу</div><div class="ts-arc"></div>
      <div class="ts-l">Вращение</div><div class="ts-spin"></div><div class="ts-l">Добавить</div><div class="tarc ts-extra"></div></div>`;
    if (tsTab === "tpl") return `<div class="ts-win">${tabs}<div class="ts-tpls"></div></div>`;
    return `<div class="ts-win">${tabs}${layer.style === "custom" ? `<div class="ts-own">
      <div class="tarc ts-props"></div><div class="mw-sw ts-sw"></div>
      <div class="cut-soft ts-amt"><span id="ts-amt-l"></span><input type="range" class="range" id="ts-amt" min="0" max="40" step="1"><em id="ts-amt-v"></em></div>
</div>` : ""}</div>`;
  };
  const rebuild = () => { const b = $("#pick-body"), h = b.querySelector(".fx-head"); b.querySelectorAll(":scope > :not(.fx-head)").forEach((n) => n.remove()); h.insertAdjacentHTML("afterend", html()); paint(b);
    requestAnimationFrame(() => { const h2 = $("#sheet-pick .sheet")?.offsetHeight; if (h2) { $("#screen-editor").style.setProperty("--mk-h", `${h2}px`); fitStage(); renderTimeline(); } }); };
  const ts = () => ({ ...TS_DEFAULT, ...(layer.ts || {}) });
  const presetOn = () => tsPresets().find((p) => layer.style === "custom" && JSON.stringify({ ...TS_DEFAULT, ...p.ts }) === JSON.stringify(ts()) && (p.font || "") === (layer.font || ""));
  const paint = (b) => {
    const st = b.querySelector(".ts-tpls");
    if (st) { const on = presetOn();
      if (!st.children.length) { st.innerHTML = TEXT_STYLES.filter((s) => s.id !== "custom").map((s) => `<button data-ts="style:${s.id}"><canvas data-tsc="style:${s.id}" width="200" height="108"></canvas><span>${s.name}</span></button>`).join("")
        + tsPresets().map((p) => `<button data-ts="preset:${escapeHtml(p.id)}"><canvas data-tsc="preset:${escapeHtml(p.id)}" width="200" height="108"></canvas><span>★ ${escapeHtml(String(p.name || "Мой стиль")).slice(0, 18)}</span></button>`).join("");
        requestAnimationFrame(() => requestAnimationFrame(tiles)); }
      st.querySelectorAll("button").forEach((x) => { const [k, v] = x.dataset.ts.split(/:(.*)/s); x.classList.toggle("on", k === "style" ? layer.style === v : on?.id === v); }); }
    const pr = b.querySelector(".ts-props");
    if (pr) {
      const t = ts();
      const keepX = pr.scrollLeft; pr.innerHTML = TS_PROPS.map(([k, n]) => `<button data-ts="prop:${k}" class="${tsProp === k ? "on" : ""}">${n}</button>`).join("")
        + `<button data-ts="save:1">★ Сохранить</button>` + (presetOn() ? `<button data-ts="delp:1">Удалить пресет</button>` : ""); pr.scrollLeft = keepX;
      const P = TS_PROPS.find((x) => x[0] === tsProp), ck = P[2], cur = t[ck];
      b.querySelector(".ts-sw").innerHTML = (tsProp === "f2" ? `<button data-ts="col:" class="ts-none ${!cur ? "on" : ""}" aria-label="Без градиента">✕</button>` : "")
        + TS_COLORS.map((c) => `<button data-ts="col:${c}" style="background:${c}" class="${cur === c ? "on" : ""}" aria-label="Цвет"></button>`).join("") + `<label class="mw-pick" aria-label="Свой цвет"><input type="color" id="ts-own" value="${/^#[0-9a-f]{6}$/i.test(cur) ? cur : "#ffffff"}"></label>`;
      const am = b.querySelector(".ts-amt"); am.classList.toggle("hidden", !P[3]);
      if (P[3]) { const r = b.querySelector("#ts-amt"), val = Math.round(getProp(layer, "ts." + tsProp, localOf(layer))); r.max = P[3]; if (document.activeElement !== r) r.value = val; b.querySelector("#ts-amt-l").textContent = P[1]; b.querySelector("#ts-amt-v").textContent = val ? `${val}` : "нет"; }
    }
    const f = b.querySelector(".ts-fonts");
    if (f) { const keep = f.scrollLeft;
      f.innerHTML = TEXT_FONTS.map((x) => `<button class="${(layer.font || "") === x.id ? "on" : ""}" data-ts="font:${x.id}"${x.family ? ` style="font:${x.it ? "italic " : ""}${x.w} 17px '${x.family}'"` : ""}>${x.family ? "Аа" : "Aa"}<small>${x.name}</small></button>`).join("");
      f.scrollLeft = keep; }
    const arc = b.querySelector(".ts-arc"); if (arc) arc.innerHTML = chips("arc", [[0, "Прямо"], [90, "Дуга"], [180, "Полукруг"], [360, "Круг"], [-180, "Улыбка"]], (v) => (layer.arc || 0) === v);
    const ex = b.querySelector(".ts-extra"); if (ex) ex.innerHTML = `<button data-ts="refl:1" class="${layer.refl ? "on" : ""}">Отражение</button><button data-ts="echo3:1" class="${layer.echo3 ? "on" : ""}">Эхо-строки</button>`;
    const sp = b.querySelector(".ts-spin"); if (sp) sp.innerHTML = chips("spin", [[0, "Нет"], [25, "Медленно"], [90, "Быстро"], [-40, "Обратно"]], (v) => (layer.arcSpin || 0) === v);
  };
  /* Шаблоны: every style drawn on the frame under the line, cropped around the text (owner 2026-12-05) */
  const tiles = () => {
    const cvs = $("#pick-body")?.querySelectorAll("canvas[data-tsc]"); if (!cvs?.length) return;
    const c = canvas(), L = layerAt(layer, localOf(layer)), bx = layerBox(c.getContext("2d"), L, c.width, c.height);
    const cw = Math.min(c.width, Math.max(bx.w * 1.25, c.width * 0.4)), ch = Math.min(c.height, cw * 0.54);
    const rx = Math.max(0, Math.min(c.width - cw, L.x * c.width - cw / 2)), ry = Math.max(0, Math.min(c.height - ch, L.y * c.height - ch / 2));
    const keep = { style: layer.style, ts: layer.ts, font: layer.font, anim: layer.anim, tloop: layer.tloop };
    const fontsWait = [];
    try {
      delete layer.anim; delete layer.tloop;
      for (const cv of cvs) {
        const [k, v] = cv.dataset.tsc.split(/:(.*)/s);
        if (k === "style") { layer.style = v; layer.ts = keep.ts; layer.font = keep.font; const so = TEXT_STYLES.find((x) => x.id === v); if (so?.font) { delete layer.font; fontsWait.push(document.fonts?.load?.(`${so.w || 400} 40px "${so.font}"`, "Аa")); } }
        else { const p = tsPresets().find((x) => x.id === v); if (!p) continue; layer.style = "custom"; layer.ts = { ...TS_DEFAULT, ...p.ts }; layer.font = p.font || keep.font; }
        if (!layer.font) delete layer.font;
        draw();
        const x = cv.getContext("2d"); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(c, rx, ry, cw, ch, 0, 0, cv.width, cv.height);
      }
    } finally {
      for (const [k, v] of Object.entries(keep)) { if (v === undefined) delete layer[k]; else layer[k] = v; }
      draw();
    }
    if (fontsWait.length && !tiles.again) { tiles.again = true; Promise.all(fontsWait).then(() => setTimeout(tiles, 50)).catch(() => {}); }
  };
  const loadFont = (fam, w) => document.fonts?.load?.(`${w || 400} 40px "${fam}"`, "Аa").then(() => draw()).catch(() => {});
  openMkWindow(layer, {
    title: "Стиль текста",
    html: html(),
    paint,
    click: (e) => {
      const tb = e.target.closest("[data-tst]")?.dataset.tst;
      if (tb) { tsTab = tb; if (tb === "style" && layer.style !== "custom") { layer.style = "custom"; layer.ts ??= { ...TS_DEFAULT, f: layer.color || "#ffffff" }; commit(); draw(); } rebuild(); return false; }
      const t = e.target.closest("[data-ts]")?.dataset.ts;
      if (!t) return false;
      const [k, v] = t.split(/:(.*)/s);
      if (k === "style") { const was = layer.style; layer.style = v; const so = TEXT_STYLES.find((x) => x.id === v); if (so?.font) loadFont(so.font, so.w);
        if (v === "custom" && !layer.ts) layer.ts = { ...TS_DEFAULT, f: layer.color || "#ffffff" };
        if (tsTab !== "tpl" && (was === "custom") !== (v === "custom")) { rebuild(); commit(); draw(); return false; } }
      if (k === "preset") { const p = tsPresets().find((x) => x.id === v); if (p) { layer.style = "custom"; layer.ts = { ...TS_DEFAULT, ...p.ts }; dropKeys(layer, TS_KEYS.map((k) => "ts." + k)); if (p.font) layer.font = p.font; else delete layer.font; if (tsTab !== "tpl") rebuild(); commit(); draw(); return true; } }
      if (k === "prop") { tsProp = v; return true; }
      if (k === "col") { const ck = TS_PROPS.find((x) => x[0] === tsProp)[2]; layer.ts = { ...ts(), [ck]: v };
        const P = TS_PROPS.find((x) => x[0] === tsProp); if (P[3] && v && !layer.ts[tsProp]) layer.ts[tsProp] = Math.round(P[3] / 3); }
      if (k === "save") {
        const list = tsPresets(), id = `p${Date.now().toString(36)}`;
        list.push({ id, name: `Мой стиль ${list.length + 1}`, ts: ts(), font: layer.font || "" });
        try { localStorage.setItem(TS_PRESETS_KEY, JSON.stringify(list.slice(-30))); ui.toast("Пресет сохранён: он в ряду стилей"); } catch { ui.toast("Не удалось сохранить"); }
        rebuild(); return false;
      }
      if (k === "delp") { const on = presetOn(); if (on) { localStorage.setItem(TS_PRESETS_KEY, JSON.stringify(tsPresets().filter((x) => x.id !== on.id))); ui.toast("Пресет удалён"); rebuild(); } return false; }
      if (k === "font") { const f = TEXT_FONTS.find((x) => x.id === v); if (v) layer.font = v; else delete layer.font;
        if (f?.family) document.fonts?.load?.(fontCss(f, 40), "Аa").then(() => draw()).catch(() => {}); }
      if (k === "arc") { const n = Number(v); if (n) layer.arc = n; else { delete layer.arc; delete layer.arcSpin; } }
      if (k === "refl" || k === "echo3") { if (layer[k]) delete layer[k]; else layer[k] = true; }
      if (k === "spin") { const n = Number(v); if (n) { layer.arcSpin = n; if (Math.abs(layer.arc || 0) < 360) layer.arc = 360; } else delete layer.arcSpin; }
      return true;
    },
    input: (e) => {
      if (e.target.id === "ts-amt") { const val = Number(e.target.value); layer.ts = ts(); setProp(layer, "ts." + tsProp, val, localOf(layer), project.fps); const v = $("#ts-amt-v"); if (v) v.textContent = val || "нет"; draw(); return false; }
      if (e.target.id === "ts-own") { const ck = TS_PROPS.find((x) => x[0] === tsProp)[2]; layer.ts = { ...ts(), [ck]: e.target.value }; draw(); return false; }
      return false;
    },
    reset: () => { dropKeys(layer, TS_KEYS.map((k) => "ts." + k)); layer.style = "classic"; for (const k of ["font", "arc", "arcSpin", "refl", "echo3", "ts"]) delete layer[k]; if (tsTab === "style") tsTab = "tpl"; rebuild(); },
  });
}

function onPick(e) {
  const b = e.target.closest("[data-pick]");
  if (!b) return;
  ui.buzz();
  const [kind, v] = b.dataset.pick.split(/:(.*)/s);
  const target = $("#sheet-pick")._target;
  if (kind === "fxk" && target?.type === "fx") {   // Другой эффект: same bar, new kind with its first template
    const K = FX_KINDS[v]; if (!K) return;
    for (const box of [target.kf, target.bk]) if (box) for (const k of Object.keys(box)) if (k.startsWith("fx.")) delete box[k];
    target.fx = { kind: v, preset: K.presets[0][0], ...fxDefaults(v), ...K.presets[0][2] };
    commit(); closePick(); renderTimeline(); updateSelBar?.();
    return openFxWin(target);
  }
  if (kind === "mirror" && target) { const k = v === "x" ? "flipX" : "flipY"; target[k] = !target[k]; commit(); draw(); return lookTool("mirror", target); }
  if (kind === "blend" && target) { target.blend = v === "source-over" ? undefined : v; commit(); draw(); return lookTool("blend", target); }
  if (kind === "filter" && target) {
    const f = FILTERS.find((x) => x.id === v);
    target.filter = v;
    target.adjust = { ...f.a };
    commit(); draw();
    return openFilters(target);
  }
  if (kind === "anim" && target) {
    target.anim = { id: v, dur: target.anim?.dur || (/^(letters|flick)$/.test(v) ? 0.7 : 0.4) };
    commit();
    document.querySelectorAll("#pick-body .tpl-grid button").forEach((x) => x.classList.toggle("on", x === b));
    previewAnim(target);
    return;
  }
  if (kind === "color" && target) {
    target.color = v;
    commit(); draw();
    return openColors(target);
  }
  if (kind === "add") {
    closePick();
    if (v === "main") return pickMedia("main");
    if (v === "overlay") return pickMedia("overlay");
    if (v === "3d") return open3DPicker(null);
    if (v === "text") return addText("text");
    if (v === "subs") return addText("subs");
  }
  if (kind === "mat") {
    $("#sheet-pick")._mat = v;
    if (edit3D) { edit3D.obj.material = v; commit(); draw(); }
    return open3DPicker(edit3D) ;
  }
  if (kind === "shape") {
    const material = $("#sheet-pick")._mat || "redchrome";
    if (edit3D) { edit3D.obj.shape = v; edit3D.obj.material = material; commit(); draw(); return open3DPicker(edit3D); }
    closePick();
    return addLayer({ type: "shape3d", obj: { shape: v, material, spin: 0.35, wobble: 0.25 }, duration: 3, x: 0.5, y: 0.5, scale: 0.6, rotation: 0, opacity: 1 });
  }
  if (kind === "tarc" || kind === "tspin") {   // Текст по кругу (owner 2026-12-04)
    const l = getLayer();
    if (l) { const n = Number(v); if (kind === "tarc") { if (n) l.arc = n; else delete l.arc; } else { if (n) l.arcSpin = n; else delete l.arcSpin; if (n && Math.abs(l.arc || 0) < 360) l.arc = 360; } commit(); draw(); openTextStyles(l); }
    return;
  }
  if (kind === "tstyle") {
    const l = getLayer();
    if (l) { l.style = v; commit(); draw(); openTextStyles(l); }
  }
  if (kind === "tfont") {
    const l = getLayer(), f = TEXT_FONTS.find((x) => x.id === v);
    if (l && f) {
      if (v) l.font = v; else delete l.font;
      commit(); draw(); openTextStyles(l);
      if (f.family) document.fonts?.load?.(fontCss(f, 40), "Аa").then(() => draw()).catch(() => {});
    }
  }
}

/* section colours (owner 2026-12-05): the window of a tool takes its section's colour; back on the main screen = neutral */
const setSec = (k) => { if (k) document.documentElement.dataset.sec = k; else delete document.documentElement.dataset.sec; };
const secIdle = () => { if ($("#sheet-pick").classList.contains("hidden") && $("#tf-panel").classList.contains("hidden")) setSec(null); };
async function onSelTool(e) {
  const b = e.target.closest("[data-tool]");
  if (!b || !project) return;
  ui.buzz();   // no pause here: only ▶, catching the line, dragging the picture or a key/transform screen stop the video (owner)
  const tool = b.dataset.tool;
  if (TOOL_SEC[tool]) setSec(TOOL_SEC[tool]);
  if (tool === "close") return select(null);
  if (b.classList.contains("soon")) return ui.toast(`«${b.querySelector("span").textContent}» — скоро`);
  if (tool === "magic") { const L = getLayer(); return L && L.type !== "audio" && L.type !== "fx" ? openMagicWin(L) : ui.toast("Колдовать работает на видео, фото, тексте и фигурах"); }
  if (tool === "key") return keyframeAction();
  if (tool === "reverse" && getLayer()) return reverseTool(getLayer());
  if (tool === "mblur" && getLayer()) return openMBlurWin(getLayer());
  if (tool === "track" && getLayer()) { const L = getLayer(); return L.type === "media" && L.kind === "video" ? openTrackWin(L) : openPinWin(L); }
  if (tool === "grid" && getLayer()) return openGridWin(getLayer());
  if (tool === "bgcut" && getLayer()?.type === "media") return openCutWin(getLayer());
  if (tool === "bop" && getLayer()?.type === "media") return openBopWin(getLayer());
  if (tool === "bass" && getLayer()?.type === "media") return openBopWin(getLayer(), "bass");
  if (tool === "twixtor" && getLayer()?.kind === "video") return openTwxWin(getLayer());
  if (tool === "autosubs" && (getLayer()?.type === "audio" || getLayer()?.kind === "video")) return openSubsWin(getLayer());
  const qt = getLayer();
  if (qt && ["trimL", "trimR", "mute", "speed"].includes(tool)) return quickTool(tool, qt);
  if (qt && tool === "magnet") {   // owner 2026-12-04: a switch. On = cuts stay on one row (CapCut) + gathers scattered pieces; off = new row per cut (Alight Motion)
    project.magnet = !project.magnet; if (!project.magnet) delete project.magnet;
    document.querySelector('.cut-row [data-tool="magnet"]')?.classList.toggle("mag-on", !!project.magnet);
    if (!project.magnet) { commit(); ui.buzz(); return ui.toast("Магнит выключен: разрез кладёт кусок на новую строку"); }
    const fam = famOf(qt), n = project.layers.filter((x) => x.type === qt.type && famOf(x) === fam).length;
    if (n >= 2) return magnetTool(qt);
    commit(); ui.buzz(); return ui.toast("Магнит включён: разрез оставляет куски в одной строке");
  }
  if (qt && ["glueL", "glueR", "glueN", "glueU", "glueD"].includes(tool)) return glueTool(tool, qt);
  const target = getLayer() || getClip();
  if (target && ["fade", "mirror", "blend", "border"].includes(tool)) return lookTool(tool, target);
  const layer = getLayer();
  if (layer) return layerTool(tool, layer);
  const clip = getClip();
  if (clip) return clipTool(tool, clip);
}

/* ---------- "Кривые": ready curves for the keys around the line (owner: like CapCut, clear and professional) ---------- */
const EASES = [
  { id: "none", name: "Нет", k: { e: [0, 0, 1, 1] } },
  { id: "linear", name: "Прямая", k: { e: [0, 0, 1, 1] } },
  { id: "smooth", name: "Плавный", k: { e: SMOOTH } },
  { id: "quadin", name: "Квадрат вход", k: { e: [0.55, 0.085, 0.68, 0.53] } },
  { id: "cubicin", name: "Вход-куб", k: { e: [0.55, 0.055, 0.675, 0.19] } },
  { id: "out", name: "Наружу", k: { e: [0.25, 0.46, 0.45, 0.94] } },
  { id: "cubicout", name: "Наружу-куб", k: { e: [0.215, 0.61, 0.355, 1] } },
  { id: "expo", name: "Экспо", k: { e: [0.95, 0.05, 0.05, 0.95] } },
  { id: "back", name: "Замах", k: { e: [0.68, -0.55, 0.265, 1.55], o: true } },
  { id: "bounce", name: "Отскок", k: { c: "bounce" } },
  { id: "elastic", name: "Упругость", k: { c: "elastic" } },
  { id: "steps", name: "Ступени", k: { c: "steps", n: 4 } },
];
let easeTarget = null;
/** The keys whose curve the sheet edits: every keyed prop of the selected item whose segment holds the line. */
function easeKeys() {
  const it = getLayer() || getClip();
  if (!it?.kf && !it?.bk) return [];
  const local = localOf(it), out = [];
  for (const list of [...Object.values(it.kf || {}), ...Object.values(it.bk || {})]) {
    if (list.length < 2) continue;
    const i = list.findIndex((k, j) => j < list.length - 1 && local >= k.t - 1e-6 && local < list[j + 1].t);
    if (i >= 0) out.push(list[i]);
  }
  return out;
}
const easeIcon = (k) => {
  const W = 56, H = 52, pad = 6, X = (v) => pad + v * (W - 2 * pad), Y = (v) => H - pad - v * (H - 2 * pad);
  let d = "";
  for (let i = 0; i <= 40; i++) { const p = i / 40; d += `${i ? "L" : "M"}${X(p).toFixed(1)} ${Y(Math.max(-0.25, Math.min(1.25, easeOf({ t: 0, ...k }, p)))).toFixed(1)}`; }
  return `<svg viewBox="0 0 ${W} ${H}"><path d="M0 ${Y(0)}H${W}M0 ${Y(0.5)}H${W}M0 ${Y(1)}H${W}" stroke="#ffffff2e" stroke-width=".7" stroke-dasharray="2.5 2.5"/>
    <path d="${d}" fill="none" stroke="#f4f4f5" stroke-width="1.5" stroke-linecap="round"/></svg>`;
};
const easeMatch = (key, e) => (e.k.c || "bezier") === (key.c || "bezier") && (e.k.c ? true : JSON.stringify(e.k.e) === JSON.stringify(key.e || SMOOTH));
function openEaseSheet() {
  pause();
  const keys = easeKeys();
  if (!keys.length) return needKeysDialog();
  easeTarget = keys;
  const cur = keys[0];
  $("#ease-tiles").innerHTML = EASES.map((e) => `<button data-ease="${e.id}" class="${e.id !== "none" && easeMatch(cur, e) ? "on" : ""}">
    <i>${e.id === "none" ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="m6.5 6.5 11 11"/></svg>' : easeIcon(e.k)}<em class="ease-edit"><svg viewBox="0 0 24 24"><path d="M4 8h10M18 8h2M4 16h4M12 16h8"/><circle cx="16" cy="8" r="2"/><circle cx="10" cy="16" r="2"/></svg>Настроить</em></i><span>${e.name}</span></button>`).join("")
;
  paintEaseSch();
  $("#ease-hint").textContent = `${keys.length > 1 ? keys.length + " свойства" : "1 свойство"} · отрезок у линии`;
  $("#ease-sheet").classList.remove("hidden");
  runEaseBall(EASES.find((x) => x.id !== "none" && easeMatch(cur, x)) || EASES[2]);
}
let easeRun = null;
function runEaseBall(ease) {
  cancelAnimationFrame(easeRun?.raf);
  const ball = $("#ease-ball"), name = $("#ease-name");
  name.textContent = ease ? ease.name : "";
  if (!ease) { ball.style.left = "8%"; return; }
  const k = { t: 0, ...(ease.id === "none" ? { e: [0, 0, 1, 1] } : ease.k) };
  const t0 = performance.now(), D = 1300, P = 500;
  const step = (now) => {
    const ph = (now - t0) % (D + P), p = Math.min(1, ph / D);
    const v = easeOf(k, p);
    ball.style.left = `${8 + v * 84}%`;
    easeRun = { raf: requestAnimationFrame(step) };
  };
  easeRun = { raf: requestAnimationFrame(step) };
}
function closeEaseSheet() {
  cancelAnimationFrame(easeRun?.raf);
  if ($("#ease-sheet").classList.contains("hidden")) return false;
  $("#ease-sheet").classList.add("hidden"); easeTarget = null; commit();
  return true;
}
/* Схема хода ключей (owner 2026-12-05): Старт / Середина / Конец cycle on tap, «Поставить» = the curve of the segment
   under the line + (Размытие / Лёгкое / Держать) a blur peak inside that segment, its kind from what moves. */
const keySch = { ...SCH_DEF };
function paintEaseSch() {
  const nm = (list, v) => list.find((x) => x[0] === v)[1];
  $("#ease-sch").innerHTML = `<em>Схема</em><button data-esch="a"><small>Старт</small>${nm(SCH_START, keySch.a)}</button><button data-esch="m"><small>Середина</small>${nm(SCH_MID, keySch.m)}</button><button data-esch="z"><small>Конец</small>${nm(SCH_END, keySch.z)}</button><button data-esch="put" class="on">Поставить</button>`;
}
function applyKeyScheme() {
  const it = getLayer() || getClip(); if (!it) return;
  const local = localOf(it), lists = [...Object.entries(it.kf || {}), ...Object.entries(it.bk || {})].filter(([p]) => p !== "bfx.amt");
  const ez = schemeEase(keySch); let a = null, b = null; const moved = {};
  for (const [p, list] of lists) {
    const i = list.findIndex((k, j) => j < list.length - 1 && local >= list[j].t - 1e-6 && local < list[j + 1].t);
    if (i < 0) continue;
    const k = list[i]; for (const f of ["c", "e", "n", "o"]) delete k[f]; Object.assign(k, structuredClone(ez));
    a = a == null ? k.t : Math.max(a, k.t); b = b == null ? list[i + 1].t : Math.min(b, list[i + 1].t);
    if (typeof k.v === "number" && typeof list[i + 1].v === "number") moved[p] = list[i + 1].v - k.v;
  }
  if (a == null) { ui.toast("Поставь линию между двумя ключами"); return; }
  if (keySch.m !== "none" && it.type !== "audio") {   // the blur peak follows the move: sideways = line, size = zoom, turn = spin
    const sc = moved[scaleKey(it)] || 0, rot = moved.rotation || 0, dx = (moved.x || 0) * project.width, dy = (moved.y || 0) * project.height;
    const type = Math.hypot(dx, dy) > 4 ? "dir" : Math.abs(sc) > 0.02 ? "zoom" : Math.abs(rot) > 2 ? "spin" : "dir";
    const ang = type === "dir" && Math.hypot(dx, dy) > 4 ? (Math.atan2(dy, dx) * 180) / Math.PI : it.bfx?.ang || 0;
    applyPreset(it, { id: "sch", type, ang, keys: schemeKeys(keySch) }, a, b - a, isClipItem(it) ? clipLength(it) : it.duration);
    if (it.bfx) delete it.bfx.pre;
  }
  commit(); draw(); renderKeyMarks?.();
  ui.toast(schemeName(keySch));
  seek(t - local + a).then(() => { play(); setTimeout(() => { if (playing) pause(); }, Math.max(300, (b - a) * 1000 + 150)); });
}
function setupEaseSheet() {
  $("#ease-sch").addEventListener("click", (e) => {
    const k = e.target.closest("[data-esch]")?.dataset.esch; if (!k) return;
    ui.buzz();
    if (k === "put") return applyKeyScheme();
    const list = { a: SCH_START, m: SCH_MID, z: SCH_END }[k], i = list.findIndex((x) => x[0] === keySch[k]);
    keySch[k] = list[(i + 1) % list.length][0]; paintEaseSch();
  });
  $("#ease-sheet").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ease]");
    if (!b) return;
    ui.buzz();
    const id = b.dataset.ease;
    if (id === "done") return closeEaseSheet();
    if (id === "custom") { const it = getLayer() || getClip(); closeEaseSheet(); return openCurvesTool(it); }
    if (b.classList.contains("editing")) { const it = getLayer() || getClip(); closeEaseSheet(); return openCurvesTool(it); }   // "Настроить" on the chosen tile
    if (b.classList.contains("on") && id !== "none") { b.classList.add("editing"); return; }   // second tap: show "Настроить" (like CapCut)
    document.querySelectorAll("#ease-tiles .editing").forEach((x) => x.classList.remove("editing"));
    const ease = EASES.find((x) => x.id === id);
    for (const k of easeTarget || []) { for (const f of ["c", "e", "n", "o"]) delete k[f]; if (ease.id !== "none" && ease.id !== "linear") Object.assign(k, structuredClone(ease.k)); else k.e = [0, 0, 1, 1]; }
    document.querySelectorAll("#ease-tiles [data-ease]").forEach((x) => x.classList.toggle("on", x === b && id !== "none"));
    runEaseBall(ease);
    draw();
    const it = getLayer() || getClip();   // play the piece so the curve is visible at once
    const seg = easeTarget?.[0];
    if (it && seg) { const list = [...Object.values(it.kf || {}), ...Object.values(it.bk || {})].find((l) => l.includes(seg)); const nxt = list[list.indexOf(seg) + 1]; const st = t - localOf(it);
      seek(st + seg.t).then(() => { play(); setTimeout(() => { if (playing) pause(); }, Math.max(300, (nxt.t - seg.t) * 1000 + 150)); }); }
  });
}

/* ---------- smooth cuts (owner: the result of the cut buttons jumped) ---------- */
/** Before a cut: remembers the selected bar and every row's place on screen. */
function cutSnapshot(l) {
  const bar = document.querySelector(`.lbar[data-lid="${l.id}"]`);
  const tops = new Map([...document.querySelectorAll(".lrow[data-row]")].map((r) => [r.dataset.row, r.getBoundingClientRect().top]));
  return { bar: bar?.cloneNode(true), left: bar?.offsetLeft, width: bar?.offsetWidth, tops };
}
/** The cut-away part fades and sinks where it was, the rest stays (trim before/after the line). */
function cutGhost(snap, l, side, px) {
  const row = rowEl(l);
  if (!snap.bar || !row || reduceMotion()) return;
  const g = snap.bar;
  g.querySelectorAll(".trim-h, .kf-clip, .kf-mark").forEach((x) => x.remove());
  g.classList.remove("sel"); g.classList.add("cut-ghost");
  g.removeAttribute("data-lid");
  g.style.left = `${snap.left}px`; g.style.width = `${snap.width}px`;
  g.style.clipPath = side === "r" ? `inset(0 0 0 ${px}px round 7px)` : `inset(0 ${snap.width - px}px 0 0 round 7px)`;
  g.style.transformOrigin = side === "r" ? `${px}px 50%` : `${px}px 50%`;
  row.appendChild(g);
  g.addEventListener("animationend", () => g.remove(), { once: true });
  setTimeout(() => g.remove(), 600);
  const bar = document.querySelector(`.lbar[data-lid="${l.id}"]`);
  bar?.classList.add("cut-edge", side === "r" ? "cut-r" : "cut-l");
  setTimeout(() => bar?.classList.remove("cut-edge", "cut-r", "cut-l"), 400);
}
/** After a split: the new piece glides up from where it was cut, the rows above slide up to make room. */
function cutFlip(snap, from, to) {
  if (reduceMotion()) return;
  document.querySelectorAll(".lrow[data-row]").forEach((r) => {
    const id = r.dataset.row;
    r.classList.remove("row-in");
    const before = id === to ? snap.tops.get(from) : snap.tops.get(id);
    if (before == null) return;
    const dy = before - r.getBoundingClientRect().top;
    if (!dy) return;
    r.style.transition = "none"; r.style.transform = `translateY(${dy}px)`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      r.style.transition = "transform .3s cubic-bezier(.2,.9,.3,1)"; r.style.transform = "";
      setTimeout(() => { r.style.transition = ""; }, 340);
    }));
  });
  const bar = document.querySelector(`.lbar[data-lid="${to}"]`);
  bar?.classList.add("cut-new");
  setTimeout(() => bar?.classList.remove("cut-new"), 450);
}
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Four glue buttons (owner 2026-11-30): the selected piece jumps flush against its nearest neighbour.
    ← ends where the neighbour starts; → starts where it ends; сверху / снизу start where it ends, on the row right
    above / below the neighbour. Sound glues to sound, pictures to pictures. */
function glueTool(tool, l) {
  const audio = l.type === "audio";
  const others = project.layers.filter((x) => x !== l && (x.type === "audio") === audio);
  if (!others.length) return ui.toast("Не к чему склеить: нужен второй кусок");
  const end = (x) => x.start + x.duration;
  let before = tool === "glueL", target;
  if (tool === "glueN") {   // by the line: line in the right half = glue to the piece on the right, left half = to the left one
    before = t >= l.start + l.duration / 2;
    let cands = others.filter((x) => (before ? x.start > l.start + 1e-6 : x.start < l.start - 1e-6));
    if (!cands.length) return ui.toast(before ? "Справа нет куска для склейки" : "Слева нет куска для склейки");
    const kin = cands.filter((x) => famOf(x) === famOf(l));   // pieces of the same video first
    if (kin.length) cands = kin;
    target = cands.reduce((a, x) => (!a || (before ? x.start < a.start : end(x) > end(a)) ? x : a), null);
  } else target = others.reduce((a, x) => {
    const d = before ? Math.abs(end(l) - x.start) : Math.abs(l.start - end(x));
    return !a || d < a.d ? { x, d } : a;
  }, null).x;
  const at = before ? target.start - l.duration : end(target);
  if (at < -1e-6) return ui.toast("Слева нет места: кусок упрётся в начало");
  // where every bar and row is now, to glide them to the new place
  const bars = new Map([...document.querySelectorAll(".lbar[data-lid]")].map((b) => [b.dataset.lid, b.getBoundingClientRect()]));
  const rows = new Map([...document.querySelectorAll(".lrow[data-row]")].map((r) => [r.dataset.row, r.getBoundingClientRect().top]));
  l.start = Math.max(0, Math.round(at * project.fps) / project.fps);
  if (tool === "glueU" || tool === "glueD") {
    delete l.lane;
    project.layers.splice(project.layers.indexOf(l), 1);
    const ti = project.layers.indexOf(target);
    project.layers.splice(tool === "glueU" ? ti + 1 : ti, 0, l);   // rows are shown top = last
  }
  commit(); draw();
  if (!reduceMotion()) {
    const b = document.querySelector(`.lbar[data-lid="${l.id}"]`), old = bars.get(l.id);
    if (b && old) {
      const now = b.getBoundingClientRect();
      b.style.transition = "none"; b.style.transform = `translate(${old.left - now.left}px, ${old.top - now.top}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { b.style.transition = "transform .3s cubic-bezier(.2,.9,.3,1)"; b.style.transform = "";
        setTimeout(() => { b.style.transition = ""; }, 340); }));
    }
    document.querySelectorAll(".lrow[data-row]").forEach((r) => {
      if (r.dataset.row === l.id) return;
      const dy = (rows.get(r.dataset.row) ?? 0) - r.getBoundingClientRect().top;
      if (!dy) return;
      r.style.transition = "none"; r.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transition = "transform .3s cubic-bezier(.2,.9,.3,1)"; r.style.transform = "";
        setTimeout(() => { r.style.transition = ""; }, 340); }));
    });
  }
  ui.buzz();
  ui.toast(tool === "glueN" ? (before ? "Склеено с куском справа" : "Склеено с куском слева")
    : { glueL: "Склеено слева", glueR: "Склеено справа", glueU: "Склеено сверху", glueD: "Склеено снизу" }[tool]);
}

/** The row a layer sits on: its lane (pieces glued by Магнит share one) or its own. */
const laneOf = (l) => (l.lane && project.layers.some((x) => x !== l && x.lane === l.lane) ? l.lane : l.id);
const rowEl = (l) => document.querySelector(`.lrow[data-row="${laneOf(l)}"]`);
/** Pieces cut from one object: split marks them with fam; older projects fall back to the same video/music file. */
const famOf = (x) => x.fam || ((x.type === "media" || x.type === "audio") && x.mediaId ? "m:" + x.mediaId : x.id);

/** Магнит (owner 2026-12-02, CapCut screenshot): every piece of this object comes back together end to end, in their
 *  original order, on ONE line, with a joint mark between pieces (transitions later); the bars glide there. */
function magnetTool(l) {
  const fam = famOf(l);
  const group = project.layers.filter((x) => x.type === l.type && famOf(x) === fam);
  if (group.length < 2) return ui.toast("Собирать нечего: у этого объекта нет других кусков");
  const order = [...group].sort((a, b) => (a.in ?? 0) - (b.in ?? 0) || a.start - b.start);
  const bars = new Map([...document.querySelectorAll(".lbar[data-lid]")].map((b) => [b.dataset.lid, b.getBoundingClientRect()]));
  const rows = new Map([...document.querySelectorAll(".lrow[data-row]")].map((r) => [r.dataset.row, r.getBoundingClientRect().top]));
  let at = Math.min(...group.map((x) => x.start));
  for (const x of order) { x.start = Math.round(at * project.fps) / project.fps; at = x.start + x.duration; x.lane = order[0].id; }
  const first = Math.min(...group.map((x) => project.layers.indexOf(x)));
  for (const x of group) project.layers.splice(project.layers.indexOf(x), 1);
  project.layers.splice(first, 0, ...order);   // first piece lowest, the next right above it (rows are shown top = last)
  commit(); draw();
  if (!reduceMotion()) {
    for (const x of group) {
      const b = document.querySelector(`.lbar[data-lid="${x.id}"]`), old = bars.get(x.id);
      if (!b || !old) continue;
      const now = b.getBoundingClientRect();
      b.style.transition = "none"; b.style.transform = `translate(${old.left - now.left}px, ${old.top - now.top}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { b.style.transition = "transform .34s cubic-bezier(.2,.9,.3,1)"; b.style.transform = "";
        setTimeout(() => { b.style.transition = ""; }, 380); }));
    }
    document.querySelectorAll(".lrow[data-row]").forEach((r) => {
      if (group.some((x) => x.id === r.dataset.row)) return;
      const dy = (rows.get(r.dataset.row) ?? 0) - r.getBoundingClientRect().top;
      if (!dy) return;
      r.style.transition = "none"; r.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transition = "transform .3s cubic-bezier(.2,.9,.3,1)"; r.style.transform = "";
        setTimeout(() => { r.style.transition = ""; }, 340); }));
    });
  }
  ui.buzz();
  ui.toast(`Магнит: ${group.length} кусков в одной строке`);
}

/** Quick row: cut away before / after the line, mute, speed (0.1×–10×). */
function quickTool(tool, l) {
  const local = t - l.start, sp = l.speed || 1;
  if (tool === "trimL" || tool === "trimR") {
    if (local <= MIN_CLIP / 2 || local >= l.duration - MIN_CLIP / 2) return ui.toast("Поставь линию внутрь выбранного объекта");
    const snap = cutSnapshot(l), px = local * pxPerSec;
    if (tool === "trimR") l.duration = local;
    else {
      l.start += local; l.duration -= local;
      if (l.in != null && !l.freeze) l.in = srcTime(l, local);
      for (const kf of [l.kf, l.bk]) if (kf) for (const p of Object.keys(kf)) kf[p] = kf[p].map((k) => ({ ...k, t: k.t - local }));   // keys stay where they were in the picture
    }
    commit(); draw();
    cutGhost(snap, l, tool === "trimR" ? "r" : "l", px);
    return ui.toast(tool === "trimL" ? "Убрано до линии" : "Убрано после линии");
  }
  if (tool === "mute") {
    l.muted = !l.muted; if (!l.muted) delete l.muted;
    commit(); syncLayerVideos(false); updateSelBar();
    return ui.toast(l.muted ? "Звук выключен" : "Звук включён");
  }
  if (tool === "speed") { tfTool = "speed"; return openTransform(l); }
  if (tool === "speed-old") {
    const span = l.duration * sp;   // the piece of the source stays the same, its length on the timeline changes
    return openSlider("Скорость", [{ label: "Скорость", min: 0.1, max: 10, step: 0.1, value: sp, fmt: (v) => `${v.toFixed(1)}× · ${(span / v).toFixed(2)} с`,
      set: (v) => { l.speed = v; l.duration = Math.max(MIN_CLIP, span / v); if (Math.abs(v - 1) < 1e-6) delete l.speed; }, preview: () => { renderTimeline(); draw(); } }]);
  }
}

/* after a cut: each half keeps only its own keys (second half shifted to its new start), the appear animation and
   fade-in stay on the first half, the fade-out on the second (bug hunt #3) */
function splitKeys(first, second, local) {
  const walk = (kf, fn) => { if (kf && typeof kf === "object") for (const k of Object.keys(kf)) if (Array.isArray(kf[k])) kf[k] = fn(kf[k]); };
  walk(first.kf, (arr) => arr.filter((key) => (key.t ?? key.time ?? 0) <= local + 1e-6));
  walk(first.bk, (arr) => arr.filter((key) => key.t <= local + 1e-6));
  walk(second.bk, (arr) => arr.filter((key) => key.t >= local - 1e-6).map((key) => ({ ...key, t: key.t - local })));
  walk(second.kf, (arr) => arr.filter((key) => (key.t ?? key.time ?? 0) >= local - 1e-6).map((key) => ("t" in key ? { ...key, t: key.t - local } : "time" in key ? { ...key, time: key.time - local } : key)));
  second.anim = null; second.fadeIn = 0; first.fadeOut = 0;
}

function clipTool(tool, clip) {
  const i = project.clips.indexOf(clip);
  const { starts } = layout(project.clips);
  if (tool === "adjust") return openAdjust(clip);
  if (tool === "filters") return openFilters(clip);
  if (tool === "anim") return openAnims(clip);
  if (tool === "transform") return openTransform(clip);
  if (tool === "curves") return openCurvesTool(clip);
  if (tool === "fit") { clip.fit = clip.fit === "cover" ? "contain" : "cover"; commit(); draw(); return ui.toast(clip.fit === "cover" ? "Заполняет кадр" : "Видно целиком"); }
  if (tool === "left" && i > 0) { [project.clips[i - 1], project.clips[i]] = [clip, project.clips[i - 1]]; commit(); return seek(layout(project.clips).starts[i - 1]); }
  if (tool === "right" && i < project.clips.length - 1) { [project.clips[i + 1], project.clips[i]] = [clip, project.clips[i + 1]]; commit(); return seek(layout(project.clips).starts[i + 1]); }
  if (tool === "copy") { const copy = structuredClone(clip); copy.id = ui.uid(); project.clips.splice(i + 1, 0, copy); commit(); select({ type: "clip", id: copy.id }); return ui.toast("Копия добавлена"); }
  if (tool === "delete") { project.clips.splice(i, 1); sel = null; commit(); return seek(Math.min(t, total())); }
  if (tool === "split") {
    const local = t - starts[i];
    if (local < MIN_CLIP || local > clipLength(clip) - MIN_CLIP) return ui.toast("Поставь линию внутрь выбранного клипа");
    const second = structuredClone(clip);
    second.id = ui.uid();
    if (clip.kind === "video") { second.in = clip.in + local; clip.out = second.in; }
    else { second.duration = clip.duration - local; clip.duration = local; }
    splitKeys(clip, second, local);
    project.clips.splice(i + 1, 0, second);
    commit();
    select({ type: "clip", id: second.id });
    return ui.toast("Разрезано");
  }
  if (tool === "trim") return openTrim(clip, starts[i]);
  if (tool === "freeze") {   // stop-frame: 1 s of the frame under the line, inserted right there
    if (clip.kind !== "video") return;
    const local = Math.max(0, Math.min(t - starts[i], clipLength(clip) - 0.001));
    const at = clip.in + local;
    const still = { ...structuredClone(clip), id: ui.uid(), freeze: true, in: at, out: at + 1, anim: null, kf: undefined, fadeIn: 0, fadeOut: 0 };
    if (local > MIN_CLIP && local < clipLength(clip) - MIN_CLIP) {   // split, then put the still between the halves
      const second = structuredClone(clip); second.id = ui.uid(); second.in = at; clip.out = at; splitKeys(clip, second, local);
      project.clips.splice(i + 1, 0, still, second);
    } else project.clips.splice(local <= MIN_CLIP ? i : i + 1, 0, still);
    commit(); select({ type: "clip", id: still.id });
    return ui.toast("Стоп-кадр 1 с добавлен");
  }
  if (tool === "replace") { replaceTarget = clip.id; return pickMedia("replace"); }
  if (tool === "length") return openSlider("Длина фото", [{ label: "Секунд", min: 0.2, max: 15, step: 0.1, value: clip.duration, fmt: (v) => `${v.toFixed(1)} с`,
    set: (v) => { clip.duration = v; } }], () => seek(starts[i]));
  if (tool === "volume") return openVolume(clip);
}

const BLENDS = [["source-over", "Обычный"], ["screen", "Экран"], ["lighter", "Добавление"], ["multiply", "Умножение"], ["overlay", "Перекрытие"],
  ["soft-light", "Мягкий свет"], ["hard-light", "Жёсткий свет"], ["color-dodge", "Осветление"], ["difference", "Разница"], ["color", "Цвет"], ["luminosity", "Яркость"]];
function lookTool(tool, it) {
  const len = it.duration ?? clipLength(it);
  if (tool === "fade") return openFadeWin(it);
  if (tool === "border") return openBorderWin(it);
  if (tool === "fade-old") return openSlider("Затемнение", [
    { label: "Появление из чёрного", min: 0, max: Math.min(5, len / 2), step: 0.05, value: it.fadeIn || 0, fmt: (v) => `${v.toFixed(2)} с`, set: (v) => { it.fadeIn = v; }, preview: draw },
    { label: "Уход в чёрный", min: 0, max: Math.min(5, len / 2), step: 0.05, value: it.fadeOut || 0, fmt: (v) => `${v.toFixed(2)} с`, set: (v) => { it.fadeOut = v; }, preview: draw }]);
  if (tool === "mirror") return openFlipRot(it);
  if (tool === "mirror-old") {
    $("#sheet-pick")._target = it;
    return openPick("Отразить", `<div class="pick-grid two">
      <button data-pick="mirror:x" class="${it.flipX ? "on" : ""}">${svg("mirror")}По горизонтали</button>
      <button data-pick="mirror:y" class="${it.flipY ? "on" : ""}"><svg viewBox="0 0 24 24" style="transform:rotate(90deg)">${ICON.mirror}</svg>По вертикали</button></div>`);
  }
  if (tool === "blend") {
    $("#sheet-pick")._target = it;
    const cur = it.blend || "source-over";
    return openPick("Режим наложения", `<div class="pick-grid">${BLENDS.map(([v, n]) => `<button data-pick="blend:${v}" class="${v === cur ? "on" : ""}">${n}</button>`).join("")}</div>`);
  }
  if (tool === "border-old") return openSlider("Граница", [
    { label: "Толщина", min: 0, max: 40, step: 1, value: it.border?.w || 0, fmt: (v) => `${v} px`, set: (v) => { it.border = { ...(it.border || { c: "#ffffff" }), w: v }; }, preview: draw },
    { label: "Скругление", min: 0, max: 50, step: 1, value: it.border?.r || 0, fmt: (v) => `${v}%`, set: (v) => { it.border = { ...(it.border || { c: "#ffffff", w: 0 }), r: v }; }, preview: draw }]);
}

async function layerTool(tool, l) {
  const i = project.layers.indexOf(l);
  const local = t - l.start;
  if (tool === "split") {   // the second piece goes to its own row just above (like Alight Motion)
    if (local < MIN_CLIP || local > l.duration - MIN_CLIP) return ui.toast("Поставь линию внутрь выбранного объекта");
    const snap = cutSnapshot(l);
    const second = structuredClone(l);
    second.id = ui.uid();
    second.fam = l.fam ??= l.id;   // remembers it was cut from the same object (Магнит)
    second.start = l.start + local; second.duration = l.duration - local;
    if (l.in != null) second.in = l.freeze ? l.in : srcTime(l, local);
    l.duration = local;
    splitKeys(l, second, local);
    if (project.magnet) {   // CapCut: both pieces stay on the same row
      l.lane = laneOf(l); second.lane = l.lane;
      project.layers.splice(i + 1, 0, second);
      commit(); select({ type: "layer", id: second.id });
      return ui.toast("Разрезано: куски в одной строке");
    }
    delete second.lane;
    project.layers.splice(i + 1, 0, second);
    commit(); select({ type: "layer", id: second.id });
    cutFlip(snap, l.id, second.id);
    return ui.toast("Разрезано: кусок на новой строке");
  }
  if (tool === "freeze") {   // stop-frame 1 s on its own row at the line; the rest of the video moves 1 s later
    if (l.kind !== "video" || local < 0 || local > l.duration) return;
    const at = (l.in || 0) + local;
    const still = { ...structuredClone(l), id: ui.uid(), freeze: true, in: at, start: t, duration: 1, anim: null, kf: undefined, fadeIn: 0, fadeOut: 0 };
    if (local > MIN_CLIP && local < l.duration - MIN_CLIP) {
      const second = structuredClone(l); second.id = ui.uid(); second.fam = l.fam ??= l.id; second.in = at; second.start = t + 1; second.duration = l.duration - local;
      l.duration = local; splitKeys(l, second, local);
      project.layers.splice(i + 1, 0, still, second);
    } else project.layers.splice(i + 1, 0, still);
    commit(); select({ type: "layer", id: still.id });
    return ui.toast("Стоп-кадр 1 с добавлен");
  }
  if (tool === "fit" && l.fit) { l.fit = l.fit === "cover" ? "contain" : "cover"; commit(); draw(); updateSelBar(); return ui.toast(l.fit === "cover" ? "Заполняет кадр" : "Видно целиком"); }
  if (tool === "replace") { replaceTarget = l.id; return pickMedia("replace"); }
  if (tool === "glue") {   // stick right after the piece that ends last before it (owner's "прилепить")
    const ends = project.layers.filter((x) => x !== l && x.start <= l.start).map((x) => x.start + x.duration);
    const to = ends.length ? Math.max(...ends) : 0;
    if (Math.abs(to - l.start) < 0.001) return ui.toast("Уже вплотную");
    l.start = to; commit(); renderTimeline?.(); seek(l.start + 0.01);
    return ui.toast(`Прилеплено к ${to.toFixed(2)} с`);
  }
  if (tool === "fxedit") return openFxWin(l);
  if (tool === "efx") return openEfxWin(l);
  if (tool === "chroma") {   // Хромакей (0.21.19): the effect of the stack, opened at its settings
    l.efx ??= []; let e = l.efx.find((x) => x.id === "ckey");
    if (!e) { e = newEfx("ckey"); l.efx.push(e); efxWarm(["ckey"]); commit(); draw(); efxRecentAdd("ckey"); }
    return openEfxWin(l, { page: "par", uid: e.uid });
  }
  if (tool === "beats") return openBeatsWin(l);
  if (tool === "beatedit") return openBeatFxWin(l);
  if (tool === "fxswap") return openFxSwap(l);
  if (tool === "adjust") return openAdjust(l);
  if (tool === "filters") return openFilters(l);
  if (tool === "mask") return openMask(l);
  if (tool === "rig") return openRig(l);
  if (tool === "anim") return openAnims(l);
  if (tool === "color") return openColors(l);
  if (tool === "outline") { l.outline = !l.outline; commit(); return draw(); }
  if (tool === "glow") { l.glow = !l.glow; commit(); return draw(); }
  if (tool === "volume") return openVolume(l);
  if (tool === "edit-text") {
    pause(); return textBar(l);
  }
  if (tool === "text-style") return openTextStyles(l);
  if (tool === "wbeats") return wordsToBeats(l);
  if (tool === "obj3d") return open3DPicker(l);
  if (tool === "spin") return openSlider("Вращение", [
    { label: "Скорость", min: -2, max: 2, step: 0.05, value: l.obj.spin, fmt: (v) => `${v.toFixed(2)} об/с`, set: (v) => { l.obj.spin = v; }, preview: draw },
    { label: "Покачивание", min: 0, max: 1, step: 0.05, value: l.obj.wobble, fmt: (v) => `${Math.round(v * 100)}%`, set: (v) => { l.obj.wobble = v; }, preview: draw },
  ]);
  if (tool === "time") {
    const sliders = [
      { label: "Начало", min: 0, max: Math.max(total(), l.start + l.duration) + 5, step: 1 / project.fps, value: l.start, fmt: (v) => fmtTime(v, project.fps),
        set: (v) => { l.start = v; }, preview: () => seek(l.start + 0.01) },
      { label: "Длина", min: 0.2, max: Math.max(30, l.duration), step: 0.1, value: l.duration, fmt: (v) => `${v.toFixed(1)} с`,
        set: (v) => { l.duration = v; }, preview: () => seek(l.start + l.duration - 0.05) },
    ];
    if ((l.type === "media" && l.kind === "video") || l.type === "audio")
      sliders.push({ label: l.type === "audio" ? "С какого места трека" : "С какого места видео", min: 0, max: Math.max(0, l.srcDuration - 0.1), step: 1 / project.fps, value: l.in, fmt: (v) => fmtTime(v, project.fps),
        set: (v) => { l.in = v; }, preview: () => seek(l.start + 0.01) });
    return openSlider("Время", sliders);
  }
  if (tool === "transform") return openTransform(l);
  if (tool === "curves") return openCurvesTool(l);
  if (tool === "up" && i < project.layers.length - 1) { [project.layers[i], project.layers[i + 1]] = [project.layers[i + 1], l]; commit(); return draw(); }
  if (tool === "down" && i > 0) { [project.layers[i], project.layers[i - 1]] = [project.layers[i - 1], l]; commit(); return draw(); }
  if (tool === "copy") {
    const copy = structuredClone(l);
    copy.id = ui.uid();
    delete copy.fam; delete copy.lane;   // a copy is a new object, not a piece of this one (Магнит)
    copy.x = Math.min(0.95, l.x + 0.04); copy.y = Math.min(0.95, l.y + 0.04);
    project.layers.splice(i + 1, 0, copy);
    commit(); select({ type: "layer", id: copy.id });
    return ui.toast("Копия добавлена");
  }
  if (tool === "delete") {
    const row = laneOf(l) === l.id ? rowEl(l) : null;   // a piece on a shared line: only the bar goes, the line stays
    if (row && !row._out) {   // only this row folds away (rows below glide up), the panel slides down; the rest stays put (owner)
      row._out = true;
      row.classList.add("row-gone");   // a transition: .lrow height is !important, animations cannot touch it
      closeObjPanel(210);
      return setTimeout(() => layerTool("delete", l), 200);
    }
    if (!project.layers.includes(l)) return;
    project.layers.splice(project.layers.indexOf(l), 1);
    const el = layerEls.get(l.id);
    if (el?.tagName === "VIDEO") el.pause();
    layerEls.delete(l.id);
    sel = null; commit(); return seek(Math.min(t, total()));
  }
}

/* Настроить like CapCut (owner 2026-11-30): a row of round icons, one slider for the chosen one, Сброс / Ко всем.
   Opens from below without dimming, so the picture shows every change at once. */
const ADJ_IC = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  vib: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  sharp: '<path d="M12 3l9 16H3z"/>',
  clarity: '<path d="M12 3l9 16H3z"/><path d="M12 9v5"/>',
  hi: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9z" fill="currentColor"/>',
  sh: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18a9 9 0 0 1-18 0z" fill="currentColor"/>',
  wh: '<rect x="4" y="4" width="16" height="16" rx="4"/>',
  bl: '<rect x="4" y="4" width="16" height="16" rx="4" fill="currentColor"/>',
  temp: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  tint: '<circle cx="9" cy="10" r="5"/><circle cx="15" cy="14" r="5"/>',
  fade: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 16l16-8"/>',
  vig: '<rect x="3" y="5" width="18" height="14" rx="3"/><ellipse cx="12" cy="12" rx="5" ry="3.5"/>',
  grain: '<circle cx="7" cy="7" r="1"/><circle cx="13" cy="6" r="1"/><circle cx="17" cy="11" r="1"/><circle cx="9" cy="13" r="1"/><circle cx="15" cy="17" r="1"/><circle cx="6" cy="18" r="1"/>',
  hue: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>',
  blur: '<circle cx="12" cy="12" r="8" stroke-dasharray="2 3"/>',
  bw: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/>',
  sepia: '<path d="M5 20h14M7 20c0-6 2-12 5-12s5 6 5 12"/>',
};
let adjPick = "brightness";
function openAdjust(target) {
  moreLater("adjust", target, "#ss-body");
  target.adjust ??= {};
  const sheet = $("#sheet-slider");
  const val = (d) => Math.round(getProp(target, "adj." + d.key, localOf(target)));
  const fmt = (d, v) => (v > 0 && d.min < 0 ? `+${v}` : `${v}`);
  $("#ss-title").textContent = "Настроить";
  const body = $("#ss-body");
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  body.innerHTML = `<div class="adj-head"><b>Настроить</b><button data-adjact="reset">Сброс</button>
      <button class="adj-ok" data-adjact="done" aria-label="Готово">${OK}</button></div>
    <div class="adj-sl" id="adj-sl"><div class="adj-top"><span id="adj-name"></span><b id="adj-num"></b></div>
    <input type="range" class="range adj-range" id="adj-range" step="1"></div>
    <div class="adj-curve hidden" id="adj-curve"><div class="cv-ch">${CURVE_CH.map((k) => `<button data-cvch="${k}" class="c-${k}" aria-label="${k}"></button>`).join("")}
      <small>Нажми на линию — новая точка. Утащи точку вниз за край — удалить.</small></div><canvas id="adj-graph"></canvas></div>
    <div class="adj-hsl hidden" id="adj-hsl"><div class="hsl-dots">${HSL_COLORS.map(([k, , col]) => `<button data-hslc="${k}" style="--c:${col}" aria-label="${k}"></button>`).join("")}</div>
      ${["Тон", "Насыщенность", "Яркость"].map((n, i) => `<div class="hsl-line"><span>${n}</span><input type="range" class="range adj-range" data-hsli="${i}" min="-100" max="100" step="1"><b id="hsl-v${i}"></b></div>`).join("")}</div>
    <div class="adj-row" id="adj-row">${ADJUST.map((d) => `<button data-adj="${d.key}"><i><svg viewBox="0 0 24 24">${ADJ_IC[d.ic] || ""}</svg></i><span>${d.short || d.name}</span><b class="v"></b></button>`).join("")}
      <button data-adj="hsl"><i><svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="4"/><circle cx="16" cy="9" r="4"/><circle cx="12" cy="16" r="4"/></svg></i><span>HSL</span><b class="v"></b></button>
      <button data-adj="curves"><i><svg viewBox="0 0 24 24"><path d="M4 20C10 20 9 4 20 4"/><path d="M4 4v16h16"/></svg></i><span>Кривые</span><b class="v"></b></button></div>`;
  const range = $("#adj-range");
  const isCurve = () => adjPick === "curves", isHsl = () => adjPick === "hsl";
  let hslC = "red";
  const hslVals = () => { target.adjust.hsl ??= {}; return (target.adjust.hsl[hslC] ??= [0, 0, 0]); };
  const hslSet = () => Object.values(target.adjust.hsl || {}).some((v) => v.some((x) => x));
  const paintHsl = () => {
    body.querySelectorAll("[data-hslc]").forEach((b) => { b.classList.toggle("on", b.dataset.hslc === hslC); b.classList.toggle("set", (target.adjust.hsl?.[b.dataset.hslc] || []).some((x) => x)); });
    const v = hslVals(), col = HSL_COLORS.find(([k]) => k === hslC)[2];
    body.querySelectorAll("[data-hsli]").forEach((r) => {
      const i = Number(r.dataset.hsli), x = v[i]; r.value = x;
      const p = (x + 100) / 2; r.style.setProperty("--a", `${Math.min(p, 50)}%`); r.style.setProperty("--b", `${Math.max(p, 50)}%`); r.style.setProperty("--fill", col);
      $(`#hsl-v${i}`).textContent = x > 0 ? `+${x}` : `${x}`;
    });
  };
  const curveSet = () => CURVE_CH.some((k) => (target.adjust.curves?.[k] || []).some(([x, y]) => Math.abs(x - y) > 0.002));
  const showVals = () => body.querySelectorAll("[data-adj]").forEach((b) => {   // the number instead of a dot (owner: looked childish)
    const d = ADJUST.find((x) => x.key === b.dataset.adj), v = d ? val(d) : 0;
    b.querySelector(".v").textContent = d ? (v ? fmt(d, v) : "") : (b.classList.contains("set") ? "вкл" : "");
  });
  const paint = () => { paintInner(); showVals(); };
  const paintInner = () => {
    $("#adj-sl").classList.toggle("hidden", isCurve() || isHsl());
    $("#adj-curve").classList.toggle("hidden", !isCurve());
    $("#adj-hsl").classList.toggle("hidden", !isHsl());
    body.querySelector('[data-adj="hsl"]').classList.toggle("on", isHsl());
    body.querySelector('[data-adj="hsl"]').classList.toggle("set", hslSet());
    body.querySelector('[data-adj="curves"]').classList.toggle("on", isCurve());
    body.querySelector('[data-adj="curves"]').classList.toggle("set", curveSet());
    const others = () => body.querySelectorAll("[data-adj]:not([data-adj=curves]):not([data-adj=hsl])");
    if (isHsl()) { others().forEach((b) => { b.classList.remove("on"); b.classList.toggle("set", val(ADJUST.find((x) => x.key === b.dataset.adj)) !== 0); }); return paintHsl(); }
    if (isCurve()) { others().forEach((b) => { b.classList.remove("on"); b.classList.toggle("set", val(ADJUST.find((x) => x.key === b.dataset.adj)) !== 0); }); return paintCurve(); }
    const d = ADJUST.find((x) => x.key === adjPick) || ADJUST[0];
    const v = val(d);
    $("#adj-name").textContent = d.name;
    $("#adj-num").textContent = fmt(d, v);
    range.min = d.min; range.max = d.max; range.value = v;
    const p = (x) => ((x - d.min) / (d.max - d.min)) * 100;   // bipolar settings fill from the middle
    range.style.setProperty("--a", `${Math.min(p(v), p(Math.max(d.min, 0)))}%`);
    range.style.setProperty("--b", `${Math.max(p(v), p(Math.max(d.min, 0)))}%`);
    body.querySelectorAll("[data-adj]:not([data-adj=curves]):not([data-adj=hsl])").forEach((b) => {
      const dd = ADJUST.find((x) => x.key === b.dataset.adj);
      b.classList.toggle("on", b.dataset.adj === d.key);
      b.classList.toggle("set", val(dd) !== 0);
    });
  };
  range.oninput = () => {
    setProp(target, "adj." + adjPick, Number(range.value), localOf(target), project.fps);
    if (target.filter && target.filter !== "none") target.filter = "custom";
    paint(); draw(); renderKeyMarks();
  };
  /* Кривые: one graph, channel dots (all / red / green / blue), drag points; tap the line = a new point */
  let cvCh = "rgb";
  const graph = $("#adj-graph");
  const pts = () => { target.adjust.curves ??= {}; return (target.adjust.curves[cvCh] ??= [[0, 0], [1, 1]]); };
  const CV_COL = { rgb: "#e2c99c", r: "#d4574e", g: "#aac07f", b: "#8ea6bf" };
  function paintCurve() {
    body.querySelectorAll("[data-cvch]").forEach((b) => b.classList.toggle("on", b.dataset.cvch === cvCh));
    const dpr = Math.min(2, devicePixelRatio || 1), W = graph.clientWidth, H = graph.clientHeight;
    if (!W) return;
    if (graph.width !== Math.round(W * dpr)) { graph.width = Math.round(W * dpr); graph.height = Math.round(H * dpr); }
    const g = graph.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const P = 10, w = W - P * 2, h = H - P * 2, X = (x) => P + x * w, Y = (y) => P + (1 - y) * h;
    g.strokeStyle = "#ffffff14"; g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(X(i / 4), Y(0)); g.lineTo(X(i / 4), Y(1)); g.moveTo(X(0), Y(i / 4)); g.lineTo(X(1), Y(i / 4)); g.stroke(); }
    g.setLineDash([3, 4]); g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(1), Y(1)); g.stroke(); g.setLineDash([]);
    for (const k of CURVE_CH) {   // other channels faint under the chosen one
      if (k === cvCh || !target.adjust.curves?.[k]) continue;
      const f = curveFn(target.adjust.curves[k]); g.strokeStyle = CV_COL[k] + "55"; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 64; i++) { const x = i / 64; i ? g.lineTo(X(x), Y(f(x))) : g.moveTo(X(x), Y(f(x))); } g.stroke();
    }
    const f = curveFn(pts());
    g.strokeStyle = CV_COL[cvCh]; g.lineWidth = 2.2; g.beginPath();
    for (let i = 0; i <= 128; i++) { const x = i / 128, y = Math.max(0, Math.min(1, f(x))); i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); }
    g.stroke();
    for (const [x, y] of pts()) { g.beginPath(); g.arc(X(x), Y(y), 6, 0, Math.PI * 2); g.fillStyle = "#f3efe4"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#1b1813"; g.stroke(); }
    graph._map = { P, w, h };
  }
  let cvDrag = null;
  graph.onpointerdown = (e) => {
    const r = graph.getBoundingClientRect(), { P, w, h } = graph._map;
    const x = Math.max(0, Math.min(1, (e.clientX - r.left - P) / w)), y = Math.max(0, Math.min(1, 1 - (e.clientY - r.top - P) / h));
    const list = pts();
    let i = list.findIndex(([px, py]) => Math.hypot((px - x) * w, (py - y) * h) < 22);
    if (i < 0) {   // a new point on the line where the finger is
      const ny = Math.max(0, Math.min(1, curveFn(list)(x)));
      list.push([x, ny]); list.sort((a, b) => a[0] - b[0]); i = list.findIndex((p) => p[0] === x && p[1] === ny); ui.buzz();
    }
    graph.setPointerCapture(e.pointerId);
    cvDrag = { i, sx: e.clientX, sy: e.clientY, x0: list[i][0], y0: list[i][1] };
  };
  graph.onpointermove = (e) => {
    if (!cvDrag) return;
    const { w, h } = graph._map, list = pts(), i = cvDrag.i, last = list.length - 1;
    let x = cvDrag.x0 + (e.clientX - cvDrag.sx) / w, y = cvDrag.y0 - (e.clientY - cvDrag.sy) / h;   // follows the finger 1:1
    cvDrag.out = i > 0 && i < last && y < -0.25;   // dragged far below: it will be removed on release
    if (i === 0 || i === last) x = list[i][0];   // ends move only up and down
    else x = Math.max(list[i - 1][0] + 0.02, Math.min(list[i + 1][0] - 0.02, x));
    list[i] = [x, Math.max(0, Math.min(1, y))];
    graph.style.opacity = cvDrag.out ? ".6" : "";
    paintCurve(); draw();
  };
  graph.onpointerup = graph.onpointercancel = () => {
    if (!cvDrag) return;
    if (cvDrag.out) { pts().splice(cvDrag.i, 1); ui.buzz(); }
    cvDrag = null; graph.style.opacity = ""; paint(); draw();
  };
  body.querySelectorAll("[data-hsli]").forEach((r) => {
    r.oninput = () => { hslVals()[Number(r.dataset.hsli)] = Number(r.value); paintHsl(); draw();
      body.querySelector('[data-adj="hsl"]').classList.toggle("set", hslSet()); };
  });
  range.ondblclick = () => { setProp(target, "adj." + adjPick, 0, localOf(target), project.fps); paint(); draw(); };
  body.onclick = (e) => {
    const b = e.target.closest("[data-adj]");
    if (b) { ui.buzz(); adjPick = b.dataset.adj; paint(); return; }
    const hc = e.target.closest("[data-hslc]");
    if (hc) { ui.buzz(); hslC = hc.dataset.hslc; paintHsl(); return; }
    const ch = e.target.closest("[data-cvch]");
    if (ch) { ui.buzz(); cvCh = ch.dataset.cvch; paintCurve(); return; }
    const act = e.target.closest("[data-adjact]")?.dataset.adjact;
    if (act === "done") { ui.buzz(); return closeSliderSheet(); }
    if (act === "reset") {   // every setting of this object back to zero, its colour keys too
      ui.buzz(); target.adjust = {}; target.filter = undefined;
      for (const box of [target.kf, target.bk]) if (box) for (const k of Object.keys(box)) if (k.startsWith("adj.")) delete box[k];
      paint(); draw(); renderKeyMarks(); return ui.toast("Настройки сброшены");
    }
    if (act === "all") {   // same kind only: video/photo with video/photo, text with text, shapes with shapes
      ui.buzz();
      const kindOf = (x) => (isClipItem(x) || x.type === "media" ? "media" : x.type);
      const all = [...project.clips, ...project.layers].filter((x) => x !== target && x.type !== "audio" && kindOf(x) === kindOf(target));
      const values = Object.fromEntries(ADJUST.map((d) => [d.key, val(d)]).filter(([, v]) => v));
      all.forEach((x) => { x.adjust = { ...values, ...(target.adjust.curves ? { curves: structuredClone(target.adjust.curves) } : {}), ...(target.adjust.hsl ? { hsl: structuredClone(target.adjust.hsl) } : {}) }; x.filter = target.filter; });
      commit(); draw();
      return ui.toast(all.length ? `Применено к ${all.length}` : "Других таких объектов нет");
    }
  };
  paint();
  requestAnimationFrame(() => body.querySelector("[data-adj].on")?.scrollIntoView({ inline: "center", block: "nearest" }));
  sheet.classList.add("adj-mode");
  sheet.classList.remove("hidden");
  sheet._onClose?.();
  sheet._onClose = () => commit();   // adj-mode stays while the sheet slides away; openSlider removes it (✓ looked like a reset)
}

function commit() { recordHistory(); ui.save(project); renderTimeline(); }

function openTrim(clip, start) {
  const step = 1 / project.fps;
  openSlider("Обрезка", [
    { label: "Начало", min: 0, max: clip.srcDuration, step, value: clip.in, fmt: (v) => fmtTime(v, project.fps),
      set: (v, all) => { clip.in = Math.min(v, clip.out - MIN_CLIP); all[0].value = clip.in; }, preview: () => seek(start) },
    { label: "Конец", min: 0, max: clip.srcDuration, step, value: clip.out, fmt: (v) => fmtTime(v, project.fps),
      set: (v, all) => { clip.out = Math.max(v, clip.in + MIN_CLIP); all[1].value = clip.out; }, preview: () => seek(start + clipLength(clip) - step) },
  ], () => seek(start));
}

/** A bottom sheet with sliders; changes apply live, the timeline redraws when the sheet closes. */
/* ---------- one window like Громкость for simple settings (owner 2026-12-03: Затемнение, Граница): the object's row stays
 * visible above it, star key, Сброс, ✓; `paint` refreshes the numbers, `row` draws a hint on the object's bar ---------- */
let rowPaint = null;
/* ••• in every window (owner 2026-12-04, like Alight Motion): copy this section, paste it onto another object,
   or apply it to every object that has this section. Each section = some fields + its keys (kf/bk). */
const ADJ_LOOK = ["look", "lookAmt", "cube", "cubeAmt"];
const filtKeys = (x) => [...ADJ_LOOK, ...Object.keys(FILTERS.find((f) => f.id === x?.filter)?.a || {})];
const visual = (x) => x.type !== "audio" && x.type !== "fx";
const SEC = {
  fx: { name: "Фильтры", kf: (k) => k === "adj.lookAmt" || k === "adj.cubeAmt", open: (x) => openFilters(x),
    get: (x) => ({ filter: x.filter, adjust: Object.fromEntries(filtKeys(x).filter((k) => x.adjust?.[k] != null).map((k) => [k, x.adjust[k]])) }),
    put: (x, d) => { const a = { ...(x.adjust || {}) }; for (const k of filtKeys(x)) delete a[k]; x.adjust = { ...a, ...d.adjust }; x.filter = d.filter; } },
  adjust: { name: "Настроить", kf: (k) => k.startsWith("adj.") && k !== "adj.lookAmt" && k !== "adj.cubeAmt", open: (x) => openAdjust(x),
    get: (x) => ({ adjust: Object.fromEntries(Object.entries(x.adjust || {}).filter(([k]) => !ADJ_LOOK.includes(k))) }),
    put: (x, d) => { const keep = Object.fromEntries(ADJ_LOOK.filter((k) => x.adjust?.[k] != null).map((k) => [k, x.adjust[k]])); x.adjust = { ...d.adjust, ...keep }; } },
  mask: { name: "Маска", fields: ["mask", "masks"], kf: (k) => /^mask\d*\./.test(k), open: (x) => openMask(x) },
  fade: { name: "Затемнение", fields: ["fadeIn", "fadeOut"], open: (x) => openFadeWin(x) },
  border: { name: "Граница", fields: ["border"], kf: (k) => k.startsWith("border."), open: (x) => openBorderWin(x) },
  fliprot: { name: "Отразить и повернуть", fields: ["flipX", "flipY", "rotation"], kf: (k) => k === "rotation", open: (x) => openFlipRot(x) },
  volume: { name: "Громкость", fields: ["volume", "afIn", "afOut", "muted"], kf: (k) => k === "volume", open: (x) => openVolume(x),
    can: (x) => x.type === "audio" || x.kind === "video" },
  mblur: { name: "Моушн-блюр", fields: ["mblur", "bfx"], kf: (k) => k.startsWith("bfx."), open: (x) => openMBlurWin(x) },
};
let secClip = null;   // { sec, data } — the copied section
function secCopy(id, x) {
  const S = SEC[id], keys = {};
  for (const box of ["kf", "bk"]) for (const [k, v] of Object.entries(x[box] || {})) if (S.kf?.(k)) (keys[box] ??= {})[k] = v;
  const data = S.get ? S.get(x) : Object.fromEntries((S.fields || []).map((f) => [f, x[f]]));
  return structuredClone({ data, keys });
}
function secPut(id, x, c) {
  const S = SEC[id], d = structuredClone(c);
  if (S.put) S.put(x, d.data); else for (const f of S.fields) { if (d.data[f] === undefined) delete x[f]; else x[f] = d.data[f]; }
  for (const box of ["kf", "bk"]) {
    if (x[box]) for (const k of Object.keys(x[box])) if (S.kf?.(k)) delete x[box][k];
    if (d.keys[box]) x[box] = { ...(x[box] || {}), ...d.keys[box] };
  }
}
const moreLater = (id, item, sel = "#pick-body") => queueMicrotask(() => {
  const body = $(sel); if (!body) return;
  body._more = { id, item, title: body.dataset.title };
  if (!body._moreObs) { body._moreObs = new MutationObserver(() => addMoreBtn(body)); body._moreObs.observe(body, { childList: true, subtree: true }); }
  addMoreBtn(body);
});
function addMoreBtn(body) {
  const m = body._more, head = body.querySelector(":scope > .fx-head, :scope > .adj-head");
  if (!m || !head || head.querySelector(".more-b") || (body.dataset.title || "") !== (m.title || "")) return;
  const ok = head.querySelector(".adj-ok"); if (!ok) return;
  ok.insertAdjacentHTML("beforebegin", `<button class="more-b" aria-label="Ещё"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button>`);
  head.querySelector(".more-b").addEventListener("click", (e) => { e.stopPropagation(); ui.buzz(); moreMenu(e.currentTarget, m.id, m.item); });
}
function moreMenu(btn, id, item) {
  document.querySelector(".more-menu")?.remove();
  const S = SEC[id], can = S.can || visual, n = [...project.clips, ...project.layers].filter((x) => x !== item && can(x)).length;
  const pasteOk = secClip?.id === id;
  const IC = { copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    paste: '<path d="M9 4h6v3H9z"/><path d="M15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/>',
    all: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>' };
  const row = (a, ic, t, off) => `<button data-mm="${a}" ${off ? "disabled" : ""}><svg viewBox="0 0 24 24">${IC[ic]}</svg><span>${t}</span></button>`;
  const menu = document.createElement("div");
  menu.className = "more-menu";
  menu.innerHTML = `<small>${escapeHtml(S.name)}</small>${row("copy", "copy", "Копировать")}${row("paste", "paste", "Вставить", !pasteOk)}${row("all", "all", `Применить ко всем${n ? ` · ${n}` : ""}`, !n)}`;
  document.body.appendChild(menu);
  const r = btn.getBoundingClientRect(), mh = menu.offsetHeight, mw = menu.offsetWidth;
  menu.style.left = `${Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw))}px`;
  menu.style.top = `${r.top - mh - 8 > 8 ? r.top - mh - 8 : r.bottom + 8}px`;   // opens upward, over the picture
  const close = () => { menu.classList.add("out"); setTimeout(() => menu.remove(), 160); document.removeEventListener("pointerdown", outside, true); };
  const outside = (e) => { if (!menu.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener("pointerdown", outside, true));
  menu.onclick = (e) => {
    const a = e.target.closest("[data-mm]")?.dataset.mm; if (!a) return;
    ui.buzz(); close();
    if (a === "copy") { secClip = { id, ...secCopy(id, item) }; return ui.toast(`${S.name}: скопировано`); }
    const c = a === "paste" ? secClip : secCopy(id, item);
    const to = a === "paste" ? [item] : [...project.clips, ...project.layers].filter((x) => x !== item && can(x));
    to.forEach((x) => secPut(id, x, c));
    commit(); draw(); renderKeyMarks(); renderTimeline();
    if (a === "paste") S.open(item);
    ui.toast(a === "paste" ? `${S.name}: вставлено` : `${S.name} → ещё ${to.length}`);
  };
}

/* Схема блюра: the last picked scheme is remembered for the session; «★ Мои» = the user's own blur templates (data only) */
const blurSch = { ...SCH_DEF, type: "dir", len: 0.5 };
function myBlur(raw) {
  try { const v = raw ?? JSON.parse(localStorage.getItem("eframe.myBlur") || "[]"); if (!Array.isArray(v)) return [];
    return v.filter((p) => p && typeof p.id === "string" && Array.isArray(p.keys) && ["dir", "zoom", "spin", "gauss"].includes(p.type))
      .map((p) => ({ id: p.id.slice(0, 20), name: String(p.name || "Мой").slice(0, 40), type: p.type, ang: Number(p.ang) || 0, len: Math.min(3, Math.max(0.1, Number(p.len) || 0.5)), mine: true, why: "Своя схема",
        keys: p.keys.filter((k) => Array.isArray(k) && typeof k[0] === "number" && typeof k[1] === "number").map(([a, b, e]) => [a, b, Array.isArray(e) ? e.map(Number).slice(0, 4) : KEY_CURVES.includes(e?.c) ? { c: e.c } : undefined]).filter((k) => Number.isFinite(k[0]) && Number.isFinite(k[1])) }));
  } catch { return []; }
}
/** Сброс in a window also takes away that window's keys (owner 2026-12-05: «Сброс не работает»). */
function dropKeys(item, props) {
  for (const st of ["kf", "bk"]) { if (!item[st]) continue; for (const p of props) delete item[st][p]; if (!Object.keys(item[st]).length) delete item[st]; }
}
function openMkWindow(item, { title, html, paint, click, input, row, reset, onClose }) {
  const sheet = $("#sheet-pick"), body = $("#pick-body"), fps = project.fps, local = () => localOf(item);
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  body.dataset.title = title; body.classList.remove("efx-page");
  body.innerHTML = `<div class="fx-head"><b>${title}</b><button class="fr-reset" data-mw="reset">Сброс</button><button class="mk-ib mk-star" data-mw="star" aria-label="Ключ">${STAR_SVG}</button><button class="adj-ok" data-mw="done" aria-label="Готово">${OK}</button></div>${html}`;
  const bar = () => document.querySelector(isClipItem(item) ? `.clip[data-id="${item.id}"]` : `.lbar[data-lid="${item.id}"]`);
  const doRow = () => { document.querySelectorAll(".mw-row").forEach((n) => n.remove()); const b = row && bar(); if (b) b.insertAdjacentHTML("beforeend", `<div class="mw-row">${row(b)}</div>`); };
  let rafQ = 0;
  const refresh = () => { paint(body); body.querySelector(".mk-star")?.classList.toggle("on", hasBaseKeyAt(item, local(), fps));
    if (!rafQ) rafQ = requestAnimationFrame(() => { rafQ = 0; draw(); doRow(); renderKeyMarks(); }); };
  body.onclick = (e) => {
    const a = e.target.closest("[data-mw]")?.dataset.mw;
    if (a) { ui.buzz();
      if (a === "reset") { reset(); refresh(); ui.toast("Сброшено"); return commit(); }
      if (a === "star") { toggleKey(item, local(), fps); commit(); refresh(); updateKfButton(); return; }
      if (a === "done") return closePick(); }
    if (click?.(e)) { ui.buzz(); refresh(); commit(); }
  };
  body.oninput = (e) => { if (input?.(e)) refresh(); };
  body.onchange = () => commit();
  sheet.classList.add("fx-mode", "vol-mode");
  sheet.classList.remove("mask-mode", "hidden");
  const scr = $("#screen-editor");
  scr.classList.add("mk-mode");
  if (!isClipItem(item)) scr.classList.add("tf-layer");
  rowPaint = doRow;
  requestAnimationFrame(() => requestAnimationFrame(() => { const h = sheet.querySelector(".sheet")?.offsetHeight || 300; scr.style.setProperty("--mk-h", `${h}px`); fitStage(); renderTimeline(); }));
  sheet._target = item;
  sheet._onHide = () => {
    rowPaint = null; document.querySelectorAll(".mw-row").forEach((n) => n.remove()); onClose?.();
    sheet.classList.remove("vol-mode"); body.oninput = body.onchange = null; commit();
    if (!tfItem) scr.classList.remove("tf-layer"); scr.classList.remove("mk-mode");
    requestAnimationFrame(() => { if (project) { fitStage(); renderTimeline(); } });
  };
  if (!sheet._maskObs) {
    sheet._maskObs = new MutationObserver(() => { if (sheet.classList.contains("hidden")) { sheet._onHide?.(); sheet._onHide = null; } });
    sheet._maskObs.observe(sheet, { attributes: true, attributeFilter: ["class"] });
  }
  refresh();
}
const rangeP = (el) => el.style.setProperty("--p", `${((el.value - el.min) / (el.max - el.min || 1)) * 100}%`);

/* ---------- Метки бита (owner 2026-12-04, approved mock beat_mock.png): «Биты» on a music row ---------- */
let beatWin = null;   // { l, tapping } while the window is open: ruler dots can be tapped away
function beatSrc(l, tt) { return (l.in || 0) + (tt - l.start) * (l.speed || 1); }
function openBeatsWin(l) {
  pause();
  const B = () => (l.beats ??= { list: [], mode: "2" });
  let busy = false;
  beatWin = { l, tapping: false };
  const IC = (k) => svg(k);
  const paintB = (b) => {
    const n = rulerBeats(project.layers).filter((x) => x.id === l.id).length, on = projectBeats(project.layers).filter((x) => x >= l.start && x <= l.start + l.duration).length;
    b.querySelector(".bt-find").innerHTML = beatWin?.tapping ? `${IC("done")}Стоп` : busy ? `<i class="bt-spin"></i>Слушаю музыку…` : `${IC("beat")}${n ? "Найти заново" : "Найти биты"}`;
    b.querySelector(".bt-find").classList.toggle("busy", busy);
    const tap = b.querySelector(".bt-tap");
    tap.classList.toggle("live", !!beatWin?.tapping); tap.innerHTML = beatWin?.tapping ? "Тап!" : `${IC("plus")}Тап в ритм`;
    b.querySelectorAll("[data-btm]").forEach((x) => x.classList.toggle("on", x.dataset.btm === (l.beats?.mode || "2")));
    b.querySelector(".bt-n").textContent = n ? `${on} из ${n} меток · тап по точке на линейке убирает её` : "Найди биты или тапай в ритм музыки";
    b.querySelectorAll(".bt-g").forEach((g) => g.classList.toggle("off", !on));
  };
  const ruler = () => { renderTimeline(); };
  openBeatsWin._repaint = () => { const b = $("#pick-body"); if (beatWin?.l === l && b?.querySelector(".bt-find")) paintB(b); };
  const stopTap = () => { if (beatWin?.tapping) { beatWin.tapping = false; pause(); } };
  openMkWindow(l, {
    title: "Метки бита",
    html: `<div class="bt">
      <div class="bt-row"><button class="bt-find" data-bt="find"></button><button class="bt-tap" data-bt="tap"></button></div>
      <div class="bt-chips">${BEAT_MODES.map(([k, n]) => `<button data-btm="${k}">${n}</button>`).join("")}</div>
      <div class="bt-g">${BEAT_ACTS.map(([k, n, ic]) => `<button data-bta="${k}"><i>${svg(ic)}</i>${n}</button>`).join("")}</div>
      <span class="bt-h">Подогнать видео под биты</span>
      <div class="bt-g bt-fit">${BEAT_FIT.map(([k, n, ic]) => `<button data-btf="${k}"><i>${svg(ic)}</i>${n}</button>`).join("")}</div>
      <p class="bt-n"></p></div>`,
    paint: paintB,
    click: (e) => {
      const a = e.target.closest("[data-bt]")?.dataset.bt, m = e.target.closest("[data-btm]")?.dataset.btm, act = e.target.closest("[data-bta]")?.dataset.bta;
      const fit = e.target.closest("[data-btf]")?.dataset.btf;
      if (fit) {
        stopTap();
        const marks = projectBeats(project.layers).filter((x) => x >= l.start - 1e-6 && x <= l.start + l.duration + 1e-6);
        if (!marks.length) { ui.toast("Сначала найди биты"); return false; }
        const r = fit === "auto" ? autoCutBeats(l, marks) : fitToBeats(marks, fit === "speed");
        if (!r) { ui.toast(fit === "auto" ? "Нет видео для нарезки" : "Нет видео рядом с метками"); return false; }
        commit(); renderTimeline(); draw();
        ui.toast(fit === "auto" ? `Нарезано: ${r} кусков на биты` : fit === "speed" ? `Скорость подогнана: ${r} кусков` : `Обрезано под биты: ${r} кусков`);
        return true;
      }
      if (a === "find") {
        if (beatWin?.tapping) { stopTap(); return true; }
        if (busy) return false;
        busy = true; paintB($("#pick-body"));
        (async () => {
          try {
            const url = await mediaUrl(l.mediaId);
            const list = await beatsFromUrl(url);
            B().list = list; B().v = (B().v || 0) + 1;
            commit(); ruler();
            document.querySelectorAll(".beat-dot").forEach((d, i) => { d.style.animationDelay = `${Math.min(i, 60) * 12}ms`; d.classList.add("pop"); });
            ui.toast(list.length ? `Найдено меток: ${list.length}` : "Битов не нашлось: тапай в ритм");
          } catch (err) { console.error(err); ui.toast("Не получилось прочитать музыку"); }
          busy = false; if (beatWin?.l === l) paintB($("#pick-body"));
        })();
        return false;
      }
      if (a === "tap") {
        if (!beatWin.tapping) { beatWin.tapping = true; if (t < l.start || t >= l.start + l.duration) seek(l.start); play(); return true; }
        if (t < l.start || t > l.start + l.duration) return false;
        const sNow = beatSrc(l, t), list = B().list;
        list.push([Math.round(sNow * 1000) / 1000, 1]); list.sort((p, q) => p[0] - q[0]); B().v = (B().v || 0) + 1;
        ruler(); const d = [...document.querySelectorAll(".beat-dot")].find((x) => Math.abs(Number(x.dataset.bdot.split(":")[1]) - sNow) < 0.002); d?.classList.add("pop");
        return true;
      }
      if (m) { B().mode = m; B().v = (B().v || 0) + 1; ruler(); return true; }
      if (act) {
        stopTap();
        const marks = projectBeats(project.layers).filter((x) => x >= l.start && x <= l.start + l.duration);
        if (!marks.length) { ui.toast("Сначала найди биты"); return false; }
        if (act === "cuts") { const n = cutAtBeats(marks); ui.toast(n ? `Разрезано по меткам: +${n} кусков` : "Под метками нет видео"); ruler(); return true; }
        closePick();
        addLayer({ type: "fx", fx: { kind: "beat", act, c: "#ffffff", amt: 80, len: 3 }, ...(act === "efx" ? { efx: [] } : {}), start: l.start, duration: l.duration, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 });
        const bar = getLayer();
        if (act === "efx") openEfxWin(bar, { page: "cat" }); else openBeatFxWin(bar);
        return false;
      }
      return false;
    },
    reset: () => { stopTap(); delete l.beats; ruler(); },
    row: (bar) => { const w = bar.clientWidth, on = new Set(projectBeats(project.layers).map((x) => Math.round(x * 100)));   // marks on the music row itself
      return (l.beats?.list || []).map(([s0]) => { const tt = l.start + (s0 - (l.in || 0)) / (l.speed || 1); if (tt < l.start || tt > l.start + l.duration) return "";
        return `<i class="bt-tick${on.has(Math.round(tt * 100)) ? " on" : ""}" style="left:${((tt - l.start) / l.duration) * w}px"></i>`; }).join(""); },
  });
  const sheet = $("#sheet-pick"), prevHide = sheet._onHide;
  sheet._onHide = () => { stopTap(); beatWin = null; prevHide?.(); };
}
/** Splits every video/picture piece under the marks (same row, like Магнит), keys split too. Returns new pieces. */
function cutAtBeats(marks) {
  let n = 0;
  for (const tt of marks) {
    for (const l of [...project.layers]) {
      if (l.type !== "media" || l.hidden) continue;
      const local = tt - l.start;
      if (local < MIN_CLIP || local > l.duration - MIN_CLIP) continue;
      const second = structuredClone(l);
      second.id = ui.uid(); second.fam = l.fam ??= l.id;
      second.start = l.start + local; second.duration = l.duration - local;
      if (l.in != null) second.in = l.freeze ? l.in : srcTime(l, local);
      l.duration = local; splitKeys(l, second, local);
      l.lane = laneOf(l); second.lane = l.lane;
      project.layers.splice(project.layers.indexOf(l) + 1, 0, second); n++;
    }
  }
  if (n) commit();
  return n;
}
/* ---------- Подогнать под биты (owner 2026-12-04: «подгонять кадры по бит», chose all three) ---------- */
const BEAT_FIT = [["trim", "Обрезать", "trim"], ["speed", "Скоростью", "speed"], ["auto", "Авто-нарезка", "autocut"]];
/** Rows of video/picture pieces, each sorted by start. */
function mediaRuns() {
  const by = new Map();
  for (const x of project.layers) if (x.type === "media" && !x.hidden) { const k = laneOf(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  return [...by.values()].map((a) => a.sort((p, q) => p.start - q.start));
}
/** Moves every local key of a piece: t -> f(t). */
function mapKeys(l, f) {
  const walk = (kf) => { if (kf && typeof kf === "object") for (const k of Object.keys(kf)) if (Array.isArray(kf[k])) kf[k] = kf[k].map((key) => ("t" in key ? { ...key, t: f(key.t) } : "time" in key ? { ...key, time: f(key.time) } : key)); };
  walk(l.kf); walk(l.bk);
}
/** Each row's pieces go end to end from the first one, and every joint lands on a beat mark:
    byTrim = the end is cut (or a picture stretched) to the nearest mark; bySpeed = the piece plays faster/slower to fit. */
function fitToBeats(marks, bySpeed) {
  const MIN = 0.15;
  let n = 0;
  for (const run of mediaRuns()) {
    if (!run.some((x) => x.start + x.duration > marks[0] - 1e-6 && x.start < marks[marks.length - 1])) continue;   // row nowhere near the music
    let cur = run[0].start;
    for (const p of run) {
      const d = p.duration, sp = p.speed || 1, isVid = p.kind === "video";
      const varSpeed = (p.kf?.speed || []).length > 0;
      const room = isVid && p.srcDuration ? (p.srcDuration - (p.in || 0)) / sp : 1e9;   // longest this piece can be at its speed
      const ok = (m) => {
        const len = m - cur;
        if (len < MIN) return false;
        if (bySpeed && isVid && !varSpeed) { const ns = sp * (d / len); return ns >= 0.25 && ns <= 4; }
        return len <= room + 1e-6;
      };
      let best = null;
      const last = marks[marks.length - 1];
      if (cur + d > last + 0.5) { p.start = cur; cur = p.start + p.duration; continue; }   // runs past the music: keep its length
      for (const m of marks) if (ok(m) && (best == null || Math.abs(m - (cur + d)) < Math.abs(best - (cur + d)))) best = m;
      p.start = cur;
      if (best != null) {
        const len = best - cur;
        if (bySpeed && isVid && !varSpeed) {
          const k = len / d; p.speed = sp * (d / len); if (Math.abs(p.speed - 1) < 1e-3) delete p.speed;
          mapKeys(p, (t) => t * k);
        }
        p.duration = len; n++;
      }
      cur = p.start + p.duration;
    }
  }
  return n;
}
/** One long video -> a new piece on every beat gap, taken from places spread evenly through the video, in order. */
/** «Слова по битам» (owner's JJK edit: «Panda» -> «Hurry Up» -> «And…» change on every beat): the text splits into its
    words, one per beat mark from where the text starts, each in the same place and look; the last stays one beat. */
function wordsToBeats(l) {
  const words = l.text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return ui.toast("Нужно хотя бы два слова");
  const marks = projectBeats(project.layers);
  if (!marks.length) return ui.toast("Сначала найди биты: музыка → «Метки бита»");
  let k = marks.findIndex((m) => m >= l.start - 0.05);
  if (k < 0) return ui.toast("После этого текста меток бита нет");
  const gap = marks.length > 1 ? Math.max(0.15, (marks[marks.length - 1] - marks[0]) / (marks.length - 1)) : 0.5;
  const lane = ui.uid(), out = [];
  words.forEach((w, i) => {
    const st = marks[k + i] ?? (out.length ? out[out.length - 1].start + out[out.length - 1].duration : l.start + i * gap);
    const nx = marks[k + i + 1] ?? st + gap;
    const c = structuredClone(l);
    for (const key of ["kf", "bk", "tr", "fam"]) delete c[key];
    out.push({ ...c, id: ui.uid(), lane, text: w, start: st, duration: Math.max(0.1, nx - st) });
  });
  const at = project.layers.indexOf(l);
  project.layers.splice(at, 1, ...out);
  commit(); renderTimeline(); select({ type: "layer", id: out[0].id }); draw();
  ui.buzz();
  ui.toast(`Слов на биты: ${out.length}`);
}

function autoCutBeats(music, marks) {
  const vids = project.layers.filter((x) => x.type === "media" && x.kind === "video" && !x.hidden && x.srcDuration > 0);
  if (!vids.length) return 0;
  const sel = getLayer(), src = sel && vids.includes(sel) ? sel : vids.reduce((a, b) => (b.srcDuration > a.srcDuration ? b : a));
  const cuts = [music.start, ...marks.filter((m) => m > music.start + 0.15)];
  const segs = [];
  for (let i = 0; i < cuts.length - 1 && segs.length < 240; i++) segs.push([cuts[i], cuts[i + 1] - cuts[i]]);
  if (!segs.length) return 0;
  const total = segs.reduce((s, x) => s + x[1], 0), D = src.srcDuration, N = segs.length;
  const gap = total < D ? (D - total) / N : 0;
  const fam = ui.uid(), lane = ui.uid(), oldLane = laneOf(src);   // the cuts get their own row: other videos of that row stay as they are
  const tpl = structuredClone(src);
  for (const k of ["kf", "bk", "tr", "anim", "rev", "revCache", "fam"]) delete tpl[k];
  delete tpl.speed; tpl.fadeIn = 0; tpl.fadeOut = 0; tpl.freeze = false;
  const out = [];
  let pos = 0;
  segs.forEach(([st, len], i) => {
    const inn = total < D ? pos + i * gap : (i / N) * Math.max(0, D - len);
    pos += total < D ? len : 0;
    out.push({ ...structuredClone(tpl), id: ui.uid(), fam, lane, start: st, duration: Math.min(len, D), in: Math.max(0, Math.min(inn, D - 0.05)) });
  });
  const at = project.layers.indexOf(src);
  project.layers = project.layers.filter((x) => !(x.type === "media" && x.mediaId === src.mediaId && laneOf(x) === oldLane));
  project.layers.splice(Math.min(at, project.layers.length), 0, ...out);
  return out.length;
}
document.addEventListener("click", (e) => {   // tap a dot on the ruler while «Метки бита» is open = remove that mark
  const d = e.target.closest?.("[data-bdot]");
  if (!d || !beatWin || !project) return;
  const [id, s0] = d.dataset.bdot.split(":"), l = project.layers.find((x) => x.id === id), s = Number(s0);
  if (!l?.beats?.list) return;
  ui.buzz();
  d.classList.add("gone");
  setTimeout(() => { l.beats.list = l.beats.list.filter((b) => Math.abs(b[0] - s) > 0.0005); l.beats.v = (l.beats.v || 0) + 1; commit(); renderTimeline(); draw(); const b = $("#pick-body"); if (beatWin && b) b.querySelector(".bt-n") && openBeatsWin._repaint?.(); }, 160);
}, true);

/** Settings of a «Биты» bar: what fires on every mark, how strong, how long, colour. */
const BEAT_COLORS = ["#ffffff", "#000000", "#ff1f3d", "#e2c99c", "#38bdf8", "#a855f7", "#ffd21f"];
function openBeatFxWin(bar) {
  const F = () => bar.fx;
  openMkWindow(bar, {
    title: "Биты",
    html: `<div class="bt">
      <div class="bt-chips">${BEAT_ACTS.filter((a) => a[0] !== "cuts").map(([k, n]) => `<button data-bfa="${k}">${n}</button>`).join("")}</div>
      <div class="mw-card"><span class="mw-l">Сила</span><input type="range" class="range" data-bfk="amt" min="5" max="100" step="1"><em id="bf-amt"></em>
        <div class="mw-ch">${[30, 50, 80, 100].map((q) => `<button data-bfq="amt:${q}">${q}</button>`).join("")}</div></div>
      <div class="mw-card"><span class="mw-l">Кадров</span><div class="mw-ch">${[1, 2, 3, 4, 6, 8].map((q) => `<button data-bfq="len:${q}">${q}</button>`).join("")}</div></div>
      <div class="mw-card mw-colors bf-col"><span class="mw-l">Цвет</span><div class="mw-sw">${BEAT_COLORS.map((c) => `<button data-bfc="${c}" style="background:${c}" aria-label="Цвет"></button>`).join("")}<label class="mw-pick" aria-label="Свой цвет"><input type="color" data-bfcc></label></div></div>
      <button class="bt-efx" data-bfe="1">${svg("fxlayer")}Выбрать эффект</button></div>`,
    paint: (b) => {
      const f = F();
      b.querySelectorAll("[data-bfa]").forEach((x) => x.classList.toggle("on", x.dataset.bfa === f.act));
      const r = b.querySelector('[data-bfk="amt"]'); r.value = f.amt ?? 80; rangeP(r); b.querySelector("#bf-amt").textContent = `${f.amt ?? 80}`;
      b.querySelectorAll("[data-bfq]").forEach((x) => { const [k, v] = x.dataset.bfq.split(":"); x.classList.toggle("on", Number(v) === Number(f[k] ?? (k === "len" ? 3 : 80))); });
      b.querySelector(".bf-col").hidden = f.act !== "flash";
      b.querySelector(".bt-efx").hidden = f.act !== "efx";
      const c = (f.c || "#ffffff").toLowerCase();
      b.querySelectorAll("[data-bfc]").forEach((x) => x.classList.toggle("on", x.dataset.bfc === c));
    },
    input: (e) => {
      if (e.target.dataset.bfk) { F().amt = Number(e.target.value); return true; }
      if ("bfcc" in e.target.dataset) { F().c = e.target.value; return true; }
      return false;
    },
    click: (e) => {
      const a = e.target.closest("[data-bfa]")?.dataset.bfa, q = e.target.closest("[data-bfq]")?.dataset.bfq, c = e.target.closest("[data-bfc]")?.dataset.bfc;
      if (e.target.closest("[data-bfe]")) { closePick(); openEfxWin(bar, { page: bar.efx?.length ? undefined : "cat" }); return false; }
      if (a) { F().act = a; if (a === "efx") bar.efx ??= []; updateSelBar(); renderTimeline(); return true; }
      if (q) { const [k, v] = q.split(":"); F()[k] = Number(v); return true; }
      if (c) { F().c = c; return true; }
      return false;
    },
    reset: () => { Object.assign(F(), { amt: 80, len: 3, c: "#ffffff" }); },
  });
}

/* Затемнение: in from black / out to black, quick seconds, the dark ends drawn on the row */
function openFadeWin(it) {
  moreLater("fade", it);
  const len = isClipItem(it) ? clipLength(it) : it.duration, max = Math.max(0.1, Math.min(5, len / 2));
  const QS = [0, 0.3, 0.5, 1, 2].filter((q) => q <= max);
  const card = (k, name) => `<div class="mw-card"><span class="mw-l">${name}</span><input type="range" class="range" data-fk="${k}" min="0" max="${max}" step="0.05"><em id="mw-${k}"></em>
    <div class="mw-ch">${QS.map((q) => `<button data-fq="${k}:${q}">${q ? q + " с" : "Нет"}</button>`).join("")}</div></div>`;
  openMkWindow(it, {
    title: "Затемнение",
    html: `<div class="mw-body">${card("fadeIn", "Появление")}${card("fadeOut", "Уход")}</div>`,
    paint: (b) => {
      for (const k of ["fadeIn", "fadeOut"]) {
        const v = it[k] || 0, r = b.querySelector(`[data-fk="${k}"]`);
        r.value = v; rangeP(r); b.querySelector(`#mw-${k}`).textContent = `${v.toFixed(2)} с`;
        b.querySelectorAll(`[data-fq^="${k}:"]`).forEach((x) => x.classList.toggle("on", Math.abs(Number(x.dataset.fq.split(":")[1]) - v) < 0.001));
      }
    },
    input: (e) => { const k = e.target.dataset.fk; if (!k) return false; it[k] = Number(e.target.value); return true; },
    click: (e) => { const q = e.target.closest("[data-fq]")?.dataset.fq; if (!q) return false; const [k, v] = q.split(":"); it[k] = Number(v); return true; },
    reset: () => { it.fadeIn = 0; it.fadeOut = 0; },
    row: (bar) => { const w = bar.clientWidth, a = Math.min(w, ((it.fadeIn || 0) / len) * w), z = Math.min(w, ((it.fadeOut || 0) / len) * w);
      return `<i class="mw-fade" style="left:0;width:${a}px;background:linear-gradient(90deg,#000e,#0000)"></i><i class="mw-fade" style="right:0;width:${z}px;background:linear-gradient(270deg,#000e,#0000)"></i>`; },
  });
}

/* Граница: thickness, rounding (quick values each) and the colour, which the old window could not choose */
const BORDER_COLORS = ["#ffffff", "#000000", "#ff1f3d", "#e2c99c", "#38bdf8", "#a855f7", "#22c55e", "#ffd21f"];
function openBorderWin(it) {
  moreLater("border", it);
  const B = () => (it.border ??= { c: "#ffffff", w: 0, r: 0 });
  const sl = (k, name, max, unit, qs) => `<div class="mw-card"><span class="mw-l">${name}</span><input type="range" class="range" data-bk="${k}" min="0" max="${max}" step="1"><em id="mw-${k}"></em>
    <div class="mw-ch">${qs.map((q) => `<button data-bq="${k}:${q}">${q ? q + unit : "Нет"}</button>`).join("")}</div></div>`;
  openMkWindow(it, {
    title: "Граница",
    html: `<div class="mw-body">${sl("w", "Толщина", 40, "", [0, 2, 4, 8, 16])}${sl("r", "Скругление", 50, "%", [0, 10, 25, 50])}
      <div class="mw-card mw-colors"><span class="mw-l">Цвет</span><div class="mw-sw">${BORDER_COLORS.map((c) => `<button data-bc="${c}" style="background:${c}" aria-label="Цвет"></button>`).join("")}<label class="mw-pick" aria-label="Свой цвет"><input type="color" data-bcc></label></div></div></div>`,
    paint: (b) => {
      const br = it.border || {};
      for (const [k, u] of [["w", " px"], ["r", "%"]]) {
        const v = br[k] || 0, r = b.querySelector(`[data-bk="${k}"]`);
        r.value = v; rangeP(r); b.querySelector(`#mw-${k}`).textContent = `${v}${u}`;
        b.querySelectorAll(`[data-bq^="${k}:"]`).forEach((x) => x.classList.toggle("on", Number(x.dataset.bq.split(":")[1]) === v));
      }
      const c = (br.c || "#ffffff").toLowerCase();
      b.querySelectorAll("[data-bc]").forEach((x) => x.classList.toggle("on", x.dataset.bc === c));
      b.querySelector(".mw-pick")?.classList.toggle("on", !BORDER_COLORS.includes(c));
    },
    input: (e) => {
      if (e.target.dataset.bk) { B()[e.target.dataset.bk] = Number(e.target.value); return true; }
      if ("bcc" in e.target.dataset) { B().c = e.target.value; if (!B().w) B().w = 4; return true; }
      return false;
    },
    click: (e) => {
      const q = e.target.closest("[data-bq]")?.dataset.bq, c = e.target.closest("[data-bc]")?.dataset.bc;
      if (q) { const [k, v] = q.split(":"); B()[k] = Number(v); return true; }
      if (c) { B().c = c; if (!B().w) B().w = 4; return true; }   // a colour on a 0 px border would show nothing
      return false;
    },
    reset: () => { delete it.border; },
  });
}

/* ---------- Отразить и повернуть (owner 2026-12-03, approved sketch): a window like Громкость - the row with keys stays
 * above it; tab Отразить = two big tiles, the picture turns over like a card; tab Повернуть = ±90/180/0 buttons, a big
 * number and a ruler turned by the finger that catches 0/90/180 with a buzz; the star keys it ---------- */
let flipTab = "flip";
function openFlipRot(item) {
  moreLater("fliprot", item);
  const sheet = $("#sheet-pick"), body = $("#pick-body"), fps = project.fps, local = () => localOf(item);
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const FL = '<svg viewBox="0 0 24 24"><path d="M12 3v18"/><path d="M9 7L3 17h6z"/><path d="M15 7l6 10h-6z" stroke-dasharray="2 2"/></svg>';
  const RL = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/></svg>', RR = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v4h-4"/></svg>';
  const rot = () => getProp(item, "rotation", local()) || 0;
  let rafQ = 0;
  const redraw = () => { if (rafQ) return; rafQ = requestAnimationFrame(() => { rafQ = 0; draw(); renderKeyMarks(); }); };
  body.dataset.title = "fliprot";
  const build = () => {
    body.innerHTML = `<div class="fx-head"><b>${flipTab === "flip" ? "Отразить" : "Повернуть"}</b><button class="fr-reset" data-fr="reset">Сброс</button><button class="mk-ib mk-star" data-fr="star" aria-label="Ключ">${STAR_SVG}</button><button class="adj-ok" data-fr="done" aria-label="Готово">${OK}</button></div>
      <div class="fr-tabs"><button data-frt="flip" class="${flipTab === "flip" ? "on" : ""}">Отразить</button><button data-frt="rot" class="${flipTab === "rot" ? "on" : ""}">Повернуть</button></div>
      ${flipTab === "flip" ? `<div class="fr-two"><button data-fr="fx">${FL}По горизонтали</button><button data-fr="fy"><span style="display:grid;transform:rotate(90deg)">${FL}</span>По вертикали</button></div>`
      : `<div class="fr-q"><button data-fr="r-90">${RL}90°</button><button data-fr="r90">${RR}90°</button><button data-fr="r180">180°</button><button data-fr="r0">0°</button></div>
        <div class="fr-val"><small>Поворот</small><b id="fr-deg"></b></div>
        <div class="fr-rul" id="fr-rul"><div class="fr-strip" id="fr-strip"></div><i></i></div>`}`;
    paint();
  };
  const paint = () => {
    body.querySelector('[data-fr="fx"]')?.classList.toggle("on", !!item.flipX);
    body.querySelector('[data-fr="fy"]')?.classList.toggle("on", !!item.flipY);
    const r = rot(), deg = $("#fr-deg"), strip = $("#fr-strip");
    if (deg) deg.textContent = `${Math.round(r * 10) / 10}°`.replace("-", "−");
    if (strip) { const x = strip.clientWidth / 2 - 1 - r * PX; strip.style.backgroundPosition = `${x}px 8px, ${x}px 14px`; }
    body.querySelector(".mk-star")?.classList.toggle("on", hasBaseKeyAt(item, local(), fps));
  };
  const PX = 4;   // ruler: px per degree; a long line every 15 degrees
  const setRot = (v) => { setProp(item, "rotation", Math.round(v * 10) / 10, local(), fps); paint(); redraw(); };
  const flip = (k) => { item[k] = !item[k]; paint(); draw(); commit(); };   // instant (owner 2026-12-03: no flip animation)

  body.onclick = (e) => {
    const tab = e.target.closest("[data-frt]")?.dataset.frt, a = e.target.closest("[data-fr]")?.dataset.fr;
    if (tab && tab !== flipTab) { ui.buzz(); flipTab = tab; build(); return requestAnimationFrame(() => { const h = sheet.querySelector(".sheet")?.offsetHeight || 300; $("#screen-editor").style.setProperty("--mk-h", `${h}px`); fitStage(); renderTimeline(); }); }
    if (!a) return;
    ui.buzz();
    if (a === "fx" || a === "fy") return flip(a === "fx" ? "flipX" : "flipY");
    if (a === "r-90" || a === "r90") { setRot(rot() + (a === "r90" ? 90 : -90)); return commit(); }
    if (a === "r180") { setRot(rot() + 180); return commit(); }
    if (a === "r0") { setRot(0); return commit(); }
    if (a === "reset") {
      if (flipTab === "flip") { if (item.flipX) flip("flipX"); if (item.flipY) flip("flipY"); }
      else { if (item.kf?.rotation) delete item.kf.rotation; if (item.bk?.rotation) delete item.bk.rotation; item.rotation = 0; paint(); redraw(); commit(); }
      return;
    }
    if (a === "star") { toggleKey(item, local(), fps); commit(); paint(); redraw(); updateKfButton(); return; }
    if (a === "done") closePick();
  };
  body.onpointerdown = (e) => {   // the ruler follows the finger 1:1; 0/90/180/270 catch it with a buzz
    const rul = e.target.closest("#fr-rul");
    if (!rul) return;
    rul.setPointerCapture(e.pointerId);
    const x0 = e.clientX, v0 = rot();
    let caught = null;
    rul.onpointermove = (ev) => {
      let v = v0 - (ev.clientX - x0) / PX;
      const near = Math.round(v / 90) * 90;
      if (Math.abs(v - near) < 2.5) { if (caught !== near) { caught = near; if (navigator.vibrate && ui.settings().haptics) navigator.vibrate(8); } v = near; } else caught = null;
      setRot(v);
    };
    rul.onpointerup = rul.onpointercancel = () => { rul.onpointermove = rul.onpointerup = rul.onpointercancel = null; commit(); };
  };
  sheet.classList.add("fx-mode", "vol-mode");
  sheet.classList.remove("mask-mode", "hidden");
  const scr = $("#screen-editor");
  scr.classList.add("mk-mode");
  if (!isClipItem(item)) scr.classList.add("tf-layer");
  build();
  const fitAbove = () => { const h = sheet.querySelector(".sheet")?.offsetHeight || 300; scr.style.setProperty("--mk-h", `${h}px`); fitStage(); renderTimeline(); };
  requestAnimationFrame(() => requestAnimationFrame(fitAbove));
  sheet._target = item;
  sheet._onHide = () => {
    sheet.classList.remove("vol-mode"); openFlipRot._repaint = null; body.onpointerdown = null; commit();
    if (!tfItem) scr.classList.remove("tf-layer"); scr.classList.remove("mk-mode");
    requestAnimationFrame(() => { if (project) { fitStage(); renderTimeline(); } });
  };
  if (!sheet._maskObs) {
    sheet._maskObs = new MutationObserver(() => { if (sheet.classList.contains("hidden")) { sheet._onHide?.(); sheet._onHide = null; } });
    sheet._maskObs.observe(sheet, { attributes: true, attributeFilter: ["class"] });
  }
  openFlipRot._repaint = paint;
}

/* ---------- Громкость (owner 2026-12-03, approved sketch): a window like Маска - the row with its sound wave, volume line
 * and keys stays visible above it; 0-200 %, quick buttons, fade in / fade out of the sound; the star keys it ---------- */
let volItem = null;
function paintVolRow() {
  document.querySelectorAll(".vol-wave").forEach((n) => n.remove());
  const it = volItem;
  if (!it || !project) return;
  const clip = isClipItem(it), bar = document.querySelector(clip ? `.clip[data-id="${it.id}"]` : `.lbar[data-lid="${it.id}"]`);
  if (!bar) return;
  const w = bar.clientWidth, h = bar.clientHeight, len = clip ? clipLength(it) : it.duration;
  if (!w || !h || !len) return;
  const data = it.mediaId ? peaksOf(it.mediaId, () => { if (volItem === it) paintVolRow(); }) : null;
  const src = (loc) => (clip ? it.in + loc : srcTime(it, loc));
  const step = 3, n = Math.max(2, Math.ceil(w / step));
  let wave = "", line = "";
  for (let i = 0; i <= n; i++) {
    const x = Math.min(w, i * step), loc = (x / w) * len, v = soundVol(it, loc, len);
    if (data && i < n) { const a = peakAt(data, src(loc)) * Math.min(1, v) * (h - 6); wave += `M${x + 1} ${(h - a) / 2}v${Math.max(1, a)}`; }
    line += `${i ? "L" : "M"}${x} ${(h - 3 - (v / VOL_MAX) * (h - 6)).toFixed(1)}`;
  }
  bar.insertAdjacentHTML("beforeend", `<svg class="vol-wave" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path class="vw" d="${wave}"/><path class="vl" d="${line}"/></svg>`);
}
function openVolume(item) {
  moreLater("volume", item);
  const sheet = $("#sheet-pick"), body = $("#pick-body"), fps = project.fps;
  const clip = isClipItem(item), len = () => (clip ? clipLength(item) : item.duration), local = () => localOf(item);
  const OK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const vol = () => getProp(item, "volume", local());
  let rafQ = 0;
  const redraw = () => { if (rafQ) return; rafQ = requestAnimationFrame(() => { rafQ = 0; paintVolRow(); renderKeyMarks(); syncLayerVideos(false); }); };
  body.dataset.title = "volume";
  body.innerHTML = `<div class="fx-head"><b>Громкость</b><button class="mk-ib mk-star" data-vk="star" aria-label="Ключ">${STAR_SVG}</button><button class="adj-ok" data-vk="done" aria-label="Готово">${OK}</button></div>
    <div class="vo-val"><b id="vo-pct"></b><small id="vo-db"></small></div>
    <div class="vo-sl"><i class="vo-mid"></i><input type="range" class="range" id="vo-r" min="0" max="${VOL_MAX * 100}" step="1"></div>
    <div class="vo-lab"><span>0</span><span>100%</span><span>${VOL_MAX * 100}%</span></div>
    <div class="vo-ch">${[[0, "Без звука"], [50, "50"], [100, "100"], [150, "150"], [200, "200"]].map(([v, n]) => `<button data-vp="${v}">${n}</button>`).join("")}</div>
    <div class="vo-fd"><label><p>Нарастание<em id="vo-ai"></em></p><input type="range" class="range" id="vo-fi" min="0" max="5" step="0.1"></label>
      <label><p>Затухание<em id="vo-ao"></em></p><input type="range" class="range" id="vo-fo" min="0" max="5" step="0.1"></label></div>`;
  const r = $("#vo-r"), fi = $("#vo-fi"), fo = $("#vo-fo");
  const paint = () => {
    const v = Math.round(vol() * 100), half = Math.max(0.1, Math.min(5, len() / 2));
    r.value = v; r.style.setProperty("--p", `${(v / (VOL_MAX * 100)) * 100}%`);
    $("#vo-pct").textContent = `${v}%`;
    $("#vo-db").textContent = v <= 0 ? "тихо" : `${v >= 100 ? "+" : "−"}${Math.abs(20 * Math.log10(v / 100)).toFixed(1)} дБ`;
    body.querySelectorAll("[data-vp]").forEach((b) => b.classList.toggle("on", Number(b.dataset.vp) === v));
    for (const [el, k, out] of [[fi, "afIn", "#vo-ai"], [fo, "afOut", "#vo-ao"]]) {
      el.max = half; el.value = Math.min(half, item[k] || 0); el.style.setProperty("--p", `${(el.value / half) * 100}%`);
      $(out).textContent = `${Number(el.value).toFixed(1)} с`;
    }
    body.querySelector(".mk-star")?.classList.toggle("on", hasBaseKeyAt(item, local(), fps));
  };
  const setVol = (v) => { setProp(item, "volume", Math.max(0, Math.min(VOL_MAX, v)), local(), fps); paint(); redraw(); };
  r.oninput = () => setVol(Number(r.value) / 100);
  fi.oninput = () => { item.afIn = Number(fi.value); paint(); redraw(); };
  fo.oninput = () => { item.afOut = Number(fo.value); paint(); redraw(); };
  [r, fi, fo].forEach((el) => { el.onchange = () => commit(); });
  body.onclick = (e) => {
    const p = e.target.closest("[data-vp]"), a = e.target.closest("[data-vk]")?.dataset.vk;
    if (p) { ui.buzz(); setVol(Number(p.dataset.vp) / 100); commit(); return; }
    if (a === "star") { ui.buzz(); toggleKey(item, local(), fps); commit(); paint(); redraw(); updateKfButton(); return; }
    if (a === "done") { ui.buzz(); closePick(); }
  };
  sheet.classList.add("fx-mode", "vol-mode");
  sheet.classList.remove("mask-mode", "hidden");
  const scr = $("#screen-editor");
  scr.classList.add("mk-mode");
  if (!clip) scr.classList.add("tf-layer");
  volItem = item;
  const fitAbove = () => { const h = sheet.querySelector(".sheet")?.offsetHeight || 300; scr.style.setProperty("--mk-h", `${h}px`); fitStage(); renderTimeline(); };
  requestAnimationFrame(() => requestAnimationFrame(fitAbove));
  sheet._target = item;
  sheet._onHide = () => {
    volItem = null; sheet.classList.remove("vol-mode"); openVolume._repaint = null; commit();
    if (!tfItem) scr.classList.remove("tf-layer"); scr.classList.remove("mk-mode");
    requestAnimationFrame(() => { if (project) { fitStage(); renderTimeline(); } });
  };
  if (!sheet._maskObs) {   // closed any other way (tap beside, back)
    sheet._maskObs = new MutationObserver(() => { if (sheet.classList.contains("hidden")) { sheet._onHide?.(); sheet._onHide = null; } });
    sheet._maskObs.observe(sheet, { attributes: true, attributeFilter: ["class"] });
  }
  openVolume._repaint = paint;   // the line moved (seek, key jump): the numbers follow
  paint();
}

function openSlider(title, sliders, onClose) {
  $("#sheet-slider").classList.remove("adj-mode");
  $("#ss-body").onclick = null;
  $("#ss-title").textContent = title;
  const body = $("#ss-body");
  body.innerHTML = sliders.map((s, k) => `<div class="slider-block"><div class="slider-head"><span>${s.label}</span><b id="ss-v${k}"></b></div>
    <input type="range" class="range" id="ss-r${k}" min="${s.min}" max="${s.max}" step="${s.step}"></div>`).join("");
  const paint = () => sliders.forEach((s, k) => {
    const r = $(`#ss-r${k}`);
    r.value = s.value;
    r.style.setProperty("--p", `${((s.value - s.min) / (s.max - s.min || 1)) * 100}%`);
    $(`#ss-v${k}`).textContent = s.fmt(Number(s.value));
  });
  sliders.forEach((s, k) => {
    $(`#ss-r${k}`).oninput = (e) => {
      const v = Number(e.target.value);
      s.value = v;
      s.set(v, sliders); // a setter may clamp s.value (trim keeps start < end)
      paint();
      updateClock(false);
      s.preview?.();
    };
  });
  paint();
  const sheet = $("#sheet-slider");
  sheet.classList.remove("hidden");
  sheet._onClose?.();   // a slider window opened over another one: keep the first one's changes (bug hunt #13)
  sheet._onClose = () => { commit(); onClose?.(); };
}

export function closeSliderSheet() {
  const sheet = $("#sheet-slider");
  if (sheet.classList.contains("hidden")) return;
  sheet.classList.add("hidden");
  sheet._onClose?.();
  sheet._onClose = null;
}

/* ---------- project settings while editing ---------- */
function openProjectSheet() {
  pause();
  mountProjectForm($("#ps-form"), {
    get: () => project,
    set: (patch, live) => {
      Object.assign(project, patch);
      const { width, height } = ui.frameSize(project.aspect, project.quality);
      project.width = width;
      project.height = height;
      if (live) { ui.save(project); return draw(); }
      commit();
      refreshHeader();
      fitStage();
    },
    frameSize: ui.frameSize,
    buzz: ui.buzz,
  });
  $("#sheet-project").classList.remove("hidden");
}

/* ---------- free drawing ---------- */
let drawing = false;
const drawState = { strokes: [], color: "#ff1f3d", size: 8, tool: "brush" };
const DRAW_COLORS = ["#ff1f3d", "#ffffff", "#000000", "#ffe600", "#ff7a00", "#00ff66", "#00e5ff", "#2f6bff", "#b026ff", "#ff2bd6", "#9a9aa8", "#7a0014", "#ffd1d8"];

function setupDrawing() {
  const dc = $("#draw-canvas");
  let cur = null;
  const norm = (e) => { const r = dc.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  dc.addEventListener("pointerdown", (e) => {
    if (!drawing) return;
    dc.setPointerCapture(e.pointerId);
    cur = { tool: drawState.tool, color: drawState.color, size: drawState.size, pts: [norm(e)] };
    drawState.strokes.push(cur);
    paintStrokes(dc, dc.width, dc.height);
  });
  dc.addEventListener("pointermove", (e) => {
    if (!cur) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) cur.pts.push(norm(ev));
    paintStrokes(dc, dc.width, dc.height);
  });
  const end = () => { cur = null; };
  dc.addEventListener("pointerup", end);
  dc.addEventListener("pointercancel", end);

  $("#draw-size").addEventListener("input", (e) => { drawState.size = Number(e.target.value); paintDrawUi(); });
  $("#draw-ui").addEventListener("click", (e) => {
    const b = e.target.closest("[data-draw]");
    const col = e.target.closest("[data-dcolor]");
    if (col) { ui.buzz(); drawState.color = col.dataset.dcolor; if (drawState.tool === "eraser") drawState.tool = "brush"; return paintDrawUi(); }
    if (!b) return;
    ui.buzz();
    const v = b.dataset.draw;
    if (v === "cancel") return stopDrawing(false);
    if (v === "done") return stopDrawing(true);
    if (v === "undo") { drawState.strokes.pop(); return paintStrokes(dc, dc.width, dc.height); }
    drawState.tool = v;
    paintDrawUi();
  });
}

function paintDrawUi() {
  $("#draw-colors").innerHTML = DRAW_COLORS.map((c) => `<button data-dcolor="${c}" class="${c === drawState.color && drawState.tool !== "eraser" ? "on" : ""}" style="background:${c}" aria-label="${c}"></button>`).join("")
    + `<label title="Свой цвет"><input type="color" id="draw-own" value="${drawState.color}"></label>`;
  $("#draw-own").oninput = (e) => { drawState.color = e.target.value; if (drawState.tool === "eraser") drawState.tool = "brush"; };
  document.querySelectorAll(".draw-tools [data-draw]").forEach((b) => b.classList.toggle("on", b.dataset.draw === drawState.tool));
  $("#draw-size").value = drawState.size;
  $("#draw-size").style.setProperty("--p", `${((drawState.size - 1) / 59) * 100}%`);
  $("#draw-size-v").textContent = drawState.size;
  $("#draw-dot").style.setProperty("--d", `${Math.max(3, drawState.size / 2)}px`);
  $("#draw-dot").style.setProperty("--c", drawState.tool === "eraser" ? "#666" : drawState.color);
}

/** Draws all strokes into canvas `c` of size W×H (points are stored as fractions, so any size works). */
function paintStrokes(c, W, H) {
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, W, H);
  for (const s of drawState.strokes) {
    const lw = (s.size * W) / 540;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalCompositeOperation = s.tool === "eraser" ? "destination-out" : "source-over";
    const path = new Path2D();
    s.pts.forEach(([x, y], i) => (i ? path.lineTo(x * W, y * H) : path.moveTo(x * W, y * H)));
    if (s.pts.length === 1) path.lineTo(s.pts[0][0] * W + 0.1, s.pts[0][1] * H);
    if (s.tool === "neon") {
      ctx.shadowColor = s.color; ctx.shadowBlur = lw * 2.5;
      ctx.strokeStyle = s.color; ctx.lineWidth = lw; ctx.stroke(path);
      ctx.shadowBlur = 0; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = lw * 0.35; ctx.stroke(path);
    } else {
      ctx.strokeStyle = s.tool === "eraser" ? "#000" : s.color; ctx.lineWidth = lw; ctx.stroke(path);
    }
    ctx.restore();
  }
}

function startDrawing() {
  pause();
  select(null);
  drawing = true;
  drawState.strokes = [];
  const dc = $("#draw-canvas");
  dc.width = canvas().width;
  dc.height = canvas().height;
  dc.classList.remove("hidden");
  $("#draw-ui").classList.remove("hidden");
  $("#screen-editor").classList.add("screen-editor-drawing");
  paintDrawUi();
  paintStrokes(dc, dc.width, dc.height);
}

async function stopDrawing(keep) {
  drawing = false;
  $("#draw-canvas").classList.add("hidden");
  $("#draw-ui").classList.add("hidden");
  $("#screen-editor").classList.remove("screen-editor-drawing");
  if (!keep || !drawState.strokes.length) return;
  const W = project.width, H = project.height;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  paintStrokes(out, W, H);
  const blob = await new Promise((r) => out.toBlob(r, "image/png"));
  const mediaId = ui.uid();
  await putDrawing(mediaId, blob);
  const th = document.createElement("canvas");
  th.width = 60; th.height = Math.round((60 * H) / W);
  const tctx = th.getContext("2d");
  tctx.fillStyle = "#1c1c25"; tctx.fillRect(0, 0, th.width, th.height);
  tctx.drawImage(out, 0, 0, th.width, th.height);
  addLayer({ type: "media", kind: "image", drawing: true, mediaId, name: "Рисунок", w: W, h: H, thumb: th.toDataURL("image/jpeg", 0.7),
    srcDuration: 0, in: 0, duration: 3, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 });
  ui.toast("Рисунок добавлен");
}

/** Android back inside the editor: closes the drawing or the + panel first. Returns true when handled. */
export function editorBack() {
  if (drawing) { stopDrawing(false); return true; }
  if (closeMediaPreview()) return true;
  if (closeGalleryFull()) return true;
  if (closeEaseSheet()) return true;
  if (closeCurves()) return true;
  if (closeTransform()) return true;
  if (!$("#add-panel").classList.contains("hidden")) { closeAddPanel(); return true; }
  return false;
}

/** Big diamonds on the selected item's row, one per keyframe; drag along time, tap = jump (like Alight Motion). */
function renderKeyMarks() {
  document.querySelectorAll(".kf-mark, .kf-clip").forEach((m) => m.remove());
  const item = getLayer() || getClip();
  if (!item?.kf && !item?.bk) return;
  const bar = isClipItem(item) ? document.querySelector(`#track .clip[data-id="${item.id}"]`) : document.querySelector(`.lbar[data-lid="${item.id}"]`);
  if (!bar) return;
  const local = localOf(item), eps = 0.5 / project.fps;
  const len = isClipItem(item) ? clipLength(item) : item.duration;
  const box = document.createElement("div");   // clips the diamonds to the bar (the trim caps stay outside)
  box.className = "kf-clip";
  bar.appendChild(box);
  for (const { t: k, star } of markTimes(item)) {
    if (k < -eps || k > len + eps) continue;   // cut off by trimming: hidden (owner, like Alight Motion)
    const m = document.createElement("i");
    m.className = `kf-mark${star ? " kf-star" : ""}${keyNear(k, local, project.fps) ? " on" : ""}`;
    m.dataset.kt = k;
    if (star) m.dataset.star = "1";
    m.style.left = `${keyX(k)}px`;
    box.appendChild(m);
  }
}

/* ---------- rows: drag the selected bar along time, ≡ moves a row up/down (correction 6, like Alight Motion) ---------- */
let rowDrag = null;
function setupRowDrag() {
  const sc = $("#tl-scroll");
  sc.addEventListener("pointerdown", (e) => {
    if (!project || e.target.closest("[data-trim], .kf-mark")) return;
    const grip = e.target.closest("[data-grip]");
    const bar = e.target.closest(".lbar.sel");
    if (!grip && !bar) return;
    const l = project.layers.find((x) => x.id === (grip ? grip.dataset.grip : bar.dataset.lid));
    if (!l) return;
    if (grip) e.preventDefault();   // no pause on touch: only when the bar is really moved (owner)
    rowDrag = { kind: grip ? "order" : "time", l, id: e.pointerId, x: e.clientX, y: e.clientY, start0: l.start,
      index0: project.layers.indexOf(l), moved: false, armed: !!grip };
    // the bar itself (owner): a swipe scrolls the timeline like anywhere else; hold it a moment (0.28 s) to move it
    if (!grip) rowDrag.timer = setTimeout(() => {
      if (!rowDrag || rowDrag.l !== l) return;
      rowDrag.armed = true;
      if (navigator.vibrate && ui.settings().haptics) navigator.vibrate(10);
      document.querySelector(`.lbar[data-lid="${l.id}"]`)?.classList.add("held");
    }, 280);
  }, true);
  // once the bar is held, the finger moves it and the timeline must not scroll under it
  sc.addEventListener("touchmove", (e) => { if (rowDrag?.armed || keyDrag) e.preventDefault(); }, { passive: false });   // a held key too
  const move = (e) => {
    if (!rowDrag || e.pointerId !== rowDrag.id) return;
    const dx = e.clientX - rowDrag.x, dy = e.clientY - rowDrag.y;
    if (!rowDrag.moved && Math.hypot(dx, dy) < 7) return;
    if (!rowDrag.armed) { clearTimeout(rowDrag.timer); rowDrag = null; return; }   // moved before the hold: it is a scroll
    // the bar itself: sideways = time, up/down = another row (like Alight Motion); decided by the first move
    if (!rowDrag.moved && rowDrag.kind === "time" && Math.abs(dy) > Math.abs(dx) * 1.3) rowDrag.kind = "order";
    if (!rowDrag.moved && playing) pause();
    rowDrag.moved = true;
    e.preventDefault();
    const { l } = rowDrag;
    if (rowDrag.kind === "time") {
      let st = Math.max(0, rowDrag.start0 + dx / pxPerSec);
      // snap to 0, the line and the ends of other rows (8 px)
      const snaps = [0, t, ...project.layers.filter((x) => x !== l).flatMap((x) => [x.start, x.start + x.duration]), ...projectBeats(project.layers)];   // pieces stick to beat marks too
      for (const sp of snaps) {
        if (Math.abs(st - sp) * pxPerSec < 8) { st = sp; break; }
        if (Math.abs(st + l.duration - sp) * pxPerSec < 8) { st = sp - l.duration; break; }
      }
      l.start = Math.max(0, Math.round(st * project.fps) / project.fps);
      const info = $("#kd-info");
      info.innerHTML = `<span><small>Начало</small> ${fmtTime(l.start, project.fps)}</span><span><small>Конец</small> ${fmtTime(l.start + l.duration, project.fps)}</span>`;
      info.classList.remove("hidden");
      document.querySelector(`.lbar[data-lid="${l.id}"]`)?.classList.add("moving");
      updateBarGeom(l);
    } else {
      // rows are shown top = last; moving the finger down moves the row down (towards the bottom of the stack)
      const n = project.layers.length;
      const disp0 = n - 1 - rowDrag.index0;
      const disp = Math.max(0, Math.min(n - 1, disp0 + Math.round(dy / 30)));
      const to = n - 1 - disp, from = project.layers.indexOf(l);
      if (to !== from) {
        const before = new Map([...document.querySelectorAll(".lrow[data-row]")].map((r) => [r.dataset.row, r.getBoundingClientRect().top]));
        delete l.lane;   // dragged up/down: the piece leaves the shared line
        project.layers.splice(from, 1);
        project.layers.splice(to, 0, l);
        if (navigator.vibrate && ui.settings().haptics) navigator.vibrate(4);
        renderTimeline(); draw();
        document.querySelectorAll(".lrow[data-row]").forEach((r) => {   // rows glide to their new place
          const dy = (before.get(r.dataset.row) ?? 0) - r.getBoundingClientRect().top;
          if (!dy || r.dataset.row === l.id) return;
          r.style.transition = "none"; r.style.transform = `translateY(${dy}px)`;
          requestAnimationFrame(() => { r.style.transition = "transform .2s cubic-bezier(.2,.9,.3,1)"; r.style.transform = ""; });
        });
      }
      rowEl(l)?.classList.add("lifting");
    }
  };
  const end = (e) => {
    if (!rowDrag || e.pointerId !== rowDrag.id) return;
    const moved = rowDrag.moved;
    clearTimeout(rowDrag.timer);
    document.querySelectorAll(".lbar.held").forEach((b) => b.classList.remove("held"));
    rowDrag = null;
    $("#kd-info").classList.add("hidden");
    if (moved) { trimEndAt = Date.now(); ui.buzz(); commit(); draw(); }
  };
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

/** Diamond position on the bar: keys on the very edges are pushed inside so they never stick out (owner). */
const keyX = (k) => k * pxPerSec;   // real place; the bar's edge cuts the diamond like Alight Motion

/** Key times shown on the row: on the transform screen only the open section's (Сдвиг / Поворот / ...), like Alight Motion. */
function sectionKeyTimes(item) {
  if (tfItem === item) {
    const props = toolKeys(tfTool), out = [];
    for (const p of props) for (const k of item.kf?.[p] || []) if (!out.some((x) => Math.abs(x - k.t) < 0.5 / project.fps)) out.push(k.t);
    return out.sort((a, b) => a - b);
  }
  return keyTimes(item, project.fps);
}

let keyDrag = null;
const STAR_D = "M12.0 2.0 13.2 9.2 16.4 7.6 14.8 10.8 22.0 12.0 14.8 13.2 16.4 16.4 13.2 14.8 12.0 22.0 10.8 14.8 7.6 16.4 9.2 13.2 2.0 12.0 9.2 10.8 7.6 7.6 10.8 9.2z";
function setupKeyDrag() {
  const sc = $("#tl-scroll");
  sc.addEventListener("pointerdown", (e) => {
    if (!project || e.target.closest("[data-trim]")) return;
    let m = e.target.closest(".kf-mark");
    const row = e.target.closest(".lrow");
    if (!m && (e.target.closest(".lbar.sel") || row?.querySelector(".lbar.sel"))) {   // a finger is wide: the nearest key within 12 px (24 grabbed keys when the owner only wanted to scroll and jumped the line back)
      let best = 12;
      document.querySelectorAll(".lbar.sel .kf-mark").forEach((k) => {
        const r = k.getBoundingClientRect(), dist = Math.abs(r.left + r.width / 2 - e.clientX);
        if (dist < best) { best = dist; m = k; }
      });
    }
    if (!m) return;
    const it = getLayer() || getClip();
    if (!it?.kf && !it?.bk) return;
    e.preventDefault(); e.stopImmediatePropagation();   // the bar must not move together with the key
    m.classList.add("grab");
    m.closest(".lbar")?.classList.add("keygrab");   // the held key is never cut by the bar's edge
    if (navigator.vibrate && ui.settings().haptics) navigator.vibrate(8);
    pause();
    m.setPointerCapture?.(e.pointerId);
    const ghost = document.createElement("i");   // hollow mark stays where the key was taken from (owner)
    const isStar = !!m.dataset.star;   // a star key leaves a hollow STAR, not a diamond (owner 2026-12-05)
    ghost.className = isStar ? "kf-ghost kf-ghost-star" : "kf-ghost"; ghost.style.left = m.style.left;
    if (isStar) ghost.innerHTML = `<svg viewBox="0 0 24 24"><path d="${STAR_D}"/></svg>`;
    m.parentElement.appendChild(ghost);
    keyDrag = { line: t, m, it, ghost, star: isStar, id: e.pointerId, x: e.clientX, lastX: e.clientX, y: e.clientY, pos: Number(m.dataset.kt), t0: Number(m.dataset.kt), moved: false };
  }, true);
  sc.addEventListener("pointermove", (e) => {
    if (!keyDrag || e.pointerId !== keyDrag.id) return;
    e.preventDefault();
    const dx = e.clientX - keyDrag.x;
    if (!keyDrag.moved && Math.abs(dx) < 4) return;
    if (!keyDrag.moved) keyDrag.lastX = e.clientX;   // starts from where it is: no jump after the dead zone
    keyDrag.moved = true;
    const len = isClipItem(keyDrag.it) ? clipLength(keyDrag.it) : keyDrag.it.duration;
    const step = 1 / project.fps;
    // precise mode: finger moved up away from the row = the key goes 5× slower (owner)
    const fine = keyDrag.y - e.clientY > 44;
    if (fine !== !!keyDrag.fine) { keyDrag.fine = fine; if (navigator.vibrate && ui.settings().haptics) navigator.vibrate(6); }
    keyDrag.pos = Math.max(0, Math.min(len, keyDrag.pos + ((e.clientX - keyDrag.lastX) / pxPerSec) * (fine ? 0.2 : 1)));
    keyDrag.lastX = e.clientX;
    const raw = Math.max(0, Math.min(len, keyDrag.pos + (keyDrag.scrolled || 0)));
    let nt = Math.round(raw / step) * step;
    let shown = raw;   // track phase is 1:1 with the finger (Emil's gestures rule); the frame grid applies on release
    const startT = t - localOf(keyDrag.it);
    const others = sectionKeyTimes(keyDrag.it).filter((k) => Math.abs(k - keyDrag.t0) > 1e-6);
    keyDrag.snap = null;
    for (const p of [t - startT, ...others]) if (Math.abs(raw - p) * pxPerSec < 8) { if (keyDrag.lastSnap !== p && navigator.vibrate && ui.settings().haptics) navigator.vibrate(5); keyDrag.snap = p; nt = p; shown = p; break; }
    keyDrag.lastSnap = keyDrag.snap;
    const W = sc.clientWidth, er = sc.getBoundingClientRect();   // near an edge the timeline scrolls by itself
    keyDrag.edge = e.clientX < er.left + 36 ? -1 : e.clientX > er.left + W - 36 ? 1 : 0;
    if (keyDrag.edge && !keyDrag.auto) {
      const tickScroll = () => {
        if (!keyDrag?.edge) { if (keyDrag) keyDrag.auto = 0; return; }
        sc.scrollLeft += keyDrag.edge * 5; keyDrag.scrolled = (keyDrag.scrolled || 0) + (keyDrag.edge * 5) / pxPerSec;
        keyDrag.auto = requestAnimationFrame(tickScroll);
      };
      keyDrag.auto = requestAnimationFrame(tickScroll);
    }
    keyDrag.nt = nt;
    keyDrag.m.classList.add("drag");
    keyDrag.m.style.left = `${keyX(shown)}px`;
    keyDrag.m.classList.toggle("fine", fine);
    const fl = $("#kd-float"), tr = $(".timeline").getBoundingClientRect();   // big diamond rides on the ruler (Alight)
    fl.classList.toggle("star", !!keyDrag.star);
    fl.style.left = `${Math.max(14, Math.min(tr.width - 14, e.clientX - tr.left))}px`;
    $("#screen-editor").classList.add("keydrag");
    fl.classList.remove("hidden");
    const d = nt - keyDrag.t0, info = $("#kd-info");
    info.innerHTML = `<span><svg viewBox="0 0 24 24" class="kd-dia"><path d="${keyDrag.star ? STAR_D : "M12 3.5 20.5 12 12 20.5 3.5 12z"}"/></svg> ${fmtTime(nt, project.fps)} <small>(${Math.round((nt / (len || 1)) * 1000) / 10}%)</small></span><span><svg viewBox="0 0 24 24" class="kd-dia"><path d="M4 8h15l-3-3M20 16H5l3 3"/></svg> ${d >= 0 ? "+" : "−"}${fmtTime(Math.abs(d), project.fps)}</span>${fine ? '<span class="kd-fine">Точно ×0.2</span>' : ""}`;
    info.classList.remove("hidden");
  }, { capture: true, passive: false });
  const end = (e) => {
    if (!keyDrag || e.pointerId !== keyDrag.id) return;
    const { it, t0, nt, moved, m: km, ghost, star, line: t0Line } = keyDrag;
    cancelAnimationFrame(keyDrag.auto || 0);
    if (ghost) { ghost.classList.add("gone"); setTimeout(() => ghost.remove(), 200); }
    km?.classList.remove("grab", "drag", "fine");
    km?.closest(".lbar")?.classList.remove("keygrab");
    if (km && nt !== undefined) {   // release: a short glide onto the frame (a transition, never a keyframe animation)
      km.style.transition = "left .12s cubic-bezier(.2,.9,.3,1)"; km.style.left = `${keyX(nt)}px`;
    }
    keyDrag = null;
    $("#kd-info").classList.add("hidden");
    $("#kd-float").classList.add("hidden");
    $("#screen-editor").classList.remove("keydrag");
    trimEndAt = Date.now();
    const start = t - localOf(it);
    if (!moved || nt === undefined) { ui.buzz(); return seek(start + t0); }
    const eps = 0.5 / project.fps;
    const lists = star ? Object.values(it.bk || {})   // (was m.dataset.star: m is not defined here -> threw, the key never moved, owner's bug 2026-12-05)   // a star moves the star key in every section
      : tfItem === it ? toolKeys(tfTool).map((p) => it.kf?.[p]).filter(Boolean) : Object.values(it.kf || {});
    for (const list of lists) {
      const k = list.find((x) => Math.abs(x.t - t0) < eps);
      if (!k) continue;
      if (list.some((x) => x !== k && Math.abs(x.t - nt) < eps)) continue;   // another key already there
      k.t = nt;
      list.sort((a, b) => a.t - b.t);
    }
    ui.buzz();
    commit(); draw();
    seek(t0Line ?? t);   // owner 2026-12-05: the line stays where it was, it never follows the dragged key
  };
  sc.addEventListener("pointerup", end, true);
  sc.addEventListener("pointercancel", end, true);
}


/* ---------- Реверс (owner 2026-12-03): centred window like CapCut, «Скрыть» lets him keep editing, ring on the bar ---------- */
let revJob = null;   // { lid, src, from, to, pct, cancelled, hidden }
const REV_C = 2 * Math.PI * 26, REV_C2 = 2 * Math.PI * 9;
const revBadge = () => `<i class="rev-badge"><svg viewBox="0 0 22 22"><circle cx="11" cy="11" r="9" class="rb-bg"/><circle cx="11" cy="11" r="9" class="rb-fg"
  stroke-dasharray="${REV_C2}" stroke-dashoffset="${REV_C2 * (1 - (revJob?.pct || 0))}"/></svg><b>${Math.round((revJob?.pct || 0) * 100)}%</b></i>`;
function paintRev() {
  if (!revJob) return;
  const p = revJob.pct || 0;
  $("#rev-pct").textContent = `${Math.round(p * 100)}%`;
  $("#rev-arc").style.strokeDashoffset = REV_C * (1 - p);
  const b = document.querySelector(`.lbar[data-lid="${revJob.lid}"] .rev-badge`);
  if (b) { b.querySelector("b").textContent = `${Math.round(p * 100)}%`; b.querySelector(".rb-fg").style.strokeDashoffset = REV_C2 * (1 - p); }
}
function showRevCard() {
  revJob.hidden = false;
  $("#rev-card").classList.remove("hidden");
  paintRev(); renderTimeline();
}
function hideRevCard() {
  if (!revJob) return $("#rev-card").classList.add("hidden");
  revJob.hidden = true;
  $("#rev-card").classList.add("hidden");
  renderTimeline(); paintRev();
  ui.toast("Реверс идёт в фоне — работай дальше");
}
function initRevCard() {
  if (initRevCard.done) return;
  initRevCard.done = true;
  $("#rev-hide").addEventListener("click", () => { ui.buzz(); hideRevCard(); });
  $("#rev-cancel").addEventListener("click", () => {
    ui.buzz();
    if (revJob) revJob.cancelled = true;
    revJob = null;
    $("#rev-card").classList.add("hidden");
    renderTimeline();
    ui.toast("Реверс отменён");
  });
}
/** The used source piece of a row: [in, end] in seconds of its file. */
const usedPiece = (l) => { const a = l.in || 0; return [a, srcTime(l, l.duration)]; };
function refreshLayerMedia(l) {
  const old = layerEls.get(l.id);
  if (old?.tagName === "VIDEO") { old.pause(); old.removeAttribute("src"); old.load(); }
  layerEls.delete(l.id);
}
/** Puts the reversed copy `id` (covering source [from, to] of l.mediaId backwards) on the row, keeping the same piece. */
function applyReverse(l, id, info, from, to) {
  const [a, b] = usedPiece(l);
  l.rev = { mediaId: l.mediaId, from, to, thumb: l.thumb, srcDuration: l.srcDuration, hasAudio: l.hasAudio };
  l.revCache = { src: l.mediaId, id, from, to, thumb: info.thumb, srcDuration: info.srcDuration, hasAudio: info.hasAudio };
  Object.assign(l, { mediaId: id, thumb: info.thumb || l.thumb, srcDuration: info.srcDuration, hasAudio: !!(info.hasAudio && l.hasAudio) });
  l.in = Math.max(0, Math.min(info.srcDuration - (b - a), to - b));
  refreshLayerMedia(l);
  commit(); select({ type: "layer", id: l.id }); draw();
}
function unReverse(l) {
  const r = l.rev, [a, b] = usedPiece(l);
  l.revCache = { src: r.mediaId, id: l.mediaId, from: r.from, to: r.to, thumb: l.thumb, srcDuration: l.srcDuration, hasAudio: l.hasAudio };
  Object.assign(l, { mediaId: r.mediaId, thumb: r.thumb, srcDuration: r.srcDuration, hasAudio: r.hasAudio });
  l.in = Math.max(0, r.to - b);   // reversed second x = source second (to - x)
  delete l.rev;
  refreshLayerMedia(l);
  commit(); select({ type: "layer", id: l.id }); draw();
  ui.toast("Реверс снят");
}
async function reverseTool(l) {
  initRevCard();
  if (l.type !== "media" || l.kind !== "video") return ui.toast("Реверс — только для видео");
  if (revJob) {
    if (revJob.lid === l.id) return showRevCard();
    return ui.toast("Подожди: идёт реверс другого клипа");
  }
  pause();
  if (l.rev) return unReverse(l);
  if (l.freeze) return ui.toast("Сначала убери стоп-кадр");
  const [from, to] = usedPiece(l);
  const c = l.revCache;   // same piece reversed before (or a copy/split of it): instant, nothing is computed again
  if (c && c.src === l.mediaId && from >= c.from - 1e-3 && to <= c.to + 1e-3) {
    applyReverse(l, c.id, c, c.from, c.to);
    return ui.toast("Реверс готов · ещё раз = вернуть");
  }
  const job = revJob = { lid: l.id, src: l.mediaId, from, to, pct: 0, cancelled: false, hidden: false };
  $("#rev-info").textContent = `Кусок ${(to - from).toFixed(1)} с${l.hasAudio ? " · звук тоже задом наперёд" : ""}`;
  showRevCard();
  const t0 = performance.now();
  try {
    const maxSide = Math.max(project.width || 1280, project.height || 1280);
    let lastPaint = 0;
    const res = await reverseMedia(l.mediaId, from, to, { maxSide, job, onProgress: (p) => {
      job.pct = p;
      const now = performance.now();
      if (revJob === job && now - lastPaint > 120) { lastPaint = now; paintRev(); }
    } });
    if (job.cancelled || revJob !== job) return;
    const id = ui.uid();
    const info = await importFile(new File([res.blob], "reverse.mp4", { type: "video/mp4" }), id);
    if (job.cancelled || revJob !== job) return;
    revJob = null;
    $("#rev-card").classList.add("hidden");
    console.info(`reverse: ${res.frames} frames ${res.width}x${res.height}@${res.fps} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    const now = project?.layers.find((x) => x.id === job.lid);
    const [a, b] = now ? usedPiece(now) : [0, 0];
    if (!now || now.rev || now.mediaId !== job.src || a < from - 1e-3 || b > to + 1e-3) { renderTimeline(); return ui.toast("Клип изменился — реверс не применён"); }
    applyReverse(now, id, info, from, to);
    ui.toast(`Реверс готов за ${((performance.now() - t0) / 1000).toFixed(1)} с · ещё раз = вернуть`);
  } catch (err) {
    if (revJob === job) { revJob = null; $("#rev-card").classList.add("hidden"); }
    if (err?.message !== "cancel" && !job.cancelled) { console.error(err); ui.toast(`Реверс не получился: ${err.message || err}`); }
    if (project) renderTimeline();
  }
}

/* ---------- Моушн-блюр window (owner 2026-12-03): what smears (keys / speed / inside the video - later), Сила on the star,
   Затвор with quick 90/120/180/270/360, Сдвиг back/centre/forward, Качество (copies). Compact rows like Граница. ---------- */
/* presets (Google's review the owner forwarded 2026-12-04): built-in + own ones kept on the phone (numbers only, no text) */
const MB_KEYS = ["amt", "shutter", "phase", "q", "thr", "rgb", "edge"];
const MB_DEF = { amt: 100, shutter: 120, phase: "center", q: "auto", thr: 0, rgb: 0, edge: "clamp" };
const MB_PRESETS = [["Лёгкий", { amt: 60, shutter: 90, thr: 20 }], ["Кино 180°", { amt: 100, shutter: 180 }],
  ["Экшн", { amt: 100, shutter: 300, phase: "fwd", thr: 35 }], ["Удар RGB", { amt: 100, shutter: 360, rgb: 45, thr: 40 }]];
function mbOwn() {   // strict: only known keys with numbers / known words survive (presets are data, never code)
  let raw; try { raw = JSON.parse(localStorage.getItem("eframe.mbPresets") || "[]"); } catch { raw = []; }
  const num = (v, a, b, d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
  return (Array.isArray(raw) ? raw : []).slice(0, 6).map((p) => ({ amt: num(p?.amt, 0, 100, 100), shutter: num(p?.shutter, 0, 360, 120),
    phase: ["back", "center", "fwd"].includes(p?.phase) ? p.phase : "center", q: ["auto", "4", "8", "16"].includes(String(p?.q)) ? String(p.q) : "auto",
    thr: num(p?.thr, 0, 100, 0), rgb: num(p?.rgb, 0, 100, 0), edge: p?.edge === "mirror" ? "mirror" : "clamp" }));
}
/* ---------- Эффект-слой window (owner 2026-12-04: easy on top - templates + 3 main sliders; full control under «Ещё»).
   Every slider writes "fx.<p>" through setProp, so the star keys it and the curves work like everywhere else. ---------- */
let fxAdv = false;
function fxThumbBase(l) {   // the frame under the effect, without it
  const was = l.hidden; l.hidden = true; draw(); l.hidden = was;
  const c = $("#stage canvas") || document.querySelector(".stage-wrap canvas");
  const tw = 160, th = Math.max(1, Math.round(tw * project.height / project.width));
  const b = document.createElement("canvas"); b.width = tw; b.height = th;
  if (c) b.getContext("2d").drawImage(c, 0, 0, tw, th);
  draw();
  return b;
}
function openFxWin(l) {
  const K = FX_KINDS[l.fx?.kind]; if (!K) return;
  const local = () => localOf(l), fps = project.fps;
  const val = (k) => getProp(l, "fx." + k, local());
  const P = Object.fromEntries(K.params.map((x) => [x[0], x]));
  const stepOf = (k) => (k === "n" ? 1 : P[k][3] - P[k][2] <= 3 ? 0.05 : P[k][3] - P[k][2] <= 12 ? 0.1 : 1);
  const perOf = (k) => Math.max(3, Math.min(14, 560 / ((P[k][3] - P[k][2]) / stepOf(k))));
  const fmt = (k) => { const v = val(k), st = stepOf(k); return `${st < 1 ? v.toFixed(st < 0.1 ? 2 : 1).replace(".", ",") : Math.round(v)}${P[k][5]}`; };
  let pick = K.params[0][0];
  const base = fxThumbBase(l);
  const thumb = (pr) => {
    const c = document.createElement("canvas"); c.width = base.width; c.height = base.height;
    const x = c.getContext("2d"); x.drawImage(base, 0, 0);
    const p = { ...fxDefaults(l.fx.kind), ...pr[2] };
    applyFx(x, { fx: { kind: l.fx.kind, ...pr[2] } }, l.fx.kind === "shake" ? 0.05 : l.fx.kind === "panels" ? 3 : 0.2, (k) => p[k], fps, project.background, false);
    return c.toDataURL("image/jpeg", 0.7);
  };
  const imgs = K.presets.map(thumb);
  const main = K.params.filter((x) => x[6]), rest = K.params.filter((x) => !x[6]);
  const chip = (x) => `<button data-fxp="${x[0]}">${x[1]}<b></b></button>`;
  openMkWindow(l, {
    title: K.name,
    html: `<div class="mw-body fxw">
      <div class="bfx-tiles fx-tiles">${K.presets.map((pr, i) => `<button data-fxpre="${pr[0]}"><img src="${imgs[i]}" alt=""><span>${escapeHtml(pr[1])}</span></button>`).join("")}</div>
      <div class="mk-chips fx-main">${main.map(chip).join("")}</div>
      <div class="mk-dialbox"><div class="mk-dial" id="fx-dial"><div class="mk-strip" id="fx-strip"></div></div><i class="mk-needle"></i></div>
      ${rest.length ? `<button class="fx-more" data-fxmore="1"><span>${fxAdv ? "Скрыть" : "Ещё настройки"}</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="fx-adv ${fxAdv ? "" : "hidden"}">${rest.map(chip).join("")}</div>` : ""}
      <p class="mk-hint" id="fx-hint"></p></div>`,
    paint: (body) => {
      body.querySelectorAll("[data-fxpre]").forEach((b) => b.classList.toggle("on", b.dataset.fxpre === l.fx.preset));
      body.querySelectorAll("[data-fxp]").forEach((b) => { b.classList.toggle("on", b.dataset.fxp === pick); b.querySelector("b").textContent = fmt(b.dataset.fxp); });
      body.querySelector(".fx-more")?.classList.toggle("open", fxAdv);
      const dial = body.querySelector("#fx-dial"), strip = body.querySelector("#fx-strip");
      const [, , mn, mx] = P[pick], st = stepOf(pick), per = perOf(pick), w = ((mx - mn) / st) * per;
      if (strip.dataset.k !== pick) {
        strip.dataset.k = pick;
        const cw = dial.clientWidth || 360; strip.style.width = `${cw + w}px`;
        const n = Math.round((mx - mn) / st), every = Math.max(1, Math.round(n / 40)), long = every * 5;
        let html = "";
        for (let i = 0; i <= n; i += every) html += `<i style="left:${cw / 2 + i * per}px" class="${i % long === 0 ? "l" : ""}"></i>`;
        strip.innerHTML = html;
      }
      const want = ((Math.min(mx, Math.max(mn, val(pick))) - mn) / st) * per;
      if (!dial._touch && Math.abs(dial.scrollLeft - want) > 1) { dial._prog = true; dial.scrollLeft = want; }
      const pr = K.presets.find((x) => x[0] === l.fx.preset);
      body.querySelector("#fx-hint").textContent = pr ? pr[3] : "Свои настройки. Звезда ставит ключ на все ползунки.";
    },
    click: (e) => {
      const pre = e.target.closest("[data-fxpre]");
      if (pre) {
        const pr = K.presets.find((x) => x[0] === pre.dataset.fxpre);
        for (const box of [l.kf, l.bk]) if (box) for (const k of Object.keys(box)) if (k.startsWith("fx.")) delete box[k];
        l.fx = { kind: l.fx.kind, preset: pr[0], ...fxDefaults(l.fx.kind), ...pr[2] };
        return true;
      }
      const c = e.target.closest("[data-fxp]");
      if (c) { pick = c.dataset.fxp; return true; }
      if (e.target.closest("[data-fxmore]")) {
        fxAdv = !fxAdv;
        const adv = document.querySelector("#pick-body .fx-adv"), lab = document.querySelector("#pick-body .fx-more span");
        adv?.classList.toggle("hidden", !fxAdv); if (lab) lab.textContent = fxAdv ? "Скрыть" : "Ещё настройки";
        requestAnimationFrame(() => { const h = $("#sheet-pick .sheet")?.offsetHeight || 300; $("#screen-editor").style.setProperty("--mk-h", `${h}px`); fitStage(); });
        return true;
      }
      return false;
    },
    reset: () => {
      for (const box of [l.kf, l.bk]) if (box) for (const k of Object.keys(box)) if (k.startsWith("fx.")) delete box[k];
      l.fx = { kind: l.fx.kind, preset: K.presets[0][0], ...fxDefaults(l.fx.kind), ...K.presets[0][2] };
    },
  });
  const dial = document.querySelector("#fx-dial");
  dial.addEventListener("scroll", () => {
    if (dial._prog) { dial._prog = false; return; }
    const [, , mn, mx] = P[pick], st = stepOf(pick), per = perOf(pick);
    const v = Math.min(mx, Math.max(mn, Math.round((mn + (dial.scrollLeft / per) * st) / st) * st));
    if (Math.abs(val(pick) - v) > st / 2) {
      setProp(l, "fx." + pick, +v.toFixed(3), local(), fps); l.fx.preset = null;
      const b = document.querySelector(`#pick-body [data-fxp="${pick}"] b`); if (b) b.textContent = fmt(pick);
      document.querySelectorAll("#pick-body [data-fxpre]").forEach((x) => x.classList.remove("on"));
      $("#fx-hint").textContent = "Свои настройки. Звезда ставит ключ на все ползунки.";
      draw();
    }
  }, { passive: true });
  dial.addEventListener("pointerdown", () => { dial._touch = true; });
  dial.addEventListener("pointerup", () => { dial._touch = false; commit(); renderKeyMarks(); });
  dial.addEventListener("touchend", () => { dial._touch = false; setTimeout(() => { commit(); renderKeyMarks(); }, 300); }, { passive: true });
}
function openFxSwap(l) {
  openPick("Другой эффект", `<div class="fx-add">${FX_ORDER.map((k) => `<button data-pick="fxk:${k}" class="${k === l.fx.kind ? "on" : ""}"><i>${svg(FX_KINDS[k].ic)}</i>${FX_KINDS[k].name}</button>`).join("")}</div>`);
  $("#sheet-pick")._target = l;
}

/* ---------- Эффекты (owner 2026-12-04: «как у Alight Motion», mock approved): a stack on any layer and on the effect
   bar. One window, three pages that slide like Telegram screens: stack → «Добавить эффект» (ball tiles, categories)
   → one effect's settings (chips + dial, colours, «Ещё настройки»). The key row stays visible above (mk window). ---------- */
const fxName = (l) => l.fx?.kind === "beat" ? "Биты: " + (BEAT_ACTS.find((a) => a[0] === l.fx.act)?.[1] || "Вспышка") : l.fx?.kind === "efx" ? (l.efx?.length === 1 ? EFFECTS[l.efx[0].id]?.name : "Эффекты") || "Эффекты" : FX_KINDS[l.fx?.kind]?.name || "Эффект";
let efxCat = "all", efxClip = null, efxQ = "";
const efxRecent = () => { try { return JSON.parse(localStorage.getItem("eframe.efxRecent") || "[]").slice(0, 8); } catch { return []; } };
function efxRecentAdd(id) { try { localStorage.setItem("eframe.efxRecent", JSON.stringify([id, ...efxRecent().filter((x) => x !== id)].slice(0, 8))); } catch {} }
const efxTiles = new Map();
function efxBall(transparent, ball = true) {
  const c = document.createElement("canvas"); c.width = c.height = 120; const x = c.getContext("2d");
  if (!transparent) {
    const g = x.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, "#2a2f3a"); g.addColorStop(1, "#14161b"); x.fillStyle = g; x.fillRect(0, 0, 120, 120);
    x.strokeStyle = "rgba(216,189,138,.38)"; x.lineWidth = 1.5;
    for (let i = 0; i <= 120; i += 15) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 120); x.moveTo(0, i); x.lineTo(120, i); x.stroke(); }
  }
  if (!ball) return c;
  const b = x.createRadialGradient(48, 47, 4, 60, 63, 34); b.addColorStop(0, "#fff3dc"); b.addColorStop(0.35, "#ff5a6e"); b.addColorStop(1, "#5a0d1a");
  x.fillStyle = b; x.beginPath(); x.arc(60, 63, 33, 0, 7); x.fill(); x.fillStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.arc(48, 50, 6, 0, 7); x.fill();
  return c;
}
// short tile captions: whole words under a 60 px tile (owner's rule: no cut or broken words); the full name stays in the window title
const EFX_SHORT = { twirl: "Скрутка", kaleido: "Калейдо", turb: "Марево", gmap: "Градиент", poster: "Постер", accent: "Акцент", wiggle: "Качание", autorot: "Вращение", stutter: "Повтор" };
const efxShort = (id) => EFX_SHORT[id] || EFFECTS[id].name;
const EFX_PV = { gblur: { amt: 70 }, dblur: { amt: 80, ang: 0 }, rblur: { amt: 70 }, sblur: { amt: 45 }, tilt: { amt: 100, w: 10 }, ckey: { col: "#ff5a6e", tol: 30 },
  lkey: { lvl: 35 }, emask: { w: 70, h: 45 }, pcheck: { amt: 55, n: 6 }, prepeat: { sc: 30, rad: 32 }, tilt3d: { rx: 45 }, reflect: { pos: 82 } };
function efxTile(id) {   // the effect on a glossy ball over a grid (owner: previews on a simple object, never a character)
  return efxIconTile(id, EFFECTS[id]);   // owner 2026-12-05: «мячики непонятны» -> an icon of the effect (the ball preview below is kept unused)
  if (efxTiles.has(id)) return efxTiles.get(id);
  const solo = ["shadow", "stroke", "reflect", "iglow", "electric", "rough", "clines", "rshadow", "choke", "feather", "fillb", "lrepeat", "scatter", "prepeat"].includes(id), base = efxBall(solo), e = newEfx(id);
  Object.assign(e.p, EFX_PV[id] || {});   // stronger settings for the picture only, so a 120 px tile shows what the effect does
  const o = efxRender(base, [e], 0.37, (x, k) => x.p[k], false);
  const c = document.createElement("canvas"); c.width = c.height = 120;
  const x = c.getContext("2d");
  if (solo) {   // shadow / outline need a cut-out: the ball alone gets the effect, then goes over the grid
    x.drawImage(efxBall(false, false), 0, 0);
  }
  x.drawImage(o, 0, 0, 120, 120);
  const url = c.toDataURL("image/jpeg", 0.8); efxTiles.set(id, url); return url;
}
function efxSum(e) {   // «Сила 90 · Радиус 30» under the name in the stack
  const D = EFFECTS[e.id]; if (!D) return "";
  return D.params.filter((x) => x[6] && x[5] !== "col").slice(0, 2).map((x) => `${x[1]} ${efxFmt(x, e.p[x[0]])}`).join(" · ");
}
function efxFmt(P, v) {
  if (P[5] === "sw") return v > 0.5 ? "вкл" : "выкл";
  if (String(P[5]).startsWith("list:")) return P[5].slice(5).split("|")[Math.round(v)] || "";
  const r = P[3] - P[2], st = r <= 3 ? 0.05 : r <= 12 ? 0.1 : 1;
  return `${st < 1 ? (+v).toFixed(st < 0.1 ? 2 : 1).replace(".", ",") : Math.round(v)}${P[5] || ""}`;
}
const EFX_COLORS = ["#ffffff", "#000000", "#ff1f3d", "#ffb84d", "#ffd21f", "#22c55e", "#38bdf8", "#8b5cf6", "#ff4fd8", "#e2c99c"];

/* ★ Мои эффекты (owner 2026-12-05): a stack of effects saved under a name and put on any object; strict checks on read */
function myFxList(raw) {
  try { const a = raw ?? JSON.parse(localStorage.getItem("eframe.myFx") || "[]"); if (!Array.isArray(a)) return [];
    return a.slice(0, 60).filter((x) => x && typeof x.n === "string" && Array.isArray(x.efx)).map((x) => ({ n: x.n.slice(0, 30),
      efx: x.efx.slice(0, 12).filter((e) => e && EFFECTS[e.id]).map((e) => ({ id: e.id, on: e.on !== false, keys: myKeysClean(e.keys, EFFECTS[e.id]),
        p: Object.fromEntries(EFFECTS[e.id].params.map((q) => { const v = e.p?.[q[0]]; return [q[0], q[5] === "col" ? (/^#[0-9a-f]{6}$/i.test(v) ? v : q[4]) : (Number.isFinite(v) ? Math.min(Math.max(v, Math.min(q[2], q[3])), Math.max(q[2], q[3], q[4])) : q[4])]; })) })) }))
      .filter((x) => x.efx.length); }
  catch { return []; }
}
/* keys of a saved effect: { kf|bk: { param: [{ t, v, e?, c?, n? }] } }, times = seconds from the object's start */
const KEY_CURVES = ["elastic", "steps", "bounce", "esteps", "random"];
function myKeysClean(K, D) {
  if (!K || typeof K !== "object") return undefined;
  const out = {}, names = new Set(D.params.filter((q) => q[5] !== "col").map((q) => q[0]));
  for (const st of ["kf", "bk"]) {
    const box = K[st]; if (!box || typeof box !== "object") continue;
    for (const [k, arr] of Object.entries(box)) {
      if (!names.has(k) || !Array.isArray(arr)) continue;
      const ks = arr.slice(0, 200).filter((q) => q && Number.isFinite(q.t) && Number.isFinite(q.v) && q.t >= 0 && q.t < 3600).map((q) => {
        const o = { t: q.t, v: q.v };
        if (Array.isArray(q.e) && q.e.length === 4 && q.e.every(Number.isFinite)) o.e = q.e.slice();
        if (KEY_CURVES.includes(q.c)) o.c = q.c;
        if (Number.isInteger(q.n) && q.n > 0 && q.n < 100) o.n = q.n;
        return o; });
      if (ks.length) ((out[st] ??= {})[k] = ks);
    }
  }
  return Object.keys(out).length ? out : undefined;
}
const myFxSave = (a) => { try { localStorage.setItem("eframe.myFx", JSON.stringify(a)); } catch { ui.toast("Не сохранилось: память переполнена"); } };
/* «Мои» файлом (owner 2026-12-05: share with friends via Telegram): one .eframe file = his effects, transitions and blur
   templates. It is DATA: read with JSON.parse only, every entry goes through the same strict cleaners as local storage,
   names are escaped where shown; nothing in it is ever run. */
async function shareMine() {
  const data = { kind: "eframe-mine", v: 1, fx: myFxList(), tr: myTrList(), blur: myBlur() };
  if (!data.fx.length && !data.tr.length && !data.blur.length) return ui.toast("В «Мои» пока пусто");
  const text = JSON.stringify(data), name = `Eframe-moi-${new Date().toISOString().slice(0, 10)}.eframe`;
  if (isNative) {
    try { await Filesystem.writeFile({ path: name, data: text, directory: "CACHE", encoding: "utf8" });
      const { uri } = await Filesystem.getUri({ path: name, directory: "CACHE" });
      await Share.share({ title: "Мои эффекты и переходы Eframe", files: [uri] }); }
    catch (err) { if (!/cancel/i.test(String(err?.message || err))) ui.toast("Не вышло поделиться"); }
    return;
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click();
}
function openMineFile() {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".eframe,application/json,application/octet-stream,*/*";
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    if (f.size > 1024 * 1024) return ui.toast("Файл слишком большой для «Мои»");
    let d; try { d = JSON.parse(await f.text()); } catch { return ui.toast("Это не файл «Мои» Eframe"); }
    if (!d || d.kind !== "eframe-mine" || typeof d !== "object") return ui.toast("Это не файл «Мои» Eframe");
    const fx = myFxList(Array.isArray(d.fx) ? d.fx : []), tr = myTrList(Array.isArray(d.tr) ? d.tr : []), bl = myBlur(Array.isArray(d.blur) ? d.blur : []);
    myFxSave([...myFxList(), ...fx].slice(0, 60)); myTrSave([...myTrList(), ...tr].slice(0, 60));
    if (bl.length) localStorage.setItem("eframe.myBlur", JSON.stringify([...bl, ...myBlur()].slice(0, 40)));
    ui.toast(`Добавлено в «Мои»: ${fx.length} эфф., ${tr.length} перех., ${bl.length} блюр`);
    document.dispatchEvent(new CustomEvent("eframe-mine"));
  };
  inp.click();
}
/* «Мои» tab on the home screen (owner 2026-12-05 «добавить ещё меню Мои»): everything he saved, delete, share as .eframe */
export function mineData() {
  return { fx: myFxList().map((x) => x.n), tr: myTrList().map((x) => x.n), blur: myBlur().map((x) => x.name),
    text: tsPresets().map((x, i) => String(x.name || x.n || `Мой стиль ${i + 1}`).slice(0, 40)) };
}
export function mineDelete(kind, i) {
  const cut = (a) => a.filter((_, j) => j !== i);
  try {
    if (kind === "fx") myFxSave(cut(myFxList()));
    else if (kind === "tr") myTrSave(cut(myTrList()));
    else if (kind === "blur") localStorage.setItem("eframe.myBlur", JSON.stringify(cut(myBlur())));
    else if (kind === "text") localStorage.setItem(TS_PRESETS_KEY, JSON.stringify(cut(tsPresets())));
  } catch { ui.toast("Не удалилось"); }
}
export { shareMine, openMineFile };
function openEfxWin(it, start) {
  pause();
  it.efx ??= [];
  let page = start?.page || "stack", cur = start?.uid || null, pick = null, adv = false, menu = false, anim = "", lastPage = "";
  const local = () => localOf(it), fps = project.fps;
  const E = () => it.efx.find((e) => e.uid === cur);
  const val = (e, k) => getProp(it, `e.${e.uid}.${k}`, local());
  const go = (p, dir = 1) => { anim = dir > 0 ? "efx-fwd" : "efx-back"; page = p; menu = false; };
  const head = (left, title, right) => `<div class="efx-h">${left}<b>${escapeHtml(title)}</b>${right}</div>`;
  const OKI = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const BACK = `<button class="efx-ib" data-ef="back" aria-label="Назад"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>`;
  const stackHtml = () => head(`<button class="efx-ib" data-mw="done" aria-label="Закрыть"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`, "Эффекты",
      `<button class="efx-ib" data-ef="menu" aria-label="Ещё">•••</button><button class="adj-ok" data-mw="done" aria-label="Готово">${OKI}</button>`)
    + (menu ? `<div class="efx-menu"><button data-ef="copy">Копировать эффекты</button><button data-ef="paste" ${efxClip ? "" : "disabled"}>Вставить</button><button data-ef="all">Применить ко всем</button><button data-ef="mysave" ${it.efx.length ? "" : "disabled"}>★ Сохранить в Мои</button><button data-ef="myshare">↗ Поделиться «Мои»</button><button data-ef="myopen">Открыть файл «Мои»</button><button data-ef="clear" class="danger" ${it.efx.length ? "" : "disabled"}>Удалить все</button></div>` : "")
    + `<div class="efx-list">${it.efx.map((e) => `<div class="efx-row ${e.on === false ? "off" : ""}" data-uid="${e.uid}">
        <span class="efx-grip" data-grip="${e.uid}" aria-label="Перетащить">⋮⋮</span><img class="efx-ic" src="${efxTile(e.id)}" alt="">
        <span class="efx-nm"><b>${escapeHtml(EFFECTS[e.id]?.name || e.id)}</b><span>${escapeHtml(efxSum(e))}</span></span>
        <button class="efx-eye" data-eye="${e.uid}" aria-label="Вкл/выкл"><svg viewBox="0 0 24 24">${e.on === false ? '<path d="M3 3l18 18M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-2.6 3.2M6.2 7.6C4.2 9.2 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 3.6-.8"/>' : '<path d="M2.5 12S6.5 5.5 12 5.5 21.5 12 21.5 12 17.5 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'}</svg></button>
        <span class="efx-go">›</span></div>`).join("")}</div>
      
      <button class="efx-add" data-ef="cat">＋ Добавить эффект</button>`;
  // Alight-style browser (owner 2026-12-05, his screenshot of Alight's «Браузер эффектов»): search, recent effects,
  // big category cards with a preview picture; a category = a list where every effect says in one line what it does
  const catName = (k) => (EFX_CATS.find((c) => c[0] === k) || [k, k])[1];
  const rowHtml = (id, i) => `<button data-efadd="${id}" style="--i:${Math.min(i, 12)}"><img src="${efxTile(id)}" alt=""><span><b>${escapeHtml(EFFECTS[id].name)}</b><i>${escapeHtml(EFFECTS[id].d || "")}</i></span></button>`;
  const browseHtml = () => {
    const q = efxQ.trim().toLowerCase();
    if (q) {
      const hits = EFX_ORDER.filter((id) => (EFFECTS[id].name + " " + (EFFECTS[id].d || "") + " " + catName(EFFECTS[id].cat)).toLowerCase().includes(q));
      return hits.length ? `<div class="efb-list">${hits.map(rowHtml).join("")}</div>` : `<p class="efx-empty">Ничего не нашлось</p>`;
    }
    if (efxCat !== "all") return `<div class="efb-list">${EFX_ORDER.filter((id) => EFFECTS[id].cat === efxCat).map(rowHtml).join("")}</div>`;
    const rec = efxRecent().filter((id) => EFFECTS[id]), my = myFxList();
    return (my.length ? `<p class="efb-h">★ Мои</p><div class="efb-my">${my.map((x, i) => `<button data-efmy="${i}">★ ${escapeHtml(x.n)}<em>${x.efx.length}</em><i class="tr-del" data-efmydel="${i}" aria-label="Удалить">✕</i></button>`).join("")}</div>` : "")
      + (rec.length ? `<p class="efb-h">Недавние</p><div class="efb-recent">${rec.map((id) => `<button data-efadd="${id}"><img src="${efxTile(id)}" alt=""><span>${escapeHtml(efxShort(id))}</span></button>`).join("")}</div>` : "")
      + `<div class="efb-cats">${EFX_CATS.filter((c) => c[0] !== "all").map(([k, n], i) => `<button data-efcat="${k}" style="--i:${i}"><img src="${efxTile(EFX_CAT_ART[k])}" alt=""><b>${escapeHtml(n)}</b><span>${EFX_ORDER.filter((id) => EFFECTS[id].cat === k).length}</span></button>`).join("")}</div>`;
  };
  const catHtml = () => head(BACK, efxCat !== "all" && !efxQ ? catName(efxCat) : "Добавить эффект", "")
    + `<label class="efb-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="efb-q" type="search" enterkeyhint="search" placeholder="Поиск эффекта" value="${escapeHtml(efxQ)}" autocomplete="off"></label>
      <div class="efb-body" id="efb-body">${browseHtml()}</div>`;
  const parHtml = () => {
    const e = E(), D = EFFECTS[e.id], nums = D.params.filter((x) => x[5] !== "col");
    const main = nums.filter((x) => x[6]), rest = nums.filter((x) => !x[6]), cols = D.params.filter((x) => x[5] === "col");
    pick ??= main[0]?.[0] || nums[0]?.[0];
    const chip = (x) => `<button data-efp="${x[0]}" class="${x[0] === pick ? "on" : ""}">${escapeHtml(x[1])}<b>${escapeHtml(efxFmt(x, val(e, x[0])))}</b></button>`;
    const P = nums.find((x) => x[0] === pick), discrete = P && (P[5] === "sw" || String(P[5]).startsWith("list:"));
    return head(BACK, D.name, `<button class="efx-ib" data-ef="del" aria-label="Удалить"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg></button><button class="mk-ib mk-star" data-mw="star" aria-label="Ключ">${STAR_SVG}</button><button class="adj-ok" data-ef="back" aria-label="Готово">${OKI}</button>`)
      + `<div class="efx-pc">${main.map(chip).join("")}</div>`
      + (P && !discrete ? `<div class="mk-dialbox"><div class="mk-dial" id="efx-dial"><div class="mk-strip" id="efx-strip"></div></div><i class="mk-needle"></i></div>` : "")
      + (P && discrete ? `<div class="efx-opts">${(P[5] === "sw" ? ["выкл", "вкл"] : P[5].slice(5).split("|")).map((n, i) => `<button data-efopt="${i}" class="${Math.round(val(e, P[0])) === i ? "on" : ""}">${escapeHtml(n)}</button>`).join("")}</div>` : "")
      + cols.map((c) => `<div class="efx-cols"><span>${escapeHtml(c[1])}</span>${EFX_COLORS.map((h) => `<button data-efcol="${c[0]}:${h}" class="${(e.p[c[0]] || c[4]).toLowerCase() === h ? "on" : ""}" style="background:${h}" aria-label="${h}"></button>`).join("")}</div>`).join("")
      + (rest.length ? `<button class="fx-more ${adv ? "open" : ""}" data-ef="adv"><span>${adv ? "Скрыть" : "Ещё настройки"}</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
         <div class="efx-pc ${adv ? "" : "hidden"}">${rest.map(chip).join("")}</div>` : "");
  };
  const resize = () => requestAnimationFrame(() => { const h = $("#sheet-pick .sheet")?.offsetHeight || 300; $("#screen-editor").style.setProperty("--mk-h", `${h}px`); fitStage(); });
  const bindDial = (body) => {
    const dial = body.querySelector("#efx-dial"); if (!dial) return;
    const e = E(), P = EFFECTS[e.id].params.find((x) => x[0] === pick), [, , mn, mx] = P;
    const st = mx - mn <= 3 ? 0.05 : mx - mn <= 12 ? 0.1 : 1, per = Math.max(3, Math.min(14, 560 / ((mx - mn) / st)));
    const strip = body.querySelector("#efx-strip"), cw = dial.clientWidth || 360, n = Math.round((mx - mn) / st), every = Math.max(1, Math.round(n / 40));
    strip.style.width = `${cw + n * per}px`;
    let h = ""; for (let i = 0; i <= n; i += every) h += `<i style="left:${cw / 2 + i * per}px" class="${i % (every * 5) === 0 ? "l" : ""}"></i>`; strip.innerHTML = h;
    dial._prog = true; dial.scrollLeft = ((Math.min(mx, Math.max(mn, val(e, pick))) - mn) / st) * per;
    dial.onscroll = () => {
      if (dial._prog) { dial._prog = false; return; }
      const v = Math.min(mx, Math.max(mn, Math.round((mn + (dial.scrollLeft / per) * st) / st) * st));
      if (Math.abs(val(e, pick) - v) > st / 2) {
        setProp(it, `e.${e.uid}.${pick}`, +v.toFixed(3), local(), fps);
        const b = body.querySelector(`[data-efp="${pick}"] b`); if (b) b.textContent = efxFmt(P, v);
        draw();
      }
    };
    dial.onpointerdown = () => { dial._touch = true; };
    dial.onpointerup = () => { dial._touch = false; commit(); renderKeyMarks(); };
    dial.addEventListener("touchend", () => { setTimeout(() => { commit(); renderKeyMarks(); }, 300); }, { passive: true });
  };
  const bindDrag = (body) => body.querySelectorAll("[data-grip]").forEach((g) => {
    g.onpointerdown = (ev) => {
      ev.preventDefault(); const row = g.closest(".efx-row"), list = row.parentElement, rows = [...list.children], h = row.offsetHeight + 7, y0 = ev.clientY, i0 = rows.indexOf(row);
      g.setPointerCapture(ev.pointerId); row.classList.add("drag"); ui.buzz();
      let to = i0;
      g.onpointermove = (m) => {
        const dy = m.clientY - y0; row.style.transform = `translateY(${dy}px)`;
        to = Math.max(0, Math.min(rows.length - 1, i0 + Math.round(dy / h)));
        rows.forEach((r, k) => { if (r !== row) r.style.transform = k > i0 && k <= to ? `translateY(${-h}px)` : k < i0 && k >= to ? `translateY(${h}px)` : ""; });
      };
      g.onpointerup = () => {
        g.onpointermove = g.onpointerup = null; rows.forEach((r) => { r.style.transform = ""; }); row.classList.remove("drag");
        if (to !== i0) { const [x] = it.efx.splice(i0, 1); it.efx.splice(to, 0, x); commit(); draw(); }
        render(body, true);
      };
    };
  });
  const render = (body, force) => {
    const root = body.querySelector(".efx-root"); if (!root) return;
    if (page === "par" && !E()) page = "stack";
    if (!force && page === lastPage && page === "par") {   // values only: keep the dial where the finger is
      const e = E();
      body.querySelectorAll("[data-efp]").forEach((b) => { const P = EFFECTS[e.id].params.find((x) => x[0] === b.dataset.efp); b.querySelector("b").textContent = efxFmt(P, val(e, P[0])); });
      return;
    }
    root.innerHTML = page === "stack" ? stackHtml() : page === "cat" ? catHtml() : parHtml();
    root.className = `efx-root efx-${page}`; if (anim) { void root.offsetWidth; root.classList.add(anim); } lastPage = page; anim = "";
    if (page === "par") bindDial(body); if (page === "stack") bindDrag(body);
    if (page === "cat") {
      const qi = body.querySelector("#efb-q");
      qi.oninput = () => { efxQ = qi.value; body.querySelector("#efb-body").innerHTML = browseHtml(); const h = body.querySelector(".efx-h b"); if (h) h.textContent = efxCat !== "all" && !efxQ ? catName(efxCat) : "Добавить эффект"; };
      qi.onkeydown = (ev) => { if (ev.key === "Enter") qi.blur(); };
    }
    body.querySelector(".mk-star")?.classList.toggle("on", hasBaseKeyAt(it, local(), fps));
    resize();
  };
  openMkWindow(it, {
    title: "Эффекты",
    html: `<div class="efx-root"></div>`,
    paint: (body) => { body.classList.add("efx-page"); render(body); },
    click: (ev) => {
      const body = $("#pick-body"), a = ev.target.closest("[data-ef]")?.dataset.ef;
      if (a === "back") { if (page === "cat" && (efxCat !== "all" || efxQ)) { efxQ = ""; efxCat = "all"; anim = "efx-back"; render(body, true); return false; } go("stack", -1); render(body, true); return true; }
      if (a === "cat") { efxCat = "all"; efxQ = ""; go("cat"); render(body, true); return true; }
      if (a === "menu") { menu = !menu; render(body, true); return false; }
      if (a === "copy") { efxClip = JSON.parse(JSON.stringify(it.efx)); menu = false; ui.toast("Эффекты скопированы"); render(body, true); return false; }
      if (a === "paste" && efxClip) { for (const e of efxClip) it.efx.push({ ...JSON.parse(JSON.stringify(e)), uid: newEfx(e.id).uid }); menu = false; render(body, true); return true; }
      if (a === "all") {
        let n = 0;
        for (const l of project.layers) if (l !== it && l.type !== "audio" && l.type !== "fx") { l.efx = it.efx.map((e) => ({ ...JSON.parse(JSON.stringify(e)), uid: newEfx(e.id).uid })); n++; }
        menu = false; ui.toast(n ? `Эффекты на ${n} объектах` : "Других объектов нет"); render(body, true); return true;
      }
      if (a === "mysave" && it.efx.length) {
        const a2 = myFxList(); menu = false; render(body, true);
        ui.dialog({ title: "Сохранить в Мои", input: `Мои эффекты ${a2.length + 1}`, ok: "Сохранить" }).then((n) => {
          if (!n || !String(n).trim()) return;
          a2.push({ n: String(n).trim().slice(0, 30), efx: it.efx.map((e) => {
            const keys = {}, pre = `e.${e.uid}.`;
            for (const st of ["kf", "bk"]) for (const [k, arr] of Object.entries(it[st] || {})) if (k.startsWith(pre)) (keys[st] ??= {})[k.slice(pre.length)] = JSON.parse(JSON.stringify(arr));
            return { id: e.id, on: e.on !== false, p: { ...e.p }, keys: Object.keys(keys).length ? keys : undefined }; }) }); myFxSave(a2); ui.toast("Сохранено в ★ Мои: «＋ Добавить эффект»");
        });
        return false;
      }
      if (a === "myshare") { menu = false; render(body, true); shareMine(); return false; }
      if (a === "myopen") { menu = false; render(body, true); openMineFile(); return false; }
      const md = ev.target.closest("[data-efmydel]");
      if (md) { const a2 = myFxList(); a2.splice(+md.dataset.efmydel, 1); myFxSave(a2); ui.toast("Удалено из Мои"); render(body, true); return false; }
      const my = ev.target.closest("[data-efmy]");
      if (my) { const x = myFxList()[+my.dataset.efmy]; if (x) { for (const e of x.efx) { const ne = { ...newEfx(e.id), on: e.on, p: { ...e.p } }; it.efx.push(ne);
          for (const [st, box] of Object.entries(e.keys || {})) for (const [k, arr] of Object.entries(box)) { const ks = arr.filter((q) => q.t <= (it.duration ?? 1e9) + 1e-6); if (ks.length) (it[st] ??= {})[`e.${ne.uid}.${k}`] = ks.map((q) => ({ ...q })); } } efxWarm(x.efx.map((e) => e.id)); ui.toast(`«${x.n}» добавлено`); go("stack", -1); render(body, true); } return true; }
      if (a === "clear") { for (const box of [it.kf, it.bk]) if (box) for (const k of Object.keys(box)) if (k.startsWith("e.")) delete box[k]; it.efx = []; menu = false; render(body, true); return true; }
      if (a === "del") { const e = E(); for (const box of [it.kf, it.bk]) if (box) for (const k of Object.keys(box)) if (k.startsWith(`e.${e.uid}.`)) delete box[k];
        it.efx = it.efx.filter((x) => x !== e); go("stack", -1); render(body, true); return true; }
      if (a === "adv") { adv = !adv; render(body, true); return false; }
      const c = ev.target.closest("[data-efcat]"); if (c) { efxCat = c.dataset.efcat; efxQ = ""; anim = "efx-fwd"; render(body, true); return false; }
      const add = ev.target.closest("[data-efadd]");
      if (add) { efxRecentAdd(add.dataset.efadd); const e = newEfx(add.dataset.efadd); it.efx.push(e); cur = e.uid; pick = null; adv = false; efxWarm([e.id]); go("par"); render(body, true); return true; }
      const eye = ev.target.closest("[data-eye]"); if (eye) { const e = it.efx.find((x) => x.uid === eye.dataset.eye); e.on = e.on === false; render(body, true); return true; }
      const row = ev.target.closest(".efx-row"); if (row && !ev.target.closest("[data-grip]")) { cur = row.dataset.uid; pick = null; adv = false; go("par"); render(body, true); return false; }
      const p = ev.target.closest("[data-efp]"); if (p) { pick = p.dataset.efp; render(body, true); return false; }
      const o = ev.target.closest("[data-efopt]"); if (o) { const e = E(); setProp(it, `e.${e.uid}.${pick}`, +o.dataset.efopt, local(), fps); render(body, true); return true; }
      const col = ev.target.closest("[data-efcol]"); if (col) { const [k, h] = col.dataset.efcol.split(":"); E().p[k] = h; render(body, true); return true; }
      return false;
    },
    reset: () => {},
  });
  const body = $("#pick-body");
  body.onpointerdown = (ev) => {   // swipe from the left edge = back (like the other screens)
    if (page === "stack" || ev.clientX > 28) return;
    const x0 = ev.clientX; const up = (m) => { window.removeEventListener("pointerup", up); if (m.clientX - x0 > 60) { go("stack", -1); render(body, true); } };
    window.addEventListener("pointerup", up);
  };
  render(body, true);
}

/* ---------- Переходы (owner 2026-12-04): tap the joint mark between two pieces on one row. Tiles show the
   transition between HIS two pieces (A's last frame leaving, B's first arriving); the picture plays it once. ---------- */
let trCat = "all", trPlayTimer = 0, trEditId = null, playStopAt = null;
const prevPiece = (b) => project.layers.find((x) => x !== b && Math.abs(x.start + x.duration - b.start) < 1.5 / project.fps && laneOf(x) === laneOf(b));
async function grabFrame(at) {
  await seek(at, { scroll: false });
  await new Promise((r) => setTimeout(r, 380));
  draw();
  const c = $("#stage canvas") || document.querySelector(".stage-wrap canvas");
  const w = 192, h = Math.max(1, Math.round(w * project.height / project.width));
  const o = document.createElement("canvas"); o.width = w; o.height = h;
  if (c) o.getContext("2d").drawImage(c, 0, 0, w, h);
  return o;
}
function trTile(fa, fb, tr) {   // one picture: the moment the next piece lands (owner: the half/half split was unreadable)
  const w = fa.width, h = fa.height, o = document.createElement("canvas"); o.width = w; o.height = h;
  drawTr(o.getContext("2d"), fb, tr.mix ? { tr, side: "in", u: 0.45, du: 0.12, prev: fa } : { tr, side: "in", u: tr.dur ? 0.25 : 0.06, du: 0.12 }, false);
  return o.toDataURL("image/jpeg", 0.72);
}
/* ★ Мои переходы: the owner's own transitions, kept on the phone; strict checks on read (never trust stored data) */
function myTrList(raw) {
  try { const a = raw ?? JSON.parse(localStorage.getItem("eframe.myTr") || "[]"); if (!Array.isArray(a)) return [];
    return a.slice(0, 60).filter((x) => x && typeof x.n === "string").map((x) => ({ n: x.n.slice(0, 30), c: myClean(x.c), dur: Math.min(2, Math.max(0.1, Number(x.dur) || 0.4)) })); }
  catch { return []; }
}
const myTrSave = (a) => { try { localStorage.setItem("eframe.myTr", JSON.stringify(a)); } catch { ui.toast("Не сохранилось: память переполнена"); } };
const MY_PARTS = {
  mv: ["Движение", [["none", "Нет"], ["zoom", "Зум"], ["zout", "Отдаление"], ["slide", "Сдвиг"], ["whip", "Хлыст"], ["spin", "Вращение"]]],
  dir: ["Куда", [["l", "←"], ["r", "→"], ["u", "↑"], ["d", "↓"]]],
  amt: ["Сила", [[1, "Слабо"], [2, "Средне"], [3, "Сильно"]]],
  st: ["Старт", [["sharp", "Резкий"], ["smooth", "Плавный"]]],
  en: ["Конец", [["spring", "Пружина"], ["smooth", "Плавно"], ["sharp", "Резко"]]],
  li: ["Свет", [["none", "Нет"], ["flash", "Вспышка"], ["white", "Белый кадр"], ["dark", "Чёрный кадр"]]],
  fx: ["Кадр", [["none", "Нет"], ["manga", "Манга"], ["neg", "Негатив"], ["contour", "Контур"], ["half", "Полутон"]]],
};
const MY_TABS = [["mv", "Движение", ["mv", "dir", "amt"]], ["sch", "Старт · Конец", ["st", "en"]], ["li", "Свет и кадр", ["li", "fx", "tog"]]];
let myTrTab = "mv";
async function openTrWin(b) {
  pause();
  const a = prevPiece(b);
  if (!a) return ui.toast("Переход ставится между кусками, которые стоят вплотную");
  trEditId = b.id;
  select({ type: "layer", id: b.id });   // its row (both pieces) stays above the window
  const keep = b.tr; b.tr = null;   // frames without the transition itself
  const fa = await grabFrame(b.start - 1 / project.fps), fb = await grabFrame(b.start + 0.02);
  trSnap(b.id, fa);
  b.tr = keep;
  const park = () => seek(Math.max(0, b.start - (b.tr?.dur ?? 0.4) / 2 - 0.05), { scroll: true });   // just before the transition: a clean frame
  await park();
  const DURS = [0.2, 0.3, 0.4, 0.6, 0.8, 1.2];   // pro: short (Blurrr AMV: ~4 frames out, ~8 in)
  const tiles = () => TRANSITIONS.filter((x) => (trCat === "all" ? !x.gl : x.cat === trCat));   // «Все» = ours; the 66 GL ones live in their own tabs (66 shader compiles at once froze the window)
  const imgs = new Map();
  const imgOf = (x, key = x.id) => { if (!imgs.has(key)) imgs.set(key, trTile(fa, fb, x)); return imgs.get(key); };
  const myImg = (c) => imgOf(myTr(c), "my:" + JSON.stringify(myClean(c)));
  const stripHtml = () => trCat === "my"
    ? `<button data-trnew="1" class="tr-new"><img src="${myImg(b.tr?.id === "my" ? b.tr.c : MY_DEF)}" alt=""><span>＋ Свой</span></button>`
      + myTrList().map((x, i) => `<button data-trmy="${i}"><img src="${myImg(x.c)}" alt=""><span>★ ${escapeHtml(x.n)}</span><i class="tr-del" data-trmydel="${i}" aria-label="Удалить">✕</i></button>`).join("")
      + `<button data-trfile="share" class="tr-file"><b>↗</b><span>Поделиться</span></button><button data-trfile="open" class="tr-file"><b>⇩</b><span>Открыть файл</span></button>`
    : tiles().map((x) => `<button data-trp="${x.id}"><img src="${imgOf(x)}" alt=""><span>${escapeHtml(x.name)}</span></button>`).join("");
  const myHtml = () => {
    if (trCat !== "my" || b.tr?.id !== "my") return "";
    const c = myClean(b.tr.c), tab = MY_TABS.find((x) => x[0] === myTrTab) || MY_TABS[0];
    const row = (k) => k === "tog" ? `<div class="mw-ch"><span class="mw-l">Ещё</span><button data-trtog="sh" class="${c.sh ? "on" : ""}">Тряска</button><button data-trtog="rgb" class="${c.rgb ? "on" : ""}">RGB-сдвиг</button></div>`
      : k === "dir" && c.mv !== "slide" && c.mv !== "whip" ? ""
      : `<div class="mw-ch mw-scroll"><span class="mw-l">${MY_PARTS[k][0]}</span>${MY_PARTS[k][1].map(([v, n]) => `<button data-trset="${k}:${v}" class="${c[k] === v ? "on" : ""}">${n}</button>`).join("")}</div>`;
    return `<div class="mw-ch mg-tabs tr-mytabs">${MY_TABS.map(([k, n]) => `<button data-trtab="${k}" class="${k === tab[0] ? "on" : ""}">${n}</button>`).join("")}</div>${tab[2].map(row).join("")}`;
  };
  const reH = () => requestAnimationFrame(() => { const h2 = $("#sheet-pick .sheet")?.offsetHeight; if (h2) { $("#screen-editor").style.setProperty("--mk-h", `${h2}px`); fitStage(); renderTimeline(); } });
  const reStrip = () => { const st = document.querySelector("#pick-body .tr-tiles"); if (st) { const sl = st.scrollLeft; st.innerHTML = stripHtml(); st.scrollLeft = sl; } };
  const playIt = () => {   // the picture plays the transition once, then the line comes back to the cut
    if (!b.tr) return;
    clearTimeout(trPlayTimer);
    const half = b.tr.dur / 2 + 0.5;
    // stops by the LINE, not by a clock (owner 2026-12-04, 0.21.13: «нажму эффект и видео остановится перед ним» - the
    // phone needs up to ~0.9 s to start a player, and a 1.4 s timer paused it before the cut was ever reached)
    seek(b.start - half, { scroll: true }).then(() => {
      playStopAt = { t: b.start + half, then: park };
      play();
      trPlayTimer = setTimeout(() => { if (playStopAt) { playStopAt = null; pause(); park(); } }, 8000);   // safety only
    });
  };
  openMkWindow(b, {
    title: "Переход",
    html: `<div class="mw-body trw">
      <div class="fx-tags tr-cats"><button data-trc="my">★ Мои</button>${TR_CATS.map(([k, n]) => `<button data-trc="${k}">${n}</button>`).join("")}</div>
      <div class="bfx-tiles fx-tiles tr-tiles">${stripHtml()}</div>
      <div id="tr-my"></div>
      <div class="mw-ch tr-sch" id="tr-sch"></div>
      <div class="tr-row"><div class="mw-ch tr-durs">${DURS.map((d) => `<button data-trd="${d}">${String(d).replace(".", ",")} с</button>`).join("")}</div>
        <button class="tr-all" data-trall="1">Ко всем стыкам</button><button class="tr-all tr-save" data-trsave="1">★ В Мои</button></div>
      <p class="mk-hint" id="tr-hint"></p></div>`,
    paint: (body) => {
      body.querySelectorAll("[data-trc]").forEach((x) => x.classList.toggle("on", x.dataset.trc === trCat));
      body.querySelectorAll("[data-trp]").forEach((x) => x.classList.toggle("on", x.dataset.trp === b.tr?.id));
      body.querySelectorAll("[data-trd]").forEach((x) => x.classList.toggle("on", Math.abs(+x.dataset.trd - (b.tr?.dur ?? 0.4)) < 1e-6));
      body.querySelector(".tr-all").disabled = !b.tr;
      const mine = trCat === "my" && b.tr?.id === "my";
      body.querySelector(".tr-save").classList.toggle("hidden", !mine);
      body.querySelector("[data-trnew]")?.classList.toggle("on", mine);
      const box = body.querySelector("#tr-my"), mh = myHtml(); if (box.dataset.h !== mh) { box.innerHTML = mh; box.dataset.h = mh; reH(); }
      const sc = body.querySelector("#tr-sch"), S = b.tr?.sch || {}, gl = !!trOf(b.tr)?.gl;
      const grp = (k, list, def, lab) => { const v = S[k] || def, n = (list.find((x) => x[0] === v) || list[1])[1]; return `<button data-trsch="${k}" class="${v !== def ? "on" : ""}"><em>${lab}</em>${n}</button>`; };
      const sh = !b.tr ? "" : grp("st", TRS_ST, "norm", "Старт") + (gl ? "" : grp("mid", TRS_MID, "norm", "Середина")) + grp("en", TRS_EN, "spring", "Конец");
      if (sc.dataset.h !== sh) { const sl = sc.scrollLeft; sc.innerHTML = sh; sc.dataset.h = sh; sc.scrollLeft = sl; sc.classList.toggle("hidden", !sh); reH(); }
      const tr = trOf(b.tr);
      body.querySelector("#tr-hint").textContent = trCat === "my" && !mine ? "«＋ Свой» — собери переход из частей. ★ — твои сохранённые" : tr ? tr.why : "Выбери переход: он проиграется на картинке";
    },
    click: (e) => {
      const c = e.target.closest("[data-trc]");
      if (c) { trCat = c.dataset.trc; const st = document.querySelector("#pick-body .tr-tiles"); st.innerHTML = stripHtml(); st.scrollLeft = 0; return true; }
      const tf = e.target.closest("[data-trfile]")?.dataset.trfile;
      if (tf === "share") { shareMine(); return false; }
      if (tf === "open") { openMineFile(); return false; }
      if (e.target.closest("[data-trmydel]")) { const i = +e.target.closest("[data-trmydel]").dataset.trmydel, a = myTrList(); a.splice(i, 1); myTrSave(a); reStrip(); ui.toast("Удалено из Мои"); return true; }
      if (e.target.closest("[data-trnew]")) { if (b.tr?.id !== "my") b.tr = { id: "my", dur: b.tr?.dur ?? 0.4, c: { ...MY_DEF } }; renderTimeline(); playIt(); return true; }
      const my = e.target.closest("[data-trmy]");
      if (my) { const x = myTrList()[+my.dataset.trmy]; if (x) { b.tr = { id: "my", dur: x.dur, c: { ...x.c } }; renderTimeline(); playIt(); } return true; }
      const sch = e.target.closest("[data-trsch]");
      if (sch && b.tr) { const k = sch.dataset.trsch, L = { st: TRS_ST, mid: TRS_MID, en: TRS_EN }[k], d = { st: "norm", mid: "norm", en: "spring" }[k];
        const i = L.findIndex((x) => x[0] === (b.tr.sch?.[k] || d)); b.tr.sch = { ...(b.tr.sch || {}), [k]: L[(i + 1) % L.length][0] }; playIt(); return true; }
      const tt = e.target.closest("[data-trtab]"); if (tt) { myTrTab = tt.dataset.trtab; return true; }
      const ts = e.target.closest("[data-trset]");
      if (ts && b.tr?.id === "my") { const [k, v] = ts.dataset.trset.split(":"); b.tr.c = myClean({ ...b.tr.c, [k]: k === "amt" ? +v : v }); reStrip(); playIt(); return true; }
      const tg = e.target.closest("[data-trtog]");
      if (tg && b.tr?.id === "my") { const k = tg.dataset.trtog; b.tr.c = myClean({ ...b.tr.c, [k]: b.tr.c[k] ? 0 : 1 }); reStrip(); playIt(); return true; }
      if (e.target.closest("[data-trsave]") && b.tr?.id === "my") {
        const a = myTrList();
        ui.dialog({ title: "Сохранить в Мои", input: `Мой переход ${a.length + 1}`, ok: "Сохранить" }).then((n) => {
          if (!n || !String(n).trim()) return;
          a.push({ n: String(n).trim().slice(0, 30), c: myClean(b.tr.c), dur: b.tr.dur }); myTrSave(a); reStrip(); ui.toast("Сохранено в ★ Мои");
        });
        return false;
      }
      const p = e.target.closest("[data-trp]");
      if (p) { const keep = b.tr?.sch; b.tr = { id: p.dataset.trp, dur: trById(p.dataset.trp)?.dur ?? (b.tr && !trById(b.tr.id)?.dur ? b.tr.dur : 0.4), ...(keep ? { sch: keep } : {}) }; renderTimeline(); playIt(); return true; }
      const d = e.target.closest("[data-trd]");
      if (d) { if (!b.tr) b.tr = { id: "zhit", dur: 0.4 }; b.tr.dur = +d.dataset.trd; playIt(); return true; }
      if (e.target.closest("[data-trall]") && b.tr) {
        let n = 0;
        for (const x of project.layers) if (x !== b && x.type !== "audio" && prevPiece(x)) { x.tr = { ...b.tr }; n++; }   // sound has no picture to move
        renderTimeline(); ui.toast(n ? `Переход на ещё ${n} стыков` : "Других стыков нет");
        return true;
      }
      return false;
    },
    reset: () => { delete b.tr; renderTimeline(); },
  });
  const hide0 = $("#sheet-pick")._onHide;
  const onMine = () => reStrip();
  document.addEventListener("eframe-mine", onMine);
  $("#sheet-pick")._onHide = () => { document.removeEventListener("eframe-mine", onMine); trEditId = null; playStopAt = null; clearTimeout(trPlayTimer); hide0?.(); renderTimeline(); };
  requestAnimationFrame(() => document.querySelector("#pick-body .tr-tiles [data-trp].on")?.scrollIntoView({ inline: "center", block: "nearest" }));
}

function openMBlurWin(it) {
  moreLater("mblur", it);
  const isVid = it.type === "media" && it.kind === "video";
  const M = () => (it.mblur ??= { on: true, keys: true, inner: isVid, amt: 100, shutter: 180, phase: "center", q: "auto", max: 12 });   // 120° / 8 % was too weak to see (self-review 2026-12-04)
  const chip = (k, n, on, dis) => `<button data-mb="${k}" class="${on ? "on" : ""}" ${dis ? "disabled" : ""}>${n}</button>`;
  // no longer switched on just by opening (2026-12-04): the window opens on Шаблоны; the motion smear starts on its own tab
  if (it.mblur?.vel) { it.mblur.inner = true; delete it.mblur.vel; }   // old «Скорость» = the video mode now (frame blending made ghosts)
  let fsel = "amt", ctlSig = "";   // one function at a time (owner 2026-12-04: the window was too tall)
  // owner 2026-12-04: three tabs - Шаблоны (blur effects with ready curves), Эффект (its settings + curve), По движению (old smear)
  let tab = "pre", xsel = "type", plen = null, lastPre = it.bfx?.pre || null, preMine = false;
  const sch = blurSch;
  const allPre = () => [...myBlur(), ...BFX_PRESETS];
  const FX = () => (it.bfx ??= { on: false, type: "dir", amt: 60, ang: 0, rgb: 0, cx: 0.5, cy: 0.5 });
  const dur = () => (isClipItem(it) ? clipLength(it) : it.duration);
  mbShow.id = it.id; mbShow.brush = false; mbShow.hold = false;
  mbShow.arrows = isVid && !localStorage.getItem("eframe.mbArrowsSeen");   // first time: the arrows show where it smears
  if (mbShow.arrows) localStorage.setItem("eframe.mbArrowsSeen", "1");
  const vid = () => isVid && it.mblur?.on && it.mblur.inner;
  const PH = { back: "Назад", center: "Центр", fwd: "Вперёд" };
  const SLD = { amt: [0, 100, 1, "%"], shutter: [0, 360, 5, "°"], thr: [0, 100, 1, ""], rgb: [0, 100, 1, "%"], max: [1, 30, 1, "%"], detail: [0, 100, 5, ""] };
  const valOf = (k) => { const m = it.mblur || {}; return k === "amt" ? Math.round(getProp(it, "mb.amt", localOf(it))) : k === "shutter" ? m.shutter ?? 120
    : k === "thr" ? m.thr || 0 : k === "rgb" ? m.rgb || 0 : k === "max" ? m.max ?? 8 : k === "detail" ? m.detail ?? 50 : 0; };
  const funcs = () => {   // [key, name, shown value]
    const m = it.mblur || {}, on = !!m.on;
    const what = !on ? "Выкл" : [m.keys !== false && "Ключи", isVid && m.inner && "Видео"].filter(Boolean).join("+") || "Выкл";
    const own = mbOwn(), same = (p) => MB_KEYS.every((k) => (p[k] ?? MB_DEF[k]) === (k === "amt" ? valOf("amt") : m[k] ?? MB_DEF[k]));
    const pi = MB_PRESETS.findIndex(([, p]) => same(p)), oi = own.findIndex(same);
    const list = [["what", "Смазывать", what], ["pre", "Пресет", !on ? "—" : pi >= 0 ? MB_PRESETS[pi][0] : oi >= 0 ? `Мой ${oi + 1}` : "—"],
      ["amt", "Сила", `${valOf("amt")}%`], ["shutter", "Затвор", `${valOf("shutter")}°`], ["phase", "Сдвиг", PH[m.phase || "center"]],
      ["thr", "Порог", `${valOf("thr")}`], ["rgb", "RGB", `${valOf("rgb")}%`], ["q", "Качество", m.q && m.q !== "auto" ? m.q : "Авто"]];
    if (isVid) list.push(["max", "Макс. смаз", `${valOf("max")}%`], ["detail", "Детали", `${valOf("detail")}`], ["smooth", "Сглаживание", (m.smooth ?? 2) ? String(m.smooth ?? 2) : "Нет"],
      ["edge", "Края", m.edge === "mirror" ? "Отразить" : "Тянуть"], ["show", "Стрелки", mbShow.arrows ? "Вкл" : "Выкл"], ["brush", "Не смазывать", m.protect?.length ? `${m.protect.length}` : "—"]);
    return list;
  };
  const VIDONLY = ["max", "detail", "smooth", "edge", "show", "brush"];
  const chipsOf = (arr, attr, cur) => `<div class="mw-ch mw-scroll">${arr.map(([k, n, dis]) => `<button data-${attr}="${k}" class="${cur(k) ? "on" : ""}" ${dis ? "disabled" : ""}>${n}</button>`).join("")}</div>`;
  const ctlHtml = (k) => {
    const m = it.mblur || {};
    if (SLD[k]) { const [mn, mx, st] = SLD[k];
      return `<div class="mb-sl"><input type="range" class="range" data-mbr="${k}" min="${mn}" max="${mx}" step="${st}"><em id="mb-v"></em></div>`
        + (k === "shutter" ? chipsOf([90, 120, 180, 270, 360].map((v) => [v, `${v}°`]), "mbs", (v) => Number(v) === (m.shutter ?? 120)) : ""); }
    if (k === "what") return chipsOf([["keys", "Ключи"], ...(isVid ? [["inner", "Видео"]] : [])], "mb", (w) => m.on && (w === "keys" ? m.keys !== false : m[w]));
    if (k === "pre") { const own = mbOwn(), fl = funcs().find((f) => f[0] === "pre")[2];
      return chipsOf([...MB_PRESETS.map(([n], i) => [`b${i}`, n]), ...own.map((_, i) => [`o${i}`, `Мой ${i + 1}`]), ...(own.length < 6 ? [["save", "+ Свой"]] : [])], "mbpre",
        (x) => x[0] === "b" ? MB_PRESETS[Number(x.slice(1))][0] === fl : x[0] === "o" && `Мой ${Number(x.slice(1)) + 1}` === fl); }
    if (k === "phase") return chipsOf(Object.entries(PH), "mbp", (x) => (m.phase || "center") === x);
    if (k === "q") return chipsOf([["auto", "Авто"], ["4", "4"], ["8", "8"], ["16", "16"]], "mbq", (x) => String(m.q || "auto") === x);
    if (k === "smooth") return chipsOf([0, 1, 2, 3, 4].map((v) => [v, v ? String(v) : "Нет"]), "mbsm", (v) => Number(v) === (m.smooth ?? 2));
    if (k === "edge") return chipsOf([["clamp", "Тянуть"], ["mirror", "Отразить"]], "mbe", (x) => (m.edge || "clamp") === x);
    if (k === "show") return chipsOf([["arrows", "Стрелки"]], "mbx", () => mbShow.arrows);
    if (k === "brush") return chipsOf([["brush", "Кисть"], ["erase", "Ластик"], ["clear", "Очистить", !m.protect?.length]], "mbx", (x) => mbShow.brush === (x === "brush" ? "paint" : x));
    return "";
  };
  const b0 = () => $("#pick-body");
  const resizeWin = () => requestAnimationFrame(() => requestAnimationFrame(() => {   // the window is only as tall as its tab (owner: no empty space)
    const sheet = $("#sheet-pick"), h = sheet.querySelector(".sheet")?.offsetHeight || 300; $("#screen-editor").style.setProperty("--mk-h", `${h}px`); fitStage(); }));
  const XF = [["type", "Вид"], ["amt", "Сила"], ["ang", "Угол"], ["c", "Центр"], ["rgb", "RGB"], ["curve", "Кривая"]];
  const fxVal = (k) => { const f = it.bfx || {}; return k === "type" ? (f.on ? BFX_TYPES.find((x) => x[0] === f.type)?.[1] : "Выкл") : k === "amt" ? `${Math.round(getProp(it, "bfx.amt", localOf(it)))}%`
    : k === "ang" ? `${Math.round(f.ang || 0)}°` : k === "c" ? `${Math.round((f.cx ?? 0.5) * 100)}:${Math.round((f.cy ?? 0.5) * 100)}` : k === "rgb" ? `${Math.round(f.rgb || 0)}%`
    : k === "curve" ? `${it.kf?.["bfx.amt"]?.length || 0} кл.` : ""; };
  const thumbsOf = (wrap) => {   // template tiles show the effect on the user's own frame (owner's choice)
    const src = canvas(), tw = 96, th = Math.max(40, Math.round((96 * src.height) / src.width));
    const base = document.createElement("canvas"); base.width = tw * 2; base.height = th * 2; base.getContext("2d").drawImage(src, 0, 0, base.width, base.height);
    wrap.querySelectorAll("canvas[data-bpc]").forEach((c) => {
      const p = allPre().find((x) => x.id === c.dataset.bpc); if (!p) return;
      const peak = Math.max(...p.keys.map((k) => k[1]));
      const out = bfxRender(base, { type: p.type, ang: p.ang || 0, rgb: p.rgb || 0, cx: it.bfx?.cx ?? 0.5, cy: it.bfx?.cy ?? 0.5 }, peak, false);
      c.width = tw; c.height = th; c.getContext("2d").drawImage(out, 0, 0, tw, th);
    });
  };
  const curveSvg = () => {   // the strength over the whole piece, keys as dots, the line as a mark
    const D = Math.max(0.05, dur()), W = 300, H = 46, ks = it.kf?.["bfx.amt"] || [], lt = localOf(it);
    const pts = []; for (let i = 0; i <= 90; i++) { const x = (i / 90) * D; pts.push(`${((x / D) * W).toFixed(1)},${(H - 4 - (getProp(it, "bfx.amt", x) / 100) * (H - 8)).toFixed(1)}`); }
    return `<svg class="bfx-graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts.join(" ")}"/>${ks.map((k) => `<circle cx="${((k.t / D) * W).toFixed(1)}" cy="${(H - 4 - (k.v / 100) * (H - 8)).toFixed(1)}" r="3"/>`).join("")}<line x1="${((lt / D) * W).toFixed(1)}" x2="${((lt / D) * W).toFixed(1)}" y1="0" y2="${H}"/></svg>`;
  };
  const segAt = () => { const ks = it.kf?.["bfx.amt"] || [], lt = localOf(it); let i = -1; for (let k = 0; k < ks.length - 1; k++) if (ks[k].t <= lt + 1e-4) i = k; return i >= 0 && ks[i + 1] ? ks[i] : null; };
  const CV_EXTRA = [["steps", "Ступени"], ["random", "Случайно"], ["elastic", "Упругость"]];
  function paintFx(b) {
    const fc = b.querySelector("#mb-funcs"), ctl = b.querySelector("#mb-ctl"), f = it.bfx || {};
    if (tab === "pre") {
      fc.innerHTML = ""; fc.dataset.sig = "pre";
      const sig = "pre|" + (plen ?? "") + "|" + lastPre + "|" + preMine + "|" + myBlur().length;
      if (ctlSig !== sig) {
        ctlSig = sig;
        const lp = allPre().find((p) => p.id === lastPre), L = plen ?? lp?.len ?? null, shown = preMine ? myBlur() : allPre();
        ctl.innerHTML = `<div class="mw-ch bfx-mine"><button data-bpm="0" class="${preMine ? "" : "on"}">Все</button><button data-bpm="1" class="${preMine ? "on" : ""}">★ Мои${myBlur().length ? " " + myBlur().length : ""}</button></div>`
          + (shown.length ? `<div class="bfx-tiles mw-scroll">${shown.map((p) => `<button data-bp="${escapeHtml(p.id)}" class="${p.id === lastPre ? "on" : ""}"><canvas data-bpc="${escapeHtml(p.id)}"></canvas><svg viewBox="0 0 60 18" preserveAspectRatio="none"><polyline points="${presetPath(p)}"/></svg><span>${p.mine ? "★ " : ""}${escapeHtml(p.name)}</span></button>`).join("")}</div>`
            : `<p class="mk-hint">Своих пока нет: собери во вкладке «Схема» и нажми «★ В Мои»</p>`)
          + `<div class="mw-ch mw-scroll bfx-len"><em>Длина</em>${[0.25, 0.4, 0.6, 1, 1.5].map((v) => `<button data-bpl="${v}" class="${L === v ? "on" : ""}">${String(v).replace(".", ",")} с</button>`).join("")}<button data-bpl="auto" class="${plen == null ? "on" : ""}">Как в шаблоне</button></div>`;
        requestAnimationFrame(() => thumbsOf(ctl));
      }
      b.querySelector("#mb-hint").textContent = allPre().find((p) => p.id === lastPre)?.why || "Шаблон ставит ключи от линии.";
      return;
    }
    if (tab === "sch") {   // Схема: старт / середина / конец (owner 2026-12-05)
      fc.innerHTML = ""; fc.dataset.sig = "sch";
      const p = { keys: schemeKeys(sch) };
      const row = (n, list, k) => `<div class="sch-row"><em>${n}</em><div class="mw-ch mw-scroll">${list.map(([v, t]) => `<button data-bsc="${k}:${v}" class="${sch[k] === v ? "on" : ""}">${t}</button>`).join("")}</div></div>`;
      ctl.innerHTML = row("Старт", SCH_START, "a") + row("Середина", SCH_MID, "m") + row("Конец", SCH_END, "z")
        + `<div class="sch-row"><em>Вид</em><div class="mw-ch mw-scroll">${BFX_TYPES.filter((x) => x[0] !== "rgb").map(([v, t]) => `<button data-bsc="type:${v}" class="${sch.type === v ? "on" : ""}">${t}</button>`).join("")}<i class="sch-sep"></i>${[0.25, 0.4, 0.5, 0.7, 1].map((v) => `<button data-bsc="len:${v}" class="${sch.len === v ? "on" : ""}">${String(v).replace(".", ",")} с</button>`).join("")}</div></div>`
        + `<div class="sch-go"><svg class="sch-graph" viewBox="0 0 60 18" preserveAspectRatio="none"><polyline points="${presetPath(p)}"/></svg><button class="sch-put" data-bsc="put">Поставить от линии</button><button class="sch-save" data-bsc="save">★ В Мои</button></div>`;
      ctlSig = "";
      b.querySelector("#mb-hint").textContent = "";
      return;
    }
    const sig = "fx|" + XF.map((x) => x[0]).join();
    if (fc.dataset.sig !== sig) { fc.dataset.sig = sig; fc.innerHTML = XF.map(([k, n]) => `<button data-bxf="${k}">${n}<b></b></button>`).join(""); }
    for (const [k] of XF) { const x = fc.querySelector(`[data-bxf="${k}"]`); x.classList.toggle("on", k === xsel); x.querySelector("b").textContent = fxVal(k);
      x.classList.toggle("dim", k !== "type" && (!f.on || (k === "c" && !["zoom", "spin"].includes(f.type)) || (k === "ang" && !["dir", "rgb"].includes(f.type)))); }
    const csig = "x|" + xsel + "|" + JSON.stringify([f.on, f.type, (f.rgb || 0) > 0, segAt()?.t, segAt()?.c, String(segAt()?.e), it.kf?.["bfx.amt"]?.length, mbShow.center]);
    if (ctlSig !== csig) {
      ctlSig = csig;
      const sl = (k, mn, mx, st) => `<div class="mb-sl"><input type="range" class="range" data-bxr="${k}" min="${mn}" max="${mx}" step="${st}"><em id="bx-v"></em></div>`;
      const ch = (arr, attr, cur) => `<div class="mw-ch mw-scroll">${arr.map(([k, n]) => `<button data-${attr}="${k}" class="${cur(k) ? "on" : ""}">${n}</button>`).join("")}</div>`;
      ctl.innerHTML = xsel === "type" ? ch([["off", "Выкл"], ...BFX_TYPES], "bxt", (k) => (k === "off" ? !f.on : f.on && f.type === k))
        : xsel === "amt" ? sl("amt", 0, 100, 1) : xsel === "rgb" ? sl("rgb", 0, 100, 1)
        : xsel === "ang" ? sl("ang", 0, 360, 1) + ch([[0, "→ 0°"], [45, "↘ 45°"], [90, "↓ 90°"], [135, "↙ 135°"]], "bxa", (v) => Number(v) === Math.round(f.ang || 0))
        : xsel === "c" ? ch([["pick", "Нажми на картинку"], ["0.5,0.5", "Центр"], ["0.5,0.3", "Верх"], ["0.5,0.7", "Низ"], ["0.3,0.5", "Лево"], ["0.7,0.5", "Право"]], "bxc", (k) => (k === "pick" ? mbShow.center : k === `${f.cx ?? 0.5},${f.cy ?? 0.5}`))
        : xsel === "curve" ? `<div class="bfx-cv">${curveSvg()}</div>` + ch([...CURVE_PRESETS.map((c) => [c.id, c.name]), ...CV_EXTRA, ["clear", "Убрать ключи"]], "bxcv",
            (k) => { const s0 = segAt(); if (!s0) return false; const c = CURVE_PRESETS.find((x) => x.id === k); return c ? !s0.c && String(s0.e || SMOOTH) === String(c.e) : s0.c === k; })
        : "";
    }
    const r = ctl.querySelector("[data-bxr]");
    if (r) { const k = r.dataset.bxr, v = k === "amt" ? Math.round(getProp(it, "bfx.amt", localOf(it))) : Math.round(f[k] || 0);
      if (document.activeElement !== r) r.value = v; rangeP(r); ctl.querySelector("#bx-v").textContent = `${v}${k === "ang" ? "°" : "%"}`; }
    const g = ctl.querySelector(".bfx-cv"); if (g) g.innerHTML = curveSvg();
    ctl.classList.toggle("mb-off", xsel !== "type" && !f.on);
    b.querySelector("#mb-hint").textContent = { type: "Работает на любом видео, даже без движения", amt: "Сила ставится ключом: со звездой меняется только этот ключ",
      ang: "Куда смазывать: 0° вправо, 90° вниз", c: "Откуда идёт зум или вращение", rgb: "Красный и синий расходятся в стороны", curve: segAt() ? "Кривая между ключами под линией" : "Поставь линию между двумя ключами силы" }[xsel] || "";
  }
  function clickFx(e, d) {
    const bp = d("bp")?.bp, bpl = d("bpl")?.bpl, bpm = d("bpm")?.bpm, bsc = d("bsc")?.bsc;
    if (bpm != null) { preMine = bpm === "1"; return true; }
    if (bsc) {
      const [k, v] = bsc.split(":");
      if (k === "put" || k === "save") {
        const P = { id: `my${Date.now().toString(36)}`, name: schemeName(sch, true), type: sch.type, ang: FX().ang || 0, len: sch.len, keys: schemeKeys(sch), mine: true, why: "Своя схема" };
        if (k === "save") { const list = myBlur(); list.unshift(P); localStorage.setItem("eframe.myBlur", JSON.stringify(list.slice(0, 40))); ui.toast("Сохранено в «★ Мои»"); return true; }
        const end = applyPreset(it, P, localOf(it), sch.len, dur()); lastPre = null;
        ui.toast(`${P.name} · ${String(+(end - Math.min(localOf(it), dur())).toFixed(2)).replace(".", ",")} с`); return true;
      }
      sch[k] = k === "len" ? Number(v) : v; return true;
    }
    if (bpl) { plen = bpl === "auto" ? null : Number(bpl); return true; }
    if (bp) {
      const p = allPre().find((x) => x.id === bp); if (!p) return false;
      const L = plen ?? p.len, end = applyPreset(it, p, localOf(it), L, dur());
      lastPre = p.id; ui.toast(`${p.name} · ${String(+(end - Math.min(localOf(it), dur())).toFixed(2)).replace(".", ",")} с`);
      return true;
    }
    const xf = d("bxf")?.bxf; if (xf) { xsel = xf; if (xf !== "c") mbShow.center = false; resizeWin(); return true; }
    const xt = d("bxt")?.bxt; if (xt) { if (xt === "off") FX().on = false; else Object.assign(FX(), { on: true, type: xt }); return true; }
    const xa = d("bxa")?.bxa; if (xa != null) { FX().ang = Number(xa); return true; }
    const xc = d("bxc")?.bxc; if (xc) { if (xc === "pick") { mbShow.center = !mbShow.center; pause(); } else { const [cx, cy] = xc.split(",").map(Number); Object.assign(FX(), { cx, cy }); mbShow.center = false; } return true; }
    const cv = d("bxcv")?.bxcv;
    if (cv) {
      if (cv === "clear") { if (it.kf) delete it.kf["bfx.amt"]; return true; }
      const s0 = segAt(); if (!s0) { ui.toast("Поставь линию между двумя ключами"); return false; }
      const c = CURVE_PRESETS.find((x) => x.id === cv);
      if (c) { s0.e = [...c.e]; delete s0.c; delete s0.n; } else { s0.c = cv; s0.n = cv === "random" ? 8 : 4; }
      return true;
    }
    return false;
  }
  mbShow.bfxItem = it;
  openMkWindow(it, {
    title: "Моушн-блюр",
    html: `<div class="mw-body mb-one"><div class="mb-tabs" id="mb-tabs"><button data-mbt="pre">Шаблоны</button><button data-mbt="sch">Схема</button><button data-mbt="fx">Эффект</button><button data-mbt="move">По движению</button></div><div class="mk-chips" id="mb-funcs"></div><div class="mb-ctl" id="mb-ctl"></div><p class="mk-hint" id="mb-hint"></p></div>`,
    paint: (b) => {
      b.querySelectorAll("[data-mbt]").forEach((x) => x.classList.toggle("on", x.dataset.mbt === tab));
      b.querySelector(".mb-one").dataset.tab = tab;
      if (tab !== "move") return paintFx(b);
      const m = it.mblur || {}, on = !!m.on, list = funcs();
      if (!list.some((f) => f[0] === fsel)) fsel = "amt";
      const fc = b.querySelector("#mb-funcs");
      const sig = list.map((f) => f[0]).join();
      if (fc.dataset.sig !== sig) { fc.dataset.sig = sig; fc.innerHTML = list.map(([k, n]) => `<button data-mbf="${k}">${n}<b></b></button>`).join(""); }
      for (const [k, , v] of list) { const x = fc.querySelector(`[data-mbf="${k}"]`); x.classList.toggle("on", k === fsel); x.querySelector("b").textContent = v;
        x.classList.toggle("dim", k !== "what" && k !== "pre" && (!on || (VIDONLY.includes(k) && !vid()))); }
      const ctl = b.querySelector("#mb-ctl"), csig = fsel + "|" + JSON.stringify([m.on, m.keys, m.inner, m.phase, m.q, m.smooth, m.edge, m.shutter, mbShow.arrows, mbShow.brush, !!m.protect?.length, mbOwn().length, list.find((f) => f[0] === "pre")[2]]);
      if (ctlSig !== csig) { ctlSig = csig; ctl.innerHTML = ctlHtml(fsel); }
      const r = ctl.querySelector("[data-mbr]");
      if (r) { if (document.activeElement !== r) r.value = valOf(fsel); rangeP(r); ctl.querySelector("#mb-v").textContent = `${valOf(fsel)}${SLD[fsel][3]}`; }
      ctl.classList.toggle("mb-off", fsel !== "what" && fsel !== "pre" && (!on || (VIDONLY.includes(fsel) && !vid())));
      b.querySelector("#mb-hint").textContent = { thr: "Медленное движение остаётся чётким, смаз только на рывках", rgb: "Красный уходит вперёд, синий тянется сзади",
        shutter: "Сколько от кадра длится смаз: 180° — как в кино", pre: mbOwn().length ? "Долгое нажатие на «Мой» — удалить" : "«+ Свой» запомнит твои настройки", brush: "Води пальцем по картинке", show: "Держи палец на картинке — кадр без блюра",
        edge: "Что брать за краем кадра при сильном смазе" }[fsel] || (VIDONLY.includes(fsel) && !vid() ? "Работает в режиме «Видео»" : "");
    },
    input: (e) => {
      const xk = e.target.dataset.bxr;
      if (xk) { FX().on = true; const v = Number(e.target.value);
        if (xk === "amt") setProp(it, "bfx.amt", v, localOf(it), project.fps); else if (xk === "plen") plen = v; else FX()[xk] = v; return true; }
      const k = e.target.dataset.mbr; if (!k) return false;
      M().on = true;
      if (k === "amt") setProp(it, "mb.amt", Number(e.target.value), localOf(it), project.fps); else M()[k] = Number(e.target.value);
      return true;
    },
    click: (e) => {
      const d = (k) => e.target.closest(`[data-${k}]`)?.dataset;
      const tb = d("mbt")?.mbt;
      if (tb) { if (tb !== tab) { tab = tab === tb ? tab : tb; ctlSig = ""; b0().querySelector("#mb-funcs").dataset.sig = ""; mbShow.center = false; resizeWin(); } return true; }
      if (tab !== "move") return clickFx(e, d);
      const f = d("mbf")?.mbf;
      if (f) { fsel = f; return true; }
      const pre = d("mbpre")?.mbpre, ed = d("mbe")?.mbe;
      if (ed) { M().edge = ed; return true; }
      if (pre === "save") {
        const m = M(), list = mbOwn();
        list.push(Object.fromEntries(MB_KEYS.map((k) => [k, k === "amt" ? valOf("amt") : m[k] ?? MB_DEF[k]])));
        localStorage.setItem("eframe.mbPresets", JSON.stringify(list)); ui.toast(`Сохранено: Мой ${list.length}`); return true;
      }
      if (pre) {
        const p = pre[0] === "b" ? MB_PRESETS[Number(pre.slice(1))]?.[1] : mbOwn()[Number(pre.slice(1))];
        if (!p) return false;
        const m = M(); m.on = true; if (m.keys === false && !m.inner) m.keys = true;
        for (const k of MB_KEYS) if (k !== "amt") m[k] = p[k] ?? MB_DEF[k];
        setProp(it, "mb.amt", p.amt ?? 100, localOf(it), project.fps);
        return true;
      }
      const w = d("mb")?.mb, s = d("mbs")?.mbs, ph = d("mbp")?.mbp, q = d("mbq")?.mbq, sm = d("mbsm")?.mbsm, x = d("mbx")?.mbx;
      if (w) {
        const m = M();
        if (!m.on) { m.on = true; m.keys = false; m.inner = false; }
        m[w] = !(w === "keys" ? m.keys !== false : m[w]);
        if (w === "inner" && m.inner) ui.toast("На ходу смаз лёгкий, на паузе полный");
        if (!m.keys && !m.inner) m.on = false;
        return true;
      }
      if (s) { M().on = true; M().shutter = Number(s); return true; }
      if (ph) { M().phase = ph; return true; }
      if (q) { M().q = q; return true; }
      if (sm != null) { M().smooth = Number(sm); return true; }
      if (x === "arrows") { mbShow.arrows = !mbShow.arrows; return true; }
      if (x === "brush" || x === "erase") { const md = x === "brush" ? "paint" : "erase"; mbShow.brush = mbShow.brush === md ? false : md; if (mbShow.brush) pause(); return true; }
      if (x === "clear") { M().protect = []; return true; }
      return false;
    },
    reset: () => { if (tab !== "move") { delete it.bfx; if (it.kf?.["bfx.amt"]) delete it.kf["bfx.amt"]; if (it.bk?.["bfx.amt"]) delete it.bk["bfx.amt"]; lastPre = null; ctlSig = ""; return; }
      it.mblur = { on: false, keys: true, inner: isVid, amt: 100, shutter: 120, phase: "center", q: "auto" }; if (it.kf?.["mb.amt"]) delete it.kf["mb.amt"]; if (it.bk?.["mb.amt"]) delete it.bk["mb.amt"]; },
  });
  const sheet = $("#sheet-pick"), prevHide = sheet._onHide;
  sheet.querySelector("#mb-ctl")?.addEventListener("contextmenu", (e) => {   // long press on «Мой N» = delete it
    const o = e.target.closest('[data-mbpre^="o"]'); if (!o) return;
    e.preventDefault(); const list = mbOwn(); list.splice(Number(o.dataset.mbpre.slice(1)), 1);
    localStorage.setItem("eframe.mbPresets", JSON.stringify(list)); ui.buzz(); ui.toast("Пресет удалён"); o.remove(); ctlSig = "";
  });
  sheet._onHide = () => { mbShow.id = null; mbShow.arrows = false; mbShow.brush = false; mbShow.hold = false; mbShow.center = false; mbShow.bfxItem = null; prevHide?.(); if (project) draw(); };
  setupMbBrush();
}
/* «Не смазывать» brush: the finger on the picture paints soft circles in the video's own coordinates (u, v of the frame). */
let mbBrushOn = false;
function setupMbBrush() {
  if (mbBrushOn) return; mbBrushOn = true;
  const scr = $("#screen-editor");
  let g = null, raf = 0;
  const item = () => mbShow.brush && project?.layers?.find((x) => x.id === mbShow.id);
  const at = (e) => {
    const l0 = item(); if (!l0) return null;
    const c = canvas(), r = c.getBoundingClientRect(), local = localOf(l0), l = layerAt(l0, local);
    const px = ((e.clientX - r.left) / r.width) * c.width, py = ((e.clientY - r.top) / r.height) * c.height;
    const box = layerBox(c.getContext("2d"), l, c.width, c.height), [u, v] = frameToBox(l, box, c.width, c.height, px, py);
    return { l0, u, v, rad: 0.06 };
  };
  const paint = (e) => {
    const p = at(e); if (!p || p.u < -0.1 || p.u > 1.1 || p.v < -0.1 || p.v > 1.1) return;
    const list = (p.l0.mblur.protect ??= []);
    if (mbShow.brush === "erase") p.l0.mblur.protect = list.filter(([u, v]) => Math.hypot(u - p.u, (v - p.v) * 1.6) > p.rad * 1.2);
    else {
      const last = list[list.length - 1];
      if (!last || Math.hypot(last[0] - p.u, last[1] - p.v) > p.rad * 0.35) list.push([+p.u.toFixed(3), +p.v.toFixed(3), p.rad]);
      if (list.length > 600) list.splice(0, list.length - 600);
    }
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
  };
  let hold = null;   // До / после: a finger held on the picture (no brush) shows the frame without blur
  scr.addEventListener("pointerdown", (e) => {
    if (mbShow.center && mbShow.bfxItem && e.target.closest?.(".stage-wrap")) {   // Блюр-эффект «Центр»: tap the picture
      const c = canvas(), r = c.getBoundingClientRect();
      const cx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), cy = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      Object.assign(mbShow.bfxItem.bfx ??= { on: true, type: "zoom", amt: 60 }, { cx: +cx.toFixed(3), cy: +cy.toFixed(3) });
      e.stopPropagation(); e.preventDefault(); mbShow.center = false; commit(); draw(); $(`#pick-body [data-bxf="c"]`)?.click(); return;
    }
    if (mbShow.id && !mbShow.brush && e.target.closest?.(".stage-wrap") && project?.layers?.some((x) => x.id === mbShow.id && x.mblur?.on)) {
      e.stopPropagation(); e.preventDefault(); hold = e.pointerId; mbShow.hold = true; ui.buzz?.(); draw(); return;
    }
    if (!item() || !e.target.closest?.(".stage-wrap")) return;
    e.stopPropagation(); e.preventDefault();
    g = e.pointerId; paint(e);
  }, true);
  scr.addEventListener("pointermove", (e) => { if (g !== e.pointerId || !item()) return; e.stopPropagation(); paint(e); }, true);
  const up = (e) => {
    if (hold === e.pointerId) { hold = null; mbShow.hold = false; e.stopPropagation(); draw(); return; }
    if (g !== e.pointerId) return; g = null; e.stopPropagation(); commit();
  };
  scr.addEventListener("pointerup", up, true); scr.addEventListener("pointercancel", up, true);
}

/* Сетка (owner 2026-12-03, split screen like FOCUS/PRESSURE reels): pick a layout, tap a cell - the video fills that
   cell (scale to cover + a rectangle mask at the cell). The values before are kept in it.grid.prev for «Сброс». */
/* a cell = [x, y, w, h] (rectangle), or { o: [x, y, w, h] } (circle inside that box), or { poly: [[u, v], ...] } (any
   shape, parts of the frame) - owner 2026-12-05: «другие виды сеток» */
const R3 = 1 / 3;
const GRID_LAYS = [
  { id: "2v", cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
  { id: "2h", cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  { id: "3v", cells: [[0, 0, 1, R3], [0, R3, 1, R3], [0, 2 * R3, 1, R3]] },
  { id: "3h", cells: [[0, 0, R3, 1], [R3, 0, R3, 1], [2 * R3, 0, R3, 1]] },
  { id: "4", cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: "1+2", cells: [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: "2+1", cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1, 0.5]] },
  { id: "L+2", cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: "4v", cells: [[0, 0, 1, 0.25], [0, 0.25, 1, 0.25], [0, 0.5, 1, 0.25], [0, 0.75, 1, 0.25]] },
  { id: "6", cells: [0, 1, 2].flatMap((r) => [[0, r * R3, 0.5, R3], [0.5, r * R3, 0.5, R3]]) },
  { id: "9", cells: [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [c * R3, r * R3, R3, R3])) },
  { id: "d2", cells: [{ poly: [[0, 0], [1, 0], [1, 0.38], [0, 0.62]] }, { poly: [[0, 0.62], [1, 0.38], [1, 1], [0, 1]] }] },
  { id: "d3", cells: [{ poly: [[0, 0], [1, 0], [1, 0.22], [0, 0.42]] }, { poly: [[0, 0.42], [1, 0.22], [1, 0.58], [0, 0.78]] }, { poly: [[0, 0.78], [1, 0.58], [1, 1], [0, 1]] }] },
  { id: "x", cells: [{ poly: [[0, 0], [1, 0], [0.5, 0.5]] }, { poly: [[1, 0], [1, 1], [0.5, 0.5]] }, { poly: [[1, 1], [0, 1], [0.5, 0.5]] }, { poly: [[0, 1], [0, 0], [0.5, 0.5]] }] },
  { id: "o", cells: [[0, 0, 1, 1], { o: [0.15, 0.3, 0.7, 0.4] }] },
  { id: "o2", cells: [[0, 0, 1, 1], { o: [0.1, 0.12, 0.8, 0.36] }, { o: [0.1, 0.52, 0.8, 0.36] }] },
];
/** box [x, y, w, h] of a cell in parts of the frame */
const cellBox = (c) => Array.isArray(c) ? c : c.o ? c.o : (() => { const xs = c.poly.map((p) => p[0]), ys = c.poly.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys); return [x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0]; })();
const GRID_PROPS = ["x", "y", "scale", "rotation", "sx", "sy"];
function gridPlace(it, lay, cell, gap) {
  const W = project.width, H = project.height, ctx = canvas().getContext("2d");
  if (!it.grid) it.grid = { prev: { ...Object.fromEntries(GRID_PROPS.map((k) => [k, it[k]])), mask: it.mask, masks: it.masks,
    kf: Object.fromEntries(GRID_PROPS.filter((k) => it.kf?.[k]).map((k) => [k, it.kf[k]])) } };
  const C = GRID_LAYS.find((l) => l.id === lay).cells[cell], [cx, cy, cw0, ch0] = cellBox(C);
  const g = gap / 2, cw = cw0 * W - (cx > 0 ? g : 0) - (cx + cw0 < 0.999 ? g : 0), ch = ch0 * H - (cy > 0 ? g : 0) - (cy + ch0 < 0.999 ? g : 0);
  const mx = cx * W + (cx > 0 ? g : 0) + cw / 2, my = cy * H + (cy > 0 ? g : 0) + ch / 2;
  const s0 = it.scale; it.scale = 1; const b1 = layerBox(ctx, it, W, H); it.scale = s0;
  const s = Math.max(cw / b1.w, ch / b1.h), base = s * Math.min(b1.w, b1.h), bw = b1.w * s, bh = b1.h * s;
  for (const k of GRID_PROPS) { if (it.kf) delete it.kf[k]; if (it.bk) delete it.bk[k]; }
  Object.assign(it, { x: mx / W, y: my / H, scale: s, rotation: 0, sx: 1, sy: 1 });
  const M0 = { mode: "add", x: 0, y: 0, rot: 0, feather: 0, round: 0, op: 100, exp: 0, invert: false, grid: 1 };
  if (C.poly) {   // a slanted or triangle cell: the outline as straight pen points around the picture centre (gap shrinks it a little)
    const k = gap ? 1 - (gap * 1.5) / Math.min(cw, ch) : 1;
    it.mask = { ...M0, type: "pen", bz: true, w: 1, h: 1, pts: C.poly.map(([u, v]) => [((u * W - mx) * k) / bw, ((v * H - my) * k) / bh, 0, 0]) };
  } else if (C.o) { const d = Math.min(cw, ch); it.mask = { ...M0, type: "circle", w: d / base, h: d / base, pts: [] }; }
  else it.mask = { ...M0, type: "rect", w: cw / base, h: ch / base, round: it.grid.round || 0, pts: [] };
  it.masks = [];
  Object.assign(it.grid, { lay, cell, gap });
}
function gridOff(it) {
  const p = it.grid?.prev; if (!p) return;
  for (const k of GRID_PROPS) it[k] = p[k];
  it.mask = p.mask; it.masks = p.masks;
  if (Object.keys(p.kf).length) it.kf = { ...(it.kf || {}), ...p.kf };
  delete it.grid;
}
function openGridWin(it) {
  const ar = project.width / project.height;
  const pic = (lay, big) => `<svg viewBox="0 0 ${big ? 100 * ar : 24 * ar} ${big ? 100 : 24}" class="${big ? "gr-big" : ""}" width="${big ? Math.round(76 * ar) : Math.round(26 * ar)}" height="${big ? 76 : 26}">${lay.cells.map((C, i) => {
    const [x, y, w, h] = cellBox(C), S = big ? 100 : 24, X = x * S * ar, Y = y * S, Ww = w * S * ar, Hh = h * S, p = big ? 2 : 1, at = big ? `data-gcell="${i}" ` : "";
    const shape = C.poly ? (() => { const cxp = C.poly.reduce((a, q) => a + q[0], 0) / C.poly.length, cyp = C.poly.reduce((a, q) => a + q[1], 0) / C.poly.length;   // pulled to its centre a little = a gap
        return `<polygon ${at}points="${C.poly.map(([u, v]) => `${((u + (cxp - u) * 0.04) * S * ar).toFixed(1)},${((v + (cyp - v) * 0.04) * S).toFixed(1)}`).join(" ")}"/>`; })()
      : C.o ? (() => { const r = Math.min(Ww, Hh) / 2 - p; return `<circle ${at}cx="${X + Ww / 2}" cy="${Y + Hh / 2}" r="${r}"/>`; })()
      : `<rect ${at}x="${X + p}" y="${Y + p}" width="${Ww - 2 * p}" height="${Hh - 2 * p}" rx="${big ? 3 : 1.5}"/>`;
    const lx = C.poly ? C.poly.reduce((a, q) => a + q[0], 0) / C.poly.length * S * ar : X + Ww / 2, ly = C.poly ? C.poly.reduce((a, q) => a + q[1], 0) / C.poly.length * S : Y + Hh / 2;
    return shape + (big ? `<text x="${lx}" y="${ly}" font-size="${Math.min(Ww, Hh, 30) * 0.42}">${i + 1}</text>` : ""); }).join("")}</svg>`;
  let lay = it.grid?.lay || "2v", gap = it.grid?.gap || 0;
  openMkWindow(it, {
    title: "Сетка",
    html: `<div class="mw-body gr-body"><div class="gr-top"><div class="gr-lays">${GRID_LAYS.map((l) => `<button data-glay="${l.id}" aria-label="Сетка ${l.cells.length}">${pic(l)}</button>`).join("")}</div>
      <div class="gr-cells" id="gr-cells" title="Нажми на часть"></div></div>
      <div class="mw-ch gr-gap"><span class="mw-l">Зазор</span>${[0, 4, 8, 16].map((q) => `<button data-ggap="${q}">${q ? q + " px" : "Нет"}</button>`).join("")}</div></div>`,
    paint: (b) => {
      b.querySelectorAll("[data-glay]").forEach((x) => x.classList.toggle("on", x.dataset.glay === lay));
      const L = GRID_LAYS.find((l) => l.id === lay), box = b.querySelector("#gr-cells");
      if (box.dataset.lay !== lay) { box.innerHTML = pic(L, true); box.dataset.lay = lay; }
      box.querySelectorAll("[data-gcell]").forEach((r) => r.classList.toggle("on", it.grid?.lay === lay && Number(r.dataset.gcell) === it.grid.cell));
      b.querySelectorAll("[data-ggap]").forEach((x) => x.classList.toggle("on", Number(x.dataset.ggap) === gap));
    },
    click: (e) => {
      const l = e.target.closest("[data-glay]")?.dataset.glay;
      if (l) { lay = l; return true; }
      const c = e.target.closest("[data-gcell]")?.dataset.gcell;
      if (c != null) { gridPlace(it, lay, Number(c), gap); return true; }
      const gp = e.target.closest("[data-ggap]")?.dataset.ggap;
      if (gp != null) { gap = Number(gp); if (it.grid) gridPlace(it, it.grid.lay, it.grid.cell, gap); return true; }
      return false;
    },
    reset: () => { gridOff(it); gap = 0; },
  });
}

/* ---------- Вырезать героя (owner 2026-12-04, «теперь ИИ»): anime-seg finds the character in every frame (segment.js);
   the layer shows only the hero (or only the background), soft edge, and «Текст за героем» puts a cut copy on top. ---------- */
const CUT_FPS = [[12, "12 к/с · быстро"], [24, "24 к/с"], [0, "Все кадры"]];
function cutRange(l) { const a = srcTime(l, 0), b = srcTime(l, l.duration); return [Math.min(a, b), Math.max(a, b)]; }
function openCutWin(l) {
  if (!AI_ENABLED) return ui.toast("Удалить фон скоро: ИИ пока отложен");
  const v = l.kind === "video";
  let fpsSel = l.cut?.fps || 12, run = null, tap = null;   // tap: { taps: [[u,v,label]], mode 1|0, mask, busy, s }
  if (![12, 24].includes(fpsSel)) fpsSel = l.cut?.fps ? 0 : 12;
  const fpsOf = () => fpsSel || project.fps || 30;
  const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? "" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "а" : "ов");
  const frames = () => { const [a, b] = cutRange(l); return Math.ceil((b - a) * fpsOf()); };
  const estimate = (per) => { if (!v) return "≈ 2 сек"; const n = frames(), sec = Math.ceil(n * per); return `${n} кадр${plural(n)} · ≈ ${sec > 90 ? Math.ceil(sec / 60) + " мин" : sec + " сек"}`; };
  const html = () => {
    if (run) return `<div class="trk"><div class="trk-run"><b id="cut-pc">${run.tap ? "Веду героя" : "Ищу героя"}… 0 %</b><div class="trk-bar"><i id="cut-bar"></i></div>
      <div class="trk-meta"><span id="cut-fr">Кадр 0</span><span id="cut-eta"></span></div></div><button class="trk-stop" data-cu="stop">■ Стоп</button></div>`;
    if (tap) return `<div class="mw-body cut">
      <p class="cut-h" id="cut-st">Тапни по герою на картинке. Ещё тап — добавить часть</p>
      <div class="mw-ch"><button data-tm="1">+ Герой</button><button data-tm="0">− Не герой</button><button data-cu="undo">Отменить</button></div>
      <button class="cut-go" data-cu="follow"><b>${v ? "Вести по видео" : "Готово"}</b><em id="cut-est">${v ? estimate(1.6) : ""}</em></button></div>`;
    if (!l.cut?.n) return `<div class="mw-body cut">
      ${v ? `<div class="mw-ch">${CUT_FPS.map(([f, n]) => `<button data-cf="${f}">${n}</button>`).join("")}</div>` : ""}
      <div class="cut-two"><button class="cut-go" data-cu="tap"><b>Тапнуть по герою</b><em>любой</em></button><button class="cut-alt" data-cu="go"><b>Авто</b><em>аниме</em></button></div></div>`;
    const lost = l.cut.lostAt != null;
    return `<div class="mw-body cut">
      <div class="cut-top"><canvas id="cut-th" width="160" height="90"></canvas><p id="cut-info"></p></div>
      <div class="mw-ch"><button data-ci="0">Герой</button><button data-ci="1">Фон</button><button data-cu="off" class="cut-off">${l.cut.on ? "Выкл" : "Вкл"}</button></div>
      <div class="cut-soft"><span>Мягкость края</span><input type="range" class="range" id="cut-soft" min="0" max="6" step="0.5"><em id="cut-soft-v"></em></div>
      <div class="mw-ch">${lost ? '<button data-cu="retap" class="on">Тапнуть тут</button>' : '<button data-cu="hero">Текст за героем</button>'}<button data-cu="redo">Заново</button><button data-cu="del">Убрать</button></div></div>`;
  };
  const sheetIs = () => $("#sheet-pick")?._target === l && !$("#sheet-pick").classList.contains("hidden");
  const rebuild = () => { const b = $("#pick-body"), h = b.querySelector(".fx-head"); b.querySelectorAll(":scope > :not(.fx-head)").forEach((n) => n.remove()); h.insertAdjacentHTML("afterend", html()); paint(b);
    requestAnimationFrame(() => { const h2 = $("#sheet-pick .sheet")?.offsetHeight; if (h2) { $("#screen-editor").style.setProperty("--mk-h", `${h2}px`); fitStage(); renderTimeline(); paintOv(); } }); };
  /* the picture on screen <-> parts of the video frame (same maths as Захват объекта) */
  const geo = () => {
    const c = canvas(), r = c.getBoundingClientRect(), wr = $(".stage-wrap").getBoundingClientRect();
    const L = layerAt(l, localOf(l)), box = mediaBox(L, c.width, c.height), k = r.width / c.width;
    return { cx: r.left - wr.left + L.x * c.width * k, cy: r.top - wr.top + L.y * c.height * k, rot: (L.rotation || 0) * Math.PI / 180,
      kx: (L.sx ?? 1) * k * box.w, ky: (L.sy ?? 1) * k * box.h, flip: L.flipX };
  };
  let ov = $("#cut-ov");
  if (!ov) { ov = document.createElement("canvas"); ov.id = "cut-ov"; $(".stage-wrap").appendChild(ov); }
  const paintOv = () => {
    if (!tap) { ov.classList.add("hidden"); return; }
    ov.classList.remove("hidden");
    const wr = $(".stage-wrap").getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (ov.width !== Math.round(wr.width * dpr) || ov.height !== Math.round(wr.height * dpr)) { ov.width = Math.round(wr.width * dpr); ov.height = Math.round(wr.height * dpr); }
    const x = ov.getContext("2d"), g = geo();
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, ov.width, ov.height);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.translate(g.cx, g.cy); x.rotate(g.rot);
    if (tap.maskCv) {   // the hero glows sand, the rest dims
      x.fillStyle = "#0e0f12a6"; x.fillRect(-g.kx / 2, -g.ky / 2, g.kx, g.ky);
      x.globalCompositeOperation = "destination-out"; x.drawImage(tap.maskCv, -g.kx / 2, -g.ky / 2, g.kx, g.ky);
      x.globalCompositeOperation = "source-over";
      if (!tap.tint || tap.tint.src !== tap.maskCv || tap.tint.v !== tap.seq) {   // the hero itself: a light sand veil, seen on dark scenes too
        const c = tap.tint?.c || document.createElement("canvas"); c.width = tap.maskCv.width; c.height = tap.maskCv.height;
        const cx = c.getContext("2d"); cx.drawImage(tap.maskCv, 0, 0); cx.globalCompositeOperation = "source-in"; cx.fillStyle = "#e2c99c55"; cx.fillRect(0, 0, c.width, c.height);
        tap.tint = { c, src: tap.maskCv, v: tap.seq };
      }
      x.drawImage(tap.tint.c, -g.kx / 2, -g.ky / 2, g.kx, g.ky);
    }
    for (const [u, vv, lb] of tap.taps) {
      const px = (u - 0.5) * g.kx, py = (vv - 0.5) * g.ky;
      x.beginPath(); x.arc(px, py, 9, 0, Math.PI * 2); x.fillStyle = lb ? "#e6cfa2" : "#e0675a"; x.fill(); x.lineWidth = 2.5; x.strokeStyle = "#0e0f12"; x.stroke();
      x.beginPath(); x.moveTo(px - 4, py); x.lineTo(px + 4, py); if (lb) { x.moveTo(px, py - 4); x.lineTo(px, py + 4); } x.strokeStyle = "#1b1813"; x.lineWidth = 2; x.stroke();
    }
  };
  const status = (t) => { const el = $("#cut-st"); if (el) el.textContent = t; };
  const ask = async () => {
    if (!tap) return;
    if (!tap.taps.length) { tap.maskCv = null; paintOv(); status("Тапни по герою на картинке. Ещё тап — добавить часть"); return; }
    const my = ++tap.seq;
    try {
      if (!tap.ready) { status("ИИ смотрит кадр…"); await tapPrepare(l, tap.s); tap.ready = true; }
      const r = await tapMask(tap.taps);
      if (!tap || my !== tap.seq) return;
      const c = tap.maskCv && tap.maskCv.width === r.w && tap.maskCv.height === r.h ? tap.maskCv : Object.assign(document.createElement("canvas"), { width: r.w, height: r.h });
      const cx = c.getContext("2d"), im = cx.createImageData(r.w, r.h);
      for (let i = 0; i < r.m.length; i++) { const j = i * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = 255; im.data[j + 3] = r.m[i]; }
      cx.putImageData(im, 0, 0); tap.maskCv = c; tap.mask = r;
      status(tap.taps.length < 2 ? "Есть. Не весь герой? Тапни по недостающей части" : "Тапни ещё, если что-то не так, или «−», чтобы убрать лишнее");
      paintOv();
    } catch (err) { console.error(err); status(String(err?.message || err).slice(0, 90)); }
  };
  ov.onpointerdown = (e) => {
    if (!tap || run) return;
    e.stopPropagation(); e.preventDefault();
    const wr = $(".stage-wrap").getBoundingClientRect(), g = geo(), dx = e.clientX - wr.left - g.cx, dy = e.clientY - wr.top - g.cy;
    const xx = dx * Math.cos(-g.rot) - dy * Math.sin(-g.rot), yy = dx * Math.sin(-g.rot) + dy * Math.cos(-g.rot);
    let u = xx / g.kx + 0.5; const vv = yy / g.ky + 0.5;
    if (u < 0 || u > 1 || vv < 0 || vv > 1) return;
    if (g.flip) u = 1 - u;
    ui.buzz(); tap.taps.push([u, vv, tap.mode]); paintOv(); ask();
  };
  const startTap = () => {
    pause?.();
    const [a, b] = cutRange(l);
    const sNow = v ? Math.max(a, Math.min(b, srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))))) : 0;
    tap = { taps: [], mode: 1, maskCv: null, s: sNow, seq: 0, ready: false };
    tapForget(); rebuild();
    ask();
    // look at the frame right away, so the first tap answers fast
    status("ИИ смотрит кадр…"); tapPrepare(l, sNow).then(() => { if (tap && !tap.taps.length) { tap.ready = true; status("Тапни по герою на картинке. Ещё тап — добавить часть"); } }).catch((err) => status(String(err?.message || err).slice(0, 90)));
  };
  const paint = (b) => {
    b.querySelectorAll("[data-cf]").forEach((x) => x.classList.toggle("on", Number(x.dataset.cf) === fpsSel));
    b.querySelectorAll("[data-tm]").forEach((x) => x.classList.toggle("on", tap && Number(x.dataset.tm) === tap.mode));
    b.querySelectorAll("[data-ci]").forEach((x) => x.classList.toggle("on", !!l.cut?.on && Number(x.dataset.ci) === (l.cut.inv ? 1 : 0)));
    const off = b.querySelector(".cut-off"); if (off && l.cut) { off.textContent = l.cut.on ? "Выкл" : "Вкл"; off.classList.toggle("on", !l.cut.on); }
    const softNow = l.cut ? getProp(l, "cut.soft", localOf(l)) : 0;
    const r = b.querySelector("#cut-soft"); if (r && l.cut && document.activeElement !== r) r.value = softNow;
    const th = b.querySelector("#cut-th");
    if (th && l.cut?.n) { const s0 = l.cut.fps ? srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))) : 0; if (!cutThumb(l.cut, s0, th)) setTimeout(() => sheetIs() && paint(b), 300); }
    const inf = b.querySelector("#cut-info");
    if (inf && l.cut) inf.textContent = l.cut.lostAt != null ? `Потерял героя на ${fmtTime(l.start + invSrc(l, l.cut.lostAt))}: смена кадра? Нажми «Тапнуть тут»`
      : l.cut.tap ? "Что видит ИИ (белое = герой)" : l.cut.ran ? (l.cut.found ? `Что увидел ИИ (белое = герой). Герой найден в ${l.cut.found} из ${l.cut.ran} кадров` : "ИИ не нашёл персонажа: попробуй «Тапнуть по герою»") : "Что увидел ИИ (белое = герой)";
    const sv = b.querySelector("#cut-soft-v"); if (sv) sv.textContent = softNow ? `${softNow}` : "резко";
  };
  const shared = (id) => project.layers.some((x) => (x !== l && x.cut?.id === id) || [x.magic, ...(x.magics || [])].some((m) => m?.id === id));
  const progress = ({ p, i, eta }) => { const pc = Math.round(p * 100), el = $("#cut-pc"); if (!el) return;
    el.textContent = `${run?.tap ? "Веду героя" : "Ищу героя"}… ${pc} %`; $("#cut-bar").style.width = `${pc}%`; $("#cut-fr").textContent = `Кадр ${i + 1}`; $("#cut-eta").textContent = eta ? `≈ ${Math.ceil(eta)} сек` : ""; };
  const go = async () => {   // Авто: the anime model, every frame
    const [a, b] = cutRange(l);
    run = { stop: false }; rebuild();
    const old = l.cut;
    try {
      const cut = await runCut(l, { a, b, fps: fpsOf(), stop: () => run?.stop, onStep: progress });
      if (cut) {
        if (old?.id && !shared(old.id)) deleteCut(old.id);
        l.cut = { ...cut, inv: old?.inv || false, soft: old?.soft ?? 1 };
        commit(); ui.toast(!cut.found ? "ИИ не нашёл персонажа: попробуй «Тапнуть по герою»" : cut.reused ? `Готово. Повторы кадров пропущены: ${cut.reused}` : "Герой вырезан");
      }
    } catch (err) { console.error(err); ui.toast(String(err?.message || err).slice(0, 80)); }
    freeCutEngine();
    run = null; if (sheetIs()) rebuild(); draw();
  };
  const follow = async () => {   // Тап: the picked hero, followed through the video
    if (!tap?.mask) { ui.toast("Сначала тапни по герою"); return; }
    const [a, b] = cutRange(l), taps = tap.taps, t0 = tap.s;
    const keep = tap.extend ? l.cut : null;
    run = { stop: false, tap: true }; const tp = tap; tap = null; paintOv(); rebuild();
    const old = l.cut;
    try {
      const res = await runTap(l, { a: keep ? keep.s0 : a, b, t0: v ? t0 : 0, taps, fps: keep ? keep.fps : fpsOf(), cut: keep, stop: () => run?.stop, onStep: progress, ...(keep ? { a: t0 } : {}) });
      if (res.cut) {
        if (old?.id && old.id !== res.cut.id && !shared(old.id)) deleteCut(old.id);
        l.cut = { ...res.cut, inv: old?.inv || false, soft: old?.soft ?? 1, lostAt: res.lostAt ?? null };
        if (l.cut.lostAt == null) delete l.cut.lostAt;
        commit();
        ui.toast(res.lostAt != null ? "Герой потерян на смене кадра: тапни там ещё раз" : "Герой вырезан");
      } else if (!res.stopped) ui.toast("Не получилось");
    } catch (err) { console.error(err); ui.toast(String(err?.message || err).slice(0, 80)); tap = tp; }
    freeSam();
    run = null; if (sheetIs()) rebuild(); draw();
  };
  openMkWindow(l, {
    title: "Удалить фон",
    html: html(),
    paint,
    onClose: () => { tap = null; tapForget(); ov.classList.add("hidden"); if (run) run.stop = true; },
    click: (e) => {
      const f = e.target.closest("[data-cf]")?.dataset.cf;
      if (f != null) { fpsSel = Number(f); return true; }
      const tm = e.target.closest("[data-tm]")?.dataset.tm;
      if (tm != null) { tap.mode = Number(tm); return true; }
      const ci = e.target.closest("[data-ci]")?.dataset.ci;
      if (ci != null) { l.cut.inv = ci === "1"; l.cut.on = true; draw(); return true; }
      const a = e.target.closest("[data-cu]")?.dataset.cu;
      if (a === "go") { if (run) return false; go(); return false; }
      if (a === "tap") { startTap(); return false; }
      if (a === "redo") { if (run) return false; if (l.cut?.tap) startTap(); else go(); return false; }
      if (a === "retap") { seek(l.start + invSrc(l, l.cut.lostAt)).then(() => { startTap(); tap.extend = true; }); return false; }
      if (a === "undo") { if (tap?.taps.length) { tap.taps.pop(); paintOv(); ask(); } return false; }
      if (a === "follow") { if (run) return false; follow(); return false; }
      if (a === "stop") { if (run) run.stop = true; return false; }
      if (a === "off") { l.cut.on = !l.cut.on; draw(); return true; }
      if (a === "del") { if (!shared(l.cut.id)) deleteCut(l.cut.id); delete l.cut; commit(); rebuild(); draw(); ui.toast("Вырез убран"); return false; }
      if (a === "hero") {
        const copy = structuredClone(l); copy.id = ui.uid(); delete copy.fam; delete copy.lane;
        copy.cut = { ...l.cut, on: true, inv: false };
        project.layers.push(copy);   // on top of everything: the text already added stays behind the hero
        commit(); renderTimeline(); draw();
        ui.toast(project.layers.some((x) => x.type === "text") ? "Герой поверх текста" : "Копия героя сверху: текст ставь под неё");
        return false;
      }
      return false;
    },
    input: (e) => { if (e.target.id === "cut-soft") { setProp(l, "cut.soft", Number(e.target.value), localOf(l), project.fps); draw(); return true; } return false; },
    reset: () => { if (tap) { tap.taps = []; tap.maskCv = null; tap.seq++; paintOv(); return; } if (l.cut) { dropKeys(l, ["cut.soft"]); l.cut.inv = false; l.cut.soft = 1; l.cut.on = true; } },
  });
  paint($("#pick-body"));
}

/* ---------- Колдовать (owner's design 2026-12-03, built 2026-12-05): zones by taps, frames with cells (several), a hand-drawn
   pen shape; followed through the video by MobileSAM (segment.js runTap), magic.js makes them glow. Several glows per object
   (item.magic + item.magics), keys on Сила / Размер / Заливка, templates with a live preview on the owner's own frame. ---------- */
let magicTab = "tpl", magicIdx = 0, mgQuery = "";   // owner 2026-12-05: search + 3 tabs (Эффекты / Настройки / Зона)
/* frame shapes (owner 2026-12-05 «другие виды сеток»): the square asks the AI what is inside, other shapes are the zone itself */
const MG_SHAPES = [["rect", "Квадрат · ИИ"], ["oval", "Овал"], ["diamond", "Ромб"], ["hex", "Шестиугольник"], ["star", "Звезда"]];
function shapePoly(b) {
  const sh = b[4] || "rect", cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, rx = (b[2] - b[0]) / 2, ry = (b[3] - b[1]) / 2;
  const ring = (n, f = () => 1, a0 = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = a0 + (i * 2 * Math.PI) / n, r = f(i); return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; });
  if (sh === "oval") return ring(36);
  if (sh === "diamond") return ring(4);
  if (sh === "hex") return ring(6, () => 1, 0);
  if (sh === "star") return ring(10, (i) => (i % 2 ? 0.45 : 1));
  return [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
}
const zonesOf = (tap) => [...tap.objs.filter((o) => o.some((p) => p[2] === 1)),
  ...tap.boxes.map((b) => (!b[4] || b[4] === "rect" ? [[b[0], b[1], 2], [b[2], b[3], 3]] : { pen: shapePoly(b) })),
  ...tap.pens.filter((p) => p.length > 2).map((p) => ({ pen: p }))];
/** removes glow i, its keys too; later glows' keys shift down */
function removeGlow(l, i) {
  const list = magicList(l); list.splice(i, 1);
  for (const st of ["kf", "bk"]) {
    const o = l[st]; if (!o) continue;
    for (const k of MG_KEYS) {
      delete o[magicPre(i) + k];
      for (let j = i + 1; j <= list.length; j++) if (o[magicPre(j) + k]) { o[magicPre(j - 1) + k] = o[magicPre(j) + k]; delete o[magicPre(j) + k]; }
    }
    if (!Object.keys(o).length) delete l[st];
  }
  if (list.length) { l.magic = list[0]; if (list.length > 1) l.magics = list.slice(1); else delete l.magics; } else { delete l.magic; delete l.magics; }
}
function openMagicWin(l) {
  const v = l.kind === "video", isObj = l.type !== "media" || !!l.drawing;   // text, shapes, 3D, drawings: the object itself glows
  let run = null, tap = null;   // tap: { objs, boxes, sel, pens, penCur, tool: tap|box|pen, mode, s, seq, ready, maskCv }
  magicIdx = Math.min(magicIdx, magicList(l).length ? magicList(l).length - 1 : 0);
  const M = () => magicOf(l, magicIdx);
  const objGlow = () => ({ ...magicDefaults(), type: "even", fill: 0, amt: 100, size: 14, appear: "now", obj: true, n: 1, id: "obj", t0: 0, off: false });
  if (isObj && !magicList(l).length) { magicIdx = 0; l.magic = objGlow(); magicTab = "tpl"; commit(); }
  const pre = () => magicPre(magicIdx), local = () => localOf(l), fps = project.fps;
  const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? "" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "а" : "ов");
  const est = () => { if (!v) return ""; const [a, b] = cutRange(l), n = Math.ceil((b - a) * 12), sec = Math.ceil(n * 1.7); return `${n} кадр${plural(n)} · ≈ ${sec > 90 ? Math.ceil(sec / 60) + " мин" : sec + " сек"}`; };
  if (!["tpl", "glow", "zone"].includes(magicTab)) magicTab = "glow";   // old tabs Символ/Появление live in Настройки now
  const chips = () => `<div class="mg-glows">${magicList(l).map((_, i) => `<button data-mgi="${i}" class="${i === magicIdx ? "on" : ""}">✦${i + 1}</button>`).join("")}<button data-mgi="new" class="${magicIdx >= magicList(l).length ? "on" : ""}" aria-label="Ещё свечение">+</button></div>`;
  const list = () => `<div class="mg-head"><label class="mg-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input id="mg-q" type="search" placeholder="Поиск эффекта" autocomplete="off" value="${escapeHtml(mgQuery)}"></label>${chips()}</div>`;
  const tabs = () => `<div class="mw-ch mg-tabs">${[["tpl", "Эффекты"], ["glow", "Настройки"], ["zone", "Зона"]].map(([k, n]) => `<button data-mgt="${k}">${n}</button>`).join("")}</div>`;
  const hit = (n) => !mgQuery.trim() || n.toLowerCase().includes(mgQuery.trim().toLowerCase());
  const tapHint = () => tap.tool === "box" ? "Двигай рамки и углы. «+ Рамка» — ещё одна клетка" : tap.tool === "pen" ? "Веди пальцем по краю зоны или ставь точки тапами" : tap.body ? "Тапни по телу героя: 2-3 тапа — голова, тело, ноги" : "Тапни по глазу. Каждый тап — новая зона: тапни и второй глаз";
  const html = () => {
    if (run) return `<div class="trk"><div class="trk-run"><b id="cut-pc">Веду зону… 0 %</b><div class="trk-bar"><i id="cut-bar"></i></div>
      <div class="trk-meta"><span id="cut-fr">Кадр 0</span><span id="cut-eta"></span></div></div><button class="trk-stop" data-mg="stop">■ Стоп</button></div>`;
    if (tap) return `<div class="mw-body cut">
      <div class="mw-ch mg-tabs"><button data-mgtool="tap">Тап</button><button data-mgtool="box">Клетки</button><button data-mgtool="pen">Перо</button></div>
      <p class="cut-h" id="cut-st">${tapHint()}</p>
      ${tap.tool === "box" ? `<div class="mw-ch mw-scroll">${MG_SHAPES.map(([k, n]) => `<button data-mgsh="${k}">${n}</button>`).join("")}</div><div class="mw-ch"><button data-mg="addbox">+ Рамка</button><button data-mg="delbox">− Убрать рамку</button></div>`
        : tap.tool === "pen" ? `<div class="mw-ch"><button data-mg="penclose">Замкнуть</button><button data-mg="undo">↶ Назад</button></div>`
        : `<div class="mw-ch"><button data-mgm="new">Новая зона</button><button data-mgm="add">+ К зоне</button><button data-mgm="sub">− Убрать</button><button data-mg="undo">↶</button></div>`}
      <button class="cut-go" data-mg="follow"><b>${v ? "Вести по видео" : "Готово"}</b><em>${est()}</em></button></div>`;
    if (!M()?.n && isObj) return `<div class="mw-body cut">${magicList(l).length ? list() : ""}
      <p class="cut-h">Свечение вокруг всего объекта: другой цвет, контур, лучи, дымка.</p>
      <button class="cut-go" data-mg="obj"><b>Добавить свечение</b><em>на весь объект</em></button></div>`;
    if (!M()?.n && !AI_ENABLED) return `<div class="mw-body cut">${magicList(l).length ? list() : ""}
      <p class="cut-h">Свечение вокруг всего кадра. Зоны по глазам и герою вернутся вместе с ИИ.</p>
      <button class="cut-go" data-mg="obj"><b>Добавить свечение</b><em>на весь кадр</em></button></div>`;
    if (!M()?.n) return `<div class="mw-body cut">${magicList(l).length ? list() : ""}
      <p class="cut-h">${magicList(l).length ? "Новое свечение: выбери зону." : "Тапни по зоне — ИИ поведёт её по видео."}</p>
      <button class="cut-go" data-mg="tap"><b>Тапнуть по глазам</b><em>или любой зоне</em></button>
      <div class="mw-ch"><button data-mg="box">Клетки</button><button data-mg="pen">Перо</button><button data-mg="body">Весь герой</button><button data-mg="obj">Весь кадр</button></div></div>`;
    const m = M();
    if (magicTab === "tpl") return `<div class="mw-body cut">${list()}${tabs()}
      <div class="mg-tpls">${MAGIC_PRESETS.map(([k, n]) => `<button data-mgp="${k}" data-mgn="${n}"${hit(n) ? "" : " hidden"}><canvas data-tplc="${k}" width="120" height="120"></canvas><span>${n}</span></button>`).join("")}${MAGIC_TYPES.map(([k, n]) => `<button data-mgp="t:${k}" data-mgn="${n} вид"${hit(n + " вид") ? "" : " hidden"}><canvas data-tplc="t:${k}" width="120" height="120"></canvas><span>${n}</span></button>`).join("")}</div>
      <p class="cut-h mg-none"${MAGIC_PRESETS.some(([, n]) => hit(n)) || MAGIC_TYPES.some(([, n]) => hit(n + " вид")) ? " hidden" : ""}>Ничего не нашлось</p></div>`;
    if (magicTab === "glow") return `<div class="mw-body cut">${list()}${tabs()}<div class="mg-set">
      <div class="mw-ch mw-scroll">${MAGIC_TYPES.map(([k, n]) => `<button data-mgy="${k}">${n}</button>`).join("")}</div>
      <div class="mw-sw">${MAGIC_COLORS.map((c) => `<button data-mgc="${c}" style="background:${c}" aria-label="Цвет"></button>`).join("")}<label class="mw-pick" aria-label="Свой цвет"><input type="color" data-mgcc></label></div>
      ${[["amt", "Сила", 0, 200], ["size", "Размер", 1, 40], ["fill", "Заливка", 0, 100], ...(M()?.type === "trail" ? [["tlen", "Длина", 2, 16], ["tgap", "Шаг", 1, 6], ["bolt", "Молнии", 0, 12]] : []), ...(M()?.type === "eyes" ? [["rpow", "Лучи", 0, 200]] : []), ...(["beam", "spikes", "cross", "eyes", "torch"].includes(M()?.type) ? [["rlen", "Длина лучей", 10, 200], ["rang", "Угол", -180, 180], ...(M()?.type === "torch" ? [["rw", "Ширина", 3, 70]] : M()?.type !== "beam" ? [["rn", "Лучей", 2, 24]] : [])] : [])].map(([k, n, a, b]) => `<div class="cut-soft"><span>${n}</span><input type="range" class="range" data-mgr="${k}" min="${a}" max="${b}" step="1"><em data-mgv="${k}"></em></div>`).join("")}
      ${["beam", "torch"].includes(M()?.type) ? '<div class="mw-ch"><button data-mg="both">В обе стороны</button></div>' : ""}
      <p class="mg-sub">Появление</p>
      <div class="mw-ch">${MAGIC_APPEAR.map(([k, n]) => `<button data-mga="${k}">${n}</button>`).join("")}</div>
      <div class="mw-ch"><button data-mg="flicker">Мерцание</button><button data-mg="pulse">Пульс</button><button data-mg="t0">Старт с линии</button></div>
      <p class="cut-h" id="mg-t0"></p>
      <p class="mg-sub">Символ</p>
      <div class="mw-ch">${SYM_MODES.map(([k, n]) => `<button data-mgsm="${k}">${n}</button>`).join("")}</div>
      ${m.sym?.mode ? `<div class="mg-symrow"><button class="mg-symbtn" data-mg="symedit"><b id="mg-sym-v"></b><span>Нажми и напиши</span></button><button data-mg="spin">Вращение</button></div>
      <div class="cut-soft"><span>Размер символа</span><input type="range" class="range" id="mg-symsize" min="30" max="300" step="5"><em id="mg-symsize-v"></em></div>` : ""}
    </div></div>`;
    if (m.obj) return `<div class="mw-body cut">${list()}${tabs()}
      <p class="cut-h">${isObj ? "Светится весь объект по своей форме." : "Светится весь кадр по его форме (PNG и вырезанный герой — по контуру)."}</p>
      <div class="mw-ch">${isObj || !AI_ENABLED ? "" : '<button data-mg="tap">Выбрать зону</button>'}<button data-mg="off">${m.off ? "Вкл" : "Выкл"}</button><button data-mg="del">Убрать</button></div></div>`;
    return `<div class="mw-body cut">${list()}${tabs()}
      <div class="cut-top"><canvas id="cut-th" width="160" height="90"></canvas><p id="cut-info"></p></div>
      <div class="mw-ch">${AI_ENABLED && m.lostAt != null ? '<button data-mg="retap" class="on">Тапнуть тут</button>' : ""}${AI_ENABLED ? '<button data-mg="tap">Новая зона</button>' : ""}<button data-mg="off">${m.off ? "Вкл" : "Выкл"}</button><button data-mg="del">Убрать</button></div></div>`;
  };
  const sheetIs = () => $("#sheet-pick")?._target === l && !$("#sheet-pick").classList.contains("hidden");
  const rebuild = () => { const b = $("#pick-body"), h = b.querySelector(".fx-head"); b.querySelectorAll(":scope > :not(.fx-head)").forEach((n) => n.remove()); h.insertAdjacentHTML("afterend", html()); paint(b);
    requestAnimationFrame(() => { const h2 = $("#sheet-pick .sheet")?.offsetHeight; if (h2) { $("#screen-editor").style.setProperty("--mk-h", `${h2}px`); fitStage(); renderTimeline(); paintOv(); if (magicTab === "tpl") tiles(); } }); };
  /* Шаблоны: each template drawn on the frame under the line, cropped around the zone */
  let tileT = 0;
  const tiles = () => {
    clearTimeout(tileT);
    const b = $("#pick-body"), cvs = b?.querySelectorAll("canvas[data-tplc]"), m = M();
    if (!cvs?.length || !m?.n || !sheetIs()) return;
    const s = m.fps ? srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))) : 0, zb = magicZoneBox(m, s);
    if (!zb) { tileT = setTimeout(tiles, 300); return; }
    const c = canvas(), L = layerAt(l, local()), box = isObj ? { w: c.width * 0.25, h: c.height * 0.06 } : mediaBox(L, c.width, c.height);
    const wpx = (L.sx ?? 1) * box.w, hpx = (L.sy ?? 1) * box.h, cx = L.x * c.width, cy = L.y * c.height;
    const U = (u) => cx + ((L.flipX ? 1 - u : u) - 0.5) * wpx, V = (vv) => cy + (vv - 0.5) * hpx;
    const x0 = Math.min(U(zb[0]), U(zb[2])), x1 = Math.max(U(zb[0]), U(zb[2])), y0 = V(zb[1]), y1 = V(zb[3]);
    let side = Math.max(x1 - x0, y1 - y0) * 2.4; side = Math.min(Math.max(side, c.width * 0.28), c.width, c.height);
    const rx = Math.max(0, Math.min(c.width - side, (x0 + x1) / 2 - side / 2)), ry = Math.max(0, Math.min(c.height - side, (y0 + y1) / 2 - side / 2));
    const keep = { ...m }, keys = {};
    for (const st of ["kf", "bk"]) for (const k of MG_KEYS) { const p = pre() + k; if (l[st]?.[p]) { (keys[st] ??= {})[p] = l[st][p]; delete l[st][p]; } }
    try {
      for (const cv of cvs) {
        const pr = cv.dataset.tplc.startsWith("t:") ? { type: cv.dataset.tplc.slice(2), color: keep.color, amt: Math.max(110, keep.amt ?? 90), size: keep.size ?? 14 } : MAGIC_PRESETS.find((q) => q[0] === cv.dataset.tplc)[2];
        Object.assign(m, pr, { appear: "now", flicker: false, pulse: false, t0: 0, off: false });
        draw();
        const x = cv.getContext("2d"); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(c, rx, ry, side, side, 0, 0, cv.width, cv.height);
      }
    } finally {
      for (const k of Object.keys(m)) delete m[k]; Object.assign(m, keep);
      for (const st of Object.keys(keys)) { l[st] ??= {}; Object.assign(l[st], keys[st]); }
      draw();
    }
  };
  const geo = () => {
    const c = canvas(), r = c.getBoundingClientRect(), wr = $(".stage-wrap").getBoundingClientRect();
    const L = layerAt(l, localOf(l)), box = mediaBox(L, c.width, c.height), k = r.width / c.width;
    return { cx: r.left - wr.left + L.x * c.width * k, cy: r.top - wr.top + L.y * c.height * k, rot: (L.rotation || 0) * Math.PI / 180, kx: (L.sx ?? 1) * k * box.w, ky: (L.sy ?? 1) * k * box.h, flip: L.flipX };
  };
  let ov = $("#cut-ov");
  if (!ov) { ov = document.createElement("canvas"); ov.id = "cut-ov"; $(".stage-wrap").appendChild(ov); }
  const paintOv = () => {
    if (!tap) { ov.classList.add("hidden"); return; }
    ov.classList.remove("hidden");
    const wr = $(".stage-wrap").getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (ov.width !== Math.round(wr.width * dpr) || ov.height !== Math.round(wr.height * dpr)) { ov.width = Math.round(wr.width * dpr); ov.height = Math.round(wr.height * dpr); }
    const x = ov.getContext("2d"), g = geo();
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, ov.width, ov.height); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.translate(g.cx, g.cy); x.rotate(g.rot);
    const X = (u) => ((g.flip ? 1 - u : u) - 0.5) * g.kx, Y = (vv) => (vv - 0.5) * g.ky;
    if (tap.maskCv) {
      const c = document.createElement("canvas"); c.width = tap.maskCv.width; c.height = tap.maskCv.height;
      const cx = c.getContext("2d"); cx.drawImage(tap.maskCv, 0, 0); cx.globalCompositeOperation = "source-in"; cx.fillStyle = "#e2c99c"; cx.fillRect(0, 0, c.width, c.height);
      x.globalAlpha = 0.75; x.drawImage(c, -g.kx / 2, -g.ky / 2, g.kx, g.ky); x.globalAlpha = 1;
    }
    tap.boxes.forEach((B, bi) => {   // frames with cells, like Захват объекта; the chosen one has handles
      const [u0, v0, u1, v1] = B, xa = Math.min(X(u0), X(u1)), xb = Math.max(X(u0), X(u1)), ya = Y(v0), yb = Y(v1), on = bi === tap.sel && tap.tool === "box";
      const outline = () => { x.beginPath(); shapePoly(B).forEach(([u, vv], i) => (i ? x.lineTo(X(u), Y(vv)) : x.moveTo(X(u), Y(vv)))); x.closePath(); };
      x.save(); outline(); x.clip();
      x.fillStyle = "#e2c99c1f"; x.fillRect(xa, ya, xb - xa, yb - ya);
      x.strokeStyle = "#e2c99c8c"; x.lineWidth = 0.8; x.beginPath();
      for (let i = 1; i < 4; i++) { const fx = xa + ((xb - xa) * i) / 4, fy = ya + ((yb - ya) * i) / 4; x.moveTo(fx, ya); x.lineTo(fx, yb); x.moveTo(xa, fy); x.lineTo(xb, fy); }
      x.stroke(); x.restore();
      if (on && B[4] && B[4] !== "rect") { x.setLineDash([3, 3]); x.strokeStyle = "#e2c99c66"; x.lineWidth = 1; x.strokeRect(xa, ya, xb - xa, yb - ya); x.setLineDash([]); }
      outline(); x.strokeStyle = on ? "#f3efe4" : "#e2c99c"; x.lineWidth = on ? 2 : 1.4; x.stroke();
      if (on) for (const [hx, hy] of [[xa, ya], [xb, ya], [xb, yb], [xa, yb]]) { x.beginPath(); x.arc(hx, hy, 8, 0, Math.PI * 2); x.fillStyle = "#f3efe4"; x.fill(); x.lineWidth = 1.5; x.strokeStyle = "#0e0f12"; x.stroke(); }
    });
    const path = (pts, close) => { x.beginPath(); pts.forEach(([u, vv], i) => (i ? x.lineTo(X(u), Y(vv)) : x.moveTo(X(u), Y(vv)))); if (close) x.closePath(); };
    for (const p of tap.pens) { path(p, true); x.fillStyle = "#e2c99c33"; x.fill(); x.strokeStyle = "#e2c99c"; x.lineWidth = 1.6; x.stroke(); }
    if (tap.penCur.length) {
      path(tap.penCur, false); x.strokeStyle = "#f3efe4"; x.lineWidth = 1.8; x.setLineDash([5, 4]); x.stroke(); x.setLineDash([]);
      if (!tap.free) tap.penCur.forEach(([u, vv], i) => { x.beginPath(); x.arc(X(u), Y(vv), i ? 5 : 7, 0, Math.PI * 2); x.fillStyle = i ? "#f3efe4" : "#e6cfa2"; x.fill(); x.lineWidth = 1.5; x.strokeStyle = "#0e0f12"; x.stroke(); });
    }
    tap.objs.forEach((o, zi) => o.forEach(([u, vv, lb]) => {
      const px = X(u), py = Y(vv);
      x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fillStyle = lb ? "#e6cfa2" : "#e0675a"; x.fill(); x.lineWidth = 2; x.strokeStyle = "#0e0f12"; x.stroke();
      x.fillStyle = "#1b1813"; x.font = "600 9px Roboto, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(lb ? String(zi + 1) : "−", px, py + 0.5);
    }));
  };
  const status = (tx) => { const el = $("#cut-st"); if (el) el.textContent = tx; };
  const ask = () => { if (tap) tap.pending = askNow(); return tap?.pending; };
  const askNow = async () => {
    if (!tap) return;
    const objs = zonesOf(tap);
    if (!objs.length) { tap.maskCv = null; tap.ok = false; paintOv(); return; }
    const my = ++tap.seq;
    try {
      if (!tap.ready) { status("ИИ смотрит кадр…"); await tapPrepare(l, tap.s); tap.ready = true; }
      const r = await tapMaskMulti(objs);
      if (!tap || my !== tap.seq) return;
      if (!r) { tap.ok = false; status("ИИ не нашёл зону. Тапни в центр глаза или возьми «Клетки» / «Перо»"); return; }   // was silent (owner 2026-12-05)
      const c = Object.assign(document.createElement("canvas"), { width: r.w, height: r.h }), cx = c.getContext("2d"), im = cx.createImageData(r.w, r.h);
      for (let i = 0; i < r.m.length; i++) { const j = i * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = 255; im.data[j + 3] = r.m[i]; }
      cx.putImageData(im, 0, 0); tap.maskCv = c; tap.ok = true;
      status(tap.tool === "box" ? `Рамок: ${tap.boxes.length}. «+ Рамка» — ещё клетка` : tap.tool === "pen" ? `Форм пером: ${tap.pens.length}. Можно нарисовать ещё` : tap.body ? "Есть. Не всё тело? Тапни ещё (режим «+ К зоне»)" : objs.length < 2 ? "Есть зона 1. Тапни второй глаз — будет зона 2" : `Зон: ${objs.length}. Лишнее — «− Убрать», мало — «+ К зоне»`);
      paintOv();
    } catch (err) { console.error(err); status(String(err?.message || err).slice(0, 90)); }
  };
  const uvOf = (e) => { const wr = $(".stage-wrap").getBoundingClientRect(), g = geo(), dx = e.clientX - wr.left - g.cx, dy = e.clientY - wr.top - g.cy;
    const xx = dx * Math.cos(-g.rot) - dy * Math.sin(-g.rot), yy = dx * Math.sin(-g.rot) + dy * Math.cos(-g.rot);
    let u = xx / g.kx + 0.5; if (g.flip) u = 1 - u; return [u, yy / g.ky + 0.5, g]; };
  const cl = (q) => Math.max(0, Math.min(1, q));
  const closePen = () => { if (tap.penCur.length > 2) { tap.pens.push(tap.penCur); tap.penCur = []; tap.free = false; paintOv(); ask(); return true; } return false; };
  let drag = null;
  ov.onpointermove = (e) => {
    if (!drag || !tap) return;
    e.stopPropagation();
    const [u, vv, g] = uvOf(e);
    if (drag.pen) {
      if (!tap.free && Math.hypot((u - drag.u) * g.kx, (vv - drag.v) * g.ky) > 10) { tap.free = true; tap.penCur = [[cl(drag.u), cl(drag.v)]]; }
      if (tap.free) { const lp = tap.penCur[tap.penCur.length - 1]; if (Math.hypot((u - lp[0]) * g.kx, (vv - lp[1]) * g.ky) > 4) tap.penCur.push([cl(u), cl(vv)]); paintOv(); }
      return;
    }
    const B = tap.boxes[tap.sel]; if (!B) return;
    if (drag.c < 0) { const du = u - drag.u, dv = vv - drag.v, w = drag.b[2] - drag.b[0], h = drag.b[3] - drag.b[1];
      const nu = Math.max(0, Math.min(1 - w, drag.b[0] + du)), nv = Math.max(0, Math.min(1 - h, drag.b[1] + dv)); tap.boxes[tap.sel] = [nu, nv, nu + w, nv + h, drag.b[4] || "rect"]; }
    else { const xi = drag.c === 0 || drag.c === 3 ? 0 : 2, yi = drag.c < 2 ? 1 : 3; B[xi] = cl(u); B[yi] = cl(vv);
      if (B[2] - B[0] < 0.03) B[xi] = xi ? B[0] + 0.03 : B[2] - 0.03; if (B[3] - B[1] < 0.03) B[yi] = yi === 3 ? B[1] + 0.03 : B[3] - 0.03; }
    paintOv();
  };
  ov.onpointerup = ov.onpointercancel = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.pen) {
      if (tap.free) { closePen(); return; }
      const [u, vv, g] = uvOf(e), f = tap.penCur[0];   // a tap: a point; a tap on the first point closes the shape
      if (f && tap.penCur.length > 2 && Math.hypot((u - f[0]) * g.kx, (vv - f[1]) * g.ky) < 18) { closePen(); return; }
      tap.penCur.push([cl(u), cl(vv)]); ui.buzz(); paintOv(); return;
    }
    ask();
  };
  ov.onpointerdown = (e) => {
    if (!tap || run) return;
    e.stopPropagation(); e.preventDefault();
    const [u, vv, g] = uvOf(e);
    if (tap.tool === "pen") { ov.setPointerCapture(e.pointerId); drag = { pen: true, u, v: vv }; return; }
    if (tap.tool === "box") {
      ov.setPointerCapture(e.pointerId);
      const hitC = (B) => [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].findIndex(([a, b2]) => Math.hypot((a - u) * g.kx, (b2 - vv) * g.ky) < 26);
      const S = tap.boxes[tap.sel];
      if (S && hitC(S) >= 0) { drag = { c: hitC(S) }; return; }
      const bi = tap.boxes.findIndex((B) => u > B[0] && u < B[2] && vv > B[1] && vv < B[3]);
      if (bi >= 0) { tap.sel = bi; drag = { c: -1, u, v: vv, b: tap.boxes[bi].slice() }; paintOv(); return; }
      if (!tap.boxes.length) { tap.boxes.push([cl(u - 0.12), cl(vv - 0.12), cl(u + 0.12), cl(vv + 0.12), tap.shape || "rect"]); tap.sel = 0; paintOv(); ask(); }
      return;
    }
    if (u < 0 || u > 1 || vv < 0 || vv > 1) return;
    ui.buzz();
    if (tap.mode === "new" || !tap.objs.length) tap.objs.push([[u, vv, 1]]);
    else tap.objs[tap.objs.length - 1].push([u, vv, tap.mode === "add" ? 1 : 0]);
    paintOv(); ask();
  };
  const startTap = (extend, tool = "tap", body = false) => {
    pause();
    const [a, b] = cutRange(l);
    const sNow = v ? Math.max(a, Math.min(b, srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))))) : 0;
    tap = { objs: [], boxes: tool === "box" ? [[0.35, 0.3, 0.65, 0.7]] : [], sel: 0, pens: [], penCur: [], free: false, mode: body ? "add" : "new", maskCv: null, s: sNow, seq: 0, ready: false, extend, tool, body };
    tapForget(); rebuild();
    status("ИИ смотрит кадр…"); tapPrepare(l, sNow).then(() => { if (!tap) return; tap.ready = true; if (tap.boxes.length) ask(); else status(tapHint()); }).catch((err) => status(String(err?.message || err).slice(0, 90)));
  };
  const progress = ({ p, i, eta }) => { const pc = Math.round(p * 100), el = $("#cut-pc"); if (!el) return;
    el.textContent = `Веду зону… ${pc} %`; $("#cut-bar").style.width = `${pc}%`; $("#cut-fr").textContent = `Кадр ${i + 1}`; $("#cut-eta").textContent = eta ? `≈ ${Math.ceil(eta)} сек` : ""; };
  const putGlow = (g) => { const i = magicIdx, ls = magicList(l); if (i === 0) l.magic = g; else { l.magics = ls.slice(1); l.magics[i - 1] = g; } };
  const follow = async () => {
    if (tap?.tool === "pen") closePen();
    if (!tap?.ok && tap && zonesOf(tap).length) {   // pressed while the AI is still thinking: wait for it (owner 2026-12-05 got «Сначала тапни» after 4 taps)
      status("ИИ ещё смотрит кадр…"); for (let w = 0; w < 6 && tap && !tap.ok; w++) { const pd = tap.pending; await pd?.catch?.(() => {}); if (tap?.pending === pd) break; }
      if (tap && !tap.ok) { if (!zonesOf(tap).length) return; status("ИИ не нашёл зону. Тапни в центр глаза или возьми «Клетки» / «Перо»"); return; }
    }
    if (!tap?.ok) { ui.toast(tap?.tool === "pen" ? "Сначала нарисуй зону пером" : tap?.tool === "box" ? "Поставь рамку" : "Сначала тапни по глазу"); return; }
    const [a, b] = cutRange(l), objs = zonesOf(tap), t0 = tap.s, keep = tap.extend ? M() : null, body = tap.body;
    run = { stop: false }; const tp = tap; tap = null; paintOv(); rebuild();
    const old = M();
    try {
      const res = await runTap(l, { a: keep ? t0 : a, b, t0: v ? t0 : 0, objs, fps: keep ? keep.fps : 12, cut: keep, prefix: "m", stop: () => run?.stop, onStep: progress });
      if (res.cut) {
        if (old?.id && old.id !== res.cut.id && !old.shared) deleteCut(old.id);
        const { id, fps: f, s0, n, w, h } = res.cut;
        const g = { ...magicDefaults(), ...(old || {}), id, fps: f, s0, n, w, h, lostAt: res.lostAt ?? null, off: false };
        if (g.lostAt == null) delete g.lostAt;
        if (!old) g.t0 = Math.max(0, Math.min(l.duration, t - l.start));
        if (body && !old) Object.assign(g, { type: "edge", fill: 0 });
        putGlow(g);
        magicTab = old ? magicTab : "tpl"; commit();
        ui.toast(res.lostAt != null ? "Зона потеряна на смене кадра: тапни там ещё раз" : "Колдую ✦ — выбери шаблон");
      }
    } catch (err) { console.error(err); ui.toast(String(err?.message || err).slice(0, 80)); tap = tp; }
    freeSam();
    run = null; if (sheetIs()) rebuild(); draw();
  };
  const paint = (b) => {
    const m = M();
    b.querySelectorAll("[data-mgt]").forEach((x) => x.classList.toggle("on", x.dataset.mgt === magicTab));
    b.querySelectorAll("[data-mgm]").forEach((x) => x.classList.toggle("on", tap?.mode === x.dataset.mgm));
    b.querySelectorAll("[data-mgtool]").forEach((x) => x.classList.toggle("on", tap?.tool === x.dataset.mgtool));
    b.querySelectorAll("[data-mgsh]").forEach((x) => x.classList.toggle("on", (tap?.boxes[tap.sel]?.[4] || tap?.shape || "rect") === x.dataset.mgsh));
    if (!m) return;
    b.querySelectorAll("[data-mgy]").forEach((x) => x.classList.toggle("on", x.dataset.mgy === m.type));
    b.querySelectorAll("[data-mgp]").forEach((x) => { const k = x.dataset.mgp, pr = k.startsWith("t:") ? { type: k.slice(2), color: m.color } : MAGIC_PRESETS.find((q) => q[0] === k)[2]; x.classList.toggle("on", ["type", "color"].every((q) => m[q] === pr[q])); });
    const sy = m.sym || {}, si = b.querySelector("#mg-sym-v");
    if (si) si.textContent = sy.text || "✦";
    b.querySelectorAll("[data-mgsm]").forEach((x) => x.classList.toggle("on", x.dataset.mgsm === (sy.mode || "")));
    b.querySelector('[data-mg="spin"]')?.classList.toggle("on", !!sy.spin);
    const ss = b.querySelector("#mg-symsize"); if (ss && document.activeElement !== ss) ss.value = sy.size ?? 100;
    const sv2 = b.querySelector("#mg-symsize-v"); if (sv2) sv2.textContent = `${sy.size ?? 100} %`;
    b.querySelectorAll("[data-mgc]").forEach((x) => x.classList.toggle("on", x.dataset.mgc === m.color));
    b.querySelectorAll("[data-mga]").forEach((x) => x.classList.toggle("on", x.dataset.mga === m.appear));
    b.querySelector('[data-mg="flicker"]')?.classList.toggle("on", !!m.flicker);
    b.querySelector('[data-mg="both"]')?.classList.toggle("on", !!m.both);
    b.querySelector('[data-mg="pulse"]')?.classList.toggle("on", !!m.pulse);
    b.querySelectorAll("[data-mgr]").forEach((r) => { if (document.activeElement !== r) r.value = getProp(l, pre() + r.dataset.mgr, local()); });
    b.querySelectorAll("[data-mgv]").forEach((e) => { e.textContent = Math.round(getProp(l, pre() + e.dataset.mgv, local())); });
    const t0 = b.querySelector("#mg-t0"); if (t0) t0.textContent = `Магия начинается на ${fmtTime(l.start + (Number(m.t0) || 0), fps)}. Поставь линию и нажми «Старт с линии»`;
    const th = b.querySelector("#cut-th");
    if (th && m.n) { const s0 = m.fps ? srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))) : 0; if (!cutThumb(m, s0, th)) setTimeout(() => sheetIs() && paint(b), 300); }
    const inf = b.querySelector("#cut-info");
    if (inf) inf.textContent = m.lostAt != null ? `Зона потеряна на ${fmtTime(l.start + invSrc(l, m.lostAt))}: смена кадра? Нажми «Тапнуть тут»` : "Зона, которая светится (белое)";
  };
  openMkWindow(l, {
    title: "Колдовать",
    html: html(),
    paint,
    onClose: () => { tap = null; tapForget(); ov.classList.add("hidden"); if (run) run.stop = true; clearTimeout(tileT); },
    click: (e) => {
      const gi = e.target.closest("[data-mgi]")?.dataset.mgi;
      if (gi != null) { magicIdx = gi === "new" ? magicList(l).length : Number(gi); tap = null; if (gi === "new" && isObj) { putGlow(objGlow()); magicTab = "tpl"; commit(); draw(); } paintOv(); rebuild(); return false; }
      const tb = e.target.closest("[data-mgt]")?.dataset.mgt;
      if (tb) { magicTab = tb; rebuild(); return false; }
      const md = e.target.closest("[data-mgm]")?.dataset.mgm;
      if (md) { tap.mode = md; return true; }
      const m = M();
      const ty = e.target.closest("[data-mgy]")?.dataset.mgy; if (ty && m) { const was = m.type; m.type = ty; draw(); const g = (x) => (x === "trail" ? 1 : ["beam", "spikes", "cross", "eyes", "torch"].includes(x) ? x : 0); if (g(was) !== g(ty)) { rebuild(); return false; } return true; }   // Длина/Шаг show only for Шлейф
      const co = e.target.closest("[data-mgc]")?.dataset.mgc; if (co && m) { m.color = co; draw(); return true; }
      const ap = e.target.closest("[data-mga]")?.dataset.mga; if (ap && m) { m.appear = ap; draw(); return true; }
      const pr = e.target.closest("[data-mgp]")?.dataset.mgp;
      if (pr && m) { const P = pr.startsWith("t:") ? { type: pr.slice(2) } : MAGIC_PRESETS.find((q) => q[0] === pr)[2]; if (!pr.startsWith("t:")) dropKeys(l, MG_KEYS.map((k) => pre() + k)); /* a «вид» tile only changes the type */ Object.assign(m, P); draw(); commit(); paint($("#pick-body")); ui.buzz(); ui.toast("Стоит. Подкрутить — «Настройки»"); return false; }
      const sm = e.target.closest("[data-mgsm]")?.dataset.mgsm; if (sm != null && m) { const had = !!m.sym?.mode; m.sym = { size: 100, text: "✦", ...(m.sym || {}), mode: sm }; draw(); if (had !== !!sm) { rebuild(); return false; } return true; }
      const a = e.target.closest("[data-mg]")?.dataset.mg;
      const tl = e.target.closest("[data-mgtool]")?.dataset.mgtool;
      if (tl && tap) { if (tap.tool === "pen") closePen(); tap.tool = tl; if (tl === "box" && !tap.boxes.length) { tap.boxes.push([0.35, 0.3, 0.65, 0.7, tap.shape || "rect"]); tap.sel = 0; } rebuild(); ask(); return false; }
      if (a === "tap") { startTap(false); return false; }
      if (a === "box") { startTap(false, "box"); return false; }
      if (a === "pen") { startTap(false, "pen"); return false; }
      const shp = e.target.closest("[data-mgsh]")?.dataset.mgsh;
      if (shp && tap) { tap.shape = shp; const B = tap.boxes[tap.sel]; if (B) B[4] = shp; paintOv(); ask(); return true; }
      if (a === "addbox" && tap) { const k = tap.boxes.length * 0.06; tap.boxes.push([cl(0.3 + k), cl(0.3 + k), cl(0.5 + k), cl(0.5 + k), tap.shape || "rect"]); tap.sel = tap.boxes.length - 1; paintOv(); ask(); return false; }
      if (a === "delbox" && tap) { if (tap.boxes.length) { tap.boxes.splice(tap.sel, 1); tap.sel = Math.max(0, tap.boxes.length - 1); paintOv(); ask(); } return false; }
      if (a === "penclose" && tap) { if (!closePen()) ui.toast("Нужно хотя бы 3 точки"); return false; }
      if (a === "symedit" && M()) {
        const m = M(), setSym = (v) => { m.sym = { size: 100, ...(m.sym || {}), text: String(v).slice(0, 12) }; if (!m.sym.mode && m.sym.text) m.sym.mode = "on"; draw(); };
        inputBar({ title: "Символ", value: m.sym?.text || "", hint: "Символ или слово: 鬼, ✦, СИЛА", max: 12, live: setSym }).then((v) => { if (v != null) setSym(v); commit(); paint($("#pick-body")); });
        return false;
      }
      if (a === "obj") { putGlow(objGlow()); magicTab = "tpl"; commit(); rebuild(); draw(); return false; }
      if (a === "body") {   // the hero already cut out: its masks glow, nothing to compute
        const c = l.cut;
        if (c?.n) { putGlow({ ...magicDefaults(), type: "edge", fill: 0, id: c.id, fps: c.fps, s0: c.s0, n: c.n, w: c.w, h: c.h, shared: true, t0: Math.max(0, Math.min(l.duration, t - l.start)) });
          magicTab = "tpl"; commit(); rebuild(); draw(); ui.toast("Герой светится по контуру ✦"); return false; }
        startTap(false, "tap", true); return false;
      }
      if (a === "retap") { seek(l.start + invSrc(l, m.lostAt)).then(() => startTap(true)); return false; }
      if (a === "undo") {
        if (tap?.tool === "pen") { if (tap.penCur.length) tap.penCur.pop(); else tap.pens.pop(); paintOv(); ask(); }
        else if (tap) { const o = tap.objs[tap.objs.length - 1]; if (o) { o.pop(); if (!o.length) tap.objs.pop(); } paintOv(); ask(); }
        return false;
      }
      if (a === "follow") { if (!run) follow(); return false; }
      if (a === "stop") { if (run) run.stop = true; return false; }
      if (!m) return false;
      if (a === "flicker" || a === "pulse" || a === "both") { m[a] = !m[a]; draw(); return true; }
      if (a === "spin") { m.sym = { size: 100, text: "✦", mode: "on", ...(m.sym || {}) }; m.sym.spin = !m.sym.spin; draw(); return true; }
      if (a === "t0") { m.t0 = Math.max(0, Math.min(l.duration, t - l.start)); draw(); return true; }
      if (a === "off") { m.off = !m.off; draw(); rebuild(); commit(); return false; }
      if (a === "del") {
        const mine = !m.shared && !project.layers.some((x) => x.cut?.id === m.id || (x !== l && magicList(x).some((q) => q.id === m.id)));
        if (mine) deleteCut(m.id);
        removeGlow(l, magicIdx); magicIdx = Math.max(0, magicIdx - 1); commit(); rebuild(); draw(); ui.toast("Свечение убрано"); return false;
      }
      return false;
    },
    input: (e) => {
      if (e.target.id === "mg-q") {   // search: filters the Эффекты tiles in place (no rebuild: the keyboard stays)
        mgQuery = e.target.value;
        if (magicTab !== "tpl") { magicTab = "tpl"; rebuild(); const q = $("#mg-q"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } return true; }
        const b = $("#pick-body"), w = mgQuery.trim().toLowerCase(); let any = false;
        b.querySelectorAll("[data-mgn]").forEach((x) => { const on = !w || x.dataset.mgn.toLowerCase().includes(w); x.hidden = !on; any ||= on; });
        const none = b.querySelector(".mg-none"); if (none) none.hidden = any;
        return true;
      }
      const k = e.target.dataset.mgr; if (k && M()) { const val = Number(e.target.value); setProp(l, pre() + k, val, local(), fps); const em = $(`[data-mgv="${k}"]`); if (em) em.textContent = val; draw(); return true; }
      const cc = e.target.matches?.("[data-mgcc]"); if (cc && M()) { M().color = e.target.value; draw(); return true; }
      if (e.target.id === "mg-sym" && M()) { const m = M(); m.sym = { size: 100, ...(m.sym || {}), text: e.target.value.slice(0, 12) }; if (!m.sym.mode && m.sym.text) m.sym.mode = "on"; draw(); return true; }
      if (e.target.id === "mg-symsize" && M()) { const m = M(); m.sym = { text: "✦", mode: "on", ...(m.sym || {}), size: Number(e.target.value) }; draw(); return true; }
      return false;
    },
    reset: () => {
      if (tap) { tap.objs = []; tap.boxes = []; tap.pens = []; tap.penCur = []; tap.free = false; tap.maskCv = null; tap.ok = false; tap.seq++; paintOv(); status(tapHint()); return; }
      const m = M(); if (!m) return;
      dropKeys(l, MG_KEYS.map((k) => pre() + k));
      Object.assign(m, { type: "even", color: "#ff1f3d", amt: 90, size: 14, fill: m.obj ? 0 : 60, appear: m.obj ? "now" : "flash", flicker: false, pulse: false }); delete m.sym; rebuild();
    },
  });
  paint($("#pick-body"));
  if (magicTab === "tpl") requestAnimationFrame(() => requestAnimationFrame(tiles));
}

/* ---------- Захват объекта (owner 2026-12-04, mock v2 approved): Точка (move/size/turn) or Плоскость (4 corners with
   perspective), preset frames, tracking forward/back from the line with a trail and a progress bar, then the result is
   pinned to a layer, the video's own mask or Стабилизация. No neural net: track.js + trackrun.js. ---------- */
const TRK_SHAPE_IC = {
  free: '<path d="M6 6L18 5L21 19L3 19Z"/>', square: '<rect x="5" y="5" width="14" height="14"/>', circle: '<circle cx="12" cy="12" r="8"/>',
  screen: '<rect x="2.5" y="7" width="19" height="11" rx="1"/>', phone: '<rect x="7.5" y="3" width="9" height="18" rx="2"/>', face: '<ellipse cx="12" cy="12" rx="6.5" ry="8.5"/>',
};
/** V-local seconds where the video shows source second `st` (speed keys too). */
function invSrc(V, st) {
  let lo = 0, hi = V.duration || 0;
  if (srcTime(V, hi) <= st) return hi;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (srcTime(V, m) < st) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/* ---------- Автосубтитры (owner 2026-12-05: Whisper base, model downloaded on first use, phrases of 2-4 words) ---------- */
const SUB_LANGS = [["russian", "Русский"], ["english", "English"], ["japanese", "日本語"], ["auto", "Авто"]];
const SUB_SIZES = [[1, 1, "По слову"], [2, 4, "2-4 слова"], [5, 9, "Фразы"]];
let subLang = "russian", subSize = 1;
/** the music under this object (its spectrum drives «Бас») */
function bassMusic(l) {
  const A = project.layers.filter((x) => x.type === "audio" && !x.hidden);
  return A.find((x) => x.start < l.start + l.duration && x.start + x.duration > l.start) || A[0] || null;
}
/* Вайб, was «Голова» (owner 2026-12-05): zones (oval/square/star/heart, pen, AI tap; up to 4) nod / tilt on every beat
   around their neck dot (bop.js). «Найти биты» right here: no trip to the music's «Биты» first. */
let bopWin = null;   // { l, hold, raf, tab, sel, mode: ""|pen|ai, pen } while the window is open
const BOP_KINDS = [["nod", "Кивок"], ["tilt", "Наклон"], ["both", "Оба"]];
function openBopWin(l, kind = "bop") {
  pause();
  const BS = kind === "bass";   // «Бас» uses the same zone tools (one zone or the whole object)
  if (BS) { if (!l.bass) l.bass = structuredClone(BASS_DEF); else l.bass.on = 1; }
  else if (!l.bop) l.bop = { ...BOP_DEF };
  else l.bop.on = 1;
  const B = BS ? l.bass : l.bop;
  bopWin = { l, kind, hold: false, raf: 0, tab: BS ? "tpl" : "move", sel: 0, mode: "", pen: null, busy: "" };
  const W = bopWin;
  const loop = () => { if (!bopWin) return; if (!playing) draw(); paintOv(); W.raf = requestAnimationFrame(loop); };
  const geo = () => {
    const c = canvas(), r = c.getBoundingClientRect(), wr = $(".stage-wrap").getBoundingClientRect();
    const L = layerAt(l, localOf(l)), box = mediaBox(L, c.width, c.height), k = r.width / c.width;
    return { cx: r.left - wr.left + L.x * c.width * k, cy: r.top - wr.top + L.y * c.height * k, rot: (L.rotation || 0) * Math.PI / 180,
      kx: (L.sx ?? 1) * k * box.w, ky: (L.sy ?? 1) * k * box.h };
  };
  const toScr = (g, u, v) => { const x = (u - 0.5) * g.kx, y = (v - 0.5) * g.ky; return [g.cx + x * Math.cos(g.rot) - y * Math.sin(g.rot), g.cy + x * Math.sin(g.rot) + y * Math.cos(g.rot)]; };
  const toUv = (g, X, Y) => { const dx = X - g.cx, dy = Y - g.cy, x = dx * Math.cos(-g.rot) - dy * Math.sin(-g.rot), y = dx * Math.sin(-g.rot) + dy * Math.cos(-g.rot); return [x / g.kx + 0.5, y / g.ky + 0.5]; };
  if (!B.zones?.length) { const g = geo(); B.zones = structuredClone(bopZones(B, g.kx / Math.max(1, g.ky))); }
  const Z = () => B.zones[Math.min(W.sel, B.zones.length - 1)];
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  let ov = $("#bop-ov");
  if (!ov) { ov = document.createElementNS("http://www.w3.org/2000/svg", "svg"); ov.id = "bop-ov"; $(".stage-wrap").appendChild(ov); }
  ov.classList.remove("hidden");
  const pathD = (g, z) => {
    if (z.sh === "pen" && z.pts?.length) return z.pts.map(([u, v], i) => `${i ? "L" : "M"}${toScr(g, u, v).map((n) => n.toFixed(1)).join(" ")}`).join("") + (z.pts.length > 2 ? "Z" : "");
    const [x0, y0, x1, y1] = z.b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, P = [];
    if (z.sh === "rect" || z.sh === "ai") P.push([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
    else if (z.sh === "star") for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? 0.45 : 1; P.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    else if (z.sh === "heart") for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2, hx = 16 * Math.sin(t) ** 3, hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); P.push([cx + (hx / 17) * rx, cy + ((hy + 2) / 16) * ry]); }
    else for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; P.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    return P.map(([u, v], i) => `${i ? "L" : "M"}${toScr(g, u, v).map((n) => n.toFixed(1)).join(" ")}`).join("") + "Z";
  };
  const stNow = () => (l.kind === "video" ? srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))) : null);
  const ZS = () => { const st = stNow(); return B.zones.map((z) => zoneAt(z, st)); };   // zones where they are now (followed ones move)
  function paintOv() {
    const g = geo(), zone = W.tab === "zone";
    let h = "";
    if (BS && B.whole) { ov.innerHTML = ""; return; }
    ZS().forEach((z, i) => {
      const on = i === W.sel;
      h += `<path class="bop-z${on ? " on" : ""}${z.sh === "ai" ? " ai" : ""}" d="${pathD(g, z)}"/>`;
      if (on && z.sh === "ai" && z.m) { const [ax, ay] = toScr(g, 0, 0), [bx, by] = toScr(g, 1, 1); h += `<image class="bop-ai" href="${z.m}" x="${Math.min(ax, bx)}" y="${Math.min(ay, by)}" width="${Math.abs(bx - ax)}" height="${Math.abs(by - ay)}" preserveAspectRatio="none"/>`; }
      if (B.zones.length > 1) { const [tx, ty] = toScr(g, z.b[0], z.b[1]); h += `<text class="bop-n" x="${tx + 4}" y="${ty - 4}">${i + 1}</text>`; }
    });
    if (W.pen?.length) h += `<path class="bop-z on" d="${W.pen.map(([u, v], i) => `${i ? "L" : "M"}${toScr(g, u, v).join(" ")}`).join("")}"/>`;
    const z = ZS()[Math.min(W.sel, B.zones.length - 1)];
    if (zone && z && !W.mode && z.sh !== "ai") for (const [u, v] of [[z.b[0], z.b[1]], [z.b[2], z.b[1]], [z.b[2], z.b[3]], [z.b[0], z.b[3]]]) { const [hx, hy] = toScr(g, u, v); h += `<rect class="bop-hd" x="${hx - 6}" y="${hy - 6}" width="12" height="12" rx="3"/>`; }
    if (z && !W.mode && !BS) { const [nx, ny] = toScr(g, z.px, z.py); h += `<circle class="bop-dot" cx="${nx}" cy="${ny}" r="9"/>`; }
    ov.innerHTML = h;
  }
  const status = () => { const el = $("#pick-body .bp-h"); if (el) el.textContent = hint(); };
  async function aiTap(u, v) {
    W.busy = "ИИ смотрит кадр…"; status();
    try {
      const sNow = l.kind === "video" ? srcTime(l, Math.max(0, Math.min(l.duration, t - l.start))) : 0;
      await tapPrepare(l, sNow); W.busy = "ИИ выделяет…"; status();
      const r = await tapMask([[u, v, 1]]);
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      const c = Object.assign(document.createElement("canvas"), { width: r.w, height: r.h }), cx = c.getContext("2d"), im = cx.createImageData(r.w, r.h);
      for (let i = 0; i < r.m.length; i++) { const j = i * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = 255; im.data[j + 3] = r.m[i];
        if (r.m[i] > 127) { const x = i % r.w, y = (i / r.w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 < 0) { W.busy = "ИИ не нашёл. Тапни в центр головы или возьми «Перо»"; status(); return; }
      cx.putImageData(im, 0, 0);
      const s2 = Object.assign(document.createElement("canvas"), { width: 160, height: Math.max(16, Math.round((160 * r.h) / r.w)) });
      s2.getContext("2d").drawImage(c, 0, 0, s2.width, s2.height);
      const z = Z(); delete z.trk; z.sh = "ai"; z.m = s2.toDataURL("image/png"); z.b = [x0 / r.w, y0 / r.h, (x1 + 1) / r.w, (y1 + 1) / r.h];
      z.px = (z.b[0] + z.b[2]) / 2; z.py = z.b[3]; delete z.pts;
      W.mode = ""; W.busy = ""; commit(); refreshWin();
    } catch (err) { console.error(err); W.busy = String(err?.message || err).slice(0, 80); status(); }
  }
  ov.onpointerdown = (e) => {
    e.preventDefault(); e.stopPropagation(); ov.setPointerCapture(e.pointerId);   // the stage under it must not get the tap (it unselected the object)
    const wr = $(".stage-wrap").getBoundingClientRect(), g = geo(), X0 = e.clientX - wr.left, Y0 = e.clientY - wr.top, [u0, v0] = toUv(g, X0, Y0);
    if (BS && B.whole) return;
    if (W.mode === "ai") { if (!W.busy || !W.busy.startsWith("ИИ с")) aiTap(clamp01(u0), clamp01(v0)); return; }
    W.hold = true;
    const end = (fn) => { ov.onpointerup = ov.onpointercancel = () => { ov.onpointermove = ov.onpointerup = ov.onpointercancel = null; W.hold = false; fn?.(); commit(); paintNow(); }; };
    if (W.mode === "pen") {
      W.pen = [[u0, v0]];
      ov.onpointermove = (ev) => { const [u, v] = toUv(g, ev.clientX - wr.left, ev.clientY - wr.top), q = W.pen[W.pen.length - 1]; if (Math.hypot((u - q[0]) * g.kx, (v - q[1]) * g.ky) > 6) W.pen.push([clamp01(u), clamp01(v)]); };
      end(() => {
        const P = W.pen; W.pen = null;
        if (P.length < 4) return;
        const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), z = Z();
        delete z.trk; z.sh = "pen"; z.pts = P.map(([u, v]) => [+u.toFixed(4), +v.toFixed(4)]); z.b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        z.px = (z.b[0] + z.b[2]) / 2; z.py = z.b[3]; delete z.m; W.mode = "";
      });
      return;
    }
    let z = Z();
    const shown = () => ZS()[Math.min(W.sel, B.zones.length - 1)];
    const dropTrk = () => { if (z.trk) { const d = shown(); z.b = d.b; z.px = d.px; z.py = d.py; if (d.pts) z.pts = d.pts; delete z.trk; ui.toast("Слежение сброшено: нажми «Следить» ещё раз"); } };
    const near = (u, v) => { const [x, y] = toScr(g, u, v); return Math.hypot(x - X0, y - Y0); };
    // neck dot first, then corners (Зона tab), then pick / move a zone
    let zs = shown();
    let what = z && !BS && near(zs.px, zs.py) < 30 ? "neck" : "";
    let corner = -1;
    if (!what && W.tab === "zone" && z && z.sh !== "ai") { const C = [[0, 1], [2, 1], [2, 3], [0, 3]]; corner = C.findIndex(([a, b]) => near(zs.b[a], zs.b[b]) < 26); if (corner >= 0) what = "corner"; }
    if (!what) {
      const inside = (zz) => u0 >= zz.b[0] && u0 <= zz.b[2] && v0 >= zz.b[1] && v0 <= zz.b[3];
      const all = ZS(), hitI = all.findIndex((zz, i) => i === W.sel ? false : inside(zz));
      if (z && inside(zs)) what = W.tab === "zone" && z.sh !== "ai" ? "move" : "";
      else if (hitI >= 0) { W.sel = hitI; z = Z(); what = W.tab === "zone" && z.sh !== "ai" ? "move" : ""; paintNow(); }
      else if (W.tab === "move" && z) what = "neck";   // tap anywhere in Движение = put the neck there
    }
    if (!what) { end(); return; }
    dropTrk();
    const b0 = [...z.b], p0 = z.pts ? z.pts.map((p) => [...p]) : null, n0 = [z.px, z.py];
    const grab = near(n0[0], n0[1]) < 30;   // finger on the dot: it follows the finger; elsewhere the dot jumps there
    const mv = (ev) => {
      const [u, v] = toUv(g, ev.clientX - wr.left, ev.clientY - wr.top), du = u - u0, dv = v - v0;
      if (what === "neck") { z.px = clamp01(grab ? n0[0] + du : u); z.py = clamp01(grab ? n0[1] + dv : v); }
      else if (what === "move") {
        const lim = (d, a, b) => Math.max(-a, Math.min(1 - b, d)), mu = lim(du, b0[0], b0[2]), mvv = lim(dv, b0[1], b0[3]);
        z.b = [b0[0] + mu, b0[1] + mvv, b0[2] + mu, b0[3] + mvv]; z.px = n0[0] + mu; z.py = n0[1] + mvv;
        if (p0) z.pts = p0.map(([a, b]) => [a + mu, b + mvv]);
      } else {
        const nb = [...b0], ix = corner === 0 || corner === 3 ? 0 : 2, iy = corner < 2 ? 1 : 3;
        nb[ix] = clamp01(b0[ix] + du); nb[iy] = clamp01(b0[iy] + dv);
        if (nb[2] - nb[0] < 0.03 || nb[3] - nb[1] < 0.03) return;
        z.b = nb;
        const sx = (nb[2] - nb[0]) / (b0[2] - b0[0] || 1), sy = (nb[3] - nb[1]) / (b0[3] - b0[1] || 1);
        if (p0) z.pts = p0.map(([a, b]) => [nb[0] + (a - b0[0]) * sx, nb[1] + (b - b0[1]) * sy]);
        z.px = nb[0] + (n0[0] - b0[0]) * sx; z.py = nb[1] + (n0[1] - b0[1]) * sy;
      }
      draw();
    };
    if (what === "neck" && !grab) mv(e);
    ov.onpointermove = mv; end();
  };
  /* «Следить за героем» (owner 2026-12-05): the zone's frame is tracked through the piece (same tracker as «Захват объекта») */
  async function follow() {
    const z = Z(); if (!z) return;
    const zs = zoneAt(z, stNow()), q0 = [zs.b[0], zs.b[1], zs.b[2], zs.b[1], zs.b[2], zs.b[3], zs.b[0], zs.b[3]];
    if (z.trk) { z.b = zs.b; z.px = zs.px; z.py = zs.py; if (zs.pts) z.pts = zs.pts; delete z.trk; }
    const s0 = stNow(), [a, b] = cutRange(l), fps = project.fps, run = (W.run = { stop: false }), all = [];
    const t0 = performance.now();
    try {
      const { runTrack } = await import("./trackrun.js");
      for (const [to, part, base] of [[b, 0.6, 0], [a, 0.4, 0.6]]) {
        if (Math.abs(to - s0) < 1 / fps || run.stop) continue;
        const res = await runTrack(l.mediaId, { from: s0, to, quad: q0, plane: false, fps, stop: () => run.stop,
          onStep: ({ p }) => { const pc = Math.round((base + p * part) * 100); W.busy = `Слежу за зоной… ${pc} %`; status(); } });
        if (res.flat) { W.busy = "Мало деталей в зоне: возьми зону побольше, с лицом или краями"; W.run = null; paintNow(); return; }
        all.push(...res.samples);
      }
    } catch (err) { console.error(err); W.busy = "Слежение не вышло: " + String(err?.message || err).slice(0, 60); W.run = null; paintNow(); return; }
    W.run = null;
    if (all.length > 1 && bopWin) {
      all.sort((p, q) => p[0] - q[0]);
      z.trk = { s: all.map((x) => x.map((v) => +v.toFixed(4))), q0 };
      commit(); W.busy = ""; ui.toast(`Зона едет за героем · ${((performance.now() - t0) / 1000).toFixed(0)} с`);
    } else W.busy = run.stop ? "" : "Не получилось проследить";
    paintNow();
  }
  const hint = () => {
    if (W.busy) return W.busy;
    if (W.mode === "pen") return "Обведи пальцем голову или часть героя";
    if (W.mode === "ai") return "Тапни по голове — ИИ выделит её сам";
    if (BS && W.tab === "tpl") return "Шаблон — потом подкрути в «Настройки»";
    if (BS && W.tab === "set") { const m = bassMusic(l); return !m ? "Добавь музыку: форма растёт по ней. Пока — на бит 120 BPM" : bassSpec(m.mediaId) ? "Форма растёт по музыке, тряска и зум — на бит" : "Читаю музыку…"; }
    if (BS && W.tab === "zone" && B.whole) return "Весь объект: края его картинки (лого PNG без фона)";
    if (BS && W.tab === "zone" && !Z()?.trk) return "Обведи круг/лого зоной: её край растёт по музыке";
    if (W.tab === "zone" && Z()?.trk) return "Зона едет за героем. Сдвинешь её — слежение сбросится";
    if (W.tab === "zone") return B.zones.length > 1 ? "Тяни зону и углы. Точка — где шея. Тапни зону, чтобы выбрать" : "Тяни зону и углы, точка — где шея";
    const n = projectBeats(project.layers).filter((x) => x >= l.start && x <= l.start + l.duration).length;
    return n ? `${n} битов на этом куске. Точка — на шею` : "Битов нет — нажми «Найти биты». Пока 120 BPM";
  };
  async function findBeats() {
    const music = project.layers.find((x) => x.type === "audio" && !x.hidden && x.start < l.start + l.duration && x.start + x.duration > l.start) || project.layers.find((x) => x.type === "audio" && !x.hidden);
    if (!music) { ui.toast("Добавь музыку — биты ищутся по ней"); return; }
    W.busy = "Ищу биты…"; paintNow();
    try {
      const list = await beatsFromUrl(await mediaUrl(music.mediaId));
      if (!bopWin) return;
      music.beats = { ...(music.beats || {}), list, mode: music.beats?.mode || "all", v: (music.beats?.v || 0) + 1 };
      commit(); renderTimeline();
      document.querySelectorAll(".beat-dot").forEach((d, i) => { d.style.animationDelay = `${Math.min(i, 60) * 12}ms`; d.classList.add("pop"); });
      W.busy = ""; ui.toast(list.length ? `Найдено битов: ${list.length}` : "Битов не нашлось: поставь метки в «Биты» на музыке");
    } catch (err) { console.error(err); W.busy = ""; ui.toast("Не получилось прочитать музыку"); }
    paintNow();
  }
  const sl = (k, name, min, max) => `<div class="mw-card"><span class="mw-l">${name}</span><input type="range" class="range" data-bp="${k}" min="${min}" max="${max}" step="1"><em id="bp-${k}"></em></div>`;
  const paint = (b) => {
    b.querySelectorAll("[data-bpt]").forEach((x) => x.classList.toggle("on", x.dataset.bpt === W.tab));
    b.querySelectorAll("[data-bpane]").forEach((x) => x.classList.toggle("hidden", x.dataset.bpane !== W.tab));
    b.querySelectorAll("[data-bk2]").forEach((x) => x.classList.toggle("on", x.dataset.bk2 === B.kind));
    b.querySelectorAll("[data-be]").forEach((x) => x.classList.toggle("on", Number(x.dataset.be) === (B.every || 1)));
    const val = { amt: B.amt, body: B.body };
    if (!BS) for (const k of ["amt", "body"]) { const r = b.querySelector(`[data-bp="${k}"]`); if (r) { r.value = val[k]; rangeP(r); b.querySelector(`#bp-${k}`).textContent = k === "amt" ? `${val[k]}°` : `${val[k]}`; } }
    const z = Z();
    b.querySelector(".bp-zl").innerHTML = B.zones.map((_, i) => `<button data-bz="${i}" class="${i === W.sel ? "on" : ""}">${i + 1}</button>`).join("") +
      (B.zones.length < (BS ? 1 : 4) ? `<button data-bz="add" aria-label="Ещё зона">+</button>` : "") + (B.zones.length > 1 ? `<button data-bz="del" aria-label="Убрать зону">−</button>` : "");
    b.querySelectorAll("[data-bsh]").forEach((x) => x.classList.toggle("on", W.mode ? x.dataset.bsh === W.mode : x.dataset.bsh === z?.sh));
    const fo = b.querySelector('[data-bp2="follow"]'); if (fo) { fo.textContent = W.run ? "■ Стоп" : Z()?.trk ? "✓ Следит · заново" : "Следить за героем"; fo.classList.toggle("on", !!Z()?.trk && !W.run); }
    const fb = b.querySelector('[data-bp2="find"]'); if (fb) fb.classList.toggle("busy", W.busy === "Ищу биты…");
    if (BS) {
      b.querySelectorAll("[data-btp]").forEach((x) => x.classList.toggle("on", x.dataset.btp === B.tpl));
      b.querySelectorAll("[data-bfm]").forEach((x) => x.classList.toggle("on", x.dataset.bfm === B.form));
      b.querySelectorAll("[data-bcl]").forEach((x) => x.classList.toggle("on", x.dataset.bcl === B.color));
      b.querySelectorAll("[data-bw]").forEach((x) => x.classList.toggle("on", Number(x.dataset.bw) === (B.whole ? 1 : 0)));
      b.querySelector(".bp-zonetools")?.classList.toggle("hidden", !!B.whole);
      for (const k of ["amt", "neon", "glow", "trail", "shake", "zoom"]) { const r = b.querySelector(`[data-bp="${k}"]`); if (r) { r.value = B[k] ?? 0; rangeP(r); b.querySelector(`#bp-${k}`).textContent = B[k] ?? 0; } }
    }
    b.querySelector(".bp-h").textContent = hint();
  };
  let lastH = 0;
  const fitH = () => requestAnimationFrame(() => { const h = $("#sheet-pick .sheet")?.offsetHeight || 0; if (h && h !== lastH) { lastH = h; $("#screen-editor").style.setProperty("--mk-h", `${h}px`); fitStage(); renderTimeline(); } });
  const refreshWin = () => { const b = $("#pick-body"); if ($("#sheet-pick")._target === l && b.querySelector(".bp-h")) paint(b); paintOv(); fitH(); };
  const paintNow = refreshWin;
  openMkWindow(l, {
    title: BS ? "Бас" : "Вайб",
    html: BS ? `<div class="mw-body cut">
      <div class="mw-ch mg-tabs"><button data-bpt="tpl">Шаблоны</button><button data-bpt="set">Настройки</button><button data-bpt="zone">Зона</button></div>
      <div data-bpane="tpl"><div class="mw-ch mw-scroll bs-tpl">${BASS_TPL.map(([k, n, o]) => `<button data-btp="${k}"><i style="background:${o.color}"></i>${n}</button>`).join("")}</div></div>
      <div data-bpane="set" class="hidden">
        <div class="mw-ch">${BASS_FORMS.map(([k, n]) => `<button data-bfm="${k}">${n}</button>`).join("")}<button data-bp2="find" class="bp-find">Найти биты</button></div>
        <div class="mw-ch bs-cols">${BASS_COLORS.map((c) => `<button data-bcl="${c}" style="--c:${c}" aria-label="Цвет"></button>`).join("")}</div>
        <div class="bs-grid">${sl("amt", "Сила", 0, 100)}${sl("neon", "Неон", 0, 100)}${sl("glow", "Свечение", 0, 100)}${sl("trail", "Шлейф", 0, 6)}${sl("shake", "Тряска", 0, 100)}${sl("zoom", "Зум", 0, 100)}</div>
      </div>
      <div data-bpane="zone" class="hidden">
        <div class="mw-ch"><button data-bw="0">Зона</button><button data-bw="1">Весь объект</button></div>
        <div class="bp-zonetools"><div class="mw-ch bp-zl hidden"></div>
        <div class="mw-ch mw-scroll">${BOP_SHAPES.map(([k, n]) => `<button data-bsh="${k}">${n}</button>`).join("")}</div>
        ${l.kind === "video" ? `<div class="mw-ch"><button data-bp2="follow" class="bp-fol">Следить за героем</button></div>` : ""}</div>
      </div>
      <p class="cut-h bp-h"></p></div>` : `<div class="mw-body cut">
      <div class="mw-ch mg-tabs"><button data-bpt="move">Движение</button><button data-bpt="zone">Зона</button></div>
      <div data-bpane="move">
        <div class="mw-ch">${BOP_KINDS.map(([k, n]) => `<button data-bk2="${k}">${n}</button>`).join("")}<button data-bp2="find" class="bp-find">Найти биты</button></div>
        <div class="mw-ch"><button data-be="1">Каждый бит</button><button data-be="2">Через бит</button></div>
        ${sl("amt", "Сила", 0, 30)}${sl("body", "Тело", 0, 100)}
      </div>
      <div data-bpane="zone" class="hidden">
        <div class="mw-ch bp-zl"></div>
        <div class="mw-ch mw-scroll">${BOP_SHAPES.map(([k, n]) => `<button data-bsh="${k}">${n}</button>`).join("")}</div>
        ${l.kind === "video" ? `<div class="mw-ch"><button data-bp2="follow" class="bp-fol">Следить за героем</button></div>` : ""}
      </div>
      <p class="cut-h bp-h"></p></div>`,
    paint,
    input: (e) => { const k = e.target.dataset.bp; if (!k) return false; B[k] = Number(e.target.value); if (BS) delete B.tpl; return true; },
    click: (e) => {
      if (BS) {
        const tp = e.target.closest("[data-btp]")?.dataset.btp; if (tp) { const o = BASS_TPL.find((x) => x[0] === tp)?.[2]; if (o) Object.assign(B, o, { tpl: tp }); return true; }
        const fm = e.target.closest("[data-bfm]")?.dataset.bfm; if (fm) { B.form = fm; delete B.tpl; return true; }
        const cl = e.target.closest("[data-bcl]")?.dataset.bcl; if (cl) { B.color = cl; delete B.tpl; return true; }
        const bw = e.target.closest("[data-bw]")?.dataset.bw; if (bw != null) { B.whole = Number(bw); W.mode = ""; fitH(); return true; }
      }
      const tb = e.target.closest("[data-bpt]")?.dataset.bpt; if (tb) { W.tab = tb; W.mode = ""; W.busy = ""; fitH(); return true; }
      const k = e.target.closest("[data-bk2]")?.dataset.bk2; if (k) { B.kind = k; return true; }
      const ev = e.target.closest("[data-be]")?.dataset.be; if (ev) { B.every = Number(ev); return true; }
      if (e.target.closest('[data-bp2="find"]')) { if (!W.busy) findBeats(); return false; }
      if (e.target.closest('[data-bp2="follow"]')) { if (W.run) W.run.stop = true; else if (!W.busy) follow(); return false; }
      const bz = e.target.closest("[data-bz]")?.dataset.bz;
      if (bz === "add") { const o = B.zones.length * 0.06; B.zones.push({ sh: "oval", b: [0.32 + o, 0.3 + o, 0.52 + o, 0.5 + o], px: 0.42 + o, py: 0.5 + o }); W.sel = B.zones.length - 1; W.mode = ""; return true; }
      if (bz === "del") { B.zones.splice(W.sel, 1); W.sel = Math.max(0, W.sel - 1); W.mode = ""; return true; }
      if (bz != null) { W.sel = Number(bz); W.mode = ""; return true; }
      const sh = e.target.closest("[data-bsh]")?.dataset.bsh;
      if (sh) {
        W.busy = "";
        if (sh === "pen" || sh === "ai") { W.mode = W.mode === sh ? "" : sh; return true; }
        const z = Z(); W.mode = "";
        if (z.sh === "pen" || z.sh === "ai") { delete z.pts; delete z.m; }
        delete z.trk;
        z.sh = sh; return true;
      }
      return false;
    },
    reset: () => { const zs = B.zones; if (BS) { const keep = { zones: zs, whole: B.whole }; Object.assign(B, structuredClone(BASS_DEF), keep); delete B.tpl; } else { l.bop = { ...BOP_DEF, zones: zs }; Object.assign(B, l.bop); } },
    onClose: () => { if (W.run) W.run.stop = true; cancelAnimationFrame(bopWin?.raf); bopWin = null; ov.classList.add("hidden"); ov.onpointerdown = null; draw(); },
  });
  loop();
}
/* Twixtor (owner 2026-12-05): Дорисовка (motion) or Смешивание; seen on pause and in the export */
const TWX_MODES = [["off", "Выкл"], ["flow", "Дорисовка"], ["blend", "Смешивание"]];
function openTwxWin(l) {
  pause();
  let found = 0;
  sourceFps(l.mediaId).then((f) => { found = f; if (f && l.twx && l.twx.sf !== f) { l.twx.sf = f; commit(); draw(); } paintNow(); });
  const sp = () => { const k = l.kf?.speed?.length ? "по ключам" : `×${+(l.speed || 1).toFixed(2)}`; return k; };
  const paint = (b) => {
    const m = l.twx?.on ? l.twx.mode : "off";
    b.querySelectorAll("[data-twm]").forEach((x) => x.classList.toggle("on", x.dataset.twm === m));
    b.querySelector("#twx-sp").textContent = `Скорость ${sp()} · исходник ${+(l.twx?.sf || found || 0).toFixed(2) || "?"} к/с`;
  };
  const paintNow = () => { const b = $("#pick-body"); if ($("#sheet-pick")._target === l && b.querySelector("#twx-sp")) paint(b); };
  openMkWindow(l, {
    title: "Twixtor",
    html: `<div class="mw-body cut">
      <div class="mw-ch">${TWX_MODES.map(([k, n]) => `<button data-twm="${k}">${n}</button>`).join("")}</div>
      <button class="cut-go" data-twsp="1"><b id="twx-sp">Скорость</b><em>изменить</em></button>
      <p class="cut-h">Дорисовка достраивает кадры по движению, смешивание растворяет соседние. Видно на паузе и в экспорте. Повторы кадров в аниме пропускаются сами.</p></div>`,
    paint,
    click: (e) => {
      const m = e.target.closest("[data-twm]")?.dataset.twm;
      if (m) { if (m === "off") { if (l.twx) l.twx.on = 0; } else l.twx = { ...(l.twx || {}), on: 1, mode: m, ...(found ? { sf: found } : {}) }; draw(); return true; }
      if (e.target.closest("[data-twsp]")) { closePick(); setTimeout(() => { tfTool = "speed"; openTransform(l); }, 60); return false; }
      return false;
    },
    reset: () => { delete l.twx; },
  });
}
function openSubsWin(l) {
  if (!AI_ENABLED) return ui.toast("Автосубтитры скоро: ИИ пока отложен");
  pause();
  let run = null;
  const html = () => run
    ? `<div class="trk"><div class="trk-run"><b id="sub-pc">Готовлю…</b><div class="trk-bar"><i id="sub-bar"></i></div>
       <div class="trk-meta"><span id="sub-st"></span><span></span></div></div><button class="trk-stop" data-sb="stop">■ Стоп</button></div>`
    : `<div class="mw-body cut">
      <div class="mw-ch">${SUB_LANGS.map(([k, n]) => `<button data-sl="${k}">${n}</button>`).join("")}</div>
      <div class="mw-ch">${SUB_SIZES.map(([, , n], i) => `<button data-sz="${i}">${n}</button>`).join("")}</div>
      <button class="cut-go" data-sb="go"><b>Сделать субтитры</b><em>без интернета</em></button>
      <p class="cut-h">В первый раз скачается ИИ (~80 МБ).</p></div>`;
  const paint = (b) => {
    b.querySelectorAll("[data-sl]").forEach((x) => x.classList.toggle("on", x.dataset.sl === subLang));
    b.querySelectorAll("[data-sz]").forEach((x) => x.classList.toggle("on", Number(x.dataset.sz) === subSize));
  };
  const rebuild = () => { const b = $("#pick-body"), h = b.querySelector(".fx-head"); b.querySelectorAll(":scope > :not(.fx-head)").forEach((n) => n.remove()); h.insertAdjacentHTML("afterend", html()); paint(b);
    requestAnimationFrame(() => { const h2 = $("#sheet-pick .sheet")?.offsetHeight; if (h2) { $("#screen-editor").style.setProperty("--mk-h", `${h2}px`); fitStage(); renderTimeline(); } }); };
  const prog = (x) => {
    const pc = $("#sub-pc"), bar = $("#sub-bar"), st = $("#sub-st"); if (!pc) return;
    const k = Math.round(x.p * 100);
    pc.textContent = x.stage === "load" ? `Скачиваю ИИ… ${k} %` : x.stage === "audio" ? "Достаю звук…" : `Слушаю… ${k} %`;
    if (bar) bar.style.width = `${x.stage === "audio" ? 3 : k}%`;
    if (st) st.textContent = x.stage === "load" && x.mb ? `${x.mb} МБ, один раз` : "";
  };
  const go = async () => {
    run = { stop: false }; rebuild();
    try {
      const { audio16k, transcribe, phrases } = await import("./autosubs.js");
      prog({ stage: "audio", p: 0 });
      const [a, b] = cutRange(l), pcm = await audio16k(await mediaUrl(l.mediaId), a, b);
      const words = await transcribe(pcm, { lang: subLang, onProgress: prog, stop: () => run?.stop });
      const [mn, mx] = SUB_SIZES[subSize], list = phrases(words, mn, mx);
      if (!list.length) { ui.toast("Речь не найдена"); return; }
      const lane = ui.uid(), made = [];
      for (const ph of list) {
        const t0 = l.start + invSrc(l, a + ph.start), t1 = l.start + invSrc(l, a + ph.end);
        if (t1 - t0 < 0.05) continue;
        const L = { id: ui.uid(), type: "text", text: ph.text, style: "classic", size: 0.062, x: 0.5, y: 0.8, rotation: 0, opacity: 1, start: t0, duration: Math.max(0.2, t1 - t0), lane, subs: 1 };
        project.layers.push(L); made.push(L);
      }
      commit(); draw();
      ui.toast(`Готово: ${made.length} субтитров. Тапни любой, чтобы поправить`);
    } catch (err) {
      if (String(err?.message) !== "stopped") ui.dialog({ title: "Субтитры не получились", text: `${err?.message || err}\nНужен интернет при первом запуске. Пришли скрин этого окна.`, ok: "Понятно" });
    } finally { run = null; if ($("#sheet-pick")._target === l) rebuild(); }
  };
  openMkWindow(l, {
    title: "Автосубтитры", html: html(), paint,
    onClose: () => { if (run) run.stop = true; },
    click: (e) => {
      const sl = e.target.closest("[data-sl]")?.dataset.sl; if (sl) { subLang = sl; return true; }
      const sz = e.target.closest("[data-sz]")?.dataset.sz; if (sz != null) { subSize = Number(sz); return true; }
      const a = e.target.closest("[data-sb]")?.dataset.sb;
      if (a === "go" && !run) { go(); return false; }
      if (a === "stop" && run) { run.stop = true; return false; }
      return false;
    },
    reset: () => { subLang = "russian"; subSize = 1; },
  });
}
async function openTrackWin(V) {
  const { TRACK_SHAPES, presetQuad, quadAt, mergeSamples } = await import("./track.js");
  const local = () => localOf(V), fps = project.fps;
  const st = { phase: V.trk?.s?.length ? "attach" : "pick", mode: V.trk?.mode || "plane", shape: V.trk?.shape || "free",
    follow: { scale: V.trk?.follow?.scale !== false, rot: V.trk?.follow?.rot !== false }, quad: null, run: null, pickL: false };
  const ar = (V.w || 16) / (V.h || 9);
  const curQuad = () => quadAt(V.trk, srcTime(V, local())) || presetQuad(st.shape, 0.5, 0.5, ar);
  st.quad = curQuad();
  /* picture geometry: parts of the video picture <-> screen px (as displayed, Стабилизация included) */
  const geo = () => {
    const c = canvas(), r = c.getBoundingClientRect(), wr = $(".stage-wrap").getBoundingClientRect();
    const L = layerAt(V, local()), box = mediaBox(L, c.width, c.height), k = r.width / c.width;
    return { cx: r.left - wr.left + L.x * c.width * k, cy: r.top - wr.top + L.y * c.height * k, rot: (L.rotation || 0) * Math.PI / 180,
      kx: (L.sx ?? 1) * k * box.w, ky: (L.sy ?? 1) * k * box.h };
  };
  const toScr = (g, u, v) => { const x = (u - 0.5) * g.kx, y = (v - 0.5) * g.ky; return [g.cx + x * Math.cos(g.rot) - y * Math.sin(g.rot), g.cy + x * Math.sin(g.rot) + y * Math.cos(g.rot)]; };
  const toUv = (g, X, Y) => { const dx = X - g.cx, dy = Y - g.cy, x = dx * Math.cos(-g.rot) - dy * Math.sin(-g.rot), y = dx * Math.sin(-g.rot) + dy * Math.cos(-g.rot); return [x / g.kx + 0.5, y / g.ky + 0.5]; };
  let ov = $("#trk-ov");
  if (!ov) { ov = document.createElementNS("http://www.w3.org/2000/svg", "svg"); ov.id = "trk-ov"; $(".stage-wrap").appendChild(ov); }
  ov.classList.remove("hidden");
  const paintOv = () => {
    const g = geo(), q = st.phase === "pick" ? st.quad : (st.run?.quad || curQuad());
    if (!q) { ov.innerHTML = ""; return; }
    const P = [0, 1, 2, 3].map((i) => toScr(g, q[2 * i], q[2 * i + 1]));
    const poly = P.map((p) => p.join(",")).join(" ");
    let h = "";
    if (V.trk?.s?.length > 1 || st.run) {   // the trail: where the frame's centre went
      const S = st.run ? st.run.samples : V.trk.s, pts = S.map((s) => toScr(g, (s[1] + s[3] + s[5] + s[7]) / 4, (s[2] + s[4] + s[6] + s[8]) / 4));
      if (pts.length > 1) h += `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" class="trk-trail"/>`;
    }
    const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    if (st.shape === "circle" || st.shape === "face") {   // the oval inside the frame, bent with it
      const pts = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, u = 0.5 + 0.5 * Math.cos(a), v = 0.5 + 0.5 * Math.sin(a);
        pts.push(lerp(lerp(P[0], P[1], u), lerp(P[3], P[2], u), v)); }
      h += `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" class="trk-oval"/>`;
    }
    h += `<polygon points="${poly}" class="trk-q"/>`;
    if (st.mode === "plane") for (let i = 1; i < 4; i++) {   // the grid (owner: «похожий на сетку»)
      const f = i / 4, a = lerp(P[0], P[1], f), b = lerp(P[3], P[2], f), c = lerp(P[0], P[3], f), d = lerp(P[1], P[2], f);
      h += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="trk-g"/><line x1="${c[0]}" y1="${c[1]}" x2="${d[0]}" y2="${d[1]}" class="trk-g"/>`;
    } else { const c = P.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]); h += `<path d="M${c[0] - 7} ${c[1]}h14M${c[0]} ${c[1] - 7}v14" class="trk-x"/>`; }
    if (st.phase === "pick") h += P.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="8" class="trk-h"/><circle cx="${p[0]}" cy="${p[1]}" r="22" class="trk-hit" data-c="${i}"/>`).join("");
    else h += P.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" class="trk-d"/>`).join("");
    ov.innerHTML = h;
  };
  /* fingers on the frame: a corner, or the whole frame */
  let drag = null;
  ov.onpointerdown = (e) => {
    if (st.phase !== "pick") return;
    e.stopPropagation(); ov.setPointerCapture(e.pointerId);
    const wr = $(".stage-wrap").getBoundingClientRect(), X = e.clientX - wr.left, Y = e.clientY - wr.top, g = geo();
    const c = e.target.dataset?.c;
    drag = c != null ? { c: Number(c) } : { move: true, uv0: toUv(g, X, Y), q0: st.quad.slice() };
  };
  ov.onpointermove = (e) => {
    if (!drag) return;
    e.stopPropagation();
    const wr = $(".stage-wrap").getBoundingClientRect(), [u, v] = toUv(geo(), e.clientX - wr.left, e.clientY - wr.top), q = st.quad;
    if (drag.move) { const du = u - drag.uv0[0], dv = v - drag.uv0[1]; st.quad = drag.q0.map((x, i) => x + (i % 2 ? dv : du)); }
    else if (st.shape === "free") { q[2 * drag.c] = u; q[2 * drag.c + 1] = v; }
    else {   // preset frames stay a rectangle: the opposite corner holds
      const o = (drag.c + 2) % 4, ou = q[2 * o], ovv = q[2 * o + 1], x0 = Math.min(u, ou), x1 = Math.max(u, ou), y0 = Math.min(v, ovv), y1 = Math.max(v, ovv);
      st.quad = [x0, y0, x1, y0, x1, y1, x0, y1];
      drag.c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].findIndex(([a, b]) => Math.abs(a - u) < 1e-9 && Math.abs(b - v) < 1e-9);
      if (drag.c < 0) drag.c = 2;
    }
    paintOv();
  };
  ov.onpointerup = ov.onpointercancel = () => { drag = null; };
  const layerName = (l) => l.type === "text" ? `Текст «${String(l.text || "").slice(0, 14)}»` : { media: l.kind === "video" ? "Видео" : "Фото", shape: "Фигура", shape3d: "3D-объект", model3d: "3D-модель" }[l.type] || "Слой";
  const others = () => project.layers.filter((l) => l.id !== V.id && l.type !== "audio" && l.type !== "fx");
  const trkMask = () => maskList(V).findIndex((m) => m.trk);
  const ICS = (k) => `<svg viewBox="0 0 24 24">${TRK_SHAPE_IC[k]}</svg>`;
  const html = () => {
    if (st.phase === "run") return `<div class="trk"><div class="trk-run"><b id="trk-pc">Захват… 0 %</b><div class="trk-bar"><i id="trk-bar"></i></div>
      <div class="trk-meta"><span id="trk-fr">Кадр 0</span><span id="trk-eta"></span></div></div><button class="trk-stop" data-tg="stop">■ Стоп</button></div>`;
    if (st.phase === "attach") {
      const pinned = others().filter((l) => l.pin?.id === V.id).length, mi = trkMask() >= 0, sb = !!V.trk?.stab;
      return `<div class="trk"><div class="trk-list">
        <button data-ta="layer" class="${pinned ? "on" : ""}"><i style="background:#4b2a30"></i><b>Слой</b><em>${pinned ? `прицеплено: ${pinned}` : "выбрать"} ›</em></button>
        <div class="trk-layers ${st.pickL ? "" : "hidden"}" id="trk-layers"></div>
        <button data-ta="mask" class="${mi ? "on" : ""}"><i style="background:#2b3644"></i><b>Маска</b><em>${mi ? "едет за объектом" : "маска видео поедет"}</em></button>
        <button data-ta="stab" class="${sb ? "on" : ""}"><i style="background:#233f3e"></i><b>Стабилизация</b><em>${sb ? "включена" : "объект стоит на месте"}</em></button>
      </div><button class="trk-edit" data-ta="edit">‹ Поправить рамку и захватить ещё</button></div>`;
    }
    return `<div class="trk"><span class="mw-l">Что ловить</span>
      <div class="mw-ch"><button data-tm="point" class="${st.mode === "point" ? "on" : ""}">Точка</button><button data-tm="plane" class="${st.mode === "plane" ? "on" : ""}">Плоскость (сетка)</button></div>
      <span class="mw-l">Форма рамки</span>
      <div class="trk-shapes">${TRACK_SHAPES.map(([k, n]) => `<button data-ts="${k}" class="${st.shape === k ? "on" : ""}"><i>${ICS(k)}</i><span>${n}</span></button>`).join("")}</div>
      ${st.mode === "point" ? `<span class="mw-l">Следить за</span><div class="mw-ch"><button class="on" data-tf="pos">Сдвиг</button><button data-tf="scale" class="${st.follow.scale ? "on" : ""}">Размер</button><button data-tf="rot" class="${st.follow.rot ? "on" : ""}">Поворот</button></div>` : ""}
      <div class="trk-go"><button data-tg="back">◀ Назад</button><button data-tg="fwd" class="main">Захватить ▶</button></div></div>`;
  };
  let shown = "";
  const paintBody = (b) => {
    const h = html();
    if (h !== shown) {
      shown = h; b.querySelector(".trk")?.remove(); b.insertAdjacentHTML("beforeend", h);
      const box = b.querySelector("#trk-layers");
      if (box) others().forEach((l) => { const x = document.createElement("button"); x.dataset.tl = l.id; x.className = l.pin?.id === V.id ? "on" : ""; x.textContent = layerName(l); box.appendChild(x); });   // names only as textContent
      if (box && !others().length) box.innerHTML = '<p class="mk-hint">Добавь текст, фото или фигуру — и прицепи сюда</p>';
      requestAnimationFrame(() => { const h2 = $("#sheet-pick .sheet")?.offsetHeight; if (h2) { $("#screen-editor").style.setProperty("--mk-h", `${h2}px`); fitStage(); renderTimeline(); paintOv(); } });
    }
    paintOv();
  };
  const go = async (dir) => {
    const s0 = srcTime(V, local()), end = dir > 0 ? srcTime(V, V.duration) : srcTime(V, 0);
    if (Math.abs(end - s0) < 1 / fps) return ui.toast(dir > 0 ? "Линия в конце видео: поставь её раньше" : "Линия в начале видео");
    const same = V.trk?.s?.length && V.trk.mode === st.mode && V.trk.shape === st.shape;
    const t0Local = local(), started = performance.now();
    st.phase = "run"; st.run = { quad: st.quad, samples: [], stop: false }; shown = ""; paintBody($("#pick-body"));
    let lastSeek = 0;
    try {
      const { runTrack } = await import("./trackrun.js");
      const res = await runTrack(V.mediaId, { from: s0, to: end, quad: st.quad, plane: st.mode === "plane", fps, stop: () => st.run?.stop,
        onStep: ({ t: ts, quad, guess, p }) => {
          if (!st.run) return;
          if (quad) { st.run.quad = quad; st.run.samples.push([ts, ...quad]); }
          else if (guess) st.run.quad = guess;   // hidden behind something: the frame glides on while it is looked for
          ov.classList.toggle("trk-hidden", !quad && !!guess);
          const pc = Math.round(p * 100), el = $("#trk-pc");
          if (el) { el.textContent = `Захват… ${pc} %`; $("#trk-bar").style.width = `${pc}%`; $("#trk-fr").textContent = `Кадр ${st.run.samples.length}`;
            const left = p > 0.05 ? ((performance.now() - started) / p) * (1 - p) / 1000 : 0; $("#trk-eta").textContent = left ? `≈ ${Math.ceil(left)} сек` : ""; }
          const now = performance.now();
          if ((quad || guess) && now - lastSeek > 350)   // seeking the preview is heavy on the phone: ~3 times a second is enough { lastSeek = now; seek(V.start + invSrc(V, ts), { scroll: true }); }
          paintOv();
        } });
      if (res.flat) { st.phase = "pick"; shown = ""; paintBody($("#pick-body")); return ui.toast("Мало деталей в рамке: возьми место с узором, буквами или краями"); }
      if (res.samples.length > 1) {
        V.trk = { ...(V.trk || {}), mode: st.mode, shape: st.shape, follow: { ...st.follow }, s: same ? mergeSamples(V.trk.s, res.samples) : res.samples, t0: same ? V.trk.t0 ?? t0Local : t0Local };
        commit();
      }
      const lostAt = res.lost ? res.at : null;
      st.run = null;
      if (lostAt == null && res.samples.length) await seek(V.start + invSrc(V, res.samples[res.samples.length - 1][0]));   // the line ends where the track ends
      if (lostAt != null) {
        await seek(V.start + invSrc(V, lostAt)); st.quad = curQuad(); st.phase = "pick";
        ui.toast(`Потерял объект на ${fmtTime(V.start + invSrc(V, lostAt))}: поправь рамку и нажми «Захватить»`);
      } else st.phase = V.trk?.s?.length ? "attach" : "pick";
    } catch (err) {
      console.warn("track failed", err); st.run = null; st.phase = "pick";
      ui.toast(`Не получилось прочитать кадры: ${String(err?.message || err).slice(0, 60)}`);
    }
    shown = ""; paintBody($("#pick-body")); draw(); renderTimeline(); renderKeyMarks();
  };
  openMkWindow(V, {
    title: "Захват объекта",
    html: "",
    paint: paintBody,
    row: (bar) => {   // the tracked part of the video on its row
      const S = V.trk?.s; if (!S?.length) return "";
      const w = bar.clientWidth, a = invSrc(V, S[0][0]) / (V.duration || 1), b = invSrc(V, S[S.length - 1][0]) / (V.duration || 1);
      return `<i class="trk-band" style="left:${a * w}px;width:${Math.max(2, (b - a) * w)}px"></i>`;
    },
    reset: () => {   // Сброс: the track and everything riding it
      for (const l of project.layers) if (l.pin?.id === V.id) delete l.pin;
      const i = trkMask(); if (i >= 0) removeMask(V, i);
      delete V.trk; st.phase = "pick"; st.quad = curQuad(); shown = "";
    },
    click: (e) => {
      const d = e.target.closest("[data-tm],[data-ts],[data-tf],[data-tg],[data-ta],[data-tl]")?.dataset;
      if (!d) return false;
      if (d.tm) { st.mode = d.tm; return true; }
      if (d.ts) { const q = st.quad, cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4; st.shape = d.ts; st.quad = presetQuad(d.ts, cx, cy, ar); return true; }
      if (d.tf && d.tf !== "pos") { st.follow[d.tf] = !st.follow[d.tf]; if (V.trk) V.trk.follow = { ...st.follow }; return true; }
      if (d.tg === "fwd" || d.tg === "back") { go(d.tg === "fwd" ? 1 : -1); return false; }
      if (d.tg === "stop") { if (st.run) st.run.stop = true; return false; }
      if (d.ta === "edit") { st.phase = "pick"; st.quad = curQuad(); return true; }
      if (d.ta === "layer") { st.pickL = !st.pickL; shown = ""; return true; }
      if (d.tl) {
        const l = project.layers.find((x) => x.id === d.tl); if (!l) return false;
        if (l.pin?.id === V.id) { delete l.pin; ui.toast("Отцеплено"); }
        else { l.pin = { id: V.id, mode: V.trk.mode, t0: t }; ui.toast(V.trk.mode === "plane" ? "Слой лёг в сетку" : "Слой едет за объектом"); }
        shown = ""; return true;
      }
      if (d.ta === "mask") {
        const i = trkMask();
        if (i >= 0) { removeMask(V, i); return true; }
        const q = curQuad(), bx = V.w || 16, by = V.h || 9, base = Math.min(bx, by);   // box parts; the box has the picture's shape
        const cx = (q[0] + q[2] + q[4] + q[6]) / 4 - 0.5, cy = (q[1] + q[3] + q[5] + q[7]) / 4 - 0.5;
        const len = (i1, i2) => Math.hypot((q[2 * i2] - q[2 * i1]) * bx, (q[2 * i2 + 1] - q[2 * i1 + 1]) * by);
        const rot = Math.atan2((q[3] - q[1]) * by, (q[2] - q[0]) * bx) * 180 / Math.PI;
        const round = st.shape === "circle" || st.shape === "face";
        const m = { type: st.shape === "free" || V.trk.mode === "plane" ? "pen" : round ? "circle" : "rect", mode: "add", x: cx, y: cy, w: len(0, 1) / base, h: len(1, 2) / base, rot,
          feather: 0, round: 0, op: 100, exp: 0, invert: false, bz: 1, pts: [0, 1, 2, 3].map((k) => [q[2 * k] - 0.5 - cx, q[2 * k + 1] - 0.5 - cy, 0, 0]),
          trk: { mode: V.trk.mode, t0: local(), shape: st.shape } };
        if (m.type === "pen") { m.rot = 0; m.w = 0.6; m.h = 0.6; }
        if (!V.mask) V.mask = m; else (V.masks ??= []).push(m);
        ui.toast("Маска едет за объектом");
        return true;
      }
      if (d.ta === "stab") { V.trk.stab = !V.trk.stab; if (V.trk.stab) V.trk.zoom ??= 1.1; return true; }
      return false;
    },
  });
  const sheet = $("#sheet-pick"), prevHide = sheet._onHide;
  sheet._onHide = () => { if (st.run) st.run.stop = true; ov.classList.add("hidden"); ov.innerHTML = ""; openTrackWin._repaint = null; prevHide?.(); };
  openTrackWin._repaint = paintOv;
}
/** Захват объекта on a text, photo or shape: pin it to a video that already has a track. */
function openPinWin(L) {
  const vids = project.layers.filter((v) => v.id !== L.id && v.trk?.s?.length);
  if (!vids.length) return ui.toast("Сначала сделай «Захват объекта» на видео, потом прицепи сюда");
  openMkWindow(L, {
    title: "Прицепить к захвату",
    html: `<div class="trk"><div class="trk-layers" id="trk-vids"></div><p class="mk-hint">Плоскость: слой ляжет в сетку. Точка: поедет, вырастет и повернётся за объектом</p></div>`,
    paint: (b) => { const box = b.querySelector("#trk-vids"); box.innerHTML = "";
      vids.forEach((v, i) => { const x = document.createElement("button"); x.dataset.tv = v.id; x.className = L.pin?.id === v.id ? "on" : "";
        x.textContent = `Видео ${i + 1} · ${v.trk.mode === "plane" ? "сетка" : "точка"}`; box.appendChild(x); }); },
    click: (e) => { const id = e.target.closest("[data-tv]")?.dataset.tv; if (!id) return false;
      const v = vids.find((x) => x.id === id);
      if (L.pin?.id === id) delete L.pin; else L.pin = { id, mode: v.trk.mode, t0: t };
      return true; },
    reset: () => { delete L.pin; },
  });
}

/* ---------- «Обрезка» from the home screen (owner 2026-12-05, «оба режима, переключатель»): По биту = the existing
   Авто-нарезка under the music's beats; По сценам = split every video where the scene changes (scenes.js). A small card at
   the bottom; «+ Видео» / «+ Музыка» open the usual add panel. ---------- */
let acState = null;
export function openAutoCut() {
  if (!project) return;
  acState = { mode: "beat", busy: "", sig: "" };
  let el = $("#ac-card");
  if (!el) {
    el = document.createElement("div"); el.id = "ac-card"; el.className = "ac-card"; $("#screen-editor").appendChild(el);
    el.addEventListener("click", acClick);
  }
  el.classList.remove("hidden");
  clearInterval(acTick); acTick = setInterval(acPaint, 500);
  acPaint();
}
let acTick = 0;
function acClose() { clearInterval(acTick); acState = null; $("#ac-card")?.classList.add("hidden"); }
function acPaint() {
  const el = $("#ac-card");
  if (!el || !acState) return;
  if (!project || $("#screen-editor").classList.contains("hidden")) return acClose();
  el.classList.toggle("under", !$("#add-panel").classList.contains("hidden"));
  const vids = project.layers.filter((x) => x.type === "media" && x.kind === "video" && !x.hidden);
  const music = project.layers.find((x) => x.type === "audio" && !x.hidden);
  const beat = acState.mode === "beat", ready = vids.length && (!beat || music);
  const sig = [acState.mode, vids.length, !!music, acState.busy].join("|");
  if (sig === acState.sig) return;
  acState.sig = sig;
  el.innerHTML = `<div class="ac-head"><b>Авто-нарезка</b><button data-ac="close" aria-label="Закрыть"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="ac-seg"><button data-ac="beat" class="${beat ? "on" : ""}">По биту</button><button data-ac="scene" class="${beat ? "" : "on"}">По сценам</button></div>
    <p class="ac-h">${beat ? "Куски видео встанут под каждый бит музыки" : "Видео разрежется там, где меняется сцена"}</p>
    <div class="ac-steps"><button data-ac="addv" class="${vids.length ? "ok" : ""}">${vids.length ? `✓ Видео: ${vids.length}` : "+ Видео"}</button>${beat ? `<button data-ac="adda" class="${music ? "ok" : ""}">${music ? "✓ Музыка" : "+ Музыка"}</button>` : ""}</div>
    <button class="ac-go" data-ac="go"${ready && !acState.busy ? "" : " disabled"}>${acState.busy ? escapeHtml(acState.busy) : "Нарезать"}</button>`;
}
async function acClick(e) {
  const a = e.target.closest("[data-ac]")?.dataset.ac;
  if (!a || !acState) return;
  ui.buzz();
  if (a === "close") { if (acState.busy) acState.stop = true; return acClose(); }
  if (acState.busy) return;
  if (a === "beat" || a === "scene") { acState.mode = a; return acPaint(); }
  if (a === "addv") return openAddPanel("media");
  if (a === "adda") return openAddPanel("sound");
  if (a !== "go") return;
  pause(); select(null);
  const vids = project.layers.filter((x) => x.type === "media" && x.kind === "video" && !x.hidden);
  try {
    if (acState.mode === "beat") {
      const music = project.layers.find((x) => x.type === "audio" && !x.hidden);
      if (!music?.beats?.list?.length) {
        acState.busy = "Ищу биты…"; acPaint();
        const list = await beatsFromUrl(await mediaUrl(music.mediaId));
        if (!list.length) { ui.toast("Битов не нашлось: поставь метки в «Биты» на музыке"); return; }
        music.beats = { ...(music.beats || {}), list, mode: music.beats?.mode || "all", v: (music.beats?.v || 0) + 1 };
      }
      const marks = projectBeats(project.layers);
      const n = autoCutBeats(music, marks);
      commit(); renderTimeline(); draw();
      ui.toast(n ? `Нарезано: ${n} кусков на биты` : "Нечего резать"); if (n) acClose();
    } else {
      const times = [];
      for (let i = 0; i < vids.length && !acState?.stop; i++) {
        const l = vids[i], sp = l.speed || 1, inn = l.in || 0;
        const cuts = await findScenes(l.mediaId, { from: inn, to: inn + l.duration * sp, stop: () => acState?.stop,
          onStep: (p) => { if (acState) { acState.busy = `Ищу сцены… ${Math.round(((i + p) / vids.length) * 100)} %`; acPaint(); } } });
        for (const s of cuts) times.push(l.start + (s - inn) / sp);
      }
      if (!acState || acState.stop) return;
      const n = cutAtBeats(times.sort((p, q) => p - q));
      renderTimeline(); draw();
      ui.toast(n ? `Разрезано по сценам: +${n} кусков` : "Смен сцен не нашлось"); if (n) acClose();
    }
  } catch (err) { console.error(err); ui.toast(`Не получилось: ${String(err?.message || err).slice(0, 60)}`); }
  finally { if (acState) { acState.busy = ""; acPaint(); } }
}

/* Главная «Субтитры» (owner 2026-12-05, п.7: «только раздел автосубтитров»): a small card like Авто-нарезка -
   add a video or music, then «Сделать субтитры» opens the Автосубтитры window on it. */
let sbTick = 0;
/* Слоты (Импорт XML Alight Motion, шаблоны): a card lists the preset's files; each one is filled with the user's own */
export function openSlots() {
  if (!project?.slots?.length) return;
  let el = $("#slot-card");
  if (!el) {
    el = document.createElement("div"); el.id = "slot-card"; el.className = "ac-card"; $("#screen-editor").appendChild(el);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sl]"); if (!b) return; ui.buzz();
      if (b.dataset.sl === "close") return el.classList.add("hidden");
      slotKey = b.dataset.sl; pickMedia("slot");
    });
  }
  el.classList.remove("hidden"); slotPaint();
}
function slotPaint() {
  const el = $("#slot-card"); if (!el || !project?.slots?.length) return;
  const rows = project.slots.map((s, i) => {
    const n = project.layers.filter((x) => x.slot === s.key).length, done = project.layers.some((x) => x.slot === s.key && x.slotDone);
    const b = document.createElement("button"); b.dataset.sl = s.key; b.className = done ? "ok" : "";
    b.textContent = `${done ? "✓" : "+"} ${s.kind === "video" ? "Видео" : "Фото"} ${i + 1}${n > 1 ? ` · ${n} кусков` : ""}`;   // text only: names come from the file
    return b;
  });
  const all = project.slots.every((s) => project.layers.some((x) => x.slot === s.key && x.slotDone));
  el.innerHTML = `<div class="ac-head"><b>${all ? "Готово" : "Вставь свои файлы"}</b><button data-sl="close" aria-label="Закрыть"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <p class="ac-h">${all ? "Все слоты заполнены. Жми ▶" : "Монтаж из пресета уже стоит: выбери, что вставить в каждый слот"}</p><div class="ac-steps sl-rows"></div>`;
  el.querySelector(".sl-rows").append(...rows);
}
export function openSubsStart() {
  if (!project) return;
  if (!AI_ENABLED) return ui.toast("Автосубтитры скоро: ИИ пока отложен");
  let el = $("#sb-card");
  if (!el) {
    el = document.createElement("div"); el.id = "sb-card"; el.className = "ac-card"; $("#screen-editor").appendChild(el);
    el.addEventListener("click", (e) => {
      const a = e.target.closest("[data-sb2]")?.dataset.sb2; if (!a) return; ui.buzz();
      if (a === "close") return sbClose();
      if (a === "addv") return openAddPanel("media");
      if (a === "adda") return openAddPanel("sound");
      if (a === "go") { const l = sbTarget(); if (!l) return; sbClose(); select({ type: "layer", id: l.id }); setSec("sound"); openSubsWin(l); }
    });
  }
  el.classList.remove("hidden"); el._sig = "";
  clearInterval(sbTick); sbTick = setInterval(sbPaint, 500); sbPaint();
}
const sbTarget = () => project?.layers.find((x) => !x.hidden && ((x.type === "media" && x.kind === "video") || x.type === "audio"));
function sbClose() { clearInterval(sbTick); $("#sb-card")?.classList.add("hidden"); }
function sbPaint() {
  const el = $("#sb-card"); if (!el) return;
  if (!project || $("#screen-editor").classList.contains("hidden")) return sbClose();
  el.classList.toggle("under", !$("#add-panel").classList.contains("hidden"));
  const l = sbTarget(), sig = l ? l.id : "-";
  if (sig === el._sig) return; el._sig = sig;
  el.innerHTML = `<div class="ac-head"><b>Автосубтитры</b><button data-sb2="close" aria-label="Закрыть"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <p class="ac-h">ИИ услышит речь и сам поставит текст по времени</p>
    <div class="ac-steps"><button data-sb2="addv" class="${l?.type === "media" ? "ok" : ""}">${l?.type === "media" ? "✓ Видео" : "+ Видео"}</button><button data-sb2="adda" class="${l?.type === "audio" ? "ok" : ""}">${l?.type === "audio" ? "✓ Звук" : "+ Звук"}</button></div>
    <button class="ac-go" data-sb2="go"${l ? "" : " disabled"}>Сделать субтитры</button>`;
}
