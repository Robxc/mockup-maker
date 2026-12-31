import { unpackPoints } from "./mesh.js";

// The photographed scenes. `slots` is how many images each one holds, and
// `sizes` gives the best size in pixels for each, in the same order. Scenes with `cloth`
// can be dyed any colour, and start with that one. `tint` marks a wall that can be coloured,
// and `wall` is the colour it starts in.
// Scenes with `back` show the back of the shirt in the second place.
export const scenes = {
  laptop: { label: "Laptop", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  "dark-laptop": { label: "Dark laptop", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  monitor: { label: "Monitor", tint: true, slots: 1, sizes: [["Screen", 2560, 1440]], fit: "fill", samples: ["samples/website.webp"] },
  tablet: { label: "Tablet", tint: true, slots: 1, sizes: [["Screen", 2030, 1400]], fit: "fill", samples: ["samples/recipes.webp"] },
  phone: { label: "Phone", slots: 1, sizes: [["Screen", 1080, 2340]], fit: "fill", samples: ["samples/bus.webp"] },
  android: { label: "Android phone", tint: true, slots: 1, sizes: [["Screen", 1080, 2364]], fit: "fill", samples: ["samples/weather.webp"] },
  computer: { label: "1980s computer", tint: true, slots: 1, sizes: [["Screen", 1600, 1200]], fit: "fill", samples: ["samples/desk.webp"] },
  tv: { label: "1970s TV", tint: true, slots: 1, sizes: [["Screen", 1600, 1200]], fit: "fill", samples: ["samples/night-bus.webp"] },
  billboard: { label: "Billboard", slots: 1, sizes: [["Poster", 2800, 1400]], fit: "fill", samples: ["samples/kites.webp"] },
  digital: { label: "Street screen", slots: 1, sizes: [["Screen", 1080, 1920]], fit: "fill", samples: ["samples/concert.webp"] },
  banner: { label: "Roll-up banner", tint: true, slots: 1, sizes: [["Banner", 1200, 2600]], fit: "fill", samples: ["samples/market.webp"] },
  street: { label: "Street poster", slots: 1, sizes: [["Poster", 1400, 2100]], fit: "fill", samples: ["../demo/posters/mango.webp"] },
  frames: { label: "Framed posters", tint: true, slots: 3, sizes: [["Left", 1400, 2100], ["Middle", 2100, 1400], ["Right", 1400, 2100]], fit: "fill", samples: ["lake", "rain", "moth"].map((name) => `../demo/posters/${name}.webp`) },
  tshirt: { label: "T-shirt", tint: true, cloth: "#f3f1ec", backdrops: ["concrete", "plaster", "brick", "white-brick", "wood", "plain"], slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-sun": { label: "T-shirt, sunlight", cloth: "#f3f1ec", slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-brick": { label: "T-shirt, brick", tint: true, wall: "#7fa08c", cloth: "#f3f1ec", slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-pair": { label: "T-shirt, both sides", tint: true, wall: "#a9b3ee", cloth: "#a8322d", back: true, slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  "tshirt-mannequin-studio": { label: "Mannequin, studio", tint: true, cloth: "#1b1b1d", slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-mannequin-shop": { label: "Mannequin, shop", cloth: "#f3f1ec", slots: 1, sizes: [["Print", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp"] },
  "tshirt-mannequin-pair": { label: "Mannequin, both sides", cloth: "#1b1b1d", back: true, slots: 2, sizes: [["Front", 2400, 3200], ["Back", 2400, 3200]], fit: "all", samples: ["samples/tee-sun.webp", "samples/tee-sun.webp"], darkSamples: ["samples/tee-radio.webp", "samples/tee-fish.webp"] },
  book: { label: "Book", slots: 1, sizes: [["Front cover", 1400, 2100]], fit: "fill", samples: ["../demo/posters/summit.webp"] },
  cards: { label: "Business cards", tint: true, slots: 2, sizes: [["Each card", 2100, 1200]], fit: "all", samples: ["logo.svg"] },
  mug: { label: "Mug", slots: 1, sizes: [["Print", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
  sign: { label: "Shop sign", tint: true, slots: 1, sizes: [["Sign", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
};

// What can stand behind a scene that is cut out, like the T-shirt. The concrete is the wall
// in the photo itself, so it already holds the shirt's own shadow.
export const backdrops = {
  concrete: { label: "Concrete" },
  plaster: { label: "Plaster" },
  brick: { label: "Brick" },
  "white-brick": { label: "White brick" },
  wood: { label: "Wood" },
  plain: { label: "Plain colour" },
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

// The page asks for the first scene's file before this code has arrived. See index.html.
function openFile(address) {
  const early = globalThis.early?.[address];
  if (early) delete globalThis.early[address];
  return early ?? fetch(address);
}

const ready = new Set();

/** Whether a scene can be shown at once. */
export const isReady = (id, framing, small = false) => ready.has(`${id}/${framing}${small ? "-small" : ""}`);

/**
 * Loads the renders for a scene, from the wide or the tall camera. The small ones are
 * far lighter and sharp enough for the page; downloads use the full ones.
 */
export function openScene(id, framing, small = false) {
  const key = `${id}/${framing}${small ? "-small" : ""}`;
  if (!kept.has(key)) {
    const at = (name) => openImage(`scenes/${key}-${name}.webp`);
    const file = openFile(`scenes/${id}/${framing}.json`).then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error(`${key} is missing`))));
    const loading = Promise.all([file, at("white"), at("black"), at("masks"), scenes[id].tint ? at("wall") : null]).then(([meta, white, black, masks, wall]) => {
      ready.add(key);
      return { meta: { ...meta, slots: meta.slots.map((slot) => (slot.points ? slot : unpackPoints(slot))), width: white.naturalWidth, height: white.naturalHeight }, white, black, masks, wall };
    });
    kept.set(key, loading.catch((error) => (kept.delete(key), Promise.reject(error))));
  }
  return kept.get(key);
}
