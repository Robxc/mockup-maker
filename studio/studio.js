import { looks } from "./looks.js";
import { createPhotographer } from "./photo.js";
import { openImage, openOnce, openScene, scenes } from "./scenes.js";

const $ = (selector) => document.querySelector(selector);
const panel = $("#panel");
const preview = $("#preview");
const stage = $(".stage");
const status = $("#status");
const files = $("#files");
const most = 12;
let photographer = null;
let own = [];

const scene = () => panel.elements.scene.value;

function settings() {
  const wall = panel.elements.wall.value;
  return {
    fit: panel.elements.fit.value,
    paper: "#ffffff",
    wall: wall === "custom" ? $("#colour").value : wall || null,
    look: panel.elements.look.value,
    brightness: $("#brightness").value / 100,
    warmth: $("#warmth").value / 100,
  };
}

const size = () => $("#size").value.split("x").map(Number);

// Loads what the chosen scene needs, then takes the picture at the given size.
async function photograph(width, height, small = false) {
  const id = scene();
  const [view, samples] = await Promise.all([
    openScene(id, width > height ? "wide" : "tall", small),
    own.length ? null : Promise.all(scenes[id].samples.map(openOnce)),
  ]);
  return photographer.take(view, { width, height, images: samples ?? own, ...settings() });
}

let waiting = 0;
let latest = 0;
function refresh() {
  if (!photographer) return;
  waiting ||= requestAnimationFrame(async () => {
    waiting = 0;
    const turn = ++latest;
    const [width, height] = size();
    const scale = Math.min(1, 1200 / Math.max(width, height));
    const slow = setTimeout(() => stage.setAttribute("aria-busy", "true"), 150);
    try {
      const picture = await photograph(Math.round(width * scale), Math.round(height * scale), true);
      // Someone who has already picked another scene should not see this one flash by.
      if (turn !== latest) return;
      preview.width = picture.width;
      preview.height = picture.height;
      preview.getContext("2d").drawImage(picture, 0, 0);
      preview.setAttribute("aria-label", `${scenes[scene()].label} mockup preview`);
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
  $("#shape").textContent =
    panel.elements.fit.value === "all"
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
  const { slots: count, sizes, tint } = scenes[scene()];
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

async function download(button) {
  const format = button.dataset.format;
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

function addChoices(place, name, choices, style, picture) {
  place.append(
    ...Object.entries(choices).map(([key, { label }]) => {
      const choice = document.createElement("label");
      choice.className = style;
      choice.innerHTML = `<input type="radio" name="${name}" value="${key}">${picture ? `<img src="scenes/${key}/thumb.webp" width="240" height="240" alt="">` : ""}<span>${label}</span>`;
      return choice;
    }),
  );
}
addChoices($("#scenes"), "scene", scenes, "scene", true);
addChoices($("#looks"), "look", looks, "choice", false);

function chooseScene() {
  panel.elements.fit.value = scenes[scene()].fit;
  showControls();
}

panel.elements.scene.value = "laptop";
panel.elements.look.value = "golden";
chooseScene();
panel.addEventListener("submit", (event) => event.preventDefault());
panel.addEventListener("input", (event) => {
  if (event.target === files) return;
  if (event.target.name === "scene") chooseScene();
  if (["scene", "fit"].includes(event.target.name)) {
    showSizes();
    showThumbs();
  }
  if (event.target.id === "colour") {
    panel.elements.wall.value = "custom";
    document.documentElement.style.setProperty("--own", event.target.value);
  }
  refresh();
});
files.addEventListener("change", async () => {
  await add(files.files);
  files.value = "";
});
for (const button of document.querySelectorAll("[data-format]"))
  button.addEventListener("click", () => void download(button));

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
  for (const button of document.querySelectorAll("[data-format]")) button.disabled = true;
}
refresh();
