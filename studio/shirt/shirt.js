import { createPicker } from "../colour.js";
import { createPanels } from "../panels.js";
import { createTheme } from "../theme.js";
import { clamp, facing, fitWithin, limits, measure, onCloth, onPicture, presetFor, pull, settle, sideShown, tidyAngle } from "./place.js";

const $ = (selector) => document.querySelector(selector);
const view = $("#view");
const canvas = $("#shirt");
const stage = $(".stage");
const status = $("#status");
const files = $("#files");
const panel = $("#panel");
const dials = { size: $("#size-dial"), turn: $("#turn-dial") };
const still = matchMedia("(prefers-reduced-motion: reduce)");
// Each sample, and the shirt colour it was drawn for.
const samples = { Sun: ["tee-sun", "#f4f2ed"], Fish: ["tee-fish", "#1b1b1d"], Radio: ["tee-radio", "#2f5547"] };
const backdrops = { dark: ["#2a2e32", "#08090a"], light: ["#ffffff", "#d3d7d9"] };
const clipLength = 6000;

createTheme();
const picker = createPicker($("#picker"), "#7d6bb0");

let cloth = null;
let pictures = [];
let chosen = null;
let onlySample = false;
let busy = false;
let colourPicked = false;
const camera = { yaw: 0, pitch: 4, zoom: 1, panX: 0, panY: 0 };

// ---------------------------------------------------------------- drawing, only when something changes
let waiting = 0;
let goal = null;
let drift = 0;
let spinning = false;
let before = 0;

function refresh() {
  if (cloth && !busy) waiting ||= requestAnimationFrame(frame);
}

function frame(now) {
  waiting = 0;
  if (busy) return;
  // After a pause the first step is a normal one, not a jump.
  const step = before && now - before < 100 ? now - before : 16;
  let moving = false;
  if (goal) {
    const share = still.matches ? 1 : 1 - Math.exp(-step / 110);
    const left = tidyAngle(goal.yaw - camera.yaw);
    camera.yaw += left * share;
    for (const part of ["pitch", "zoom", "panX", "panY"]) camera[part] += (goal[part] - camera[part]) * share;
    if (Math.abs(left) < 0.05 && Math.abs(goal.zoom - camera.zoom) < 0.002) {
      Object.assign(camera, goal);
      goal = null;
    } else moving = true;
  } else if (spinning) {
    camera.yaw += (step * 360) / 9000;
    moving = true;
  } else if (Math.abs(drift) > 0.004) {
    camera.yaw += drift * step;
    drift *= Math.exp(-step / 260);
    moving = true;
  }
  camera.yaw = tidyAngle(camera.yaw);
  cloth.look(camera);
  cloth.print(pictures, chosen);
  cloth.draw();
  showGrips();
  before = moving ? now : 0;
  if (moving) refresh();
}

function fit() {
  if (!cloth || busy) return;
  const { clientWidth, clientHeight } = view;
  if (!clientWidth || !clientHeight) return;
  const sharp = Math.min(devicePixelRatio || 1, 2);
  cloth.resize(Math.round(clientWidth * sharp), Math.round(clientHeight * sharp));
  refresh();
}

function turnTo(yaw) {
  drift = 0;
  spin(false);
  goal = { yaw, pitch: 4, zoom: 1, panX: 0, panY: 0 };
  refresh();
}

function spin(on) {
  spinning = on;
  $("#spin").setAttribute("aria-pressed", on);
  if (on) goal = null;
  refresh();
}

