import { unpackPoints } from "./mesh.js";
import { finishes } from "./raise.js";

// The walls any cut-out scene can hang on.
const walls = ["window-light", "terrace", "palm-shade", "plaster", "stone", "cast-concrete", "dark-wall", "brick", "white-brick", "green-brick", "green-tiles", "painted-boards", "wood", "wood-slats", "old-wood", "blue-metal", "lilac-wall", "plain"];

// What a billboard can stand under, and the rooms a banner of any size can stand in. "shot" is the background it was
// photographed with, and "none" leaves the picture see-through. Each of the others has a picture for either camera.
const skies = ["shot", "none", "sky-clear", "sky-clouds", "sky-overcast", "sky-sunset", "sky-dusk", "sky-city", "sky-trees", "plain"];
const rooms = ["shot", "none", "room-gallery", "room-brick", "room-concrete", "room-dark", "room-boards", "room-fair"];

// The filters in the gallery.
export const kinds = { screens: "Screens", signs: "Signs and posters", clothing: "Clothing", print: "Print and gifts" };

// The photographed scenes. `slots` is how many images each one holds, and
// `sizes` gives the best size in pixels for each, in the same order. Scenes with `cloth`
// can be dyed any colour, and start with that one. `tint` marks a wall that can be coloured,
// and `wall` is the colour it starts in.
// `backdrops` are the backgrounds a cut-out scene can have, its own one first.
// Scenes with `back` show the back of the shirt in the second place.
// `spots` are where a small print can go, measured on the front print area: 0 is its left or top
// edge and 1 its right or bottom one. `chest` is the middle of the wearer's right and left chest
// and their height. `sleeves` are the point on the outer edge of the right and left one where the
// middle of a print goes, just above the cuff, and how far that edge is turned, in degrees.
// `side` is for a cap or a hard hat: the middle of a print on its left side, its turn and its width.
// `places` are the only ones that can be printed, when that is not all of them: a vest has no sleeves, and a zip or buttons
// where the large print goes. `starts` are the ones a shirt opens with, when that is not the large print.
// `item` is what to call it, when it is not a shirt. `hard` says it has no folds.
// `shapes` is for a board or banner that can have any size. It was rendered in many shapes, each `step` times as
// wide for its height as the one before: so many narrower and so many wider than the one in `sizes`. `measures` are
// sizes to pick from, the first being the one it starts with, and `unit` is what those are in.
// `shaped` names its sample in other shapes, such as samples/kites-tall.webp, with the width over height of each.
// `cuts` says it was photographed whole, but can be cut out: along an "outline" it has for each of its pictures, or
// where its "wall" begins. `stands` says it throws a shadow on the floor and wall behind it, which is a picture too.
// `kind` is the filter a scene is under in the gallery, and `words` are extra words that find it.
// `raised` is for a logo that stands off a wall. It has no pictures of its own, only the wall and the light of `backdrops`,
// and raise.js puts the logo there.
export const scenes = {
  laptop: { label: "Laptop", kind: "screens", words: "website web page app computer notebook macbook desk silver", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  "dark-laptop": { label: "Dark laptop", kind: "screens", words: "website web page app computer notebook macbook desk black", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  monitor: { label: "Monitor", kind: "screens", words: "website web page app desktop computer display imac desk", tint: true, slots: 1, sizes: [["Screen", 2560, 1440]], fit: "fill", samples: ["samples/website.webp"] },
  tablet: { label: "Tablet", kind: "screens", words: "ipad app website recipe kitchen", tint: true, slots: 1, sizes: [["Screen", 2030, 1400]], fit: "fill", samples: ["samples/recipes.webp"] },
  phone: { label: "Phone", kind: "screens", words: "iphone mobile app smartphone website", slots: 1, sizes: [["Screen", 1080, 2340]], fit: "fill", samples: ["samples/bus.webp"] },
  android: { label: "Android phone", kind: "screens", words: "mobile app smartphone samsung pixel website desk", tint: true, slots: 1, sizes: [["Screen", 1080, 2364]], fit: "fill", samples: ["samples/weather.webp"] },
  computer: { label: "1980s computer", kind: "screens", words: "retro vintage old pc desktop crt", tint: true, slots: 1, sizes: [["Screen", 1600, 1200]], fit: "fill", samples: ["samples/desk.webp"] },
  tv: { label: "1970s TV", kind: "screens", words: "television retro vintage old video", tint: true, slots: 1, sizes: [["Screen", 1600, 1200]], fit: "fill", samples: ["samples/night-bus.webp"] },
  billboard: { label: "Billboard", kind: "signs", words: "advert advertising outdoor poster sky road big resizable custom size portrait wide hoarding", slots: 1, sizes: [["Poster", 2800, 1400]], item: "billboard", shapes: [-13, 10], unit: "m", measures: [[6, 3], [12, 4], [12, 3], [4, 3], [3, 3], [4, 6]], cuts: "outline", backdrops: skies, fit: "fill", shaped: { slim: 0.42, tall: 0.667, box: 1, square: 1.35, wide: 3.43, long: 6.81 }, samples: ["samples/kites.webp"] },
  digital: { label: "Street screen", kind: "signs", words: "advert advertising outdoor display kiosk city led", slots: 1, sizes: [["Screen", 1080, 1920]], fit: "fill", samples: ["samples/concert.webp"] },
  banner: { label: "Roll-up banner", kind: "signs", words: "stand event exhibition rollup pull up advert", tint: true, slots: 1, sizes: [["Banner", 1200, 2600]], fit: "fill", samples: ["samples/market.webp"] },
  "banner-studio": { label: "Roll-up, any size", item: "banner", kind: "signs", words: "banner stand event exhibition rollup pull up advert studio plain wide slim resizable custom size", tint: true, slots: 1, sizes: [["Banner", 1300, 2600]], shapes: [-4, 6], unit: "cm", measures: [[100, 200], [60, 160], [85, 200], [120, 200], [150, 200], [200, 200]], cuts: "outline", stands: true, backdrops: rooms, fit: "fill", shaped: { slim: 0.31, narrow: 0.375, broad: 0.6, wide: 0.723, square: 1.056 }, samples: ["samples/stall-mango.webp"] },
  "banner-trio": { label: "Three roll-ups", kind: "signs", words: "banner stand event exhibition rollup pull up advert set row hall concrete", tint: true, slots: 3, sizes: [["Left", 1200, 2750], ["Middle", 1200, 2750], ["Right", 1200, 2750]], fit: "fill", samples: ["samples/stall-lemon.webp", "samples/stall-mango.webp", "samples/stall-melon.webp"] },
  "banner-lobby": { label: "Roll-up, lobby", kind: "signs", words: "banner stand event exhibition rollup pull up advert office reception hotel wood plant", slots: 1, sizes: [["Banner", 1300, 2600]], fit: "fill", samples: ["samples/stall-melon.webp"] },
  "banner-pair": { label: "Two roll-ups", kind: "signs", words: "banner stand event exhibition rollup pull up advert brick night spotlight shop", tint: true, slots: 2, sizes: [["Left", 1200, 2750], ["Right", 1200, 2750]], fit: "fill", samples: ["samples/stall-mango.webp", "samples/stall-lemon.webp"] },
  street: { label: "Street poster", kind: "signs", words: "poster outdoor wall paste advert flyer", slots: 1, sizes: [["Poster", 1400, 2100]], fit: "fill", samples: ["../demo/posters/mango.webp"] },
  frames: { label: "Framed posters", kind: "signs", words: "poster art print gallery wall picture photo", tint: true, slots: 3, sizes: [["Left", 1400, 2100], ["Middle", 2100, 1400], ["Right", 1400, 2100]], fit: "fill", samples: ["lake", "rain", "moth"].map((name) => `../demo/posters/${name}.webp`) },
  tshirt: { label: "T-shirt", kind: "clothing", words: "tee top shirt hanger hanging merch fashion real photo print", tint: true, cloth: "#f3f1ec", backdrops: ["concrete", "none", ...walls], slots: 1, sizes: [["Print", 2400, 3200]], spots: { chest: [0.12, 0.88, 0.03], sleeves: [[-0.557, 0.266, 13], [1.56, 0.181, -16]] }, fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-pair": { label: "T-shirt, front and back", kind: "clothing", words: "tee top shirt merch fashion both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#c9ccd1", cloth: "#f3f1ec", back: true, backdrops: ["plain", "none", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], spots: { chest: [0.1, 0.9, 0.04], sleeves: [[-0.74, 0.249, 29], [1.725, 0.253, -25]] }, fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  "tshirt-ribbed": { label: "T-shirt, ribbed collar", kind: "clothing", words: "front back rib heavy cotton tee top shirt merch fashion both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#d8c9b4", cloth: "#f3f1ec", back: true, backdrops: ["plain", "none", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], spots: { chest: [0.1, 0.9, 0.04], sleeves: [[-0.759, 0.296, 25], [1.749, 0.304, -24]] }, fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  "tshirt-golf": { label: "Golf shirt", kind: "clothing", words: "polo collar buttons pique front back tee t-shirt tshirt top merch uniform work staff team both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#b9c4b4", cloth: "#f3f1ec", back: true, backdrops: ["plain", "none", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], spots: { chest: [0.15, 0.91, -0.12], sleeves: [[-0.795, 0.119, 15], [1.8, 0.116, -14]] }, starts: ["chest-left"], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  vest: { label: "Pocket vest", item: "vest", kind: "clothing", words: "waistcoat gilet sleeveless jacket utility work fishing photographer press reporter safari cargo pockets zip zipper uniform staff team front back both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#aebcc6", cloth: "#f3f1ec", back: true, backdrops: ["plain", "none", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], spots: { chest: [0.02, 0.99, 0.02] }, places: ["chest-left", "chest-right"], starts: ["chest-left"], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  "dress-shirt": { label: "Button-up shirt", kind: "clothing", words: "dress shirt long sleeve sleeves formal office business button down collar cuffs oxford corporate uniform staff team front back both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#c9b8b2", cloth: "#f3f1ec", back: true, backdrops: ["plain", "none", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], spots: { chest: [0.12, 0.883, 0.05], sleeves: [[-0.521, 0.176, 12], [1.495, 0.176, -12]] }, places: ["chest-left", "chest-right", "sleeve-left", "sleeve-right"], starts: ["chest-left"], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  cap: { label: "Cap, all sides", item: "cap", kind: "clothing", words: "hat baseball peak brim headwear dad embroidery merch fashion uniform staff team front side back print", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#c3ccc4", cloth: "#f3f1ec", back: true, slots: 2, sizes: [["Front", 1800, 1200], ["Back", 2000, 800]], spots: { side: [3.98, 0.84, 9, 0.66] }, places: ["front", "side"], fit: "all", samples: ["samples/badge.svg", "samples/badge.svg"], darkSamples: ["logo.svg", "logo.svg"] },
  "cap-front": { label: "Cap, front", item: "cap", kind: "clothing", words: "hat baseball peak brim front headwear dad embroidery merch fashion uniform staff team single alone close up print", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#b9c4cc", cloth: "#f3f1ec", slots: 1, sizes: [["Front", 1800, 1200]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"] },
  "cap-side": { label: "Cap, side", item: "cap", kind: "clothing", words: "hat baseball side left profile headwear dad embroidery merch fashion uniform staff team single alone close up print", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#d5c3b0", cloth: "#f3f1ec", slots: 1, sizes: [["Side", 1800, 1200]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"] },
  "cap-back": { label: "Cap, back", item: "cap", kind: "clothing", words: "hat baseball back strap buckle headwear dad embroidery merch fashion uniform staff team single alone close up print", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#c9c0cc", cloth: "#f3f1ec", slots: 1, sizes: [["Back", 2000, 800]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"] },
  "hard-hat": { label: "Hard hat, all sides", item: "hard hat", hard: true, kind: "clothing", words: "helmet safety construction site builder engineer worker mining industrial ppe uniform staff team plastic front side back print sticker", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#c9c3b6", cloth: "#f3f1ec", back: true, slots: 2, sizes: [["Front", 1920, 1200], ["Back", 2000, 800]], spots: { side: [3.31, 0.06, 0, 0.6] }, places: ["front", "side"], fit: "all", samples: ["samples/badge.svg", "samples/badge.svg"], darkSamples: ["logo.svg", "logo.svg"] },
  "hard-hat-front": { label: "Hard hat, front", item: "hard hat", hard: true, kind: "clothing", words: "helmet safety construction site builder engineer worker mining industrial ppe uniform staff team plastic front single alone close up print sticker", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#b9c4cc", cloth: "#f3f1ec", slots: 1, sizes: [["Front", 1920, 1200]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"] },
  "hard-hat-side": { label: "Hard hat, side", item: "hard hat", hard: true, kind: "clothing", words: "helmet safety construction site builder engineer worker mining industrial ppe uniform staff team plastic left profile single alone close up print sticker", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#d5c3b0", cloth: "#f3f1ec", slots: 1, sizes: [["Side", 1920, 1200]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"] },
  "hard-hat-back": { label: "Hard hat, back", item: "hard hat", hard: true, kind: "clothing", words: "helmet safety construction site builder engineer worker mining industrial ppe uniform staff team plastic strap single alone close up print sticker", tint: true, cuts: "wall", backdrops: ["shot", "none"], wall: "#c3ccc4", cloth: "#f3f1ec", slots: 1, sizes: [["Back", 2000, 800]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"] },
  "tshirt-mannequin-studio": { label: "Mannequin, studio", kind: "clothing", words: "tshirt t-shirt tee shirt worn model merch fashion print", tint: true, cuts: "wall", backdrops: ["shot", "none"], cloth: "#1b1b1d", slots: 1, sizes: [["Print", 2400, 3200]], spots: { chest: [0.12, 0.86, 0.02], sleeves: [[-0.51, 0.203, 18], [1.637, 0.213, -18]] }, fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-mannequin-shop": { label: "Mannequin, shop", kind: "clothing", words: "tshirt t-shirt tee shirt worn model merch fashion store print", cloth: "#f3f1ec", slots: 1, sizes: [["Print", 2400, 3200]], spots: { chest: [0.13, 0.86, 0.02], sleeves: [[-0.631, 0.21, 16], [1.522, 0.211, -15]] }, fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-mannequin-pair": { label: "Mannequin, both sides", kind: "clothing", words: "tshirt t-shirt tee shirt worn model merch fashion front back print", cloth: "#1b1b1d", back: true, slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], spots: { chest: [0.13, 0.86, 0.02], sleeves: [[-0.62, 0.214, 15], [1.536, 0.211, -14]] }, fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  book: { label: "Book", kind: "print", words: "novel cover magazine reading paper", slots: 1, sizes: [["Front cover", 1400, 2100]], fit: "fill", samples: ["../demo/posters/summit.webp"] },
  cards: { label: "Business cards", kind: "print", words: "name card stationery logo branding paper", tint: true, slots: 2, sizes: [["Each card", 2100, 1200]], fit: "all", samples: ["logo.svg"] },
  mug: { label: "Mug", kind: "print", words: "cup coffee tea logo branding gift merch", slots: 1, sizes: [["Print", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
  sign: { label: "Shop sign", kind: "signs", words: "logo branding store storefront street front lightbox", tint: true, slots: 1, sizes: [["Sign", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
  "wall-logo": { label: "3D wall logo", kind: "signs", words: "logo branding letters lettering raised metal gold steel copper brass office reception lobby shop store signage brand name", raised: true, slots: 1, sizes: [["Logo", 2000, 2000]], fit: "all", samples: ["samples/badge.svg"], darkSamples: ["logo.svg"], backdrops: ["wall-slats", "wall-plaster", "wall-dark", "wall-concrete", "wall-brick", "none"] },
};

// What can stand behind a scene that is cut out, like the T-shirt. The concrete is the wall
// in the photo itself, so it already holds the shirt's own shadow.
// `light` is the daylight a sky throws on the board, as red, green and blue.
export const backdrops = {
  shot: { label: "As shot" },
  none: { label: "No background" },
  "wall-plaster": { label: "Plaster" },
  "wall-dark": { label: "Dark wall" },
  "wall-concrete": { label: "Concrete" },
  "wall-slats": { label: "Wood slats" },
  "wall-brick": { label: "Brick" },
  "sky-clear": { label: "Clear sky" },
  "sky-clouds": { label: "Big clouds" },
  "sky-overcast": { label: "Overcast", light: [0.84, 0.88, 0.93] },
  "sky-sunset": { label: "Sunset", light: [0.98, 0.8, 0.64] },
  "sky-dusk": { label: "Dusk", light: [0.36, 0.41, 0.55] },
  "sky-city": { label: "City" },
  "sky-trees": { label: "Trees" },
  "room-gallery": { label: "White room" },
  "room-brick": { label: "Brick room" },
  "room-concrete": { label: "Concrete room" },
  "room-dark": { label: "Dark room" },
  "room-boards": { label: "Green room" },
  "room-fair": { label: "Trade fair" },
  concrete: { label: "Concrete" },
  "window-light": { label: "Window light" },
  terrace: { label: "Terrace" },
  "palm-shade": { label: "Palm shade" },
  plaster: { label: "Plaster" },
  stone: { label: "Stone" },
  "cast-concrete": { label: "Cast concrete" },
  "dark-wall": { label: "Dark wall" },
  brick: { label: "Brick" },
  "white-brick": { label: "White brick" },
  "green-brick": { label: "Green brick" },
  "green-tiles": { label: "Green tiles" },
  "painted-boards": { label: "Painted boards" },
  wood: { label: "Wood" },
  "wood-slats": { label: "Wood slats" },
  "old-wood": { label: "Old wood" },
  "blue-metal": { label: "Blue metal" },
  "lilac-wall": { label: "Lilac wall" },
  plain: { label: "Plain colour" },
};

// What a shirt with `hanger` can hang on. Each has its own pictures, and "none" leaves it floating.
export const hangers = {
  beech: { label: "Beech" },
  walnut: { label: "Walnut" },
  white: { label: "White" },
  black: { label: "Black" },
  wire: { label: "Wire" },
  none: { label: "No hanger" },
};

// Where a shirt can be printed. Left and right are the wearer's, as printers say it.
export const places = {
  front: { label: "Large front" },
  "chest-left": { label: "Left chest" },
  "chest-right": { label: "Right chest" },
  "sleeve-left": { label: "Left sleeve" },
  "sleeve-right": { label: "Right sleeve" },
  side: { label: "Left side" },
};

/** The places on a shirt, cap or hard hat that can be printed, besides its back. */
export const placesOn = (id) => scenes[id].places ?? Object.keys(places).filter((place) => place !== "side");

/** Where a small print goes on a shirt, as `spotGrid` takes it. A sleeve print lies round the outside of the arm. */
export function spotOn(id, place) {
  const [part, side] = place.split("-");
  const { chest, sleeves, side: cap } = scenes[id].spots;
  if (part === "side") return { u: cap[0], v: cap[1], w: cap[3], turn: cap[2], round: 0 };
  const at = side === "left" ? 1 : 0;
  if (part === "chest") return { u: chest[at], v: chest[2], w: 0.27, turn: 0, round: 0 };
  const [u, v, turn] = sleeves[at];
  return { u, v, w: 0.22, turn, round: at ? 1 : -1 };
}

// The small prints shown until someone adds their own, for light and dark shirts.
export const badges = { light: "samples/badge.svg", dark: "logo.svg" };

const kept = new Map();

/** Loads an image and waits until it is ready to draw. */
export async function openImage(address) {
  const image = new Image();
  image.src = address;
  await image.decode();
  return image;
}

/** Loads the picture behind a cut-out scene. Plain has none: the wall colour is all there is. */
export async function openBackdrop(id, name, framing, small = false) {
  if (name === "plain") return { image: null, shadow: true };
  const size = small ? "-small" : "";
  if (/^(sky|room)-/.test(name)) return { image: await openOnce(`backdrops/${name}-${framing}${size}.webp`), light: backdrops[name].light, dim: name.startsWith("sky") ? 0.6 : 1 };
  if (name === "concrete") return { image: await openOnce(`scenes/${id}/${framing}${size}-concrete.webp`), shadow: false, fixed: true };
  return { image: await openOnce(`backdrops/${name}${size}.webp`), shadow: true };
}

// How much of a room the camera shows for a banner of this width over height. See span_of in rooms.py.
const shows = (framing, ratio) => (framing === "tall" ? Math.max(3.35, ((1.95 * ratio + 0.05) / 0.74) * 1.5) : Math.max(3.8, (1.95 * ratio + 0.05) / 0.56));
export function zoomOf(id, framing, ratio) {
  const { ratio: near, stretch } = shapeOf(id, ratio);
  return shows(framing, near / stretch) / shows(framing, drawn(id, scenes[id].shapes[1]));
}

/** The shadow a banner throws on the floor and wall behind it. */
export const openShade = (id, framing) => openOnce(`scenes/${id}/${framing}-shade.webp`);

/** Loads the outline of a scene, to put something else behind it or nothing at all. */
export const openOutline = (id, framing, small = false) => openOnce(`scenes/${id}/${framing}${small ? "-small" : ""}-outline.webp`);

/** Loads one image once. A failed load is forgotten, so it can be tried again. */
export function openOnce(address) {
  if (!kept.has(address)) kept.set(address, openImage(address).catch((error) => (kept.delete(address), Promise.reject(error))));
  return kept.get(address);
}

/** Loads a sample design. The page shows the T-shirt prints small, so there it uses lighter copies. */
export const openSample = (address, small = false) => openOnce(small ? address.replace(/^(samples\/tee-\w+)\.webp$/, "$1-medium.webp") : address);

const ready = new Set();

/** Whether a scene can be shown at once. */
export const isReady = (id, framing, small = false) => ready.has(`${id}/${framing}${small ? "-small" : ""}`);

/** The sample that suits a board of this width over height best. */
export function sampleFor(id, ratio) {
  const { shaped, samples, sizes } = scenes[id];
  const off = (value) => Math.abs(Math.log(value / ratio));
  const [name, closest] = Object.entries(shaped).sort(([, a], [, b]) => off(a) - off(b))[0];
  return off(closest) < off(sizes[0][1] / sizes[0][2]) ? samples[0].replace(".webp", `-${name}.webp`) : samples[0];
}

const step = 1.15;
const drawn = (id, at) => (scenes[id].sizes[0][1] / scenes[id].sizes[0][2]) * step ** at;

/**
 * The render that comes closest to a board of this width over height. `stretch` is how much wider the picture has to
 * be made to fit exactly, never more than a few percent. `ratio` is the shape the board then has: the one asked
 * for, or the narrowest or widest there is.
 */
export function shapeOf(id, ratio) {
  const [least, most] = scenes[id].shapes;
  const at = Math.min(most, Math.max(least, Math.round(Math.log(ratio / drawn(id, 0)) / Math.log(step))));
  const stretch = Math.min(step ** 0.5, Math.max(step ** -0.5, ratio / drawn(id, at)));
  return { name: at ? `-r${Math.round(drawn(id, at) * 100)}` : "", stretch, ratio: drawn(id, at) * stretch };
}

const lit = (id) => openJson(`scenes/${id}/raised.json`);
const openJson = (address) => {
  if (!kept.has(address)) kept.set(address, fetch(address).then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error(`${address} is missing`)))).catch((error) => (kept.delete(address), Promise.reject(error))));
  return kept.get(address);
};

/** Loads the pictures of what the letters are made of. */
export async function openFinish(name) {
  const { relief, skin } = finishes[name];
  const [fine, own] = await Promise.all([openOnce(`finishes/maps/${relief}.webp`), skin ? openOnce(`finishes/maps/${skin}.webp`) : null]);
  return { relief: fine, skin: own };
}

/** Loads a wall for a raised logo, as the wide or the tall camera saw it, with the light that falls on it. */
async function openWall(id, pose, small) {
  const key = `${id}/${pose}${small ? "-small" : ""}`;
  const [framing, wall] = pose.split("-");
  const [light, sun, room, sunOn, roomOn, around] = await Promise.all([lit(id), openOnce(`scenes/${key}-sun.webp`), openOnce(`scenes/${key}-room.webp`), ...["sun-on", "room-on", "around"].map((name) => openOnce(`scenes/${id}/${name}.webp`))]);
  ready.add(key);
  return { light, sun, room, sunOn, roomOn, around, framing, lens: light.lenses[framing], hue: light.hue[wall] };
}

/** Which pictures of a scene to use, from the wide or the tall camera: with a hanger or without, and in which shape. */
export const posed = (id, framing, hanger, ratio) => (scenes[id].shapes && ratio ? framing + shapeOf(id, ratio).name : scenes[id].hanger && hanger !== "none" ? `${framing}-${hanger}` : framing);

/** All the pictures a scene has. */
export function framings(id) {
  const [least, most] = scenes[id].shapes ?? [0, -1];
  const shapes = Array.from({ length: most - least + 1 }, (_, at) => drawn(id, least + at));
  return ["wide", "tall"].flatMap((framing) => [...new Set([...Object.keys(hangers).map((hanger) => posed(id, framing, hanger)), ...shapes.map((ratio) => posed(id, framing, "none", ratio))])]);
}

/**
 * Loads the renders for a scene, from the wide or the tall camera. The small ones are
 * far lighter and sharp enough for the page; downloads use the full ones.
 */
export function openScene(id, framing, small = false) {
  if (scenes[id].raised) return openWall(id, framing, small);
  const key = `${id}/${framing}${small ? "-small" : ""}`;
  if (!kept.has(key)) {
    const at = (name) => openImage(`scenes/${key}-${name}.webp`);
    const file = fetch(`scenes/${id}/${framing}.json`).then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error(`${key} is missing`))));
    const loading = Promise.all([file, at("white"), at("black"), at("masks"), scenes[id].tint ? at("wall") : null]).then(([meta, white, black, masks, wall]) => {
      ready.add(key);
      return { meta: { ...meta, slots: meta.slots.map((slot) => (slot.points ? slot : unpackPoints(slot))), width: white.naturalWidth, height: white.naturalHeight }, white, black, masks, wall };
    });
    kept.set(key, loading.catch((error) => (kept.delete(key), Promise.reject(error))));
  }
  return kept.get(key);
}
