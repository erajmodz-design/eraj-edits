/* Автосубтитры (Whisper) ОТЛОЖЕНЫ (owner 2026-12-18). Настоящий модуль: docs/eframe/ii-potom/www-js/autosubs.js
   (+ www-lib/transformers.min.js). Заглушка: кнопка скрыта, при вызове даёт понятную ошибку. */
export const AI_ENABLED = false;
const OFF = () => new Error("Автосубтитры отложены: скоро вернутся");
export async function audio16k() { throw OFF(); }
export async function transcribe() { throw OFF(); }
export function phrases() { return []; }
