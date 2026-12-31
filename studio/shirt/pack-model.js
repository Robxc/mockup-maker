// Packs shirt.glb into shirt.bin, the small file the page downloads. Run it with Node after make-model.py.
// model.js unpacks it again. The two must agree about every step here.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { fold, keptEdges, listsOf, marks, steps } from "./model.js";

/** Reads the meshes, the numbers that belong to the shirt and the two pictures out of a .glb file. */
export function readGlb(data) {
  const length = data.readUInt32LE(12);
  const gltf = JSON.parse(data.subarray(20, 20 + length));
  const start = 28 + length;
  const kinds = { 5122: [2, "readInt16LE"], 5123: [2, "readUInt16LE"], 5125: [4, "readUInt32LE"], 5126: [4, "readFloatLE"] };
  const list = (index) => {
    const { bufferView, count, type, componentType } = gltf.accessors[index];
    const wide = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
    const [bytes, read] = kinds[componentType];
    const { byteOffset, byteStride = bytes * wide } = gltf.bufferViews[bufferView];
    return Array.from({ length: count * wide }, (_, i) => data[read](start + byteOffset + Math.floor(i / wide) * byteStride + (i % wide) * bytes));
  };
  const meshes = gltf.nodes.map(({ name, mesh, scale }) => {
    const { attributes, indices } = gltf.meshes[mesh].primitives[0];
    const [position, normal, folds, cloth, sleeve] = ["POSITION", "NORMAL", "TEXCOORD_0", "TEXCOORD_1", "TEXCOORD_2"].map((key) => key in attributes && list(attributes[key]));
    return {
      name,
      index: list(indices),
      position: position.map((v) => (v / 32767) * scale[0]),
      normal: normal.map((v) => v / 32767),
      ...(cloth && { folds: folds.map((v) => v / 65535), cloth, sleeve }),
    };
  });
  const pictures = gltf.images.map(({ bufferView }) => {
    const { byteOffset, byteLength } = gltf.bufferViews[bufferView];
    return data.subarray(start + byteOffset, start + byteOffset + byteLength);
  });
  return { meshes, pictures, shirt: gltf.nodes[0].extras };
}

/**
 * Walks over the mesh from triangle to neighbouring triangle. Most triangles then need only the
 * edge they grow from and whether their last corner is new, and a new corner is easy to guess.
 */
function walk(index) {
  const edges = new Map();
  const edgeKey = (a, b) => a * 65536 + b;
  for (let i = 0; i < index.length; i++) edges.set(edgeKey(index[i], index[i - (i % 3) + ((i + 1) % 3)]), i);
  const done = new Uint8Array(index.length / 3);
  const numbers = new Map();
  const order = [];
  const grown = [];
  const corners = [];
  const guesses = [];
  const recent = [];
  const place = (corner, guess) => {
    if (numbers.has(corner)) corners.push(numbers.size - numbers.get(corner));
    else {
      numbers.set(corner, numbers.size);
      order.push(corner);
      guesses.push(guess);
      corners.push(0);
    }
  };
  const keep = (a, b, c) => {
    recent.unshift([a, b, c]);
    if (recent.length > keptEdges) recent.pop();
  };
  let next = 0;
  for (let left = done.length; left; left--) {
    let from = -1;
    let at;
    for (let i = 0; i < recent.length; i++) {
      at = edges.get(edgeKey(recent[i][1], recent[i][0]));
      if (at !== undefined && !done[Math.floor(at / 3)]) {
        from = i;
        break;
      }
    }
    if (from < 0) {
      while (done[next]) next++;
      const [a, b, c] = index.slice(next * 3, next * 3 + 3);
      done[next] = 1;
      grown.push(keptEdges);
      for (const corner of [a, b, c]) place(corner, null);
      keep(a, b, c);
      keep(b, c, a);
      keep(c, a, b);
      continue;
    }
    const triangle = Math.floor(at / 3);
    done[triangle] = 1;
    const [a, b, opposite] = recent[from];
    recent.splice(from, 1);
    const c = index[triangle * 3 + ((at + 2) % 3)];
    grown.push(from);
    place(c, [a, b, opposite]);
    keep(a, c, b);
    keep(c, b, a);
  }
  return { numbers, order, grown, corners, guesses };
}