// ---------------------------------------------------------------- pictures
async function open(address, title) {
  const image = new Image();
  image.src = address;
  await image.decode();
  const vector = /\.svg$/i.test(title);
  // An SVG can lack a size of its own, and is sharp at any size.
  const [width, height] = [image.naturalWidth || 1024, image.naturalHeight || 1024];
  const most = Math.min(2048, cloth.widest);
  const grown = vector ? most / Math.max(width, height) : 1;
  const size = fitWithin(width * grown, height * grown, most);
  const sheet = Object.assign(document.createElement("canvas"), size);
  const pen = sheet.getContext("2d", { willReadFrequently: true });
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, 0, 0, size.width, size.height);
  // A small copy says which parts are see-through, and is the picture's thumbnail.
  const thumb = Object.assign(document.createElement("canvas"), fitWithin(size.width, size.height, 160));
  const small = thumb.getContext("2d", { willReadFrequently: true });
  small.imageSmoothingQuality = "high";
  small.drawImage(sheet, 0, 0, thumb.width, thumb.height);
  return {
    title,
    texture: cloth.load(sheet),
    shape: width / height,
    thumb: thumb.toDataURL(),
    small: { width: thumb.width, height: thumb.height, data: small.getImageData(0, 0, thumb.width, thumb.height).data },
    pixels: Math.max(width, height),
    vector,
  };
}

/** Puts a picture on the side of the shirt in view. More than one are set a little apart. */
function lay(picture) {
  const part = sideShown(goal?.yaw ?? camera.yaw);
  Object.assign(picture, presetFor(part, picture.shape, cloth.shirt));
  const taken = () => pictures.some((other) => other !== picture && other.area === picture.area && Math.hypot(other.x - picture.x, other.y - picture.y) < 0.015);
  while (taken()) {
    picture.x += 0.025;
    picture.y -= 0.025;
  }
  pictures.push(picture);
  chosen = picture;
}

async function add(list) {
  if (!cloth || busy || !list.length) return;
  const room = 8 - (onlySample ? 0 : pictures.length);
  if (!room) return say("You can use up to 8 pictures. Remove one first.");
  const taken = [...list].slice(0, room);
  say(taken.length > 1 ? "Opening your pictures…" : "Opening your picture…");
  let good = 0;
  for (const file of taken) {
    const address = URL.createObjectURL(file);
    try {
      const picture = await open(address, file.type === "image/svg+xml" && !/\.svg$/i.test(file.name) ? `${file.name}.svg` : file.name || "Picture");
      if (onlySample) clear();
      lay(picture);
      good++;
    } catch {
      // Counted below.
    } finally {
      URL.revokeObjectURL(address);
    }
  }
  const failed = taken.length - good;
  const extra = list.length - taken.length;
  update();
  say(
    [
      good && "Drag the picture to move it. Drag anywhere else to turn the shirt.",
      failed && `${failed} could not be opened. Try JPG, PNG, WebP or SVG.`,
      extra && `${extra} left out, because the limit is 8.`,
    ]
      .filter(Boolean)
      .join(" "),
  );
}

function clear() {
  for (const { texture } of pictures) texture.dispose();
  pictures = [];
  onlySample = false;
}

function remove(picture) {
  pictures = pictures.filter((other) => other !== picture);
  // A copy shares its picture with the first one.
  if (!pictures.some(({ texture }) => texture === picture.texture)) picture.texture.dispose();
  if (chosen === picture) chosen = null;
  if (!pictures.length) onlySample = false;
  update();
}

async function addSample(title, first = false) {
  if (pictures.length >= 8 && !onlySample) return say("You can use up to 8 pictures. Remove one first.");
  try {
    const picture = await open(`../samples/${samples[title][0]}.webp`, title);
    if (onlySample) clear();
    lay(picture);
    if (first) {
      chosen = null;
      onlySample = true;
    } else if (!colourPicked) {
      panel.elements.colour.value = samples[title][1];
      dress();
    }
    update();
  } catch {
    if (!first) say("The sample could not be loaded. Check your connection and try again.");
  }
}

const say = (words) => (status.textContent = words);

