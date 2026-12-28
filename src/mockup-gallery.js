import { castShadow, hang } from "./geometry.js";

const icon = (path) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

const template = document.createElement("template");
template.innerHTML = `
<style>
  :host {
    --wall: #d8d0c2;
    --wall-text: #1c1a17;
    --shade: 38 26 14;
    --shade-strength: 0.62;
    --frame-light: #3a3531;
    --frame-dark: #12100e;
    --mat: #faf8f3;
    --focus: #0b5fff;
    position: relative;
    display: block;
    overflow: hidden;
    isolation: isolate;
    padding: clamp(28px, 5vw, 72px) clamp(20px, 5vw, 72px) clamp(44px, 7vw, 96px);
    background: var(--wall);
    color: var(--wall-text);
  }
  :host([hidden]) { display: none; }
  :host([wall="ink"]) {
    --wall: #2b3a42; --wall-text: #f4f1ea; --shade: 4 9 13; --shade-strength: 0.86; --focus: #ffd45c;
  }
  :host([wall="clay"]) {
    --wall: #b9573a; --wall-text: #fff6ec; --shade: 48 12 4; --shade-strength: 0.72; --focus: #fff;
  }
  :host([frame="oak"]) { --frame-light: #d0a067; --frame-dark: #97683a; }
  :host([frame="white"]) { --frame-light: #ffffff; --frame-dark: #d9d6cf; }

  /* One large soft pool of light, moved with a transform so it never repaints. */
  .pool {
    position: absolute;
    z-index: -1;
    left: 0;
    top: 0;
    width: 400vmax;
    height: 400vmax;
    margin: -200vmax 0 0 -200vmax;
    background: radial-gradient(closest-side,
      rgb(255 244 220 / 0.34) 0, rgb(255 244 220 / 0) 13%,
      rgb(var(--shade) / 0) 13%, rgb(var(--shade) / calc(var(--shade-strength) * 0.6)) 32%,
      rgb(var(--shade) / var(--shade-strength)) 60%);
    pointer-events: none;
    will-change: transform;
  }
  .row { position: relative; margin: 0; padding: 0; list-style: none; }
  .hung { position: absolute; }
  .shadow {
    position: absolute;
    inset: 2px;
    background: rgb(var(--shade) / 0.62);
    filter: blur(9px);
    will-change: transform;
  }
  .frame {
    all: unset;
    position: relative;
    box-sizing: border-box;
    display: block;
    width: 100%;
    height: 100%;
    padding: var(--border);
    background: linear-gradient(145deg, var(--frame-light), var(--frame-dark));
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12);
    cursor: zoom-in;
  }
  .frame:focus-visible { outline: 3px solid var(--focus); outline-offset: 5px; }
  .mat {
    display: grid;
    box-sizing: border-box;
    height: 100%;
    padding: var(--mat-width);
    background: var(--mat);
    box-shadow: inset 1px 2px 5px rgb(0 0 0 / 0.38);
  }
  ::slotted(img) {
    display: block !important;
    width: 100% !important;
    height: 100% !important;
    min-height: 0;
    object-fit: cover;
    color: #1c1a17;
    font: 500 13px/1.3 system-ui, sans-serif;
  }
  .dim {
    position: absolute;
    inset: 0;
    background: rgb(var(--shade));
    opacity: 0;
    pointer-events: none;
    will-change: opacity;
  }

  dialog {
    box-sizing: border-box;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: transparent;
    color: #f7f4ee;
  }
  dialog::backdrop { background: rgb(14 12 10 / 0.94); }
  .stage { display: grid; grid-template-rows: minmax(0, 1fr) auto; height: 100%; }
  .view { display: grid; place-items: center; min-height: 0; padding: 24px 24px 8px; }
  .view img { display: block; max-width: 100%; max-height: 100%; min-height: 0; object-fit: contain; }
  .bar { display: flex; align-items: center; gap: 8px; padding: 12px 20px 20px; }
  .bar p { flex: 1; margin: 0; font-size: 16px; font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
  .bar button {
    display: grid;
    flex: none;
    place-items: center;
    width: 48px;
    height: 48px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.12);
    color: inherit;
    cursor: pointer;
  }
  .bar button:hover { background: rgb(255 255 255 / 0.24); }
  .bar button:focus-visible { outline: 3px solid #ffd45c; outline-offset: 2px; }
</style>
<div class="pool" part="light"></div>
<slot name="title"></slot>
<ul class="row" role="list" part="wall"></ul>
<dialog aria-label="Poster viewer">
  <div class="stage">
    <div class="view"><img alt=""></div>
    <div class="bar">
      <p aria-live="polite"></p>
      <button type="button" data-step="-1" aria-label="Previous poster">${icon("M15 5l-7 7 7 7")}</button>
      <button type="button" data-step="1" aria-label="Next poster">${icon("M9 5l7 7-7 7")}</button>
      <button type="button" data-close aria-label="Close">${icon("M6 6l12 12M18 6L6 18")}</button>
    </div>
  </div>
</dialog>`;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (min, value, max) => Math.min(max, Math.max(min, value));

