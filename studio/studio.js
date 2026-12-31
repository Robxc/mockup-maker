import { createPicker } from "./colour.js";
import { looks } from "./looks.js";
import { createPhotographer } from "./photo.js";
import { createPanels } from "./panels.js";
import { createTheme } from "./theme.js";
import { backdrops, isReady, openBackdrop, openImage, openSample, openScene, scenes } from "./scenes.js";

const $ = (selector) => document.querySelector(selector);
const panel = $("#panel");
const preview = $("#preview");
const stage = $(".stage");
const status = $("#status");
const files = $("#files");
createTheme();
const picker = createPicker($("#picker"), "#a99bd6");
const dye = createPicker($("#dye"), "#7a3b52");
const most = 12;
let photographer = null;
let own = [];
let dyed = false;
let ownBackdrop = null;

const scene = () => panel.elements.scene.value;

function settings() {
  const wall = panel.elements.wall.value;
  const cloth = panel.elements.cloth.value;
  return {
    fit: panel.elements.fit.value,
    paper: !scenes[scene()].cloth ? "#ffffff" : cloth === "custom" ? dye.hex : cloth,
    wall: wall === "custom" ? picker.hex : wall || scenes[scene()].wall || null,
    look: panel.elements.look.value,
    brightness: $("#brightness").value / 100,
    warmth: $("#warmth").value / 100,
  };
}

const size = () => $("#size").value.split("x").map(Number);

// The samples for a scene. Dark shirts have their own, so the lettering can be read.
function samplesFor(id) {
  const { samples, darkSamples } = scenes[id];
  const [red, green, blue] = settings().paper.match(/[\da-f]{2}/gi).map((pair) => parseInt(pair, 16));
  return darkSamples && 0.3 * red + 0.59 * green + 0.11 * blue < 130 ? darkSamples : samples;
}

// Shows nothing on the back of the shirt when there is only a design for the front.
const unprinted = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
const frontOnly = () => Boolean(scenes[scene()].back) && own.length === 1;
const designs = () => (frontOnly() && panel.elements.back.value === "plain" ? [own[0], unprinted] : own);

// The picture behind the scene, for the scenes that are cut out.
function behind(id, framing, small) {
  if (!scenes[id].backdrops) return null;
  const name = panel.elements.backdrop.value;
  return name === "own" && ownBackdrop ? { image: ownBackdrop, shadow: true } : openBackdrop(id, name, framing, small);
}

// Loads what the chosen scene needs, then takes the picture at the given size.
async function photograph(width, height, small = false) {
  const id = scene();
  const framing = width > height ? "wide" : "tall";
  const [view, samples, backdrop] = await Promise.all([
    openScene(id, framing, small),
    own.length ? null : Promise.all(samplesFor(id).map((address) => openSample(address, small))),
    behind(id, framing, small),
  ]);
  return photographer.take(view, { width, height, images: samples ?? designs(), backdrop, ...settings() });
}

// The light renders are sharp up to about 1400 px on the page. Bigger previews use the full ones.
function detail(width, height) {
  const shown = Math.max(width, height) * Math.min(preview.clientWidth / width, preview.clientHeight / height);
  return shown > 1400 ? { small: false, longest: 2400 } : { small: true, longest: 1200 };
}

let waiting = 0;
let latest = 0;
function refresh() {
  if (!photographer) return;
  waiting ||= requestAnimationFrame(async () => {
    waiting = 0;
    const turn = ++latest;
    const [width, height] = size();
    const { small, longest } = detail(width, height);
    const slow = setTimeout(() => stage.setAttribute("aria-busy", "true"), 150);
    const show = async (small, longest) => {
      const scale = Math.min(1, longest / Math.max(width, height));
      const picture = await photograph(Math.round(width * scale), Math.round(height * scale), small);
      // Someone who has already picked another scene should not see this one flash by.
      if (turn !== latest) return;
      preview.width = picture.width;
      preview.height = picture.height;
      preview.getContext("2d").drawImage(picture, 0, 0);
      preview.setAttribute("aria-label", `${scenes[scene()].label} mockup preview`);
      clearTimeout(slow);
      stage.removeAttribute("aria-busy");
    };
    try {
      // On a big screen the light renders fill in until the full ones have arrived.
      if (!small && !isReady(scene(), width > height ? "wide" : "tall")) await show(true, 1200);
      if (turn === latest) await show(small, longest);
      if (turn !== latest) return;
      clearTimeout(grading);
      grading = setTimeout(showGrades, 120, turn);
    } catch {
      if (turn === latest) status.textContent = "This scene could not be loaded. Check your connection and choose it again.";
    } finally {
      clearTimeout(slow);
      if (turn === latest) stage.removeAttribute("aria-busy");
    }
  });
}

const across = (width, height) => `${width} × ${height} px`;

// The place an image takes in this scene, or null when the scene does not use it.
function placeFor(index) {
  const { slots, sizes } = scenes[scene()];
  return index < slots ? (sizes[index] ?? sizes[0]) : null;
}

