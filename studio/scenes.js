import { unpackPoints } from "./mesh.js";

// The walls any cut-out scene can hang on.
const walls = ["window-light", "terrace", "palm-shade", "plaster", "stone", "cast-concrete", "dark-wall", "brick", "white-brick", "green-brick", "green-tiles", "painted-boards", "wood", "wood-slats", "old-wood", "blue-metal", "lilac-wall", "plain"];

// The filters in the gallery.
export const kinds = { screens: "Screens", signs: "Signs and posters", clothing: "Clothing", print: "Print and gifts" };

// The photographed scenes. `slots` is how many images each one holds, and
// `sizes` gives the best size in pixels for each, in the same order. Scenes with `cloth`
// can be dyed any colour, and start with that one. `tint` marks a wall that can be coloured,
// and `wall` is the colour it starts in.
// `backdrops` are the backgrounds a cut-out scene can have, its own one first.
// Scenes with `back` show the back of the shirt in the second place.
// `kind` is the filter a scene is under in the gallery, and `words` are extra words that find it.
export const scenes = {
  laptop: { label: "Laptop", kind: "screens", words: "website web page app computer notebook macbook desk silver", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  "dark-laptop": { label: "Dark laptop", kind: "screens", words: "website web page app computer notebook macbook desk black", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  monitor: { label: "Monitor", kind: "screens", words: "website web page app desktop computer display imac desk", tint: true, slots: 1, sizes: [["Screen", 2560, 1440]], fit: "fill", samples: ["samples/website.webp"] },
  tablet: { label: "Tablet", kind: "screens", words: "ipad app website recipe kitchen", tint: true, slots: 1, sizes: [["Screen", 2030, 1400]], fit: "fill", samples: ["samples/recipes.webp"] },
  phone: { label: "Phone", kind: "screens", words: "iphone mobile app smartphone website", slots: 1, sizes: [["Screen", 1080, 2340]], fit: "fill", samples: ["samples/bus.webp"] },
  android: { label: "Android phone", kind: "screens", words: "mobile app smartphone samsung pixel website desk", tint: true, slots: 1, sizes: [["Screen", 1080, 2364]], fit: "fill", samples: ["samples/weather.webp"] },
  computer: { label: "1980s computer", kind: "screens", words: "retro vintage old pc desktop crt", tint: true, slots: 1, sizes: [["Screen", 1600, 1200]], fit: "fill", samples: ["samples/desk.webp"] },
  tv: { label: "1970s TV", kind: "screens", words: "television retro vintage old video", tint: true, slots: 1, sizes: [["Screen", 1600, 1200]], fit: "fill", samples: ["samples/night-bus.webp"] },
  billboard: { label: "Billboard", kind: "signs", words: "advert advertising outdoor poster sky road big", slots: 1, sizes: [["Poster", 2800, 1400]], fit: "fill", samples: ["samples/kites.webp"] },
  digital: { label: "Street screen", kind: "signs", words: "advert advertising outdoor display kiosk city led", slots: 1, sizes: [["Screen", 1080, 1920]], fit: "fill", samples: ["samples/concert.webp"] },
  banner: { label: "Roll-up banner", kind: "signs", words: "stand event exhibition rollup pull up advert", tint: true, slots: 1, sizes: [["Banner", 1200, 2600]], fit: "fill", samples: ["samples/market.webp"] },
  street: { label: "Street poster", kind: "signs", words: "poster outdoor wall paste advert flyer", slots: 1, sizes: [["Poster", 1400, 2100]], fit: "fill", samples: ["../demo/posters/mango.webp"] },
  frames: { label: "Framed posters", kind: "signs", words: "poster art print gallery wall picture photo", tint: true, slots: 3, sizes: [["Left", 1400, 2100], ["Middle", 2100, 1400], ["Right", 1400, 2100]], fit: "fill", samples: ["lake", "rain", "moth"].map((name) => `../demo/posters/${name}.webp`) },
  tshirt: { label: "T-shirt", kind: "clothing", words: "tee top shirt hanger hanging merch fashion real photo print", tint: true, cloth: "#f3f1ec", backdrops: ["concrete", ...walls], slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-pair": { label: "T-shirt, front and back", kind: "clothing", words: "tee top shirt merch fashion both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#c9ccd1", cloth: "#f3f1ec", back: true, backdrops: ["plain", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  "tshirt-ribbed": { label: "T-shirt, ribbed collar", kind: "clothing", words: "front back rib heavy cotton tee top shirt merch fashion both sides pair hanger hanging floating print", tint: true, hanger: true, wall: "#d8c9b4", cloth: "#f3f1ec", back: true, backdrops: ["plain", ...walls], slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  "tshirt-mannequin-studio": { label: "Mannequin, studio", kind: "clothing", words: "tshirt t-shirt tee shirt worn model merch fashion print", tint: true, cloth: "#1b1b1d", slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-mannequin-shop": { label: "Mannequin, shop", kind: "clothing", words: "tshirt t-shirt tee shirt worn model merch fashion store print", cloth: "#f3f1ec", slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-mannequin-pair": { label: "Mannequin, both sides", kind: "clothing", words: "tshirt t-shirt tee shirt worn model merch fashion front back print", cloth: "#1b1b1d", back: true, slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  book: { label: "Book", kind: "print", words: "novel cover magazine reading paper", slots: 1, sizes: [["Front cover", 1400, 2100]], fit: "fill", samples: ["../demo/posters/summit.webp"] },
  cards: { label: "Business cards", kind: "print", words: "name card stationery logo branding paper", tint: true, slots: 2, sizes: [["Each card", 2100, 1200]], fit: "all", samples: ["logo.svg"] },
  mug: { label: "Mug", kind: "print", words: "cup coffee tea logo branding gift merch", slots: 1, sizes: [["Print", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
  sign: { label: "Shop sign", kind: "signs", words: "logo branding store storefront street front lightbox", tint: true, slots: 1, sizes: [["Sign", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
};

// What can stand behind a scene that is cut out, like the T-shirt. The concrete is the wall
// in the photo itself, so it already holds the shirt's own shadow.
export const backdrops = {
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
  if (name === "concrete") return { image: await openOnce(`scenes/${id}/${framing}${size}-concrete.webp`), shadow: false, fixed: true };
  return { image: await openOnce(`backdrops/${name}${size}.webp`), shadow: true };
}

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

/** Which pictures of a scene to use, from the wide or the tall camera: with a hanger, or without. */
export const posed = (id, framing, hanger) => (scenes[id].hanger && hanger !== "none" ? `${framing}-${hanger}` : framing);

/** All the pictures a scene has. */
export const framings = (id) => ["wide", "tall"].flatMap((framing) => [...new Set(Object.keys(hangers).map((hanger) => posed(id, framing, hanger)))]);

/**
 * Loads the renders for a scene, from the wide or the tall camera. The small ones are
 * far lighter and sharp enough for the page; downloads use the full ones.
 */
export function openScene(id, framing, small = false) {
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
