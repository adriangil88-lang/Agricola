'use strict';
/* three.js view of an Agricola game: boards, farms, pieces. Pure view: sync(state) redraws dynamic parts. */
(function (root) {
  const T = root.THREE;
  const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'white'];
  const CELL_U = [0.136, 0.316, 0.50, 0.68, 0.864], CELL_V = [0.344, 0.597, 0.847]; // cell centres on the farm texture (u,v)
  const FARM_W = 16, FARM_H = FARM_W / 1.403;
  /* action-space anchors on the textures (u,v within each board texture) */
  const BASE_SP = {
    farmExpansion: [0.061, 0.085], meetingPlace: [0.061, 0.206], grainSeeds: [0.061, 0.303], farmland: [0.061, 0.412], lessons1: [0.061, 0.516], dayLaborer: [0.061, 0.642],
    forest: [0.167, 0.286], clayPit: [0.139, 0.387], reedBank: [0.167, 0.521], fishing: [0.139, 0.642]
  };
  const ROUND_SLOT = { 1: [0.142, 0.109], 2: [0.226, 0.109], 3: [0.226, 0.344], 4: [0.226, 0.576], 5: [0.302, 0.109], 6: [0.302, 0.344], 7: [0.302, 0.576], 8: [0.379, 0.109], 9: [0.379, 0.344], 10: [0.459, 0.109], 11: [0.459, 0.344], 12: [0.533, 0.109], 13: [0.533, 0.344], 14: [0.607, 0.109] };

  function parseOBJ(text) {
    const v = [], vt = [], vn = [], pos = [], uv = [], nor = [];
    for (const line of text.split('\n')) {
      const p = line.trim().split(/\s+/);
      if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
      else if (p[0] === 'vt') vt.push([+p[1], +p[2]]);
      else if (p[0] === 'vn') vn.push([+p[1], +p[2], +p[3]]);
      else if (p[0] === 'f') {
        const f = p.slice(1).map(t => t.split('/').map(x => (x === '' ? NaN : parseInt(x, 10))));
        for (let i = 1; i < f.length - 1; i++) for (const q of [f[0], f[i], f[i + 1]]) {
          const a = v[q[0] > 0 ? q[0] - 1 : v.length + q[0]]; pos.push(a[0], a[1], a[2]);
          if (q.length > 1 && !isNaN(q[1])) { const t = vt[q[1] > 0 ? q[1] - 1 : vt.length + q[1]]; uv.push(t[0], t[1]); } else uv.push(0, 0);
          if (q.length > 2 && !isNaN(q[2])) { const n = vn[q[2] > 0 ? q[2] - 1 : vn.length + q[2]]; nor.push(n[0], n[1], n[2]); } else nor.push(0, 1, 0);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    return g;
  }

  function create(canvas, assets, opts) {
    opts = opts || {};
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!opts.preserve });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, opts.maxDpr || 2));
    const scene = new T.Scene(); scene.background = new T.Color(0x2b2118);
    const camera = new T.PerspectiveCamera(45, 1, 0.5, 400);
    scene.add(new T.AmbientLight(0xffffff, 0.75));
    const sun = new T.DirectionalLight(0xfff2dd, 0.9); sun.position.set(-20, 60, 30); scene.add(sun);
    const geoms = {}, texs = {}, mats = {};
    const loader = new T.TextureLoader();
    const tex = n => { if (!texs[n]) { const t = loader.load(assets.tex[n]); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; texs[n] = t; } return texs[n]; };
    const geo = n => { if (!geoms[n]) geoms[n] = parseOBJ(assets.obj[n]); return geoms[n]; };
    const mat = (tn) => { if (!mats[tn]) mats[tn] = new T.MeshLambertMaterial({ map: tex(tn) }); return mats[tn]; };
    const FOODC = { food: 0xe0b040, fire: 0xff8030 };
    const mesh = (obj, tn) => { if (!assets.obj[obj]) return new T.Mesh(new T.SphereGeometry(0.4, 8, 6), new T.MeshLambertMaterial({ color: FOODC[obj] || 0xdddddd })); return new T.Mesh(geo(obj), mat(tn)); };

    const world = new T.Group(); scene.add(world);
    const dyn = new T.Group(); world.add(dyn);        // rebuilt on every sync
    const layout = { spaces: {}, farms: [], majors: null };

    /* ---- static scene ---- */
    // table
    if (assets.obj.table) { const tb = mesh('table', 'table'); tb.scale.set(5, 5, 5); tb.position.y = -3; world.add(tb); }
    else { const tb = new T.Mesh(new T.PlaneGeometry(400, 260), new T.MeshLambertMaterial({ map: tex('table') })); tb.rotation.x = -Math.PI / 2; tb.position.y = -0.3; world.add(tb); }
    // game board
    const board = mesh('board', 'board'); board.position.set(0, 0, 0); world.add(board);
    const bb = { x0: -18.16, x1: 21.06, z0: -8.85, z1: 10.85 };
    const baseUV = (u, v) => new T.Vector3(bb.x0 + u * (bb.x1 - bb.x0), 0.2, bb.z0 + v * (bb.z1 - bb.z0));
    for (const id in BASE_SP) layout.spaces[id] = baseUV(...BASE_SP[id]);
    for (const r in ROUND_SLOT) layout.roundSlot = Object.assign(layout.roundSlot || {}, { [r]: baseUV(...ROUND_SLOT[r]) });

    /* extension boards (3-4 and 5-6 players): each mesh is double-sided (3p/4p, 5p/6p). The face that matches the player count is turned up and oriented so the text reads upright;
       the card centres below are pixel positions on the printed texture (4096 px wide), converted with the affine UV map of each face. */
    const EXT_FACE = {   // u = ax*x + bx, v = az*z + bz (local mesh coords); sx,sz = orientation sign after the flip; H = texture height
      3: { W: 4096, H: 4811, ax: 0.05936, bx: 0.23985, az: -0.05056, bz: 0.50236, sx: 1, sz: 1 },
      4: { W: 4096, H: 4811, ax: 0.05963, bx: 0.74153, az: 0.05047, bz: 0.50397, sx: 1, sz: -1 },
      5: { W: 4096, H: 2875, ax: -0.03591, bx: 0.24456, az: -0.05115, bz: 0.50192, sx: -1, sz: 1 },
      6: { W: 4096, H: 2875, ax: -0.03589, bx: 0.74581, az: 0.05111, bz: 0.49802, sx: -1, sz: -1 }
    };
    const EXT_PX = {
      3: { grove: [1451, 1032], resMarket3: [1243, 2074], hollow: [1044, 2770], lessons3: [1242, 3590] },
      4: { copse: [3100, 436], grove: [3498, 1408], resMarket4: [3300, 2095], hollow: [3103, 2800], lessons4: [3299, 3626], travelingPlayers: [3499, 4407] },
      5: { lessons5a: [915, 270], copse5: [1726, 293], riverbank: [1075, 800], grove5: [1385, 740], lessons5b: [955, 1305], modestWish: [1520, 1330], animalMarket: [907, 1930], resMarket5: [1585, 1740], hollow5: [1400, 2080], houseBuilding: [942, 2570], travelPl5: [1670, 2580] }
    };
    const EXT6_EXTRA = { farmSupplies: [2372, 400], resTrade: [2373, 1040], corral: [2375, 1500], sideJob: [2376, 1990], improvement6: [2371, 2600] };   // column only printed on the 6-player face
    function extSpaces(np, cx) {
      const F = EXT_FACE[np]; if (!F) return {}; const out = {}; const put = (id, px, py) => { const u = px / F.W, v = 1 - py / F.H, lx = (u - F.bx) / F.ax, lz = (v - F.bz) / F.az; out[id] = new T.Vector3(cx + F.sx * lx, 0.2, F.sz * lz); };
      if (np <= 4) for (const id in EXT_PX[np]) put(id, EXT_PX[np][id][0], EXT_PX[np][id][1]);
      else { for (const id in EXT_PX[5]) put(id, EXT_PX[5][id][0] + (np === 6 ? 2048 : 0), EXT_PX[5][id][1]); if (np === 6) for (const id in EXT6_EXTRA) put(id, EXT6_EXTRA[id][0], EXT6_EXTRA[id][1]); }
      return out;
    }
    function buildExtension(np) {
      if (np >= 5) { const m = mesh('ext56', 'ext56'); m.position.set(bb.x1 + 7.5, 0, 0); if (np === 5) m.rotation.z = Math.PI; else m.rotation.y = Math.PI; world.add(m); layout.ext = { cx: bb.x1 + 7.5, w: 13.9 }; }
      else if (np >= 3) { const m = mesh('ext34', 'ext34'); m.position.set(bb.x1 + 4.5, 0, 0); if (np === 4) m.rotation.x = Math.PI; world.add(m); layout.ext = { cx: bb.x1 + 4.5, w: 8.4 }; }
      if (layout.ext) Object.assign(layout.spaces, extSpaces(np, layout.ext.cx));
    }
    // farms and majors board
    function buildFarms(np) {
      const mj = new T.Mesh(new T.PlaneGeometry(FARM_W, FARM_H), new T.MeshLambertMaterial({ map: tex('majors') })); mj.rotation.x = -Math.PI / 2; mj.position.set(-34, 0, 0); world.add(mj);
      layout.majors = { x: -34, z: 0 };
      for (let i = 0; i < np; i++) {
        const g = new T.Group();
        const f = new T.Mesh(new T.PlaneGeometry(FARM_W, FARM_H), new T.MeshLambertMaterial({ map: tex('farm') })); f.rotation.x = -Math.PI / 2; g.add(f);
        // positions: bottom row (z+) for players 0..2, top row for 3..5
        const col = i % 3, row = Math.floor(i / 3);
        g.position.set(-14 + col * 18, 0.05, row === 0 ? 24 : -24); if (row === 1) g.rotation.y = Math.PI;
        world.add(g); layout.farms.push({ g, w: FARM_W });
      }
    }
    let builtNp = 0;
    function ensure(np) { if (builtNp === np) return; builtNp = np; buildExtension(np); buildFarms(np); }

    const cellPos = (fi, c) => { const r = Math.floor(c / 5), cc = c % 5; return new T.Vector3((CELL_U[cc] - 0.5) * FARM_W, 0.1, (CELL_V[r] - 0.5) * FARM_H); };
    function addTo(group, m, p, ry, sc) { m.position.copy(p); if (ry) m.rotation.y = ry; if (sc) m.scale.setScalar(sc); group.add(m); return m; }

    /* ---- dynamic part: farm contents, people, goods ---- */
    function sync(s) {
      ensure(s.np);
      while (dyn.children.length) { const c = dyn.children[0]; dyn.remove(c); }
      s.players.forEach((p, i) => {
        const fr = layout.farms[i]; if (!fr) return; const g = new T.Group(); fr.g.add(g); dyn.add(new T.Group());
        fr.dynGroup && fr.g.remove(fr.dynGroup); fr.dynGroup = g;
        const col = COLORS[p.id];
        for (let c = 0; c < 15; c++) {
          const pos = cellPos(i, c);
          if (p.cells[c] === 1) { const m = new T.Mesh(new T.BoxGeometry(2.6, 0.9, 2.6), new T.MeshLambertMaterial({ color: p.house === 'wood' ? 0x9a6b3a : p.house === 'clay' ? 0xc27a4a : 0xb8b8b8 })); addTo(g, m, pos.clone().setY(0.5)); }
          if (p.cells[c] === 2) { const m = new T.Mesh(new T.BoxGeometry(2.6, 0.3, 2.6), new T.MeshLambertMaterial({ color: 0x6b4a2a })); addTo(g, m, pos.clone().setY(0.2));
            const fd = p.fields[c]; if (fd) { for (let k = 0; k < fd.n; k++) { const m2 = mesh(fd.crop === 'grain' ? 'grain' : 'veg', fd.crop === 'grain' ? 't_grain' : 't_veg'); addTo(g, m2, pos.clone().add(new T.Vector3(-0.9 + k * 0.9, 0.5, (k % 2) * 0.6 - 0.3)), 0, 0.8); } } }
          if (p.stable[c]) addTo(g, mesh('stable_' + col, 'c_' + col), pos.clone().add(new T.Vector3(0.8, 0.5, -0.8)), 0, 1.4);
        }
        // fences
        for (let e = 0; e < 38; e++) if (p.fence[e]) {
          let a, b;
          if (e < 20) { const r = Math.floor(e / 5), c = e % 5; a = new T.Vector3((CELL_U[c] - 0.5) * FARM_W, 0.4, (CELL_V[0] + (r - 0.5) * (CELL_V[1] - CELL_V[0]) - 0.5) * FARM_H); }
          else { const k = e - 20, r = Math.floor(k / 6), c = k % 6; a = new T.Vector3((CELL_U[0] + (c - 0.5) * (CELL_U[1] - CELL_U[0]) - 0.5) * FARM_W, 0.4, (CELL_V[r] - 0.5) * FARM_H); }
          const m = mesh('fence_' + col, 'c_' + col); m.position.copy(a); if (e >= 20) m.rotation.y = Math.PI / 2; g.add(m);
        }
        // house goods / people counters (3D tokens in the top strip)
        const res = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg'];
        res.forEach((r, k) => { const n = Math.min(p[r], 6); for (let j = 0; j < n; j++) addTo(g, mesh(r, 't_' + r), new T.Vector3(-7 + k * 2.3, 0.3 + j * 0.25, -FARM_H / 2 + 0.9), 0, 0.9); });
        // animals placed in their pastures / stables / house (engine assignment)
        let pl = null; try { pl = root.Agricola && root.Agricola.assign(s, p, p.animals); } catch (e) { pl = null; }
        if (pl) { let extra = 0; for (const c of pl) { if (!c || !c.type || !c.n) continue; const nm = c.type, cells = c.kind === 'house' ? [(function () { for (let q = 0; q < 15; q++) if (p.cells[q] === 1) return q; return 5; })()] : c.cells;
            for (let j = 0; j < c.n; j++) { if (cells && cells.length) { const cc = cells[j % cells.length], base = cellPos(i, cc), k = Math.floor(j / cells.length); const off = new T.Vector3(((j % 2) - 0.5) * 1.3 + (k % 2) * 0.3, 0.2 + (c.kind === 'house' ? 1.2 : 0), (Math.floor(j / 2) % 2 - 0.5) * 1.2); addTo(g, mesh(nm, 't_' + nm), base.clone().add(off), 0, 1); }
              else { addTo(g, mesh(nm, 't_' + nm), new T.Vector3(-7 + (extra++) * 1.6, 0.5, FARM_H / 2 + 1.2), 0, 1); } } } }
        else { let ai = 0; for (const a of ['sheep', 'boar', 'cattle']) for (let j = 0; j < p.animals[a]; j++) { addTo(g, mesh(a, 't_' + a), new T.Vector3(-7 + (ai % 10) * 1.6, 0.5, FARM_H / 2 + 1.2 + Math.floor(ai / 10) * 1.2), 0, 1); ai++; } }
        // people at home / on spaces handled below
        let home = p.people - (p.placed || 0); home = Math.max(0, home);
        const rc = []; for (let c = 0; c < 15; c++) if (p.cells[c] === 1) rc.push(c);
        for (let j = 0; j < home; j++) { const pos = j < rc.length ? cellPos(i, rc[j]).add(new T.Vector3(0, 1.0, 0)) : new T.Vector3(-FARM_W / 2 + 1.3 + (j - rc.length) * 1.6, 1.2, FARM_H / 2 - 0.2); const pm = addTo(g, mesh('person_' + col, 'c_' + col), pos, 0, 0.8); pm.userData.person = p.id; }
      });
      layout.dynSpaces = {}; const vts = Object.keys(s.spaces).filter(k => s.spaces[k].tile === 'vt' || (k === 'sideJob' && s.np <= 4));
      if (vts.length && !layout.vtDone) { layout.vtDone = true; const w = vts.length * 4 + 1, cv = document.createElement('canvas'); cv.width = 128 * vts.length; cv.height = 128; const cx = cv.getContext('2d'); cx.fillStyle = '#e8d9a8'; cx.fillRect(0, 0, cv.width, 128); cx.fillStyle = '#3a2a10'; cx.font = 'bold 15px sans-serif'; vts.forEach((k, i) => { cx.strokeRect(i * 128 + 4, 4, 120, 120); cx.fillText(s.spaces[k].name.slice(0, 15), i * 128 + 10, 64); });
        const tl = new T.Mesh(new T.PlaneGeometry(w, 4), new T.MeshLambertMaterial({ map: new T.CanvasTexture(cv) })); tl.rotation.x = -Math.PI / 2; tl.position.set(bb.x1 - w / 2 - 1, 0.15, bb.z1 + 3); world.add(tl); layout.vtPos = {}; vts.forEach((k, i) => { layout.vtPos[k] = new T.Vector3(bb.x1 - w - 1 + 2.5 + i * 4, 0.3, bb.z1 + 3); }); }
      if (layout.vtPos) Object.assign(layout.dynSpaces, layout.vtPos); for (const id in s.spaces) { const sp = s.spaces[id]; if (!layout.spaces[id] && sp.round && layout.roundSlot && layout.roundSlot[sp.round]) layout.dynSpaces[id] = layout.roundSlot[sp.round]; }
      // people on action spaces
      for (const id in s.spaces) {
        const sp = s.spaces[id], pos = layout.spaces[id] || (sp.round && layout.roundSlot && layout.roundSlot[sp.round]);
        if (!pos) continue;
        sp.occ.forEach((pid, k) => { const m = mesh('person_' + COLORS[pid], 'c_' + COLORS[pid]); m.position.copy(pos).add(new T.Vector3(k * 1.2, 1.2, 0)); m.scale.setScalar(0.8); m.userData.person = pid; dyn.add(m); });
        let k = 0; for (const gd in sp.goods) { const n = Math.min(sp.goods[gd], 10); const nm = { sheep: 'sheep', boar: 'boar', cattle: 'cattle' }[gd] || gd; for (let j = 0; j < n; j++) { const m = mesh(nm, 't_' + nm); m.position.copy(pos).add(new T.Vector3(1.6 + k * 1.5, 0.4 + (j % 5) * 0.3, 1.2 + Math.floor(j / 5) * 1.1)); m.userData.good = 1; dyn.add(m); } k++; }
      }
    }

    /* ---- people slide animation, highlights, hide pieces ---- */
    const anims = [], fxs = []; let prevPeople = null, hidden = false;
    function applyHide() { dyn.visible = !hidden; layout.farms.forEach(f => { if (f.dynGroup) f.dynGroup.visible = !hidden; }); }
    function afterSync() {
      scene.updateMatrixWorld(true);
      const now = {}; const list = [];
      const walk = o => { if (o.userData && o.userData.person != null) { const w = new T.Vector3(); o.getWorldPosition(w); (now[o.userData.person] = now[o.userData.person] || []).push({ o, w }); list.push(o); return; } o.children.forEach(walk); };
      walk(dyn); layout.farms.forEach(f => f.dynGroup && walk(f.dynGroup));
      if (prevPeople) for (const pid in now) {
        const prev = (prevPeople[pid] || []).map(x => x.clone ? x : x), cur = now[pid].slice(), pv = prev.slice();
        for (let i = cur.length - 1; i >= 0; i--) { const j = pv.findIndex(q => q.distanceTo(cur[i].w) < 0.05); if (j >= 0) { pv.splice(j, 1); cur.splice(i, 1); } }
        cur.forEach((c, k) => { const from = pv[k]; if (!from) return; c.o.userData.anim = true; anims.push({ o: c.o, from, to: c.w.clone(), t0: performance.now(), dur: 700 }); const pos = from.clone(); c.o.position.copy(c.o.parent.worldToLocal(pos));
          const geo = new T.BufferGeometry().setFromPoints([from.clone().setY(0.5), c.w.clone().setY(0.5)]); const ln = new T.Line(geo, new T.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 })); world.add(ln); fxs.push({ o: ln, t0: performance.now(), dur: 4500, kind: 'trail' }); });
      }
      prevPeople = {}; for (const pid in now) prevPeople[pid] = now[pid].map(x => x.w.clone());
      applyHide();
    }
    function ring(pos, color) { const r = new T.Mesh(new T.RingGeometry(1.6, 2.2, 32), new T.MeshBasicMaterial({ color: color || 0xffe066, transparent: true, opacity: 0.9, side: T.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.copy(pos).setY(0.4); world.add(r); fxs.push({ o: r, t0: performance.now(), dur: 4500, kind: 'ring' }); }
    function highlightSpace(id) { const p = layout.spaces[id] || (layout.dynSpaces && layout.dynSpaces[id]); if (p) ring(p); }
    function highlightCell(fi, c) { const f = layout.farms[fi]; if (!f) return; scene.updateMatrixWorld(true); const w = f.g.localToWorld(cellPos(fi, c)); ring(w); }
    function stepFx() {
      const now = performance.now();
      for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i], k = Math.min(1, (now - a.t0) / a.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; const w = a.from.clone().lerp(a.to, e); w.y += Math.sin(Math.PI * k) * 4; if (a.o.parent) a.o.position.copy(a.o.parent.worldToLocal(w)); if (k >= 1) anims.splice(i, 1); }
      for (let i = fxs.length - 1; i >= 0; i--) { const f = fxs[i], k = (now - f.t0) / f.dur; if (k >= 1) { world.remove(f.o); fxs.splice(i, 1); continue; } f.o.material.opacity = (f.kind === 'ring' ? 0.45 + 0.45 * Math.sin(now / 150) : 0.9) * (1 - k * k); if (f.kind === 'ring') f.o.scale.setScalar(1 + 0.12 * Math.sin(now / 150)); }
    }
    function setHidden(b) { hidden = !!b; applyHide(); }

    /* ---- camera: orbit / pan / pinch ---- */
    const cam = { theta: 0, phi: 1.05, dist: 70, target: new T.Vector3(0, 0, 8) };
    function updateCam() {
      const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
      camera.position.set(cam.target.x + cam.dist * sp * Math.sin(cam.theta), cam.target.y + cam.dist * cp, cam.target.z + cam.dist * sp * Math.cos(cam.theta));
      camera.lookAt(cam.target);
    }
    function resize() { const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function render() { updateCam(); stepFx(); renderer.render(scene, camera); }
    function focus(what) { // 'board' | 'farm:i' | 'majors'
      const k = what === 'board' ? 1 : Math.max(1, (what.startsWith('farm') ? 0.75 : 1.4) / camera.aspect); const r = focus0(what); cam.dist *= k; return r; }
    function focus0(what) {
      if (what === 'board') { let x0 = bb.x0, x1 = bb.x1 + (layout.ext ? layout.ext.w : 0); layout.farms.forEach(f => { x0 = Math.min(x0, f.g.position.x - FARM_W / 2); x1 = Math.max(x1, f.g.position.x + FARM_W / 2); }); const W = (x1 - x0) * 1.12 + 6; cam.target.set((x0 + x1) / 2, 0, 4); cam.theta = 0; cam.phi = 0.9; cam.dist = Math.max(40, (W / 2) / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect)); }
      else if (what === 'majors') { cam.target.set(-34, 0, 0); cam.dist = 26; cam.theta = 0; cam.phi = 0.7; }
      else if (what.startsWith('farm:')) { const f = layout.farms[+what.slice(5)]; if (f) { cam.target.set(f.g.position.x, 0, f.g.position.z); cam.dist = 24; cam.theta = f.g.rotation.y; cam.phi = 0.8; } }
    }
    // gestures
    const ptr = new Map(); let lastPinch = 0;
    canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointerup', e => { ptr.delete(e.pointerId); lastPinch = 0; });
    canvas.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); lastPinch = 0; });
    canvas.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) return; const prev = ptr.get(e.pointerId); const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 1) { cam.theta -= dx * 0.006; cam.phi = Math.max(0.25, Math.min(1.45, cam.phi - dy * 0.005)); }
      else if (ptr.size === 2) {
        const pts = [...ptr.values()], d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
        if (lastPinch) { cam.dist = Math.max(10, Math.min(140, cam.dist * lastPinch / d)); const k = cam.dist * 0.0016; cam.target.x -= (dx * Math.cos(cam.theta) - dy * Math.sin(cam.theta)) * k * 0.5; cam.target.z -= (-dx * Math.sin(cam.theta) - dy * Math.cos(cam.theta)) * k * 0.5; }
        lastPinch = d;
      }
    });
    canvas.addEventListener('wheel', e => { cam.dist = Math.max(10, Math.min(140, cam.dist * (1 + e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });
    function pick(cx, cy) { // nearest action space to a screen point (board plane y=0.2)
      const r = canvas.getBoundingClientRect(), ndc = new T.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      const rc = new T.Raycaster(); rc.setFromCamera(ndc, camera); const pl = new T.Plane(new T.Vector3(0, 1, 0), -0.2), hit = new T.Vector3();
      if (!rc.ray.intersectPlane(pl, hit)) return null; let best = null, bd = 1e9;
      const cand = Object.assign({}, layout.spaces); if (layout.dynSpaces) Object.assign(cand, layout.dynSpaces);
      for (const id in cand) { const d = hit.distanceTo(cand[id]); if (d < bd) { bd = d; best = id; } }
      return bd < 3.2 ? best : null;
    }
    function pickCell(cx, cy, fi) {
      const f = layout.farms[fi || 0]; if (!f) return null;
      const r = canvas.getBoundingClientRect(), ndc = new T.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      const rc = new T.Raycaster(); rc.setFromCamera(ndc, camera); const hit = new T.Vector3();
      if (!rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -0.1), hit)) return null;
      const l = f.g.worldToLocal(hit.clone()); let best = null, bd = 1e9;
      for (let c = 0; c < 15; c++) { const p = cellPos(fi, c), d = Math.hypot(p.x - l.x, p.z - l.z); if (d < bd) { bd = d; best = c; } }
      return bd < 2.6 ? best : null;
    }
    focus('board');
    return { pickCell, pick, sync: function (s) { sync(s); afterSync(); }, highlightSpace, highlightCell, setHidden, render, resize, focus, cam, layout, renderer, scene, camera, ensure };
  }
  /* ---- cover: pieces of the game turning slowly on a golden platform (main menu) ---- */
  function cover(canvas, assets) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2)); renderer.setClearColor(0x000000, 0);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, 0.5, 200);
    scene.add(new T.HemisphereLight(0xfff0d8, 0x6a4a30, 0.9));
    const sun = new T.DirectionalLight(0xffc880, 1.0); sun.position.set(-10, 18, 12); scene.add(sun);
    const back = new T.DirectionalLight(0x7aa8ff, 0.35); back.position.set(12, 8, -14); scene.add(back);
    const loader = new T.TextureLoader(), mats = {}, geoms = {};
    const mat = n => mats[n] || (mats[n] = (() => { const t = loader.load(assets.tex[n]); t.colorSpace = T.SRGBColorSpace; return new T.MeshLambertMaterial({ map: t }); })());
    const plat = new T.Group(); scene.add(plat);
    const disc = new T.Mesh(new T.CylinderGeometry(4.6, 4.9, 0.5, 48), new T.MeshLambertMaterial({ color: 0x4a3322 })); disc.position.y = -0.3; plat.add(disc);
    const ring = new T.Mesh(new T.TorusGeometry(4.75, 0.09, 8, 64), new T.MeshLambertMaterial({ color: 0xe0b040 })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.04; plat.add(ring);
    const items = [['sheep', 't_sheep'], ['person_red', 'c_red'], ['cattle', 't_cattle'], ['grain', 't_grain'], ['boar', 't_boar'], ['stable_red', 'c_red'], ['veg', 't_veg'], ['person_blue', 'c_blue'], ['wood', 't_wood'], ['clay', 't_clay'], ['reed', 't_reed'], ['stone', 't_stone']];
    items.forEach((it, i) => {
      if (!assets.obj[it[0]]) return;
      const g = geoms[it[0]] || (geoms[it[0]] = parseOBJ(assets.obj[it[0]])); const m = new T.Mesh(g, mat(it[1]));
      g.computeBoundingBox(); const bb = g.boundingBox, sz = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) || 1;
      const outer = i % 2 === 0, r = outer ? 3.3 : 1.6, k = (outer ? 1.9 : 1.4) / sz, a = i / items.length * Math.PI * 2 * 1.0;
      m.scale.setScalar(k); m.position.set(Math.cos(a) * r - (bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, Math.sin(a) * r - (bb.min.z + bb.max.z) / 2 * k); m.rotation.y = -a + 0.6;
      plat.add(m);
    });
    let raf = 0, run = true, t0 = performance.now();
    function resize() { const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; renderer.setSize(w, h, false); camera.aspect = w / h; const far = w / h < 1.4 ? 17.5 : 13.5; camera.position.set(0, far * 0.55, far); camera.lookAt(0, 0.6, 0); camera.updateProjectionMatrix(); }
    function frame() { if (!run) return; plat.rotation.y = (performance.now() - t0) / 9000; renderer.render(scene, camera); raf = requestAnimationFrame(frame); }
    resize(); frame();
    return { resize, stop() { run = false; cancelAnimationFrame(raf); }, start() { if (!run) { run = true; frame(); } }, dispose() { run = false; cancelAnimationFrame(raf); renderer.dispose(); } };
  }
  root.Scene3D = { create, parseOBJ, cover };
})(typeof self !== 'undefined' ? self : this);
