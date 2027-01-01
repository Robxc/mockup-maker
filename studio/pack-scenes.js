// Makes the scene files small. Blender writes where every point of the artwork lies as `points`.
// Neighbouring points are nearly evenly spaced, so this keeps only how far each one is from where
// the points before it say it should be. Nothing is lost: see unpackPoints in mesh.js.
//
//   node studio/pack-scenes.js [scene]
//
// Run it after adding a scene. Files that are packed already stay as they are.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { packPoints } from "./mesh.js";
import { framings, scenes } from "./scenes.js";

for (const id of Object.keys(scenes).filter((name) => !process.argv[2] || name === process.argv[2]))
  for (const framing of framings(id)) {
    const file = new URL(`scenes/${id}/${framing}.json`, import.meta.url);
    if (!existsSync(file)) {
      console.log(`${id} ${framing} is missing`);
      continue;
    }
    const meta = JSON.parse(readFileSync(file, "utf8"));
    if (meta.slots.every((slot) => !slot.points)) continue;
    meta.slots = meta.slots.map((slot) => (slot.points ? packPoints(slot) : slot));
    writeFileSync(file, JSON.stringify(meta));
    console.log(`${id} ${framing}`);
  }
