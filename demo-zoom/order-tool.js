/* The order tool: every level of the zoom as a large thumbnail, dragged into a new order. The zoom follows live
   (script.js window.raumZoom.setOrder), the order lasts for the tab, and copy hands it over as JSON.
   Opened with the ORDER button (bottom left) or Shift+O. Everything it adds is built here; to remove the tool,
   delete this file, order-tool.css and their two tags in index.html. */
(() => {
  const zoom = window.raumZoom;
  if (!zoom) return;
  const KEY = 'raum-zoom:order';
  const original = zoom.items.map((li) => li.dataset.id);
  const ids = () => zoom.items.map((li) => li.dataset.id);

  // ---- the order a previous visit in this tab left ----
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (Array.isArray(saved)) zoom.setOrder(saved);
  } catch {}
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(ids())); } catch {} };

  // ---- the opener and the modal ----
  const opener = Object.assign(document.createElement('button'), { type: 'button', className: 'order-open', textContent: 'Order' });
  opener.title = 'Reorder the zoom (Shift+O)';
  const tool = document.createElement('dialog');
  tool.className = 'order-tool';
  tool.setAttribute('aria-label', 'Order of the zoom');
  tool.innerHTML = `
    <div class="bar">
      <p class="hint">Drag the pictures into the order the zoom should take. It follows live.</p>
      <button type="button" class="iconbtn" data-act="reset" data-mark="undo" title="Back to the order in index.html" aria-label="Back to the original order"></button>
      <button type="button" class="iconbtn" data-act="copy" data-mark="copy" title="Copy the order as JSON" aria-label="Copy the order as JSON"></button>
      <button type="button" class="iconbtn" data-act="close" data-mark="close" title="Close (Esc)" aria-label="Close"></button>
    </div>
    <ol class="grid"></ol>`;
  document.body.append(opener, tool);
  const grid = tool.querySelector('.grid');

  // ---- the thumbnails: the picture the zoom shows, the level's number and title on it ----
  function build() {
    grid.replaceChildren(...zoom.items.map((li, i) => {
      const tile = document.createElement('li');
      tile.className = 'tile';
      tile.draggable = true;
      tile.dataset.id = li.dataset.id;
      tile.innerHTML = `<img src="${li.dataset.src}" alt="" draggable="false"><span class="name">${zoom.label(i)}</span>`;
      return tile;
    }));
  }

  // ---- dragging: a line shows where the picture will land, above or below the tile under the pointer ----
  let dragged = null;
  let drop = null; // { tile, after }
  const mark = (next) => {
    if (drop) drop.tile.classList.remove('is-before', 'is-after');
    drop = next;
    if (drop) drop.tile.classList.add(drop.after ? 'is-after' : 'is-before');
  };
  grid.addEventListener('dragstart', (e) => {
    dragged = e.target.closest('.tile');
    if (!dragged) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragged.dataset.id);
    requestAnimationFrame(() => dragged?.classList.add('is-dragged'));
  });
  grid.addEventListener('dragover', (e) => {
    const tile = e.target.closest('.tile');
    if (!dragged || !tile) return;
    e.preventDefault();
    if (tile === dragged) return mark(null);
    const r = tile.getBoundingClientRect();
    mark({ tile, after: e.clientY > r.top + r.height / 2 });
  });
  grid.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!dragged || !drop) return;
    drop.after ? drop.tile.after(dragged) : drop.tile.before(dragged);
    mark(null);
    if (zoom.setOrder([...grid.children].map((t) => t.dataset.id))) keep();
    build(); // new numbers
  });
  grid.addEventListener('dragend', () => {
    dragged?.classList.remove('is-dragged');
    dragged = null;
    mark(null);
  });

  // ---- the bar: reset, copy (flashes inverted when done), close ----
  const flash = (button) => {
    button.classList.add('is-done');
    setTimeout(() => button.classList.remove('is-done'), 900);
  };
  tool.querySelector('.bar').addEventListener('click', async (e) => {
    const button = e.target.closest('[data-act]');
    if (!button) return;
    const act = button.dataset.act;
    if (act === 'close') tool.close();
    if (act === 'reset' && ids().join() !== original.join() && zoom.setOrder(original)) {
      try { sessionStorage.removeItem(KEY); } catch {}
      build();
      flash(button);
    }
    if (act === 'copy') {
      const order = zoom.items.map((li) => ({
        id: li.dataset.id,
        title: (li.querySelector('.title .lang-ro') || li.querySelector('.title')).textContent.trim(),
        src: li.dataset.src,
      }));
      try {
        await navigator.clipboard.writeText(JSON.stringify({ order }, null, 2));
        flash(button);
      } catch {} // no clipboard here: no flash
    }
  });

  const open = () => { build(); tool.showModal(); };
  opener.addEventListener('click', open);
  addEventListener('keydown', (e) => {
    if (e.key === 'O' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !tool.open) open();
  });
  tool.addEventListener('click', (e) => { if (e.target === tool) tool.close(); }); // the backdrop
})();
