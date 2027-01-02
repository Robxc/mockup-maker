import { createPicker } from "./colour.js";
import { looks } from "./looks.js";
import { createGallery } from "./gallery.js";
import { createPhotographer } from "./photo.js";
import { createPanels } from "./panels.js";
import { finishes, outlineOf } from "./raise.js";
import { createTheme } from "./theme.js";
import { backdrops, badges, hangers, isReady, openBackdrop, openFinish, openImage, openOnce, openOutline, openSample, openScene, openShade, places, placesOn, posed, sampleFor, scenes, shapeOf, spotOn, zoomOf } from "./scenes.js";

const $ = (selector) => document.querySelector(selector);
const panel = $("#panel");
const preview = $("#preview");
const stage = $(".stage");
const status = $("#status");
const root = document.documentElement;
const editing = () => root.dataset.view === "edit";
const files = $("#files");

// Small screens show a message for a few seconds. One that has to be acted on stays.
function say(words, stay = false) {
  status.classList.toggle("stay", stay);
  status.textContent = words;
}
createTheme();
const picker = createPicker($("#picker"), "#a99bd6");
const dye = createPicker($("#dye"), "#7a3b52");
const most = 12;
let photographer = null;
let own = [];
let dyed = false;
let hung = null;
let ownBackdrop = null;
let placed = false;
// Places ticked only because this shirt has none of the ones someone picked.
let lent = [];
// Which of someone's own images goes where, once they say so.
const picks = new Map();

const scene = () => panel.elements.scene.value;

// The size someone gave each board or banner that can have any.
const measured = new Map();
const measure = (id = scene()) => measured.get(id) ?? scenes[id].measures?.[0];
const ratioOf = (id) => (scenes[id].shapes ? measure(id)[0] / measure(id)[1] : null);

const picked = () => (scenes[scene()].backdrops ? panel.elements.backdrop.value : null);
// Whether the picture is see-through around its subject.
const alone = () => picked() === "none";
// Whether something else is behind a subject that was photographed with a background of its own.
const swapped = () => Boolean(scenes[scene()].cuts) && picked() !== "shot";
// A board needs its outline for that. Caps and hats go by where their wall is.
const outlined = () => swapped() && scenes[scene()].cuts === "outline";
// Whether there is a wall, or a plain background, that can have a colour.
// Only the plain plaster can be painted behind a raised logo.
const raised = () => Boolean(scenes[scene()].raised);
const walled = () => !alone() && (raised() ? picked() === "wall-plaster" : swapped() ? picked() === "plain" : Boolean(scenes[scene()].tint));

function settings() {
  const wall = walled() ? panel.elements.wall.value : "";
  const cloth = panel.elements.cloth.value;
  // A scene's own wall colour is for painted walls, not for the brick or wood behind a cut-out shirt.
  const ownWall = [null, "plain", "shot"].includes(picked()) && scenes[scene()].wall;
  return {
    fit: panel.elements.fit.value,
    paper: !scenes[scene()].cloth ? "#ffffff" : cloth === "custom" ? dye.hex : cloth,
    wall: wall === "custom" ? picker.hex : wall || ownWall || null,
    alone: alone(),
    stretch: scenes[scene()].shapes ? shapeOf(scene(), ratioOf(scene())).stretch : 1,
    look: panel.elements.look.value,
    brightness: $("#brightness").value / 100,
    warmth: $("#warmth").value / 100,
    // Folds never go quite flat, or the shirt would look like paper.
    folds: scenes[scene()].hard ? 1 : 1 + $("#folds").value * ($("#folds").value < 0 ? 0.0075 : 0.009),
    // The shadow of raised letters starts lighter, so that it does not fill the gaps between small ones.
    shadow: raised() ? 0.8 * (1 + $("#strength").value / 100) : 1 + $("#shadow").value / 100,
    // How far the sun is turned round the wall, in degrees, and how long the shadows are next to the usual ones.
    turned: alone() ? 0 : Number($("#angle").value),
    stretched: alone() ? 1 : 2.2 ** ($("#length").value / 100),
    finish: panel.elements.finish.value,
    // From a little over half as large to half as large again, and from a third as deep to three times.
    scale: 1.5 ** ($("#logo-size").value / 100),
    depth: 3 ** ($("#depth").value / 100),
  };
}

const size = () => $("#size").value.split("x").map(Number);