// ---------------------------------------------------------------- the settings
function showThumbs() {
  $("#thumbs").replaceChildren(
    ...pictures.map((picture) => {
      const item = document.createElement("li");
      const pick = Object.assign(document.createElement("button"), { type: "button", className: "pick" });
      pick.setAttribute("aria-label", `Choose ${picture.title}`);
      pick.setAttribute("aria-pressed", picture === chosen);
      pick.append(Object.assign(new Image(), { src: picture.thumb, alt: "" }));
      pick.addEventListener("click", () => {
        choose(picture);
        // Turn the shirt to show it: a quarter turn for every quarter of the way round.
        if (!cloth.find(picture)?.shown) turnTo(picture.area === "body" ? tidyAngle((-90 * picture.x) / cloth.shirt.side) : facing[picture.area]);
        $('#thumbs .pick[aria-pressed="true"]')?.focus();
      });
      const drop = Object.assign(document.createElement("button"), { type: "button", className: "remove", textContent: "Remove" });
      drop.setAttribute("aria-label", `Remove ${picture.title}`);
      drop.addEventListener("click", () => {
        remove(picture);
        ($("#thumbs .remove") ?? files).focus();
      });
      item.append(pick, Object.assign(document.createElement("small"), { textContent: note(picture) }), drop);
      return item;
    }),
  );
  $("#hint").textContent = onlySample || !pictures.length ? "JPG, PNG, WebP or SVG. A see-through PNG looks best. Or try a sample:" : "The last picture is on top.";
  $("#samples").hidden = !(onlySample || !pictures.length);
}

/** Warns when a picture is stretched past about 75 dots per inch. */
function note({ vector, pixels, size, title }) {
  if (vector) return "SVG, always sharp";
  return pixels / (size / 0.0254) < 75 ? "Small, may look soft" : title.length > 22 ? `${title.slice(0, 20)}…` : title;
}

function showDials() {
  $("#placing").hidden = !chosen;
  $("#unpicked").hidden = Boolean(chosen);
  $("#unpicked").textContent = pictures.length ? "Choose a picture to place it." : "Add a picture first.";
  if (!chosen) return;
  $("#spill").checked = chosen.spill;
  $("#spill").parentElement.hidden = chosen.area !== "body";
  dials.size.value = chosen.size * 100;
  dials.turn.value = chosen.turn;
  dials.size.nextElementSibling.textContent = `${Math.round(chosen.size * 100)} cm`;
  dials.turn.nextElementSibling.textContent = `${Math.round(chosen.turn)}°`.replace("-", "−");
  for (const dial of Object.values(dials)) dial.style.setProperty("--to", `${((dial.value - dial.min) / (dial.max - dial.min)) * 100}%`);
  const from = dials.turn.value < 0;
  dials.turn.style.setProperty("--from", from ? dials.turn.style.getPropertyValue("--to") : "50%");
  if (from) dials.turn.style.setProperty("--to", "50%");
}

function update() {
  showThumbs();
  showDials();
  refresh();
}

function choose(picture) {
  if (chosen === picture) return;
  chosen = picture;
  update();
}

/** Changes the chosen picture. The list is redrawn only when its notes may change. */
function change(values) {
  if (!chosen) return;
  Object.assign(chosen, values);
  chosen.size = clamp(chosen.size, limits.least, limits.most);
  showDials();
  refresh();
}

const shirtColour = () => (panel.elements.colour.value === "custom" ? picker.hex : panel.elements.colour.value);
const backdrop = () => panel.elements.backdrop.value;
function dress() {
  cloth?.colour(shirtColour());
  view.dataset.backdrop = backdrop();
  const [near, far] = backdrops[backdrop()] ?? [];
  view.style.background = near ? `radial-gradient(circle farthest-corner at 50% 45%, ${near}, ${far})` : "";
  refresh();
}

