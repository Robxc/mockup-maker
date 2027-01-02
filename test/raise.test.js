import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { cutInside, distances, finishes, hungAt, shapeIn, strokesOf, sunAt } from "../studio/raise.js";
import { scenes } from "../studio/scenes.js";

const picture = (width, height, paint) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(paint(x, y), (y * width + x) * 4);
  return data;
};
const inside = (x, y) => Math.hypot(x - 20, y - 15) < 9;

test("the distance to the edge of a circle is right, inside and outside", () => {
  const cover = Float32Array.from({ length: 64 * 64 }, (_, at) => Math.min(1, Math.max(0, 20.5 - Math.hypot((at % 64) - 32, Math.floor(at / 64) - 32))));
  const field = distances(cover, 64, 64);
  for (const [x, y] of [[32, 32], [32, 20], [45, 40], [32, 5], [60, 32], [3, 3], [50, 14]]) assert.ok(Math.abs(field[y * 64 + x] - (Math.hypot(x - 32, y - 32) - 20)) < 0.8, `${x}, ${y}: ${field[y * 64 + x]}`);
});

test("the sun can be turned and lowered, and stays in front of the wall", () => {
  const sun = [-0.6, -0.55, 0.57];
  const shadow = (...way) => { const [x, y, z] = sunAt(sun, ...way); return [x / y, z / y]; };
  const near = (a, b) => a.every((value, at) => Math.abs(value - b[at]) < 1e-9);
  const [x, z] = shadow(0, 1);
  assert.ok(x > 0 && z < 0, "the shadow falls to the lower right");
  assert.ok(near(shadow(180, 1), [-x, -z]), "half a turn sends it the other way");
  assert.ok(near(shadow(90, 1), [z, -x]), "a quarter turn clockwise sends it to the lower left");
  assert.ok(near(shadow(0, 2), [x * 2, z * 2]), "and it can be twice as long");
  for (const turned of [-180, -77, 0, 45, 180]) assert.ok(sunAt(sun, turned, 2.2)[1] < 0 && Math.abs(Math.hypot(...sunAt(sun, turned, 2.2)) - 1) < 1e-9);
});

test("small lettering counts as thinner than a large symbol, and a word is all one thickness", () => {
  // A large square, and two thin bars of nearly the same width that stand for letters.
  const cover = Float32Array.from({ length: 200 * 80 }, (_, at) => {
    const [x, y] = [at % 200, Math.floor(at / 200)];
    return y > 9 && y < 70 && ((x > 9 && x < 70) || (x > 109 && x < 120) || (x > 139 && x < 152)) ? 1 : 0;
  });
  const strokes = strokesOf(distances(cover, 200, 80), 200, 80);
  const [square, one, two] = [40, 114, 145].map((x) => strokes[40 * 200 + x]);
  assert.ok(square > 57 && square < 63, `the square is ${square} thick`);
  assert.ok(one > 8 && one < 14 && one === two, `the letters are ${one} and ${two} thick`);
  assert.equal(strokes[40 * 200 + 75], square, "the wall beside the square goes with the square");
  assert.equal(strokes[40 * 200 + 104], one, "and beside a letter with the letter");
});

test("white and black details inside a colour are cut out of a solid logo, and nothing else is", () => {
  const [blue, white, black, clear] = [[20, 60, 200, 255], [255, 255, 255, 255], [10, 10, 10, 255], [0, 0, 0, 0]];
  const within = (x, y, r) => Math.hypot(x - 30, y - 30) < r;
  const left = (paint) => {
    const data = picture(60, 60, paint);
    return cutInside(data, Float32Array.from({ length: 3600 }, (_, at) => data[at * 4 + 3] / 255), 60, 60);
  };
  const badge = left((x, y) => (within(x, y, 10) ? white : within(x, y, 25) ? blue : clear));
  assert.ok(badge[30 * 60 + 30] < 0.01 && badge[30 * 60 + 12] > 0.99, "a white letter on a badge is cut out");
  const dark = left((x, y) => (within(x, y, 10) ? black : within(x, y, 25) ? blue : clear));
  assert.ok(dark[30 * 60 + 30] < 0.01, "so is a black one");
  const ring = left((x, y) => (within(x, y, 6) ? black : within(x, y, 15) ? white : within(x, y, 25) ? blue : clear));
  assert.ok(ring[30 * 60 + 30] > 0.99 && ring[30 * 60 + 41] < 0.01, "a black dot in a white ring stays");
  const words = left((x, y) => (x > 5 && x < 25 && y > 20 && y < 40 ? white : x > 35 && x < 50 && y > 20 && y < 40 ? blue : clear));
  assert.ok(words[30 * 60 + 15] > 0.99 && words[30 * 60 + 42] > 0.99, "white letters standing on their own stay");
});