function showSizes() {
  $("#sizes").replaceChildren(
    ...scenes[scene()].sizes.map(([label, width, height]) => {
      const row = document.createElement("div");
      row.append(
        Object.assign(document.createElement("dt"), { textContent: label }),
        Object.assign(document.createElement("dd"), { textContent: across(width, height) }),
      );
      return row;
    }),
  );
  $("#shape").textContent = scenes[scene()].cloth
    ? "JPG, PNG, WebP or SVG. For a design without a box around it, use a PNG, WebP or SVG with a transparent background."
    : panel.elements.fit.value === "all"
      ? "JPG, PNG, WebP or SVG. Any shape works: the whole image shows, with white around it."
      : "JPG, PNG, WebP or SVG. Other shapes work too, but their edges are cropped to fit.";
}

/** Says when an image is too small to look sharp. SVGs stay sharp at any size. */
function sizeNote(image, index) {
  if (image.vector) return "SVG, always sharp";
  const place = placeFor(index);
  const size = across(image.naturalWidth, image.naturalHeight);
  if (!place) return size;
  const [, width, height] = place;
  const scale = Math[panel.elements.fit.value === "all" ? "min" : "max"](width / image.naturalWidth, height / image.naturalHeight);
  return scale > 1.8 ? `${size}. Small, may look soft` : size;
}

function showControls() {
  const { slots: count, sizes, tint, cloth } = scenes[scene()];
  $("#cloth-group").hidden = !cloth;
  $("#back-group").hidden = !frontOnly();
  $("#backdrop-group").hidden = !scenes[scene()].backdrops;
  $("#wall-group").hidden = !tint;
  showSizes();
  const used = Math.min(own.length, count);
  $("#hint").textContent = own.length
    ? own.length > count
      ? `This mockup uses the first ${count === 1 ? "image" : `${count} images`}. Pick one to move it to the front. Best ${sizes.length > 1 ? "sizes" : "size"}:`
      : `${used} ${used === 1 ? "image" : "images"} in use. Pick one to move it to the front. Best ${sizes.length > 1 ? "sizes" : "size"}:`
    : `Showing samples. Add ${count === 1 ? "one image" : `up to ${count} images`} at ${sizes.length > 1 ? "these sizes" : "this size"} for the sharpest result.`;
}

