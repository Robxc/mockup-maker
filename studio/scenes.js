// The photographed scenes. `slots` is how many images each one holds, and
// `sizes` gives the best size in pixels for each, in the same order.
export const scenes = {
  laptop: { label: "Laptop", tint: true, slots: 1, sizes: [["Screen", 1920, 1200]], fit: "fill", samples: ["samples/website.webp"] },
  phone: { label: "Phone", slots: 1, sizes: [["Screen", 1080, 2340]], fit: "fill", samples: ["samples/bus.webp"] },
  frames: { label: "Framed posters", tint: true, slots: 3, sizes: [["Left", 1400, 2100], ["Middle", 2100, 1400], ["Right", 1400, 2100]], fit: "fill", samples: ["lake", "rain", "moth"].map((name) => `../demo/posters/${name}.webp`) },
  street: { label: "Street poster", slots: 1, sizes: [["Poster", 1400, 2100]], fit: "fill", samples: ["../demo/posters/mango.webp"] },
  book: { label: "Book", slots: 1, sizes: [["Front cover", 1400, 2100]], fit: "fill", samples: ["../demo/posters/summit.webp"] },
  cards: { label: "Business cards", tint: true, slots: 2, sizes: [["Each card", 2100, 1200]], fit: "all", samples: ["logo.svg"] },
  mug: { label: "Mug", slots: 1, sizes: [["Print", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
  sign: { label: "Shop sign", tint: true, slots: 1, sizes: [["Sign", 2000, 2000]], fit: "all", samples: ["logo.svg"] },
};

const kept = new Map();

/** Loads an image and waits until it is ready to draw. */
export async function openImage(address) {
  const image = new Image();
  image.src = address;
  await image.decode();
  return image;
}

/** Loads one image once. A failed load is forgotten, so it can be tried again. */
export function openOnce(address) {
  if (!kept.has(address)) kept.set(address, openImage(address).catch((error) => (kept.delete(address), Promise.reject(error))));
  return kept.get(address);
}

/**
 * Loads the renders for a scene, from the wide or the tall camera. The small ones are
 * far lighter and sharp enough for the page; downloads use the full ones.
 */
export function openScene(id, framing, small = false) {
  const key = `${id}/${framing}${small ? "-small" : ""}`;
  if (!kept.has(key)) {
    const at = (name) => openImage(`scenes/${key}-${name}.webp`);
    const loading = fetch(`scenes/${id}/${framing}.json`)
      .then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error(`${key} is missing`))))
      .then(async (meta) => {
        const [white, black, masks, wall] = await Promise.all([at("white"), at("black"), at("masks"), meta.wall ? at("wall") : null]);
        return { meta: { ...meta, width: white.naturalWidth, height: white.naturalHeight }, white, black, masks, wall };
      });
    kept.set(key, loading.catch((error) => (kept.delete(key), Promise.reject(error))));
  }
  return kept.get(key);
}
