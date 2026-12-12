/* LUDEIA 2.5D · Colisiones por polígonos y búsqueda de camino.
   Los polígonos del nivel (exterior + agujeros) se rasterizan en una rejilla de 8 px.
   Encima se calcula una rejilla de 16 px «con holgura» (erosionada con el radio del
   personaje) para el A* de «tocar para ir». */
(function (L) {
  const CELDA = 8, CELDA_A = 16;

  function Colision(nivel) {
    this.W = nivel.ancho; this.H = nivel.alto;
    this.gw = Math.ceil(this.W / CELDA); this.gh = Math.ceil(this.H / CELDA);
    this.grid = new Uint8Array(this.gw * this.gh);
    this.rasterizar(nivel.transitable || [], (nivel.objetos || []).filter(o => o.solido));
    this.radio = (nivel.personaje && nivel.personaje.radio) || 30;
    this.prepararA();
  }

  Colision.prototype.rasterizar = function (zonas, solidos) {
    const cv = document.createElement("canvas"); cv.width = this.gw; cv.height = this.gh;
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; const s = 1 / CELDA;
    zonas.forEach(z => {
      g.beginPath();
      [z.exterior].concat(z.agujeros || []).forEach(anillo => {
        anillo.forEach((p, i) => i ? g.lineTo(p[0] * s, p[1] * s) : g.moveTo(p[0] * s, p[1] * s)); g.closePath();
      });
      g.fill("evenodd");
    });
    g.globalCompositeOperation = "destination-out";
    (solidos || []).forEach(o => { g.beginPath(); g.ellipse(o.x * s, o.y * s, o.solido[0] * s, o.solido[1] * s, 0, 0, 7); g.fill(); });
    const d = g.getImageData(0, 0, this.gw, this.gh).data;
    for (let i = 0; i < this.grid.length; i++) this.grid[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  };

  // Abre (1) o cierra (0) un polígono en la rejilla (p. ej. el paso de la puerta del Oráculo) y rehace la rejilla A*
  Colision.prototype.pintar = function (pol, valor) {
    const cv = document.createElement("canvas"); cv.width = this.gw; cv.height = this.gh; const g = cv.getContext("2d"), s = 1 / CELDA;
    g.beginPath(); pol.forEach((p, i) => i ? g.lineTo(p[0] * s, p[1] * s) : g.moveTo(p[0] * s, p[1] * s)); g.closePath(); g.fill();
    const d = g.getImageData(0, 0, this.gw, this.gh).data;
    for (let i = 0; i < this.grid.length; i++) if (d[i * 4 + 3] > 127) this.grid[i] = valor;
    this.prepararA();
  };

  // ¿Se puede pisar el punto (x, y) en píxeles del mapa?
  Colision.prototype.pisable = function (x, y) {
    const cx = (x / CELDA) | 0, cy = (y / CELDA) | 0;
    if (cx < 0 || cy < 0 || cx >= this.gw || cy >= this.gh) return false;
    return this.grid[cy * this.gw + cx] === 1;
  };

  // Huella del personaje: elipse (perspectiva) alrededor de los pies.
  const MUESTRAS = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6) * 0.55]);
  Colision.prototype.libre = function (x, y, r) {
    r = r || this.radio;
    if (!this.pisable(x, y)) return false;
    for (const [mx, my] of MUESTRAS) if (!this.pisable(x + mx * r, y + my * r)) return false;
    return true;
  };

  // Movimiento con deslizamiento por los bordes. Devuelve la nueva posición.
  Colision.prototype.mover = function (x, y, dx, dy) {
    if (!dx && !dy) return [x, y];
    if (this.libre(x + dx, y + dy)) return [x + dx, y + dy];
    const len = Math.hypot(dx, dy);
    // deslizamiento en ejes
    if (dx && this.libre(x + dx, y)) return [x + dx * 0.9, y];
    if (dy && this.libre(x, y + dy)) return [x, y + dy * 0.9];
    // deslizamiento a lo largo de bordes diagonales: probar direcciones giradas
    const a = Math.atan2(dy, dx);
    for (const [g, f] of [[0.6, 0.8], [-0.6, 0.8], [1.1, 0.55], [-1.1, 0.55]]) {
      const nx = Math.cos(a + g) * len * f, ny = Math.sin(a + g) * len * f;
      if (this.libre(x + nx, y + ny)) return [x + nx, y + ny];
    }
    return [x, y];
  };

  // ── rejilla de búsqueda de camino (16 px, erosionada con el radio)
  Colision.prototype.prepararA = function () {
    const f = CELDA_A / CELDA, r = Math.ceil(this.radio / CELDA);
    this.aw = Math.ceil(this.gw / f); this.ah = Math.ceil(this.gh / f);
    this.agrid = new Uint8Array(this.aw * this.ah);
    for (let ay = 0; ay < this.ah; ay++) for (let ax = 0; ax < this.aw; ax++) {
      const cx = ax * f + f / 2, cy = ay * f + f / 2; let ok = 1;
      for (let oy = -r; oy <= r && ok; oy += 1) for (let ox = -r; ox <= r; ox += 1) {
        if (ox * ox + (oy / 0.6) * (oy / 0.6) > r * r) continue;
        const gx = cx + ox | 0, gy = cy + oy | 0;
        if (gx < 0 || gy < 0 || gx >= this.gw || gy >= this.gh || !this.grid[gy * this.gw + gx]) { ok = 0; break; }
      }
      this.agrid[ay * this.aw + ax] = ok;
    }
  };
  Colision.prototype.celdaLibreCercana = function (ax, ay) {
    for (let r = 0; r < 30; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
      const x = ax + ox, y = ay + oy;
      if (x >= 0 && y >= 0 && x < this.aw && y < this.ah && this.agrid[y * this.aw + x]) return [x, y];
    }
    return null;
  };
  Colision.prototype.visible = function (x0, y0, x1, y1) {   // línea libre en la rejilla A
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6);
    for (let i = 1; i < n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if (!this.agrid[((y / CELDA_A) | 0) * this.aw + ((x / CELDA_A) | 0)]) return false;
    }
    return true;
  };
  // A* con montículo binario; devuelve puntos de paso suavizados en píxeles.
  Colision.prototype.camino = function (x0, y0, x1, y1) {
    const aw = this.aw, ah = this.ah, G = this.agrid;
    let s = [(x0 / CELDA_A) | 0, (y0 / CELDA_A) | 0], t = [(x1 / CELDA_A) | 0, (y1 / CELDA_A) | 0];
    if (!G[s[1] * aw + s[0]]) s = this.celdaLibreCercana(s[0], s[1]);
    if (!G[t[1] * aw + t[0]]) t = this.celdaLibreCercana(t[0], t[1]);
    if (!s || !t) return null;
    const N = aw * ah, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [], push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let l = 2 * k + 1, r = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const si = s[1] * aw + s[0], ti = t[1] * aw + t[0];
    const h = i => { const x = i % aw, y = (i / aw) | 0, dx = Math.abs(x - t[0]), dy = Math.abs(y - t[1]); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    g[si] = 0; push(si, h(si)); let it = 0;
    while (heap.length && it++ < 200000) {
      const [, i] = pop(); if (closed[i]) continue; closed[i] = 1; if (i === ti) break;
      const x = i % aw, y = (i / aw) | 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue; const nx = x + ox, ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= aw || ny >= ah) continue; const j = ny * aw + nx;
        if (!G[j] || closed[j]) continue;
        if (ox && oy && (!G[y * aw + nx] || !G[ny * aw + x])) continue;
        const ng = g[i] + (ox && oy ? 1.414 : 1);
        if (ng < g[j]) { g[j] = ng; from[j] = i; push(j, ng + h(j)); }
      }
    }
    if (from[ti] < 0 && si !== ti) return null;
    const pts = []; for (let i = ti; i >= 0; i = from[i]) { pts.push([(i % aw + .5) * CELDA_A, (((i / aw) | 0) + .5) * CELDA_A]); if (i === si) break; }
    pts.reverse(); pts[0] = [x0, y0];
    const out = [pts[0]]; let k = 0;
    while (k < pts.length - 1) { let j = pts.length - 1; while (j > k + 1 && !this.visible(pts[k][0], pts[k][1], pts[j][0], pts[j][1])) j--; out.push(pts[j]); k = j; }
    return out.slice(1);
  };

  L.Colision = Colision;
})(window.LUDEIA25 = window.LUDEIA25 || {});
