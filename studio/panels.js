const stacked = matchMedia("(max-width: 900px) and (orientation: portrait), (max-width: 560px)");

// Some browsers block storage. The panels then work as usual, but are not remembered.
function recall(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {};
  } catch {
    return {};
  }
}

/**
 * Makes the two panels resizable by mouse, touch and keyboard, lets the settings be hidden,
 * and remembers sizes and folded sections on this device. Calls `resized` when the space
 * for the picture changes. Pages with other sections pass their own `key`, so that one
 * page does not forget what was folded on the other.
 */
export function createPanels(resized, key = "mockup-maker-panels") {
  const main = document.querySelector("main");
  const stage = document.querySelector(".stage");
  const form = document.querySelector("#panel");
  const divider = document.querySelector("#divider");
  const toggle = document.querySelector("#toggle");
  const sections = [...form.querySelectorAll("details")];
  const kept = { closed: [], ...recall(key) };

  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(kept));
    } catch {}
  };

  // Side by side, the size is the width of the settings. Stacked, it is the height of the picture.
  const limits = () => (stacked.matches ? [innerHeight * 0.3, innerHeight * 0.7] : [300, Math.max(300, innerWidth * 0.6)]);
  const current = () => (stacked.matches ? stage.offsetHeight : form.offsetWidth);

  function describe() {
    const [least, most] = limits();
    const share = Math.round(((current() - least) / Math.max(1, most - least)) * 100);
    divider.setAttribute("aria-orientation", stacked.matches ? "horizontal" : "vertical");
    divider.setAttribute("aria-valuenow", Math.min(100, Math.max(0, share)));
  }

  function apply() {
    // Stored as a share of the window's height, so it still fits when a phone is a different size.
    if (kept.stage) main.style.setProperty("--stage", `${kept.stage}dvh`);
    else main.style.removeProperty("--stage");
    if (kept.panel) main.style.setProperty("--panel", `${kept.panel}px`);
    else main.style.removeProperty("--panel");
    describe();
  }

  function resize(to) {
    const [least, most] = limits();
    const size = Math.min(most, Math.max(least, to));
    if (stacked.matches) kept.stage = Math.round((size / innerHeight) * 1000) / 10;
    else kept.panel = Math.round(size);
    apply();
  }

  divider.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    divider.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing");
    const from = current();
    const start = stacked.matches ? event.clientY : event.clientX;
    const move = ({ clientX, clientY }) => resize(stacked.matches ? from + clientY - start : from + start - clientX);
    divider.addEventListener("pointermove", move);
    divider.addEventListener(
      "lostpointercapture",
      () => {
        divider.removeEventListener("pointermove", move);
        document.body.classList.remove("resizing");
        save();
      },
      { once: true },
    );
  });
  divider.addEventListener("dblclick", () => {
    delete kept[stacked.matches ? "stage" : "panel"];
    apply();
    save();
  });
  divider.addEventListener("keydown", (event) => {
    const [least, most] = limits();
    const step = event.shiftKey ? 80 : 20;
    const keys = stacked.matches ? { ArrowUp: -step, ArrowDown: step } : { ArrowLeft: step, ArrowRight: -step };
    if (event.key in keys) resize(current() + keys[event.key]);
    else if (event.key === "Home") resize(least);
    else if (event.key === "End") resize(most);
    else return;
    event.preventDefault();
    save();
  });

  function show(settings) {
    main.classList.toggle("alone", !settings);
    toggle.setAttribute("aria-expanded", settings);
    toggle.textContent = settings ? "Hide settings" : "Show settings";
  }
  toggle.addEventListener("click", () => show(main.classList.contains("alone")));
  // The button is not shown on phones, so the settings must not stay hidden there.
  const phone = matchMedia("(max-width: 560px)");
  phone.addEventListener("change", () => phone.matches && show(true));

  for (const section of sections) {
    section.open = !kept.closed.includes(section.id);
    section.addEventListener("toggle", () => {
      kept.closed = sections.filter(({ open }) => !open).map(({ id }) => id);
      save();
    });
  }

  apply();
  stacked.addEventListener("change", describe);
  new ResizeObserver(() => {
    describe();
    resized();
  }).observe(stage);
}
