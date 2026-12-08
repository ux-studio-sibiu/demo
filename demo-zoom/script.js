/* RAUM, in depth: the site as one infinite zoom (after effects-collection/motion/infinite-zoom).
   Level k shows the k-th item of .levels at scale RATIO^(zoom - k): the level that fills the screen has zoom = k,
   the next one waits inside it at 1 / RATIO, and the one before has grown past the screen edges. */

const root = document.querySelector('.nsc-raum-zoom');
const stage = root.querySelector('.stage');
const items = [...root.querySelectorAll('.levels > li')];
const count = items.length;

const RATIO = 5.6;          // how much bigger each level is than the one inside it
const DEPTH = 2;            // levels drawn inside the one that fills the screen
const FADE_FROM = -1.05;    // a level is invisible at RATIO^FADE_FROM of the screen ...
const FADE_TO = -0.6;       // ... and fully there by RATIO^FADE_TO
const FADE_CURVE = 0.7;
const SENSITIVITY = 0.0022; // levels per pixel of wheel
const SMOOTHING = 0.14;     // how quickly the zoom catches up
const DRIFT = 0.018;        // levels per second while nobody touches anything
const IDLE = 6000;          // ms before the drift starts
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const wrap = (n) => ((n % count) + count) % count;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fade = (level) => clamp((level - FADE_FROM) / (FADE_TO - FADE_FROM), 0, 1) ** FADE_CURVE;
const pad = (n) => String(n + 1).padStart(2, '0');
// a level's name as it is shown everywhere: number and title in one run of text, '06 Casa Pleșcan'
// (as HTML: a title can hold its Romanian and English names, in .lang-ro / .lang-en spans)
const label = (i) => pad(i) + '. ' + items[i].querySelector('.title').innerHTML;   // "12. Casa Pleșcan", everywhere

// The same, as a number and a name in two spans, so the name alone can be underlined.
function setLabel(el, i) {
  const number = Object.assign(document.createElement('span'), { className: 'number', textContent: pad(i) + '.' });
  const name = Object.assign(document.createElement('span'), { className: 'name', innerHTML: items[i].querySelector('.title').innerHTML });
  el.replaceChildren(number, ' ', name);
}

/* ---------- loading: nothing moves until every level's picture is downloaded and decoded ----------
   A picture the zoom reaches before it is ready flickers in half-drawn. decode() resolves once the browser can paint
   it without a pause; the Image objects stay referenced (pictures), so their decoded copies stay in memory. Until
   then the screen stays dark under the header; after LOAD_LIMIT the zoom starts anyway, so a slow connection still
   gets a site. */
const LOAD_LIMIT = 12000; // ms
let loaded = false;
const pictures = items.map((li) => {
  const img = new Image();
  img.decoding = 'async';
  img.src = li.dataset.src;
  return img;
});
// Each picture: downloaded (load), then decoded. A tab opened in the background may hold decode() back until it is
// shown, so the decode gets DECODE_WAIT once the bytes are in; the picture then counts as ready anyway.
const DECODE_WAIT = 1500; // ms
const arrived = (img) => new Promise((done) => {
  if (img.complete) return done();
  img.addEventListener('load', done, { once: true });
  img.addEventListener('error', done, { once: true });
});
const decoded = pictures.map((img) => arrived(img).then(() => Promise.race([
  img.decode().catch(() => {}),
  new Promise((r) => setTimeout(r, DECODE_WAIT)),
])));
Promise.race([Promise.all(decoded), new Promise((r) => setTimeout(r, LOAD_LIMIT))]).then(() => {
  loaded = true;
  lastInput = performance.now();    // the drift waits its usual IDLE from here, not from the first byte
  root.classList.remove('is-loading');
});

/* ---------- the tunnel: one frame per slot, from one level past the camera to the deepest ---------- */
const frames = Array.from({ length: DEPTH + 2 }, () => ({
  el: stage.appendChild(Object.assign(document.createElement('div'), { className: 'frame' })),
  k: null,
}));

function paint(frame, k) {
  frame.k = k;
  frame.el.style.backgroundImage = `url("${items[wrap(k)].dataset.src}")`;
}

/* ---------- state ---------- */
// the page opens on About (Despre); from there the zoom goes on into the projects, wrapping round
const START = Math.max(0, items.findIndex((li) => li.dataset.id === 'despre'));
let zoom = START;
let target = START;
let jump = null;            // { from, to, start, duration } while the menu or the arrow keys are travelling
let lastInput = performance.now();
let shown = -1;

