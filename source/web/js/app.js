'use strict';
/* Agricola digital: game controller + UI. Uses globals Agricola (engine), AgricolaCards, AgricolaAI, Scene3D, ASSETS, WEIGHTS */
(function () {
  const E = window.Agricola, C = window.AgricolaCards, AI = window.AgricolaAI; try { AI.setCV(window.CV0 || {}); } catch (e) { }
  const $ = (q, el) => (el || document).querySelector(q);
  const COLN = ['Rojo', 'Azul', 'Verde', 'Amarillo', 'Morado', 'Blanco'];
  let G = null, V = null, level = 'medium', busy = false, rng = AI.mulberry(Date.now() & 0xffff);
  const root = document.getElementById('ui');

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  /* ---- draggable popup ---- */
  function popup(title, bodyEl, opts) {
    opts = opts || {};
    const p = el('div', 'pop'); const h = el('div', 'pophead', title); p.appendChild(h);
    if (opts.close) { const x = el('span', 'popx', '✕'); x.onclick = () => p.remove(); h.appendChild(x); }
    p.appendChild(bodyEl); root.appendChild(p);
    let ox = 0, oy = 0, drag = false;
    h.addEventListener('pointerdown', e => { drag = true; const r = p.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top; h.setPointerCapture(e.pointerId); p.style.transform = 'none'; p.style.left = r.left + 'px'; p.style.top = r.top + 'px'; });
    h.addEventListener('pointermove', e => { if (drag) { p.style.left = (e.clientX - ox) + 'px'; p.style.top = (e.clientY - oy) + 'px'; } });
    h.addEventListener('pointerup', () => { drag = false; });
    p.addEventListener('pointerdown', e => e.stopPropagation());
    return p;
  }

  /* ---- settings, saves ---- */
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const S = Object.assign({ confirm: false }, LS.get('agricola.settings', {}));
  const saveSettings = () => LS.set('agricola.settings', S);
  let hist = [], meta = null, me = 0, net = null, hidden = false, saveId = null;
  const getCamp = () => LS.get('agricola.campaign', null);
  const setCamp = c => LS.set('agricola.campaign', c);
  const getSaves = () => LS.get('agricola.saves', []);
  function saveGame() { if (!meta || meta.online) return; const a = getSaves().filter(x => x.id !== saveId); a.unshift({ id: saveId, date: Date.now(), round: G.round, over: !!G.over, meta, hist }); LS.set('agricola.saves', a.slice(0, 8)); }
  const fmtDate = t => { const d = new Date(t); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString().slice(0, 5); };
  function device() { const w = window.innerWidth, h = window.innerHeight; document.body.dataset.dev = Math.max(w, h) >= 1100 ? 'pc' : Math.min(w, h) >= 600 ? 'tablet' : 'phone'; document.body.dataset.o = w > h ? 'land' : 'port'; }

  /* ---- start screen ---- */
  let coverV = null;
  function setup() {
    root.innerHTML = ''; device();
    if (window._raf) { cancelAnimationFrame(window._raf); window._raf = 0; }
    if (coverV) { try { coverV.dispose(); } catch (e) { } coverV = null; }
    const b = el('div', 'menu'); const saves = getSaves();
    const lvName = l => l === 'easy' ? 'Fácil' : l === 'hard' ? 'Difícil' : 'Medio';
    b.innerHTML = '<canvas class="cover"></canvas><div class="cv-shade"></div>' +
      '<div class="cv-title"><small>UWE ROSENBERG · EDICIÓN REVISADA</small><h1>AGRI<span>COLA</span></h1><p>☕ Una granja, 14 rondas, mucho que alimentar</p></div>' +
      '<div class="mb cozy">' +
      '<label>Jugadores <select id="np">' + [1, 2, 3, 4, 5, 6].map(n => '<option' + (n === 2 ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' +
      '<label>Dificultad IA <select id="lv"><option value="easy">Fácil</option><option value="medium" selected>Medio</option><option value="hard">Difícil</option></select></label>' +
      '<button id="go" class="big">▶ Empezar la partida</button>' +
      '<details><summary>🛠 Opciones de la partida</summary><label><input type="checkbox" id="cards" checked> Cartas (oficios y menores)</label><label><input type="checkbox" id="vt"> Ficha de acción extra (2-4 jug.)</label><button id="solo" class="alt">🧑‍🌾 Solitario: elegir mis cartas y el orden de las rondas</button><small id="soloinfo"></small><label>Reparto de cartas <select id="dv"><option value="">Normal (7+7)</option><option value="full">Draft completo</option><option value="quick">Draft rápido (3+2+2)</option><option value="ten">10 cartas, elegir 7</option><option value="l5">Mano viva 5+5</option><option value="l3">Mano viva 3+3</option></select></label><label><input type="checkbox" id="cf"' + (S.confirm ? ' checked' : '') + '> Confirmar mis acciones</label></details>' +
      '<details><summary>🌐 Jugar online</summary><button id="onl" class="alt">Partida online (2 jugadores, directa)</button></details>' +
      '<details><summary>🌾 Campañas</summary><button id="camp" class="alt">Campaña en solitario</button><button id="campmp" class="alt">Campaña multijugador (3 partidas)</button></details>' +
      (saves.length ? '<div class="saves"><b>Partidas guardadas</b>' + saves.map(sv => '<div class="sv"><span>' + sv.meta.np + ' jug. · ' + lvName(sv.meta.lv) + ' · ronda ' + sv.round + (sv.meta.camp ? ' · campaña ' + sv.meta.camp.n : '') + (sv.over ? ' · terminada' : '') + '<br><small>' + fmtDate(sv.date) + '</small></span><button data-l="' + sv.id + '">Continuar</button><button data-d="' + sv.id + '" class="del">🗑</button></div>').join('') + '</div>' : '') + '</div>';
    root.appendChild(b);
    try { coverV = Scene3D.cover($('.cover', b), ASSETS); } catch (e) { }
    $('#cf', b).onchange = e => { S.confirm = e.target.checked; saveSettings(); };
    $('#go', b).onclick = () => { newGame({ np: +$('#np', b).value, lv: $('#lv', b).value, cards: $('#cards', b).checked, vt: $('#vt', b).checked, dv: $('#dv', b).value, hp: SOLO.hp, ro: SOLO.ro }); };
    $('#solo', b).onclick = () => soloChoice(b);
    $('#onl', b).onclick = onlineMenu;
    $('#camp', b).onclick = campMenu; $('#campmp', b).onclick = campMpMenu;
    b.querySelectorAll('[data-l]').forEach(x => x.onclick = () => loadGame(x.dataset.l));
    b.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { LS.set('agricola.saves', getSaves().filter(s => s.id !== x.dataset.d)); setup(); });
    window.addEventListener('resize', () => { if (coverV) coverV.resize(); });
  }
  /* ---- solo (reglamento p.12): "si quieres, puedes elegir tus cartas de mano e incluso el orden en que entran en juego las cartas de acción" ---- */
  const SOLO = window.SOLO = { hp: undefined, ro: undefined };
  function soloChoice(menu) {
    if (+$('#np', menu).value !== 1) { $('#soloinfo', menu).textContent = 'Solo disponible con 1 jugador.'; return; }
    const occs = window.AgricolaOccData.OCC_DATA.filter(c => parseInt(c.players, 10) <= 1).map(c => c.id), mins = window.AgricolaMinorData.MINOR_DATA.map(c => c.id);
    const st = SOLO.hp ? { occ: SOLO.hp.occ.slice(), minor: SOLO.hp.minor.slice() } : { occ: [], minor: [] };
    const stages = E.STAGES.map(g => g.map(c => c.id)); let ro = SOLO.ro ? SOLO.ro.slice() : [].concat(...stages);
    let pp; const body = el('div', 'solo'); const nm = id => (E.STAGES.flat().find(c => c.id === id) || {}).name || cname(id);
    const mk = (title, list, key, max) => { const box = el('details'); const cnt = el('summary'); box.appendChild(cnt); const l = el('div', 'solol');
      const upd = () => { cnt.textContent = title + ' (' + st[key].length + '/' + max + ')'; l.querySelectorAll('input').forEach(i => { i.disabled = !i.checked && st[key].length >= max; }); };
      list.forEach(id => { const lab = el('label'); const c = el('input'); c.type = 'checkbox'; c.checked = st[key].includes(id); c.onchange = () => { if (c.checked) st[key].push(id); else st[key].splice(st[key].indexOf(id), 1); upd(); }; lab.appendChild(c); lab.appendChild(document.createTextNode(' ' + cname(id))); l.appendChild(lab); });
      box.appendChild(l); upd(); return box; };
    body.appendChild(el('div', 'prompt', 'El resto de tu mano (hasta 7 oficios y 7 menores) se reparte al azar.'));
    body.appendChild(mk('Oficios', occs, 'occ', 7)); body.appendChild(mk('Mejoras menores', mins, 'minor', 7));
    const ord = el('div'); const draw = () => { ord.innerHTML = '<b>Orden de las cartas de acción (dentro de cada etapa)</b>'; let k = 0; stages.forEach((g, si) => { const k0 = k; const row = el('div', 'prompt', 'Etapa ' + (si + 1)); ord.appendChild(row);
      const seg = ro.slice(k0, k0 + g.length); seg.forEach((id, j) => { const r = el('div'); r.appendChild(document.createTextNode((k0 + j + 1) + '. ' + nm(id) + ' ')); const up = el('button', 'alt', '▲'), dn = el('button', 'alt', '▼');
        up.onclick = () => { if (j > 0) { const a = k0 + j; [ro[a - 1], ro[a]] = [ro[a], ro[a - 1]]; draw(); } }; dn.onclick = () => { if (j < g.length - 1) { const a = k0 + j; [ro[a + 1], ro[a]] = [ro[a], ro[a + 1]]; draw(); } }; r.appendChild(up); r.appendChild(dn); ord.appendChild(r); }); k += g.length; }); };
    draw(); body.appendChild(ord);
    const ok = el('button', 'big', 'Guardar elección'); ok.onclick = () => { SOLO.hp = { occ: st.occ.slice(), minor: st.minor.slice() }; SOLO.ro = ro.slice(); $('#soloinfo', menu).textContent = 'Elegido: ' + st.occ.length + ' oficios, ' + st.minor.length + ' menores y orden de rondas.'; pp.remove(); };
    const rs = el('button', 'alt', 'Quitar elección (todo al azar)'); rs.onclick = () => { SOLO.hp = undefined; SOLO.ro = undefined; $('#soloinfo', menu).textContent = ''; pp.remove(); };
    body.appendChild(ok); body.appendChild(rs); pp = popup('Solitario: tus cartas y el orden', body, { close: true });
  }
  function dvVar(v) { return v === 'full' || v === 'quick' || v === 'ten' ? { draft: v } : v === 'l5' ? { living: '5' } : v === 'l3' ? { living: '3' } : undefined; }
  function newGame(m) { m.seed = (Math.random() * 1e9) | 0; saveId = 'g' + Date.now(); start(m, []); }
  function loadGame(id) { const sv = getSaves().find(s => s.id === id); if (!sv) return; saveId = sv.id; start(sv.meta, sv.hist); }
  function start(m, replay) {
    if (coverV) { try { coverV.dispose(); } catch (e) { } coverV = null; }
    meta = m; level = m.lv || 'medium'; hist = []; busy = false; root.innerHTML = ''; me = m.me || 0; hidden = false;
    const players = Array.from({ length: m.np }, (_, i) => m.online ? { name: i === 0 ? 'Anfitrión' : 'Invitado', human: true } : { name: i === 0 ? 'Tú' : 'IA ' + i, human: i === 0 });
    G = (m.cards ? C : E).newGame({ players, seed: m.seed, variantTile: !!m.vt, settings: { notices: true, cards: !!m.cards, variants: m.cards ? dvVar(m.dv) : undefined }, campaign: m.camp || undefined, startPlayer: m.sp, bonusFood: m.bf, handPick: m.np === 1 && m.cards ? m.hp : undefined, roundOrder: m.np === 1 ? m.ro : undefined });
    E.run(G); for (const i of replay) { if (!G.pending || !Number.isInteger(i) || i < 0 || i >= G.pending.options.length) break; E.choose(G, i); hist.push(i); }
    window.G = G;
    const old = $('#c'); const canvas = old.cloneNode(); old.replaceWith(canvas); if (V) { try { V.renderer.dispose(); } catch (e) { } }
    V = Scene3D.create(canvas, ASSETS, {}); V.resize(); V.sync(G); window.V = V; V.focus('board');
    if (!canvas._wired) { canvas._wired = true; canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; }); canvas.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; down = null; onTap(e.clientX, e.clientY); }); }
    hud(); if (window._raf) cancelAnimationFrame(window._raf); (function loop() { V.render(); window._raf = requestAnimationFrame(loop); })();
    rivalLog = []; step();
  }
  let down = null, lastTap = null, tapTimer = null, rivalLog = [];

  /* ---- menu & online (WebRTC, manual one-time code exchange; no game server) ---- */
  function menu() {
    const b = el('div', 'opts');
    const l1 = el('label', null, '<input type="checkbox"' + (S.confirm ? ' checked' : '') + '> Confirmar mis acciones'); l1.firstChild.onchange = e => { S.confirm = e.target.checked; saveSettings(); }; b.appendChild(l1);
    const h = el('button', 'opt', hidden ? '👁 Mostrar fichas' : '👁 Ocultar fichas'); h.onclick = () => { toggleHide(); pp.remove(); }; b.appendChild(h);
    const s = el('button', 'opt', '🏠 Guardar y volver al inicio'); s.onclick = () => { saveGame(); if (net) net.close(); net = null; setup(); }; b.appendChild(s);
    const pp = popup('Menú', b, { close: true });
  }
  function toggleHide() { hidden = !hidden; V.setHidden(hidden); const bt = $('.hidebtn'); if (bt) bt.classList.toggle('on', hidden); }
  const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))), dec = s => JSON.parse(decodeURIComponent(escape(atob(s.trim()))));
  function gather(pc) { return new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); res(); } }; pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 5000); }); }
  function wireChannel(ch, isHost) {
    net = { send: m => { try { ch.send(JSON.stringify(m)); } catch (e) { } }, close: () => { try { ch.close(); } catch (e) { } } };
    ch.onopen = () => { if (isHost) { const m = { np: 2, lv: 'medium', cards: true, vt: false, seed: (Math.random() * 1e9) | 0, online: true, me: 0 }; net.send({ t: 'start', m }); document.querySelectorAll('.pop').forEach(p => p.remove()); saveId = null; start(m, []); } };
    ch.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'start') { document.querySelectorAll('.pop').forEach(p => p.remove()); const mm = { np: 2, lv: 'medium', cards: true, vt: false, seed: (m.m && m.m.seed) | 0, online: true, me: 1 }; start(mm, []); }
      else if (m.t === 'c' && G && m.n === hist.length && G.pending && !isMine(G.pending.pid)) doChoose(m.i, true); };
    ch.onclose = () => { if (G && meta && meta.online && !G.over) { status('Conexión perdida'); popup('Online', el('div', 'pbody', 'Se perdió la conexión con el rival.'), { close: true }); } };
  }
  function onlineMenu() {
    const b = el('div', 'opts'); b.appendChild(el('div', 'prompt', 'Conexión directa entre navegadores (WebRTC): sin servidor de partida. Solo hay que intercambiar un código una vez; ambos deben tener la app abierta.'));
    const h = el('button', 'opt', 'Crear partida (anfitrión)'), g = el('button', 'opt', 'Unirme con un código'); b.appendChild(h); b.appendChild(g); const pp = popup('Online', b, { close: true });
    const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
    const area = (lab, ro) => { const w = el('div', 'opts'); w.appendChild(el('div', 'prompt', lab)); const ta = el('textarea'); ta.rows = 5; ta.readOnly = !!ro; w.appendChild(ta); return [w, ta]; };
    h.onclick = async () => { pp.remove(); const pc = new RTCPeerConnection(ICE); const ch = pc.createDataChannel('g'); wireChannel(ch, true); await pc.setLocalDescription(await pc.createOffer()); await gather(pc);
      const [w, ta] = area('1) Envía este código a tu rival. 2) Pega aquí su respuesta.', true); ta.value = enc(pc.localDescription); const cp = el('button', 'opt', 'Copiar código'); cp.onclick = () => { ta.select(); try { navigator.clipboard.writeText(ta.value); } catch (e) { document.execCommand('copy'); } };
      const ta2 = el('textarea'); ta2.rows = 4; ta2.placeholder = 'Respuesta del rival'; const go = el('button', 'opt ok', 'Conectar'); go.onclick = async () => { try { await pc.setRemoteDescription(dec(ta2.value)); go.textContent = 'Conectando…'; } catch (e) { go.textContent = 'Código no válido'; } };
      w.appendChild(cp); w.appendChild(ta2); w.appendChild(go); popup('Crear partida online', w, { close: true }); };
    g.onclick = () => { pp.remove(); const [w, ta] = area('Pega el código del anfitrión:'); const go = el('button', 'opt ok', 'Generar respuesta'); w.appendChild(go);
      go.onclick = async () => { try { const pc = new RTCPeerConnection(ICE); pc.ondatachannel = e => wireChannel(e.channel, false); await pc.setRemoteDescription(dec(ta.value)); await pc.setLocalDescription(await pc.createAnswer()); await gather(pc);
        w.innerHTML = ''; w.appendChild(el('div', 'prompt', 'Envía este código de vuelta al anfitrión y espera a que conecte.')); const o = el('textarea'); o.rows = 6; o.readOnly = true; o.value = enc(pc.localDescription); const cp = el('button', 'opt', 'Copiar código'); cp.onclick = () => { o.select(); try { navigator.clipboard.writeText(o.value); } catch (e) { document.execCommand('copy'); } }; w.appendChild(o); w.appendChild(cp); } catch (e) { go.textContent = 'Código no válido'; } };
      popup('Unirme a una partida', w, { close: true }); };
  }

  /* ---- HUD ---- */
  let tab = 'board';
  function hud() {
    const bar = el('div', 'bar');
    [['board', 'Tablero'], ['farm', 'Mi granja'], ['majors', 'Mayores'], ['cards', 'Cartas'], ['log', 'Registro'], ['score', 'Puntos']].forEach(([k, t]) => { const b = el('button', null, t); b.onclick = () => { tab = k; if (k === 'board') V.focus(k); else if (k === 'majors') { V.focus(k); panel(k); } else if (k === 'farm') V.focus('farm:' + me); else panel(k); }; bar.appendChild(b); });
    const hb = el('button', 'hidebtn', '👁'); hb.title = 'Ocultar/mostrar fichas'; hb.onclick = toggleHide; bar.appendChild(hb); const mb = el('button', null, '⚙'); mb.onclick = menu; bar.appendChild(mb);
    root.appendChild(bar); root.appendChild(el('div', 'status', '')); root.id = 'ui';
  }
  function status(msg) { const s = $('.status'); if (!s) return; s.textContent = (msg ? msg + ' · ' : '') + 'Ronda ' + G.round + ' · ' + ({ work: 'trabajo', prep: 'preparación', afterHarvest: 'cosecha', harvest: 'cosecha' }[G.phase] || G.phase || '') + ' · ' + G.players.map(p => p.name + ': 🍞' + p.food).join('  '); }
  function panel(k) {
    const b = el('div', 'pbody');
    if (k === 'log') b.innerHTML = G.log.slice(-60).map(l => '<div>' + (l.t || l) + '</div>').join('');
    else if (k === 'score') b.innerHTML = scoreHtml();
    else if (k === 'majors') { const M = E.MAJORS, own = {}; G.players.forEach(p => (p.majors || []).forEach(m => own[m] = p.name)); b.innerHTML = Object.keys(M).filter(id => G.supplyMajors[id] || own[id]).map(id => '<div>' + M[id].name + ' · ' + E.costStr(M[id].cost) + ' · ' + (M[id].pts || 0) + ' pts · ' + (own[id] ? '<i>' + own[id] + '</i>' : 'disponible') + '</div>').join(''); }
    else if (k === 'cards') { const p = G.players[me]; const sec = (t, a) => '<b>' + t + '</b><div class="cg">' + a.map(c => '<img data-c="' + c + '" src="' + (window.CARDIMG && CARDIMG[c] || '') + '" alt="' + cname(c) + '">').join('') + '</div>'; b.innerHTML = '<small>Toca dos veces una carta para ampliarla</small>' + sec('Mano', [].concat((p.hand && p.hand.minor) || [], (p.hand && p.hand.occ) || [])) + sec('En juego', [].concat(p.minors || [], p.occs || [])); let lt = 0, lc = null; b.onclick = e => { const c = e.target.dataset && e.target.dataset.c; if (!c) return; const nw = Date.now(); if (!(lc === c && nw - lt < 380)) { lc = c; lt = nw; return; } lt = 0; const i = (C.INFO || {})[c] || {}; const d = el('div', 'opts', '<img style="width:min(86vw,380px)" src="' + CARDIMG[c] + '"><div>' + (i.text || '') + '</div>'); popup(i.name || c, d, { close: true }); }; }
    popup(k, b, { close: true });
  }
  const SL = { fields: 'Campos', pastures: 'Pastos', grain: 'Cereal', veg: 'Hortalizas', sheep: 'Ovejas', boar: 'Jabalíes', cattle: 'Vacas', unused: 'Sin usar', fencedStables: 'Establos con valla', rooms: 'Habitaciones', people: 'Familia', cards: 'Cartas', bonus: 'Bonus', begging: 'Mendigos', total: 'TOTAL' };
  function scoreHtml() { const sc = E.score(G, 0), rows = sc.rows || sc; const keys = Object.keys(SL); return '<table style="border-collapse:collapse;font-size:12px"><tr><th></th>' + G.players.map(p => '<th style="padding:2px 6px">' + p.name + '</th>').join('') + '</tr>' + keys.map(k => '<tr><td>' + SL[k] + '</td>' + G.players.map((p, i) => '<td align=center>' + (rows[i] ? rows[i][k] : '') + '</td>').join('') + '</tr>').join('') + '</table>'; }
  function cname(id) { const i = (C.INFO && C.INFO[id]) || {}; return id + ' ' + (i.name || ''); }

  /* ---- decision loop ---- */
  function isMine(pid) { return G.players[pid].human && (!meta.online || pid === me); }
  function doChoose(i, remote) {
    const pd = G.pending; if (!pd || !Number.isInteger(i) || i < 0 || i >= pd.options.length) return;
    hist.push(i); E.choose(G, i);
    if (meta.online && net && !remote) net.send({ t: 'c', n: hist.length - 1, i });
    saveGame(); step();
  }
  function describe(pd, o) { return (pd.prompt ? pd.prompt + '\n' : '') + '→ ' + (o.label || o.id); }
  function commit(i) {
    const pd = G.pending; if (!pd) return; const o = pd.options[i]; if (!o) return;
    document.querySelectorAll('.pop.ask').forEach(p => p.remove()); clearSel();
    if (!S.confirm || pd.kind === 'notice') return doChoose(i);
    const b = el('div', 'opts'); b.appendChild(el('div', 'prompt', describe(pd, o).replace(/\n/g, '<br>')));
    const row = el('div', 'row'); let pp;
    const ok = el('button', 'opt ok', 'Confirmar'); ok.onclick = () => { pp.remove(); doChoose(i); };
    const no = el('button', 'opt no', 'Cancelar'); no.onclick = () => { pp.remove(); step(); };
    row.appendChild(ok); row.appendChild(no); b.appendChild(row); pp = popup('Confirmar acción', b, {}); pp.classList.add('confirm');
  }
  function clearSel() { const s = $('.actsel'); if (s) s.remove(); }
  function step() {
    V.sync(G); status(); clearSel(); document.querySelectorAll('.pop.ask').forEach(p => p.remove());
    if (hidden) V.setHidden(true);
    if (busy) return;
    if (G.over || !G.pending) { if (G.over) { saveGame(); end(); } return; }
    const pd = G.pending, pl = G.players[pd.pid];
    if (pd.kind === 'notice' && !pl.human) { hist.push(0); E.choose(G, 0); return step(); }
    if (pl.human) { if (isMine(pd.pid)) return ask(pd); status('Esperando a ' + pl.name + '…'); return; }
    busy = true;
    setTimeout(() => {
      const d = AI.decide(G, WEIGHTS[level], level, rng), o = pd.options[d.i]; busy = false;
      hist.push(d.i); E.choose(G, d.i); saveGame();
      V.sync(G);
      if (o) { if (o.space) V.highlightSpace(o.space); if (o.cell != null) V.highlightCell(pd.pid, o.cell); rivalLog.push(pl.name + ': ' + (o.label || o.id)); rivalLog = rivalLog.slice(-4); rivalToast(); }
      step();
    }, 800);
  }
  function rivalToast() { let t = $('.rival'); if (!t) { t = el('div', 'rival'); root.appendChild(t); } t.innerHTML = '<b>Rival</b><br>' + rivalLog.map(l => '• ' + l).join('<br>'); }
  /* taps: single = act (after short delay), double = inspect */
  function onTap(x, y) {
    const now = Date.now();
    if (lastTap && now - lastTap.t < 340 && Math.hypot(x - lastTap.x, y - lastTap.y) < 28) { clearTimeout(tapTimer); lastTap = null; return inspect(x, y); }
    lastTap = { t: now, x, y }; clearTimeout(tapTimer); tapTimer = setTimeout(() => { lastTap = null; tapBoard(x, y); }, 300);
  }
  function inspect(x, y) {
    const id = V.pick(x, y);
    if (id) { const sp = G.spaces[id]; const h = []; h.push('<b>' + sp.name + '</b>' + (sp.round ? ' (ronda ' + sp.round + ')' : '')); h.push(sp.occ.length ? 'Personas: ' + sp.occ.map(pid => G.players[pid].name + ' (' + COLN[pid] + ')').join(', ') : 'Libre');
      const gd = Object.keys(sp.goods || {}).filter(k => sp.goods[k] > 0); h.push(gd.length ? 'Acumulado: ' + gd.map(k => sp.goods[k] + ' ' + (GN[k] || k)).join(', ') : 'Sin bienes acumulados'); if (sp.blocked) h.push('<i>Bloqueado esta ronda</i>');
      return popup('Espacio de acción', el('div', 'pbody', h.join('<br>')), { close: true }); }
    for (let fi = 0; fi < G.players.length; fi++) { const c = V.pickCell(x, y, fi); if (c == null) continue; const p = G.players[fi]; const h = ['<b>Granja de ' + p.name + ' · casilla ' + (c + 1) + '</b>'];
      const tn = ['Vacía', 'Habitación (' + p.house + ')', 'Campo'][p.cells[c]] || '?'; h.push(tn); const f = p.fields[c]; if (f) h.push(f.n ? f.n + ' de ' + (f.crop === 'grain' ? 'cereal' : 'hortaliza') : 'Sin sembrar'); if (p.stable[c]) h.push('Establo');
      let pl = null; try { pl = E.assign(G, p, p.animals); } catch (e) { } if (pl) pl.forEach(q => { if (q && q.n && q.cells && q.cells.includes(c)) h.push(q.n + ' ' + GN[q.type] + (q.kind === 'pasture' ? ' (pasto de ' + q.cells.length + ')' : '')); });
      return popup('Casilla', el('div', 'pbody', h.join('<br>')), { close: true }); }
  }
  const GN = { wood: 'madera', clay: 'adobe', reed: 'caña', stone: 'piedra', grain: 'cereal', veg: 'hortaliza', food: 'comida', sheep: 'ovejas', boar: 'jabalíes', cattle: 'vacas' };
  function tapBoard(x, y) {
    if (busy || !G || !G.pending || !isMine(G.pending.pid)) return;
    if (G.pending.kind !== 'place') {
      const opts = G.pending.options; if (!opts.some(o => o.cell != null)) return;
      const c = V.pickCell(x, y, G.pending.pid); if (c == null) return;
      const hits = opts.map((o, i) => [o, i]).filter(([o]) => o.cell === c);
      if (!hits.length) return;
      if (hits.length === 1) return commit(hits[0][1]);
      const b = el('div', 'opts'); let pp; hits.forEach(([o, i]) => { const bt = el('button', 'opt', o.label || o.id); bt.onclick = () => { pp.remove(); commit(i); }; b.appendChild(bt); });
      pp = popup('Elegir', b, { close: true }); return;
    }
    const id = V.pick(x, y); if (!id) return;
    const idx = G.pending.options.findIndex(o => o.space === id); if (idx < 0) return;
    commit(idx);
  }
  function ask(pd) {
    if (pd.kind === 'place') { // dropdown: always available, main control in landscape
      const w = el('div', 'actsel'); const sel = el('select'); sel.appendChild(new Option('— Elegir acción (' + G.players[pd.pid].name + ') —', ''));
      pd.options.forEach((o, i) => sel.appendChild(new Option(o.label || o.id, i))); sel.onchange = () => { if (sel.value !== '') commit(+sel.value); };
      w.appendChild(sel); root.appendChild(w); return;
    }
    const body = el('div', 'opts'); body.appendChild(el('div', 'prompt', pd.prompt || ''));
    pd.options.forEach((o, i) => { const b = el('button', 'opt', o.label || o.id); b.onclick = () => commit(i); body.appendChild(b); });
    const pop = popup(pd.kind === 'notice' ? 'Aviso' : 'Decisión', body); pop.classList.add('ask');
  }
  function end() {
    const b = el('div', 'opts'); b.innerHTML = scoreHtml();
    if (meta && meta.camp && G.campaign && G.campaign.mp) { campEndMp(b); popup('Fin de la partida · Campaña', b); return; }
    if (meta && meta.camp && G.campaign) { campEnd(b); popup('Fin de la partida · Campaña', b); return; }
    popup('Fin de la partida', b);
  }
  /* ---- solo campaign (appendix p.10): 8 games, goals 50/55/59/62/64/65/66/67 (+1 afterwards), permanent occupations ---- */
  window._end = () => end();
  function campMenu() {
    root.innerHTML = ''; const b = el('div', 'setup'); let c = getCamp();
    const perm = c ? c.perm.map(cname).join(', ') || 'ninguno' : '';
    b.innerHTML = '<h2>Campaña en solitario</h2>' + (c ? '<p>Partida <b>' + c.n + '</b> · objetivo <b>' + C.campGoal(c.n) + '</b> puntos<br>Comida inicial: ' + c.food + '<br>Oficios permanentes: ' + perm + '</p><button id="cc">Continuar campaña</button><button id="cn" class="alt">Nueva campaña</button>' : '<p>Hasta 8 partidas. Tras cada partida lograda eliges un oficio jugado como permanente. Objetivos: 50, 55, 59, 62, 64, 65, 66, 67 (después +1 cada partida).</p><button id="cn">Empezar campaña</button>') + '<button id="cb" class="alt">Volver</button>';
    root.appendChild(b);
    $('#cb', b).onclick = setup;
    if (c) $('#cc', b).onclick = () => campPlay(c);
    $('#cn', b).onclick = () => { c = { n: 1, perm: [], food: 0 }; setCamp(c); campPlay(c); };
  }
  /* ---- multiplayer campaign (appendix p.10): 3 games, campaign points by rank, winner starts, last gets +1 food, keep one occupation ---- */
  const getCampMp = () => LS.get('agricola.campmp', null), setCampMp = c => LS.set('agricola.campmp', c);
  function campMpPlay(c) { newGame({ np: c.np, lv: c.lv || 'medium', cards: true, vt: false, camp: { mp: true, n: c.n, keep: c.keep.slice() }, sp: c.sp, bf: c.bf }); }
  function campMpMenu() {
    root.innerHTML = ''; const b = el('div', 'setup'); const c = getCampMp();
    b.innerHTML = '<h2>Campaña multijugador (3 partidas)</h2>' + (c ? '<p>Partida <b>' + c.n + '</b> de 3 · ' + c.np + ' jugadores<br>Puntos de campaña: ' + c.pts.join(' / ') + '</p><button id="cc">Continuar campaña</button>' : '') + '<label>Jugadores <select id="cnp"><option>2</option><option>3</option><option>4</option></select></label><button id="cn" class="alt">Nueva campaña</button><button id="cb" class="alt">Volver</button>';
    root.appendChild(b); $('#cb', b).onclick = setup;
    if (c) $('#cc', b).onclick = () => campMpPlay(c);
    $('#cn', b).onclick = () => { const np = +$('#cnp', b).value; const nc = { np, n: 1, pts: new Array(np).fill(0), tot: new Array(np).fill(0), keep: new Array(np).fill(null), lv: 'medium' }; setCampMp(nc); campMpPlay(nc); };
  }
  function campEndMp(b) {
    const c = getCampMp(); if (!c) return; const rows = E.score(G).rows, r = C.mpPoints(G.np, c.n, rows);
    if (c.counted !== c.n) { c.pts = c.pts.map((x, i) => x + r.pts[i]); c.tot = c.tot.map((x, i) => x + rows[i].total); c.counted = c.n; setCampMp(c); }
    const names = G.players.map(p => p.name);
    b.appendChild(el('div', 'prompt', 'Puntos de campaña de esta partida: ' + names.map((n, i) => n + ' ' + r.pts[i]).join(' · ') + '\nAcumulado: ' + names.map((n, i) => n + ' ' + c.pts[i]).join(' · ')));
    if (c.n >= 3) {
      const ord = c.pts.map((_, i) => i).sort((a, z) => c.pts[z] - c.pts[a] || c.tot[z] - c.tot[a]);
      b.appendChild(el('div', 'prompt', 'Campaña terminada. Ganador: ' + names[ord[0]] + (c.pts[ord[0]] === c.pts[ord[1]] ? ' (desempate por puntuación total de las tres partidas: ' + c.tot[ord[0]] + ')' : '')));
      setCampMp(null); return;
    }
    const nx = { np: c.np, n: c.n + 1, counted: c.n, pts: c.pts, tot: c.tot, lv: c.lv, sp: r.winner, bf: {}, keep: [] };
    r.lasts.forEach(i => { nx.bf[i] = 1; });
    G.players.forEach((p, i) => { if (i !== 0) { const best = p.occs.slice().sort((a, z) => ((AI.getCV()[z] || 0) - (AI.getCV()[a] || 0)))[0]; nx.keep[i] = best || null; } });
    setCampMp(nx);
    b.appendChild(el('div', 'prompt', 'Elige un oficio jugado que conservas (sin pagar su coste de oficio) para la partida ' + nx.n + ':'));
    const go = id => { nx.keep[0] = id; setCampMp(nx); campMpPlay(nx); };
    G.players[0].occs.forEach(id => { const o = el('button', 'opt', cname(id)); o.onclick = () => go(id); b.appendChild(o); });
    const o = el('button', 'opt', 'Ninguno'); o.onclick = () => go(null); b.appendChild(o);
  }
  function campPlay(c) { newGame({ np: 1, lv: 'medium', cards: true, vt: false, camp: { n: c.n, perm: c.perm.slice(), food: c.food } }); }
  function campEnd(b) {
    const c = getCamp(); if (!c) return; const score = E.score(G).rows[0].total, goal = G.campaign.goal, ok = score >= goal;
    const info = el('div', 'prompt', ok ? 'Objetivo ' + goal + ' alcanzado con ' + score + ' puntos.' : 'Objetivo ' + goal + ' no alcanzado (' + score + ' puntos). Puedes reintentar, esta vez sin comida inicial.'); b.appendChild(info);
    if (!ok) { const r = el('button', 'opt', 'Reintentar la partida ' + c.n + ' (sin comida)'); r.onclick = () => { const nc = { n: c.n, perm: c.perm.slice(), food: 0 }; setCamp(nc); campPlay(nc); }; b.appendChild(r); return; }
    const food = C.campFood(score, goal); const played = G.players[0].occs.filter(id => !c.perm.includes(id));
    b.appendChild(el('div', 'prompt', 'Elige un oficio jugado para hacerlo permanente (comida inicial de la próxima partida: ' + food + '):'));
    const go = perm => { const nc = { n: c.n + 1, perm, food }; setCamp(nc); campPlay(nc); };
    played.forEach(id => { const o = el('button', 'opt', cname(id)); o.onclick = () => go(c.perm.concat([id])); b.appendChild(o); });
    const o = el('button', 'opt', 'Ninguno'); o.onclick = () => go(c.perm.slice()); b.appendChild(o);
  }

  const css = document.createElement('style'); css.textContent = `
  #ui{position:fixed;inset:0;pointer-events:none;font:14px -apple-system,sans-serif;color:#fff}
  #ui>*{pointer-events:auto}.bar{position:fixed;top:0;left:0;right:0;display:flex;gap:4px;padding:6px;background:#000a}
  .bar button{flex:1;padding:8px 2px;font-size:12px;border:0;border-radius:6px;background:#5b7f2b;color:#fff}
  .status{position:fixed;bottom:0;left:0;right:0;padding:6px 8px;background:#000b;font-size:12px}
  .pop{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);max-width:90vw;max-height:70vh;overflow:auto;background:#2b2118ee;border:2px solid #b89b5e;border-radius:10px;z-index:9}
  .pophead{padding:8px 12px;background:#5b4426;font-weight:700;touch-action:none;cursor:move;display:flex;justify-content:space-between}
  .popx{padding:0 6px}.opts,.pbody{padding:10px;display:flex;flex-direction:column;gap:6px}.pbody{display:block}
  .opt{padding:10px;border:0;border-radius:6px;background:#8a6a2f;color:#fff;font-size:14px;text-align:left}
  .cg{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.cg img{width:84px;border-radius:5px}
  .setup{position:fixed;inset:0;background:#2b2118;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center}
  .setup button{padding:12px 30px;font-size:16px;border:0;border-radius:8px;background:#5b7f2b;color:#fff}`;
  css.textContent += `
  .row{display:flex;gap:8px}.row .opt{flex:1;text-align:center}.opt.ok{background:#3d8b3d}.opt.no{background:#a33}
  .saves{display:flex;flex-direction:column;gap:6px;width:min(92vw,420px)}.sv{display:flex;align-items:center;gap:6px;background:#3a2d20;padding:6px 8px;border-radius:8px}.sv span{flex:1;font-size:13px}.sv button{padding:8px 12px;font-size:13px}.sv .del{background:#8a3a3a}

  .menu{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(120% 90% at 50% 0%,#5a3a22 0%,#2b1a24 60%,#1d1219 100%);overflow:auto;color:#f6e7cf}
  .menu .cover{position:relative;width:100%;height:46vh;flex:none;display:block}
  .menu .cv-shade{position:absolute;left:0;right:0;top:calc(46vh - 90px);height:90px;background:linear-gradient(transparent,#2b1a24);pointer-events:none}
  .menu .cv-title{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 10px);text-align:center;pointer-events:none;text-shadow:0 2px 8px #000a}
  .menu .cv-title small{letter-spacing:3px;font-size:10px;opacity:.8}
  .menu .cv-title h1{margin:2px 0;font:700 38px Georgia,serif;letter-spacing:8px}.menu .cv-title h1 span{color:#f0b840}
  .menu .cv-title p{margin:0;font-size:13px;opacity:.9}
  .mb.cozy{position:relative;margin:-24px 14px 24px;padding:16px;background:#3a2330d9;backdrop-filter:blur(8px);border:1px solid #e0a05a44;border-radius:22px;box-shadow:0 10px 30px #0008;display:flex;flex-direction:column;gap:10px}
  .solol{max-height:40vh;overflow:auto;display:flex;flex-direction:column;gap:2px;font-size:13px} .solol label{justify-content:flex-start!important} .solo{max-height:80vh;overflow:auto;display:flex;flex-direction:column;gap:8px} .solo button{padding:2px 8px;margin-left:4px}
  .mb.cozy label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:15px}
  .mb.cozy select{background:#241520;color:#f6e7cf;border:1px solid #e0a05a66;border-radius:12px;padding:8px 10px;font-size:15px}
  .mb.cozy input[type=checkbox]{accent-color:#f08a24;width:18px;height:18px}
  .mb.cozy button{border:0;border-radius:14px;padding:11px;font-size:15px;color:#fff;background:#4a3a55;width:100%}
  .mb.cozy button.big{background:linear-gradient(#ffa13a,#e0701a);font-size:19px;font-weight:700;padding:15px;box-shadow:0 5px 0 #8f420d,0 8px 16px #0006}
  .mb.cozy button.big:active{transform:translateY(4px);box-shadow:0 1px 0 #8f420d}
  .mb.cozy button.alt{background:#2f5f8f}
  .mb.cozy details{background:#2a1a26;border-radius:14px;padding:8px 12px}.mb.cozy summary{cursor:pointer;font-size:14px;padding:4px 0}
  .mb.cozy details label{margin:8px 0}
  .mb.cozy .saves{border-top:1px solid #e0a05a33;padding-top:8px}
  @media (orientation:landscape) and (max-height:600px){.menu{flex-direction:row}.menu .cover{width:48%;height:100vh}.menu .cv-shade{display:none}.menu .cv-title{right:auto;width:48%;top:8px}.menu .cv-title h1{font-size:30px}.mb.cozy{margin:10px 14px;flex:1;overflow:auto}}
  .setup{overflow:auto;padding:16px 0}.setup .alt{background:#2f5f8f}
  textarea{width:min(80vw,420px);background:#1b140e;color:#fff;border:1px solid #b89b5e;border-radius:6px;font-size:11px}
  .actsel{position:fixed;top:52px;right:8px;z-index:5}.actsel select{max-width:62vw;padding:10px;font-size:15px;border-radius:8px;background:#5b4426;color:#fff;border:2px solid #b89b5e}
  .rival{position:fixed;left:6px;top:52px;max-width:46vw;padding:6px 8px;background:#5a1f1fcc;border:1px solid #e0a040;border-radius:8px;font-size:12px;z-index:4}
  .hidebtn.on{background:#a36a1f}.pop.confirm{border-color:#7fd07f}
  body[data-o=land] .bar{top:0;bottom:0;right:auto;left:0;width:46px;flex-direction:column;padding:4px;overflow:hidden}
  body[data-o=land] .bar button{font-size:10px;padding:6px 0;min-height:34px}
  body[data-o=land] .status{left:50px;font-size:11px}body[data-o=land] .actsel{top:6px}body[data-o=land] .rival{left:52px;top:6px}
  body[data-dev=tablet] #ui,body[data-dev=pc] #ui{font-size:16px}
  body[data-dev=tablet] .pop,body[data-dev=pc] .pop{max-width:560px}
  body[data-dev=tablet] .bar button,body[data-dev=pc] .bar button{font-size:15px;padding:10px 4px}
  body[data-dev=tablet] .cg img,body[data-dev=pc] .cg img{width:118px}
  body[data-dev=pc] .bar{left:50%;transform:translateX(-50%);max-width:900px;border-radius:0 0 10px 10px}
  body[data-dev=pc] .opt:hover,body[data-dev=pc] .bar button:hover{filter:brightness(1.2);cursor:pointer}`;
  document.head.appendChild(css);
  const onRes = () => { const prev = document.body.dataset.o; device(); if (V) { V.resize(); if (prev && prev !== document.body.dataset.o) V.focus('board'); } }; window.addEventListener('resize', onRes); window.addEventListener('orientationchange', () => setTimeout(() => { onRes(); if (V) V.focus('board'); }, 250));
  window.AgricolaApp = { setup, start };
  setup();
})();