// ---------------------------------------------------------------- dragging on the shirt
const toView = (event) => {
  const box = view.getBoundingClientRect();
  return { x: ((event.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((event.clientY - box.top) / box.height) * 2 };
};
const onScreen = (at) => ({ x: ((at.x + 1) / 2) * view.clientWidth, y: ((1 - at.y) / 2) * view.clientHeight });
const round = () => cloth.shirt.side * 4;

/** The place on the cloth that counts for a picture: the body and sleeves are measured separately. */
function placeOn(hit, area) {
  if (!hit?.printable) return null;
  if (area === "body") return hit.body;
  return hit.sleeve?.area === area ? hit.sleeve : null;
}

/** The picture under a point, topmost first. See-through parts count only when nothing solid is there. */
function pictureAt(hit) {
  let loose = null;
  for (const picture of [...pictures].reverse()) {
    const at = placeOn(hit, picture.area);
    if (!at || (hit.sleeve && picture.area === "body" && !picture.spill)) continue;
    const place = onPicture(picture, at, ...(picture.area === "body" ? [round(), hit.middle] : []));
    if (place.x < 0 || place.x > 1 || place.y < 0 || place.y > 1) continue;
    const { width, height, data } = picture.small;
    const column = Math.min(width - 1, Math.floor(place.x * width));
    const row = Math.min(height - 1, Math.floor(place.y * height));
    if (picture === chosen || data[(row * width + column) * 4 + 3] > 20) return picture;
    loose ??= picture;
  }
  return loose;
}

const fingers = new Map();
let hold = null;

/** Starts again from where the fingers are now, so adding or lifting one never makes anything jump. */
function take() {
  const points = [...fingers.values()];
  hold.from = points.map((point) => ({ ...point }));
  hold.camera = { ...camera };
  if (hold.picture) {
    const { x, y, size, turn } = hold.picture;
    Object.assign(hold, { size, turn, grabbed: { x, y }, start: placeOn(cloth.hit(...between(points)), hold.picture.area) });
  }
}
const between = (points) => {
  const middle = points.reduce((sum, p) => ({ x: sum.x + p.view.x / points.length, y: sum.y + p.view.y / points.length }), { x: 0, y: 0 });
  return [middle.x, middle.y];
};

view.addEventListener("pointerdown", (event) => {
  if (!cloth || busy || event.button || event.target.closest(".grip") || fingers.size > 1) return;
  view.setPointerCapture(event.pointerId);
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, view: toView(event) });
  goal = null;
  drift = 0;
  if (fingers.size === 1) {
    const { x, y } = toView(event);
    const picture = pictureAt(cloth.hit(x, y));
    hold = { picture, moved: false, last: event.timeStamp };
    if (picture) {
      spin(false);
      choose(picture);
    }
    view.classList.toggle("turning", !picture);
  }
  take();
});

view.addEventListener("pointermove", (event) => {
  if (!cloth || busy) return;
  const finger = fingers.get(event.pointerId);
  if (!finger) {
    if (event.pointerType === "mouse" && !fingers.size && event.target === canvas) {
      const { x, y } = toView(event);
      view.classList.toggle("over", Boolean(pictureAt(cloth.hit(x, y))));
    }
    return;
  }
  const past = { ...finger };
  Object.assign(finger, { x: event.clientX, y: event.clientY, view: toView(event) });
  const points = [...fingers.values()];
  const [first] = hold.from;
  if (!hold.moved && Math.hypot(points[0].x - first.x, points[0].y - first.y) < 4 && points.length === 1) return;
  hold.moved = true;

  if (hold.picture) {
    if (hold.picture !== chosen) return;
    const at = placeOn(cloth.hit(...between(points)), hold.picture.area);
    // Off the shirt there is no cloth to follow, so the picture waits at the edge.
    const values = {};
    if (at && hold.start) Object.assign(values, { x: tidyPlace(hold.grabbed.x + at.x - hold.start.x), y: hold.grabbed.y + at.y - hold.start.y });
    else if (at) Object.assign(hold, { start: at, grabbed: { x: hold.picture.x, y: hold.picture.y } });
    if (points.length === 2) {
      const { scale, turn } = pull(hold.from[1], hold.from[0], { x: hold.from[1].x + points[0].x - points[1].x, y: hold.from[1].y + points[0].y - points[1].y });
      Object.assign(values, { size: hold.size * scale, turn: settle(hold.turn + turn) });
    }
    change(values);
  } else if (points.length === 2) {
    const spread = (list) => Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
    zoomAt(hold.camera.zoom * (spread(points) / Math.max(1, spread(hold.from))), ...between(points));
  } else {
    // The width of the picture is a little over half a turn.
    const degrees = 220 / Math.min(view.clientWidth, view.clientHeight * 1.1);
    camera.yaw = hold.camera.yaw + (finger.x - first.x) * degrees;
    camera.pitch = clamp(hold.camera.pitch + (finger.y - first.y) * degrees * 0.5, -28, 38);
    const time = Math.max(1, event.timeStamp - hold.last);
    drift = drift * 0.6 + ((finger.x - past.x) / time) * degrees * 0.4;
    hold.last = event.timeStamp;
  }
  refresh();
});

