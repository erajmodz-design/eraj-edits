// Copies fonts and browser libraries the app uses into www/, so it works offline inside the APK.
import { copyFileSync, mkdirSync } from "node:fs";
const fonts = [
  ["unbounded", ["700", "800"]],
  ["russo-one", ["400"]],
  ["oswald", ["400", "600"]],
];
mkdirSync("www/fonts", { recursive: true });
for (const [family, weights] of fonts)
  for (const w of weights)
    for (const subset of ["cyrillic", "latin"]) {
      const f = `${family}-${subset}-${w}-normal.woff2`;
      copyFileSync(`node_modules/@fontsource/${family}/files/${f}`, `www/fonts/${f}`);
    }
mkdirSync("www/vendor", { recursive: true });
copyFileSync("node_modules/mediabunny/dist/bundles/mediabunny.min.mjs", "www/vendor/mediabunny.js");
copyFileSync("node_modules/@mediabunny/aac-encoder/dist/bundles/mediabunny-aac-encoder.min.mjs", "www/vendor/mediabunny-aac-encoder.js");
copyFileSync("node_modules/@capacitor/core/dist/capacitor.js", "www/vendor/capacitor.js");
mkdirSync("www/vendor/three", { recursive: true });
for (const f of ["three.module.js", "three.core.js"]) copyFileSync(`node_modules/three/build/${f}`, `www/vendor/three/${f}`);
copyFileSync("node_modules/three/examples/jsm/environments/RoomEnvironment.js", "www/vendor/three/RoomEnvironment.js");
console.log("fonts and vendor libraries copied");