function showLevel(i) {
  shown = i;
  const li = items[i];
  // the top links: Proiecte for any project, Despre and Contact for themselves; in the dropdown, the project itself
  root.querySelectorAll('.main-nav > a, .main-nav .has-menu > a').forEach((a) => {
    const go = a.dataset.go;
    const on = go === li.dataset.id || (go === 'projects' && !PAGES.includes(li.dataset.id));
    a.classList.toggle('is-current', on);
  });
  root.querySelectorAll('.main-nav .submenu a').forEach((a) => a.classList.toggle('is-current', a.dataset.go === String(i)));
}

/* ---------- drawing ---------- */
function render() {
  const base = Math.floor(zoom);
  const last = frames.length - 1;
  frames.forEach((frame, slot) => {
    const k = base + slot - 1;
    const level = zoom - k;
    if (frame.k !== k) paint(frame, k);
    // deeper frames on top, each fading in as it grows; the deepest also fades with the fraction, so none pops in
    const opacity = fade(level) * (slot === last ? zoom - base : 1);
    frame.el.style.zIndex = slot;
    frame.el.style.opacity = opacity;
    frame.el.style.transform = `scale(${RATIO ** level})`;
  });

  // The level that fills most of the screen is the current one (the menu marks it, the arrow keys step from it).
  const nearest = wrap(Math.round(zoom));
  if (nearest !== shown) showLevel(nearest);
}

function tick(now) {
  const dt = Math.min(64, now - (tick.last ?? now));
  tick.last = now;
  requestAnimationFrame(tick);
  // still loading: input is dropped (so nothing piles up), and nothing is drawn
  if (!loaded) { zoom = target = START; jump = null; return; }
  if (jump) {
    const t = clamp((now - jump.start) / jump.duration, 0, 1);
    const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; // ease in-out
    target = jump.from + (jump.to - jump.from) * e;
    zoom = target;
    if (t === 1) {
      const open = jump.open;
      jump = null;
      if (open) openSheet(wrap(Math.round(zoom))); // a project picked from the list: its sheet once it is there
    }
  } else {
    if (!still && !sheet.open && now - lastInput > IDLE) target += DRIFT * (dt / 1000);
    zoom += (target - zoom) * (1 - (1 - SMOOTHING) ** (dt / 16.7));
  }
  render();
}
requestAnimationFrame(tick);

/* ---------- moving ---------- */
function touched() {
  lastInput = performance.now();
  jump = null;
}

// Travel to level i the short way round, at a pace that shows every level passing.
// open: show the level's sheet on arrival (cancelled, like the trip, by any scroll or swipe on the way)
// pace: how fast, 1 the arrow keys' own; the menu goes at NAV_PACE
const NAV_PACE = 1.5;
function goTo(i, open = false, pace = 1) {
  const here = Math.round(zoom);
  let to = here + ((wrap(i - wrap(here)) + count) % count);
  if (to - zoom > count / 2) to -= count;
  const distance = Math.abs(to - zoom);
  if (distance < 0.01) { if (open) openSheet(wrap(Math.round(zoom))); return; }
  lastInput = performance.now();
  jump = { from: zoom, to, open, start: performance.now(), duration: still ? 1 : clamp(500 + distance * 450, 600, 2600) / pace };
  target = to;
}

// a tool over the page (order-tool.js) keeps its own wheel and keys
const inTool = (e) => e.target instanceof Element && e.target.closest('.order-tool');

// With the sheet open, the wheel anywhere on the screen scrolls the sheet (over the sheet it scrolls by itself).
const inSheet = (e) => e.target instanceof Element && e.target.closest('.sheet');

window.addEventListener('wheel', (e) => {
  if (inTool(e)) return;
  const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
  if (sheet.open) {
    if (inSheet(e)) return;
    e.preventDefault();
    content.scrollBy({ top: dy, behavior: 'instant' });
    return;
  }
  e.preventDefault();
  if (jump) { target = zoom; }
  target += dy * SENSITIVITY;
  touched();
}, { passive: false });

