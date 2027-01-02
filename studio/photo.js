import { looks } from "./looks.js";
import { buildMesh, centreCrop, spotGrid } from "./mesh.js";
import { createRaiser } from "./raise.js";

// Each scene was photographed twice in Blender: once with a white surface where the
// artwork goes and once with a black one. Light adds up, so for any artwork
//
//   picture = black + artwork × (white − black)
//
// is the picture that render would have given, with its real shadows, gloss and grain.

const placeVertex = `#version 300 es
layout(location = 0) in vec4 point;
out vec2 uv;
void main() {
  uv = point.zw;
  gl_Position = vec4(point.xy * 2.0 - 1.0, 0.0, 1.0);
}`;

const placeFragment = `#version 300 es
precision highp float;
uniform sampler2D artwork;
uniform float small;
in vec2 uv;
out vec4 colour;
void main() {
  vec4 ink = texture(artwork, uv);
  // A small print goes over what is there. Its edges were mixed with nothing, so take that out again.
  vec3 pure = ink.rgb / max(ink.a, 0.0001);
  pure = mix(pure / 12.92, pow((pure + 0.055) / 1.055, vec3(2.4)), step(0.04045, pure));
  colour = small > 0.5 ? vec4(pure * ink.a, ink.a) : vec4(ink.rgb, 1.0);
}`;

const photoVertex = `#version 300 es
uniform vec4 crop;
out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  uv = crop.xy + corner * crop.zw;
  gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
}`;

const photoFragment = `#version 300 es
precision highp float;
uniform sampler2D white, black, masks, wall, placed0, placed1, placed2, backdrop, outline;
uniform vec3 average, tint;
uniform vec4 spread;
uniform float wallOn, cutout, alone, shadow, exposure, folds, evenLight, pale;
in vec2 uv;
out vec4 colour;

void main() {
  vec3 mask = texture(masks, uv).rgb;
  float covered = mask.r + mask.g + mask.b;
  vec3 art = texture(placed0, uv).rgb * mask.r + texture(placed1, uv).rgb * mask.g + texture(placed2, uv).rgb * mask.b;
  // Away from the artwork, the difference between the renders is light bouncing off it.
  art = covered > 0.02 ? art / covered : average;
  vec3 dark = texture(black, uv).rgb;
  vec3 given = max(texture(white, uv).rgb - dark, 0.0);
  // Cloth is lighter and darker than its own average where it folds. This moves it closer or further away.
  float fold = clamp(given.g / max(covered, 0.02) / evenLight, 0.05, 2.0);
  // White cloth is nearly as light as a picture can be, which hides its folds. Like a photographer would,
  // give white a little less light and its folds more depth, and leave the colours of a print alone.
  float whiteness = pale * smoothstep(0.55, 0.85, dot(art, vec3(0.2126, 0.7152, 0.0722)));
  float depth = folds * (1.0 + 0.3 * whiteness);
  given *= mix(1.0, pow(fold, depth - 1.0) * (1.0 - 0.12 * whiteness), min(covered, 1.0));
  vec3 lit = dark + art * given;
  vec2 behind = texture(wall, uv).rg;
  if (cutout > 0.5) {
    // A daylight photo is brighter than the renders the grades were balanced for.
    lit *= exposure;
    // The renders end at the edge of the subject, and the rest of the picture is the backdrop.
    vec3 back = texture(backdrop, spread.xy + uv * spread.zw).rgb * pow(behind.g, 1.9 * shadow);
    lit += back * behind.r * mix(vec3(1.0), tint, wallOn) * (1.0 - alone);
  } else {
    lit *= mix(vec3(1.0), tint, behind.r * wallOn);
  }
  // Taken alone, the picture is see-through wherever there was wall. What is nearly nothing is noise in the mask.
  float there = alone > 0.5 ? 1.0 - behind.r : texture(outline, uv).r;
  float kept = clamp((there - 0.04) / 0.92, 0.0, 1.0);
  if (alone * cutout > 0.5) lit *= kept / max(there, 0.04);
  colour = vec4(lit, kept);
}`;

