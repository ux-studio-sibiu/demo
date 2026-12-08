// The projects are the page; #servicii, #despre and #contact open as side panels over them
// (.info-panel). Project tiles open their own details panels (further down).
const navLinks = document.querySelectorAll(".main-nav a");
const infoPanels = {
  servicii: document.getElementById("page-servicii"),
  despre: document.getElementById("page-despre"),
  contact: document.getElementById("page-contact"),
};
let infoPushed = false;   // opened from the menu, so closing it steps back in history

const markNav = (name) => navLinks.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === "#" + name));

// Project filters: the categories in the Proiecte dropdown. A tile can belong to several
// categories: data-cat="video urbanism"; tiles without one always show.
const filterMenu = document.querySelector(".has-menu");
const filterButtons = filterMenu.querySelectorAll(".filters button");

filterButtons.forEach((btn) => btn.addEventListener("click", () => {
  const f = btn.dataset.filter;
  filterButtons.forEach((b) => b.classList.toggle("is-active", b === btn));
  document.querySelectorAll(".collage .card[data-cat]").forEach((card) =>
    card.classList.toggle("is-hidden", f !== "all" && !card.dataset.cat.split(" ").includes(f)));
  for (const panel of Object.values(infoPanels)) if (panel.open) panel.close();
  window.scrollTo({ top: 0, behavior: "instant" });
  // close the dropdown until the pointer leaves it
  btn.blur();
  filterMenu.classList.add("is-closed");
}));
for (const ev of ["mouseleave", "focusin"]) filterMenu.addEventListener(ev, () => filterMenu.classList.remove("is-closed"));

// A modal panel over the page: the page stops scrolling and gives up its scrollbar strip,
// measured first so the page doesn't shift (0 with overlay scrollbars).
function openModal(dialog) {
  const gutter = window.innerWidth - document.documentElement.getBoundingClientRect().width;
  document.documentElement.style.setProperty("--gutter", Math.max(0, gutter) + "px");
  dialog.showModal();
  moveTextureKit(dialog);
  document.documentElement.classList.add("has-panel");
}

function closedModal(dialog) {
  moveTextureKit(document.body);
  document.documentElement.classList.remove("has-panel");
  dialog.querySelectorAll("video").forEach((v) => v.pause());
}

// The address decides which info panel is open: #servicii / #despre / #contact, or none.
function showPage() {
  const name = location.hash.slice(1);
  for (const [n, panel] of Object.entries(infoPanels)) if (panel.open && n !== name) { infoPushed = false; panel.close(); }
  const panel = infoPanels[name];
  markNav(panel ? name : "proiecte");
  if (panel && !panel.open) { openModal(panel); panel.querySelector(".content").scrollTop = 0; }
}

// menu clicks (and the RAUM tile, which opens Despre) change the address without the
// browser's jump to the section
[...navLinks, document.querySelector(".brand-tile")].forEach((a) => a.addEventListener("click", (e) => {
  e.preventDefault();
  const href = a.getAttribute("href");
  if (location.hash !== href) {
    history.pushState(null, "", href);
    if (infoPanels[href.slice(1)]) infoPushed = true;
  }
  showPage();
}));

// Closing an info panel (x, Esc, backdrop - wired with the project panels below) puts the
// address back to the projects.
for (const [n, panel] of Object.entries(infoPanels)) panel.addEventListener("close", () => {
  if (location.hash === "#" + n) {
    if (infoPushed) history.back();
    else history.replaceState(null, "", "#proiecte");
    markNav("proiecte");
  }
  infoPushed = false;
});

window.addEventListener("popstate", showPage);
showPage();

// Project details panel: a tile with data-project="x" opens <dialog id="project-x">.
// Every other image tile opens the placeholder #project-generic, filled from the tile.
// Closes with the x button, Esc, or a click on the dimmed backdrop.
const generic = document.getElementById("project-generic");
const categories = {
  locuinte: ["Rezidențial", "Residential"],
  public: ["Spațiu public", "Public space"],
  urbanism: ["Urbanism", "Urban planning"],
  obiecte: ["Obiect / mobilier", "Object / furniture"],
  comercial: ["Comercial", "Commercial"],
};

