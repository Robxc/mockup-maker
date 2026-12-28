/** Turns hue (0 to 360), saturation and value (0 to 1) into a hex colour. */
export function toHex(hue, saturation, value) {
  const channel = (offset) => {
    const k = (offset + hue / 60) % 6;
    const amount = value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(amount * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

/** Reads "#a9d", "a99bd6" or "#A99BD6". Returns null for anything else. */
export function readHex(text) {
  const digits = text.trim().replace(/^#/, "").toLowerCase();
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/.test(digits)) return null;
  return `#${digits.length === 3 ? digits.replace(/./g, "$&$&") : digits}`;
}

/** The opposite of toHex. Greys have no hue, so theirs comes back as null. */
export function fromHex(hex) {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const value = Math.max(red, green, blue);
  const range = value - Math.min(red, green, blue);
  if (!range) return { hue: null, saturation: 0, value };
  const turn =
    value === red ? (green - blue) / range : value === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  return { hue: (turn * 60 + 360) % 360, saturation: range / value, value };
}

/**
 * Puts a colour picker in `root`. Every change sends an "input" event up through the
 * page, as a normal form control would. Read the chosen colour from `picker.hex`.
 */
export function createPicker(root, start) {
  root.innerHTML = `
    <div class="shade" role="slider" tabindex="0" aria-label="Shade" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <input type="range" min="0" max="360" aria-label="Hue">
    <label>Colour code <input type="text" maxlength="7" spellcheck="false" autocomplete="off"></label>
    <button class="button quiet" type="button">Pick from screen</button>`;
  const area = root.querySelector(".shade");
  const hueBar = root.querySelector("[type=range]");
  const code = root.querySelector("[type=text]");
  const dropper = root.querySelector("button");
  const picker = { hex: start };
  let colour = { hue: 0, saturation: 0, value: 0 };

  function show(except) {
    const percent = (part) => `${Math.round(part * 100)}%`;
    root.parentElement.style.setProperty("--own", picker.hex);
    root.style.setProperty("--hue", toHex(colour.hue, 1, 1));
    root.style.setProperty("--x", percent(colour.saturation));
    root.style.setProperty("--y", percent(1 - colour.value));
    area.setAttribute("aria-valuenow", Math.round(colour.saturation * 100));
    area.setAttribute("aria-valuetext", `Strength ${percent(colour.saturation)}, lightness ${percent(colour.value)}`);
    if (except !== hueBar) hueBar.value = colour.hue;
    if (except !== code) code.value = picker.hex.toUpperCase();
  }

  function choose(change, from) {
    colour = { ...colour, ...change };
    picker.hex = toHex(colour.hue, colour.saturation, colour.value);
    show(from);
  }

  function setHex(hex, from) {
    const read = fromHex(hex);
    colour = { ...read, hue: read.hue ?? colour.hue };
    picker.hex = hex;
    show(from);
  }

  const tell = () => area.dispatchEvent(new Event("input", { bubbles: true }));
  const within = (part) => Math.min(1, Math.max(0, part));

  function point({ clientX, clientY }) {
    const box = area.getBoundingClientRect();
    choose({ saturation: within((clientX - box.left) / box.width), value: within(1 - (clientY - box.top) / box.height) });
    tell();
  }
  area.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    area.setPointerCapture(event.pointerId);
    point(event);
  });
  area.addEventListener("pointermove", (event) => area.hasPointerCapture(event.pointerId) && point(event));
  area.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 0.1 : 0.01;
    const { saturation, value } = colour;
    const moves = {
      ArrowLeft: { saturation: within(saturation - step) },
      ArrowRight: { saturation: within(saturation + step) },
      ArrowUp: { value: within(value + step) },
      ArrowDown: { value: within(value - step) },
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    choose(moves[event.key]);
    tell();
  });

  hueBar.addEventListener("input", () => choose({ hue: Number(hueBar.value) }, hueBar));
  code.addEventListener("input", () => {
    const hex = readHex(code.value);
    if (hex) setHex(hex, code);
  });
  // Tidies a short code, and puts the last good one back after a typing mistake.
  code.addEventListener("change", () => show());

  // Only some browsers can pick a colour from the screen.
  dropper.hidden = !("EyeDropper" in window);
  dropper.addEventListener("click", async () => {
    try {
      const { sRGBHex } = await new EyeDropper().open();
      setHex(readHex(sRGBHex) ?? picker.hex);
      tell();
    } catch {
      // Closed without picking.
    }
  });

  setHex(start);
  return Object.assign(picker, { set: (hex) => setHex(hex) });
}