function release(event) {
  if (!fingers.delete(event.pointerId) || !hold) return;
  if (fingers.size) return take();
  const { picture, moved, last } = hold;
  hold = null;
  view.classList.remove("turning");
  if (!picture) {
    if (!moved && event.type === "pointerup") choose(null);
    if (still.matches || !moved || event.timeStamp - last > 60) drift = 0;
    drift = clamp(drift, -0.9, 0.9);
  } else if (moved) showThumbs();
  refresh();
}
view.addEventListener("pointerup", release);
view.addEventListener("pointercancel", release);

/** Keeps the place round the body between nothing and one full turn. */
const tidyPlace = (x) => (chosen.area === "body" ? ((x % round()) + round()) % round() : x);

/** Zooms, keeping the point under the pointer where it is. */
function zoomAt(zoom, x, y) {
  const height = () => view.clientHeight / cloth.pixelsPerMetre(view.clientHeight) / 2;
  const wide = view.clientWidth / view.clientHeight;
  const old = height();
  camera.zoom = clamp(zoom, 1, 6);
  cloth.look(camera);
  const gone = old - height();
  const room = 0.42 * (1 - 1 / camera.zoom);
  camera.panX = clamp(camera.panX + x * gone * wide, -room, room);
  camera.panY = clamp(camera.panY + y * gone, -room, room);
  refresh();
}
view.addEventListener(
  "wheel",
  (event) => {
    if (!cloth || busy) return;
    event.preventDefault();
    goal = null;
    const { x, y } = toView(event);
    zoomAt(camera.zoom * Math.exp(-clamp(event.deltaY, -120, 120) * 0.002), x, y);
  },
  { passive: false },
);