let touchY = null;
root.addEventListener('touchstart', (e) => {
  touchY = inSheet(e) || e.target.closest('a, button') ? null : e.touches[0].clientY;
}, { passive: true });
root.addEventListener('touchmove', (e) => {
  if (touchY === null) return;
  const dy = touchY - e.touches[0].clientY;
  touchY = e.touches[0].clientY;
  if (sheet.open) { content.scrollBy({ top: dy, behavior: 'instant' }); return; } // a swipe beside the sheet scrolls it
  if (jump) target = zoom;
  target += dy * SENSITIVITY * 2.5;
  touched();
}, { passive: true });
root.addEventListener('touchend', () => { touchY = null; });

window.addEventListener('keydown', (e) => {
  if (inTool(e)) return;
  if (sheet.open) { if (e.key === 'Escape') sheet.close(); return; } // no modal, so Esc is ours to handle
  if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); goTo(wrap(shown + 1)); }
  if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); goTo(wrap(shown - 1)); }
  if (e.key === 'Enter' && e.target === document.body && shown >= 0) openSheet(shown);
});

// Proiecte's list: every level but About and Contact, numbered with a dot ("12. Casa Pleșcan").
const PAGES = ['despre', 'contact'];
const submenu = root.querySelector('.main-nav .submenu');
function buildSubmenu() {
  submenu.replaceChildren();
  items.forEach((li, i) => {
    if (PAGES.includes(li.dataset.id)) return;
    const entry = submenu.appendChild(document.createElement('li'));
    entry.innerHTML = '<a href="#"></a>';
    entry.querySelector('a').dataset.go = String(i);
    setLabel(entry.querySelector('a'), i);
  });
}
buildSubmenu();

// The dropdown hangs from the left of Proiecte; when its longest name would run past the page's right margin, the
// whole menu moves left by that much. Measured once the fonts are in, and again on resize.
const nav = root.querySelector('.main-nav');
function fitMenu() {
  nav.style.marginRight = '';
  const margin = parseFloat(getComputedStyle(root.querySelector('.site-header')).paddingRight) || 0;
  const over = submenu.getBoundingClientRect().right - (innerWidth - margin);
  if (over > 0) nav.style.marginRight = `${Math.ceil(over)}px`;
}
document.fonts.ready.then(fitMenu);
addEventListener('resize', fitMenu);

// The menu, its dropdown and the brand jump to a level by its index, its data-id, or 'projects' (the first project).
// One listener for all of them, so the list can be rebuilt (setOrder) without losing its clicks.
root.addEventListener('click', (e) => {
  const a = e.target.closest('[data-go]');
  if (!a) return;
  e.preventDefault();
  const go = a.dataset.go;
  const i = /^\d+$/.test(go) ? Number(go)
    : go === 'projects' ? items.findIndex((li) => !PAGES.includes(li.dataset.id))
    : items.findIndex((li) => li.dataset.id === go);
  if (i < 0) return;
  // A project from the list, Despre and Contact open their sheet: with it open, the content swaps at once and the
  // zoom travels behind it; with it shut, it opens once the zoom arrives. Proiecte and the brand close it.
  const opens = Boolean(a.closest('.submenu')) || PAGES.includes(go);
  if (sheet.open && opens) { openSheet(i); goTo(i, false, NAV_PACE); return; }
  if (sheet.open) sheet.close();
  goTo(i, opens, NAV_PACE);
});

/* ---------- a new order for the levels (the order tool, order-tool.js) ----------
   ids: every level's data-id, in the new order. The picture on screen stays on screen; the numbers, the list and the
   tunnel follow the new order. */
const levelsList = root.querySelector('.levels');
function setOrder(ids) {
  const byId = new Map(items.map((li) => [li.dataset.id, li]));
  const next = ids.map((id) => byId.get(id)).filter(Boolean);
  if (next.length !== count || new Set(next).size !== count) return false;
  const here = items[wrap(Math.round(zoom))];
  const offset = zoom - Math.round(zoom);
  if (sheet.open) sheet.close();
  items.splice(0, count, ...next);
  next.forEach((li) => levelsList.append(li));
  buildSubmenu();
  zoom = target = items.indexOf(here) + offset;
  jump = null;
  frames.forEach((frame) => { frame.k = null; });
  shown = -1;
  fitMenu();
  return true;
}
window.raumZoom = { items, label, setOrder };

/* ---------- language: RO / EN, top right ----------
   Every text is in the page twice, in .lang-ro and .lang-en; body.is-en shows the English (as demo-web). The choice
   is kept for good (localStorage), so a new visit opens in it. */
