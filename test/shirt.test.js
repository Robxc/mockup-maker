import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { createFinder, fitWithin, measure, onCloth, onPicture, presetFor, pull, settle, sideShown, tidyAngle, wrap } from "../studio/shirt/place.js";
import { fold, unfold, unpack } from "../studio/shirt/model.js";
import { pack, readGlb } from "../studio/shirt/pack-model.js";

const near = (a, b, within = 1e-9) => assert.ok(Math.abs(a - b) <= within, `${a} is not ${b}`);
const shirt = { side: 0.26, hem: -0.74, neckFront: -0.1, neckBack: -0.03, sleeves: { left: { cuff: -0.22, top: 0 }, right: { cuff: -0.22, top: 0 } } };
const round = shirt.side * 4;
const print = { x: 0.1, y: -0.3, size: 0.3, shape: 1.5, turn: 0 };

test("the middle and corners of a picture land where they should", () => {
  const { width, height } = measure(print);
  near(width, 0.3);
  near(height, 0.2);
  const middle = onPicture(print, print, round);
  near(middle.x, 0.5);
  near(middle.y, 0.5);
  const corner = onPicture(print, { x: print.x - width / 2, y: print.y + height / 2 }, round);
  near(corner.x, 0);
  near(corner.y, 0);
});

test("a print keeps its shape at any angle, and cloth and picture places match", () => {
  for (const turn of [0, 30, 90, -135, 180])
    for (const place of [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.3, y: 0.8 }]) {
      const back = onPicture({ ...print, turn }, onCloth({ ...print, turn }, place), round);
      near(back.x, place.x);
      near(back.y, place.y);
    }
});

test("a positive turn is clockwise", () => {
  const right = onCloth({ ...print, turn: 90 }, { x: 1, y: 0.5 });
  near(right.x, print.x);
  assert.ok(right.y < print.y);
});

test("a print runs round the side seam from the front to the back", () => {
  const strip = { ...print, x: shirt.side, turn: 0 };
  const front = onPicture(strip, { x: shirt.side - 0.05, y: strip.y }, round);
  const back = onPicture(strip, { x: shirt.side + 0.05, y: strip.y }, round);
  near(front.x + back.x, 1);
  assert.ok(front.x > 0 && back.x < 1);
});

test("a print on the other side seam meets itself where the measure starts again", () => {
  const strip = { ...print, x: 3 * shirt.side };
  near(onPicture(strip, { x: -shirt.side, y: strip.y }, round).x, 0.5);
  near(onPicture(strip, { x: -shirt.side + 0.03, y: strip.y }, round).x, 0.6);
  near(onPicture(strip, { x: 3 * shirt.side - 0.03, y: strip.y }, round).x, 0.4);
});

test("a front print never shows on the back", () => {
  const { x } = onPicture({ ...print, x: 0 }, { x: 2 * shirt.side, y: print.y }, round);
  assert.ok(x < 0 || x > 1);
});

test("a sleeve carries on from its own side of the shirt only", () => {
  const [front, back] = [{ ...print, x: 0 }, { ...print, x: 2 * shirt.side }];
  // The far end of the back half of a sleeve comes close to the middle of the front, the long way round.
  const far = { x: 0.05, y: print.y };
  assert.equal(onPicture(front, far, round, 2 * shirt.side).x, Infinity);
  near(onPicture(front, far, round, 0).x, 0.5 + 0.05 / 0.3);
  near(onPicture({ ...back, size: 1.1 }, far, round, 2 * shirt.side).x, 0.5 - (2 * shirt.side - 0.05) / 1.1);
  // A picture on the side seam reaches both halves, also where the measure starts again.
  near(onPicture({ ...print, x: 3 * shirt.side }, { x: -shirt.side - 0.03, y: print.y }, round, 0).x, 0.4);
  near(onPicture({ ...print, x: 3 * shirt.side }, { x: 3 * shirt.side + 0.03, y: print.y }, round, 2 * shirt.side).x, 0.6);
});

test("distances take the short way round", () => {
  near(wrap(0.9, 1), -0.1);
  near(wrap(-0.9, 1), 0.1);
  assert.equal(wrap(5, 0), 5);
  assert.equal(tidyAngle(270), -90);
  assert.equal(tidyAngle(-180), 180);
});

