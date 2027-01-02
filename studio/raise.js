// Logos that stand off a wall. The wall and its light were photographed in Blender without a logo, once by sunlight
// and once by the light of the room. Here any logo is raised into that light: every pixel follows a ray to the wall
// or the letters, then another to the sun and one into the room, and many of those together make the picture.
// Measures are in metres. The wall is y = 0, the room is at negative y, and the logo hangs around x = z = 0.

/**
 * What the letters can be made of. `base` is the colour a metal reflects in, or that of the paint. `rough` is how blurred
 * its reflections are, along the fine lines of its surface and across them. `relief` is the picture of that surface, with
 * `bump` for how much of it shows, and `skin` a picture of wood or stone. Both cover `patch` metres. See materials.mjs.
 * On a pale wall, `calm` holds back the bright reflections of a metal, and what is `pale` itself gets a stronger shadow.
 */
export const finishes = {
  colour: { label: "Logo colours", rough: [0.42, 0.42], relief: "satin", bump: 0.09, patch: 0.3 },
  gloss: { label: "Glossy colours", rough: [0.07, 0.07], relief: "polished", bump: 0.016, patch: 0.7 },
  white: { label: "White", pale: true, base: [0.8, 0.8, 0.79], rough: [0.42, 0.42], relief: "satin", bump: 0.11, patch: 0.3 },
  black: { label: "Black", base: [0.02, 0.02, 0.022], rough: [0.36, 0.36], relief: "satin", bump: 0.13, patch: 0.3 },
  steel: { label: "Brushed steel", calm: 1.2, base: [0.62, 0.62, 0.615], metal: true, rough: [0.17, 0.44], relief: "brushed", bump: 0.16, patch: 0.42 },
  chrome: { label: "Chrome", calm: 2.3, base: [0.78, 0.785, 0.79], metal: true, rough: [0.06, 0.06], relief: "polished", bump: 0.03, patch: 0.8 },
  brass: { label: "Brushed gold", base: [0.9, 0.63, 0.29], metal: true, rough: [0.17, 0.42], relief: "brushed", bump: 0.16, patch: 0.42 },
  gold: { label: "Polished gold", base: [0.97, 0.68, 0.29], metal: true, rough: [0.08, 0.08], relief: "polished", bump: 0.03, patch: 0.8 },
  copper: { label: "Copper", base: [0.9, 0.5, 0.34], metal: true, rough: [0.17, 0.4], relief: "brushed", bump: 0.16, patch: 0.42 },
  oak: { label: "Oak", base: [1.25, 1.22, 1.15], rough: [0.5, 0.5], relief: "oak-detail", bump: 0.9, skin: "oak", patch: 0.9 },
  walnut: { label: "Walnut", base: [0.42, 0.31, 0.25], rough: [0.42, 0.42], relief: "oak-detail", bump: 0.9, skin: "oak", patch: 0.9 },
  marble: { label: "Marble", pale: true, base: [0.95, 0.95, 0.95], rough: [0.13, 0.13], relief: "polished", bump: 0.006, skin: "marble", patch: 0.8 },
};

const margin = 0.06;

/** Squared distance from every cell to the nearest one that is 0 in `grid`, in place. Felzenszwalb and Huttenlocher's way. */
export function spread(grid, width, height) {
  const long = Math.max(width, height);
  const f = new Float64Array(long);
  const v = new Uint32Array(long);
  const z = new Float64Array(long + 1);
  const line = (from, step, count) => {
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    f[0] = grid[from];
    for (let q = 1; q < count; q++) {
      f[q] = grid[from + q * step];
      let s;
      do {
        const r = v[k];
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      grid[from + q * step] = f[r] + (q - r) * (q - r);
    }
  };
  for (let x = 0; x < width; x++) line(x, width, height);
  for (let y = 0; y < height; y++) line(y * width, 1, width);
  return grid;
}

/** How far every pixel is from the edge of a shape, in pixels: negative inside. `cover` says how much of each pixel is in it, 0 to 1. */
export function distances(cover, width, height) {
  const outer = new Float64Array(width * height);
  const inner = new Float64Array(width * height);
  for (let at = 0; at < cover.length; at++) {
    const a = cover[at];
    outer[at] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2;
    inner[at] = a <= 0 ? 0 : a >= 1 ? 1e20 : Math.max(0, a - 0.5) ** 2;
  }
  spread(outer, width, height);
  spread(inner, width, height);
  const far = Math.hypot(width, height);
  return Float32Array.from(outer, (out, at) => Math.min(far, Math.sqrt(out)) - Math.min(far, Math.sqrt(inner[at])));
}

// The largest value within `reach` cells of every cell.
function largest(grid, width, height, reach) {
  const pass = (from, step, count, lines, next) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++)
      for (let i = 0; i < count; i++) {
        let most = 0;
        for (let j = Math.max(0, i - reach); j <= Math.min(count - 1, i + reach); j++) most = Math.max(most, from[line * next + j * step]);
        to[line * next + i * step] = most;
      }
    return to;
  };
  return pass(pass(grid, 1, width, height, width), width, height, width, 1);
}