// The samples for a scene. Dark shirts have their own, so the lettering can be read.
function isDark() {
  const [red, green, blue] = settings().paper.match(/[\da-f]{2}/gi).map((pair) => parseInt(pair, 16));
  return 0.3 * red + 0.59 * green + 0.11 * blue < 130;
}
const samplesFor = (id) => (scenes[id].shaped ? [sampleFor(id, ratioOf(id))] : scenes[id].darkSamples && (scenes[id].raised ? wallOf(id) === "wall-dark" : isDark()) ? scenes[id].darkSamples : scenes[id].samples);

// Shows nothing on the back of the shirt when there is only a design for the front.
const unprinted = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
const frontOnly = () => Boolean(scenes[scene()].back) && own.length === 1;
// The places ticked for the front of a shirt, if it has them. Everything else has just the one.
const ticked = () => (scenes[scene()].spots ? [...document.querySelectorAll("#places :checked")].map(({ value }) => value).filter((place) => placesOn(scene()).includes(place)) : ["front"]);
const smalls = () => ticked().filter((place) => place !== "front");

// The image someone picked for a place, or the one it gets until they do: the second is for the back.
function pickFor(place) {
  const pick = picks.get(place);
  if (pick === unprinted || own.includes(pick)) return pick;
  return place === "back" ? (own[1] ?? (panel.elements.back.value === "plain" ? unprinted : own[0])) : own[0];
}

// What goes in each place of the scene, from someone's own images or the samples.
function designs(samples) {
  if (!scenes[scene()].spots) return samples ?? own;
  const all = samples ?? [pickFor("front"), pickFor("back")];
  return ticked().includes("front") ? all : [unprinted, ...all.slice(1)];
}

// The small prints, each with its image and its place on the shirt.
async function prints(id) {
  const chosen = smalls();
  const badge = chosen.length && !own.length ? await openOnce(badges[isDark() ? "dark" : "light"]) : null;
  const dial = Number($("#small").value);
  const size = 1 + dial * (dial < 0 ? 0.0045 : 0.005);
  return chosen.map((place) => {
    const spot = spotOn(id, place);
    // A sleeve or the side of a hat is narrow, so a print there stops growing sooner.
    return { image: badge ?? pickFor(place), spot: { ...spot, w: spot.w * (place.startsWith("chest") ? size : Math.min(size, 1.25)) } };
  });
}

// The wall a raised logo hangs on, now or once it is opened. Without a background it still gets the light of the
// plaster, which has no colour of its own.
const wallOf = (id) => (hung === "none" ? "wall-plaster" : scenes[id].backdrops.includes(hung) ? hung : scenes[id].backdrops[0]);
const pose = (id, framing) => scenes[id].raised ? `${framing}-${wallOf(id).slice(5)}` : posed(id, framing, panel.elements.hanger.value, ratioOf(id));

// The picture behind the scene, for the scenes that are cut out.
function behind(id, framing, small) {
  if (!scenes[id].backdrops || scenes[id].raised || alone()) return null;
  const name = panel.elements.backdrop.value;
  if (scenes[id].cuts) return swapped() ? stand(id, framing, small, name) : null;
  return name === "own" && ownBackdrop ? { image: ownBackdrop, shadow: true } : openBackdrop(id, name, framing, small);
}

// The same for a board that was photographed whole. A banner throws its shadow on the floor and the wall.
async function stand(id, framing, small, name) {
  const [behind, shade] = await Promise.all([
    name === "own" && ownBackdrop ? { image: ownBackdrop, dim: 0.6 } : openBackdrop(id, name, framing, small),
    scenes[id].stands ? openShade(id, pose(id, framing)) : null,
  ]);
  return { ...behind, shade, zoom: name.startsWith("room-") ? zoomOf(id, framing, ratioOf(id)) : 0 };
}

// Loads what the chosen scene needs, then takes the picture at the given size.
async function photograph(width, height, small = false, passes = 96) {
  const id = scene();
  const framing = width > height ? "wide" : "tall";
  const [view, samples, backdrop, marks, outline, surface] = await Promise.all([
    openScene(id, pose(id, framing), small),
    own.length ? null : Promise.all(samplesFor(id).map((address) => openSample(address, small))),
    behind(id, framing, small),
    prints(id),
    outlined() ? openOutline(id, pose(id, framing), small) : null,
    raised() ? openFinish(panel.elements.finish.value) : null,
  ]);
  return shoot(view, { width, height, images: designs(samples), prints: marks, backdrop, outline, surface, passes, ...settings() });
}

