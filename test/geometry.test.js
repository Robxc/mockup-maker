import assert from "node:assert/strict";
import { test } from "node:test";
import { castShadow, hang, hangToFit } from "../src/geometry.js";

const close = (a, b, message) => assert.ok(Math.abs(a - b) < 0.01, `${message ?? ""} ${a} vs ${b}`);
const shapes = (...ratios) => ratios.map((ratio) => ({ ratio }));

test("every poster gets the same area, whatever its shape", () => {
  const { frames } = hang(shapes(0.5, 1, 2), 2000, { size: 200 });
  for (const { w, h } of frames) close(w * h, 200 * 200);
});

test("a weighted poster gets that many times the area", () => {
  const { frames } = hang([{ ratio: 1 }, { ratio: 1, weight: 2 }], 2000, { size: 200 });
  close(frames[1].w * frames[1].h, 2 * frames[0].w * frames[0].h);
});

test("frames stay on the wall and never overlap", () => {
  const ratios = [0.66, 1.5, 1, 0.75, 0.5, 1.2, 0.7, 2.2, 1, 0.6, 1.8];
  for (let count = 1; count <= ratios.length; count++)
    for (const width of [280, 390, 768, 1280, 2400]) {
      const { frames, height } = hang(shapes(...ratios.slice(0, count)), width, { size: 180, gap: 24, mount: 14 });
      assert.equal(frames.length, count);
      frames.forEach((a, i) => {
        assert.ok(a.x >= -0.02 && a.x + a.w <= width + 0.02, `poster ${i} leaves a ${width}px wall`);
        assert.ok(a.y >= 0 && a.y + a.h <= height + 0.01);
        for (const b of frames.slice(i + 1))
          assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
      });
    }
});

test("rows come out even instead of stranding the last poster", () => {
  // Four squares fit across, so filling greedily would leave one alone.
  const { frames } = hang(shapes(1, 1, 1, 1, 1), 480, { size: 100, gap: 20 });
  const perRow = Object.values(Object.groupBy(frames, ({ y }) => y)).map((row) => row.length);
  assert.deepEqual(perRow.toSorted(), [2, 3]);
});

test("posters in a row share a centre line", () => {
  const { frames } = hang(shapes(0.5, 2), 1000, { size: 200 });
  close(frames[0].y + frames[0].h / 2, frames[1].y + frames[1].h / 2);
});

test("a poster too wide for the wall shrinks and keeps its shape", () => {
  const { frames } = hang(shapes(3), 200, { size: 300, mount: 10 });
  close(frames[0].w, 200);
  close((frames[0].w - 20) / (frames[0].h - 20), 3);
});

test("an empty or hidden wall takes no space", () => {
  assert.deepEqual(hang([], 800), { height: 0, frames: [] });
  assert.deepEqual(hang(shapes(1), 0), { height: 0, frames: [] });
});

test("shadows fall away from the lamp and grow with distance", () => {
  const lamp = { x: 500, y: 300, z: 400 };
  const left = castShadow({ x: 400, y: 300 }, lamp, 16);
  const right = castShadow({ x: 600, y: 300 }, lamp, 16);
  const far = castShadow({ x: 900, y: 300 }, lamp, 16);
  assert.ok(left.x < 0 && right.x > 0);
  assert.ok(far.x > right.x && far.dim > right.dim);
});

test("a poster right under the lamp is fully lit, and shadows have a limit", () => {
  const lamp = { x: 0, y: 0, z: 100 };
  assert.deepEqual(castShadow({ x: 0, y: 0 }, lamp, 16), { x: 0, y: 0, dim: 0 });
  close(castShadow({ x: 1e6, y: 0 }, lamp, 16).x, 48);
});

test("posters fill a fixed area without spilling out or changing relative size", () => {
  for (const [width, height] of [[2400, 1600], [1000, 1900], [500, 500]])
    for (const posters of [shapes(1), shapes(0.66, 1.5, 1), shapes(0.6, 0.7, 1.5, 1, 2, 0.75, 1)]) {
      const hung = hangToFit(posters, width, height);
      assert.ok(hung.height <= height + 0.01 && hung.height > 0);
      for (const { x, w, h } of hung.frames) {
        assert.ok(x >= -0.02 && x + w <= width + 0.02);
        close((w - hung.size * 0.2) * (h - hung.size * 0.2), hung.size ** 2);
      }
    }
});
