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

// Points are kept to five decimals, which is finer than a pixel.
const fine = 1e5;

// Where a point should be if the grid went on evenly: next to its left, upper and upper left neighbours.
function expected(list, at, across) {
  const left = at % across ? list[at - 1] : null;
  const up = at >= across ? list[at - across] : null;
  return left === null ? (up ?? 0) : up === null ? left : left + up - list[at - across - 1];
}

/** Turns a slot's `points` into small whole numbers, `across` and `down`. See pack-scenes.js. */
export function packPoints({ points, ...slot }) {
  const [across, down] = [0, 1].map((k) => {
    const whole = points.map((point) => Math.round(point[k] * fine));
    return whole.map((value, at) => value - expected(whole, at, slot.cols + 1));
  });
  return { ...slot, across, down };
}

/** Gives a slot its `points` back. */
export function unpackPoints({ across, down, ...slot }) {
  const [x, y] = [across, down].map((list) => {
    const whole = [];
    list.forEach((value, at) => whole.push(value + expected(whole, at, slot.cols + 1)));
    return whole;
  });
  return { ...slot, points: x.map((value, at) => [value / fine, y[at] / fine]) };
}

/**
 * The square a small print takes on a shirt, as a grid of points like a slot's own. Inside the
 * large print area it follows that grid, and past its edges it carries on straight.
 *
 * @param {{cols: number, rows: number, ratio: number, points: number[][]}} slot the large print area
 * @param {{u: number, v: number, w: number, turn: number, round?: number}} spot its middle and width,
 *   measured on that area from 0 to 1, and its turn in degrees, clockwise. With `round` the print
 *   goes round the edge of an arm: to the left with -1 or the right with 1. Its point is then on that edge.
 */
export function spotGrid({ cols, rows, ratio, points }, { u, v, w, turn, round = 0 }, steps = 16) {
  const at = (row, col) => points[row * (cols + 1) + col];
  const corners = [at(0, 0), at(0, cols), at(rows, 0), at(rows, cols)];
  const mix = ([a, b, c, d], x, y) => [0, 1].map((k) => (a[k] * (1 - x) + b[k] * x) * (1 - y) + (c[k] * (1 - x) + d[k] * x) * y);
  const inside = (x, y) => {
    const col = Math.min(cols - 1, Math.floor(x * cols));
    const row = Math.min(rows - 1, Math.floor(y * rows));
    return mix([at(row, col), at(row, col + 1), at(row + 1, col), at(row + 1, col + 1)], x * cols - col, y * rows - row);
  };
  const place = (x, y) => {
    const [nx, ny] = [x, y].map((value) => Math.min(1, Math.max(0, value)));
    const [near, edge, far] = [inside(nx, ny), mix(corners, nx, ny), mix(corners, x, y)];
    return [0, 1].map((k) => near[k] + far[k] - edge[k]);
  };
  // Cloth that turns away looks narrower, the more so the nearer it is to the edge.
  const away = (x) => 0.78 * x - 0.275 * x * x;
  const gap = 0.012;
  const along = (x) => (round ? round * ((away(x * round) - away(0.5)) * w - gap) : x * w);
  const angle = (turn * Math.PI) / 180;
  const grid = [];
  for (let row = 0; row <= steps; row++)
    for (let col = 0; col <= steps; col++) {
      const [x, y] = [along(col / steps - 0.5), (row / steps - 0.5) * w];
      grid.push(place(u + x * Math.cos(angle) - y * Math.sin(angle), v + (x * Math.sin(angle) + y * Math.cos(angle)) * ratio));
    }
  return { ratio: 1, cols: steps, rows: steps, points: grid };
}

/** The largest centred part of a picture that has the wanted shape, from 0 to 1. */
export function centreCrop(width, height, ratio) {
  const w = Math.min(1, (height * ratio) / width);
  const h = Math.min(1, width / ratio / height);
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}