test("a logo is found with or without a background, on any plain colour", () => {
  const ways = {
    "see-through": (x, y) => (inside(x, y) ? [200, 30, 30, 255] : [0, 0, 0, 0]),
    "on white": (x, y) => (inside(x, y) ? [20, 20, 90, 255] : [255, 255, 255, 255]),
    "white on navy": (x, y) => (inside(x, y) ? [255, 255, 255, 255] : [20, 30, 70, 255]),
    "yellow on white": (x, y) => (inside(x, y) ? [247, 201, 72, 255] : [255, 255, 255, 255]),
    "pale grey on white": (x, y) => (inside(x, y) ? [215, 215, 218, 255] : [255, 255, 255, 255]),
    "among the specks of a JPG": (x, y) => (inside(x, y) ? [180, 30, 30, 255] : x === 34 && y % 5 < 2 ? [226, 232, 230, 255] : [255, 255, 255, 255]),
    "on the noise of a JPG": (x, y) => (inside(x, y) ? [20, 20, 90, 255] : [250 + ((x * 7 + y * 3) % 6), 249 + ((x + y) % 6), 252, 255]),
  };
  for (const [name, paint] of Object.entries(ways)) {
    const cover = shapeIn(picture(40, 30, paint), 40, 30);
    for (const [x, y] of [[20, 15], [14, 15], [26, 18]]) assert.ok(cover[y * 40 + x] > 0.99, `${name}: ${x}, ${y} is part of the logo`);
    for (const [x, y] of [[0, 0], [39, 29], [20, 2], [33, 15]]) assert.ok(cover[y * 40 + x] < 0.01, `${name}: ${x}, ${y} is not`);
  }
});

test("the inside of a letter is open, and a photo has no shape", () => {
  const ring = picture(40, 30, (x, y) => (inside(x, y) && Math.hypot(x - 20, y - 15) > 4 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
  assert.equal(shapeIn(ring, 40, 30)[15 * 40 + 20], 0);
  assert.equal(shapeIn(picture(40, 30, (x, y) => [x * 6, y * 8, 120, 255]), 40, 30), null);
});

test("a logo of any shape keeps its proportions and stays on the wall", () => {
  const { lenses, area } = JSON.parse(readFileSync(new URL("../studio/scenes/wall-logo/raised.json", import.meta.url), "utf8"));
  for (const framing of ["wide", "tall"]) {
    const [right, top] = lenses[framing].reach.map((reach) => reach * Math.hypot(...lenses[framing].eye.slice(0, 2)));
    for (const ratio of [0.1, 0.5, 1, 2, 5, 14]) {
      const [width, height] = hungAt(ratio, 1, framing);
      assert.ok(Math.abs(width / height / ratio - 1) < 1e-9);
      assert.ok(width / 2 < right * 0.85 && height / 2 < top * 0.9, `${framing} ${ratio}: ${width} x ${height}`);
      const [widest, tallest] = hungAt(ratio, 1.5, framing);
      assert.ok(widest < area[0] && tallest < area[1], "the light reaches all of it");
    }
  }
});

test("every wall of a raised logo has its light, and every finish its picture", () => {
  for (const [id, { raised, backdrops, samples, darkSamples }] of Object.entries(scenes)) {
    if (!raised) continue;
    const { hue, lenses, glow, echo } = JSON.parse(readFileSync(new URL(`../studio/scenes/${id}/raised.json`, import.meta.url), "utf8"));
    assert.ok(lenses.wide && lenses.tall && glow.length === 9 && echo.length === 3);
    for (const name of backdrops) assert.ok(name === "none" || hue[name.replace("wall-", "")]?.length === 3, name);
    for (const file of ["sun-on", "room-on", "around"]) assert.ok(existsSync(new URL(`../studio/scenes/${id}/${file}.webp`, import.meta.url)), file);
    for (const file of [...samples, ...darkSamples]) assert.ok(existsSync(new URL(`../studio/${file}`, import.meta.url)), file);
  }
  for (const name of Object.keys(finishes)) assert.ok(existsSync(new URL(`../studio/finishes/${name}.webp`, import.meta.url)), `${name} has no picture`);
});