const langBtn = root.querySelector('.lang-toggle');
const TEXT = {
  ro: { title: 'RAUM — în profunzime', brand: 'RAUM, înapoi la început', close: 'Închide', nav: 'Principal' },
  en: { title: 'RAUM — in depth', brand: 'RAUM, back to the start', close: 'Close', nav: 'Main' },
};
function setLanguage(lang) {
  const en = lang === 'en';
  document.body.classList.toggle('is-en', en);
  document.documentElement.lang = lang;
  document.title = TEXT[lang].title;
  root.querySelector('.brand').setAttribute('aria-label', TEXT[lang].brand);
  root.querySelector('.sheet .close').setAttribute('aria-label', TEXT[lang].close);
  root.querySelector('.main-nav').setAttribute('aria-label', TEXT[lang].nav);
  const [ro, enLabel] = langBtn.querySelectorAll('span');
  ro.classList.toggle('is-current', !en);
  enLabel.classList.toggle('is-current', en);
  try { localStorage.setItem('raum-zoom:lang', lang); } catch {}
}
langBtn.addEventListener('click', () => setLanguage(document.body.classList.contains('is-en') ? 'ro' : 'en'));

/* ---------- the sheet: the level that fills the screen, opened ----------
   Not modal: no overlay, and the menu stays usable beside it. Opened on another level while it is
   already up, it doesn't close: the old content crossfades into the new (a copy of the old fades out on top). */
const sheet = root.querySelector('.sheet');
const content = sheet.querySelector('.content');
const SWAP = 350; // ms, the crossfade (style.css .is-leaving / .is-arriving)
let sheetLevel = -1;

function fillSheet(i) {
  const li = items[i];
  sheetLevel = i;
  // Contact has no facts row: its address is already the content
  sheet.querySelector('.facts').style.display = li.dataset.id === 'contact' ? 'none' : ''; // (the stylesheet's flex beats [hidden])
  sheet.querySelector('.facts .label').innerHTML = li.dataset.id === 'despre'
    ? '<span class="lang-ro">Studio</span><span class="lang-en">Studio</span>'
    : '<span class="lang-ro">Categorie</span><span class="lang-en">Category</span>';
  sheet.querySelector('.facts .category').innerHTML = li.querySelector('.category').innerHTML;
  // then the level's other facts (place, client, year...), copied from its hidden .more-facts
  const facts = sheet.querySelector('.facts');
  facts.querySelectorAll('.fact.is-more').forEach((f) => f.remove());
  li.querySelectorAll('.more-facts .fact').forEach((f) => { const copy = facts.appendChild(f.cloneNode(true)); copy.classList.add('is-more'); });
  // the title as the project list shows it; Contact shows none (it still names the dialog for screen readers)
  const title = sheet.querySelector('.title');
  title.innerHTML = label(i);
  title.style.display = li.dataset.id === 'contact' ? 'none' : '';
  sheet.querySelector('.body').innerHTML = li.querySelector('.details').innerHTML;
  content.scrollTop = 0;
}

function openSheet(i) {
  if (!sheet.open) {
    fillSheet(i);
    sheet.show();
    root.classList.add('is-open');
    return;
  }
  if (i === sheetLevel) return;
  sheet.querySelectorAll('.content.is-leaving').forEach((el) => el.remove()); // a swap still running
  const old = content.cloneNode(true);
  old.classList.remove('is-arriving');
  old.classList.add('is-leaving');
  old.querySelector('[id]')?.removeAttribute('id');
  old.setAttribute('aria-hidden', 'true');
  content.after(old);
  old.scrollTop = content.scrollTop;
  fillSheet(i);
  content.classList.remove('is-arriving');
  void content.offsetWidth; // restart the fade-in
  content.classList.add('is-arriving');
  setTimeout(() => old.remove(), SWAP);
}
sheet.querySelector('.close').addEventListener('click', () => sheet.close());
sheet.addEventListener('close', () => {
  sheet.querySelectorAll('.content.is-leaving').forEach((el) => el.remove());
  content.classList.remove('is-arriving');
  sheetLevel = -1;
  root.classList.remove('is-open');
  lastInput = performance.now();
});

// the language a previous visit chose
let savedLang = null;
try { savedLang = localStorage.getItem('raum-zoom:lang'); } catch {}
if (savedLang === 'en') setLanguage('en');