/**
 * Finds the shape of a logo in its pixels. One with a see-through background has its shape already. On a plain
 * background, that colour is taken out everywhere, also inside letters such as O. Returns how much of each pixel
 * is logo, or null for a photo, which has no shape of its own. `reach` is how many pixels wide its edges are at most.
 */
export function shapeIn(data, width, height, reach = 2) {
  const border = [];
  for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) border.push(y * width, y * width + width - 1);
  const cover = new Float32Array(width * height);
  const clear = border.filter((at) => data[at * 4 + 3] < 128).length;
  if (clear > border.length * 0.1) {
    for (let at = 0; at < cover.length; at++) cover[at] = data[at * 4 + 3] / 255;
    return cover;
  }
  const middle = [0, 1, 2].map((c) => border.map((at) => data[at * 4 + c]).sort((a, b) => a - b)[border.length >> 1]);
  const off = (at) => Math.max(...middle.map((value, c) => Math.abs(data[at * 4 + c] - value))) / 255;
  if (border.filter((at) => off(at) > 0.08).length > border.length * 0.12) return null;
  // The edge is halfway between the background and the ink next to it, whether that is pale or dark.
  const apart = cover.map((_, at) => off(at));
  const ink = largest(apart, width, height, reach);
  for (let at = 0; at < cover.length; at++) cover[at] = ink[at] < 0.09 ? 0 : Math.min(1, Math.max(0, (apart[at] / ink[at] - 0.25) * 2));
  // A JPG leaves faint specks around letters. Those are small, and much nearer to the background than the logo is.
  const faint = Math.min(0.3, apart.reduce((a, b) => Math.max(a, b), 0) * 0.5);
  const seen = new Uint8Array(cover.length);
  for (let start = 0; start < cover.length; start++) {
    if (seen[start] || cover[start] < 0.02) continue;
    const piece = [start];
    let strongest = 0;
    seen[start] = 1;
    for (let i = 0; i < piece.length; i++) {
      const at = piece[i];
      strongest = Math.max(strongest, apart[at]);
      const x = at % width;
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= cover.length || seen[next] || cover[next] < 0.02) continue;
        seen[next] = 1;
        piece.push(next);
      }
    }
    if (strongest < faint && piece.length < (reach * 8) ** 2) for (const at of piece) cover[at] = 0;
  }
  return cover;
}

/**
 * Cuts white and black details out of a logo that will be all one material, or a white letter on a coloured badge could
 * not be seen. Only a detail that lies inside another colour is cut: white letters standing on their own stay. Returns
 * the new cover, or the same one when there is nothing to cut.
 */
export function cutInside(data, cover, width, height) {
  const [none, white, black, other] = [0, 1, 2, 3];
  const kind = new Uint8Array(width * height);
  const total = [0, 0, 0, 0];
  for (let at = 0; at < kind.length; at++) {
    const [r, g, b] = [data[at * 4], data[at * 4 + 1], data[at * 4 + 2]];
    kind[at] = cover[at] < 0.5 ? none : Math.min(r, g, b) > 205 ? white : Math.max(r, g, b) < 50 ? black : other;
    total[kind[at]]++;
  }
  // What lies beside a detail is looked up a little further on, past the mixed colours of its soft edge.
  const reach = Math.max(1, Math.round(Math.max(width, height) / 200));
  const seen = new Uint8Array(kind.length);
  const cut = new Float32Array(kind.length);
  let gone = 0;
  for (let start = 0; start < kind.length; start++) {
    const own = kind[start];
    if (seen[start] || (own !== white && own !== black)) continue;
    const piece = [start];
    const beside = [0, 0, 0, 0];
    seen[start] = 1;
    for (let i = 0; i < piece.length; i++) {
      const at = piece[i];
      const x = at % width;
      const y = (at - x) / width;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const within = (far) => x + dx * far >= 0 && x + dx * far < width && y + dy * far >= 0 && y + dy * far < height;
        const next = within(1) ? at + dx + dy * width : -1;
        if (next < 0) beside[none]++;
        else if (kind[next] !== own) beside[within(reach) ? kind[at + (dx + dy * width) * reach] : none]++;
        else if (!seen[next]) {
          seen[next] = 1;
          piece.push(next);
        }
      }
    }
    // Black next to white is part of the drawing, such as the dot in a ring, so only white is cut there.
    const inside = own === white ? beside[black] + beside[other] : beside[other];
    const outside = own === white ? beside[none] : beside[none] + beside[white];
    if (inside <= outside * 2) continue;
    for (const at of piece) cut[at] = 1;
    gone += piece.length;
  }
  // When that would leave next to nothing, the logo is better whole.
  if (!gone || gone > (kind.length - total[none]) * 0.8) return cover;
  // Soft edges, as those around the logo have.
  const soft = (from) => from.map((value, at) => {
    const x = at % width;
    if (x < 1 || x > width - 2 || at < width || at >= from.length - width) return value;
    return (from[at - width - 1] + from[at - width] + from[at - width + 1] + from[at - 1] + value + from[at + 1] + from[at + width - 1] + from[at + width] + from[at + width + 1]) / 9;
  });
  const hole = soft(soft(cut));
  return cover.map((value, at) => Math.min(value, 1 - hole[at]));
}

