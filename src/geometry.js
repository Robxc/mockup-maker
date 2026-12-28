// The maths behind the wall. Nothing here touches the page, so it can be tested on its own.

/**
 * Hangs posters the way a curator would: every poster gets the same area, so a
 * wide one never overpowers a tall one, and each row shares a centre line.
 * Rows keep the given order and are broken where they come out most even.
 *
 * @param {{ratio: number, weight?: number}[]} posters ratio is width / height;
 *   weight 2 gives a poster twice the area.
 * @param {number} width space available, in pixels
 * @param {{size?: number, gap?: number, mount?: number}} [options] size is the side
 *   of a square poster, mount is the frame and mat added to every side.
 * @returns {{height: number, frames: {x: number, y: number, w: number, h: number}[]}}
 */
export function hang(posters, width, { size = 220, gap = 40, mount = 0 } = {}) {
  if (!posters.length || width <= 0) return { height: 0, frames: [] };

  const sizes = posters.map(({ ratio, weight = 1 }) => {
    const side = size * Math.sqrt(weight);
    const w = side * Math.sqrt(ratio);
    const h = side / Math.sqrt(ratio);
    // A poster wider than the wall shrinks to fit; its frame keeps its thickness.
    const fit = Math.min(1, Math.max(1, width - mount * 2) / w);
    return { w: w * fit + mount * 2, h: h * fit + mount * 2 };
  });

  const rows = breakRows(sizes.map(({ w }) => w), width, gap);
  const frames = [];
  let top = 0;
  for (const [from, to] of rows) {
    const row = sizes.slice(from, to);
    const rowWidth = row.reduce((sum, { w }) => sum + w, gap * (row.length - 1));
    const rowHeight = Math.max(...row.map(({ h }) => h));
    let left = (width - rowWidth) / 2;
    for (const { w, h } of row) {
      frames.push({ x: left, y: top + (rowHeight - h) / 2, w, h });
      left += w + gap;
    }
    top += rowHeight + gap;
  }
  return { height: top - gap, frames };
}

// Finds the row breaks that leave the least uneven space, looking at every
// possible split instead of filling rows greedily and stranding the last poster.
function breakRows(widths, width, gap) {
  const best = [{ cost: 0, from: 0 }];
  for (let to = 1; to <= widths.length; to++) {
    best[to] = { cost: Infinity, from: to - 1 };
    let used = -gap;
    for (let from = to - 1; from >= 0; from--) {
      used += widths[from] + gap;
      // Allow for rounding, and always let a single poster stand alone.
      if (used > width + 0.01 && from < to - 1) break;
      const cost = best[from].cost + Math.max(0, width - used) ** 2;
      if (cost < best[to].cost) best[to] = { cost, from };
    }
  }
  const rows = [];
  for (let to = widths.length; to > 0; to = best[to].from) rows.unshift([best[to].from, to]);
  return rows;
}

/**
 * Where a frame's shadow falls for a lamp in front of the wall. The further the
 * frame is from the lamp, the longer and softer the shadow and the dimmer the poster.
 *
 * @param {{x: number, y: number}} centre the middle of the frame
 * @param {{x: number, y: number, z: number}} lamp z is its distance from the wall
 * @param {number} depth how far the frame stands off the wall
 * @returns {{x: number, y: number, dim: number}} dim runs from 0 (lit) towards 1
 */
export function castShadow(centre, lamp, depth) {
  const dx = centre.x - lamp.x;
  const dy = centre.y - lamp.y;
  const distance = Math.hypot(dx, dy);
  // Shadows stop growing at three times the depth, so they never leave the frame behind.
  const length = Math.min((distance * depth) / lamp.z, depth * 3);
  const scale = distance ? length / distance : 0;
  // Light on a flat wall falls off with the cube of the angle's cosine.
  const lit = (lamp.z / Math.hypot(distance, lamp.z)) ** 3;
  return { x: dx * scale, y: dy * scale, dim: 1 - lit };
}

/**
 * Finds the largest hang that fits a fixed area, such as a picture to download.
 * Frames and gaps grow with the posters. No poster is shrunk on its own, so they
 * all keep the same area.
 *
 * @returns {{size: number, height: number, frames: object[]}}
 */
export function hangToFit(posters, width, height) {
  const at = (size) => ({
    size,
    ...hang(posters, width, { size, gap: size * 0.22, mount: size * 0.1 }),
  });
  let low = 0;
  let high = Math.max(width, height) * 2;
  for (let i = 0; i < 40; i++) {
    const size = (low + high) / 2;
    const fits =
      at(size).height <= height &&
      posters.every(({ ratio, weight = 1 }) => size * Math.sqrt(ratio * weight) + size * 0.2 <= width);
    if (fits) low = size;
    else high = size;
  }
  return at(low);
}
