import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { entries, matches, sources } from "../studio/gallery.js";
import { spotGrid, unpackPoints } from "../studio/mesh.js";
import { backdrops, framings, hangers, kinds, places, placesOn, posed, sampleFor, scenes, shapeOf, spotOn, zoomOf } from "../studio/scenes.js";

test("only shirts that can have a hanger have pictures with one", () => {
  assert.deepEqual(framings("tshirt"), ["wide", "tall"]);
  assert.deepEqual(new Set(framings("tshirt-pair")), new Set(["wide", "tall"].flatMap((framing) => [framing, ...["beech", "walnut", "white", "black", "wire"].map((hanger) => `${framing}-${hanger}`)])));
  for (const name of Object.keys(hangers)) assert.ok(name === "none" || existsSync(new URL(`../studio/hangers/${name}.webp`, import.meta.url)), `${name} has no picture`);
});

test("the size we ask for has the shape of the place it goes", () => {
  for (const [id, { slots, sizes, cloth, tint }] of Object.entries(scenes).filter(([, { raised }]) => !raised))
    for (const framing of framings(id)) {
      const file = new URL(`../studio/scenes/${id}/${framing}.json`, import.meta.url);
      assert.ok(existsSync(file), `${id} ${framing} is missing`);
      const meta = JSON.parse(readFileSync(file, "utf8"));
      assert.equal(meta.slots.length, slots, id);
      assert.equal(Boolean(meta.fabric), Boolean(cloth), `${id} should be dyed only if it is cloth`);
      // The page asks for the wall together with everything else, before it has read this file.
      assert.equal(Boolean(meta.wall), Boolean(tint), `${id} should have tint only if it has a wall`);
      for (const slot of meta.slots) assert.equal(slot.across?.length, (slot.cols + 1) * (slot.rows + 1), `${id} ${framing}: run pack-scenes.js`);
      meta.slots.forEach(({ ratio }, index) => {
        const [, width, height] = sizes[index] ?? sizes[0];
        if (scenes[id].shapes && framing.includes("-r")) assert.ok(Math.abs(Number(framing.split("-r")[1]) / 100 / ratio - 1) < 0.02, `${id} ${framing} is ${ratio}`);
        else assert.ok(Math.abs(width / height / ratio - 1) < 0.01, `${id} slot ${index + 1}: ${width}x${height} is not ${ratio}`);
      });
    }
});

test("a board takes the shape it is given, with the picture changed by a few percent at most", () => {
  for (const [id, { shapes, sizes, measures, slots }] of Object.entries(scenes)) {
    if (!shapes) continue;
    assert.equal(slots, 1, id);
    const [width, height] = measures[0];
    assert.ok(Math.abs(width / height / (sizes[0][1] / sizes[0][2]) - 1) < 0.01, `${id} starts in its usual shape`);
    assert.deepEqual(shapeOf(id, sizes[0][1] / sizes[0][2]), { name: "", stretch: 1, ratio: sizes[0][1] / sizes[0][2] });
    const known = new Set(framings(id));
    for (let ratio = 0.02; ratio < 60; ratio *= 1.013) {
      const shape = shapeOf(id, ratio);
      assert.ok(Math.abs(shape.stretch - 1) < 0.075, `${id} ${ratio}: ${shape.stretch}`);
      for (const framing of ["wide", "tall"]) assert.ok(known.has(posed(id, framing, "none", ratio)), `${id} ${ratio}`);
    }
    for (const [w, h] of measures) assert.ok(Math.abs(shapeOf(id, w / h).ratio / (w / h) - 1) < 1e-9, `${id} can be ${w} x ${h}`);
    for (let ratio = 0.3; ratio < 9; ratio *= 1.1) assert.ok(existsSync(new URL(`../studio/${sampleFor(id, ratio)}`, import.meta.url)), `${id} has no sample for ${ratio}`);
    assert.equal(sampleFor(id, sizes[0][1] / sizes[0][2]), scenes[id].samples[0]);
    // Something far too long or narrow gets the closest there is.
    const ends = [shapeOf(id, 0.001).ratio, shapeOf(id, 1000).ratio];
    assert.equal(shapeOf(id, 0.01).ratio, ends[0]);
    assert.ok(ends[1] / ends[0] > 4, id);
  }
});