const sketch = (width, height) => Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true });

const known = new WeakMap();

/**
 * How thick the strokes of a logo are, in pixels, part by part: small lettering gets a smaller number than a large
 * symbol. Parts of about the same thickness, such as the letters of a word, share one. Every pixel around a part has
 * the number of the nearest part.
 */
export function strokesOf(field, width, height) {
  const label = new Int32Array(field.length).fill(-1);
  const line = new Int32Array(field.length);
  const parts = [];
  let last = 0;
  const spreadOut = (from, inside) => {
    for (let i = from; i < last; i++) {
      const at = line[i];
      const x = at % width;
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= field.length || label[next] >= 0 || (inside && field[next] >= 0)) continue;
        label[next] = label[at];
        line[last++] = next;
      }
    }
  };
  for (let start = 0; start < field.length; start++) {
    if (label[start] >= 0 || field[start] >= 0) continue;
    const from = last;
    label[start] = parts.length;
    line[last++] = start;
    spreadOut(from, true);
    let deepest = 0;
    for (let i = from; i < last; i++) deepest = Math.max(deepest, -field[line[i]]);
    parts.push({ thick: deepest * 2, area: last - from, at: parts.length });
  }
  spreadOut(0, false);
  const even = new Float32Array(parts.length);
  const sorted = [...parts].sort((a, b) => a.thick - b.thick);
  for (let from = 0, to; from < sorted.length; from = to) {
    to = from + 1;
    while (to < sorted.length && sorted[to].thick < sorted[to - 1].thick * 1.3) to++;
    const alike = sorted.slice(from, to);
    const thick = alike.reduce((sum, part) => sum + part.thick * part.area, 0) / alike.reduce((sum, part) => sum + part.area, 0);
    for (const part of alike) even[part.at] = thick;
  }
  return Float32Array.from(label, (part) => (part < 0 ? 1 : even[part]));
}

// The distance to the edges of a shape, and its usual stroke in pixels: twice its area for every pixel along them.
function measured(cover, width, height) {
  const field = distances(cover, width, height);
  const strokes = strokesOf(field, width, height);
  let [filled, along] = [0, 0];
  const areas = new Map();
  field.forEach((d, at) => {
    if (d < 0) {
      filled++;
      areas.set(strokes[at], (areas.get(strokes[at]) ?? 0) + 1);
    }
    if (d >= -0.5 && d < 0.5) along++;
  });
  // The finest lettering that is more than a speck.
  const finest = Math.min(...[...areas].filter(([, area]) => area > filled * 0.015).map(([thick]) => thick));
  return { cover, field, strokes, finest, thickest: Math.max(1, ...areas.keys()), stroke: (2 * filled) / Math.max(1, along) };
}

/**
 * Makes a logo ready to be raised: cut out, trimmed to its edges, and with the distance to them. With `solid` it will be
 * all one material, so details inside it are cut out too.
 */
