/* PDF viewer: optional floating tool ball + "hide bottom bar".
   A thin layer over the viewer's own tool system (pdfSetTool, pdfUndo, the palette...) - nothing is replaced.
   Both options are off by default and live in the PDF menu (the three dots), under "Quick tools". */
(function () {
  'use strict';
  var K_BALL = 'orbitPdfBall', K_BAR = 'orbitPdfBarHidden', K_POS = 'orbitPdfBallPos';
  var HALF = 27;
  var TOOLS = [
    ['hand', 'ph-hand', 'Read'], ['hl', 'ph-highlighter', 'Highlight'], ['pen', 'ph-pencil-simple-line', 'Pen'],
    ['text', 'ph-text-t', 'Text'], ['erase', 'ph-eraser', 'Eraser'], ['undo', 'ph-arrow-u-up-left', 'Undo'], ['more', 'ph-dots-three', 'More']
  ];
  var ICONS = { hand: 'ph-hand', hl: 'ph-highlighter', pen: 'ph-pencil-simple-line', text: 'ph-text-t', note: 'ph-note', erase: 'ph-eraser' };
  var modal, ball, scrim, pal, bubbles = [], open = false, idleT = 0, ballOn = false, barHidden = false, pos = { side: 'r', y: 0.58 }, moved = false;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function $(id) { return document.getElementById(id); }
  function W() { return window.innerWidth || 400; }
  function H() { return window.innerHeight || 800; }
  function sat() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sa-top')) || 0; }
  function sab() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sa-bottom')) || 0; }

  function build() {
    modal = $('pdfViewerModal'); if (!modal || $('pdfBall')) return;
    scrim = document.createElement('div'); scrim.id = 'pdfBallScrim'; modal.appendChild(scrim);
    pal = document.createElement('div'); pal.id = 'pdfBallPal'; modal.appendChild(pal);
    TOOLS.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'pb-tool'; b.dataset.t = t[0]; b.setAttribute('aria-label', t[2]); b.title = t[2];
      b.innerHTML = '<i class="ph-bold ' + t[1] + '"></i>';
      b.addEventListener('click', function (e) { e.stopPropagation(); pick(t[0]); });
      modal.appendChild(b); bubbles.push(b);
    });
    ball = document.createElement('button'); ball.type = 'button'; ball.id = 'pdfBall'; ball.setAttribute('aria-label', 'Tool ball');
    ball.innerHTML = '<i class="ph-bold ph-hand"></i><span class="pb-dot" style="display:none"></span>';
    modal.appendChild(ball);
    scrim.addEventListener('click', function () { toggle(false); });
    bindDrag();
    window.addEventListener('resize', function () { place(); });
  }

  /* ---- position ---- */
  function bounds() {
    var bar = document.querySelector('#pdfViewerModal .pdf-bottom'), bh = (!barHidden && bar && bar.offsetHeight) || 0;
    return { minY: sat() + 66, maxY: Math.max(sat() + 120, H() - bh - sab() - 62), maxX: W() - 54 };
  }
  function place(animate) {
    if (!ball) return; var b = bounds();
    var y = Math.min(b.maxY, Math.max(b.minY, pos.y * H()));
    if (animate) ball.classList.add('snap');
    ball.style.left = (pos.side === 'l' ? 6 : b.maxX - 6) + 'px'; ball.style.top = y + 'px';
    if (!open) placePal();
  }
  function center() { return { x: parseFloat(ball.style.left) + HALF, y: parseFloat(ball.style.top) + HALF }; }
  function fan() {
    var c = center(), left = c.x < W() / 2, base = left ? 0 : 180, rad = 118, n = TOOLS.length, span = 175, best = null;
    var top = sat() + 76, bottom = H() - sab() - 36;
    for (var o = 0, offs = [0, -18, 18, -36, 36, -54, 54, -72, 72, -90, 90]; o < offs.length; o++) {
      var pts = TOOLS.map(function (_, i) { var a = (base + offs[o] - span / 2 + span * i / (n - 1)) * Math.PI / 180; return [c.x + rad * Math.cos(a), c.y + rad * Math.sin(a)]; });
      if (pts.every(function (p) { return p[0] > 28 && p[0] < W() - 28 && p[1] > top && p[1] < bottom; })) { best = pts; break; }
    }
    if (!best) best = TOOLS.map(function (_, i) { var a = (base - span / 2 + span * i / (n - 1)) * Math.PI / 180; return [Math.min(W() - 28, Math.max(28, c.x + rad * Math.cos(a))), Math.min(bottom, Math.max(top, c.y + rad * Math.sin(a)))]; });
    bubbles.forEach(function (e, i) { e.style.left = (best[i][0] - 23) + 'px'; e.style.top = (best[i][1] - 23) + 'px'; });
  }
  function toggle(o) {
    open = o; sync();
    scrim.classList.toggle('on', o);
    pal.classList.toggle('suspend', o);
    if (o) { fan(); bubbles.forEach(function (e, i) { setTimeout(function () { e.classList.add('show'); }, i * 28); }); ball.classList.remove('idle'); clearTimeout(idleT); }
    else { bubbles.forEach(function (e) { e.classList.remove('show'); }); wake(); placePal(); }
  }
  function wake() { if (!ball) return; ball.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(function () { if (!open) ball.classList.add('idle'); }, 2600); }

  /* ---- actions ---- */
  function pick(t) {
    if (t === 'undo') { if (window.pdfUndo) pdfUndo(); toggle(false); return; }
    if (t === 'more') { toggle(false); if (window.pdfToggleMenu) pdfToggleMenu(true); return; }
    if (pdfView.tool !== t) pdfSetTool(t);
    else if ((t === 'hl' || t === 'pen' || t === 'text') && !pdfView.paletteOpen) { pdfView.paletteOpen = true; pdfUpdateToolbar(); }
    toggle(false);
  }
  function sync() {
    if (!ball) return;
    var t = (window.pdfView && pdfView.tool) || 'hand', ic = ball.querySelector('i');
    ic.className = 'ph-bold ' + (open ? 'ph-x' : (ICONS[t] || 'ph-hand'));
    ball.querySelector('.pb-dot').style.display = (!open && t !== 'hand') ? 'block' : 'none';
    bubbles.forEach(function (b) { b.classList.toggle('cur', b.dataset.t === t); });
    placePal();
  }

  /* ---- palette lives in the bottom bar; while that bar is hidden it floats next to the ball ---- */
  function movePalette() {
    var tray = $('pdfColorTray'), pl = $('pdfPalette'), bottom = document.querySelector('#pdfViewerModal .pdf-bottom');
    if (!tray || !pl || !pal || !bottom) return;
    if (barHidden) { pal.appendChild(tray); pal.appendChild(pl); }
    else { var nav = bottom.querySelector('.pdf-navrow'); bottom.insertBefore(tray, nav); bottom.insertBefore(pl, nav); }
  }
  function placePal() {
    if (!pal || !ball) return;
    var pl = $('pdfPalette'), tr = $('pdfColorTray');
    var vis = barHidden && ballOn && ((pl && !pl.classList.contains('hidden')) || (tr && !tr.classList.contains('hidden')));
    pal.classList.toggle('show', !!vis);
    if (!vis) return;
    var c = center(), h = pal.offsetHeight || 120, below = c.y < H() / 2;
    pal.style.top = Math.max(sat() + 64, Math.min(H() - sab() - h - 10, below ? c.y + HALF + 10 : c.y - HALF - 10 - h)) + 'px';
  }

  /* ---- drag + snap to the nearest edge ---- */
  function bindDrag() {
    var sx, sy, ox, oy, down = false;
    ball.addEventListener('pointerdown', function (e) { down = true; moved = false; sx = e.clientX; sy = e.clientY; ox = parseFloat(ball.style.left); oy = parseFloat(ball.style.top); try { ball.setPointerCapture(e.pointerId); } catch (x) {} ball.classList.remove('snap'); wake(); e.stopPropagation(); });
    ball.addEventListener('pointermove', function (e) {
      if (!down) return; var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) { moved = true; if (open) toggle(false); ball.classList.add('drag'); pal.classList.remove('show'); }
      var b = bounds(); ball.style.left = Math.min(b.maxX, Math.max(0, ox + dx)) + 'px'; ball.style.top = Math.min(b.maxY, Math.max(b.minY, oy + dy)) + 'px';
    });
    function up() {
      if (!down) return; down = false; ball.classList.remove('drag');
      if (moved) { var c = center(); pos.side = c.x < W() / 2 ? 'l' : 'r'; pos.y = parseFloat(ball.style.top) / H(); set(K_POS, JSON.stringify(pos)); place(true); wake(); }
      else toggle(!open);
    }
    ball.addEventListener('pointerup', up); ball.addEventListener('pointercancel', function () { down = false; ball.classList.remove('drag'); });
  }

  /* ---- on / off ---- */
  function apply() {
    if (!modal) return;
    modal.classList.toggle('pdf-has-ball', ballOn);
    modal.classList.toggle('pdf-nobar', barHidden);
    movePalette(); place(); sync(); if (ballOn) wake();
    if (window.pdfUpdateToolbar) pdfUpdateToolbar();
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (window.pdfCheckChromeHeight) pdfCheckChromeHeight(); place(); }); });
    refreshRows();
  }
  function setBall(v) { ballOn = !!v; set(K_BALL, ballOn ? '1' : '0'); if (!ballOn && barHidden) { barHidden = false; set(K_BAR, '0'); } if (!ballOn && open) toggle(false); apply(); }
  function setBar(v) { barHidden = !!v; set(K_BAR, barHidden ? '1' : '0'); if (barHidden && !ballOn) { ballOn = true; set(K_BALL, '1'); } apply(); }

  /* ---- menu rows ---- */
  function row(id, icon, title, sub) { return '<button class="pdf-menu-item" data-ball="' + id + '"><i class="ph-bold ' + icon + '"></i><span><b>' + title + '</b><small>' + sub + '</small></span><em class="pb-sw"></em></button>'; }
  function ensureRows() {
    var menu = $('pdfMenu'); if (!menu || menu.querySelector('[data-ball]')) return;
    var anchor = menu.querySelector('[data-ws="full"]');
    var html = '<div class="pdf-menu-lbl">Quick tools</div>' +
      row('ball', 'ph-circle-dashed', 'Tool ball', 'Floating ball with your tools') +
      row('bar', 'ph-rows', 'Hide bottom bar', 'More space to read - tools stay on the ball') +
      '<button class="pdf-menu-item" data-ball="note"><i class="ph-bold ph-note"></i><span><b>Sticky note tool</b><small>Tap the page to drop a note</small></span></button>' +
      '<button class="pdf-menu-item" data-ball="redo"><i class="ph-bold ph-arrow-u-up-right"></i><span><b>Redo</b><small>Bring back what you undid</small></span></button>';
    if (anchor) anchor.insertAdjacentHTML('beforebegin', html); else menu.insertAdjacentHTML('beforeend', html);
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ball]'); if (!b) return; var a = b.dataset.ball;
      if (a === 'ball') setBall(!ballOn);
      else if (a === 'bar') setBar(!barHidden);
      else if (a === 'note') { if (window.pdfToggleMenu) pdfToggleMenu(false); pdfSetTool('note'); }
      else if (a === 'redo') { if (window.pdfToggleMenu) pdfToggleMenu(false); if (window.pdfRedo) pdfRedo(); }
    });
    refreshRows();
  }
  function refreshRows() {
    var menu = $('pdfMenu'); if (!menu) return;
    [['ball', ballOn], ['bar', barHidden]].forEach(function (r) { var b = menu.querySelector('[data-ball="' + r[0] + '"] .pb-sw'); if (b) { b.textContent = r[1] ? 'On' : 'Off'; b.classList.toggle('on', r[1]); } });
  }

  function init() {
    build(); if (!modal) return;
    ballOn = get(K_BALL) === '1'; barHidden = get(K_BAR) === '1' && ballOn;
    try { var p = JSON.parse(get(K_POS)); if (p && (p.side === 'l' || p.side === 'r') && isFinite(p.y)) pos = p; } catch (e) {}
    /* keep the ball icon / palette in step with the viewer */
    var orig = window.pdfUpdateToolbar;
    if (typeof orig === 'function' && !orig.__pb) {
      window.pdfUpdateToolbar = function () { var r = orig.apply(this, arguments); try { sync(); } catch (e) {} return r; };
      window.pdfUpdateToolbar.__pb = true;
    }
    var om = window.pdfToggleMenu;
    if (typeof om === 'function' && !om.__pb) {
      window.pdfToggleMenu = function () { try { ensureRows(); refreshRows(); } catch (e) {} return om.apply(this, arguments); };
      window.pdfToggleMenu.__pb = true;
    }
    /* tools / ink: a tap on the page closes the floating colour strip (the bottom-bar one keeps its old behaviour) */
    var sc = $('pdfScroller');
    if (sc) sc.addEventListener('pointerdown', function () { if (barHidden && window.pdfClosePalette && !open) pdfClosePalette(); }, true);
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