test("a board that can lose its background has an outline for every picture, and a banner its shadow", () => {
  const cuts = Object.keys(scenes).filter((id) => scenes[id].cuts === "outline");
  assert.deepEqual(cuts, ["billboard", "banner-studio"]);
  const there = (file) => assert.ok(existsSync(new URL(`../studio/scenes/${file}.webp`, import.meta.url)), `${file} is missing`);
  for (const id of cuts)
    for (const framing of framings(id)) {
      there(`${id}/${framing}-outline`);
      there(`${id}/${framing}-small-outline`);
      if (scenes[id].stands) there(`${id}/${framing}-shade`);
    }
});

test("everything to wear in front of a plain wall can lose its background, and has the wall mask for it", () => {
  const real = ["tshirt-mannequin-shop", "tshirt-mannequin-pair"];
  for (const id of Object.keys(scenes).filter((id) => scenes[id].kind === "clothing" && !real.includes(id))) {
    assert.ok(scenes[id].backdrops.includes("none"), `${id} always has a background`);
    for (const framing of framings(id)) assert.ok(existsSync(new URL(`../studio/scenes/${id}/${framing}-wall.webp`, import.meta.url)), `${id} ${framing} has no wall mask`);
  }
});

test("a room shows as much of itself as the camera did", () => {
  for (const framing of ["wide", "tall"]) {
    const zooms = [0.1, 0.5, 0.8, 1, 1.3].map((ratio) => zoomOf("banner-studio", framing, ratio));
    assert.deepEqual(zooms, [...zooms].sort());
    assert.ok(zooms[0] > 0.7 && Math.abs(zooms.at(-1) - 1) < 1e-9, zooms.join());
  }
});

test("every background a scene offers has its pictures", () => {
  for (const [id, scene] of Object.entries(scenes))
    for (const name of scene.backdrops ?? []) {
      assert.ok(backdrops[name], `${id} offers ${name}, which is not a background`);
      if (["plain", "shot", "none"].includes(name)) continue;
      const own = name === "concrete";
      const files = [`backdrops/${name}-thumb`, ...(own ? ["wide", "tall"].flatMap((framing) => ["", "-small"].map((size) => `scenes/${id}/${framing}${size}-concrete`)) : scene.raised ? ["wide", "tall"].flatMap((framing) => ["sun", "room"].flatMap((light) => ["", "-small"].map((size) => `scenes/${id}/${framing}-${name.slice(5)}${size}-${light}`))) : /^(sky|room)-/.test(name) ? ["wide", "tall"].flatMap((framing) => [`backdrops/${name}-${framing}`, `backdrops/${name}-${framing}-small`]) : [`backdrops/${name}`, `backdrops/${name}-small`])];
      for (const file of files) assert.ok(existsSync(new URL(`../studio/${file}.webp`, import.meta.url)), `${file} is missing`);
    }
});

test("the photos the gallery loads first are the ones the page asks for early", () => {
  const page = readFileSync(new URL("../studio/index.html", import.meta.url), "utf8");
  const early = [...page.matchAll(/as="image" href="([^"]+)" imagesrcset="([^"]+)" imagesizes="([^"]+)"/g)].map(([, src, srcset, sizes]) => ({ sizes, srcset, src }));
  assert.deepEqual(early, entries().slice(0, 4).map(({ picture }) => sources(picture)));
});

test("every mockup has a photo and a filter in the gallery", () => {
  assert.equal(entries().length, Object.keys(scenes).length + 1);
  for (const { id, kind, label, note, picture, href } of entries()) {
    assert.ok(kinds[kind], `${id} has no filter`);
    assert.ok(label && note, id);
    for (const file of [picture, picture.replace(".webp", "-small.webp")]) assert.ok(existsSync(new URL(`../studio/${file}`, import.meta.url)), `${file} is missing`);
    assert.ok(href === `#${id}` || existsSync(new URL(`../studio/${href}`, import.meta.url)), `${href} leads nowhere`);
  }
});