// ---------------------------------------------------------------- the two dots on the chosen picture
/** The corner of a picture, or the nearest part of it that is on the shirt and in view. */
function corner(picture, place) {
  for (let share = 1; share > 0.15; share -= 0.07) {
    const point = onCloth(picture, { x: 0.5 + (place.x - 0.5) * share, y: 0.5 + (place.y - 0.5) * share });
    const at = cloth.find(picture, point);
    if (at?.shown) return onScreen(at);
  }
  return null;
}
function showGrips() {
  for (const [grip, place] of [[$("#handle"), { x: 1, y: 1 }], [$("#discard"), { x: 1, y: 0 }]]) {
    const at = chosen && !spinning ? corner(chosen, place) : null;
    grip.hidden = !at;
    if (at) grip.style.transform = `translate(${clamp(at.x, 16, view.clientWidth - 16)}px, ${clamp(at.y, 16, view.clientHeight - 16)}px)`;
  }
}
$("#handle").addEventListener("pointerdown", (event) => {
  if (event.button || busy || !chosen) return;
  event.preventDefault();
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  goal = null;
  drift = 0;
  const box = view.getBoundingClientRect();
  const centre = cloth.find(chosen);
  const middle = centre ? onScreen(centre) : { x: box.width / 2, y: box.height / 2 };
  const from = { x: event.clientX - box.left, y: event.clientY - box.top };
  const { size, turn } = chosen;
  const move = ({ clientX, clientY }) => {
    const pulled = pull(middle, from, { x: clientX - box.left, y: clientY - box.top });
    change({ size: size * pulled.scale, turn: settle(turn + pulled.turn) });
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener(
    "lostpointercapture",
    () => {
      handle.removeEventListener("pointermove", move);
      showThumbs();
    },
    { once: true },
  );
});
$("#discard").addEventListener("click", () => {
  if (chosen) remove(chosen);
  view.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- keyboard
view.addEventListener("keydown", (event) => {
  if (!cloth || busy || event.ctrlKey || event.metaKey || event.altKey) return;
  const far = event.shiftKey ? 5 : 1;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
  if (arrows && chosen) change({ x: tidyPlace(chosen.x + arrows[0] * 0.005 * far), y: clamp(chosen.y + arrows[1] * 0.005 * far, -1, 0.2) });
  else if (arrows) {
    goal = null;
    camera.yaw += arrows[0] * 6 * far;
    camera.pitch = clamp(camera.pitch - arrows[1] * 4, -28, 38);
  } else if (chosen && ["+", "=", "-", "_"].includes(event.key)) change({ size: chosen.size * ("+=".includes(event.key) ? 1.04 : 1 / 1.04) });
  else if (chosen && [",", ".", "<", ">"].includes(event.key)) change({ turn: tidyAngle(chosen.turn + (",<".includes(event.key) ? -1 : 1) * (event.shiftKey ? 15 : 1)) });
  else if (chosen && ["Delete", "Backspace"].includes(event.key)) remove(chosen);
  else if (chosen && event.key === "Escape") choose(null);
  else if (pictures.length && ["PageDown", "PageUp"].includes(event.key)) {
    const step = event.key === "PageDown" ? 1 : -1;
    choose(pictures[(pictures.indexOf(chosen) + step + pictures.length + (chosen || step > 0 ? 0 : 1)) % pictures.length]);
    say(`${chosen.title} chosen.`);
  } else return;
  event.preventDefault();
  refresh();
});

// ---------------------------------------------------------------- saving
const size = () => $("#size").value.split("x").map(Number);

/** Paints a backdrop as the page shows it: light in the middle, darker towards the corners. */
function paint(pen, width, height, [near, far]) {
  const middle = [width / 2, height * 0.45];
  const wash = pen.createRadialGradient(...middle, 0, ...middle, Math.hypot(width / 2, height * 0.55));
  wash.addColorStop(0, near);
  wash.addColorStop(1, far);
  pen.fillStyle = wash;
  pen.fillRect(0, 0, width, height);
}

function shoot(yaw) {
  cloth.look({ ...camera, yaw });
  cloth.print(pictures);
  cloth.draw();
}

function keep(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

let clip = null;
/** Recording takes longer than a browser remembers a tap, so it may question or refuse the download. A link saves the clip by hand. */
function offerClip() {
  const link = Object.assign(document.createElement("a"), { href: clip.address, download: clip.name, textContent: "Save it again" });
  status.append(" ", link);
}

async function savePicture() {
  const [width, height] = size();
  const sheet = Object.assign(document.createElement("canvas"), { width, height });
  const pen = sheet.getContext("2d");
  const behind = backdrops[backdrop()];
  if (behind) paint(pen, width, height, behind);
  cloth.resize(width, height);
  shoot(camera.yaw);
  pen.drawImage(canvas, 0, 0, width, height);
  const blob = await new Promise((done) => sheet.toBlob(done, "image/png"));
  if (!blob) throw new Error("no picture");
  keep(blob, `t-shirt-${width}x${height}.png`);
  return "Downloaded as PNG.";
}

/** Saves one full turn. MP4 where the browser can make it, because more apps open it; otherwise WebM. */
async function saveClip() {
  const types = ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].filter((kind) => globalThis.MediaRecorder?.isTypeSupported(kind));
  if (!types.length || !canvas.captureStream) return "This browser cannot record clips. A PNG works, or try a current version of Chrome, Edge, Firefox or Safari.";
  const [fullWidth, fullHeight] = size();
  const scale = Math.min(1, 1080 / Math.min(fullWidth, fullHeight));
  const [width, height] = [fullWidth, fullHeight].map((edge) => Math.round((edge * scale) / 2) * 2);
  // The 3D canvas itself is recorded, backdrop and all. Copying every frame elsewhere first makes clips jerky.
  const wash = Object.assign(document.createElement("canvas"), { width: width / 2, height: height / 2 });
  paint(wash.getContext("2d"), wash.width, wash.height, backdrops[backdrop()] ?? backdrops.dark);
  cloth.resize(width, height);
  cloth.behind(wash);
  try {
    for (const type of types) {
      const answer = await record(type, width, height);
      if (answer) return answer;
    }
  } finally {
    cloth.behind(null);
  }
  throw new Error("nothing was recorded");
}

/** Records one full turn with one kind of video. Returns null when the browser made an empty file. */
async function record(type, width, height) {
  const { yaw } = camera;
  shoot(yaw);
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9_000_000 });
  const parts = [];
  recorder.addEventListener("dataavailable", ({ data }) => data.size && parts.push(data));
  const finished = new Promise((done, fail) => {
    recorder.addEventListener("stop", done, { once: true });
    recorder.addEventListener("error", fail, { once: true });
  });
  // A failure is reported when it is waited for below.
  finished.catch(() => {});
  recorder.start();
  const hidden = await new Promise((done) => {
    const start = performance.now();
    let told = 0;
    const away = () => document.hidden && end(true);
    const end = (left) => (document.removeEventListener("visibilitychange", away), done(left));
    document.addEventListener("visibilitychange", away);
    away();
    const next = () => {
      if (document.hidden) return;
      const share = Math.min(1, (performance.now() - start) / clipLength);
      shoot(yaw + share * 360);
      if (Math.floor(share * 4) > told) say(`Recording one full turn… ${(told = Math.floor(share * 4)) * 25}%`);
      if (share < 1) requestAnimationFrame(next);
      else end(false);
    };
    requestAnimationFrame(next);
  });
  if (recorder.state !== "inactive") recorder.stop();
  await finished;
  for (const track of stream.getTracks()) track.stop();
  if (hidden) return "The clip stopped because this page was hidden. Keep it open for six seconds and try again.";
  if (parts.reduce((sum, part) => sum + part.size, 0) < 5000) return null;
  const kind = type.includes("mp4") ? "mp4" : "webm";
  const film = new Blob(parts, { type: type.split(";")[0] });
  if (clip) URL.revokeObjectURL(clip.address);
  clip = { address: URL.createObjectURL(film), name: `t-shirt-turning-${width}x${height}.${kind}`, fresh: true };
  keep(film, clip.name);
  return `Your clip is ready as ${kind === "mp4" ? "MP4" : "WebM"}, ${width} × ${height}.${backdrop() === "none" ? " Clips cannot be see-through, so the backdrop is dark." : ""}`;
}

async function download() {
  if (!cloth || busy) return;
  const button = $("#download");
  const turning = panel.elements.format.value === "clip";
  spin(false);
  goal = null;
  drift = 0;
  busy = true;
  button.disabled = true;
  for (const grip of document.querySelectorAll(".grip")) grip.hidden = true;
  say(turning ? "Recording one full turn…" : "Making your picture…");
  try {
    say(await (turning ? saveClip() : savePicture()));
    if (clip?.fresh) offerClip();
  } catch {
    say(turning ? "The clip could not be made. Try again, or save a PNG." : "The picture could not be made. Try a smaller size.");
  } finally {
    if (clip) clip.fresh = false;
    busy = false;
    button.disabled = false;
    fit();
    button.focus();
  }
}

// ---------------------------------------------------------------- putting it together
$("#samples").append(
  ...Object.entries(samples).map(([title, [file]]) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "sample" });
    button.setAttribute("aria-label", `Use the ${title.toLowerCase()} sample`);
    button.append(Object.assign(new Image(), { src: `../samples/${file}.webp`, alt: "" }));
    button.addEventListener("click", () => void addSample(title));
    return button;
  }),
);
for (const button of document.querySelectorAll("[data-face]")) button.addEventListener("click", () => cloth && !busy && turnTo(facing[button.dataset.face]));
$("#spin").addEventListener("click", () => cloth && !busy && spin(!spinning));
for (const button of document.querySelectorAll("[data-part]"))
  button.addEventListener("click", () => {
    const { part } = button.dataset;
    change(presetFor(part, chosen.shape, cloth.shirt));
    showThumbs();
    turnTo(facing[part]);
  });