test("angles settle on quarter turns only when close", () => {
  assert.equal(settle(88), 90);
  assert.equal(settle(-2), 0);
  assert.equal(settle(45), 45);
});

test("pulling a handle scales and turns round the middle", () => {
  const { scale, turn } = pull({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 20 });
  near(scale, 2);
  near(turn, 90);
  assert.equal(pull({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 5 }).scale, 1);
});

test("presets keep pictures of any shape on the shirt", () => {
  for (const shape of [0.1, 0.5, 1, 2, 8])
    for (const part of ["front", "back"]) {
      const place = presetFor(part, shape, shirt);
      const { width, height } = measure({ ...place, shape });
      assert.ok(width <= 0.2801 && height <= 0.3801, `${part} ${shape}`);
      assert.ok(place.y + height / 2 < (part === "back" ? shirt.neckBack : shirt.neckFront));
      near(width / height, shape, 1e-6);
    }
});

test("a tall picture at the side becomes a strip down to the hem", () => {
  const strip = presetFor("side-left", 0.2, shirt);
  near(strip.y - strip.size / 2, shirt.hem);
  near(strip.x, shirt.side);
});

test("the side in view follows the turn", () => {
  assert.deepEqual([0, 80, 100, 180, -170, 350].map(sideShown), ["front", "front", "back", "back", "back", "front"]);
});

test("huge pictures are made smaller, small ones are left alone", () => {
  assert.deepEqual(fitWithin(12000, 6000, 2048), { width: 2048, height: 1024 });
  assert.deepEqual(fitWithin(300, 200, 2048), { width: 300, height: 200 });
  assert.deepEqual(fitWithin(20000, 1, 2048), { width: 2048, height: 1 });
});

test("the finder gives the triangle under a point, also below zero", () => {
  const find = createFinder([-1, -1, 1, -1, 1, 1, -1, 1], [0, 1, 2, 0, 2, 3], 0.25);
  const { corners, shares } = find(0.5, -0.5);
  assert.deepEqual(corners, [0, 1, 2]);
  near(shares[0] * -1 + shares[1] + shares[2], 0.5);
  assert.ok(find(-0.5, 0.5));
  assert.equal(find(3, 0), null);
});

const file = new URL("../studio/shirt/shirt.glb", import.meta.url);

/** Reads one list of numbers out of the model. */
function readModel() {
  const data = readFileSync(file);
  const length = data.readUInt32LE(12);
  const gltf = JSON.parse(data.subarray(20, 20 + length));
  const start = 28 + length;
  const list = (index, Type, width) => {
    const { bufferView, count } = gltf.accessors[index];
    const { byteOffset, byteStride = Type.BYTES_PER_ELEMENT * width } = gltf.bufferViews[bufferView];
    const out = [];
    for (let i = 0; i < count; i++) {
      const at = start + byteOffset + i * byteStride;
      out.push([...new Type(data.buffer.slice(data.byteOffset + at, data.byteOffset + at + width * Type.BYTES_PER_ELEMENT))]);
    }
    return out;
  };
  return { gltf, list };
}

