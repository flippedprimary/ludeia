/* LUDEIA 2.5D · Mapa de la Grisalla (común a todos los niveles).
   El escenario se reparte en zonas que cubren TODO el mapa (reparto suave tipo Voronoi alrededor
   del centro de cada zona, «peso» = tamaño relativo). Al encender un dado, su zona se colorea desde
   el dado hacia fuera con un borde orgánico (ruido) y difuminado; las zonas vecinas se funden sin
   cortes. Resultado: un lienzo de 512×288 (rojo = gris) que el filtro de la Grisalla usa como máscara.
   Zonas en escena.json: grisalla.zonas = [{ dado: "Z1" | umbral: N, x, y, peso? }]. */
(function (L) {
  const MW = 512, MH = 288;
  function MapaGrisalla(nivel) {
    const W = nivel.ancho, H = nivel.alto, sx = W / MW, sy = H / MH;
    const dados = Object.fromEntries((nivel.dados || []).map(d => [d.id, d]));
    let zonas = ((nivel.grisalla || {}).zonas || []).filter(z => z.x != null);
    if (!zonas.length) zonas = (nivel.dados || []).map(d => ({ dado: d.id, x: d.x, y: d.y }));
    this.zonas = zonas.map(z => {
      const o = z.dado && dados[z.dado] ? dados[z.dado] : z;
      return Object.assign({}, z, { ox: o.x, oy: o.y, peso: z.peso || 1, R: 0, Robj: 0, Rmax: 0 });
    });
    const N = MW * MH, Z = this.zonas.length, tau = Math.max(W, H) * 0.018;
    // ruido de valor (2 octavas) para que el borde de color no sea un círculo
    const rnd = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
    const ruido = (x, y, f) => { const i = Math.floor(x * f), j = Math.floor(y * f), u = x * f - i, v = y * f - j, a = rnd(i, j), b = rnd(i + 1, j), c = rnd(i, j + 1), d = rnd(i + 1, j + 1), uu = u * u * (3 - 2 * u), vv = v * v * (3 - 2 * v); return a + (b - a) * uu + (c - a) * vv + (a - b - c + d) * uu * vv; };
    this.peso = Array.from({ length: Z }, () => new Float32Array(N));
    this.dist = Array.from({ length: Z }, () => new Float32Array(N));
    const e = new Float32Array(Z);
    for (let p = 0, y = 0; y < MH; y++) for (let x = 0; x < MW; x++, p++) {
      const wx = (x + .5) * sx, wy = (y + .5) * sy, n = (ruido(x, y, 0.05) * 0.65 + ruido(x, y, 0.15) * 0.35 - 0.5);
      let min = 1e9;
      for (let k = 0; k < Z; k++) { const z = this.zonas[k]; e[k] = Math.min(Math.hypot(wx - z.x, wy - z.y), Math.hypot(wx - z.ox, wy - z.oy) * 1.15) / z.peso; if (e[k] < min) min = e[k]; }
      let s = 0; for (let k = 0; k < Z; k++) { e[k] = Math.exp(-(e[k] - min) / tau); s += e[k]; }
      for (let k = 0; k < Z; k++) {
        const z = this.zonas[k], w = e[k] / s, d = Math.hypot(wx - z.ox, wy - z.oy) + n * W * 0.05;
        this.peso[k][p] = w; this.dist[k][p] = d; if (w > 0.03 && d > z.Rmax) z.Rmax = d;
      }
    }
    this.zonas.forEach(z => { z.Rmax += W * 0.03; });
    this.borde = W * 0.025;
    this.lienzo = document.createElement("canvas"); this.lienzo.width = MW; this.lienzo.height = MH;   // rojo = gris (para el filtro)
    this.rec = document.createElement("canvas"); this.rec.width = MW; this.rec.height = MH;            // alfa = recuperado (minimapa)
    this.cg = this.lienzo.getContext("2d"); this.cr = this.rec.getContext("2d");
    this.img = this.cg.createImageData(MW, MH); this.imgR = this.cr.createImageData(MW, MH);
    this.val = new Float32Array(N); this.sucio = true; this.textura = null; this.sx = sx; this.sy = sy;
  }
  MapaGrisalla.prototype.encender = function (idDado, instantaneo) {
    this.zonas.forEach(z => { if (z.dado === idDado) { z.Robj = z.Rmax; if (instantaneo) z.R = z.Rmax; this.sucio = true; } });
  };
  MapaGrisalla.prototype.umbral = function (n, instantaneo) {
    this.zonas.forEach(z => { if (z.umbral != null && n >= z.umbral && !z.Robj) { z.Robj = z.Rmax; if (instantaneo) z.R = z.Rmax; this.sucio = true; } });
  };
  MapaGrisalla.prototype.todo = function () { this.zonas.forEach(z => { z.Robj = z.Rmax; }); this.sucio = true; };
  // avanza la expansión; recalcula el lienzo solo mientras hay zonas creciendo
  MapaGrisalla.prototype.actualizar = function (dt) {
    let anima = false;
    this.zonas.forEach(z => { if (z.R < z.Robj) { z.R = Math.min(z.Robj, z.R + Math.max(z.Rmax * 0.22, (z.Robj - z.R) * 1.1) * dt); anima = true; } });
    if (!anima && !this.sucio) return false;
    const N = MW * MH, v = this.val, b = this.borde; v.fill(0);
    this.zonas.forEach((z, k) => {
      if (z.R <= 0) return; const P = this.peso[k], D = this.dist[k];
      for (let p = 0; p < N; p++) { const t = (z.R - D[p]) / b; if (t > 0) v[p] += P[p] * (t >= 1 ? 1 : t * t * (3 - 2 * t)); }
    });
    const a = this.img.data, r = this.imgR.data;
    for (let p = 0, i = 0; p < N; p++, i += 4) { const g = 255 - Math.min(255, v[p] * 255) | 0; a[i] = a[i + 1] = a[i + 2] = g; a[i + 3] = 255; r[i] = r[i + 1] = r[i + 2] = 255; r[i + 3] = 255 - g; }
    this.cg.putImageData(this.img, 0, 0); this.cr.putImageData(this.imgR, 0, 0);
    if (this.textura) this.textura.source.update();
    this.sucio = false; return true;
  };
  // recuperación (0..1) en un punto del mundo: sirve para encender luces y motas doradas
  MapaGrisalla.prototype.en = function (x, y) {
    const i = Math.min(MH - 1, Math.max(0, (y / this.sy) | 0)) * MW + Math.min(MW - 1, Math.max(0, (x / this.sx) | 0));
    return Math.min(1, this.val[i]);
  };
  L.MapaGrisalla = MapaGrisalla;
})(window.LUDEIA25 = window.LUDEIA25 || {});
