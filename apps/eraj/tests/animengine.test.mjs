// Run: node --test apps/eraj/tests/animengine.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../www/js/animengine.js";

const close = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test("Newton solve hits x(s) = t within 1e-5", () => {
  for (const [x1, x2] of [[0.65, 0.35], [0.95, 0.05], [0, 1], [0.42, 1], [1, 0]]) {
    for (let tx = 0; tx <= 1; tx += 0.05) {
      const s = E.solveS(x1, x2, tx);
      const x = 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s * s * x2 + s ** 3;
      assert.ok(Math.abs(x - tx) < 1e-5, `x1=${x1} x2=${x2} tx=${tx}`);
    }
  }
});

test("linear curve is identity, ease-in-out is symmetric", () => {
  const lin = E.curve(0, 0, 1, 1), io = E.curve(0.65, 0, 0.35, 1);
  for (let x = 0; x <= 1; x += 0.1) { close(E.ease(lin, x), x); close(E.ease(io, x) + E.ease(io, 1 - x), 1); }
});

test("x is clamped to [0,1], y is free (overshoot)", () => {
  const c = E.curve(-0.5, 1.56, 1.7, -0.35);
  assert.equal(c.p1.x, 0); assert.equal(c.p2.x, 1);
  assert.equal(c.p1.y, 1.56); assert.equal(c.p2.y, -0.35);
  const ov = E.curve(0.34, 1.56, 0.64, 1);
  const peak = Math.max(...Array.from({ length: 101 }, (_, i) => E.ease(ov, i / 100)));
  assert.ok(peak > 1.05, "overshoot goes past 100 %");
});

test("per-property tracks interpolate between keys", () => {
  const tr = E.createTrack(0);
  E.setKey(tr, 0, 0); E.setKey(tr, 2, 100);
  tr.keys[0].curve = E.curve(0, 0, 1, 1);
  close(E.valueAt(tr, 1), 50); close(E.valueAt(tr, -1), 0); close(E.valueAt(tr, 5), 100);
  close(E.speedAt(tr, 1), 50); // 100 units over 2 s, linear
});

test("smooth key keeps both handles collinear; broken key does not", () => {
  const tr = E.createTrack(0);
  E.setKey(tr, 0, 0); E.setKey(tr, 1, 100); E.setKey(tr, 3, 20);
  E.moveHandle(tr, 1, "out", { t: 1.5, v: 60 }); // smooth by default
  const out = E.outHandle(tr, 1), inn = E.inHandle(tr, 1), k = tr.keys[1];
  const s1 = (out.v - k.v) / (out.t - k.t), s2 = (k.v - inn.v) / (k.t - inn.t);
  close(s1, s2, 1e-6);
  E.setHandleMode(tr, 1, "broken");
  const before = JSON.stringify(tr.keys[0].curve);
  E.moveHandle(tr, 1, "out", { t: 2, v: 150 });
  assert.equal(JSON.stringify(tr.keys[0].curve), before, "broken: in-handle stays");
});

test("speed graph drag sets the speed at the key", () => {
  const tr = E.createTrack(0);
  E.setKey(tr, 0, 0); E.setKey(tr, 1, 100);
  E.setHandleSpeed(tr, 0, "out", 300, 0.4);
  close(E.keySpeed(tr, 0, "out"), 300, 0.5);
  close(tr.keys[0].curve.p1.x, 0.4);
});

test("graph bounds grow with overshoot", () => {
  const tr = E.createTrack(0);
  E.setKey(tr, 0, 0); E.setKey(tr, 1, 100);
  tr.keys[0].curve = E.curve(0.34, 1.56, 0.64, 1);
  const b = E.graphBounds(tr);
  assert.ok(b.v1 > 110, `top ${b.v1}`);
});

test("formula presets (bounce) end at 1", () => {
  close(E.ease({ fn: "bounce" }, 1), 1); close(E.ease({ fn: "elastic" }, 1), 1); assert.equal(E.ease({ fn: "hold" }, 0.99), 0);
});
