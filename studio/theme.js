import { createPicker } from "./colour.js";

const key = "mockup-maker-theme";
export const accents = { Lime: "#d3ff00", Sky: "#5cc8ff", Coral: "#ff7a66", Lilac: "#b39dff", Amber: "#ffc247" };
const standard = { mode: "dark", accent: accents.Lime, own: "#19c3a6" };

// The hardest backgrounds to stand out from: the lightest one in dark, the darkest in light.
const surfaces = { dark: "#262b2f", light: "#e4e7e8" };

const parts = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

function luminance(hex) {
  const [red, green, blue] = parts(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** How clearly two colours stand apart, from 1 (the same) to 21 (black on white). */
export function contrast(one, other) {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** Black or white text, whichever is easier to read on this colour. */
export const textOn = (hex) => (contrast(hex, "#101214") >= contrast(hex, "#ffffff") ? "#101214" : "#ffffff");

/** Moves a colour towards black or white only as far as it takes to be seen on a surface. */
export function visibleOn(hex, surface, least = 3) {
  const goal = luminance(surface) > 0.18 ? 0 : 1;
  for (let mix = 0; mix < 1; mix += 0.04) {
    const moved = parts(hex).map((part) => Math.round((part + (goal - part) * mix) * 255).toString(16).padStart(2, "0"));
    if (contrast(`#${moved.join("")}`, surface) >= least) return `#${moved.join("")}`;
  }
  return goal ? "#ffffff" : "#000000";
}

function recall() {
  try {
    return { ...standard, ...JSON.parse(localStorage.getItem(key)) };
  } catch {
    return { ...standard };
  }
}

/** Runs the theme menu, and remembers the choice on this device. */
export function createTheme() {
  const menu = document.querySelector("#theme");
  const root = document.documentElement;
  let theme = recall();

  menu.querySelector("#accents").innerHTML = Object.entries(accents)
    .map(([name, hex]) => `<label class="swatch" style="--swatch:${hex}"><input type="radio" name="accent" value="${hex}" aria-label="${name}"><i></i></label>`)
    .join("");
  const picker = createPicker(menu.querySelector(".picker"), theme.own);
  const chosen = (name) => menu.querySelector(`[name="${name}"]:checked`).value;

  function apply() {
    const accent = theme.accent === "custom" ? theme.own : theme.accent;
    const css = [
      `--accent:${accent}`,
      `--on-accent:${textOn(accent)}`,
      `--mark-dark:${visibleOn(accent, surfaces.dark)}`,
      `--mark-light:${visibleOn(accent, surfaces.light)}`,
    ].join(";");
    root.dataset.mode = theme.mode;
    root.style.cssText = css;
    // The bar above the page on a phone takes the page's own colour.
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
    try {
      localStorage.setItem(key, JSON.stringify({ ...theme, css }));
    } catch {
      // Storage is blocked: the theme lasts until the page is closed.
    }
  }

  function show() {
    for (const name of ["mode", "accent"]) {
      const choices = [...menu.querySelectorAll(`[name="${name}"]`)];
      (choices.find(({ value }) => value === theme[name]) ?? choices[0]).checked = true;
    }
  }

  menu.addEventListener("input", () => {
    theme = { mode: chosen("mode"), accent: chosen("accent"), own: picker.hex };
    apply();
  });
  menu.querySelector("#theme-reset").addEventListener("click", () => {
    theme = { ...standard };
    picker.set(theme.own);
    show();
    apply();
  });
  show();
  apply();
}
