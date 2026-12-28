/**
 * Turns a render's grid of points into triangles, with a thin extra ring around the
 * outside. The ring carries the artwork's edge colour past the edge of the object, so
 * blurred and half-covered pixels there never pick up a pale line.
 *
 * @param {{cols: number, rows: number, points: number[][]}} slot points run row by row
 *   from the artwork's top left, in picture coordinates from 0 to 1
 * @returns {{vertices: Float32Array, indices: Uint32Array}} vertices are x, y, u, v
 */
export function buildMesh({ cols, rows, points }, spill = 0.5) {
  const at = (row, col) => points[row * (cols + 1) + col];
  const clamp = (value, max) => Math.min(max, Math.max(0, value));
  const vertices = [];
  for (let row = -1; row <= rows + 1; row++)
    for (let col = -1; col <= cols + 1; col++) {
      const r = clamp(row, rows);
      const c = clamp(col, cols);
      const [x, y] = at(r, c);
      const [ix, iy] = at(r === row ? r : r === 0 ? 1 : rows - 1, c === col ? c : c === 0 ? 1 : cols - 1);
      vertices.push(x + (x - ix) * spill, y + (y - iy) * spill, c / cols, r / rows);
    }
  const across = cols + 3;
  const indices = [];
  for (let row = 0; row < rows + 2; row++)
    for (let col = 0; col < cols + 2; col++) {
      const a = row * across + col;
      indices.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
    }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

/** The largest centred part of a picture that has the wanted shape, from 0 to 1. */
export function centreCrop(width, height, ratio) {
  const w = Math.min(1, (height * ratio) / width);
  const h = Math.min(1, width / ratio / height);
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}