/** Whole numbers for each corner of a mesh, one list for each direction. */
function wholeNumbers(mesh) {
  const pick = (list, wide, part, write) => Array.from({ length: list.length / wide }, (_, i) => write(list[i * wide + part]));
  const near = (step, from) => (v) => Math.round((v - from) / step);
  const lists = [0, 1, 2].map((part) => pick(mesh.position, 3, part, near(steps.position, -1)));
  const leaning = Array.from({ length: mesh.normal.length / 3 }, (_, i) => fold(mesh.normal.slice(i * 3, i * 3 + 3)));
  lists.push(leaning.map(([x]) => x), leaning.map(([, y]) => y));
  if (!mesh.cloth) return lists;
  for (const part of [0, 1]) lists.push(pick(mesh.folds, 2, part, near(steps.folds, 0)));
  // Heights of 50 and 60 are marks: the edge of the neck, and the inside of the shirt. See make-model.py.
  const height = (v) => (v > 5 ? marks + v : near(steps.cloth, -0.8)(v));
  lists.push(pick(mesh.cloth, 2, 0, near(steps.cloth, -0.42)), pick(mesh.cloth, 2, 1, height));
  // A sleeve is 10 or 20 to the right. Closer together, both fit.
  lists.push(pick(mesh.sleeve, 2, 0, (v) => (v < 5 ? 0 : near(steps.cloth, -0.25)(v > 15 ? v - 20 + 0.6 : v - 10))), pick(mesh.sleeve, 2, 1, height));
  return lists;
}

export function pack({ meshes, pictures, shirt }) {
  const streams = [];
  const add = (values) => {
    // High and low halves apart: the high ones are nearly all zero, so they shrink to nothing.
    streams.push(Uint8Array.from(values, (v) => v & 255), Uint8Array.from(values, (v) => v >> 8));
  };
  const about = meshes.map((mesh) => {
    const { numbers, order, grown, corners, guesses } = walk(mesh.index);
    streams.push(Uint8Array.from(grown));
    add(corners);
    const lists = wholeNumbers(mesh);
    if (lists.length !== listsOf(Boolean(mesh.cloth))) throw new Error("model.js expects another number of lists");
    for (const list of lists) {
      if (list.some((v) => v < 0 || v > 65535)) throw new Error(`${mesh.name} does not fit in the packed numbers`);
      add(
        order.map((corner, i) => {
          const guess = guesses[i] ? list[guesses[i][0]] + list[guesses[i][1]] - list[guesses[i][2]] : i ? list[order[i - 1]] : 0;
          const miss = ((list[corner] - guess) << 16) >> 16;
          return ((miss << 1) ^ (miss >> 31)) & 65535;
        }),
      );
    }
    return { name: mesh.name, corners: numbers.size, triangles: grown.length, printed: Boolean(mesh.cloth) };
  });
  const head = Buffer.from(JSON.stringify({ meshes: about, shirt }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const body = gzipSync(Buffer.concat([size, head, ...streams]), { level: 9 });
  const sizes = Buffer.alloc(8);
  sizes.writeUInt32LE(body.length, 0);
  sizes.writeUInt32LE(pictures[0].length, 4);
  return Buffer.concat([sizes, body, ...pictures]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const packed = pack(readGlb(readFileSync(new URL("shirt.glb", import.meta.url))));
  writeFileSync(new URL("shirt.bin", import.meta.url), packed);
  console.log(`shirt.bin: ${Math.round(packed.length / 1000)} KB, the shape ${Math.round(packed.readUInt32LE(0) / 1000)} KB of it`);
}