function shoot(view, options) {
  if (!raised()) return photographer.take(view, options);
  // A finish with a colour of its own covers the whole logo.
  const logo = outlineOf(options.images[0], Boolean(finishes[options.finish].base));
  if (own.length) showShape(logo.photo);
  return photographer.raise(view, { ...options, logo });
}

// The light renders are sharp up to about 1400 px on the page. Bigger previews use the full ones.
function detail(width, height) {
  const shown = Math.max(width, height) * Math.min(preview.clientWidth / width, preview.clientHeight / height);
  return shown > 1400 ? { small: false, longest: 2400 } : { small: true, longest: 1200 };
}

const broad = $("#across");
const down = $("#down");
let typing = 0;
// What someone types counts once both numbers make sense. Commas work too.
function measureTyped() {
  const typed = [broad, down].map((field) => {
    const value = Number(field.value.trim().replace(",", "."));
    const good = value > 0 && Number.isFinite(value);
    field.toggleAttribute("aria-invalid", false);
    if (!good) field.setAttribute("aria-invalid", "true");
    return good ? value : 0;
  });
  clearTimeout(typing);
  if (!typed[0] || !typed[1]) {
    $("#measured").textContent = "Type a width and a height above 0, like 12 and 4.";
    return;
  }
  measured.set(scene(), typed);
  // Wait for the rest of a number before fetching another board.
  typing = setTimeout(() => {
    showMeasure(true);
    showSizes();
    showThumbs();
    refresh();
  }, 350);
}
$("#match").addEventListener("click", () => {
  const [image] = own;
  if (!image) return;
  measured.set(scene(), [image.naturalWidth || 1000, image.naturalHeight || 1000]);
  update();
});

// The grey squares that stand for "nothing here". They are only on the page, never in the download.
function chequer(canvas) {
  const ctx = canvas.getContext("2d");
  const side = Math.round(Math.max(canvas.width, canvas.height) / 60);
  ctx.fillStyle = "#c9cccf";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#b4b8bc";
  for (let y = 0; y * side < canvas.height; y++) for (let x = y % 2; x * side < canvas.width; x += 2) ctx.fillRect(x * side, y * side, side, side);
}

let waiting = 0;
let latest = 0;
function refresh() {
  if (!photographer || !editing()) return;
  waiting ||= requestAnimationFrame(async () => {
    waiting = 0;
    const turn = ++latest;
    const [width, height] = size();
    const { small, longest } = detail(width, height);
    const slow = setTimeout(() => stage.setAttribute("aria-busy", "true"), 150);
    const show = async (small, longest, passes) => {
      const scale = Math.min(1, longest / Math.max(width, height));
      const picture = await photograph(Math.round(width * scale), Math.round(height * scale), small, passes);
      // Someone who has already picked another scene should not see this one flash by.
      if (turn !== latest) return;
      preview.width = picture.width;
      preview.height = picture.height;
      if (alone()) chequer(preview);
      preview.getContext("2d").drawImage(picture, 0, 0);
      preview.setAttribute("aria-label", `${scenes[scene()].label} mockup preview${alone() ? ", no background" : ""}`);
      clearTimeout(slow);
      stage.removeAttribute("aria-busy");
    };
    const failed = status.classList.contains("stay");
    try {
      // On a big screen the light renders fill in until the full ones have arrived.
      if (!small && !isReady(scene(), pose(scene(), width > height ? "wide" : "tall"))) await show(true, 1200);
      // A raised logo shows up a little grainy at first, and smooth once nobody is moving a slider.
      if (turn === latest) await show(small, longest, 12);
      if (raised() && turn === latest) {
        await new Promise((done) => setTimeout(done, 160));
        if (turn === latest) await show(small, longest, 64);
      }
      if (turn !== latest) return;
      if (failed) say("");
      clearTimeout(grading);
      grading = setTimeout(showGrades, 120, turn);
    } catch {
      if (turn === latest) say("This scene could not be loaded. Check your connection and choose it again.", true);
    } finally {
      clearTimeout(slow);
      if (turn === latest) stage.removeAttribute("aria-busy");
    }
  });
}

const across = (width, height) => `${width} × ${height} px`;