// Puts a board in front of another background, or of nothing at all. Along its outline a pixel is part board, part
// old background. This takes the old one out again, going by what is around it, so no sky is left on the edges.
const apartFragment = `#version 300 es
precision highp float;
uniform sampler2D light, backdrop, shade;
uniform vec2 size;
uniform vec3 daylight, tint;
uniform vec4 spread;
uniform float alone, shadow;
in vec2 uv;
out vec4 colour;

vec3 unmixed() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 last = ivec2(size) - 1;
  vec4 behind = vec4(0.0);
  for (int y = -3; y <= 3; y++)
    for (int x = -3; x <= 3; x++) {
      vec4 near = texelFetch(light, clamp(at + ivec2(x, y), ivec2(0), last), 0);
      if (near.a < 0.02) behind += vec4(near.rgb, 1.0) * exp(-0.3 * float(x * x + y * y));
    }
  vec3 old = behind.a > 0.0 ? behind.rgb / behind.a : vec3(0.0);
  vec4 subject = vec4(0.0);
  for (int y = -2; y <= 2; y++)
    for (int x = -2; x <= 2; x++) {
      vec4 near = texelFetch(light, clamp(at + ivec2(x, y), ivec2(0), last), 0);
      // Without any background near, the pixels count for as much as they are covered.
      vec3 own = behind.a > 0.0 ? near.rgb - (1.0 - near.a) * old : near.rgb * near.a;
      subject += vec4(own, near.a) * exp(-0.7 * float(x * x + y * y)) * near.a;
    }
  return max(subject.rgb / max(subject.a, 0.001), 0.0);
}

void main() {
  vec4 taken = texelFetch(light, ivec2(gl_FragCoord.xy), 0);
  float covered = taken.a > 0.995 ? 1.0 : taken.a < 0.005 ? 0.0 : taken.a;
  vec3 subject = (covered > 0.0 && covered < 1.0 ? unmixed() : taken.rgb) * daylight;
  vec3 back = texture(backdrop, spread.xy + uv * spread.zw).rgb * tint * pow(max(texture(shade, uv).r, 0.02), shadow);
  colour = alone > 0.5 ? vec4(subject * covered, covered) : vec4(mix(back, subject, covered), 1.0);
}`;

const gradeVertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  uv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

// The darkroom: glow, contrast, colour balance, edge falloff and grain.
const gradeFragment = `#version 300 es
precision highp float;
uniform sampler2D light;
uniform vec3 shadows, lights;
uniform vec2 size;
uniform float gain, contrast, saturation, glow, grain, edge, lift, warmth;
in vec2 uv;
out vec4 colour;

float noise(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Wide blurs come from the small copies of the picture, sampled around a ring to hide their pixels.
vec3 blur(float level) {
  vec2 step = exp2(level) / size;
  vec3 sum = textureLod(light, uv, level).rgb * 2.0;
  float turn = noise(gl_FragCoord.xy) * 6.2832;
  for (int i = 0; i < 12; i++) {
    float a = turn + float(i) * 2.39996;
    sum += textureLod(light, uv + vec2(cos(a), sin(a)) * step * sqrt(float(i + 1) / 6.0), level).rgb;
  }
  return sum / 14.0;
}

void main() {
  vec4 taken = texture(light, uv);
  if (taken.a < 0.002) {
    colour = vec4(0.0);
    return;
  }
  vec3 lit = taken.rgb / taken.a;
  float base = log2(max(size.x, size.y) / 2400.0);
  // Only what is brighter than paper white glows, and red spreads furthest, as in film.
  vec3 halo = max(blur(base + 4.0) - 0.42, 0.0) * 0.5 + max(blur(base + 6.0) - 0.36, 0.0) * vec3(0.62, 0.46, 0.36);
  lit += halo * glow;
  lit *= gain * vec3(1.0 + 0.16 * warmth, 1.0, 1.0 - 0.22 * warmth);
  vec2 off = (uv - 0.5) * 2.0;
  lit *= 1.0 - edge * smoothstep(0.35, 1.9, dot(off, off));

  // Contrast in stops around mid grey, so shadows deepen without crushing.
  float grey = max(dot(lit, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
  float bent = 0.18 * pow(grey / 0.18, contrast);
  lit *= mix(grey, bent, smoothstep(0.9, 0.18, grey)) / grey;

  grey = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  lit *= mix(shadows, lights, smoothstep(0.02, 0.62, grey));
  lit = max(mix(vec3(dot(lit, vec3(0.2126, 0.7152, 0.0722))), lit, saturation), 0.0);

  // Highlights roll off softly instead of clipping.
  vec3 over = max(lit - 0.68, 0.0);
  lit = min(lit, 0.68) + 0.32 * over / (over + 0.32);
  lit = lift + lit * (1.0 - lift);
  vec3 srgb = mix(lit * 12.92, 1.055 * pow(lit, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lit));
  vec2 speck = gl_FragCoord.xy * 1700.0 / max(size.x, size.y);
  float fleck = noise(floor(speck)) + noise(floor(speck * 1.7) + 91.0) - 1.0;
  float middle = dot(srgb, vec3(0.333));
  srgb += fleck * grain * (0.35 + 2.6 * middle * (1.0 - middle)) + (noise(gl_FragCoord.xy + 7.0) - 0.5) / 255.0;
  colour = vec4(srgb, taken.a);
}`;

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || "Shader error");
  const uniforms = new Proxy({}, { get: (known, name) => (known[name] ??= gl.getUniformLocation(made, name)) });
  return { made, uniforms };
}