/**
 * <mockup-gallery> hangs the images inside it as framed posters under a lamp that
 * follows the pointer.
 *
 * Attributes: wall="plaster | ink | clay", frame="black | oak | white".
 * Add data-weight="2" to an image to give it twice the area.
 * Fires "poster-open" with { index, image } when a poster is opened.
 */
export class MockupGallery extends HTMLElement {
  #list;
  #dialog;
  #pool;
  #posters = [];
  #width = 0;
  #lamp = null;
  #target = null;
  #ticking = 0;
  #open = 0;
  #events = null;
  #resize = new ResizeObserver(() => this.#layout());
  #children = new MutationObserver(() => this.#collect());

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.append(template.content.cloneNode(true));
    this.#list = root.querySelector(".row");
    this.#dialog = root.querySelector("dialog");
    this.#pool = root.querySelector(".pool");
    this.#dialog.addEventListener("click", (event) => this.#onViewerClick(event));
    // However it closes, go back to the poster that was last on show.
    this.#dialog.addEventListener("close", () => this.#posters[this.#open]?.button.focus());
    this.#dialog.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") this.#step(-1);
      if (event.key === "ArrowRight") this.#step(1);
    });
  }

  connectedCallback() {
    this.#events = new AbortController();
    const { signal } = this.#events;
    this.addEventListener("pointermove", (event) => this.#follow(event), { signal });
    this.addEventListener("pointerleave", () => this.#rest(), { signal });
    // An image's real shape is only known once it loads. Load events don't bubble.
    this.addEventListener("load", () => this.#layout(), { signal, capture: true });
    this.#children.observe(this, { childList: true });
    this.#resize.observe(this.#list);
    this.#collect();
  }

  disconnectedCallback() {
    this.#events.abort();
    this.#children.disconnect();
    this.#resize.disconnect();
    cancelAnimationFrame(this.#ticking);
    this.#ticking = 0;
    if (this.#dialog.open) this.#dialog.close();
  }

  #collect() {
    const images = [...this.querySelectorAll(":scope > img")];
    this.#posters = images.map((image, index) => {
      image.slot = `poster-${index}`;
      const item = document.createElement("li");
      item.className = "hung";
      item.innerHTML = `<div class="shadow"></div><button type="button" class="frame"><span class="mat"><slot name="poster-${index}"></slot></span><span class="dim"></span></button>`;
      const button = item.querySelector("button");
      button.setAttribute("aria-label", `View ${this.#name(image, index)}`);
      button.addEventListener("click", () => this.show(index));
      // Keyboard visitors move the lamp by moving between posters.
      button.addEventListener("focus", () => {
        if (button.matches(":focus-visible")) this.#aim(this.#posters[index].centre);
      });
      return {
        image,
        item,
        button,
        shadow: item.querySelector(".shadow"),
        dim: item.querySelector(".dim"),
        centre: { x: 0, y: 0 },
      };
    });
    this.#list.replaceChildren(...this.#posters.map(({ item }) => item));
    this.#layout();
  }

  #name(image, index) {
    return image.alt.trim() || `poster ${index + 1}`;
  }

  #layout() {
    const width = this.#list.clientWidth;
    if (!width) return;
    const size = clamp(128, width * 0.175, 300);
    const border = Math.round(clamp(5, size * 0.04, 12));
    const mat = Math.round(clamp(6, size * 0.065, 20));
    const { height, frames } = hang(
      this.#posters.map(({ image }) => ({
        ratio:
          image.naturalWidth && image.naturalHeight
            ? image.naturalWidth / image.naturalHeight
            : Number(image.getAttribute("width")) / Number(image.getAttribute("height")) || 0.75,
        weight: clamp(0.25, Number(image.dataset.weight) || 1, 4),
      })),
      width,
      { size, gap: clamp(20, width * 0.04, 56), mount: border + mat },
    );
    this.style.setProperty("--border", `${border}px`);
    this.style.setProperty("--mat-width", `${mat}px`);
    this.#list.style.height = `${height}px`;
    const { offsetLeft, offsetTop } = this.#list;
    frames.forEach(({ x, y, w, h }, index) => {
      const poster = this.#posters[index];
      Object.assign(poster.item.style, {
        left: `${x}px`,
        top: `${y}px`,
        width: `${w}px`,
        height: `${h}px`,
      });
      poster.centre = { x: offsetLeft + x + w / 2, y: offsetTop + y + h / 2 };
    });

    const first = !this.#lamp;
    if (first) {
      // The one flourish: the lamp swings in from the side when the wall first appears.
      const home = this.#home();
      this.#lamp = calm.matches ? home : { x: -width * 0.25, y: home.y };
    }
    if (first || this.#width !== width) this.#target = this.#home();
    this.#width = width;
    this.#light();
    this.#rest();
  }

  #home() {
    return { x: this.clientWidth * 0.42, y: Math.min(this.clientHeight * 0.42, 480) };
  }

  #follow(event) {
    const box = this.getBoundingClientRect();
    this.#aim({ x: event.clientX - box.left, y: event.clientY - box.top });
  }

  #rest() {
    this.#aim(this.#home());
  }

  #aim(point) {
    // With reduced motion the lamp stays where it is hung.
    this.#target = calm.matches ? this.#home() : point;
    this.#ticking ||= requestAnimationFrame(() => this.#tick());
  }

  #tick() {
    this.#ticking = 0;
    if (!this.#lamp) return;
    const dx = this.#target.x - this.#lamp.x;
    const dy = this.#target.y - this.#lamp.y;
    const arrived = calm.matches || Math.hypot(dx, dy) < 0.5;
    this.#lamp = arrived
      ? { ...this.#target }
      : { x: this.#lamp.x + dx * 0.09, y: this.#lamp.y + dy * 0.09 };
    this.#light();
    if (!arrived) this.#ticking = requestAnimationFrame(() => this.#tick());
  }

  #light() {
    const lamp = { ...this.#lamp, z: clamp(260, this.clientWidth * 0.42, 620) };
    const depth = clamp(9, this.clientWidth * 0.016, 22);
    this.#pool.style.transform = `translate(${lamp.x}px, ${lamp.y}px)`;
    for (const { centre, shadow, dim } of this.#posters) {
      const cast = castShadow(centre, lamp, depth);
      shadow.style.transform = `translate(${cast.x}px, ${cast.y + depth * 0.35}px)`;
      dim.style.opacity = (cast.dim * 0.36).toFixed(3);
    }
  }

  /** Opens a poster in the viewer. */
  show(index) {
    if (!this.#posters[index]) return;
    this.#display(index);
    if (!this.#dialog.open) this.#dialog.showModal();
    this.#zoomFrom(this.#posters[index].image);
    this.dispatchEvent(
      new CustomEvent("poster-open", {
        bubbles: true,
        detail: { index, image: this.#posters[index].image },
      }),
    );
  }

  #display(index) {
    this.#open = index;
    const { image } = this.#posters[index];
    const large = this.#dialog.querySelector("img");
    large.src = image.dataset.full || image.currentSrc || image.src;
    large.alt = this.#name(image, index);
    this.#dialog.querySelector("p").textContent = this.#name(image, index);
    for (const button of this.#dialog.querySelectorAll("[data-step]"))
      button.hidden = this.#posters.length < 2;
  }

  // Grows the picture out of its own frame, so it is clear which one was opened.
  async #zoomFrom(image) {
    if (calm.matches) return;
    const large = this.#dialog.querySelector("img");
    await large.decode().catch(() => {});
    const from = image.getBoundingClientRect();
    const to = large.getBoundingClientRect();
    if (!to.width || !this.#dialog.open) return;
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    large.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: "none" }],
      { duration: 420, easing: "cubic-bezier(.16, 1, .3, 1)" },
    );
  }

  #step(by) {
    const count = this.#posters.length;
    if (count > 1) this.#display((this.#open + by + count) % count);
  }

  #onViewerClick(event) {
    const button = event.target.closest("button");
    if (button?.dataset.step) return this.#step(Number(button.dataset.step));
    // Clicking anywhere but the picture or its caption closes it.
    if (button || event.target.matches(".view, .stage, dialog")) this.#dialog.close();
  }
}

if (!customElements.get("mockup-gallery")) customElements.define("mockup-gallery", MockupGallery);