test("the gallery starts with one of each kind", () => {
  assert.deepEqual(new Set(entries().slice(0, 4).map(({ kind }) => kind)), new Set(Object.keys(kinds)));
});

test("searching finds what people call things", () => {
  const find = (words) => entries().filter((entry) => matches(entry, words)).map(({ id }) => id);
  assert.equal(find("").length, entries().length);
  assert.equal(find("  ").length, entries().length);
  for (const [words, id] of [["MacBook", "laptop"], ["laptops", "dark-laptop"], ["iphone", "phone"], ["t shirt", "tshirt"], ["T-Shirt", "tshirt"], ["tshirts", "tshirt-mannequin-shop"], ["business card", "cards"], ["coffee", "mug"], ["retro tv", "tv"], ["shirt 3d", "shirt-3d"], ["polo", "tshirt-golf"], ["golf", "tshirt-golf"], ["signs", "sign"], ["roll up", "banner-trio"], ["helmet", "hard-hat"], ["hoarding", "billboard"], ["hat", "cap"], ["baseball cap", "cap"]]) assert.ok(find(words).includes(id), `"${words}" should find ${id}`);
  assert.deepEqual(find("zebra"), []);
  assert.ok(!find("art").includes("phone"), "a word is found from its start");
  assert.ok(!find("mug").includes("laptop"));
});

test("pictures the page shows small are small", () => {
  const files = [...Object.keys(scenes).map((id) => [`scenes/${id}/thumb`, 8_000]), ...entries().map(({ picture }) => [picture.replace(".webp", ""), 70_000]), ...["sun", "fish", "radio"].map((name) => [`samples/tee-${name}-medium`, 60_000])];
  for (const [file, most] of files) assert.ok(statSync(new URL(`../studio/${file}.webp`, import.meta.url)).size < most, `${file} is too big`);
});

test("a shirt can be printed on the chest and sleeves it has, and a hat on its side", () => {
  for (const [id, { cloth, spots, starts = ["front"] }] of Object.entries(scenes)) {
    // A hat shown from one side only has one place for a print, so there is nothing to choose.
    assert.equal(Boolean(spots), Boolean(cloth) && !/^(cap|hard-hat)-/.test(id), id);
    if (!spots) continue;
    for (const place of starts) assert.ok(placesOn(id).includes(place), `${id} starts with ${place}`);
    for (const place of placesOn(id)) assert.ok(places[place], `${id} has no ${place}`);
    assert.equal(Boolean(spots.sleeves), placesOn(id).includes("sleeve-left"), id);
    assert.equal(Boolean(spots.side), placesOn(id).includes("side"), id);
    for (const framing of framings(id)) {
      const masks = JSON.parse(readFileSync(new URL(`../studio/scenes/${id}/${framing}.json`, import.meta.url), "utf8"));
      const middle = (place) => {
        const { points } = spotGrid(unpackPoints(masks.slots[0]), spotOn(id, place));
        return points[(points.length - 1) / 2];
      };
      if (spots.side) {
        // The side view stands between the front and the back.
        const [front, back] = masks.slots.map((slot) => unpackPoints(slot).points.at(Math.floor(((slot.cols + 1) * (slot.rows + 1)) / 2))[0]);
        const at = [front, middle("side")[0], back];
        assert.deepEqual(at, at.toSorted((a, b) => a - b), `${id} ${framing}`);
        continue;
      }
      // The wearer's left is on the right of the picture, and the sleeves are further out than the chest.
      const across = ["sleeve-right", "chest-right", "chest-left", "sleeve-left"].filter((place) => placesOn(id).includes(place)).map((place) => middle(place)[0]);
      assert.deepEqual(across, across.toSorted((a, b) => a - b), `${id} ${framing}`);
      assert.ok(across[0] > 0 && across.at(-1) < 1, `${id} ${framing}`);
    }
  }
});