const linear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

/** How much light the cloth gets on average, so its folds can be made softer or deeper around it. */
function evenLight({ white, masks }) {
  const [lit, cloth] = [white, masks].map((image) => {
    const ctx = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }).getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 96, 96);
    return ctx.getImageData(0, 0, 96, 96).data;
  });
  let sum = 0;
  let count = 0;
  for (let at = 0; at < lit.length; at += 4) {
    if (cloth[at] + cloth[at + 1] + cloth[at + 2] < 250) continue;
    sum += linear(lit[at + 1] / 255);
    count++;
  }
  return count ? sum / count : 1;
}

// A small print has empty room around it, so its edge is drawn softly and not cut off.
const roomy = 1.12;

const share = (value, from, to) => Math.min(Math.max((value - from) / (to - from), 0), 1);

/** How much a shirt needs its white calmed: 1 for white cloth in bright even light, 0 for coloured cloth or a photo with deep shadows. */
const paleness = ([red, green, blue], light) => share(0.2126 * red + 0.7152 * green + 0.0722 * blue, 0.55, 0.85) * share(light, 0.5, 0.8);

const linearHex = (hex) => [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255));

/**
 * Draws an artwork onto a sheet with the slot's shape, filling it or shown whole. On cloth
 * the sheet is the cloth's own colour, so see-through parts of the artwork stay unprinted.
 * Without `paper` the sheet itself is see-through.
 */
function sheet(image, ratio, fit, paper, cloth, long = 2048) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(ratio >= 1 ? long : long * ratio);
  canvas.height = Math.round(ratio >= 1 ? long / ratio : long);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (paper) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = "high";
  const iw = image.naturalWidth || image.width || 1000;
  const ih = image.naturalHeight || image.height || 1000;
  const pad = !paper ? 1 / roomy : fit === "all" && !cloth ? 0.86 : 1;
  const scale = Math[fit === "all" ? "min" : "max"](canvas.width / iw, canvas.height / ih) * pad;
  // Taller pages keep their top, where a website's header is.
  const top = fit === "fill" && ih / iw > canvas.height / canvas.width && ratio > 1.3;
  if (cloth) {
    // A thin unprinted edge, so the print never runs on past its own area.
    ctx.beginPath();
    ctx.rect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.clip();
  }
  ctx.drawImage(image, (canvas.width - iw * scale) / 2, top ? 0 : (canvas.height - ih * scale) / 2, iw * scale, ih * scale);
  if (cloth) return { canvas, average: paper && linearHex(paper) };
  const dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  dot.drawImage(canvas, 0, 0, 1, 1);
  const average = [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => linear(value / 255));
  return { canvas, average };
}

