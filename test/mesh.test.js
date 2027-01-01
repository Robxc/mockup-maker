import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMesh, centreCrop, packPoints, spotGrid, unpackPoints } from "../studio/mesh.js";

const grid = (cols, rows) => ({
  cols,
  rows,
  points: Array.from({ length: (cols + 1) * (rows + 1) }, (_, i) => [
    0.2 + ((i % (cols + 1)) / cols) * 0.6,
    0.3 + (Math.floor(i / (cols + 1)) / rows) * 0.4,
  ]),
});

test("the mesh keeps every point and spills half a cell past the edge", () => {
  const { vertices, indices } = buildMesh(grid(4, 2));
  assert.equal(vertices.length, 7 * 5 * 4);
  assert.equal(indices.length, 6 * 4 * 6);
  assert.ok(Math.max(...indices) < 35);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
  [0.2 - 0.075, 0.3 - 0.1, 0, 0].forEach((value, i) => near(vertices[i], value));
  [0.8 + 0.075, 0.7 + 0.1, 1, 1].forEach((value, i) => near(vertices[vertices.length - 4 + i], value));
  [0.2, 0.3, 0, 0].forEach((value, i) => near(vertices[(7 + 1) * 4 + i], value));
});

test("a crop is centred, has the wanted shape and stays inside", () => {
  for (const [w, h, ratio] of [[2400, 1600, 1.5], [1600, 2400, 9 / 16], [1600, 2400, 0.8], [1600, 2400, 1]]) {
    const crop = centreCrop(w, h, ratio);
    assert.ok(Math.abs((crop.w * w) / (crop.h * h) - ratio) < 1e-9);
    assert.ok(crop.w <= 1 && crop.h <= 1 && Math.max(crop.w, crop.h) === 1);
    assert.ok(Math.abs(crop.x * 2 + crop.w - 1) < 1e-9);
  }
});

test("points come back exactly after packing", () => {
  const points = Array.from({ length: 12 }, (_, i) => [Math.round((0.1 + (i % 4) * 0.21 + Math.sin(i) * 0.01) * 1e5) / 1e5, Math.round((-0.02 + Math.floor(i / 4) * 0.33) * 1e5) / 1e5]);
  const slot = { ratio: 1.5, cols: 3, rows: 2, points };
  const packed = packPoints(slot);
  assert.equal(packed.points, undefined);
  assert.deepEqual(unpackPoints(packed), slot);
});

test("a small print follows the large area inside it and goes on straight past it", () => {
  const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why}: ${a} is not ${b}`);
  const points = [];
  for (let row = 0; row <= 4; row++) for (let col = 0; col <= 3; col++) points.push([0.2 + col * 0.1, 0.1 + row * 0.1]);
  const slot = { ratio: 0.75, cols: 3, rows: 4, points };
  const past = spotGrid(slot, { u: 1.5, v: 0.5, w: 0.2, turn: 0 }, 2).points;
  // 0.2 of an area that is 0.3 wide and 0.4 tall, with its middle half a width past the right edge.
  [[0, 0.62, 0.27], [4, 0.65, 0.3], [8, 0.68, 0.33]].forEach(([at, x, y]) => (near(past[at][0], x, "across"), near(past[at][1], y, "down")));
  const turned = spotGrid(slot, { u: 0.5, v: 0.5, w: 0.2, turn: 90 }, 2).points;
  near(turned[1][0], 0.38, "a quarter turn clockwise puts the top on the right");
  near(turned[1][1], 0.3, "and level with the middle");
  const round = spotGrid(slot, { u: 1.5, v: 0.5, w: 0.2, turn: 0, round: 1 }, 2).points;
  assert.ok(round[5][0] < 0.65 && round[5][0] > 0.64, "a print round an arm ends just inside its edge");
  assert.ok(round[5][0] - round[4][0] < round[4][0] - round[3][0], "and narrows towards it");
  const other = spotGrid(slot, { u: 1.5, v: 0.5, w: 0.2, turn: 0, round: -1 }, 2).points;
  near(other[4][0] - 0.65, 0.65 - round[4][0], "the other arm is the mirror of it");
  points[5] = [0.3, 0.23];
  near(spotGrid(slot, { u: 1 / 3, v: 0.25, w: 0.1, turn: 0 }, 2).points[4][1], 0.23, "it follows a fold");
});