// The best size for each place. A board of any size wants as many pixels as the usual one, in its own shape.
function best() {
  const { sizes, shapes } = scenes[scene()];
  if (!shapes) return sizes;
  const [label, width, height] = sizes[0];
  const { ratio } = shapeOf(scene(), ratioOf(scene()));
  const tall = Math.min(Math.sqrt((width * height) / ratio), 4000 / Math.max(1, ratio));
  return [[label, Math.round((tall * ratio) / 10) * 10, Math.round(tall / 10) * 10]];
}

// The place an image takes in this scene, or null when the scene does not use it.
function placeFor(index) {
  const { slots, spots } = scenes[scene()];
  const sizes = best();
  if (!spots) return index < slots ? (sizes[index] ?? sizes[0]) : null;
  const used = (place) => pickFor(place) === own[index];
  if (ticked().includes("front") && used("front")) return sizes[0];
  if (scenes[scene()].back && used("back")) return sizes[1];
  return smalls().some(used) ? smallPrint : null;
}

// The best size for a print on the chest or a sleeve.
const smallPrint = ["Small prints", 1200, 1200];

// The sizes worth telling, for the places in use.
function sizesShown() {
  const sizes = best();
  return [...(ticked().includes("front") ? sizes : sizes.slice(1)), ...(smalls().length ? [smallPrint] : [])];
}

// With more than one image, each place in use can have its own.
function showDesigns() {
  const where = own.length > 1 && scenes[scene()].spots ? [...ticked(), ...(scenes[scene()].back ? ["back"] : [])] : [];
  $("#designs").replaceChildren(
    ...where.map((place) => {
      const row = document.createElement("label");
      const choose = Object.assign(document.createElement("select"), { name: "design" });
      choose.dataset.place = place;
      choose.append(...own.map((image, at) => new Option(image.title, at)));
      if (place === "back") choose.append(new Option("Nothing", "none"));
      const now = pickFor(place);
      choose.value = now === unprinted ? "none" : own.indexOf(now);
      row.append(`${place === "front" ? frontOf() : (places[place]?.label ?? "Back")} `, choose);
      return row;
    }),
  );
}

function showSizes() {
  $("#sizes").replaceChildren(
    ...sizesShown().map(([label, width, height]) => {
      const row = document.createElement("div");
      row.append(
        Object.assign(document.createElement("dt"), { textContent: label }),
        Object.assign(document.createElement("dd"), { textContent: across(width, height) }),
      );
      return row;
    }),
  );
  if (raised()) showShape(false);
  else $("#shape").textContent = scenes[scene()].cloth
    ? "JPG, PNG, WebP or SVG. For a design without a box around it, use a PNG, WebP or SVG with a transparent background."
    : panel.elements.fit.value === "all"
      ? "JPG, PNG, WebP or SVG. Any dimensions work: the whole image shows, with white around it."
      : "JPG, PNG, WebP or SVG. Other dimensions work too, but their edges are cropped to fit.";
}

