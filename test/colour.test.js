import assert from "node:assert/strict";
import { test } from "node:test";
import { fromHex, readHex, toHex } from "../studio/colour.js";

test("colours survive the trip to hue and back", () => {
  for (const hex of ["#a99bd6", "#ff0000", "#00ff00", "#0000ff", "#1c2429", "#c98a6b", "#ff00aa"]) {
    const { hue, saturation, value } = fromHex(hex);
    assert.equal(toHex(hue, saturation, value), hex);
  }
});

test("greys have no hue of their own", () => {
  for (const hex of ["#000000", "#808080", "#ffffff"]) {
    const { hue, saturation, value } = fromHex(hex);
    assert.equal(hue, null);
    assert.equal(toHex(200, saturation, value), hex);
  }
});

test("colour codes are read with or without the hash, short or long", () => {
  assert.equal(readHex(" #A99BD6 "), "#a99bd6");
  assert.equal(readHex("fa0"), "#ffaa00");
  for (const bad of ["", "#12", "purple", "#12345g"]) assert.equal(readHex(bad), null);
});
