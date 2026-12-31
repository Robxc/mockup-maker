import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { backdrops, scenes } from "../studio/scenes.js";

test("the size we ask for has the shape of the place it goes", () => {
  for (const [id, { slots, sizes, cloth, tint }] of Object.entries(scenes))
    for (const framing of ["wide", "tall"]) {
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

test("what the page asks for early is what the first scene uses", () => {
  const read = (name) => readFileSync(new URL(`../studio/${name}`, import.meta.url), "utf8");
  const [, first] = read("studio.js").match(/scene\.value = "([\w-]+)"/);
  const early = [...read("index.html").matchAll(/rel="preload" as="image" href="([^"]+)"/g)].map(([, file]) => file);
  assert.deepEqual(early, [...["white", "black", "masks", "wall"].map((name) => `scenes/${first}/wide-small-${name}.webp`), ...scenes[first].samples]);
  assert.ok(read("index.html").includes(`fetch("scenes/${first}/wide.json")`));
});

test("pictures the page shows small are small", () => {
  const files = [...Object.keys(scenes).map((id) => [`scenes/${id}/thumb`, 8_000]), ...["sun", "fish", "radio"].map((name) => [`samples/tee-${name}-medium`, 60_000])];
  for (const [file, most] of files) assert.ok(statSync(new URL(`../studio/${file}.webp`, import.meta.url)).size < most, `${file} is too big`);
});
