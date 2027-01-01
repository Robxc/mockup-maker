import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name) => readFileSync(new URL(`../studio/${name}`, import.meta.url), "utf8");

test("the code and the styles agree on what a small screen is", () => {
  const [, query] = read("panels.js").match(/compact = matchMedia\("([^"]+)"\)/);
  for (const file of ["studio.css", "shirt/shirt.css"]) assert.ok(read(file).includes(`@media ${query} {`), `${file} uses another size`);
});

test("every group of settings has a name for its tab", () => {
  for (const file of ["index.html", "shirt/index.html"]) {
    const groups = [...read(file).matchAll(/<details [^>]*>|<div class="download"[^>]*>/g)].map(([tag]) => tag);
    assert.ok(groups.length > 4);
    for (const tag of groups) assert.match(tag, /data-tab="\w+"/, file);
  }
});
