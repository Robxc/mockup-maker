import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { entries, matches, sources } from "../studio/gallery.js";
import { backdrops, framings, hangers, kinds, scenes } from "../studio/scenes.js";

test("only shirts that can have a hanger have pictures with one", () => {
  assert.deepEqual(framings("tshirt"), ["wide", "tall"]);
  assert.deepEqual(new Set(framings("tshirt-pair")), new Set(["wide", "tall"].flatMap((framing) => [framing, ...["beech", "walnut", "white", "black", "wire"].map((hanger) => `${framing}-${hanger}`)])));
  for (const name of Object.keys(hangers)) assert.ok(name === "none" || existsSync(new URL(`../studio/hangers/${name}.webp`, import.meta.url)), `${name} has no picture`);
});

test("the size we ask for has the shape of the place it goes", () => {
  for (const [id, { slots, sizes, cloth, tint }] of Object.entries(scenes))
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
        assert.ok(Math.abs(width / height / ratio - 1) < 0.01, `${id} slot ${index + 1}: ${width}x${height} is not ${ratio}`);
      });
    }
});

test("every background a scene offers has its pictures", () => {
  for (const [id, scene] of Object.entries(scenes))
    for (const name of scene.backdrops ?? []) {
      assert.ok(backdrops[name], `${id} offers ${name}, which is not a background`);
      if (name === "plain") continue;
      const own = name === "concrete";
      const files = [`backdrops/${name}-thumb`, ...(own ? ["wide", "tall"].flatMap((framing) => ["", "-small"].map((size) => `scenes/${id}/${framing}${size}-concrete`)) : [`backdrops/${name}`, `backdrops/${name}-small`])];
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
  for (const [words, id] of [["MacBook", "laptop"], ["laptops", "dark-laptop"], ["iphone", "phone"], ["t shirt", "tshirt"], ["T-Shirt", "tshirt"], ["tshirts", "tshirt-mannequin-shop"], ["business card", "cards"], ["coffee", "mug"], ["retro tv", "tv"], ["shirt 3d", "shirt-3d"], ["signs", "sign"]]) assert.ok(find(words).includes(id), `"${words}" should find ${id}`);
  assert.deepEqual(find("zebra"), []);
  assert.ok(!find("art").includes("phone"), "a word is found from its start");
  assert.ok(!find("mug").includes("laptop"));
});

test("pictures the page shows small are small", () => {
  const files = [...Object.keys(scenes).map((id) => [`scenes/${id}/thumb`, 8_000]), ...entries().map(({ picture }) => [picture.replace(".webp", ""), 70_000]), ...["sun", "fish", "radio"].map((name) => [`samples/tee-${name}-medium`, 60_000])];
  for (const [file, most] of files) assert.ok(statSync(new URL(`../studio/${file}.webp`, import.meta.url)).size < most, `${file} is too big`);
});
