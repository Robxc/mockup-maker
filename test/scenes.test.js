import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { backdrops, scenes } from "../studio/scenes.js";

test("the size we ask for has the shape of the place it goes", () => {
  for (const [id, { slots, sizes, cloth }] of Object.entries(scenes))
    for (const framing of ["wide", "tall"]) {
      const file = new URL(`../studio/scenes/${id}/${framing}.json`, import.meta.url);
      assert.ok(existsSync(file), `${id} ${framing} is missing`);
      const meta = JSON.parse(readFileSync(file, "utf8"));
      assert.equal(meta.slots.length, slots, id);
      assert.equal(Boolean(meta.fabric), Boolean(cloth), `${id} should be dyed only if it is cloth`);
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
