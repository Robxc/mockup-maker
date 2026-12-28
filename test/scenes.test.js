import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { scenes } from "../studio/scenes.js";

test("the size we ask for has the shape of the place it goes", () => {
  for (const [id, { slots, sizes }] of Object.entries(scenes))
    for (const framing of ["wide", "tall"]) {
      const file = new URL(`../studio/scenes/${id}/${framing}.json`, import.meta.url);
      assert.ok(existsSync(file), `${id} ${framing} is missing`);
      const meta = JSON.parse(readFileSync(file, "utf8"));
      assert.equal(meta.slots.length, slots, id);
      meta.slots.forEach(({ ratio }, index) => {
        const [, width, height] = sizes[index] ?? sizes[0];
        assert.ok(Math.abs(width / height / ratio - 1) < 0.01, `${id} slot ${index + 1}: ${width}x${height} is not ${ratio}`);
      });
    }
});
