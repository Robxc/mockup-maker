// Phones, small tablets and very short windows show one group of settings at a time, chosen from a row of tabs.
const compact = matchMedia("(max-width: 900px) and (orientation: portrait), (max-width: 560px), (max-height: 560px)");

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
 * and remembers sizes and folded sections on this device. On small screens it swaps the
 * folding sections for tabs and moves the download button to the top. Calls `resized` when the space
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

  const limits = () => [300, Math.max(300, innerWidth * 0.6)];
  const current = () => form.offsetWidth;

  function describe() {
    const [least, most] = limits();
    const share = Math.round(((current() - least) / Math.max(1, most - least)) * 100);
    divider.setAttribute("aria-valuenow", Math.min(100, Math.max(0, share)));
  }

  function apply() {
    if (kept.panel) main.style.setProperty("--panel", `${kept.panel}px`);
    else main.style.removeProperty("--panel");
    describe();
  }

  function resize(to) {
    const [least, most] = limits();
    kept.panel = Math.round(Math.min(most, Math.max(least, to)));
    apply();
  }

  divider.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    divider.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing");
    const from = current();
    const start = event.clientX;
    const move = ({ clientX }) => resize(from + start - clientX);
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
    delete kept.panel;
    apply();
    save();
  });
  divider.addEventListener("keydown", (event) => {
    const [least, most] = limits();
    const step = event.shiftKey ? 80 : 20;
    const keys = { ArrowLeft: step, ArrowRight: -step };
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

  // ------------------------------------------------ small screens
  const row = form.querySelector(".tabs");
  const download = form.querySelector("#download");
  const wideHome = download.parentElement;
  const groups = [...sections, wideHome];
  const tabs = groups.map((group) => {
    const tab = Object.assign(document.createElement("button"), { type: "button", textContent: group.dataset.tab });
    tab.addEventListener("click", () => choose(group.classList.contains("now") ? null : group));
    return tab;
  });
  const list = document.createElement("div");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Settings");
  list.append(...tabs);
  const fold = Object.assign(document.createElement("button"), { type: "button", className: "fold" });
  fold.addEventListener("click", () => choose(open ? null : last));
  row.append(list, fold);

  let open = groups[0];
  let last = open;
  // Opens one group, or with null none, which leaves the screen to the picture.
  function choose(group) {
    open = group;
    last = group ?? last;
    groups.forEach((each, at) => {
      each.classList.toggle("now", each === open);
      tabs[at].setAttribute("aria-expanded", each === open);
    });
    fold.setAttribute("aria-expanded", Boolean(open));
    fold.setAttribute("aria-label", open ? "Hide settings" : "Show settings");
    form.querySelector(".settings").scrollTop = 0;
    const tab = tabs[groups.indexOf(open)];
    if (tab) list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: still.matches ? "instant" : "smooth" });
    // A row of small pictures starts at the chosen one.
    if (compact.matches) group?.querySelector(".tile :checked")?.parentElement.scrollIntoView({ block: "nearest", inline: "center" });
  }
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  // Some groups only belong to some scenes, or are called something else there.
  function offer() {
    groups.forEach((group, at) => {
      tabs[at].hidden = group.hidden;
      if (tabs[at].textContent !== group.dataset.tab) tabs[at].textContent = group.dataset.tab;
    });
    if (open?.hidden) choose(groups[0]);
    else if (last.hidden) last = groups[0];
  }
  const watch = new MutationObserver(offer);
  for (const group of groups) watch.observe(group, { attributeFilter: ["hidden", "data-tab"] });

  function arrange() {
    if (compact.matches) {
      show(true);
      toggle.before(download);
    } else wideHome.append(download);
    for (const section of sections) section.open = compact.matches || !kept.closed.includes(section.id);
    describe();
  }
  for (const section of sections)
    section.addEventListener("toggle", () => {
      if (compact.matches) return;
      kept.closed = sections.filter(({ open }) => !open).map(({ id }) => id);
      save();
    });

  // There, messages float over the picture for a moment, so each new one has to start that again.
  const status = document.querySelector("#status");
  new MutationObserver(() => {
    for (const notice of status.getAnimations()) {
      notice.cancel();
      notice.play();
    }
  }).observe(status, { childList: true });

  choose(open);
  offer();
  arrange();

  apply();
  compact.addEventListener("change", arrange);
  new ResizeObserver(() => {
    describe();
    resized();
  }).observe(stage);
}