export function createPhotographer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  const place = program(gl, placeVertex, placeFragment);
  const photo = program(gl, photoVertex, photoFragment);
  const apart = program(gl, photoVertex, apartFragment);
  const grade = program(gl, gradeVertex, gradeFragment);
  const empty = gl.createVertexArray();
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  // Values above white need a deeper picture. Without one, the glow is lost but nothing else.
  const deep = Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  const sheetOf = () => ({ frame: gl.createFramebuffer(), picture: null, width: 0, height: 0 });
  const negative = sheetOf();
  const second = sheetOf();
  let kept = null;
  const hung = { image: undefined, picture: null };
  const outlined = { image: undefined, picture: null };
  const shaded = { image: undefined, picture: null };

  // Keeps one picture on the graphics card until another takes its place. Without one, everything is white.
  function keep(place, image) {
    if (place.image === image) return;
    gl.deleteTexture(place.picture);
    place.picture = texture(image ?? new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1), gl.RGBA8);
    place.image = image;
  }

  // The picture behind a cut-out scene, or a pale plain wall.
  function hang(image) {
    if (hung.image === image) return;
    gl.deleteTexture(hung.picture);
    hung.picture = texture(image ?? new ImageData(new Uint8ClampedArray([222, 219, 213, 255]), 1, 1), gl.SRGB8_ALPHA8);
    hung.image = image;
  }

  function exposeTo(film, width, height) {
    if (film.width === width && film.height === height) return;
    gl.deleteTexture(film.picture);
    film.picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, film.picture);
    const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, deep ? gl.RGBA16F : gl.SRGB8_ALPHA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, film.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, film.picture, 0);
    Object.assign(film, { width, height });
  }

  function texture(source, format, mips = true) {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    return made;
  }

  function shapeOf(grid) {
    const { vertices, indices } = buildMesh(grid);
    const shape = gl.createVertexArray();
    gl.bindVertexArray(shape);
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { shape, buffers, count: indices.length };
  }

  function load(view) {
    if (kept?.view === view) return kept;
    kept?.textures.forEach((item) => gl.deleteTexture(item));
    kept?.slots.forEach((slot) => {
      gl.deleteTexture(slot.placed);
      gl.deleteFramebuffer(slot.frame);
      gl.deleteVertexArray(slot.shape);
      slot.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
    });
    const { width, height } = view.meta;
    const slots = view.meta.slots.map((slot) => {
      const { shape, buffers, count } = shapeOf(slot);
      const placed = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, placed);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.SRGB8_ALPHA8, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, placed, 0);
      return { grid: slot, ratio: slot.ratio, shape, buffers, count, placed, frame, key: null, average: [1, 1, 1] };
    });
    const colours = [view.white, view.black].map((image) => texture(image, gl.SRGB8_ALPHA8));
    const plain = [view.masks, view.wall ?? new ImageData(1, 1)].map((image) => texture(image, gl.RGBA8));
    kept = { view, slots, textures: [...colours, ...plain], evenLight: view.meta.fabric ? evenLight(view) : 1 };
    return kept;
  }

  // Draws a small print over what is on the cloth already.
  function placeSmall(grid, { image, spot }) {
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const artwork = texture(sheet(image, 1, "all", null, true, 1024).canvas, gl.RGBA8);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    const { shape, buffers, count } = shapeOf(spotGrid(grid, { ...spot, w: spot.w * roomy }));
    gl.uniform1f(place.uniforms.small, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(shape);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND);
    gl.deleteTexture(artwork);
    gl.deleteVertexArray(shape);
    buffers.forEach((buffer) => gl.deleteBuffer(buffer));
  }

  function placeArtwork(slot, image, prints, fit, paper, stretch, { width, height, fabric }) {
    const asked = [image, fit, paper, stretch, ...prints.flatMap((print) => [print.image, ...Object.values(print.spot)])];
    if (slot.key?.length === asked.length && asked.every((part, at) => part === slot.key[at])) return;
    const { canvas: drawn, average } = sheet(image, slot.ratio * stretch, fit, paper, fabric);
    const artwork = texture(drawn, gl.SRGB8_ALPHA8);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.useProgram(place.made);
    gl.bindFramebuffer(gl.FRAMEBUFFER, slot.frame);
    gl.viewport(0, 0, width, height);
    gl.clearColor(...average, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(place.uniforms.small, 0);
    gl.bindVertexArray(slot.shape);
    gl.drawElements(gl.TRIANGLES, slot.count, gl.UNSIGNED_INT, 0);
    for (const print of prints) placeSmall(slot.grid, print);
    gl.deleteTexture(artwork);
    gl.bindTexture(gl.TEXTURE_2D, slot.placed);
    gl.generateMipmap(gl.TEXTURE_2D);
    Object.assign(slot, { key: asked, average });
  }

  let raiser = null;
  /**
   * Takes the picture of a logo that stands off a wall, as raise.js draws it. The returned canvas is reused too.
   *
   * @param {object} view the wall, its light and its camera, from `openWall`
   * @param {{width: number, height: number, logo: object, finish: string, surface: object, scale: number, depth: number,
   *   wall: string | null, shadow: number, turned: number, stretched: number, alone: boolean, passes: number, look: string, brightness: number,
   *   warmth: number}} options `logo` is from `outlineOf`, `surface` from `openFinish`, `scale` and `depth` are 1 as it usually hangs,
   *   and more `passes` make a smoother picture.
   */
  function raise(view, { width, height, wall, look, brightness, warmth, ...options }) {
    raiser ??= createRaiser(gl, { program, texture, exposeTo });
    canvas.width = width;
    canvas.height = height;
    const [wide, tall] = view.lens.reach;
    raiser(negative, view, { ...options, width, height, crop: centreCrop(wide * 1000, tall * 1000, width / height), tint: wall ? linearHex(wall) : [1, 1, 1], deepFilm: deep });
    return develop(negative, { width, height, look, brightness, warmth });
  }

  /**
   * Takes the picture. The returned canvas is reused, so copy or save it before the next call.
   *
   * @param {object} view the loaded renders and `meta` of one scene
   *   On a scene made of cloth, `paper` is the colour of the cloth.
   * @param {{width: number, height: number, images: CanvasImageSource[], fit: "fill" | "all",
   *   paper: string, wall: string | null, backdrop?: {image: TexImageSource | null, shadow: boolean,
   *   fixed?: boolean}, look: string, brightness: number, warmth: number, folds?: number,
   *   shadow?: number, stretch?: number, prints?: {image: CanvasImageSource, spot: object}[]}} options `folds` and `shadow` are 1 as photographed, and 0 for none.
   *   `stretch` makes the picture that much wider, as `shapeOf` in scenes.js says.
   *   `prints` are the small ones on the front of a shirt, each with its `spot` for `spotGrid`.
   *   `outline` is the scene's own, from `openOutline`. With it the `backdrop` goes behind a board that was not
   *   cut out, lit by its `light` and with the board's `shade` on it. Without a `backdrop` there is nothing behind it.
   *   `alone` leaves out what is behind any other subject that stands in front of a wall.
   */
  function take(view, { width, height, images, fit, paper, wall, backdrop, look, brightness, warmth, folds = 1, shadow = 1, prints = [], stretch = 1, outline = null, alone = false }) {
    const { slots, textures, evenLight } = load(view);
    // The wall mask of a photo says where its subject ends. A board has an outline for that instead.
    const masked = alone && !outline;
    const parted = Boolean(outline) || (masked && !view.meta.cutout);
    gl.activeTexture(gl.TEXTURE0);
    slots.forEach((slot, index) => placeArtwork(slot, images[index % images.length], index ? [] : prints, fit, paper, stretch, view.meta));

    canvas.width = width;
    canvas.height = height;
    exposeTo(negative, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, negative.frame);
    gl.viewport(0, 0, width, height);
    gl.useProgram(photo.made);
    gl.bindVertexArray(empty);
    const u = photo.uniforms;
    if (view.meta.cutout || parted) hang(backdrop?.image ?? null);
    keep(outlined, outline);
    const placed = [0, 1, 2].map((index) => (slots[index] ?? slots[0]).placed);
    ["white", "black", "masks", "wall", "placed0", "placed1", "placed2"].forEach((name, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, [...textures, ...placed][unit]);
      gl.uniform1i(u[name], unit);
    });
    // A little wider than it was rendered, when a board of any size asks for that. Its artwork is drawn for the
    // wider board, so the two cancel out and nothing in the artwork is stretched.
    const crop = centreCrop(view.meta.width, view.meta.height, width / height / stretch);
    gl.uniform4f(u.crop, crop.x, crop.y, crop.w, crop.h);
    gl.uniform3f(u.average, ...[0, 1, 2].map((c) => slots.reduce((sum, slot) => sum + slot.average[c], 0) / slots.length));
    // A backdrop fills the finished picture. One that belongs to the photo stays where it was.
    const picture = backdrop?.image;
    let spread = [0, 0, 1, 1];
    if (picture && !backdrop.fixed) {
      const from = centreCrop(picture.naturalWidth || picture.width, picture.naturalHeight || picture.height, width / height);
      spread = [from.x - (crop.x / crop.w) * from.w, from.y - (crop.y / crop.h) * from.h, from.w / crop.w, from.h / crop.h];
    }
    // A room is bigger than what the camera sees of it, unless the board is as wide as they come.
    if (backdrop?.zoom) spread = [0.5 - backdrop.zoom / 2, 0.5 - backdrop.zoom / 2, backdrop.zoom, backdrop.zoom];
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, view.meta.cutout ? hung.picture : textures[0]);
    gl.uniform1i(u.backdrop, 7);
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D, outlined.picture);
    gl.uniform1i(u.outline, 8);
    gl.uniform4f(u.spread, ...spread);
    gl.uniform1f(u.cutout, view.meta.cutout ? 1 : 0);
    gl.uniform1f(u.exposure, view.meta.exposure ?? 1);
    gl.uniform1f(u.shadow, backdrop?.shadow ? shadow : 0);
    gl.uniform1f(u.folds, view.meta.fabric ? folds : 1);
    gl.uniform1f(u.evenLight, evenLight);
    gl.uniform1f(u.pale, view.meta.fabric ? paleness(linearHex(paper), evenLight) : 0);
    const tint = wall ? linearHex(wall) : [1, 1, 1];
    gl.uniform3f(u.tint, ...tint);
    gl.uniform1f(u.wallOn, wall && view.wall && !parted ? 1 : 0);
    gl.uniform1f(u.alone, masked ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (parted) {
      exposeTo(second, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, second.frame);
      keep(shaded, backdrop?.shade ?? null);
      gl.useProgram(apart.made);
      const a = apart.uniforms;
      [["light", negative.picture], ["backdrop", hung.picture], ["shade", shaded.picture]].forEach(([name, item], unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, item);
        gl.uniform1i(a[name], unit);
      });
      gl.uniform2f(a.size, width, height);
      gl.uniform4f(a.crop, crop.x, crop.y, crop.w, crop.h);
      gl.uniform4f(a.spread, ...spread);
      gl.uniform3f(a.daylight, ...(backdrop?.light ?? [1, 1, 1]));
      // Photos of the sky are brighter than the renders the grades were balanced for.
      gl.uniform3f(a.tint, ...tint.map((value) => value * (backdrop?.dim ?? 1)));
      gl.uniform1f(a.shadow, shadow);
      gl.uniform1f(a.alone, backdrop ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return develop(parted ? second : negative, { width, height, look, brightness, warmth });
  }

  // Turns the light that was caught into the finished picture.
  function develop(film, { width, height, look, brightness, warmth }) {
    gl.bindVertexArray(empty);
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, film.picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(grade.made);
    const { gain, contrast, shadows, lights, colour, glow, grain, edge, lift = 0 } = looks[look];
    const g = grade.uniforms;
    gl.uniform1i(g.light, 0);
    gl.uniform2f(g.size, width, height);
    gl.uniform3f(g.shadows, ...shadows);
    gl.uniform3f(g.lights, ...lights);
    const dials = { gain: gain * 2 ** brightness, contrast, saturation: colour, glow, grain, edge, lift, warmth };
    for (const [name, value] of Object.entries(dials)) gl.uniform1f(g[name], value);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    if (gl.isContextLost()) throw new Error("The graphics card stopped responding");
    return canvas;
  }

  return { take, raise, canvas };
}
