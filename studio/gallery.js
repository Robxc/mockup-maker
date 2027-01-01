import { kinds, scenes } from "./scenes.js";

// The T-shirt in 3D has a page of its own, but people look for it here too.
const others = {
  "shirt-3d": { label: "T-shirt in 3D", kind: "clothing", words: "shirt tee top turn rotate spin sleeve video clip merch fashion", note: "Turn it, print all round", href: "shirt/index.html", picture: "shirt/card.webp" },
};

const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'-]/g, "");

/** Whether every word someone typed starts a word that belongs to this mockup. "Laptops" finds the laptop too. */
export function matches({ label, kind, words }, query) {
  const own = plain(`${label} ${kinds[kind]} ${words}`).split(/[\s,]+/);
  return plain(query).split(/[\s,]+/).filter(Boolean).every((word) => own.some((each) => each.startsWith(word) || (word.length > 3 && word.endsWith("s") && each.startsWith(word.slice(0, -1)))));
}

/** One of each kind in turn, so that the first screen shows what there is. */
export function mixed(list) {
  const rows = Object.keys(kinds).map((kind) => list.filter((each) => each.kind === kind));
  return Array.from({ length: Math.max(...rows.map((row) => row.length)) }, (_, at) => rows.map((row) => row[at])).flat().filter(Boolean);
}

/** What one card says under its name. */
const note = ({ slots, sizes, back, shapes, places }) => (shapes ? "Any size you type in" : places?.includes("side") ? "Front, side and back" : back ? "Front and back" : slots > 1 ? `${slots} images` : `${sizes[0][1]} × ${sizes[0][2]} px`);

/** Phones get lighter photos. The same widths are in index.html, for the photos it asks for early. */
export const sources = (picture) => ({ sizes: "(max-width: 560px) 46vw, 340px", srcset: `${picture.replace(".webp", "-small.webp")} 400w, ${picture} 720w`, src: picture });

/** Every card, in the order of the page. */
export function entries() {
  const own = Object.entries(scenes).map(([id, scene]) => ({ id, ...scene, note: note(scene), href: `#${id}`, picture: `scenes/${id}/card.webp` }));
  const shirt = own.findIndex(({ id }) => id === "tshirt") + 1;
  return mixed([...own.slice(0, shirt), ...Object.entries(others).map(([id, other]) => ({ id, ...other })), ...own.slice(shirt)]);
}

/** Builds the gallery. `expect` is called with a mockup's name when someone is about to choose it. */
export function createGallery(expect) {
  const gallery = document.querySelector("#gallery");
  const search = gallery.querySelector("#search");
  const filters = gallery.querySelector("#kinds");
  const found = gallery.querySelector("#found");
  const none = gallery.querySelector("#none");

  const all = entries().map((entry, at) => {
    const item = document.createElement("li");
    const link = Object.assign(document.createElement("a"), { href: entry.href });
    link.dataset.scene = entry.id;
    const picture = Object.assign(new Image(), { width: 720, height: 480, alt: "" });
    // The first ones are on the screen at once. The rest load as they come into view.
    if (at < 4) picture.fetchPriority = "high";
    else picture.loading = "lazy";
    Object.assign(picture, sources(entry.picture));
    link.append(picture, Object.assign(document.createElement("strong"), { textContent: entry.label }), Object.assign(document.createElement("small"), { textContent: entry.note }));
    item.append(link);
    return { entry, item, link };
  });
  gallery.querySelector("#cards").append(...all.map(({ item }) => item));

  filters.innerHTML = Object.entries({ "": "All", ...kinds })
    .map(([kind, label]) => `<label class="choice"><input type="radio" name="kind" value="${kind}"${kind ? "" : " checked"}><span>${label}</span></label>`)
    .join("");

  function show() {
    const kind = filters.querySelector(":checked").value;
    let count = 0;
    for (const { entry, item } of all) {
      item.hidden = !((!kind || entry.kind === kind) && matches(entry, search.value));
      if (!item.hidden) count++;
    }
    found.textContent = `${count} ${count === 1 ? "mockup" : "mockups"}`;
    none.hidden = count > 0;
    if (!count) none.querySelector("p").textContent = `Nothing here matches${search.value.trim() ? ` “${search.value.trim()}”` : ""}${kind ? ` in ${kinds[kind].toLowerCase()}` : ""}.`;
    gallery.scrollTop = 0;
  }
  search.addEventListener("input", show);
  // Enter closes the keyboard on a phone, so the results can be seen.
  search.addEventListener("keydown", ({ key }) => key === "Enter" && search.blur());
  filters.addEventListener("input", show);
  none.querySelector("button").addEventListener("click", () => {
    search.value = "";
    filters.querySelector("input").checked = true;
    show();
    search.focus();
  });
  show();

  // Resting on a card, or touching it, starts loading what it opens.
  let resting = 0;
  for (const { entry, link } of all) {
    if (!(entry.id in scenes)) continue;
    link.addEventListener("pointerenter", ({ pointerType }) => {
      if (pointerType === "mouse") resting = setTimeout(expect, 120, entry.id);
    });
    link.addEventListener("pointerleave", () => clearTimeout(resting));
    link.addEventListener("pointerdown", () => expect(entry.id));
    link.addEventListener("focus", () => link.matches(":focus-visible") && expect(entry.id));
  }

  let place = 0;
  gallery.addEventListener("scroll", () => (place = gallery.scrollTop), { passive: true });
  return {
    /** Puts the page back where it was left, with the mockup that was open in focus. */
    restore(id) {
      const kept = place;
      all.find(({ entry }) => entry.id === id)?.link.focus({ preventScroll: true });
      gallery.scrollTop = kept;
    },
    /** The small photo of a mockup, if it has already loaded. */
    picture(id) {
      const image = all.find(({ entry }) => entry.id === id)?.link.firstChild;
      return image?.complete && image.naturalWidth ? image : null;
    },
  };
}
