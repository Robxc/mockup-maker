import { drawMockup, scenes } from "./scenes.js";

const $ = (selector) => document.querySelector(selector);
const panel = $("#panel");
const preview = $("#preview");
const stage = $(".stage");
const status = $("#status");
const files = $("#files");
const lampX = $("#lamp-x");
const lampY = $("#lamp-y");
const most = 12;

// Sample artwork fills each scene until the visitor adds their own.
const art = (names) => names.map((name) => `../demo/posters/${name}.webp`);
const samples = {
  posters: art(["lake", "rain", "moth", "echo", "mango", "night-bus", "summit"]),
  phones: ["samples/bus.webp", "samples/weather.webp", "samples/market.webp"],
  laptop: ["samples/website.webp"],
  cards: ["logo.svg"],
  book: art(["summit"]),
  sign: ["logo.svg"],
};
const sampleImages = {};
let own = [];

function open(address) {
  const image = new Image();
  image.src = address;
  return image.decode().then(() => image);
}

const scene = () => panel.elements.scene.value;
const images = () => (own.length ? own : (sampleImages[scene()] ?? []));

function options() {
  const wall = panel.elements.wall.value;
  return {
    scene: scene(),
    images: images(),
    wall: wall === "none" ? null : wall === "custom" ? $("#colour").value : wall,
    finish: panel.elements.finish.value,
    fit: panel.elements.fit.value || "fill",
    lamp: { x: lampX.value / 100, y: lampY.value / 100 },
  };
}

const size = () => $("#size").value.split("x").map(Number);

let waiting = 0;
function refresh() {
  waiting ||= requestAnimationFrame(() => {
    waiting = 0;
    if (!images().length) return;
    const [width, height] = size();
    // Sharp enough for the screen, light enough to follow the lamp.
    const scale = Math.min(1, 1500 / Math.max(width, height));
    preview.width = Math.round(width * scale);
    preview.height = Math.round(height * scale);
    drawMockup(preview, options());
    preview.setAttribute("aria-label", `${scenes[scene()].label} mockup preview`);
  });
}

function showControls() {
  const { most: count, fit, finish } = scenes[scene()];
  $("#fit-group").hidden = fit === null;
  $("#finish-group").hidden = finish === false;
  const used = Math.min(own.length, count);
  $("#hint").textContent = own.length
    ? own.length > count
      ? `This mockup uses the first ${count === 1 ? "image" : `${count} images`}. Pick one to move it to the front.`
      : `${used} ${used === 1 ? "image" : "images"} in use. Pick one to move it to the front.`
    : `Showing samples. This mockup takes ${count === 1 ? "one image" : `up to ${count} images`}.`;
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
      item.append(pick, remove);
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
        return Object.assign(await open(address), { title: file.name });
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
  try {
    const [width, height] = size();
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const settings = options();
    drawMockup(canvas, settings);
    if (format === "jpg") {
      // JPG has no transparency, so an empty background becomes white, not black.
      const ctx = canvas.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
    }
    const type = format === "png" ? "image/png" : "image/jpeg";
    const blob = await new Promise((done) => canvas.toBlob(done, type, 0.93));
    if (!blob) throw new Error("The browser could not make the picture.");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `mockup-${settings.scene}-${width}x${height}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    status.textContent =
      format === "jpg" && !settings.wall
        ? "Downloaded with a white background. Choose PNG to keep it transparent."
        : `Downloaded as ${format.toUpperCase()}.`;
  } catch {
    status.textContent = "The picture could not be made. Try a smaller size or fewer images.";
  } finally {
    button.disabled = false;
    button.focus();
  }
}

for (const [key, { label }] of Object.entries(scenes)) {
  const choice = document.createElement("label");
  choice.className = "scene";
  choice.innerHTML = `<input type="radio" name="scene" value="${key}"><canvas width="320" height="240" aria-hidden="true"></canvas><span>${label}</span>`;
  $("#scenes").append(choice);
}

function chooseScene() {
  const { fit } = scenes[scene()];
  if (fit) panel.elements.fit.value = fit;
  showControls();
}

panel.elements.scene.value = "posters";
chooseScene();
panel.addEventListener("submit", (event) => event.preventDefault());
panel.addEventListener("input", (event) => {
  if (event.target === files) return;
  if (event.target.name === "scene") chooseScene();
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

// Drag on the picture to move the lamp.
function moveLamp(event) {
  if (event.type === "pointermove" && !event.buttons) return;
  const area = preview.getBoundingClientRect();
  const percent = (value) => Math.round(Math.min(1, Math.max(0, value)) * 100);
  lampX.value = percent((event.clientX - area.left) / area.width);
  lampY.value = percent((event.clientY - area.top) / area.height);
  refresh();
}
preview.addEventListener("pointerdown", (event) => {
  preview.setPointerCapture(event.pointerId);
  moveLamp(event);
});
preview.addEventListener("pointermove", moveLamp);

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
  await Promise.all(
    Object.entries(samples).map(async ([key, addresses]) => {
      sampleImages[key] = await Promise.all(addresses.map(open));
    }),
  );
  for (const choice of document.querySelectorAll(".scene")) {
    const key = choice.querySelector("input").value;
    drawMockup(choice.querySelector("canvas"), { ...options(), scene: key, images: sampleImages[key], fit: scenes[key].fit ?? "fill" });
  }
} catch {
  status.textContent = "The samples could not be loaded. You can still add your own images.";
}
refresh();
