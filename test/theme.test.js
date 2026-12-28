import assert from "node:assert/strict";
import { test } from "node:test";
import { accents, contrast, textOn, visibleOn } from "../studio/theme.js";

const colours = [...Object.values(accents), "#000000", "#ffffff", "#808080", "#0000ff", "#7a0019", "#ffff00"];

test("text on any accent colour is readable", () => {
  for (const hex of colours) assert.ok(contrast(hex, textOn(hex)) >= 4.5, hex);
});

test("any accent colour can be seen on dark and light panels", () => {
  for (const surface of ["#262b2f", "#e4e7e8"])
    for (const hex of colours) assert.ok(contrast(visibleOn(hex, surface), surface) >= 3, `${hex} on ${surface}`);
});

test("colours that already stand out are left alone", () => {
  assert.equal(visibleOn("#d3ff00", "#262b2f"), "#d3ff00");
});