function showThumbs() {
  $("#thumbs").replaceChildren(
    ...own.map((image, index) => {
      const item = document.createElement("li");
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "pick";
      pick.setAttribute("aria-label", `Move ${image.title} to the front`);
      pick.append(Object.assign(new Image(), { src: image.src, alt: "" }));
      pick.addEventListener("click", () => {
        own.splice(index, 1);
        own.unshift(image);
        update();
        $("#thumbs .pick").focus();
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${image.title}`);
      remove.addEventListener("click", () => {
        own.splice(index, 1);
        URL.revokeObjectURL(image.src);
        update();
        ($("#thumbs .remove") ?? files).focus();
      });
      const note = Object.assign(document.createElement("small"), { textContent: sizeNote(image, index) });
      item.append(pick, note, remove);
      return item;
    }),
  );
}

function update() {
  showThumbs();
  showControls();
  refresh();
}

async function add(list) {
  const room = most - own.length;
  const chosen = [...list].slice(0, room);
  if (!list.length) return;
  if (!room) {
    status.textContent = `You can use up to ${most} images. Remove one first.`;
    return;
  }
  const loaded = await Promise.all(
    chosen.map(async (file) => {
      const address = URL.createObjectURL(file);
      try {
        return Object.assign(await openImage(address), { title: file.name, vector: file.type === "image/svg+xml" });
      } catch {
        URL.revokeObjectURL(address);
        return null;
      }
    }),
  );
  const good = loaded.filter(Boolean);
  own.push(...good);
  const failed = chosen.length - good.length;
  const extra = list.length - chosen.length;
  status.textContent = [
    good.length && `${good.length} ${good.length === 1 ? "image" : "images"} added.`,
    failed && `${failed} could not be opened. Try JPG, PNG, WebP or SVG.`,
    extra && `${extra} left out, because the limit is ${most}.`,
  ]
    .filter(Boolean)
    .join(" ");
  update();
}

// Shows every colour grade on the picture itself.
let grading = 0;
async function showGrades(turn) {
  const [width, height] = size();
  const id = scene();
  const framing = width > height ? "wide" : "tall";
  const [view, samples, backdrop] = await Promise.all([
    openScene(id, framing, true),
    own.length ? null : Promise.all(samplesFor(id).map((address) => openSample(address, true))),
    behind(id, framing, true),
  ]);
  if (turn !== latest) return;
  for (const canvas of document.querySelectorAll("#looks canvas")) {
    const options = { ...settings(), look: canvas.dataset.look, images: samples ?? designs(), backdrop };
    const picture = photographer.take(view, { ...options, width: canvas.width, height: canvas.height });
    canvas.getContext("2d").drawImage(picture, 0, 0);
  }
}

async function download() {
  const button = $("#download");
  const format = panel.elements.format.value;
  button.disabled = true;
  status.textContent = "Making your full-size picture…";
  try {
    const [width, height] = size();
    const picture = await photograph(width, height);
    const type = format === "png" ? "image/png" : "image/jpeg";
    const blob = await new Promise((done) => picture.toBlob(done, type, 0.93));
    if (!blob) throw new Error("The browser could not make the picture.");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `mockup-${scene()}-${width}x${height}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    status.textContent = `Downloaded as ${format.toUpperCase()}.`;
  } catch {
    status.textContent = "The picture could not be made. Try a smaller size or fewer images.";
  } finally {
    button.disabled = false;
    button.focus();
  }
}

function addChoices(place, name, choices, picture) {
  place.append(
    ...Object.entries(choices).map(([key, { label }]) => {
      const choice = document.createElement("label");
      choice.className = "tile";
      choice.innerHTML = `<input type="radio" form="panel" name="${name}" value="${key}">${picture(key)}<span>${label}</span>`;
      return choice;
    }),
  );
}
addChoices($("#scenes"), "scene", scenes, (key) => `<img src="scenes/${key}/thumb.webp" width="160" height="160" alt="" fetchpriority="low">`);
addChoices($("#looks"), "look", looks, (key) => `<canvas data-look="${key}" width="144" height="108" aria-hidden="true"></canvas>`);

addChoices($("#backdrops"), "backdrop", backdrops, (key) =>
  key === "plain" ? `<i class="plain" aria-hidden="true"></i>` : `<img src="backdrops/${key}-thumb.webp" width="144" height="108" alt="" loading="lazy">`,
);

const backdropFile = $("#backdrop-file");
backdropFile.addEventListener("change", async () => {
  const [file] = backdropFile.files;
  backdropFile.value = "";
  if (!file) return;
  const address = URL.createObjectURL(file);
  try {
    const image = await openImage(address);
    if (ownBackdrop) URL.revokeObjectURL(ownBackdrop.address);
    ownBackdrop = await fitted(image);
    ownBackdrop.address = address;
    $("#backdrops [value=own]")?.closest("label").remove();
    addChoices($("#backdrops"), "backdrop", { own: { label: "Yours" } }, () => `<img src="${address}" width="144" height="108" alt="">`);
    panel.elements.backdrop.value = "own";
    status.textContent = "Your background is in place.";
    refresh();
  } catch {
    URL.revokeObjectURL(address);
    status.textContent = "That background could not be opened. Try JPG, PNG or WebP.";
  }
});

// Phone photos can be larger than a graphics card takes, so very big ones are made smaller first.
async function fitted(image, longest = 3200) {
  const [width, height] = [image.naturalWidth || 1600, image.naturalHeight || 1600];
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const dials = [$("#brightness"), $("#warmth")];
function showLight() {
  for (const dial of dials) {
    const value = Number(dial.value);
    dial.nextElementSibling.textContent = value > 0 ? `+${value}` : `${value}`.replace("-", "−");
    // The filled part of the track runs from the middle to the handle.
    const at = 50 + value / 2;
    dial.style.setProperty("--from", `${Math.min(50, at)}%`);
    dial.style.setProperty("--to", `${Math.max(50, at)}%`);
  }
  $("#light-reset").disabled = dials.every((dial) => dial.value === "0");
}
$("#light-reset").addEventListener("click", () => {
  for (const dial of dials) dial.value = 0;
  showLight();
  dials[0].focus();
  refresh();
});

function chooseScene() {
  const { fit, cloth } = scenes[scene()];
  panel.elements.fit.value = fit;
  // Each shirt starts in its own colour, until someone picks one to keep.
  if (cloth && !dyed) panel.elements.cloth.value = cloth;
  showControls();
}

panel.elements.scene.value = "laptop";
panel.elements.look.value = "golden";
panel.elements.backdrop.value = "concrete";
chooseScene();
showLight();
panel.addEventListener("submit", (event) => event.preventDefault());
// The scenes sit outside the form, so listen on the whole page and pick out its controls.
document.addEventListener("input", (event) => {
  const { form, name } = event.target;
  if (form !== panel && !panel.contains(event.target)) return;
  if (event.target === files || event.target === backdropFile || name === "format") return;
  if (dials.includes(event.target)) showLight();
  if (event.target.closest("#cloth-group")) dyed = true;
  if (event.target.name === "scene") chooseScene();
  if (["scene", "fit"].includes(event.target.name)) {
    showSizes();
    showThumbs();
  }
  refresh();
});
files.addEventListener("change", async () => {
  await add(files.files);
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
  void add(event.dataTransfer.files);
});

try {
  photographer = createPhotographer();
} catch {
  status.textContent = "This browser cannot draw the scenes. Try a current version of Chrome, Edge, Firefox or Safari.";
  $("#download").disabled = true;
}

let sharp = false;
createPanels(() => {
  const needsMore = !detail(...size()).small;
  if (needsMore && !sharp) refresh();
  sharp = needsMore;
});
refresh();
