// The placement maths, kept apart from the page so it can be tested on its own.
//
// A picture is placed on the cloth, in metres. On the body, `x` runs round the shirt: 0 is the middle
// of the front, 2 × side the middle of the back, and it repeats every 4 × side. `y` runs up. Each sleeve
// has a flat piece of its own. Seen from outside, right is always right, so nothing is ever mirrored.

export const limits = { least: 0.02, most: 1.1 };

export const clamp = (value, least, most) => Math.min(most, Math.max(least, value));

/** The short way round between two places on a loop. */
export function wrap(distance, round) {
  if (!round) return distance;
  const rest = ((distance % round) + round) % round;
  return rest >= round / 2 ? rest - round : rest;
}

/** Keeps an angle between -180 and 180 degrees. */
export const tidyAngle = (angle) => {
  const tidy = wrap(angle, 360);
  return tidy === -180 ? 180 : tidy;
};

/** Settles an angle on a quarter turn when it is close to one. */
export function settle(angle, within = 3) {
  const quarter = Math.round(angle / 90) * 90;
  return tidyAngle(Math.abs(angle - quarter) <= within ? quarter : angle);
}

/** The width and height of a print in metres. `size` is its longer edge and `shape` is width ÷ height. */
export const measure = ({ size, shape }) => (shape >= 1 ? { width: size, height: size / shape } : { width: size * shape, height: size });

/**
 * How far a point of the cloth is to the right of a picture. A sleeve carries on from the front or the back, and
 * `middle` is the middle of that part. Its cloth reaches so far out that it would meet the other side of the loop,
 * so there it is measured from its own middle, and pictures from the other part of the shirt are left out.
 */
export function toRight(x, printX, round, middle = null) {
  if (middle === null) return wrap(x - printX, round);
  const from = wrap(printX - middle, round);
  return Math.abs(from) > round * 0.375 ? Infinity : x - middle - from;
}

/**
 * Where a point of the cloth falls on a picture: 0 to 1 across from the left, and 0 to 1 down from the top.
 * Outside that range is outside the picture. The shader in cloth.js does the same sum.
 */
export function onPicture(print, point, round = 0, middle = null) {
  const { width, height } = measure(print);
  const right = toRight(point.x, print.x, round, middle);
  if (right === Infinity) return { x: Infinity, y: Infinity };
  const up = point.y - print.y;
  const angle = (print.turn * Math.PI) / 180;
  const across = right * Math.cos(angle) - up * Math.sin(angle);
  const along = right * Math.sin(angle) + up * Math.cos(angle);
  return { x: across / width + 0.5, y: 0.5 - along / height };
}

/** The opposite of onPicture: the point of the cloth under a place on the picture. */
export function onCloth(print, place) {
  const { width, height } = measure(print);
  const across = (place.x - 0.5) * width;
  const along = (0.5 - place.y) * height;
  const angle = (print.turn * Math.PI) / 180;
  return { x: print.x + across * Math.cos(angle) + along * Math.sin(angle), y: print.y - across * Math.sin(angle) + along * Math.cos(angle) };
}

/** The change in size and angle when a pointer, or a second finger, moves round a fixed middle. */
export function pull(middle, from, to) {
  const [a, b] = [from, to].map((at) => ({ far: Math.hypot(at.x - middle.x, at.y - middle.y), angle: Math.atan2(at.y - middle.y, at.x - middle.x) }));
  return { scale: a.far < 1 ? 1 : b.far / a.far, turn: tidyAngle(((b.angle - a.angle) * 180) / Math.PI) };
}

/** Turns, clockwise in degrees, that show each part of the shirt. */
export const facing = { front: 0, back: 180, "chest-left": 0, "chest-right": 0, "side-left": -90, "side-right": 90, "sleeve-left": -62, "sleeve-right": 62 };

/** The part of the body someone is looking at. */
export const sideShown = (yaw) => (Math.abs(tidyAngle(yaw)) <= 90 ? "front" : "back");

/** Where a picture goes when someone picks a part of the shirt. `shirt` comes with the model. */
export function presetFor(part, shape, shirt) {
  const { side, hem, neckFront, neckBack, sleeves } = shirt;
  const [area, which] = part.split("-");
  if (area === "sleeve") {
    const { cuff, top } = sleeves[which];
    return { area: part, x: 0, y: cuff + (top - cuff) * 0.42, size: 0.1, turn: 0, spill: true };
  }
  if (area === "side") {
    // A tall picture becomes a strip from the armhole to the hem. The wearer's left is on the right of the front.
    const strip = shape < 0.6;
    const top = -0.27;
    return { area: "body", x: which === "left" ? side : 3 * side, y: strip ? (top + hem) / 2 : -0.45, size: strip ? top - hem : 0.18, turn: 0, spill: false };
  }
  if (area === "chest") {
    // As wide as a printed chest logo usually is. The wearer's left is on the right of the front.
    const width = 0.09;
    return { area: "body", x: which === "left" ? 0.095 : -0.095, y: neckFront - 0.085, size: Math.min(width, width / shape) * Math.max(1, shape), turn: 0, spill: false };
  }
  const width = 0.28;
  const height = Math.min(width / shape, 0.38);
  const top = (part === "back" ? neckBack : neckFront) - 0.06;
  return { area: "body", x: part === "back" ? 2 * side : 0, y: top - height / 2, size: Math.max(height, height * shape), turn: 0, spill: true };
}

/** The size to load a picture at, so a huge one cannot freeze the page. */
export function fitWithin(width, height, most) {
  const scale = Math.min(1, most / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Finds places on a flat mesh quickly, by sorting its triangles into squares. */
export function createFinder(flat, triangles, cell = 0.02) {
  const cells = new Map();
  const key = (i, j) => i * 4096 + j;
  for (let t = 0; t < triangles.length; t += 3) {
    const xs = [0, 1, 2].map((k) => flat[triangles[t + k] * 2]);
    const ys = [0, 1, 2].map((k) => flat[triangles[t + k] * 2 + 1]);
    for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++)
      for (let j = Math.floor(Math.min(...ys) / cell); j <= Math.floor(Math.max(...ys) / cell); j++) {
        const at = key(i, j);
        if (cells.has(at)) cells.get(at).push(t);
        else cells.set(at, [t]);
      }
  }
  /** Returns the three corners and their shares, or null when there is no cloth there. */
  return (x, y) => {
    for (const t of cells.get(key(Math.floor(x / cell), Math.floor(y / cell))) ?? []) {
      const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]];
      const [ax, ay, bx, by, cx, cy] = [flat[a * 2], flat[a * 2 + 1], flat[b * 2], flat[b * 2 + 1], flat[c * 2], flat[c * 2 + 1]];
      const whole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!whole) continue;
      const second = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / whole;
      const third = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / whole;
      if (second >= -1e-6 && third >= -1e-6 && second + third <= 1 + 1e-6) return { corners: [a, b, c], shares: [1 - second - third, second, third] };
    }
    return null;
  };
}