dials.size.addEventListener("input", () => change({ size: dials.size.value / 100 }));
dials.turn.addEventListener("input", () => change({ turn: settle(Number(dials.turn.value), 2) }));
for (const dial of Object.values(dials)) dial.addEventListener("change", showThumbs);
$("#spill").addEventListener("input", (event) => change({ spill: event.target.checked }));
$("#forward").addEventListener("click", () => {
  pictures = [...pictures.filter((picture) => picture !== chosen), chosen];
  update();
});
$("#copy").addEventListener("click", () => {
  if (pictures.length >= 8) return say("You can use up to 8 pictures. Remove one first.");
  const twin = { ...chosen, x: tidyPlace(chosen.x + 0.03), y: chosen.y - 0.03 };
  onlySample = false;
  pictures.push(twin);
  chosen = twin;
  update();
});

panel.addEventListener("submit", (event) => event.preventDefault());
panel.addEventListener("input", (event) => {
  if (event.target.closest("#colour-group")) colourPicked = true;
  if (event.target.name === "backdrop" || event.target.closest("#colour-group")) dress();
});
files.addEventListener("change", async () => {
  await add([...files.files]);
  files.value = "";
});
$("#download").addEventListener("click", () => void download());

const carriesFiles = (event) => event.dataTransfer?.types.includes("Files");
addEventListener("dragover", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  stage.classList.add("dropping");
});
addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) stage.classList.remove("dropping");
});
addEventListener("drop", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  stage.classList.remove("dropping");
  void add([...event.dataTransfer.files]);
});
addEventListener("paste", (event) => {
  const pasted = [...(event.clipboardData?.files ?? [])].filter(({ type }) => type.startsWith("image/"));
  if (!pasted.length) return;
  event.preventDefault();
  void add(pasted);
});

