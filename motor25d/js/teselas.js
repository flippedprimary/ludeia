/* LUDEIA 2.5D · Fondo por teselas con niveles de detalle (2K, 4K, 8K).
   El nivel 2K se carga entero al empezar y queda siempre debajo (sin huecos).
   Encima se cargan solo las teselas visibles del nivel que pide el zoom. */
(function (L) {
  function Teselas(nivel, base, contenedor, opciones) {
    this.n = nivel; this.base = base; this.c = contenedor; this.op = opciones || {};
    this.T = nivel.teselas.tam; this.niveles = nivel.teselas.niveles;
    this.capaBase = new PIXI.Container(); this.capaAlta = new PIXI.Container();
    this.c.addChild(this.capaBase, this.capaAlta);
    this.cache = new Map();   // clave -> {sprite, tex, url, visto}
    this.cargando = 0; this.cola = []; this.nivelActual = null; this.stats = { cargadas: 0, bytes: 0 };
  }
  Teselas.prototype.url = function (nv, x, y) { return `${this.base}/t/${nv.nombre}/${x}_${y}.${this.n.teselas.formato}`; };

  Teselas.prototype.cargarBase = async function (progreso) {
    const nv = this.niveles[0], total = nv.cols * nv.filas; let hechas = 0;
    const tareas = [];
    for (let y = 0; y < nv.filas; y++) for (let x = 0; x < nv.cols; x++) {
      tareas.push(PIXI.Assets.load(this.url(nv, x, y)).then(tex => {
        const s = new PIXI.Sprite(tex); const k = 1 / nv.escala;
        s.position.set(x * this.T * k, y * this.T * k); s.scale.set(k);
        this.capaBase.addChild(s); hechas++; progreso && progreso(hechas / total);
      }));
    }
    await Promise.all(tareas);
  };

  // Elige el nivel según el zoom efectivo (zoom × resolución de pantalla).
  Teselas.prototype.elegirNivel = function (zoomEfectivo) {
    const max = Math.min(this.op.nivelMax != null ? this.op.nivelMax : 9, this.niveles.length - 1);
    let elegido = 0;
    for (let i = 0; i <= max; i++) if (this.niveles[i].escala * 1.35 >= zoomEfectivo || i === max) { elegido = i; break; }
    return elegido;
  };

  Teselas.prototype.actualizar = function (vista, zoomEfectivo) {
    const iN = this.elegirNivel(zoomEfectivo);
    this.nivelActual = iN;
    const ahora = performance.now();
    if (iN === 0) { this.capaAlta.visible = false; this.purgar(ahora, true); return; }
    this.capaAlta.visible = true;
    const nv = this.niveles[iN], k = 1 / nv.escala, paso = this.T * k, m = paso * 0.5;
    const x0 = Math.max(0, Math.floor((vista.x - m) / paso)), y0 = Math.max(0, Math.floor((vista.y - m) / paso));
    const x1 = Math.min(nv.cols - 1, Math.floor((vista.x + vista.w + m) / paso)), y1 = Math.min(nv.filas - 1, Math.floor((vista.y + vista.h + m) / paso));
    const cx = vista.x + vista.w / 2, cy = vista.y + vista.h / 2;
    const pedir = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const clave = `${nv.nombre}_${x}_${y}`, e = this.cache.get(clave);
      if (e) { e.visto = ahora; if (e.sprite) e.sprite.visible = true; }
      else pedir.push({ clave, nv, x, y, d: Math.hypot((x + .5) * paso - cx, (y + .5) * paso - cy) });
    }
    // las más cercanas al centro primero
    pedir.sort((a, b) => a.d - b.d).forEach(p => this.pedir(p));
    // ocultar las teselas de otros niveles o fuera de vista
    this.cache.forEach((e, clave) => { if (e.sprite && (e.nv !== nv || e.visto !== ahora)) e.sprite.visible = false; });
    this.purgar(ahora, false);
  };

  Teselas.prototype.pedir = function (p) {
    if (this.cache.has(p.clave)) return;
    const e = { nv: p.nv, url: this.url(p.nv, p.x, p.y), visto: performance.now(), sprite: null };
    this.cache.set(p.clave, e);
    const k = 1 / p.nv.escala, T = this.T;
    const lanzar = () => {
      this.cargando++;
      PIXI.Assets.load(e.url).then(tex => {
        this.cargando--; this.stats.cargadas++;
        if (!this.cache.has(p.clave)) { PIXI.Assets.unload(e.url); return this.siguiente(); }
        const s = new PIXI.Sprite(tex); s.position.set(p.x * T * k, p.y * T * k); s.scale.set(k); s.alpha = 0;
        e.sprite = s; this.capaAlta.addChild(s); this.siguiente();
      }).catch(() => { this.cargando--; this.cache.delete(p.clave); this.siguiente(); });
    };
    if (this.cargando < (this.op.simultaneas || 6)) lanzar(); else this.cola.push(lanzar);
  };
  Teselas.prototype.siguiente = function () { while (this.cola.length && this.cargando < (this.op.simultaneas || 6)) this.cola.shift()(); };

  // aparición suave de teselas recién llegadas
  Teselas.prototype.animar = function (dt) {
    for (const s of this.capaAlta.children) if (s.alpha < 1) s.alpha = Math.min(1, s.alpha + dt * 4);
  };

  // libera memoria: teselas no vistas en 4 s, y como máximo «limite» en caché
  Teselas.prototype.purgar = function (ahora, todo) {
    const limite = this.op.limite || 90;
    const lista = [...this.cache.entries()].filter(([, e]) => e.sprite);
    const viejas = lista.filter(([, e]) => todo || ahora - e.visto > 4000);
    let exceso = lista.length - limite;
    lista.sort((a, b) => a[1].visto - b[1].visto);
    const fuera = new Set(viejas.map(v => v[0]));
    for (let i = 0; exceso > 0 && i < lista.length; i++) if (lista[i][1].visto !== ahora) { fuera.add(lista[i][0]); exceso--; }
    fuera.forEach(clave => {
      const e = this.cache.get(clave); if (!e || !e.sprite) return;
      e.sprite.destroy(); PIXI.Assets.unload(e.url); this.cache.delete(clave);
    });
  };
  Teselas.prototype.enMemoria = function () { let n = 0; this.cache.forEach(e => { if (e.sprite) n++; }); return n; };

  L.Teselas = Teselas;
})(window.LUDEIA25 = window.LUDEIA25 || {});