export function outlineOf(image, solid = false, long = 1536) {
  const made = known.get(image)?.[solid];
  if (made) return made;
  if (solid) {
    const whole = outlineOf(image, false, long);
    const { width, height, cover } = whole;
    const open = whole.photo ? cover : cutInside(whole.colours.getContext("2d").getImageData(0, 0, width, height).data, cover, width, height);
    const shape = open === cover ? whole : { ...whole, ...measured(open, width, height) };
    known.set(image, { ...known.get(image), [solid]: shape });
    return shape;
  }
  const iw = image.naturalWidth || image.width || 1000;
  const ih = image.naturalHeight || image.height || 1000;
  const draw = (x, y, w, h, scale, edge) => {
    const ctx = sketch(Math.max(1, Math.round(w * scale)) + edge * 2, Math.max(1, Math.round(h * scale)) + edge * 2);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, edge - x * scale, edge - y * scale, iw * scale, ih * scale);
    return ctx;
  };
  const read = (ctx, scale) => shapeIn(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data, ctx.canvas.width, ctx.canvas.height, Math.min(16, Math.max(2, Math.ceil(scale * 1.5))));

  // A quick look first, to find the edges of the logo.
  const quick = Math.min(1, 400 / Math.max(iw, ih));
  const look = draw(0, 0, iw, ih, quick, 0);
  const { width: lw, height: lh } = look.canvas;
  let first = read(look, quick);
  let box = [0, 0, lw, lh];
  const [xs, ys] = [[], []];
  first?.forEach((value, at) => value > 0.4 && (xs.push(at % lw), ys.push(Math.floor(at / lw))));
  // With nothing to cut out, the whole picture hangs there as a panel.
  if (!xs.length) first = null;
  if (first) {
    const least = (list) => list.reduce((a, b) => Math.min(a, b));
    const most = (list) => list.reduce((a, b) => Math.max(a, b));
    box = [Math.max(0, least(xs) - 1), Math.max(0, least(ys) - 1), Math.min(lw, most(xs) + 2), Math.min(lh, most(ys) + 2)];
  }
  const [x, y, w, h] = [box[0] / quick, box[1] / quick, (box[2] - box[0]) / quick, (box[3] - box[1]) / quick];
  const scale = long / Math.max(w, h);
  const edge = Math.round(long * margin);
  const ctx = draw(x, y, w, h, scale, edge);
  const { width, height } = ctx.canvas;
  let cover;
  let inset = 2.5;
  if (first) {
    // The background reaches a little past the trimmed logo, so its own colour is still all around.
    const whole = ctx.getImageData(0, 0, width, height);
    const plain = look.getImageData(0, 0, 1, 1).data;
    if (plain[3] > 127) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = `rgb(${plain[0]} ${plain[1]} ${plain[2]})`;
      ctx.fillRect(0, 0, width, height);
    }
    cover = read(ctx, scale) ?? new Float32Array(width * height);
    if (plain[3] > 127) {
      ctx.putImageData(whole, 0, 0);
      // A JPG mixes the colours of pixels up to two apart.
      inset = Math.max(inset, scale * 2.4);
    }
    // A small logo is soft once enlarged. Its edge is where it is half covered.
    const sharpen = Math.max(1, scale * 0.8);
    if (sharpen > 1) cover = cover.map((value) => Math.min(1, Math.max(0, (value - 0.5) * sharpen + 0.5)));
  } else {
    cover = new Float32Array(width * height);
    for (let row = edge; row < height - edge; row++) cover.fill(1, row * width + edge, (row + 1) * width - edge);
  }
  const size = measured(cover, width, height);
  const shape = { colours: ctx.canvas, ...size, inset: Math.max(2.5, Math.min(inset, size.stroke * 0.4)), width, height, edge, ratio: (width - edge * 2) / (height - edge * 2), photo: !first };
  known.set(image, { ...known.get(image), [solid]: shape });
  return shape;
}

/** The sun, turned clockwise round the wall by some degrees, with shadows so many times as long as they were. */
export function sunAt([x, y, z], turned, stretched) {
  const turn = (turned * Math.PI) / 180;
  const way = [(x * Math.cos(turn) + z * Math.sin(turn)) * stretched, y, (z * Math.cos(turn) - x * Math.sin(turn)) * stretched];
  return way.map((value) => value / Math.hypot(...way));
}

/** How wide and tall a logo hangs, in metres. Long and square ones get about as much wall. */
export function hungAt(ratio, size, framing) {
  const [widest, tallest] = framing === "wide" ? [1.36, 0.84] : [0.96, 1.05];
  const even = framing === "wide" ? 0.72 : 0.68;
  const wide = Math.min(even * Math.sqrt(ratio), widest, tallest * ratio) * size;
  return [wide, wide / ratio];
}

const vertex = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

// A letter is this deep for its stroke, and hangs this far from the wall for its depth.
const [half, lifted] = [0.5, 0.35];

