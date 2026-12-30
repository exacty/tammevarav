/* Tammevärav – lehe loogika: kruntide andmed, klõpsatav õhuvaade (renderpilt + krundipolügoonid), plaan ortofotol, krundi pass, etapid, vorm. */
(function () {
  'use strict';
  var STAGE_NAME = { 1: 'I etapp · Tammesalu', 2: 'II etapp · Päikeseaed', 3: 'III etapp · Väravapark' };
  var state = { stage: 3, sel: null, mode: 'day', pane: 'aer', layers: { build: true, restr: true } };
  var D = null, AER = null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  Promise.all([fetch('data.json').then(function (r) { return r.json(); }), fetch('ohk.json').then(function (r) { return r.json(); })]).then(function (res) {
    D = res[0]; AER = res[1]; D.byId = {}; D.plots.forEach(function (p) { D.byId[p.id] = p; p.label = String(p.id); p.title = 'Krunt ' + p.id + (p.name ? ' · ' + p.name : ''); p.hot = !!p.name && !p.north; p.short = p.id; p.ar = fmt(p.area); });
    D.homes = D.plots.filter(function (p) { return p.type !== 'OT'; });
    fillNumbers(); buildStages(); buildTable(); drawAer(); draw2D(); bindUI(); applyState();
    setTimeout(function () { ['ohk-2.jpg', 'ohk-1.jpg', 'ohk-3-ohtu.jpg'].forEach(function (u) { var i = new Image(); i.src = u; }); }, 2500);
  }).catch(function (e) { console.error(e); });

  function stats(list) { var a = list.map(function (p) { return p.area; }).sort(function (x, y) { return x - y; }); return { n: a.length, min: a[0], max: a[a.length - 1], med: a[Math.floor(a.length / 2)] }; }
  function fillNumbers() {
    var ep = D.homes.filter(function (p) { return p.type === 'EP'; }), s = stats(ep);
    var set = function (k, v) { $$('[data-n="' + k + '"]').forEach(function (e) { e.textContent = v; }); };
    set('homes', D.homes.length); set('ep', ep.length); set('er', D.homes.length - ep.length); set('min', fmt(s.min)); set('max', fmt(s.max)); set('med', fmt(s.med));
    set('forest', D.homes.filter(function (p) { return p.forest >= 0.3; }).length); set('ready', D.homes.filter(function (p) { return p.name; }).length);
  }
  function ranges(ids) { ids = ids.slice().sort(function (a, b) { return a - b; }); var out = [], s = ids[0], p = ids[0]; for (var i = 1; i <= ids.length; i++) { if (ids[i] === p + 1) { p = ids[i]; continue; } out.push(s === p ? '' + s : s + '–' + p); s = p = ids[i]; } return out.join(', '); }
  function buildStages() {
    [1, 2, 3].forEach(function (st) {
      var list = D.homes.filter(function (p) { return p.stage === st && !p.hot; }), ep = list.filter(function (p) { return p.type === 'EP'; }), er = list.filter(function (p) { return p.type === 'ER'; }), s = stats(ep), el = $('#stage-' + st + ' .st-facts'); if (!el) return;
      var rows = [['Krunte', ep.length + ' villakrunti' + (er.length ? ' + ' + er.length + ' ridavillade krunti' : '')], ['Suurus', fmt(s.min) + '–' + fmt(s.max) + ' m²'], ['Krundid nr', ranges(list.map(function (p) { return p.id; }))]];
      el.innerHTML = rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
    });
  }
  function notes(p) { var n = []; if (p.forest >= 0.5) n.push('metsakrunt'); else if (p.forest >= 0.3) n.push('osaliselt metsane krunt'); if (p.leis) n.push('krundil asub vaba aja ala'); if (p.restr.indexOf('el') >= 0) n.push('elektriliini kaitsevöönd'); if (p.restr.indexOf('gas') >= 0) n.push('gaasitrassi kaitsevöönd'); if (p.name) n.push('katastris moodustatud'); return n; }
  function statusPill(p) { return p.hot ? '<span class="pill hot">Esimesena müügis</span>' : p.north ? '<span class="pill s3">Katastris · III etapp</span>' : '<span class="pill s' + p.stage + '">' + STAGE_NAME[p.stage] + '</span>'; }

  /* ---------- tabel ---------- */
  var sortKey = 'ord', sortDir = 1, fStage = '', fType = '';
  function buildTable() {
    var tb = $('#plot-rows'); if (!tb) return;
    var list = D.homes.filter(function (p) { return (!fStage || (fStage === 'R' ? p.hot : (p.stage === +fStage && !p.hot))) && (!fType || (fType === 'F' ? p.forest >= 0.3 : p.type === fType)); });
    list.forEach(function (p) { p.ord = p.hot ? p.id - 200 : p.id; });
    list.sort(function (a, b) { return ((a[sortKey] || 0) - (b[sortKey] || 0)) * sortDir || a.ord - b.ord; });
    tb.innerHTML = list.map(function (p) {
      return '<tr data-id="' + p.id + '" tabindex="0"' + (state.sel === p.id ? ' class="on"' : '') + '><td class="nm">' + p.id + (p.name ? ' <small>' + p.name + '</small>' : '') + '</td><td>' + statusPill(p) + '</td><td>' + (p.type === 'ER' ? 'Ridaelamu' : 'Pereelamu') + '</td><td class="num">' + p.ar + '</td><td class="num">' + (p.maxfp ? fmt(p.maxfp) : '–') + '</td><td class="num price">Hind avaldamisel</td></tr>';
    }).join('');
    var c = $('#plot-count'); if (c) c.textContent = list.length + ' krunti';
  }

  /* ---------- krundi pass ---------- */
  function passSvg(p0) {
    var p = p0.dp ? Object.assign({}, p0, p0.dp) : p0;
    var xs = p.poly.map(function (q) { return q[0]; }), ys = p.poly.map(function (q) { return -q[1]; }), x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), m = Math.max(x1 - x0, y1 - y0) * 0.16 + 4;
    var pts = function (a) { return a.map(function (q) { return q[0].toFixed(1) + ',' + (-q[1]).toFixed(1); }).join(' '); };
    var fs = Math.max(x1 - x0, y1 - y0) / 17, h = '<svg viewBox="' + (x0 - m) + ' ' + (y0 - m) + ' ' + (x1 - x0 + 2 * m) + ' ' + (y1 - y0 + 2 * m) + '" role="img" aria-label="Krundi ' + p.label + ' plaan">';
    h += '<polygon class="pp" points="' + pts(p.poly) + '"/>' + (p.build ? '<polygon class="pb" points="' + pts(p.build) + '"/>' : '');
    var n = p.poly.length, cx = p.c[0], cy = -p.c[1];
    for (var i = 0; i < n; i++) {
      var a = p.poly[i], b = p.poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4) continue;
      var mx = (a[0] + b[0]) / 2, my = -(a[1] + b[1]) / 2, dx = mx - cx, dy = my - cy, dl = Math.hypot(dx, dy) || 1, ox = mx + dx / dl * fs * 0.9, oy = my + dy / dl * fs * 0.9;
      if (p.front && p.front[i]) h += '<line class="pf" x1="' + a[0] + '" y1="' + (-a[1]) + '" x2="' + b[0] + '" y2="' + (-b[1]) + '"/>';
      h += '<text x="' + ox.toFixed(1) + '" y="' + (oy + fs * 0.35).toFixed(1) + '" font-size="' + fs.toFixed(1) + '">' + L.toFixed(1).replace('.', ',') + '</text>';
    }
    h += '<text class="pn" x="' + (x1 + m * 0.55) + '" y="' + (y0 - m * 0.3) + '" font-size="' + (fs * 1.1).toFixed(1) + '">N↑</text></svg>';
    return h;
  }
  function showPass(id) {
    var box = $('#pass'); if (!box) return; if (id == null) { box.classList.remove('open'); box.innerHTML = $('#pass-empty').innerHTML; return; }
    var p = D.byId[id], n = notes(p);
    var rows = p.type === 'OT' ? [['Otstarve', 'Reoveepumpla ja alajaam'], ['Pindala', fmt(p.area) + ' m²']] :
      [['Pindala', p.ar + ' m²'], ['Sihtotstarve', p.siht ? p.siht : p.name ? 'Elamumaa' : (p.type === 'ER' ? 'Ridaelamumaa' : 'Pereelamumaa')], ['Ehitisealune pind', p.maxfp ? 'kuni ' + fmt(p.maxfp) + ' m²' : 'täpsustamisel'], ['Hooned', p.name ? 'täpsustamisel' : 'kuni 3, kuni 2 korrust'], ['Etapp', p.hot ? 'esimesed krundid' : STAGE_NAME[p.stage]], ['Hind', 'avaldamisel']];
    if (p.name) rows.unshift(['Aadress', p.name]); if (p.tunnus) rows.push(['Katastritunnus', p.tunnus]);
    box.innerHTML = '<div class="ph"><div><p class="k">Krunt nr</p><p class="big">' + p.id + '</p>' + (p.name ? '<p class="sub">' + p.name + '</p>' : '') + '</div>' + (p.type === 'OT' ? '' : statusPill(p)) + '<button class="x" type="button" aria-label="Sulge" data-close>×</button></div>' +
      '<div class="pfig">' + passSvg(p) + '<p class="cap">Küljepikkused meetrites. ' + (p.build ? 'Katkendjoon: hoonestusala. ' : '') + 'Jäme joon: tänavapoolne külg.</p></div>' +
      '<dl>' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>' +
      (n.length ? '<p class="tags">' + n.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</p>' : '') +
      (p.type === 'OT' ? '' : '<div class="pact"><a class="btn" href="#huvi" data-interest="' + p.label + '">Tunnen huvi</a></div>');
    box.classList.add('open');
  }
  function select(id) {
    state.sel = id; showPass(id);
    $$('#plot-rows tr').forEach(function (tr) { tr.classList.toggle('on', +tr.dataset.id === id); });
    $$('#plan2d [data-id], #aer-svg [data-id]').forEach(function (g) { g.classList.toggle('on', +g.dataset.id === id); });
    if (id != null && D.byId[id].stage > state.stage && state.pane === 'aer') { state.stage = D.byId[id].stage; state.mode = 'day'; applyState(); }
  }
  function hover(id, quiet) {
    $$('#plan2d [data-id], #aer-svg [data-id]').forEach(function (g) { g.classList.toggle('hv', +g.dataset.id === id); });
    $$('#plot-rows tr').forEach(function (tr) { tr.classList.toggle('hv', +tr.dataset.id === id); });
    var t = $('#tip'); if (!t) return; if (id == null || quiet) { t.hidden = true; return; } var p = D.byId[id];
    t.textContent = p.title + ' · ' + p.ar + ' m²' + (p.hot ? ' · esimesena müügis' : ' · ' + STAGE_NAME[p.stage]); t.hidden = false;
  }

  /* ---------- õhuvaade: renderpilt + krundipolügoonid kaamera projektsioonis ---------- */
  function drawAer() {
    var svg = $('#aer-svg'); if (!svg || !AER) return; var h = '', lab = '';
    D.plots.forEach(function (p) {
      var pts = AER[p.id]; if (!pts) return; var cx = 0, cy = 0, A = 0;
      for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length], k = a[0] * b[1] - b[0] * a[1]; A += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k; }
      cx /= 3 * A; cy /= 3 * A;
      h += '<polygon data-id="' + p.id + '" class="' + (p.hot ? 'hot' : 's' + p.stage) + (p.type === 'OT' ? ' ot' : '') + '" points="' + pts.map(function (q) { return q[0] + ',' + q[1]; }).join(' ') + '"><title>' + p.title + ', ' + p.ar + ' m²</title></polygon>';
      if (p.type !== 'OT') lab += '<text' + (p.hot ? ' class="nm"' : '') + ' x="' + cx.toFixed(0) + '" y="' + (cy + 6).toFixed(0) + '">' + p.short + '</text>';
    });
    if (AER.size) svg.setAttribute('viewBox', '0 0 ' + AER.size[0] + ' ' + AER.size[1]);
    svg.innerHTML = h + lab;
    var box = $('#aer'); if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) * 0.45;
  }

  /* ---------- 2D-valija ortofotol ---------- */
  function draw2D() {
    var svg = $('#plan2d'); if (!svg) return;
    var P = function (pts) { return pts.map(function (q) { return q[0].toFixed(1) + ',' + (-q[1]).toFixed(1); }).join(' '); };
    var path = function (o, h) { var d = 'M' + P(o).replace(/ /g, 'L') + 'Z'; (h || []).forEach(function (r) { d += 'M' + P(r).replace(/ /g, 'L') + 'Z'; }); return d; };
    var O = D.orthoHi, h = '<image href="ortho-hi.jpg" x="' + O.x0 + '" y="' + (-O.y1) + '" width="' + (O.x1 - O.x0) + '" height="' + (O.y1 - O.y0) + '" preserveAspectRatio="none"/><rect class="dim" x="' + O.x0 + '" y="' + (-O.y1) + '" width="600" height="600"/>';
    [1, 2, 3].forEach(function (s) { D.road[s].asphalt.forEach(function (r) { h += '<path class="asph rs' + s + '" fill-rule="evenodd" d="' + path(r.o, r.h) + '"/>'; }); });
    (D.road[3].lane || []).forEach(function (r) { h += '<path class="lane" fill-rule="evenodd" d="' + path(r.o, r.h) + '"/>'; });
    (D.road[3].edge || []).forEach(function (e) { h += '<polyline class="e21" points="' + P(e) + '"/>'; });
    D.plots.forEach(function (p) { h += '<g data-id="' + p.id + '" class="pl ' + (p.hot ? 'hot' : 's' + p.stage) + (p.type === 'OT' ? ' ot' : '') + '"><polygon points="' + P(p.poly) + '"/>' + (p.build ? '<polygon class="bld" points="' + P(p.build) + '"/>' : '') + '</g>'; });
    D.zone.forEach(function (z) { h += '<polygon class="zone" points="' + P(z) + '"/>'; });
    h += '<polygon class="leis" points="' + P(D.leisure.poly) + '"/><polyline class="hw" points="' + P(D.hwy) + '"/>' + (D.ctxroads || []).map(function (r) { return '<polyline class="cr" style="stroke-width:' + r.w + '" points="' + P(r.p) + '"/>'; }).join('') + '<polyline class="kt" points="' + P(D.kergtee) + '"/>';
    D.poles.forEach(function (q) { h += '<circle class="pole" cx="' + q[0] + '" cy="' + (-q[1]) + '" r="2.2"/>'; });
    D.plots.forEach(function (p) { if (p.type !== 'OT') h += '<text class="pn' + (p.hot ? ' nm' : '') + '" x="' + p.c[0] + '" y="' + (-p.c[1] + 3) + '">' + p.short + '</text>'; });
    h += '<text class="ctx" x="168" y="-296" transform="rotate(31 168 -296)">Rakvere–Rannapungerja mnt</text><text class="ctx" x="150" y="-262" transform="rotate(31 150 -262)">valgustatud kergliiklustee</text><text class="ctx" x="204" y="60" transform="rotate(-77 204 60)">Kiivitaja tn</text><text class="ctx" x="' + D.leisure.x + '" y="' + (-D.leisure.y + 2) + '" transform="rotate(' + (-D.leisure.a * 180 / Math.PI).toFixed(0) + ' ' + D.leisure.x + ' ' + (-D.leisure.y) + ')">vaba aja ala</text><text class="ctx" x="-282" y="-286">N ↑</text>';
    svg.innerHTML = h;
  }

  /* ---------- olek ---------- */
  var CAP = { 1: 'Tammesalu valmis: põhitänav, metsaäär ja esimesed neli krunti. Katkendjoonega krundid tulevad järgmistes etappides.', 2: 'Tammesalu ja Päikeseaed valmis: lisandunud on lõunapoolne kvartal ning vaba aja ala jalgpalliväljakuga.', 3: 'Kõik kolm etappi valmis: tänav ulatub maanteeäärse valgustatud kergliiklusteeni. Tänavad on 2-1 lahendusega: sõidurada keskel, servades ribad jalakäijale ja ratturile.' };
  function applyState() {
    if (state.mode === 'evening') state.stage = 3;
    $$('[data-stage]').forEach(function (b) { var on = +b.dataset.stage === state.stage; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('[data-mode]').forEach(function (b) { var on = b.dataset.mode === state.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('[data-pane]').forEach(function (b) { var on = b.dataset.pane === state.pane; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var v = $('#valija'); if (v) { v.classList.toggle('pane-aer', state.pane === 'aer'); v.classList.toggle('pane-plan', state.pane === 'plan'); }
    var svg = $('#plan2d'); if (svg) { svg.classList.add('l-build'); svg.classList.add('l-restr'); }
    var img = $('#aer-img'), src = state.mode === 'evening' ? 'ohk-3-ohtu.jpg' : 'ohk-' + state.stage + '.jpg';
    if (img && img.getAttribute('src') !== src) { img.src = src; img.alt = 'Tammevärav õhuvaade kagust: ' + (state.mode === 'evening' ? 'õhtu, kõik etapid valmis' : CAP[state.stage]); }
    document.body.classList.toggle('night', state.mode === 'evening');
    $$('#aer-svg polygon').forEach(function (g) { var p = D.byId[+g.dataset.id]; g.classList.toggle('later', !p.hot && p.stage > state.stage); });
    var cap = $('#stage-cap'); if (cap) cap.textContent = state.mode === 'evening' ? 'Õhtu Tammeväravas, kõik kolm etappi valmis.' : CAP[state.stage];
  }
  function setStage(s) { state.stage = s; if (s !== 3) state.mode = 'day'; applyState(); }

  function bindUI() {
    var smooth = { behavior: reduce ? 'auto' : 'smooth', block: 'nearest' };
    document.addEventListener('click', function (e) {
      var t = e.target.closest('button[data-stage]'); if (t) { setStage(+t.dataset.stage); return; }
      t = e.target.closest('[data-mode]'); if (t) { state.mode = t.dataset.mode; applyState(); return; }
      t = e.target.closest('[data-pane]'); if (t) { state.pane = t.dataset.pane; applyState(); return; }
      t = e.target.closest('[data-show-stage]'); if (t) { state.pane = 'aer'; setStage(+t.dataset.showStage); $('.aer-bar').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return; }
      t = e.target.closest('[data-close]'); if (t) { select(null); return; }
      t = e.target.closest('[data-interest]'); if (t) { var f = $('#f-plot'); if (f) { f.value = 'Krunt ' + t.dataset.interest; f.dispatchEvent(new Event('input', { bubbles: true })); } return; }
      t = e.target.closest('#plot-rows tr'); if (t) { select(+t.dataset.id); $('#valija').scrollIntoView(smooth); return; }
      t = e.target.closest('#plan2d [data-id], #aer-svg [data-id]'); if (t) { select(+t.dataset.id); $('#pass').scrollIntoView(smooth); return; }
      t = e.target.closest('th[data-sort]'); if (t) { var k = t.dataset.sort; sortDir = sortKey === k ? -sortDir : 1; sortKey = k; buildTable(); return; }
      t = e.target.closest('[data-scroll]'); if (t) { var el = $('#shots'); if (el) el.scrollBy({ left: +t.dataset.scroll * el.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' }); return; }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches && e.target.matches('#plot-rows tr')) e.target.click(); });
    var tip = $('#tip'), box = $('.planbox');
    ['#plan2d', '#aer-svg'].forEach(function (sel) {
      var svg = $(sel); if (!svg) return;
      svg.addEventListener('pointermove', function (e) { var g = e.target.closest('[data-id]'); hover(g ? +g.dataset.id : null, e.pointerType === 'touch'); if (tip && g) { var r = box.getBoundingClientRect(), x = e.clientX - r.left + 14, y = e.clientY - r.top + 14; if (x > r.width - 230) x -= 250; tip.style.transform = 'translate(' + x + 'px,' + y + 'px)'; } });
      svg.addEventListener('pointerleave', function () { hover(null); });
    });
    var tb = $('#plot-rows'); if (tb) { tb.addEventListener('pointerover', function (e) { var tr = e.target.closest('tr'); if (tr) hover(+tr.dataset.id, true); }); tb.addEventListener('pointerleave', function () { hover(null, true); }); }
    var fs = $('#flt-stage'), ft = $('#flt-type');
    if (fs) fs.addEventListener('change', function () { fStage = fs.value; buildTable(); });
    if (ft) ft.addEventListener('change', function () { fType = ft.value; buildTable(); });
    var form = $('#huvi-form');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault(); var g = function (id) { return ($('#' + id).value || '').trim(); };
      $('#huvi-text').textContent = 'Tere!\n\nTunnen huvi Tammevärav kruntide vastu.\nNimi: ' + g('f-name') + '\nKontakt: ' + g('f-contact') + '\nHuvi: ' + (g('f-plot') || 'üldine') + '\n' + (g('f-msg') ? '\n' + g('f-msg') + '\n' : ''); $('#huvi-out').hidden = false;
    });
    var cp = $('#huvi-copy'); if (cp) cp.addEventListener('click', function () { var t = $('#huvi-text').textContent; try { navigator.clipboard.writeText(t).then(function () { cp.textContent = 'Kopeeritud'; }, function () { cp.textContent = 'Märgi tekst ja kopeeri käsitsi'; }); } catch (err) { cp.textContent = 'Märgi tekst ja kopeeri käsitsi'; } });
  }
})();