// What a logo needs to be raised, or why this one is not.
function showShape(photo) {
  $("#shape").textContent = photo
    ? "This image has no clear logo shape, so it hangs as one whole panel. For raised letters, use a PNG or SVG with a transparent background."
    : "SVG is sharpest. PNG and WebP with a transparent background work well too, and a logo on one plain colour is cut out for you.";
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

// The only print on the front of a cap or hard hat is not a large one.
const isHat = () => ["cap", "hard hat"].includes(scenes[scene()].item);
const frontOf = () => (isHat() ? "Front" : places.front.label);

// Calls a group of settings what it is for this mockup.
function name(group, words) {
  $(`${group} summary`).textContent = words;
  $(`${group} fieldset`).setAttribute("aria-label", words);
}

const number = (value) => String(Math.round(value * 100) / 100);

// The size of a board or banner that can have any, and the ones to pick from.
function showMeasure(typing = false) {
  const { shapes, measures, unit, item } = scenes[scene()];
  $("#measure-group").hidden = !shapes;
  if (!shapes) return;
  const [width, height] = measure();
  name("#measure-group", `${item[0].toUpperCase()}${item.slice(1)} dimensions`);
  if (!typing) for (const [field, value] of [[broad, width], [down, height]]) {
    field.value = number(value);
    field.removeAttribute("aria-invalid");
  }
  $("#match").hidden = !own.length;
  const asked = width / height;
  const { ratio } = shapeOf(scene(), asked);
  const shape = (value) => (value >= 1 ? `${number(value)} to 1` : `1 to ${number(1 / value)}`);
  $("#measured").textContent = Math.abs(asked / ratio - 1) > 0.002
    ? `That is ${asked > ratio ? "longer" : "narrower"} than this ${item} can be. Showing ${shape(ratio)}, the most it does.`
    : `The ${item} resizes to match, and your image is never stretched. Use any unit, the same for both.`;
  $("#measures").replaceChildren(
    ...measures.map(([w, h]) => {
      const choice = document.createElement("label");
      choice.className = "choice";
      choice.innerHTML = `<input type="radio" name="measure" value="${w}x${h}"><span>${w} × ${h} ${unit}</span>`;
      choice.firstChild.checked = w === width && h === height;
      return choice;
    }),
  );
}

function showControls() {
  const { slots, cloth, spots, item = "shirt" } = scenes[scene()];
  const sizes = sizesShown();
  const count = spots ? Math.max(1, ticked().length + (scenes[scene()].back ? 1 : 0)) : slots;
  $("#places-group").hidden = !spots;
  for (const choice of document.querySelectorAll("#places input")) choice.parentElement.hidden = !placesOn(scene()).includes(choice.value);
  for (const choice of document.querySelectorAll("#places input")) {
    choice.parentElement.querySelector("path").setAttribute("d", outlines[choice.value === "side" ? `${item} side` : item] ?? outlines.shirt);
    if (choice.value === "front") choice.parentElement.querySelector("span").textContent = frontOf();
    const mark = isHat() && choice.value === "front" ? [23, 20, 18, 11] : marks[choice.value];
    ["x", "y", "width", "height"].forEach((name, at) => choice.parentElement.querySelector("rect").setAttribute(name, mark[at]));
  }
  name("#back-group", `Back of the ${item}`);
  name("#cloth-group", `${item[0].toUpperCase()}${item.slice(1)} colour`);
  showMeasure();
  $("#small-size").hidden = !smalls().length;
  showDesigns();
  $("#cloth-group").hidden = !cloth;
  $("#back-group").hidden = !frontOnly();
  $("#hanger-group").hidden = !scenes[scene()].hanger;
  $("#backdrop-group").hidden = !scenes[scene()].backdrops;
  const behindIt = raised() ? "Wall" : "Background";
  name("#backdrop-group", behindIt);
  $("#backdrop-group").dataset.tab = behindIt;
  $("#wall-group").dataset.tab = raised() ? "Colour" : "Wall";
  $("#finish-group").hidden = !raised();
  $("#fit-group").hidden = raised();
  $("#folds").parentElement.hidden = !cloth || Boolean(scenes[scene()].hard);
  showBehind();
  if (scenes[scene()].cuts) $("#shot").src = `scenes/${scene()}/card-small.webp`;
  for (const choice of panel.querySelectorAll("[name=backdrop]")) choice.parentElement.hidden = choice.value === "own" ? !takesOwn() : !scenes[scene()].backdrops?.includes(choice.value);
  $("#backdrop-file").closest("label").hidden = !takesOwn();
  showSizes();
  const used = spots ? own.filter((image, index) => placeFor(index)).length : Math.min(own.length, count);
  const best = `Best ${sizes.length > 1 ? "sizes" : "size"}:`;
  $("#hint").textContent = own.length
    ? spots && own.length > 1
      ? `${used} of your ${own.length} images ${used === 1 ? "is" : "are"} on the ${item}. Choose what goes where under Print places. ${best}`
      : own.length > count
      ? `This mockup uses the first ${count === 1 ? "image" : `${count} images`}. Pick one to move it to the front. Best ${sizes.length > 1 ? "sizes" : "size"}:`
      : `${used} ${used === 1 ? "image" : "images"} in use. Pick one to move it to the front. Best ${sizes.length > 1 ? "sizes" : "size"}:`
    : `Showing samples. Add ${count === 1 ? "one image" : `up to ${count} images`} at ${sizes.length > 1 ? "these sizes" : "this size"} for the sharpest result.`;
}

// A cap or a hat lies on its background, and only its own photo has the shadow for that.
const takesOwn = () => Boolean(scenes[scene()].backdrops) && scenes[scene()].cuts !== "wall" && !raised();

// Shows the settings that go with the chosen background.
function showBehind() {
  const { backdrops: offered, cuts, stands } = scenes[scene()];
  // The concrete wall is part of its photo, so the shadow on it cannot change. Nor can the one in a whole photo.
  $("#shadow").parentElement.hidden = raised() || !offered || alone() || picked() === "concrete" || Boolean(cuts && !(stands && swapped()));
  $("#shadow-group").hidden = !raised() || alone();
  $("#wall-group").hidden = !walled();
  name("#wall-group", swapped() ? "Background colour" : "Wall colour");
  // A JPG cannot be see-through.
  const [jpg] = [...panel.elements.format].filter(({ value }) => value === "jpg");
  jpg.disabled = alone();
  jpg.parentElement.title = alone() ? "A JPG always has a background. Use PNG for a picture without one." : "";
  if (alone()) panel.elements.format.value = "png";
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
  $("#ready").textContent = own.length ? `${own.length === 1 ? "Your image is" : `Your ${own.length} images are`} ready. Choose where to show ${own.length === 1 ? "it" : "them"}.` : "";
  showThumbs();
  showControls();
  refresh();
}

async function add(list) {
  const room = most - own.length;
  const chosen = [...list].slice(0, room);
  if (!list.length) return;
  if (!room) {
    say(`You can use up to ${most} images. Remove one first.`);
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
  say(
    [
      good.length && `${good.length} ${good.length === 1 ? "image" : "images"} added.`,
      failed && `${failed} could not be opened. Try JPG, PNG, WebP or SVG.`,
      extra && `${extra} left out, because the limit is ${most}.`,
    ]
      .filter(Boolean)
      .join(" "),
  );
  update();
}

// Shows every colour grade on the picture itself.
let grading = 0;
async function showGrades(turn) {
  const [width, height] = size();
  const id = scene();
  const framing = width > height ? "wide" : "tall";
  const [view, samples, backdrop, marks, outline, surface] = await Promise.all([
    openScene(id, pose(id, framing), true),
    own.length ? null : Promise.all(samplesFor(id).map((address) => openSample(address, true))),
    behind(id, framing, true),
    prints(id),
    outlined() ? openOutline(id, pose(id, framing), true) : null,
    raised() ? openFinish(panel.elements.finish.value) : null,
  ]);
  if (turn !== latest) return;
  for (const canvas of document.querySelectorAll("#looks canvas")) {
    const options = { ...settings(), passes: 12, look: canvas.dataset.look, images: designs(samples), prints: marks, backdrop, outline, surface };
    const picture = shoot(view, { ...options, width: canvas.width, height: canvas.height });
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    canvas.getContext("2d").drawImage(picture, 0, 0);
  }
}

async function download() {
  const button = $("#download");
  const format = panel.elements.format.value;
  button.disabled = true;
  say("Making your full-size picture…");
  try {
    const [width, height] = size();
    const picture = await photograph(width, height);
    const type = format === "png" ? "image/png" : "image/jpeg";
    const blob = await new Promise((done) => picture.toBlob(done, type, 0.93));
    if (!blob) throw new Error("The browser could not make the picture.");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `mockup-${scene()}-${width}x${height}${alone() ? "-no-background" : ""}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    say(`Downloaded as ${format.toUpperCase()}${alone() ? " with no background" : ""}.`);
  } catch {
    say("The picture could not be made. Try a smaller size or fewer images.");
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
// A little shirt with the print where it goes.
const outlines = { shirt: "M23 7 8 13 1 27l11 5 4-5v27h32V27l4 5 11-5-7-14-15-6a9 7 0 0 1-18 0z", vest: "M25 6 13 11q5 12-1 20v23h40V31q-6-8-1-20L39 6l-7 20zM32 26v28", cap: "M10 37q0-27 22-27t22 27q-22-8-44 0zM10 37q22-8 44 0l-2 11q-20-9-40 0z", "cap side": "M19 35q3-25 24-25 18 3 17 28-20 1-41-3zM19 35 2 42q2 7 12 7 15-2 23-12z", "hard hat": "M11 38q0-27 21-27t21 27M26 12l-2 9M38 12l2 9M7 37l4 1q21 7 42 0l4-1q-3 11-25 11T7 37z", "hard hat side": "M15 38q2-27 24-27t21 27M24 21q15-10 29 0M15 38 2 44q3 4 11 2 24-7 48-4l1-4z" };
const marks = { front: [23, 22, 18, 20], "chest-left": [37, 20, 7, 7], "chest-right": [20, 20, 7, 7], "sleeve-left": [53, 19.5, 5, 7, -27], "sleeve-right": [6, 19.5, 5, 7, 27], side: [39, 21, 9, 9] };
addChoices($("#places"), "place", places, (key) => {
  const [x, y, width, height, turn = 0] = marks[key];
  return `<svg viewBox="-8 0 80 60" aria-hidden="true"><path d="${outlines.shirt}"/><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="1.5" transform="rotate(${turn} ${x + width / 2} ${y + height / 2})"/></svg>`;
});
for (const choice of document.querySelectorAll("#places input")) Object.assign(choice, { type: "checkbox", checked: choice.value === "front" });

addChoices($("#scenes"), "scene", scenes, (key) => `<img src="scenes/${key}/thumb.webp" width="160" height="160" alt="" loading="lazy">`);
addChoices($("#looks"), "look", looks, (key) => `<canvas data-look="${key}" width="144" height="108" aria-hidden="true"></canvas>`);

addChoices($("#backdrops"), "backdrop", backdrops, (key) =>
  key === "plain" || key === "none" ? `<i class="${key}" aria-hidden="true"></i>` : key === "shot" ? `<img id="shot" width="144" height="108" alt="">` : `<img src="backdrops/${key}-thumb.webp" width="144" height="108" alt="" loading="lazy">`,
);

addChoices($("#hangers"), "hanger", hangers, (key) =>
  key === "none" ? `<i class="plain" aria-hidden="true"></i>` : `<img src="hangers/${key}.webp" width="144" height="108" alt="" loading="lazy">`,
);
panel.elements.hanger.value = "beech";

addChoices($("#finishes"), "finish", finishes, (key) => `<img src="finishes/${key}.webp" width="144" height="108" alt="" loading="lazy">`);
panel.elements.finish.value = "colour";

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
    panel.elements.backdrop.value = hung = "own";
    showBehind();
    say("Your background is in place.");
    refresh();
  } catch {
    URL.revokeObjectURL(address);
    say("That background could not be opened. Try JPG, PNG or WebP.");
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

const dials = ["#brightness", "#warmth", "#folds", "#shadow"].map($);
const small = $("#small");
const sun = ["#strength", "#angle", "#length"].map($);
const sliders = [small, $("#logo-size"), $("#depth"), ...sun];
function showLight() {
  for (const dial of [...dials, ...sliders]) {
    const value = Number(dial.value);
    dial.nextElementSibling.textContent = (value > 0 ? `+${value}` : `${value}`.replace("-", "−")) + (dial.dataset.unit ?? "");
    // The filled part of the track runs from the middle to the handle.
    const at = 50 + (value / dial.max) * 50;
    dial.style.setProperty("--from", `${Math.min(50, at)}%`);
    dial.style.setProperty("--to", `${Math.max(50, at)}%`);
  }
  $("#light-reset").disabled = dials.every((dial) => dial.value === "0");
  $("#shadow-reset").disabled = sun.every((dial) => dial.value === "0");
}
for (const [button, own] of [["#light-reset", dials], ["#shadow-reset", sun]])
  $(button).addEventListener("click", () => {
    for (const dial of own) dial.value = 0;
    showLight();
    own[0].focus();
    refresh();
  });

function chooseScene() {
  const { fit, cloth, backdrops: offered, spots, starts = ["front"] } = scenes[scene()];
  panel.elements.fit.value = fit;
  // Each shirt starts in its own colour, until someone picks one to keep.
  if (cloth && !dyed) panel.elements.cloth.value = cloth;
  // And with its own print places.
  if (spots) {
    const choices = [...document.querySelectorAll("#places input")];
    for (const choice of choices) choice.checked = placed ? choice.checked && !lent.includes(choice.value) : starts.includes(choice.value);
    lent = placed && !ticked().length && choices.some((choice) => choice.checked) ? starts : [];
    for (const choice of choices) choice.checked ||= lent.includes(choice.value);
  }
  // So does each background: the one that suits the scene, until someone picks another.
  if (offered) panel.elements.backdrop.value = hung && (hung === "own" ? takesOwn() : offered.includes(hung)) ? hung : offered[0];
  // The strip under the picture offers the others of the same kind.
  for (const choice of panel.elements.scene) choice.parentElement.hidden = scenes[choice.value].kind !== scenes[scene()].kind;
  showControls();
  showThumbs();
}

// ------------------------------------------------ the gallery and the editor
const title = document.title;
const gallery = createGallery((id) => {
  // A failed load is tried again when the mockup is opened, and reported there.
  void openScene(id, pose(id, size()[0] > size()[1] ? "wide" : "tall"), true).catch(() => {});
  if (!own.length) for (const address of scenes[id].shaped ? samplesFor(id) : scenes[id].samples) void openSample(address, true).catch(() => {});
});
let fromGallery = false;
let opened = null;

// Until the picture is ready, the photo from the gallery stands in for it, or nothing at all.
function standIn(id) {
  const [width, height] = size();
  const photo = !own.length && width > height && panel.elements.look.value === "golden" && !swapped() && !alone() && gallery.picture(id);
  preview.width = 1200;
  preview.height = Math.round((1200 * height) / width);
  if (photo) preview.getContext("2d").drawImage(photo, 0, 0, preview.width, preview.height);
}

function start() {
  if (photographer) return;
  try {
    photographer = createPhotographer();
  } catch {
    say("This browser cannot draw the scenes. Try a current version of Chrome, Edge, Firefox or Safari.", true);
    $("#download").disabled = true;
  }
}

// The address says what is open: #mug is the mug, and nothing is the gallery.
function route() {
  const id = location.hash.slice(1);
  const edit = Object.hasOwn(scenes, id);
  const from = opened;
  root.dataset.view = edit ? "edit" : "gallery";
  document.title = edit ? `${scenes[id].label} | ${title}` : title;
  document.querySelectorAll(":popover-open").forEach((open) => open.hidePopover());
  opened = edit ? id : null;
  if (!edit) {
    if (from) gallery.restore(from);
    return;
  }
  panel.elements.scene.value = id;
  chooseScene();
  start();
  if (!isReady(id, pose(id, size()[0] > size()[1] ? "wide" : "tall"), true)) standIn(id);
  refresh();
  if (fromGallery) $("#back").focus({ preventScroll: true });
}

const calm = matchMedia("(prefers-reduced-motion: reduce)");
addEventListener("hashchange", () => {
  if (Object.hasOwn(scenes, location.hash.slice(1)) && !editing()) fromGallery = true;
  if (document.startViewTransition && !calm.matches) document.startViewTransition(route);
  else route();
});
// Goes back to where the gallery was left. Someone who came straight to a mockup has nothing to go back to.
$("#back").addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  if (fromGallery) history.back();
  else location.hash = "";
  fromGallery = false;
});

panel.elements.scene.value = "laptop";
panel.elements.look.value = "golden";
chooseScene();
showLight();
panel.addEventListener("submit", (event) => event.preventDefault());
// The scenes sit outside the form, so listen on the whole page and pick out its controls.
document.addEventListener("input", (event) => {
  const { form, name } = event.target;
  if (form !== panel && !panel.contains(event.target)) return;
  if (event.target === files || event.target === backdropFile || name === "format") return;
  if (dials.includes(event.target) || sliders.includes(event.target)) showLight();
  if (name === "place") {
    placed = true;
    lent = [];
    update();
  }
  if (name === "design") {
    picks.set(event.target.dataset.place, own[event.target.value] ?? unprinted);
    const { place } = event.target.dataset;
    update();
    $(`#designs [data-place=${place}]`).focus();
  }
  if (event.target.closest("#cloth-group")) dyed = true;
  if (name === "backdrop") {
    hung = event.target.value;
    showBehind();
  }
  if (name === "scene") {
    chooseScene();
    opened = scene();
    document.title = `${scenes[opened].label} | ${title}`;
    // Going back should lead to the gallery, not through every mockup that was tried.
    history.replaceState(null, "", `#${opened}`);
  }
  if (event.target === broad || event.target === down) {
    measureTyped();
    return;
  }
  if (name === "measure") {
    measured.set(scene(), event.target.value.split("x").map(Number));
    const at = [...document.querySelectorAll("[name=measure]")].indexOf(event.target);
    update();
    document.querySelectorAll("[name=measure]")[at].focus();
  }
  if (name === "fit") {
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
  document.body.classList.add("dropping");
});
addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) document.body.classList.remove("dropping");
});
addEventListener("drop", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  document.body.classList.remove("dropping");
  void add(event.dataTransfer.files);
});

let sharp = false;
createPanels(() => {
  const needsMore = !detail(...size()).small;
  if (needsMore && !sharp) refresh();
  sharp = needsMore;
});
route();