test("the shirt model is light, and prints lie on it at true size and the right way round", { skip: !existsSync(file) }, () => {
  assert.ok(statSync(file).size < 3e6);
  const { gltf, list } = readModel();
  const { attributes, indices } = gltf.meshes[0].primitives[0];
  const scale = gltf.nodes[0].scale[0] / 32767;
  const place = list(attributes.POSITION, Int16Array, 3).map((p) => p.map((v) => v * scale));
  const normal = list(attributes.NORMAL, Int16Array, 3);
  const cloth = list(attributes.TEXCOORD_1, Float32Array, 2);
  const index = list(indices, gltf.accessors[indices].componentType === 5123 ? Uint16Array : Uint32Array, 1).flat();
  assert.ok(index.length / 3 < 62000, `${index.length / 3} triangles`);
  const minus = (a, b) => a.map((v, i) => v - b[i]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const stretch = [];
  let mirrored = 0;
  let printed = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3);
    if (cloth[a][1] > 5) continue;
    printed++;
    const [p, q] = [minus(place[b], place[a]), minus(place[c], place[a])];
    const [u, v] = [minus(cloth[b], cloth[a]), minus(cloth[c], cloth[a])];
    const flat = u[0] * v[1] - u[1] * v[0];
    const face = cross(p, q);
    const outward = face.reduce((sum, value, k) => sum + value * normal[a][k], 0);
    if (flat * outward <= 0) mirrored++;
    stretch.push(Math.sqrt(Math.hypot(...face) / Math.abs(flat)));
  }
  stretch.sort((a, b) => a - b);
  const at = (share) => stretch[Math.floor(share * stretch.length)];
  assert.ok(mirrored / printed < 0.005, `${mirrored} of ${printed} triangles are mirrored`);
  assert.ok(at(0.5) > 0.93 && at(0.5) < 1.07, `typical stretch ${at(0.5)}`);
  assert.ok(at(0.05) > 0.8 && at(0.95) < 1.2, `stretch from ${at(0.05)} to ${at(0.95)}`);
  const { side } = gltf.nodes[0].extras;
  assert.ok(side > 0.2 && side < 0.35);
});

test("a direction keeps pointing the same way when it is folded and unfolded", () => {
  for (const way of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, -1, 0], [0.6, 0, -0.8], [-0.48, 0.64, -0.6]]) {
    const back = unfold(...fold(way));
    assert.ok(way.reduce((sum, v, i) => sum + v * back[i], 0) > 0.99999, String(way));
  }
});

test("the packed shirt is small, up to date, and the same shirt", { skip: !existsSync(file) }, async () => {
  const packed = readFileSync(new URL("../studio/shirt/shirt.bin", import.meta.url));
  assert.ok(packed.length < 300_000, `${packed.length} bytes`);
  const wanted = readGlb(readFileSync(file));
  const open = (data) => unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
  const found = await open(packed);
  // If this fails, run pack-model.js. Node versions may compress differently, so what is inside is compared.
  assert.deepEqual(found, await open(pack(wanted)));
  assert.deepEqual(found.shirt, wanted.shirt);
  found.pictures.forEach((picture, i) => assert.ok(wanted.pictures[i].equals(Buffer.from(picture))));

  // The packed corners come in another order, so follow every triangle to its place on both sides.
  const wide = { position: 3, normal: 3, folds: 2, cloth: 2, sleeve: 2 };
  const most = { position: 0.00003, normal: 0.002, folds: 0.00004, cloth: 0.000012, sleeve: 0.000012 };
  for (const [i, mesh] of found.meshes.entries()) {
    const old = wanted.meshes[i];
    assert.equal(mesh.index.length, old.index.length);
    const square = (list, corner) => [0, 1, 2].map((k) => Math.floor(list.position[corner * 3 + k] * 500));
    const squares = new Map();
    for (let corner = 0; corner < old.position.length / 3; corner++) {
      const key = square(old, corner).join();
      if (squares.has(key)) squares.get(key).push(corner);
      else squares.set(key, [corner]);
    }
    const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z])));
    const same = (a, b) => Object.keys(wide).every((key) => !mesh[key] || Array.from({ length: wide[key] }, (_, k) => Math.abs(mesh[key][a * wide[key] + k] - old[key][b * wide[key] + k])).every((gap) => gap < most[key]));
    for (let corner = 0; corner < mesh.position.length / 3; corner++) {
      const [x, y, z] = square(mesh, corner);
      const nearby = around.flatMap(([i, j, k]) => squares.get([x + i, y + j, z + k].join()) ?? []);
      assert.ok(nearby.some((other) => same(corner, other)), `${mesh.name}, corner ${corner}`);
    }
  }
});

test("chest prints are small, level and on the wearer's own side", () => {
  for (const shape of [0.2, 1, 4]) {
    const [left, right] = ["chest-left", "chest-right"].map((part) => presetFor(part, shape, shirt));
    const { width, height } = measure({ ...left, shape });
    assert.ok(width <= 0.0901 && height <= 0.0901, `${shape}: ${width} x ${height}`);
    assert.ok(left.x > 0 && right.x === -left.x && left.y + height / 2 < shirt.neckFront);
  }
});
