/* 3D World page: the chosen month's dummy data drawn as a small city with Three.js.
   Three.js is loaded only when the tab is opened, so the other pages stay light.
   Towers = GMV per month · shops = marketplaces · warehouses = stock (click to lift the roof) · trucks = orders · ring = platform share. */
(function () {
  "use strict";
  const U = window.U, D = window.DASH;
  if (!D) return;
  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";
  const $ = (s) => document.querySelector(s);
  const el = U.el;

  // ---------------------------------------------------------------- data for the month
  const WH_ORDER = ["Medan", "Jakarta", "Semarang", "Surabaya", "Makassar"];   // west to east
  const WH_SLOTS = [[10.8, -12.6], [17.2, -12.6], [10.8, -7.0], [17.2, -7.0], [10.8, -1.4]];
  const DEPOT = [17.2, -1.4];
  const SHOP_X = [-19.2, -15.2, -11.2, -7.2, -3.2], SHOP_Z = -6.6;
  const RING = { x: -13.5, z: 6.05 };
  const SB = (D.stock && D.stock.bands) || [14, 60];
  const STORE_WH = {}, STORE_PLAT = {};
  D.stores.forEach((r) => { STORE_PLAT[r[0]] = r[1]; STORE_WH[r[0]] = r[3]; });
  const SKU = {};
  D.skus.forEach((r) => (SKU[r[0]] = { name: r[1], brand: r[2], status: r[5] || "Active" }));
  const shortSku = (code) => SKU[code].name.replace(/,? (strip|bottle) of /i, " ×").replace(/ x(\d+)$/, " ×$1");

  function monthData(m) {
    const s = D.sell[m], i = D.allMonths.indexOf(m), prev = D.allMonths[i - 1];
    const days = s.daily.length;
    const plat = D.platforms.map((p, j) => ({ p, j, gmv: s.plat[p][0], orders: s.plat[p][1], units: s.plat[p][2] }));
    const wh = {};
    WH_ORDER.forEach((w) => (wh[w] = { w, gmv: 0, orders: 0, soh: 0, rr: 0, skus: [] }));
    s.store.forEach((r) => { const w = wh[STORE_WH[r[0]]]; if (w) { w.gmv += r[1]; w.orders += r[2]; } });
    ((D.stock && D.stock.rows[m]) || []).forEach(([sku, w, soh]) => {
      const rr = ((D.fc.hist[sku + "|" + w] || [])[i] || 0) / days;
      if (!wh[w]) return;
      wh[w].soh += soh; wh[w].rr += rr;
      wh[w].skus.push({ sku, soh, rr, doi: rr > 0 ? soh / rr : Infinity });
    });
    const traffic = {};
    D.platforms.forEach((p) => (traffic[p] = { visitors: 0, orders: 0 }));
    ((D.traffic[m] && D.traffic[m].store) || []).forEach((r) => { const t = traffic[STORE_PLAT[r[0]]]; if (t) { t.visitors += r[3]; t.orders += r[4]; } });
    const geo = D.geo && D.geo.m[m];
    const nearest = {};
    if (D.geo) D.geo.prov.forEach((r) => (nearest[r[0]] = r[1]));
    let near = 0, all = 0;
    if (geo) geo.f.forEach(([w, p, n]) => { all += n; if (nearest[p] === w) near += n; });
    const provs = geo ? geo.p.slice().sort((a, b) => b[1] - a[1]) : [];
    return { m, s, prev, plat, wh, traffic, provs, nearShare: all ? near / all : null, provOrders: provs.reduce((a, r) => a + r[1], 0) };
  }
  const bandOf = (d) => (d < 1 ? "out" : d < SB[0] ? "risk" : d <= SB[1] ? "ok" : "over");
  const BAND_LABEL = { out: "Out of stock", risk: "Under " + SB[0] + " days", ok: SB[0] + "–" + SB[1] + " days", over: "Over " + SB[1] + " days" };
  const days = (d) => (d < 1 ? "0 days" : U.fmt(d, 0) + " days");

  // ---------------------------------------------------------------- text parts (no WebGL needed)
  function renderText() {
    const m = U.state.month, x = monthData(m);
    const top = x.plat.slice().sort((a, b) => b.gmv - a.gmv)[0];
    const lede = $("#w-lede");
    lede.replaceChildren();
    const add = (t, strong) => lede.appendChild(strong ? el("b", null, t) : document.createTextNode(t));
    add(U.monthName(m) + " as a small city, drawn live from the same dummy data as the other tabs. The towers at the back are ");
    add("monthly GMV", true);
    add(", the five shops are the ");
    add("marketplaces", true);
    add(" (" + top.p + " stands tallest), the warehouses on the right hold the ");
    add("stock", true);
    add(", and the trucks carry " + U.num(x.s.tot.orders) + " orders to buyers. Click a building to look inside.");
    const soh = Object.values(x.wh).reduce((a, w) => a + w.soh, 0), rr = Object.values(x.wh).reduce((a, w) => a + w.rr, 0);
    $("#w-summary").textContent = U.monthName(m) + ": GMV " + U.rp(x.s.tot.gmv) + " from " + U.num(x.s.tot.orders) + " orders. " +
      x.plat.map((p) => p.p + " " + U.pct(p.gmv / x.s.tot.gmv, 0)).join(", ") + ". Stock on hand " + U.num(soh) + " units, " + (rr ? U.fmt(soh / rr, 0) : "–") + " days of cover.";
  }

  function renderLegend() {
    const box = $("#w-legend");
    box.replaceChildren();
    const item = (sw, title, text) => {
      const d = el("div", "w-leg");
      const s = el("span", "w-sw " + sw);
      d.append(s, el("b", null, title), el("span", null, text));
      box.appendChild(d);
    };
    item("tower", "Towers", "GMV per month, " + U.monthOnly(D.months[0]) + "–" + U.monthOnly(D.months[D.months.length - 1]) + ". Click one to switch month.");
    item("shop", "Shops", "One per marketplace. Height = GMV this month.");
    item("wh", "Warehouses", "Click to lift the roof. Each pile is a SKU, taller = more days of stock.");
    item("truck", "Trucks", "One for roughly every 4,500 orders this month.");
    item("ring", "Ring", "GMV share by marketplace, with the shoppers around it.");
    const bands = el("div", "w-leg bands");
    bands.appendChild(el("b", null, "Pile colours"));
    for (const k of ["out", "risk", "ok", "over"]) {
      const c = el("span", "w-band");
      c.append(el("i", "b-" + k), document.createTextNode(BAND_LABEL[k]));
      bands.appendChild(c);
    }
    box.appendChild(bands);
  }

  // ---------------------------------------------------------------- 3D
  let T = null, W = null, loading = null, failed = false;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  function theme() {
    const cs = getComputedStyle(document.documentElement);
    const g = (n, f) => {
      const v = cs.getPropertyValue(n).trim();
      return /^#[0-9a-f]{3,8}$/i.test(v) || /^rgb/.test(v) ? v : f;
    };
    return {
      night: cs.getPropertyValue("--w-night").trim() === "1",
      ground: g("--w-ground", "#f3eee4"), slab: g("--w-slab", "#d6cab5"), grass: g("--w-grass", "#cfe2c3"), road: g("--w-road", "#d8d2c4"),
      line: g("--w-line", "#ffffff"), paved: g("--w-paved", "#ebe5d8"), tower: g("--w-tower", "#0f7b6c"), tower2: g("--w-tower-2", "#8cc5ba"),
      towerDark: g("--w-tower-dark", "#0b5d52"), whWall: g("--w-wh", "#efe8da"),
      cap: g("--w-cap", "#fbf8f2"), window: g("--w-window", "#e3f2ee"), wall: g("--w-wall", "#f6f2e9"), glass: g("--w-glass", "#bcd8e0"),
      tree: g("--w-tree", "#5f9c6c"), tree2: g("--w-tree-2", "#89b878"), trunk: g("--w-trunk", "#94785a"), truck: g("--w-truck", "#ffffff"),
      tyre: g("--w-tyre", "#2a3433"), coin: g("--w-coin", "#e8b84a"), panel: g("--w-solar", "#2f4a63"), rack: g("--w-rack", "#b9ad97"),
      roofs: [g("--w-roof1", "#df7a5e"), g("--w-roof2", "#5d8fb8"), g("--w-roof3", "#e6b44f"), g("--w-roof4", "#7a9e7e")],
      arrow: g("--camp", "#eb6834"), accent: g("--one", "#0f7b6c"), fg: g("--fg", "#12201f"), muted: g("--muted", "#5b6b69"),
      plat: [g("--p1", "#2a78d6"), g("--p2", "#eb6834"), g("--p3", "#1baf9e"), g("--p4", "#eda100"), g("--p5", "#c2408c")],
      band: { out: g("--s-out", "#c62f2f"), risk: g("--s-risk", "#eda100"), ok: g("--s-ok", "#0f7b6c"), over: g("--s-over", "#7b61c9") },
    };
  }

  function rng(seed) {   // mulberry32: the same trees every time
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const lum = (hex) => {
    const c = new T.Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;   // linear
  };

  // ---------- small builders
  // every material and texture goes into the current bucket (static scene or this month's parts) so it can be freed later
  function mat(color, extra) {
    const m = new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, extra || {}));
    W.bucket.mats.push(m);
    return m;
  }
  const own = (m) => m;
  function freeBucket(b) {
    if (!b) return;
    b.mats.forEach((m) => m.dispose());
    b.texs.forEach((x) => x.dispose());
  }
  function box(w, h, d, material, x, y, z, parent, opts) {
    const mesh = new T.Mesh(W.geo.box, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = !(opts && opts.noCast);
    mesh.receiveShadow = true;
    if (parent) parent.add(mesh);
    return mesh;
  }
  function textTexture(text, o) {
    const w = o.w || 512, h = o.h || 128;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    if (o.bg) {
      g.fillStyle = o.bg;
      g.beginPath();
      if (g.roundRect) g.roundRect(0, 0, w, h, o.radius == null ? h * 0.18 : o.radius); else g.rect(0, 0, w, h);
      g.fill();
    }
    let size = o.size || Math.round(h * 0.52);
    const font = (s) => (o.weight || 800) + " " + s + "px 'Plus Jakarta Sans', system-ui, sans-serif";
    g.font = font(size);
    while (g.measureText(text).width > w * (o.fit || 0.86) && size > 10) { size -= 2; g.font = font(size); }
    g.fillStyle = o.fg || "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (o.spacing) g.letterSpacing = o.spacing + "px";
    g.fillText(text, w / 2, h / 2 + size * 0.04);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    W.bucket.texs.push(t);
    return t;
  }
  function stripes(colorA, colorB, n) {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 64;
    const g = c.getContext("2d");
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? colorB : colorA; g.fillRect((i * 256) / n, 0, 256 / n + 1, 64); }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    W.bucket.texs.push(t);
    return t;
  }
  function plane(w, h, texture, parent, opts) {
    const m = new T.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: !(opts && opts.flat) });
    W.bucket.mats.push(m);
    const mesh = new T.Mesh(W.geo.plane, m);
    mesh.scale.set(w, h, 1);
    if (parent) parent.add(mesh);
    return mesh;
  }
  function roundedRect(w, d, r) {
    const s = new T.Shape(), x = -w / 2, y = -d / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function flatShape(shape, color, y, x, z, parent) {
    const geo = new T.ShapeGeometry(shape, 8);
    geo.rotateX(-Math.PI / 2);
    W.geos.push(geo);
    const mesh = new T.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function pickable(mesh, kind, key) { mesh.userData.pick = { kind, key }; W.pickables.push(mesh); return mesh; }
  function disposeGroup(g) {
    g.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && o.geometry !== W.geo.box && o.geometry !== W.geo.plane && !W.sharedGeos.has(o.geometry)) o.geometry.dispose();
    });
    W.pickables = W.pickables.filter((p) => { let a = p; while (a) { if (a === g) return false; a = a.parent; } return true; });
  }

  // ---------- roads
  const ROADS = [
    { x: 6.2, z0: -16.2, z1: 16.2 }, { z: 1.8, x0: -22.2, x1: 22.2 }, { z: 10.3, x0: -22.2, x1: 21.5 }, { x: -4, z0: 1.8, z1: 10.3 },
    { x: 21.5, z0: -13.2, z1: 10.3 }, { z: -4.2, x0: 6.2, x1: 21.5 }, { z: -9.8, x0: 6.2, x1: 21.5 },
  ];
  const RW = 1.6;
  // truck loops (closed), driven on the left as in Indonesia
  const LOOPS = [
    [[6.2, -9.8], [6.2, 1.8], [21.5, 1.8], [21.5, -9.8]],
    [[6.2, -4.2], [6.2, 10.3], [21.5, 10.3], [21.5, -4.2]],
    [[6.2, 1.8], [6.2, 10.3], [-4, 10.3], [-4, 1.8]],
  ];
  const HOUSES = [
    [-0.6, 6.0, 0], [3.0, 6.0, 0], [9.6, 6.0, 0], [13.0, 6.0, 0], [16.4, 6.0, 0],
    [-20.0, 13.5, 1], [-16.6, 13.5, 1], [-13.2, 13.5, 1], [-9.8, 13.5, 1], [-6.4, 13.5, 1], [-1.5, 13.5, 1], [2.0, 13.5, 1],
    [9.6, 13.5, 1], [13.0, 13.5, 1], [16.4, 13.5, 1], [19.8, 13.5, 1],
  ];

  function buildStatic() {
    const t = W.t, G = new T.Group();
    W.static = G;
    W.scene.add(G);
    // the board: a rounded slab, top at y = 0
    const slab = new T.ExtrudeGeometry(roundedRect(46, 34, 2.4), { depth: 1.3, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.22, bevelSegments: 3, curveSegments: 14 });
    slab.rotateX(-Math.PI / 2);
    slab.translate(0, -1.52, 0);
    W.geos.push(slab);
    const board = new T.Mesh(slab, [mat(t.ground), mat(t.slab)]);
    board.receiveShadow = true;
    G.add(board);

    // paved and green areas
    flatShape(roundedRect(25.4, 7.4, 1), t.paved, 0.01, -9.4, -12.4, G);                 // tower square
    flatShape(roundedRect(15.6, 16.0, 1), t.paved, 0.01, 14.2, -6.9, G);                // logistics park
    flatShape(roundedRect(9.0, 6.6, 0.8), t.grass, 0.012, 1.1, 6.05, G);                // block A
    flatShape(roundedRect(13.4, 6.6, 0.8), t.grass, 0.012, 13.85, 6.05, G);             // block B
    flatShape(roundedRect(43.6, 4.8, 1.2), t.grass, 0.012, 0, 14.0, G);                 // south strip
    flatShape(roundedRect(16.6, 6.6, 1), t.grass, 0.012, -13.4, 6.05, G);               // around the ring
    flatShape(roundedRect(22.4, 3.2, 0.6), t.paved, 0.014, -11.2, -2.4, G);             // shop forecourt

    // roads with dashed centre lines
    const roadMat = mat(t.road), lineMat = mat(t.line);
    const cross = [];
    for (const a of ROADS) for (const b of ROADS) if (a.x != null && b.z != null && b.x0 <= a.x && a.x <= b.x1 && a.z0 <= b.z && b.z <= a.z1) cross.push([a.x, b.z]);
    const dashes = [];
    for (const r of ROADS) {
      if (r.x != null) {
        box(RW, 0.05, r.z1 - r.z0 + RW, roadMat, r.x, 0.026, (r.z0 + r.z1) / 2, G, { noCast: true });
        for (let z = r.z0 + 1.2; z < r.z1 - 0.8; z += 1.5) if (!cross.some(([cx, cz]) => cx === r.x && Math.abs(cz - z) < 1.3)) dashes.push([r.x, z, 0]);
      } else {
        box(r.x1 - r.x0 + RW, 0.05, RW, roadMat, (r.x0 + r.x1) / 2, 0.026, r.z, G, { noCast: true });
        for (let x = r.x0 + 1.2; x < r.x1 - 0.8; x += 1.5) if (!cross.some(([cx, cz]) => cz === r.z && Math.abs(cx - x) < 1.3)) dashes.push([x, r.z, 1]);
      }
    }
    const dm = new T.InstancedMesh(W.geo.box, lineMat, dashes.length);
    const M4 = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3();
    dashes.forEach(([x, z, horiz], i) => {
      S.set(horiz ? 0.62 : 0.1, 0.02, horiz ? 0.1 : 0.62);
      M4.compose(V3(x, 0.06, z), Q, S);
      dm.setMatrixAt(i, M4);
    });
    dm.receiveShadow = true;
    G.add(dm);

    buildTowers(G);
    buildHouses(G);
    buildTrees(G);
    buildPlaza(G);
    buildDepot(G);
  }

  // ---------- monthly GMV towers + rising arrow
  function buildTowers(G) {
    const t = W.t, ms = D.months, gm = ms.map((k) => D.sell[k].tot.gmv), max = Math.max(...gm);
    const n = ms.length, sp = Math.min(2.75, 22 / Math.max(1, n - 1)), w = 2.1, z = -12.6;
    W.towerMat = mat(t.tower); W.towerMat2 = mat(t.tower2);
    const capMat = mat(t.cap), winMat = mat(t.window, t.night ? { emissive: new T.Color(t.window), emissiveIntensity: 0.85 } : { roughness: 0.4 });
    W.towers = ms.map((k, i) => ({ k, x: -20 + i * sp, z, h: 2.4 + 7.6 * (gm[i] / max) }));
    const wins = [];
    for (const tw of W.towers) {
      tw.body = pickable(box(w, tw.h, w, W.towerMat2, tw.x, tw.h / 2, z, G), "month", tw.k);
      box(w + 0.24, 0.3, w + 0.24, capMat, tw.x, tw.h + 0.15, z, G);
      box(w * 0.55, 0.5, w * 0.55, capMat, tw.x + 0.3, tw.h + 0.5, z - 0.3, G);   // rooftop box
      for (let y = 1.0; y < tw.h - 0.5; y += 0.78)
        for (let f = 0; f < 4; f++) for (const c of [-0.48, 0.48]) wins.push([tw.x, y, z, f, c, w / 2 + 0.02]);
      const lbl = plane(2.3, 0.62, textTexture(U.monthShort(tw.k), { fg: t.muted, size: 60, weight: 700 }), G, { flat: true });
      lbl.rotation.x = -Math.PI / 2;
      lbl.position.set(tw.x, 0.04, z + 1.75);
      tw.label = lbl;
    }
    instWindows(wins, winMat, 0.4, 0.44, G);
    // arrow through the tower tops
    const pts = [V3(W.towers[0].x - 1.8, W.towers[0].h * 0.7 + 1.0, z)];
    W.towers.forEach((tw) => pts.push(V3(tw.x, tw.h + 2.0, z)));
    const last = W.towers[n - 1];
    pts.push(V3(last.x + 2.0, last.h + 3.6, z));
    const curve = new T.CatmullRomCurve3(pts, false, "catmullrom", 0.35);
    const arrowMat = mat(t.arrow, { roughness: 0.55 });
    const tube = new T.TubeGeometry(curve, 260, 0.19, 12, false);
    W.geos.push(tube);
    const tm = new T.Mesh(tube, arrowMat);
    tm.castShadow = true;
    G.add(tm);
    const head = new T.ConeGeometry(0.6, 1.5, 20);
    W.geos.push(head);
    const hm = new T.Mesh(head, arrowMat);
    const tan = curve.getTangent(1);
    hm.quaternion.setFromUnitVectors(V3(0, 1, 0), tan);
    hm.position.copy(curve.getPoint(1)).addScaledVector(tan, 0.65);
    W.arrowTip = hm.position.clone().addScaledVector(tan, 0.9);
    hm.castShadow = true;
    G.add(hm);
    const dot = new T.SphereGeometry(0.26, 18, 12);
    W.geos.push(dot);
    W.sharedGeos.add(dot);
    W.towers.forEach((tw) => {
      tw.dot = new T.Mesh(dot, arrowMat);
      tw.dot.position.set(tw.x, tw.h + 2.0, z);
      G.add(tw.dot);
    });
    // flag that marks the chosen month
    const flag = new T.Group();
    const poleMat = mat(t.cap);
    box(0.08, 1.5, 0.08, poleMat, 0, 0.75, 0, flag);
    W.flagCloth = plane(1.0, 0.6, textTexture("", { bg: t.arrow, radius: 6 }), flag);
    W.flagCloth.position.set(0.52, 1.18, 0);
    W.flagCloth.material.side = T.DoubleSide;
    G.add(flag);
    W.flag = flag;
  }
  function instWindows(list, material, ww, wh, parent) {
    const im = new T.InstancedMesh(W.geo.box, material, list.length);
    const M4 = new T.Matrix4(), Q = new T.Quaternion(), S = V3(ww, wh, 0.06), P = V3(0, 0, 0), Y = V3(0, 1, 0);
    list.forEach(([x, y, z, face, c, off], i) => {
      // face 0: +z, 1: +x, 2: -z, 3: -x; c runs along the face
      Q.setFromAxisAngle(Y, (face * Math.PI) / 2);
      const fx = [0, 1, 0, -1][face], fz = [1, 0, -1, 0][face];
      P.set(x + fx * off + fz * c, y, z + fz * off - fx * c);
      M4.compose(P, Q, S);
      im.setMatrixAt(i, M4);
    });
    im.receiveShadow = true;
    parent.add(im);
    return im;
  }

  // ---------- houses, trees, plaza, depot
  function buildHouses(G) {
    const t = W.t, wall = mat(t.wall), glass = mat(t.glass, t.night ? { emissive: new T.Color(t.window), emissiveIntensity: 0.6 } : { roughness: 0.35 });
    const door = mat(t.trunk), roofs = t.roofs.map((c) => mat(c));
    const roofGeo = new T.ConeGeometry(1.62, 1.05, 4);
    roofGeo.rotateY(Math.PI / 4);
    W.geos.push(roofGeo);
    W.sharedGeos.add(roofGeo);
    HOUSES.forEach(([x, z, south], i) => {
      const g = new T.Group();
      g.position.set(x, 0, z);
      g.rotation.y = south ? Math.PI : 0;
      // houses north of the street face it (south side = front at -z after the turn)
      pickable(box(2.0, 1.4, 1.8, wall, 0, 0.7, 0, g), "homes", null);
      const roof = new T.Mesh(roofGeo, roofs[i % roofs.length]);
      roof.scale.set(1, 1, 0.92);
      roof.position.y = 1.4 + 0.52;
      roof.castShadow = true;
      pickable(roof, "homes", null);
      g.add(roof);
      const f = south ? -1 : 1;
      box(0.42, 0.72, 0.06, door, -0.45, 0.36, 0.92 * f, g, { noCast: true });
      box(0.42, 0.36, 0.06, glass, 0.42, 0.82, 0.92 * f, g, { noCast: true });
      G.add(g);
    });
  }
  function buildTrees(G) {
    const t = W.t, R = rng(20261228);
    const blocked = [
      [-22, -16.4, 4.6, -8.6],   // towers (x0, z0, x1, z1)
      [-21.2, -8.4, -1.2, -0.6],  // shops + forecourt
      [-17.6, 2.4, -9.4, 9.8],    // plaza
      [7.6, -16.4, 22.2, 0.8],    // logistics park
    ];
    HOUSES.forEach(([x, z]) => blocked.push([x - 1.4, z - 1.4, x + 1.4, z + 1.4]));
    ROADS.forEach((r) => blocked.push(r.x != null ? [r.x - 1.3, r.z0 - 1.3, r.x + 1.3, r.z1 + 1.3] : [r.x0 - 1.3, r.z - 1.3, r.x1 + 1.3, r.z + 1.3]));
    const spots = [];
    let tries = 0;
    while (spots.length < 46 && tries++ < 4000) {
      const x = -21.8 + R() * 43.6, z = -15.8 + R() * 31.6;
      if (blocked.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)) continue;
      if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 1.55)) continue;
      spots.push([x, z, 0.7 + R() * 0.42, R()]);
    }
    const crownGeo = new T.IcosahedronGeometry(0.8, 0), trunkGeo = new T.CylinderGeometry(0.11, 0.15, 0.8, 6);
    W.geos.push(crownGeo, trunkGeo);
    const crownMat = mat(0xffffff, { flatShading: true }), trunkMat = mat(t.trunk);
    const crowns = new T.InstancedMesh(crownGeo, crownMat, spots.length), trunks = new T.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const M4 = new T.Matrix4(), Q = new T.Quaternion(), c1 = new T.Color(t.tree), c2 = new T.Color(t.tree2);
    spots.forEach(([x, z, s, r], i) => {
      M4.compose(V3(x, 0.4 * s, z), Q, V3(s, s, s));
      trunks.setMatrixAt(i, M4);
      Q.setFromAxisAngle(V3(0, 1, 0), r * 6);
      M4.compose(V3(x, 1.25 * s, z), Q, V3(s, s * 1.15, s));
      crowns.setMatrixAt(i, M4);
      crowns.setColorAt(i, r > 0.5 ? c1 : c2);
      Q.identity();
    });
    crowns.castShadow = trunks.castShadow = true;
    crowns.receiveShadow = true;
    G.add(crowns, trunks);
  }
  function buildPlaza(G) {
    const t = W.t;
    const disc = new T.CylinderGeometry(3.45, 3.45, 0.08, 56);
    W.geos.push(disc);
    const dm = new T.Mesh(disc, mat(t.paved));
    dm.position.set(RING.x, 0.04, RING.z);
    dm.receiveShadow = true;
    G.add(dm);
    // the coin in the middle
    const cg = new T.CylinderGeometry(0.85, 0.85, 0.2, 40);
    W.geos.push(cg);
    const face = mat(0xffffff, { map: textTexture("Rp", { w: 256, h: 256, bg: t.coin, radius: 128, fg: "#6b4a12", size: 120 }), roughness: 0.5 });
    const side = mat(t.coin, { roughness: 0.45, metalness: 0.2 });
    const coin = new T.Mesh(cg, [side, face, face]);
    coin.rotation.x = Math.PI / 2;
    coin.rotation.z = Math.PI;
    coin.castShadow = true;
    const holder = new T.Group();
    holder.position.set(RING.x, 1.75, RING.z);
    holder.add(coin);
    pickable(coin, "ring", null);
    G.add(holder);
    W.coin = holder;
  }
  function buildDepot(G) {
    const t = W.t, [x, z] = DEPOT;
    const office = mat(t.wall), trim = mat(t.tower);
    box(2.4, 1.6, 2.0, office, x + 1.2, 0.8, z - 0.4, G);
    box(2.6, 0.18, 2.2, trim, x + 1.2, 1.69, z - 0.4, G);
    for (let i = 0; i < 2; i++) {
      const tr = makeTruck();
      tr.position.set(x - 1.4, 0, z - 0.9 + i * 1.5);
      tr.rotation.y = Math.PI;
      G.add(tr);
    }
  }
  function makeTruck() {
    const t = W.t;
    if (!W.truckParts) {
      W.truckParts = { body: mat(t.truck), cab: mat(t.tower), tyre: mat(t.tyre), glass: mat(t.glass) };
      W.wheelGeo = new T.CylinderGeometry(0.17, 0.17, 0.14, 12);
      W.wheelGeo.rotateX(Math.PI / 2);
      W.geos.push(W.wheelGeo);
      W.sharedGeos.add(W.wheelGeo);
    }
    const P = W.truckParts, g = new T.Group();
    box(1.15, 0.72, 0.72, P.body, -0.2, 0.62, 0, g);
    box(0.48, 0.58, 0.68, P.cab, 0.66, 0.55, 0, g);
    box(0.04, 0.22, 0.56, P.glass, 0.91, 0.66, 0, g, { noCast: true });
    for (const [wx, wz] of [[-0.5, 0.33], [-0.5, -0.33], [0.6, 0.33], [0.6, -0.33]]) {
      const wm = new T.Mesh(W.wheelGeo, P.tyre);
      wm.position.set(wx, 0.17, wz);
      g.add(wm);
    }
    return g;
  }

  // ---------- monthly parts: shops, warehouses, ring, trucks
  function buildMonthly() {
    if (W.monthly) { disposeGroup(W.monthly); W.scene.remove(W.monthly); }
    freeBucket(W.monthBucket);
    W.bucket = W.monthBucket = { mats: [], texs: [] };
    const G = new T.Group();
    W.monthly = G;
    W.scene.add(G);
    W.x = monthData(U.state.month);
    buildShops(G);
    buildWarehouses(G);
    buildRing(G);
    buildTrucks(G);
    // highlight the chosen month's tower
    for (const tw of W.towers) {
      const sel = tw.k === U.state.month;
      tw.body.material = sel ? W.towerMat : W.towerMat2;
      tw.dot.scale.setScalar(sel ? 1.55 : 1);
      if (sel) {
        W.flag.position.set(tw.x - 0.72, tw.h + 0.3, tw.z - 0.72);
        W.flagCloth.material.map = textTexture(U.monthShort(tw.k).toUpperCase(), { w: 256, h: 154, bg: W.t.arrow, radius: 10, fg: "#fff", size: 74 });
        W.flagCloth.material.needsUpdate = true;
        W.selTower = tw;
      }
    }
    W.bucket = W.staticBucket;
    buildCards();
    buildPins();
    if (W.sel) select(W.sel.kind, W.sel.key, true);
  }

  function buildShops(G) {
    const t = W.t, x = W.x, max = Math.max(...x.plat.map((p) => p.gmv));
    const wall = mat(t.wall), glass = mat(t.glass, t.night ? { emissive: new T.Color(t.window), emissiveIntensity: 0.75 } : { roughness: 0.3 });
    own(wall); own(glass);
    W.shops = {};
    const wins = [];
    x.plat.forEach((p, i) => {
      const cx = SHOP_X[i], z = SHOP_Z, w = 3.2, d = 3.0, h = 2.3 + 4.2 * (p.gmv / max);
      const pc = t.plat[i], dark = lum(pc) > 0.3;
  
      const pm = own(mat(pc));
      const body = pickable(box(w, h, d, wall, cx, h / 2, z, G), "shop", p.p);
      box(w + 0.22, 0.24, d + 0.22, pm, cx, h + 0.12, z, G);
      box(w * 0.82, 1.05, 0.06, glass, cx, 0.62, z + d / 2 + 0.03, G, { noCast: true });
      const aw = new T.Mesh(W.geo.box, mat(0xffffff, { map: stripes(pc, "#ffffff", 10), roughness: 0.8 }));
      aw.scale.set(w * 0.98, 0.1, 0.9);
      aw.rotation.x = 0.38;
      aw.position.set(cx, 1.42, z + d / 2 + 0.36);
      aw.castShadow = true;
      G.add(aw);
      const sign = plane(w * 0.9, 0.52, textTexture(p.p, { w: 512, h: 96, bg: pc, fg: dark ? "#12201f" : "#ffffff", size: 52 }), G);
      sign.position.set(cx, 2.0, z + d / 2 + 0.035);
      for (let y = 2.75; y < h - 0.45; y += 0.82) {
        for (const c of [-0.95, 0, 0.95]) wins.push([cx, y, z, 0, c, d / 2 + 0.02]);
        for (const c of [-0.75, 0.75]) { wins.push([cx, y, z, 1, c, w / 2 + 0.02]); wins.push([cx, y, z, 3, c, w / 2 + 0.02]); }
      }
      W.shops[p.p] = { x: cx, z, h, body };
    });
    instWindows(wins, glass, 0.56, 0.48, G);
  }

  function buildWarehouses(G) {
    const t = W.t, x = W.x, maxO = Math.max(...WH_ORDER.map((w) => x.wh[w].orders)) || 1;
    const wallM = own(mat(t.whWall)), bandM = own(mat(t.tower)), floorM = own(mat(t.paved)), rackM = own(mat(t.rack)), doorM = mat(0xffffff, { map: stripes(t.tower, t.towerDark, 14), roughness: 0.8 });
    const solar = own(mat(t.panel, { roughness: 0.3, metalness: 0.3 }));
    W.whs = {};
    const pileGeo = W.geo.box, bandColor = {};
    for (const k in t.band) bandColor[k] = new T.Color(t.band[k]);
    WH_ORDER.forEach((w, i) => {
      const [cx, cz] = WH_SLOTS[i], d = 3.6, hw = 2.0, th = 0.16;
      const width = 3.6 + 1.4 * Math.sqrt(x.wh[w].orders / maxO);
      const g = new T.Group();
      g.position.set(cx, 0, cz);
      G.add(g);
      const parts = [
        box(width, hw, th, wallM, 0, hw / 2, d / 2 - th / 2, g), box(width, hw, th, wallM, 0, hw / 2, -d / 2 + th / 2, g),
        box(th, hw, d, wallM, width / 2 - th / 2, hw / 2, 0, g), box(th, hw, d, wallM, -width / 2 + th / 2, hw / 2, 0, g),
      ];
      parts.forEach((p) => pickable(p, "wh", w));
      // teal band along the top of the walls
      box(width + 0.04, 0.3, th + 0.04, bandM, 0, hw - 0.15, d / 2 - th / 2, g, { noCast: true });
      box(width + 0.04, 0.3, th + 0.04, bandM, 0, hw - 0.15, -d / 2 + th / 2, g, { noCast: true });
      box(th + 0.04, 0.3, d + 0.04, bandM, width / 2 - th / 2, hw - 0.15, 0, g, { noCast: true });
      box(th + 0.04, 0.3, d + 0.04, bandM, -width / 2 + th / 2, hw - 0.15, 0, g, { noCast: true });
      box(width - 0.3, 0.04, d - 0.3, floorM, 0, 0.03, 0, g, { noCast: true });
      // roll-up doors and the sign on the front wall
      const nDoor = width > 4.4 ? 3 : 2;
      for (let k = 0; k < nDoor; k++) box(0.78, 1.05, 0.04, doorM, (k - (nDoor - 1) / 2) * 1.2, 0.56, d / 2 + 0.01, g, { noCast: true });
      const sign = plane(Math.min(2.6, width * 0.62), 0.3, textTexture(w.toUpperCase(), { w: 512, h: 60, bg: null, fg: "#ffffff", size: 44, spacing: 3 }), g);
      sign.position.set(0, hw - 0.15, d / 2 + 0.04);
      // racks with one pile per SKU: height = days of stock, colour = band
      const skus = x.wh[w].skus.slice().sort((a, b) => a.sku.localeCompare(b.sku));
      const perRow = Math.ceil(skus.length / 4) || 1, len = width - 0.9;
      for (const rz of [-0.78, 0.62]) {
        box(len, 0.05, 0.7, rackM, 0, 0.06, rz, g, { noCast: true });
        box(len, 0.05, 0.7, rackM, 0, 0.86, rz, g);
        for (const px of [-len / 2, len / 2]) box(0.06, 0.95, 0.06, rackM, px, 0.47, rz + 0.3, g), box(0.06, 0.95, 0.06, rackM, px, 0.47, rz - 0.3, g);
      }
      const piles = new T.InstancedMesh(pileGeo, own(mat(0xffffff, { roughness: 0.75 })), Math.max(1, skus.length));
      const M4 = new T.Matrix4(), Q = new T.Quaternion();
      skus.forEach((s, k) => {
        const slot = Math.floor(k / perRow), col = k % perRow;
        const rz = slot < 2 ? -0.78 : 0.62, base = slot % 2 ? 0.9 : 0.1;
        const band = bandOf(s.doi), hgt = band === "out" ? 0.03 : 0.1 + 0.56 * Math.min(s.doi, 90) / 90;
        const px = -len / 2 + ((col + 0.5) * len) / perRow;
        M4.compose(V3(px, base + hgt / 2, rz), Q, V3(Math.min(0.42, (len / perRow) * 0.7), hgt, 0.5));
        piles.setMatrixAt(k, M4);
        piles.setColorAt(k, bandColor[band]);
      });
      if (!skus.length) piles.count = 0;
      piles.castShadow = true;
      piles.receiveShadow = true;
      g.add(piles);
      // the roof lifts off when the warehouse is selected
      const roof = new T.Group();
      const roofMat = own(mat(t.cap, { transparent: true }));
      pickable(box(width + 0.32, 0.22, d + 0.32, roofMat, 0, 0, 0, roof), "wh", w);
      const solarMat = solar.clone();
      W.bucket.mats.push(solarMat);
      solarMat.transparent = true;
      const nP = Math.max(2, Math.round(width / 1.2));
      for (let k = 0; k < nP; k++) box(0.82, 0.06, 1.25, solarMat, (k - (nP - 1) / 2) * (width / nP), 0.14, -0.35, roof);
      roof.position.y = hw + 0.11;
      roof.userData = { mats: [roofMat, solarMat], base: hw + 0.11, lift: 0 };
      g.add(roof);
      W.whs[w] = { x: cx, z: cz, width, roof, g };
    });
  }

  function buildRing(G) {
    const t = W.t, x = W.x, tot = x.plat.reduce((a, p) => a + p.gmv, 0);
    let a = Math.PI / 2;
    const ro = 2.85, ri = 1.75;
    x.plat.forEach((p, i) => {
      const span = (p.gmv / tot) * Math.PI * 2, gap = Math.min(0.05, span * 0.2);
      const a0 = a + gap / 2, a1 = a + span - gap / 2;
      a += span;
      if (a1 <= a0) return;
      const s = new T.Shape();
      s.moveTo(Math.cos(a0) * ro, Math.sin(a0) * ro);
      s.absarc(0, 0, ro, a0, a1, false);
      s.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
      s.absarc(0, 0, ri, a1, a0, true);
      s.closePath();
      const geo = new T.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 24 });
      geo.rotateX(-Math.PI / 2);
      const mesh = new T.Mesh(geo, own(mat(t.plat[i], { roughness: 0.6 })));
      mesh.position.set(RING.x, 0.1, RING.z);
      mesh.castShadow = mesh.receiveShadow = true;
      pickable(mesh, "ring", p.p);
      G.add(mesh);
    });
    // shoppers around the ring, coloured by where they buy
    const body = new T.CylinderGeometry(0.13, 0.17, 0.42, 10), head = new T.SphereGeometry(0.13, 12, 8);
    const n = 14;
    let k = 0;
    const counts = x.plat.map((p) => Math.round((p.gmv / tot) * n));
    x.plat.forEach((p, i) => {
      const m = own(mat(t.plat[i]));
      for (let j = 0; j < counts[i]; j++, k++) {
        const ang = (k / n) * Math.PI * 2 + 0.2, r = 3.15;
        const b = new T.Mesh(body, m), hd = new T.Mesh(head, m);
        b.position.set(RING.x + Math.cos(ang) * r, 0.29, RING.z + Math.sin(ang) * r);
        hd.position.set(b.position.x, 0.62, b.position.z);
        b.castShadow = hd.castShadow = true;
        G.add(b, hd);
      }
    });
  }

  function loopPath(pts) {
    const off = 0.42, n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const d1 = norm(p[0] - a[0], p[1] - a[1]), d2 = norm(b[0] - p[0], b[1] - p[1]);
      // left of travel: (fz, -fx); add both normals at a right-angle corner
      out.push([p[0] + (d1[1] + d2[1]) * off, p[1] + (-d1[0] - d2[0]) * off]);
    }
    const seg = [];
    let L = 0;
    for (let i = 0; i < n; i++) {
      const p = out[i], q = out[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      seg.push({ p, q, len, s0: L });
      L += len;
    }
    return { seg, L };
  }
  function norm(x, z) { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; }
  function buildTrucks(G) {
    const n = Math.max(4, Math.min(12, Math.round(W.x.s.tot.orders / 4500)));
    const paths = LOOPS.map(loopPath);
    W.trucks = [];
    for (let i = 0; i < n; i++) {
      const path = paths[i % paths.length], k = Math.floor(i / paths.length), per = Math.ceil(n / paths.length);
      const tr = makeTruck();
      tr.scale.setScalar(0.9);
      G.add(tr);
      W.trucks.push({ g: tr, path, s: (k / per) * path.L + i * 1.7, speed: 2.6 + (i % 3) * 0.35, yaw: null });
    }
    moveTrucks(0);
  }
  function moveTrucks(dt) {
    for (const tr of W.trucks) {
      tr.s = (tr.s + tr.speed * dt) % tr.path.L;
      const sg = tr.path.seg.find((q) => tr.s >= q.s0 && tr.s < q.s0 + q.len) || tr.path.seg[0];
      const f = (tr.s - sg.s0) / sg.len;
      tr.g.position.set(sg.p[0] + (sg.q[0] - sg.p[0]) * f, 0.02, sg.p[1] + (sg.q[1] - sg.p[1]) * f);
      const want = Math.atan2(-(sg.q[1] - sg.p[1]), sg.q[0] - sg.p[0]);
      if (tr.yaw == null) tr.yaw = want;
      let dy = want - tr.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      tr.yaw += dy * Math.min(1, dt * 9 || 1);
      tr.g.rotation.y = tr.yaw;
    }
  }

  // ---------------------------------------------------------------- floating cards
  const ICONS = {
    gmv: "M3 17l5-5 4 4 7-8M15 8h4v4",
    stock: "M3 8l9-5 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8",
    orders: "M6 7h13l-1.5 8h-10L6 7zM6 7L5 3H2M9 20a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z",
    buyers: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  };
  function card(key, title, value, sub, anchor) {
    const c = el("div", "w-card w-card-" + key);
    const head = el("div", "w-card-head");
    const ic = el("span", "w-ic");
    ic.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICONS[key] + '"/></svg>';
    const tt = el("span", "w-card-title");
    tt.append(el("b", null, title), el("span", "w-live", U.monthShort(U.state.month) + " " + U.state.month.slice(0, 4)));
    head.append(ic, tt);
    c.append(head, el("span", "w-card-val", value));
    if (sub) { const s = el("span", "w-card-sub"); s.append(...[].concat(sub)); c.appendChild(s); }
    return { el: c, anchor, key };
  }
  function buildCards() {
    const box = $("#w-cards"), x = W.x, s = x.s.tot, prev = x.prev && D.sell[x.prev];
    box.replaceChildren();
    const g = prev ? s.gmv / prev.tot.gmv - 1 : null;
    const tw = W.selTower;
    const soh = Object.values(x.wh).reduce((a, w) => a + w.soh, 0), rr = Object.values(x.wh).reduce((a, w) => a + w.rr, 0);
    const low = Object.values(x.wh).reduce((a, w) => a + w.skus.filter((k) => k.doi < SB[0]).length, 0);
    const top = x.plat.slice().sort((a, b) => b.gmv - a.gmv)[0];
    const tallest = W.shops[top.p];
    const sub1 = [];
    if (g != null) sub1.push(el("b", g >= 0 ? "up" : "down", (g >= 0 ? "▲ " : "▼ ") + U.pct(Math.abs(g), 1)), " vs " + U.monthOnly(x.prev));
    W.cards = [
      card("gmv", "GMV", U.rp(s.gmv), sub1, W.arrowTip.clone()),
      card("stock", "Stock on hand", U.num(soh) + " units", [el("b", null, rr ? U.fmt(soh / rr, 0) + " days" : "–"), " of cover · " + low + " running low"], V3(14, 3.4, -9.5)),
      card("orders", "Orders", U.num(s.orders), [top.p + " ", el("b", null, U.pct(top.gmv / s.gmv, 0)), " of GMV"], V3(tallest.x, tallest.h + 0.8, tallest.z)),
      card("buyers", "Top buyer province", x.provs[0] ? x.provs[0][0] : "–", x.provs[0] ? [el("b", null, U.pct(x.provs[0][1] / x.provOrders, 1)), " of orders"] : null, V3(13, 2.6, 13.5)),
    ];
    W.cards.forEach((c) => box.appendChild(c.el));
    box.hidden = !W.labels || !!W.sel;
  }
  const PV = { v: null };
  // ---------- name tags: every building you can open carries its name, and the tag itself opens it
  const PIN_ICON = {
    wh: "M3 9l9-5 9 5v11H3V9zM7 20v-6h10v6",
    shop: "M4 9l1.5-5h13L20 9M4 9h16v11H4V9zm0 0c0 1.7 1.3 3 3 3s3-1.3 3-3m0 0c0 1.7 1.3 3 3 3s3-1.3 3-3m0 0c0 1.7 1.3 3 3 3",
    ring: "M12 3a9 9 0 109 9h-9V3z",
    homes: "M4 11l8-7 8 7v9H4v-9zM10 20v-5h4v5",
  };
  function buildPins() {
    const box = $("#w-pins"), x = W.x;
    box.replaceChildren();
    W.pins = [];
    const add = (kind, key, text, anchor, color, sub) => {
      const b = el("button", "w-pin w-pin-" + kind);
      b.type = "button";
      if (PIN_ICON[kind]) {
        const ic = el("span", "w-pin-ic");
        if (color) ic.style.background = color;
        ic.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + PIN_ICON[kind] + '"/></svg>';
        b.appendChild(ic);
      }
      const t = el("span", "w-pin-t");
      t.appendChild(el("b", null, text));
      if (sub) b.title = sub + ": click to open";
      b.appendChild(t);
      b.setAttribute("aria-label", "Open " + NAMES[kind](key));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (kind === "month" && key !== U.state.month) U.setMonth(key);
        select(kind, key);
      });
      box.appendChild(b);
      W.pins.push({ el: b, anchor, kind, key });
    };
    WH_ORDER.forEach((w) => { const h = W.whs[w]; add("wh", w, w, V3(h.x, 2.35, h.z + 0.6), null, "Warehouse " + w); });
    x.plat.forEach((pl) => { const s = W.shops[pl.p]; add("shop", pl.p, pl.p, V3(s.x, s.h + 0.45, s.z), W.t.plat[pl.j], "Shop"); });
    add("ring", null, "Marketplace mix", V3(RING.x, 3.0, RING.z), null, "Plaza");
    add("homes", null, "Buyers", V3(-4.6, 2.5, 13.5), null, "Houses");
    W.towers.forEach((tw) => add("month", tw.k, U.monthShort(tw.k), V3(tw.x, tw.h + 0.55, tw.z + 1.06)));
    box.hidden = !W.labels;
  }
  function placePins() {
    const rects = [];
    if (!W.labels || !W.pins) return rects;
    const r = W.size, narrow = r.w < 600;
    // project first, then place from the bottom of the screen up: nearer tags keep their spot, farther ones step up
    for (const p of W.pins) {
      const v = (PV.v || (PV.v = new T.Vector3())).copy(p.anchor).project(W.camera);
      p.sx = (v.x * 0.5 + 0.5) * r.w; p.sy = (-v.y * 0.5 + 0.5) * r.h; p.behind = v.z > 1;
    }
    const order = W.pins.slice().sort((a, b) => (a.kind === "month") - (b.kind === "month") || b.sy - a.sy);
    for (const p of order) {
      const on = W.sel && W.sel.kind === p.kind && W.sel.key === p.key;
      const isMonth = p.kind === "month", cur = isMonth && p.key === U.state.month;
      p.el.classList.toggle("sel", !!on || cur);
      p.el.classList.toggle("dim", !!W.sel && !on);
      // on phones only the chosen month keeps its tag, the others would crowd each other
      if (narrow && isMonth && !cur) { p.el.style.visibility = "hidden"; continue; }
      const x = p.sx, y0 = p.sy;
      let y = y0;
      const off = p.behind || x < 10 || x > r.w - 10 || y < 24 || y > r.h - 4;
      if (!p.w) { p.w = p.el.offsetWidth; p.h = p.el.offsetHeight + 7; }
      const over = (yy) => rects.find((q) => x - p.w / 2 < q[2] + 3 && x + p.w / 2 > q[0] - 3 && yy - p.h < q[3] + 2 && yy > q[1] - 2);
      let hide = off;
      if (!off) {
        if (isMonth) hide = !cur && !!over(y);            // a month tag that touches another simply waits its turn
        else for (let k = 0, q; k < 4 && (q = over(y)); k++) y = q[1] - 2;   // other tags stack upwards
      }
      p.el.style.visibility = hide ? "hidden" : "";
      p.el.style.setProperty("--lead", Math.max(0, Math.round(y0 - y)) + "px");   // a thin line back to its building
      p.el.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px) translate(-50%,-100%)";
      if (!hide) rects.push([x - p.w / 2, y - p.h, x + p.w / 2, y]);
    }
    return rects;
  }

  function placeCards(pinRects) {
    if (!W.labels || !W.cards || W.sel) return;
    const r = W.size, placed = [];
    const pins = pinRects || [];
    for (const c of W.cards) {
      if (!c.w) { c.w = c.el.offsetWidth; c.h = c.el.offsetHeight; }
      if (!c.w) continue;   // hidden on small screens
      const v = (PV.v || (PV.v = new T.Vector3())).copy(c.anchor).project(W.camera);
      const x = (v.x * 0.5 + 0.5) * r.w, y = (-v.y * 0.5 + 0.5) * r.h;
      // the card sits above its point; it slides sideways to stay inside the stage, and its pointer follows the point
      const left = clamp(x - 20, 6, r.w - c.w - 6), top = Math.max(6, y - c.h - 13);
      // a card that would cover one placed before it (higher priority) steps aside until the view turns
      const hit = (q) => left < q[2] + 8 && left + c.w + 8 > q[0] && top < q[3] + 8 && top + c.h + 8 > q[1];
      // ...and it also gives way to the name tags, which are what you click
      const clash = placed.some(hit) || pins.some(hit);
      const off = v.z > 1 || x < 0 || x > r.w || y < 20 || y > r.h;
      c.el.style.visibility = off ? "hidden" : "";
      c.el.classList.toggle("away", clash);
      if (!off && !clash) placed.push([left, top, left + c.w, top + c.h]);
      c.el.style.transform = "translate(" + Math.round(left) + "px," + Math.round(top) + "px)";
      c.el.style.setProperty("--ax", Math.round(clamp(x - left, 12, c.w - 12)) + "px");
    }
  }

  // ---------------------------------------------------------------- selection + detail panel
  function select(kind, key, quiet) {
    const x = W.x;
    W.sel = kind ? { kind, key } : null;
    for (const w in W.whs) W.whs[w].roof.userData.lift = kind === "wh" && key === w ? 1 : 0;
    const panel = $("#w-panel");
    $("#w-cards").hidden = !W.labels || !!kind;
    if (!kind) {
      panel.hidden = true;
      W.ring.visible = false;
      if (!quiet) goHome();
      return;
    }
    let target, r, ph, foot;
    panel.replaceChildren();
    const head = el("div", "w-p-head"), close = el("button", "w-x", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close details");
    close.addEventListener("click", () => select(null));
    const rows = el("dl", "w-kv");
    const kv = (k, v, cls) => { rows.append(el("dt", null, k), el("dd", cls || null, v)); };
    const list = (title, items) => {
      const sec = el("div", "w-p-list");
      sec.appendChild(el("h4", null, title));
      const max = Math.max(...items.map((i) => i.v)) || 1;
      for (const it of items) {
        const row = el("div", "w-p-row");
        const bar = el("span", "w-p-bar");
        const fill = el("i");
        fill.style.width = Math.max(2, (it.v / max) * 100) + "%";
        if (it.color) fill.style.background = it.color;
        bar.appendChild(fill);
        row.append(el("span", "w-p-name", it.name), el("span", "w-p-val", it.label), bar);
        sec.appendChild(row);
      }
      return sec;
    };
    let extra = null, title = "", eyebrow = "";
    if (kind === "shop") {
      const p = x.plat.find((q) => q.p === key), tr = x.traffic[key];
      const pv = x.prev && D.sell[x.prev].plat[key];
      eyebrow = "Marketplace shop";
      title = key;
      kv("GMV", U.rp(p.gmv));
      kv("Share of GMV", U.pct(p.gmv / x.s.tot.gmv, 1));
      if (pv) { const g = p.gmv / pv[0] - 1; kv("vs " + U.monthOnly(x.prev), (g >= 0 ? "▲ " : "▼ ") + U.pct(Math.abs(g), 1), g >= 0 ? "up" : "down"); }
      kv("Orders", U.num(p.orders));
      kv("Average order", U.rp(p.gmv / p.orders));
      if (tr.visitors) { kv("Visitors", U.num(tr.visitors)); kv("Conversion", U.pct(tr.orders / tr.visitors, 2)); }
      const st = x.s.store.filter((r) => STORE_PLAT[r[0]] === key).sort((a, b) => b[1] - a[1]);
      extra = list("Stores and the warehouse they ship from", st.map((r) => ({ name: r[0].replace(key + " ", "") + " · " + STORE_WH[r[0]], v: r[1], label: U.rp(r[1]), color: W.t.plat[D.platforms.indexOf(key)] })));
      const s = W.shops[key];
      target = V3(s.x, s.h * 0.45, s.z); r = 22; ph = 1.0; foot = [s.x, s.z, 2.6];
    } else if (kind === "wh") {
      const w = x.wh[key];
      eyebrow = "Warehouse";
      title = key;
      kv("Orders shipped", U.num(w.orders));
      kv("GMV shipped", U.rp(w.gmv));
      kv("Stock on hand", U.num(w.soh) + " units");
      kv("Stock cover", w.rr ? days(w.soh / w.rr) : "–");
      const cnt = { out: 0, risk: 0, ok: 0, over: 0 };
      w.skus.forEach((s) => cnt[bandOf(s.doi)]++);
      kv("SKUs under " + SB[0] + " days", String(cnt.out + cnt.risk), cnt.out + cnt.risk ? "down" : null);
      kv("SKUs over " + SB[1] + " days", String(cnt.over));
      const lowest = w.skus.slice().sort((a, b) => a.doi - b.doi).slice(0, 6);
      extra = list("Running lowest (days of stock)", lowest.map((s) => ({ name: shortSku(s.sku), v: Math.min(s.doi, 90) + 1, label: days(s.doi), color: W.t.band[bandOf(s.doi)] })));
      const h = W.whs[key];
      target = V3(h.x, 0.6, h.z); r = 21; ph = 0.66; foot = [h.x, h.z, h.width * 0.66];
    } else if (kind === "month") {
      const s = D.sell[key].tot, i = D.allMonths.indexOf(key), pk = D.allMonths[i - 1];
      eyebrow = "Month";
      title = U.monthName(key);
      kv("GMV", U.rp(s.gmv));
      if (pk) { const g = s.gmv / D.sell[pk].tot.gmv - 1; kv("vs " + U.monthOnly(pk), (g >= 0 ? "▲ " : "▼ ") + U.pct(Math.abs(g), 1), g >= 0 ? "up" : "down"); }
      kv("Orders", U.num(s.orders));
      kv("Units", U.num(s.units));
      extra = el("p", "w-p-note", "The whole city now shows " + U.monthName(key) + ", and so do the other tabs.");
      const tw = W.towers.find((q) => q.k === key);
      target = V3(tw.x, tw.h * 0.5, tw.z); r = 30; ph = 1.08; foot = [tw.x, tw.z, 1.9];
    } else if (kind === "homes") {
      eyebrow = "Buyers";
      title = "Where orders go";
      kv("Orders", U.num(x.s.tot.orders));
      if (x.nearShare != null) kv("From the nearest warehouse", U.pct(x.nearShare, 0));
      extra = list("Top buyer provinces", x.provs.slice(0, 6).map((p) => ({ name: p[0], v: p[1], label: U.pct(p[1] / x.provOrders, 1) })));
      target = V3(8, 0.5, 9.5); r = 30; ph = 0.95; foot = null;
    } else if (kind === "ring") {
      eyebrow = "GMV share";
      title = "Marketplace mix";
      kv("GMV", U.rp(x.s.tot.gmv));
      kv("Platforms", String(x.plat.length));
      extra = list("Share of GMV", x.plat.slice().sort((a, b) => b.gmv - a.gmv).map((p) => ({ name: p.p, v: p.gmv, label: U.pct(p.gmv / x.s.tot.gmv, 1), color: W.t.plat[p.j] })));
      target = V3(RING.x, 0.8, RING.z); r = 18; ph = 0.85; foot = [RING.x, RING.z, 3.6];
    }
    const tt = el("div");
    tt.append(el("span", "w-p-eyebrow", eyebrow), el("h3", null, title));
    head.append(tt, close);
    panel.append(head, rows);
    if (extra) panel.appendChild(extra);
    panel.hidden = false;
    if (foot) { W.ring.position.set(foot[0], 0.07, foot[1]); W.ring.scale.setScalar(foot[2]); W.ring.visible = true; } else W.ring.visible = false;
    if (!quiet) {
      // keep the picked building clear of the detail panel on wide screens; step back on tall phone screens
      if (W.size.w > 720) target.add(V3(Math.cos(W.goal.th), 0, -Math.sin(W.goal.th)).multiplyScalar(r * 0.12));
      if (W.size.w < W.size.h) r *= 1.4;
      flyTo(target, r, ph);
      if (W.size.w <= 720) setTimeout(() => panel.scrollIntoView({ behavior: U.reduceMotion ? "auto" : "smooth", block: "nearest" }), 350);
    }
    wake();
  }

  // ---------------------------------------------------------------- camera
  function homeView() {
    const a = W.size.w / Math.max(1, W.size.h);
    return { target: V3(0.5, 2.0, 1.4), th: 0.6, ph: a < 1 ? 0.98 : 0.94, r: a >= 1.6 ? 88 : a >= 1.1 ? 96 : 120 };
  }
  function goHome() { const h = homeView(); flyTo(h.target, h.r, h.ph, h.th); }
  function flyTo(target, r, ph, th) {
    W.goal.target.copy(target);
    W.goal.r = r;
    W.goal.ph = ph;
    if (th != null) W.goal.th = th;
    W.idleSince = performance.now();
    wake();
  }
  function placeCamera() {
    const c = W.cam, sp = Math.sin(c.ph);
    W.camera.position.set(c.target.x + c.r * sp * Math.sin(c.th), c.target.y + c.r * Math.cos(c.ph), c.target.z + c.r * sp * Math.cos(c.th));
    W.camera.lookAt(c.target);
  }

  // ---------------------------------------------------------------- input
  function bindInput() {
    const cv = W.canvas, ptrs = new Map();
    let drag = null, pinch = null;
    const ndc = new T.Vector2(), ray = new T.Raycaster();
    const hit = (e) => {
      const r = cv.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, W.camera);
      const h = ray.intersectObjects(W.pickables, false)[0];
      return h ? h.object.userData.pick : null;
    };
    cv.addEventListener("pointerdown", (e) => {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: W.goal.r };
        drag = null;
      } else drag = { x: e.clientX, y: e.clientY, th: W.goal.th, ph: W.goal.ph, moved: 0, touch: e.pointerType === "touch" };
      W.idleSince = performance.now();
    });
    cv.addEventListener("pointermove", (e) => {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        W.goal.r = clamp(pinch.r * (pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))), 12, 120);
        W.touched = true;
        wake();
        return;
      }
      if (drag && ptrs.has(e.pointerId)) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
        if (drag.moved > 4) {
          if (!cv.hasPointerCapture(e.pointerId)) cv.setPointerCapture(e.pointerId);
          W.goal.th = drag.th - dx * 0.006;
          if (!drag.touch) W.goal.ph = clamp(drag.ph - dy * 0.005, 0.3, 1.32);
          W.idleSince = performance.now();
          W.touched = true;
          hideTip();
          wake();
        }
        return;
      }
      if (e.pointerType === "mouse") hover(e, hit(e));
    });
    const up = (e) => {
      const d = drag;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (d && d.moved <= 4 && ptrs.size === 0) {
        const p = hit(e);
        if (p) {
          if (p.kind === "month") { if (p.key !== U.state.month) U.setMonth(p.key); select("month", p.key); }
          else select(p.kind, p.key);
        } else if (W.sel) select(null);
      }
      drag = null;
    };
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", (e) => { ptrs.delete(e.pointerId); drag = null; pinch = null; });
    cv.addEventListener("pointerleave", () => { if (!drag) hideTip(); });
    cv.addEventListener("wheel", (e) => {
      if (!(e.ctrlKey || e.metaKey)) { showHint(); return; }    // plain scrolling keeps scrolling the page
      e.preventDefault();
      W.goal.r = clamp(W.goal.r * Math.exp(e.deltaY * 0.0022), 12, 120);
      W.idleSince = performance.now();
      W.touched = true;
      wake();
    }, { passive: false });
    cv.addEventListener("keydown", (e) => {
      const k = e.key;
      if (k === "ArrowLeft" || k === "ArrowRight") { W.goal.th += k === "ArrowLeft" ? 0.15 : -0.15; }
      else if (k === "ArrowUp" || k === "ArrowDown") { W.goal.ph = clamp(W.goal.ph + (k === "ArrowUp" ? -0.08 : 0.08), 0.3, 1.32); }
      else if (k === "+" || k === "=") W.goal.r = clamp(W.goal.r * 0.85, 12, 120);
      else if (k === "-") W.goal.r = clamp(W.goal.r / 0.85, 12, 120);
      else if (k === "Escape") select(null);
      else return;
      e.preventDefault();
      W.idleSince = performance.now();
      wake();
    });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const NAMES = { shop: (k) => k + " shop", wh: (k) => k + " warehouse", month: (k) => "GMV " + U.monthName(k), homes: () => "Buyers' homes", ring: (k) => (k ? k + " share" : "Marketplace mix") };
  function hover(e, p) {
    W.canvas.style.cursor = p ? "pointer" : "grab";
    const tip = $("#w-tip");
    if (!p) return hideTip();
    let val = "";
    const x = W.x;
    if (p.kind === "shop") val = U.rp(x.plat.find((q) => q.p === p.key).gmv);
    else if (p.kind === "wh") { const w = x.wh[p.key]; val = w.rr ? days(w.soh / w.rr) + " of stock" : ""; }
    else if (p.kind === "month") val = U.rp(D.sell[p.key].tot.gmv);
    else if (p.kind === "ring" && p.key) val = U.pct(x.plat.find((q) => q.p === p.key).gmv / x.s.tot.gmv, 1);
    tip.replaceChildren(el("b", null, NAMES[p.kind](p.key)), document.createTextNode(val ? " · " + val : ""));
    const r = W.canvas.getBoundingClientRect();
    tip.style.transform = "translate(" + Math.round(e.clientX - r.left + 14) + "px," + Math.round(e.clientY - r.top + 14) + "px)";
    tip.hidden = false;
  }
  function hideTip() { const t = $("#w-tip"); if (t) t.hidden = true; }
  let hintTimer = 0;
  function showHint() {
    const h = $("#w-hint");
    h.classList.add("flash");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => h.classList.remove("flash"), 1400);
  }

  // ---------------------------------------------------------------- loop
  function wake() {
    if (!W || W.raf || !shown()) return;
    W.last = performance.now();
    W.raf = requestAnimationFrame(tick);
  }
  function shown() { return document.body.dataset.page === "world" && document.visibilityState === "visible" && W && W.onScreen; }
  function tick(now) {
    W.raf = 0;
    if (!shown()) return;
    const dt = Math.max(0, Math.min(0.05, (now - W.last) / 1000));   // never negative, never a big jump
    W.last = now;
    let busy = false;
    if (W.motion) {
      moveTrucks(dt);
      W.coin.rotation.y += dt * 0.9;
      W.flagCloth.rotation.y = Math.sin(now / 600) * 0.12;
      busy = true;
      if (!W.sel && now - W.idleSince > 5000) W.goal.th += dt * 0.025;   // slow drift when nobody is touching it
    }
    const c = W.cam, g = W.goal, k = 1 - Math.pow(0.0025, dt);
    const before = c.r + c.th + c.ph + c.target.x + c.target.y + c.target.z;
    c.th += (g.th - c.th) * k;
    c.ph += (g.ph - c.ph) * k;
    c.r += (g.r - c.r) * k;
    c.target.lerp(g.target, k);
    if (Math.abs(before - (c.r + c.th + c.ph + c.target.x + c.target.y + c.target.z)) > 1e-4) busy = true;
    for (const w in W.whs) {
      const u = W.whs[w].roof.userData, to = u.lift;
      if (Math.abs(u.cur - to) > 0.001 || u.cur == null) {
        u.cur = u.cur == null ? to : u.cur + (to - u.cur) * Math.min(1, dt * 5);
        W.whs[w].roof.position.y = u.base + u.cur * 2.6;
        u.mats.forEach((m) => { m.opacity = 1 - u.cur * 0.94; m.depthWrite = u.cur < 0.5; });
        busy = true;
      }
    }
    if (W.ring.visible) { W.ringMat.opacity = 0.55 + Math.sin(now / 260) * 0.25; busy = true; }
    placeCamera();
    W.renderer.render(W.scene, W.camera);
    placeCards(placePins());
    if (busy) W.raf = requestAnimationFrame(tick);
  }

  function resize() {
    if (!W) return;
    const r = W.stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (W.size && W.size.w === w && W.size.h === h) return;
    const first = !W.size;
    if (W.cards) W.cards.forEach((c) => (c.w = 0));
    if (W.pins) W.pins.forEach((c) => (c.w = 0));
    W.size = { w, h };
    W.renderer.setSize(w, h, false);
    W.camera.aspect = w / h;
    W.camera.updateProjectionMatrix();
    if (first || !W.touched) {
      const hv = homeView();
      if (first) { W.cam = { target: hv.target.clone(), th: hv.th + 0.5, ph: hv.ph - 0.12, r: hv.r * 1.35 }; }
      if (!W.sel) { W.goal = { target: hv.target.clone(), th: W.goal ? W.goal.th : hv.th, ph: hv.ph, r: hv.r }; }
    }
    wake();
  }

  // ---------------------------------------------------------------- build / teardown
  function build() {
    const canvas = $("#w-canvas"), stage = $("#w-stage");
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (err) {
      return fail("This browser could not start 3D graphics (WebGL).");
    }
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const prev = W;
    W = {
      canvas, stage, renderer, scene: new T.Scene(), camera: new T.PerspectiveCamera(28, 1, 1, 400),
      t: theme(), geo: { box: new T.BoxGeometry(1, 1, 1), plane: new T.PlaneGeometry(1, 1) },
      geos: [], sharedGeos: new Set(), pickables: [], staticBucket: { mats: [], texs: [] }, monthBucket: null,
      motion: prev ? prev.motion : !U.reduceMotion, labels: prev ? prev.labels : true,
      sel: prev ? prev.sel : null, onScreen: prev ? prev.onScreen : true, idleSince: performance.now(), raf: 0,
    };
    W.bucket = W.staticBucket;
    const t = W.t;
    // lights: soft sky fill plus one sun that casts the shadows
    const hemi = new T.HemisphereLight(t.night ? 0x9fb8d8 : 0xffffff, t.night ? 0x1b2422 : 0xd9cdb4, t.night ? 0.55 : 1.55);
    const sun = new T.DirectionalLight(t.night ? 0xbcd0ff : 0xfff4e2, t.night ? 0.75 : 2.3);
    sun.position.set(-22, 40, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 26, bottom: -26, near: 5, far: 110 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    W.scene.add(hemi, sun, sun.target);
    if (t.night) {
      const glow = new T.PointLight(0xffc977, 25, 30, 1.6);
      glow.position.set(-9, 6, -6);
      W.scene.add(glow);
    }
    // pulsing ring under the selected building
    W.ringMat = new T.MeshBasicMaterial({ color: t.accent, transparent: true, opacity: 0.6, depthWrite: false });
    const rg = new T.RingGeometry(0.92, 1, 64);
    rg.rotateX(-Math.PI / 2);
    W.geos.push(rg);
    W.ring = new T.Mesh(rg, W.ringMat);
    W.ring.visible = false;
    W.scene.add(W.ring);

    buildStatic();
    W.size = null;
    resize();
    buildMonthly();
    if (W.sel) select(W.sel.kind, W.sel.key, true);
    bindInput();
    $("#w-loading").hidden = true;
    wake();
  }
  function teardown() {
    if (!W) return;
    cancelAnimationFrame(W.raf);
    W.raf = 0;
    W.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== W.geo.box && o.geometry !== W.geo.plane) o.geometry.dispose(); });
    [W.geo.box, W.geo.plane, ...W.geos].forEach((g) => g.dispose());
    freeBucket(W.staticBucket);
    freeBucket(W.monthBucket);
    W.ringMat.dispose();
    W.renderer.dispose();
  }
  function fail(msg) {
    failed = true;
    const l = $("#w-loading");
    l.hidden = false;
    l.classList.add("err");
    l.replaceChildren(el("b", null, "The 3D view could not load."), el("span", null, msg + " The other tabs show the same data as charts."));
  }

  function ensure() {
    if (failed) return;
    if (W && W.renderer) { resize(); wake(); return; }
    if (loading) return;
    const probe = document.createElement("canvas");
    if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return fail("This browser has 3D graphics (WebGL) turned off.");
    loading = import(THREE_URL).then(async (mod) => {
      T = mod;
      try { await Promise.all([document.fonts.load("800 40px 'Plus Jakarta Sans'"), document.fonts.load("700 40px 'Plus Jakarta Sans'")]); } catch (e) { /* fonts are optional */ }
      build();
      watch();
    }).catch((err) => { console.error(err); fail("Three.js could not be downloaded."); });
  }

  function watch() {
    new ResizeObserver(() => { if (W && document.body.dataset.page === "world") resize(); }).observe(W.stage);
    new IntersectionObserver((es) => { W.onScreen = es[0].isIntersecting; wake(); }).observe(W.stage);
    document.addEventListener("visibilitychange", wake);
    const rebuild = () => {
      if (!W || !T) return;
      // the theme lives in CSS tokens; read them again and rebuild the scene
      requestAnimationFrame(() => {
        const keep = { motion: W.motion, labels: W.labels, sel: W.sel, cam: W.cam, goal: W.goal, touched: W.touched };
        teardown();
        const canvas = $("#w-canvas"), fresh = canvas.cloneNode(false);
        canvas.replaceWith(fresh);
        W = Object.assign({}, keep, { onScreen: true });
        build();
        Object.assign(W, { cam: keep.cam, goal: keep.goal, touched: keep.touched });
        wake();
      });
    };
    if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", rebuild);
    new MutationObserver(rebuild).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  // ---------------------------------------------------------------- toolbar
  function bindTools() {
    $("#w-reset").addEventListener("click", () => { if (!W) return; W.touched = false; select(null, null, true); goHome(); });
    const tog = (id, key, apply) => {
      const b = $(id);
      b.addEventListener("click", () => {
        if (!W) return;
        W[key] = !W[key];
        b.setAttribute("aria-pressed", W[key] ? "true" : "false");
        apply && apply();
        wake();
      });
    };
    tog("#w-labels", "labels", () => { $("#w-cards").hidden = !W.labels || !!W.sel; $("#w-pins").hidden = !W.labels; });
    tog("#w-motion", "motion");
    $("#w-motion").setAttribute("aria-pressed", U.reduceMotion ? "false" : "true");
    // day / night: sets the page theme, so the whole dashboard follows and the city rebuilds with lit windows
    const night = $("#w-night"), root = document.documentElement;
    const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    const isNight = () => (root.dataset.theme ? root.dataset.theme === "dark" : !!(mq && mq.matches));
    const syncNight = () => night.setAttribute("aria-pressed", isNight() ? "true" : "false");
    night.addEventListener("click", () => { root.dataset.theme = isNight() ? "light" : "dark"; syncNight(); });
    if (mq) mq.addEventListener("change", syncNight);
    new MutationObserver(syncNight).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    syncNight();
    $("#w-zoom-in").addEventListener("click", () => { if (W) { W.goal.r = clamp(W.goal.r * 0.8, 12, 120); W.touched = true; wake(); } });
    $("#w-zoom-out").addEventListener("click", () => { if (W) { W.goal.r = clamp(W.goal.r / 0.8, 12, 120); W.touched = true; wake(); } });
  }

  // ---------------------------------------------------------------- page hooks
  function render() { renderText(); renderLegend(); }
  function redraw() {
    if (document.body.dataset.page !== "world") return;
    ensure();
  }
  U.onMonth(() => {
    renderText();
    if (W && W.renderer) { buildMonthly(); wake(); }
  });
  bindTools();
  window.WORLD_PAGE = { render, redraw, select: (kind, key) => W && W.renderer && select(kind, key) };
})();
