// Copies the Cyrillic + Latin font files the app uses into www/fonts, so it works offline.
import { copyFileSync, mkdirSync } from "node:fs";
const want = [
  ["unbounded", ["700", "800"]],
  ["russo-one", ["400"]],
  ["oswald", ["400", "600"]],
];
mkdirSync("www/fonts", { recursive: true });
for (const [family, weights] of want)
  for (const w of weights)
    for (const subset of ["cyrillic", "latin"]) {
      const f = `${family}-${subset}-${w}-normal.woff2`;
      copyFileSync(`node_modules/@fontsource/${family}/files/${f}`, `www/fonts/${f}`);
    }
console.log("fonts copied");