const fragment = `#version 300 es
precision highp float;
precision highp int;
// dotSize is how much of the wall one pixel sees, in metres.
uniform sampler2D field, colours, sunlit, roomlit, sunOn, roomOn, around, relief, skin;
uniform vec3 eye, right, up, ahead, sun, base, tint, wallHue, echo, glow[9];
uniform vec4 crop;
uniform vec2 reach, size, sheet, area, rough;
uniform vec3 scales;
uniform float texel, gap, deep, depth, metal, painted, skinned, bump, patchSize, inset, disc, count, alone, detail, grain, strength, dotSize, calm;
uniform int turn;
out vec4 colour;

const float PI = 3.14159265;

uint mixed(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u;
  return x;
}
uint seed;
// A spread-out sequence, shifted differently in every pixel, so that noise averages out quickly.
vec2 pair(int which) {
  uint h = mixed(seed + uint(which) * 7919u);
  vec2 shift = vec2(h & 65535u, h >> 16u) / 65536.0;
  return fract(shift + float(turn + 1) * vec2(0.7548776662, 0.5698402910));
}

// How far a point on the wall is from the logo, across the wall, and how thick the strokes of the nearest part are.
vec2 beside(vec2 p) {
  vec2 inside = clamp(p, -sheet * 0.5, sheet * 0.5);
  vec2 d = textureLod(field, vec2(0.5 + inside.x / sheet.x, 0.5 - inside.y / sheet.y), 0.0).rg * texel;
  return vec2(d.x + length(p - inside), d.y);
}
float flat2(vec2 p) { return beside(p).x; }
// Thin strokes are cut from thinner sheet and sit closer to the wall, so that their shadows do not hide them.
// The same sum is made in raise() for the thickest part.
float deepAt(float stroke) { return min(0.1, clamp(stroke * ${half}, 0.0035, 0.042) * depth); }
float gapAt(float own) { return min(gap, own * ${lifted}); }
float solid(vec3 p) {
  vec2 b = beside(p.xz);
  float own = deepAt(b.y), bevel = min(0.002, own * 0.2);
  vec2 d = vec2(b.x, abs(p.y + gapAt(own) + own * 0.5) - own * 0.5);
  return min(-bevel, max(d.x, d.y)) + length(max(d + bevel, 0.0));
}
vec3 facing(vec3 p) {
  float e = max(texel * 1.5, 0.0005);
  vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * solid(p + k.xyy * e) + k.yyx * solid(p + k.yyx * e) + k.yxy * solid(p + k.yxy * e) + k.xxx * solid(p + k.xxx * e));
}

// Follows a ray as far as the letters reach. Gives how far along they are, or -1.
float follow(vec3 from, vec3 way, int steps) {
  float front = -(gap + deep) - 0.0002;
  vec3 low = vec3(-sheet.x * 0.5, front, -sheet.y * 0.5);
  vec3 high = vec3(sheet.x * 0.5, 0.0, sheet.y * 0.5);
  vec3 inv = 1.0 / (way + vec3(equal(way, vec3(0.0))) * 1e-7);
  vec3 a = (low - from) * inv, b = (high - from) * inv;
  vec3 near = min(a, b), far = max(a, b);
  float t = max(max(near.x, max(near.y, near.z)), 0.0);
  float end = min(far.x, min(far.y, far.z));
  if (end <= t) return -1.0;
  for (int i = 0; i < steps && t < end; i++) {
    float d = solid(from + way * t);
    if (d < 0.00012) return t;
    // Beside a flat part may stand a deeper one, so no large steps between them.
    t += clamp(d * 0.95, 0.00025, max(0.004, (gap + deep) * 0.08));
  }
  return -1.0;
}

vec3 seen(vec3 way, float blur) {
  vec2 at = vec2(0.5 + atan(-way.x, -way.y) / (2.0 * PI), acos(clamp(way.z, -1.0, 1.0)) / PI);
  return textureLod(around, at, blur).rgb * scales.y * mix(vec3(1.0), wallHue, smoothstep(-0.02, 0.05, way.y));
}
// The light of the room from one side, from nine numbers.
vec3 ambient(vec3 n) {
  vec3 sum = glow[0] * 0.282095 + glow[1] * 0.488603 * n.y + glow[2] * 0.488603 * n.z + glow[3] * 0.488603 * n.x
    + glow[4] * 1.092548 * n.x * n.y + glow[5] * 1.092548 * n.y * n.z + glow[6] * 0.315392 * (3.0 * n.z * n.z - 1.0)
    + glow[7] * 1.092548 * n.x * n.z + glow[8] * 0.546274 * (n.x * n.x - n.y * n.y);
  return max(sum, 0.0) * mix(vec3(1.0), wallHue, smoothstep(-0.6, 1.0, n.y));
}

vec2 onArea(vec2 p) { return vec2(0.5 + p.x / area.x, 0.5 - p.y / area.y); }
// What a white wall would show here. In front of it, the sun falls where that ray would have reached the wall.
// Some of the sunlight comes by way of the floor and the ceiling. That part counts as light of the room.
vec3 sunAt(vec3 p) { return max(textureLod(sunOn, onArea(p.xz + sun.xz / sun.y * -p.y), 0.0).rgb * scales.z - echo, 0.0); }
vec3 roomAt(vec3 p) { return textureLod(roomOn, onArea(p.xz), 0.0).rgb * scales.z + echo; }

mat3 upright(vec3 n) {
  vec3 side = normalize(abs(n.z) < 0.9 ? cross(n, vec3(0, 0, 1)) : cross(n, vec3(1, 0, 0)));
  return mat3(side, cross(n, side), n);
}
vec3 scattered(vec3 n, vec2 r) {
  float s = sqrt(r.x), a = 2.0 * PI * r.y;
  return upright(n) * vec3(s * cos(a), s * sin(a), sqrt(max(0.0, 1.0 - r.x)));
}
vec3 toSun(vec2 r) {
  float a = 2.0 * PI * r.y;
  return normalize(sun + upright(sun) * vec3(vec2(cos(a), sin(a)) * sqrt(r.x) * disc, 0.0));
}

// Where a point is on a picture of the surface: lying on the front, and wrapped round the sides.
vec2 wrapped(vec3 p, vec3 n) {
  return abs(n.y) > 0.7 ? p.xz : vec2(dot(p, normalize(vec3(n.z, 0.0, -n.x))), p.y);
}
vec3 paintAt(vec3 p, vec3 n) {
  if (skinned > 0.5) {
    vec3 own = textureLod(skin, wrapped(p, n) * vec2(1.0, -1.0) / patchSize + 0.5, max(0.0, log2(dotSize * 1024.0 / patchSize))).rgb;
    return min(own * base, 0.9);
  }
  if (painted < 0.5) return base;
  // The edge of a logo is half see-through, and in a small JPG mixed with its background, so its colour comes from just inside.
  vec2 q = p.xz;
  float e = texel * 1.5;
  vec2 b = beside(q);
  float d = b.x + min(inset * texel, b.y * 0.35);
  if (d > 0.0) {
    vec2 out2 = vec2(flat2(q + vec2(e, 0)) - flat2(q - vec2(e, 0)), flat2(q + vec2(0, e)) - flat2(q - vec2(0, e)));
    q -= out2 / max(length(out2), 1e-6) * d;
  }
  vec4 ink = textureLod(colours, vec2(0.5 + q.x / sheet.x, 0.5 - q.y / sheet.y), detail);
  vec3 pure = ink.rgb / max(ink.a, 0.01);
  pure = mix(pure / 12.92, pow((pure + 0.055) / 1.055, vec3(2.4)), step(0.04045, pure));
  // No paint is quite black or quite white.
  return pure * 0.84 + 0.012;
}

// The light a nearby letter sends on when a ray meets it.
vec3 passedOn(vec3 p, vec3 n) {
  vec3 own = metal > 0.5 ? base * 0.55 : paintAt(p, n);
  return own * (sunAt(p) * max(dot(n, sun), 0.0) / -sun.y + roomAt(p) * 0.45);
}

// How many of a surface's tiny mirrors face this way, for one that is rougher across than along.
float facets(vec3 h, vec2 a) {
  vec3 k = vec3(h.xy / a, h.z);
  float s = dot(k, k);
  return 1.0 / (PI * a.x * a.y * s * s);
}

vec3 letters(vec3 p, vec3 look) {
  vec3 flat3 = facing(p);
  vec3 side = abs(flat3.y) > 0.7 ? normalize(vec3(1, 0, 0) - flat3 * flat3.x) : normalize(vec3(flat3.z, 0.0, -flat3.x));
  vec3 rise = cross(flat3, side);
  vec3 fine = textureLod(relief, wrapped(p, flat3) * vec2(1.0, -1.0) / patchSize, max(0.0, log2(dotSize * 1024.0 / patchSize) - 0.5)).rgb * 2.0 - 1.0;
  vec3 n = normalize(flat3 + (side * fine.x + rise * fine.y) * bump);
  // A tilted surface never looks away from the camera altogether.
  n = normalize(n - look * max(dot(n, look) + 0.02, 0.0));
  mat3 frame;
  frame[0] = normalize(side - n * dot(n, side));
  frame[1] = cross(n, frame[0]);
  frame[2] = n;
  vec3 own = paintAt(p, flat3) * (1.0 + 0.05 * fine.z);
  vec2 a = max(pow(rough * (1.0 + 0.55 * fine.z), vec2(2.0)), 0.0012);
  vec3 from = p + flat3 * 0.0009;

  vec3 to = toSun(pair(2));
  float towards = dot(n, to);
  float clear = towards > 0.0 && dot(flat3, to) > 0.0 && follow(from, to, 64) < 0.0 ? 1.0 : 0.0;
  vec3 straight = sunAt(p) * clear * max(towards, 0.0) / -sun.y;
  vec3 lit = vec3(0.0);
  if (metal < 0.5) {
    vec3 way = scattered(n, pair(3));
    float t = follow(from, way, 24);
    vec3 in2 = ambient(n) / max(ambient(vec3(0, -1, 0)), 0.001) * roomAt(p);
    if (t >= 0.0) { vec3 q = from + way * t; in2 = passedOn(q, facing(q)); }
    lit += own * (straight + in2) * 0.96;
  }

  // The gloss: a mirror image of the room, blurred by how rough the surface is, and more so across its lines.
  vec2 k = pair(4);
  float turnBy = 2.0 * PI * k.x, far = sqrt(k.y / max(1.0 - k.y, 1e-4));
  vec3 h = normalize(vec3(a.x * cos(turnBy) * far, a.y * sin(turnBy) * far, 1.0));
  float chance = facets(h, a) * h.z;
  vec3 mirror = frame * h;
  float vh = dot(-look, mirror);
  vec3 way = reflect(look, mirror);
  float lean = max(a.x, a.y) * 0.5, up2 = dot(way, n);
  if (up2 > 0.0 && vh > 0.0) {
    vec3 f0 = metal > 0.5 ? base : vec3(0.04);
    vec3 f = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0) * (1.0 - 0.7 * sqrt(max(a.x, a.y)));
    // Each ray stands for a patch of the room, which is larger where fewer rays go.
    float share = 4.0 * vh / max(chance * count, 1e-6) * 1024.0 * 512.0 / (4.0 * PI);
    vec3 got = vec3(0.0);
    float t = dot(way, flat3) <= 0.0 ? 0.0 : metal > 0.5 || rough.x < 0.2 ? follow(from, way, 24) : -1.0;
    if (t >= 0.0) { vec3 q = from + way * t; got = passedOn(q, facing(q)); }
    // The room is only a few metres deep, so its image moves along the wall too.
    else got = seen(normalize(way * 3.4 + vec3(p.x, 0.0, p.z)), clamp(0.5 * log2(max(share, 1.0)), 0.0, 6.0));
    // On a pale wall the brightest reflections are held back, or the letters would be white on white.
    got /= 1.0 + got * calm;
    lit += f * got * up2 / (up2 * (1.0 - lean) + lean);
  }

  // The sun in the gloss, seen most on the rounded edges.
  vec3 mid = normalize(to - look);
  float nv = max(dot(n, -look), 0.05), nl = max(towards, 0.0);
  vec2 wide = max(a, 0.006);
  float shade = 0.25 / ((nl * (1.0 - lean) + lean) * (nv * (1.0 - lean) + lean));
  lit += (metal > 0.5 ? base : vec3(0.04)) * min(facets(mid * frame, wide) * shade, 24.0) * straight * PI;
  return lit;
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  seed = mixed(uint(at.x) + uint(at.y) * 8192u);
  // Every pass looks through a slightly different part of the pixel, which smooths the edges.
  vec2 j = pair(0);
  vec2 off = vec2(j.x < 0.5 ? sqrt(2.0 * j.x) - 1.0 : 1.0 - sqrt(2.0 - 2.0 * j.x), j.y < 0.5 ? sqrt(2.0 * j.y) - 1.0 : 1.0 - sqrt(2.0 - 2.0 * j.y)) * 0.85;
  vec2 uv = (gl_FragCoord.xy + off) / size;
  uv = crop.xy + vec2(uv.x, 1.0 - uv.y) * crop.zw;
  vec2 lens = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * reach;
  vec3 look = normalize(ahead + right * lens.x + up * lens.y);
  float t = follow(eye, look, 72);
  if (t >= 0.0) {
    colour = vec4(letters(eye + look * t, look), 1.0);
    return;
  }
  if (alone > 0.5) { colour = vec4(0.0); return; }
  vec3 p = eye + look * (-eye.y / look.y);
  vec3 bySun = textureLod(sunlit, uv, grain).rgb * scales.x * tint;
  vec3 byRoom = textureLod(roomlit, uv, grain).rgb * scales.x * tint;
  vec3 straight = sunAt(p);
  vec3 indirect = bySun * echo / (straight + echo);
  bySun -= indirect;
  byRoom += indirect;
  float near = flat2(p.xz);
  // No shadow reaches further than this.
  float longest = (gap + deep) * (1.25 * length(sun.xz) / -sun.y + 0.35);
  if (near < max(0.42, longest)) {
    bool dark = near < longest && follow(p, toSun(pair(2)), 64) >= 0.0;
    vec3 way = scattered(vec3(0, -1, 0), pair(3));
    float hit = follow(p, way, 24);
    if (hit >= 0.0) {
      vec3 q = p + way * hit;
      byRoom *= mix(vec3(1.0), passedOn(q, facing(q)) / max(roomAt(p), 0.001), min(strength, 1.0));
    }
    // The shadow can be made lighter than it was, or darker.
    if (dark) {
      bySun *= max(1.0 - strength, 0.0);
      byRoom *= 1.0 - 0.45 * max(strength - 1.0, 0.0);
    }
  }
  colour = vec4(bySun + byRoom, 1.0);
}`;