// Long titles shrink until they fit on one line; below 24px they may wrap instead.
function fitTitle(h) {
  h.style.fontSize = "";
  h.style.whiteSpace = "nowrap";
  let size = parseFloat(getComputedStyle(h).fontSize);
  while (h.scrollWidth > h.clientWidth && size > 24) {
    size -= 1;
    h.style.fontSize = size + "px";
  }
  if (h.scrollWidth > h.clientWidth) h.style.whiteSpace = "";
}

window.addEventListener("resize", () => {
  const open = document.querySelector(".project-panel[open]:not(.info-panel) h2");
  if (open) fitTitle(open);
});

// SCAFFOLDING: the texture kit (Shift+T) is a top-layer popover. A modal panel makes everything
// outside it unclickable, so while one is open the kit lives inside it, shown again on top.
function moveTextureKit(parent) {
  const kit = document.querySelector("div[data-texture-kit]");
  if (!kit || kit.parentElement === parent) return;
  parent.append(kit);
  if (kit.matches(":popover-open")) kit.hidePopover();
  kit.showPopover();
}

function fillGeneric(card) {
  const img = card.querySelector("img");
  const title = card.querySelector(".info")?.textContent || "Proiect";
  const [ro, en] = categories[card.dataset.cat.split(" ")[0]] || categories.locuinte;
  generic.querySelector("[data-fill='title']").textContent = title;
  generic.querySelector("[data-fill='category']").innerHTML = `<span class="lang-ro">${ro}</span><span class="lang-en">${en}</span>`;
  const big = generic.querySelector("[data-fill='image']");
  big.src = img.src;
  big.alt = title;
}

// The project tiles in page order; the panel's arrows step through them (wrapping around).
const projectCards = [...document.querySelectorAll(".collage a.card:not(.brand-tile)")];
let currentCard = -1;
const switching = new Set();   // panels swapped out by an arrow: their close is not a real close

function showProject(i) {
  currentCard = (i + projectCards.length) % projectCards.length;
  const card = projectCards[currentCard];
  let panel = card.dataset.project && document.getElementById("project-" + card.dataset.project);
  if (!panel) { fillGeneric(card); panel = generic; }
  finishSwap();
  const open = document.querySelector(".project-panel[open]:not(.info-panel)");
  if (!open) openModal(panel);
  else if (open === panel) refill(panel);
  else swapPanels(open, panel);
  fitTitle(panel.querySelector("h2"));
  panel.querySelector(".content").scrollTop = 0;
}

// Arrows: the new panel opens over the old one and its content fades in (styles:
// .is-swapping); then the old one closes underneath, without giving the page its
// scrollbar back, and the new one takes over the dimmed backdrop with no fade.
let swap = null;

function swapPanels(from, to) {
  to.classList.add("is-swapping", "is-swapped");
  to.showModal();
  moveTextureKit(to);
  swap = { from, to, timer: setTimeout(finishSwap, 350) };
}

function finishSwap() {
  if (!swap) return;
  const { from, to, timer } = swap;
  swap = null;
  clearTimeout(timer);
  switching.add(from);
  from.close();
  from.classList.remove("is-swapped");
  to.classList.remove("is-swapping");
}

function refill(panel) {
  const content = panel.querySelector(".content");
  content.classList.remove("is-refilled");
  void content.offsetWidth;   // restart the fade
  content.classList.add("is-refilled");
}

projectCards.forEach((card, i) => card.addEventListener("click", (e) => {
  e.preventDefault();
  showProject(i);
}));

