// Unpacks shirt.bin, which pack-model.js makes from shirt.glb.

/** How fine the whole numbers in the file are, in metres and in parts of a picture. */
export const steps = { position: 0.00005, folds: 1 / 16384, cloth: 0.00002 };
/** Edges a triangle can grow from. The same number means that it starts somewhere new. */
export const keptEdges = 255;
/** Lists of numbers for each corner: place and direction, and for the cloth also its place on the flat patterns. */
export const listsOf = (printed) => (printed ? 11 : 5);
/** Heights on the cloth from here on are marks instead of places. */
export const marks = 65000;
const fine = 2047;

/** A direction as two whole numbers: the ball is folded flat into a square. */
export function fold([x, y, z]) {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [u, v] = [x / sum, y / sum];
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  return [u, v].map((part) => Math.round((part * 0.5 + 0.5) * fine));
}

/** The opposite of fold. */
export function unfold(u, v) {
  let [x, y] = [(u / fine) * 2 - 1, (v / fine) * 2 - 1];
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  const long = Math.hypot(x, y, z);
  return [x / long, y / long, z / long];
}

function readMesh({ name, corners, triangles, printed }, take) {
  const halves = (count) => {
    const [low, high] = [take(count), take(count)];
    return Uint16Array.from(low, (v, i) => v | (high[i] << 8));
  };
  const grown = take(triangles);
  // How many last corners there are: three for a triangle that starts somewhere new, one for the others.
  const back = halves(grown.reduce((sum, from) => sum + (from === keptEdges ? 3 : 1), 0));
  const lists = Array.from({ length: listsOf(printed) }, () => halves(corners));
  const index = new Uint16Array(triangles * 3);
  const recent = [];
  const keep = (a, b, c) => {
    recent.unshift([a, b, c]);
    if (recent.length > keptEdges) recent.pop();
  };
  let known = 0;
  let read = 0;
  const place = (guess) => {
    const far = back[read++];
    if (far) return known - far;
    for (const list of lists) {
      const miss = list[known];
      const from = guess ? list[guess[0]] + list[guess[1]] - list[guess[2]] : known ? list[known - 1] : 0;
      list[known] = from + ((miss >> 1) ^ -(miss & 1));
    }
    return known++;
  };
  for (let i = 0; i < triangles; i++) {
    if (grown[i] === keptEdges) {
      const [a, b, c] = [place(), place(), place()];
      index.set([a, b, c], i * 3);
      keep(a, b, c);
      keep(b, c, a);
      keep(c, a, b);
    } else {
      const [edge] = recent.splice(grown[i], 1);
      const [a, b] = edge;
      const c = place(edge);
      index.set([b, a, c], i * 3);
      keep(a, c, b);
      keep(c, b, a);
    }
  }

  const position = new Float32Array(corners * 3);
  const normal = new Float32Array(corners * 3);
  for (let i = 0; i < corners; i++) {
    position.set([0, 1, 2].map((part) => lists[part][i] * steps.position - 1), i * 3);
    normal.set(unfold(lists[3][i], lists[4][i]), i * 3);
  }
  if (!printed) return { name, index, position, normal };
  const [folds, cloth, sleeve] = [0, 1, 2].map(() => new Float32Array(corners * 2));
  for (let i = 0; i < corners; i++) {
    const [foldX, foldY, clothX, clothY, armX, armY] = lists.slice(5).map((list) => list[i]);
    folds.set([foldX * steps.folds, foldY * steps.folds], i * 2);
    cloth.set(clothY > marks ? [0, clothY - marks] : [clothX * steps.cloth - 0.42, clothY * steps.cloth - 0.8], i * 2);
    const arm = armX * steps.cloth - 0.25;
    sleeve.set(armY > marks ? [0, armY - marks] : [arm > 0.3 ? arm - 0.6 + 20 : arm + 10, armY * steps.cloth - 0.8], i * 2);
  }
  return { name, index, position, normal, folds, cloth, sleeve };
}

/** Takes the bytes of shirt.bin. Gives the meshes, the measurements of the shirt and its two pictures. */
export async function unpack(bytes) {
  const [size, first] = [0, 4].map((at) => new DataView(bytes).getUint32(at, true));
  const body = new Blob([bytes.slice(8, 8 + size)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const data = new Uint8Array(await new Response(body).arrayBuffer());
  let at = 4 + new DataView(data.buffer).getUint32(0, true);
  const { meshes, shirt } = JSON.parse(new TextDecoder().decode(data.subarray(4, at)));
  const take = (count) => data.subarray(at, (at += count));
  const pictures = [bytes.slice(8 + size, 8 + size + first), bytes.slice(8 + size + first)];
  return { meshes: meshes.map((mesh) => readMesh(mesh, take)), shirt, pictures };
}