/**
 * Draws raised logos with the graphics card of the photographer. `program` and `texture` are its helpers.
 * The picture ends up in `film`, ready for the darkroom.
 */
export function createRaiser(gl, { program, texture, exposeTo }) {
  const made = program(gl, vertex, fragment);
  const empty = gl.createVertexArray();
  const held = new Map();

  // Keeps what the last logo and the last wall needed.
  function hold(name, key, make) {
    const now = held.get(name);
    if (now?.key === key) return now.item;
    if (now) gl.deleteTexture(now.item);
    const item = make();
    held.set(name, { key, item });
    return item;
  }

  function fieldOf({ field, strokes, width, height }) {
    const both = new Float32Array(field.length * 2);
    for (let at = 0; at < field.length; at++) {
      both[at * 2] = field[at];
      both[at * 2 + 1] = strokes[at];
    }
    const item = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, item);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, width, height, 0, gl.RG, gl.FLOAT, both);
    for (const [what, how] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, what, how);
    return item;
  }

  return function raise(film, view, { width, height, crop, logo, finish, surface, scale, depth: wished, tint, shadow, turned = 0, stretched = 1, alone, passes, deepFilm }) {
    const { light, lens, framing } = view;
    exposeTo(film, width, height);
    const [wide] = hungAt(logo.ratio, scale, framing);
    const texel = wide / (logo.width - logo.edge * 2);
    const stuff = finishes[finish];
    const hue = view.hue.map((value, c) => value * tint[c]);
    const pale = Math.min(1, Math.max(0, (0.3 * hue[0] + 0.59 * hue[1] + 0.11 * hue[2] - 0.22) / 0.4));
    // White on a white wall is read by its shadow alone, so there it gets more of one.
    const faint = stuff.pale ? pale : 0;
    // Bold shapes are clear enough to keep all of their shine. Fine lettering is not.
    const calm = (stuff.calm ?? 0) * pale * (1 - 0.8 * Math.min(1, Math.max(0, (logo.finest * texel - 0.03) / 0.05)));
    const depth = wished * (1 + 0.8 * faint);
    const deep = Math.min(0.1, Math.min(0.042, Math.max(0.0035, logo.thickest * texel * half)) * depth);
    const gap = Math.min(light.gap, deep * lifted);
    // How much of the wall one pixel sees.
    const pixel = (Math.hypot(lens.eye[1], lens.eye[0]) * lens.reach[0] * 2 * crop.w) / width;
    const tiled = (image, format) => {
      const item = texture(image, format);
      for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, way, gl.MIRRORED_REPEAT);
      return item;
    };
    gl.activeTexture(gl.TEXTURE0);
    const pictures = {
      field: hold("field", logo, () => fieldOf(logo)),
      colours: hold("colours", logo, () => {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        const item = texture(logo.colours, gl.RGBA8);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        return item;
      }),
      sunlit: hold("sunlit", view.sun, () => texture(view.sun, gl.SRGB8_ALPHA8)),
      roomlit: hold("roomlit", view.room, () => texture(view.room, gl.SRGB8_ALPHA8)),
      sunOn: hold("sunOn", view.sunOn, () => texture(view.sunOn, gl.SRGB8_ALPHA8, false)),
      roomOn: hold("roomOn", view.roomOn, () => texture(view.roomOn, gl.SRGB8_ALPHA8, false)),
      around: hold("around", view.around, () => {
        const item = texture(view.around, gl.SRGB8_ALPHA8);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        return item;
      }),
      relief: hold("relief", surface.relief, () => tiled(surface.relief, gl.RGBA8)),
      skin: hold("skin", surface.skin ?? surface.relief, () => tiled(surface.skin ?? surface.relief, gl.SRGB8_ALPHA8)),
    };
    gl.useProgram(made.made);
    gl.bindVertexArray(empty);
    const u = made.uniforms;
    Object.entries(pictures).forEach(([name, item], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, item);
      gl.uniform1i(u[name], unit);
    });
    const threes = { eye: [lens.eye[0], lens.eye[1], lens.eye[2] - light.high], right: lens.right, up: lens.up, ahead: lens.ahead, sun: sunAt(light.sun, turned, stretched), base: stuff.base ?? [1, 1, 1], tint, echo: light.echo, wallHue: hue };
    for (const [name, value] of Object.entries(threes)) gl.uniform3f(u[name], ...value);
    gl.uniform3fv(u.glow, light.glow.flat());
    gl.uniform4f(u.crop, crop.x, crop.y, crop.w, crop.h);
    gl.uniform2f(u.reach, ...lens.reach);
    gl.uniform2f(u.size, width, height);
    gl.uniform2f(u.rough, ...stuff.rough);
    gl.uniform2f(u.sheet, logo.width * texel, logo.height * texel);
    gl.uniform2f(u.area, ...light.area);
    gl.uniform3f(u.scales, light.plate, light.round, light.face);
    const count = deepFilm ? passes : Math.min(passes, 8);
    const ones = { texel, inset: logo.inset, gap, deep, depth, calm, metal: stuff.metal ? 1 : 0, painted: stuff.base ? 0 : 1, skinned: stuff.skin ? 1 : 0, bump: stuff.bump, patchSize: stuff.patch, count, dotSize: pixel, disc: light.spread * 2.2, alone: alone ? 1 : 0, detail: Math.max(0, Math.log2(pixel / texel)), grain: Math.max(0, Math.log2((view.sun.naturalWidth * crop.w) / width)) };
    for (const [name, value] of Object.entries(ones)) gl.uniform1f(u[name], value);
    gl.uniform1f(u.strength, shadow * (1 + 0.5 * faint));
    gl.bindFramebuffer(gl.FRAMEBUFFER, film.frame);
    gl.viewport(0, 0, width, height);
    // Each pass goes into the average of the ones before. Without a deep picture there is only room for a few.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    for (let turn = 0; turn < count; turn++) {
      gl.blendColor(0, 0, 0, 1 / (turn + 1));
      gl.uniform1i(u.turn, turn);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (turn % 8 === 7) gl.flush();
    }
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
  };
}