async function loadModel() {
  const answer = await fetch(new URL("shirt.glb", import.meta.url));
  if (!answer.ok) throw new Error(`The shirt model answered ${answer.status}`);
  return answer.arrayBuffer();
}

function fail(words) {
  stage.removeAttribute("aria-busy");
  $("#trouble").hidden = false;
  $("#trouble").textContent = words;
  say("");
}

dress();
showDials();
createPanels(fit, "mockup-maker-shirt-panels");
if (!document.createElement("canvas").getContext("webgl2"))
  fail("This browser cannot show the shirt in 3D. Try a current version of Chrome, Edge, Firefox or Safari, or use the photo scenes.");
else
  try {
    // Both start at once. A preload link in the page would make Safari download the model twice.
    const [{ createShirt }, model] = await Promise.all([import("./cloth.js"), loadModel()]);
    cloth = await createShirt(canvas, model);
    canvas.addEventListener("webglcontextrestored", refresh);
    fit();
    dress();
    await addSample("Sun", true);
    showThumbs();
    showDials();
    frame(0);
    await cloth.drawn();
    stage.removeAttribute("aria-busy");
    $("#download").disabled = false;
    if (status.textContent.startsWith("Loading")) say("Add a picture, then drag it on the shirt. Your pictures never leave this device.");
  } catch (error) {
    console.error(error);
    fail("The shirt could not be loaded. Check your connection and open this page again.");
  }
