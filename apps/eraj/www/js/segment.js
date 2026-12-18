/* ИИ-вырезание героя ОТЛОЖЕНО (owner 2026-12-18: "убери, но оставь для пока, мы их вернем").
   Настоящий модуль: docs/eframe/ii-potom/www-js/segment.js (+ SegmentPlugin.java, модели, make_cut_model.py).
   Здесь заглушка с теми же именами, чтобы editor/export/layers/magic работали без модели и без ONNX Runtime.
   Как вернуть: docs/eframe/ii-potom/README.md */
export const AI_ENABLED = false;
const OFF = () => new Error("ИИ отложен: скоро вернётся");
export function freeCutEngine() {}
export function freeSam() {}
export function setCutRedraw() {}
export function deleteCut() {}
export function tapForget() {}
export function cutMaskAt() { return null; }
export async function cutReady() {}
export function applyCut(pic) { return pic; }
export function cutThumb() { return true; }
export async function runCut() { throw OFF(); }
export async function runTap() { throw OFF(); }
export async function tapPrepare() { throw OFF(); }
export async function tapMask() { throw OFF(); }
export async function tapMaskMulti() { throw OFF(); }
