const wall = document.querySelector("mockup-gallery");
const settings = document.querySelector(".settings");
const files = document.querySelector("#files");
const reset = document.querySelector("#reset");
const note = document.querySelector("#note");
const code = document.querySelector("#code");
const copy = document.querySelector("#copy");

const posters = () => [...wall.querySelectorAll(":scope > img")];
const samples = posters();
const startNote = note.textContent;
let addresses = [];

function showCode() {
  code.textContent = [
    '<script type="module" src="mockup-gallery.js"></script>',
    "",
    `<mockup-gallery wall="${settings.wall.value}" frame="${settings.frame.value}">`,
    ...posters()
      .slice(0, 3)
      .map((_, index) => `  <img src="poster-${index + 1}.jpg" alt="Describe the poster">`),
    "</mockup-gallery>",
  ].join("\n");
}

function swap(images) {
  posters().forEach((image) => image.remove());
  wall.append(...images);
  addresses.forEach((address) => URL.revokeObjectURL(address));
  addresses = [];
  showCode();
}

// Browsers can say a file is an image and still not be able to show it.
async function load(file) {
  const image = new Image();
  image.alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return image;
  } catch {
    URL.revokeObjectURL(image.src);
    return null;
  }
}

async function hangFiles(list) {
  const chosen = [...list].slice(0, 24);
  if (!chosen.length) return;
  note.textContent = "Hanging your images…";
  const images = (await Promise.all(chosen.map(load))).filter(Boolean);
  if (!images.length) {
    note.textContent = "None of those files could be opened as images. Try JPG, PNG or WebP.";
    return;
  }
  swap(images);
  addresses = images.map((image) => image.src);
  reset.hidden = false;
  const unreadable = chosen.length - images.length;
  const extra = list.length - chosen.length;
  note.textContent =
    `${images.length} ${images.length === 1 ? "image is" : "images are"} on the wall.` +
    (unreadable ? ` ${unreadable} could not be opened.` : "") +
    (extra ? ` ${extra} left out, because this demo hangs up to 24.` : "");
  wall.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

settings.addEventListener("change", ({ target }) => {
  wall.setAttribute(target.name, target.value);
  showCode();
});
// A reload keeps the old choice in some browsers, so match the wall to the form.
for (const name of ["wall", "frame"]) wall.setAttribute(name, settings[name].value);

files.addEventListener("change", async () => {
  await hangFiles(files.files);
  files.value = "";
});
reset.addEventListener("click", () => {
  swap(samples);
  reset.hidden = true;
  note.textContent = startNote;
  files.focus();
});

let depth = 0;
const carriesFiles = (event) => event.dataTransfer?.types.includes("Files");
wall.addEventListener("dragenter", (event) => {
  if (!carriesFiles(event)) return;
  depth++;
  wall.classList.add("dropping");
});
wall.addEventListener("dragleave", (event) => {
  if (!carriesFiles(event)) return;
  depth = Math.max(0, depth - 1);
  if (!depth) wall.classList.remove("dropping");
});
wall.addEventListener("dragover", (event) => carriesFiles(event) && event.preventDefault());
wall.addEventListener("drop", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  depth = 0;
  wall.classList.remove("dropping");
  void hangFiles(event.dataTransfer.files);
});

copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = "Copied";
  } catch {
    getSelection().selectAllChildren(code);
    copy.textContent = "Selected, press Ctrl+C";
  }
  setTimeout(() => (copy.textContent = "Copy code"), 2000);
});

showCode();