// the next tile in that direction that the category filter leaves on the page
function nextShown(step) {
  let i = currentCard;
  for (let n = 0; n < projectCards.length; n++) {
    i = (i + step + projectCards.length) % projectCards.length;
    if (!projectCards[i].classList.contains("is-hidden")) return i;
  }
  return currentCard;
}

// previous / next arrows, top left of the project panels only
document.querySelectorAll(".project-panel:not(.info-panel)").forEach((panel) => {
  const pager = document.createElement("div");
  pager.className = "pager";
  pager.innerHTML = '<button type="button" class="prev" aria-label="Proiectul anterior / Previous project">&lsaquo;</button>'
    + '<button type="button" class="next" aria-label="Proiectul următor / Next project">&rsaquo;</button>';
  pager.querySelector(".prev").addEventListener("click", () => showProject(nextShown(-1)));
  pager.querySelector(".next").addEventListener("click", () => showProject(nextShown(1)));
  panel.querySelector(".close").after(pager);
});

document.querySelectorAll(".project-panel").forEach((panel) => {
  panel.querySelector(".close").addEventListener("click", () => panel.close());
  panel.addEventListener("click", (e) => { if (e.target === panel) panel.close(); });
  panel.addEventListener("close", () => {
    panel.classList.remove("is-swapped");
    panel.querySelector(".content").classList.remove("is-refilled");
    if (switching.delete(panel)) { panel.querySelectorAll("video").forEach((v) => v.pause()); return; }
    finishSwap();
    closedModal(panel);
  });
});

// Background videos: play only while on screen (saves bandwidth and CPU)
const bgVideos = document.querySelectorAll(".card.is-video video");
const videoObserver = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) e.target.play().catch(() => {});
  else e.target.pause();
}), { threshold: 0.25 });
bgVideos.forEach((v) => videoObserver.observe(v));

// Language toggle (RO / EN)
const langBtn = document.querySelector(".lang-toggle");
const [roLabel, enLabel] = langBtn.querySelectorAll("span");
langBtn.addEventListener("click", () => {
  const en = document.body.classList.toggle("is-en");
  document.documentElement.lang = en ? "en" : "ro";
  document.title = en ? "RAUM — Architecture and (r)urban planning" : "RAUM — Arhitectură și (r)urbanism";
  roLabel.classList.toggle("is-current", !en);
  enLabel.classList.toggle("is-current", en);
});

// ---------- the reveal: the collage shows once the thumbnails on the first screen are in ----------
// Not a fixed count: as many tiles as reach into the window (a few on a phone, twenty on a wide screen). Those load at
// once (index.html already starts the first six, first in line), and the collage fades in when they are decoded, or
// after REVEAL_WAIT whatever happens, so a slow connection still gets a page. Every tile, those and the later ones,
// loses its loading shape as its own picture is ready (style.css .is-loaded).
const REVEAL_WAIT = 1500; // ms
// a tab opened in the background may hold decode() back until it is shown: once the bytes are in, the decode gets
// DECODE_WAIT, then the picture counts as ready anyway
const DECODE_WAIT = 400; // ms
const projects = document.querySelector(".projects");
const thumbs = [...document.querySelectorAll(".collage .card > img")];
const ready = (img) => (img.complete ? Promise.resolve() : new Promise((done) => {
  img.addEventListener("load", done, { once: true });
  img.addEventListener("error", done, { once: true });
})).then(() => Promise.race([img.decode?.().catch(() => {}), new Promise((done) => setTimeout(done, DECODE_WAIT))]));
const firstScreen = thumbs.filter((img) => img.closest(".card").getBoundingClientRect().top < window.innerHeight);
firstScreen.forEach((img) => { img.loading = "eager"; });
thumbs.forEach((img) => ready(img).then(() => img.closest(".card").classList.add("is-loaded")));
Promise.race([
  Promise.all(firstScreen.map(ready)),
  new Promise((done) => setTimeout(done, REVEAL_WAIT)),
]).then(() => projects.classList.add("is-ready"));
