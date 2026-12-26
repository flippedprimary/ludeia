/* LUDEIA 2.5D · Motor de escenarios (PixiJS v8).
   Uso:  const juego = await LUDEIA25.crear({ contenedor, nivel: "niveles/01", personaje: "personajes/exploradora.png",
                                              eventos: { interactuar(id), oraculo(), descubrir(id, titulo), carga(p) },
                                              estado: { encendidos: [], descubiertos: [], pos: null } });
   API: juego.encenderDado(id) · juego.oraculoAbierto(bool) · juego.estado() · juego.posicionNormalizada()
        juego.pausar(bool) · juego.zoom(delta) · juego.depurar() · juego.estadisticas()
   El motor no sabe nada de preguntas ni de evaluación: avisa con eventos y la capa educativa decide. */
(function (L) {
  const $ = id => document.getElementById(id);
  const esMovil = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
  const enPoligono = (x, y, pol) => { let d = false; for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) { const [xi, yi] = pol[i], [xj, yj] = pol[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d; } return d; };
  const suave = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  function texturaDado(encendido) {
    const S = 128, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d");
    const pts = Array.from({ length: 6 }, (_, i) => [S / 2 + 52 * Math.cos(i * Math.PI / 3 - Math.PI / 2), S / 2 + 52 * Math.sin(i * Math.PI / 3 - Math.PI / 2)]);
    const cara = (p, c) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = encendido ? "#7a4e00" : "#3a3c4c"; g.lineWidth = 3; g.stroke(); };
    const C = [S / 2, S / 2 + 4];
    const base = encendido ? ["#ffe9a8", "#f2c14e", "#d89a1e", "#b77c10"] : ["#9a9db0", "#7f8296", "#666a7e", "#545868"];
    cara(pts, base[2]);
    cara([pts[5], pts[0], pts[1], C], base[0]); cara([pts[1], pts[2], pts[3], C], base[1]); cara([pts[3], pts[4], pts[5], C], base[3]);
    cara([pts[5], pts[1], pts[3]], base[0]);
    g.fillStyle = encendido ? "#5a3700" : "#2a2c38"; g.font = "bold 26px Georgia"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("20", S / 2, S / 2 + 6);
    return PIXI.Texture.from(cv);
  }

  async function crear(op) {
    const eventos = op.eventos || {};
    const movil = esMovil();
    const calidad = op.calidad || (movil ? "media" : "alta");
    const app = new PIXI.Application();
    await app.init({ resizeTo: op.contenedor, background: "#0b0d18", antialias: false, preference: "webgl",
      resolution: Math.min(window.devicePixelRatio || 1, calidad === "baja" ? 1 : movil ? 1.5 : 2), autoDensity: true });
    op.contenedor.appendChild(app.canvas);
    const base = op.nivel.replace(/\/$/, "");
    const nivel = await (await fetch(base + "/level.json")).json();
    // prueba desde el editor: la configuración guardada en el navegador sustituye a la publicada
    try { const loc = /[?&]local=1/.test(location.search) && localStorage.getItem("ludeia25:escena:" + nivel.id);
      if (loc) { const e = JSON.parse(loc); ["transitable", "dados", "inicio", "oraculo", "luces", "objetos", "grisalla", "descubrimientos", "camara", "personaje", "particulas", "agua", "aspectoDado", "efectos"].forEach(k => { if (e[k] != null) nivel[k] = e[k]; }); } } catch (e) {}
    const contenido = nivel.contenido ? await (await fetch(base + "/" + nivel.contenido)).json().catch(() => null) : null;
    // terminología visible del nivel: escena.json «vocabulario» > vocabulario de la sesión > dado
    const VOC = Object.assign({ singular: "dado", plural: "dados", participio: "encendido", articulo: "el" }, (contenido && contenido.vocab) || {}, nivel.vocabulario || {});
    const Cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const zonaDe = id => contenido && contenido.zonas.find(z => z.id === id);
    let EL = null; try { EL = await (await fetch(op.elementos || "recursos/elementos.json")).json(); } catch (e) {}
    // atlas propio del nivel (opcional, campo «elementos» de escena.json): sus piezas se suman a las compartidas
    let ELN = null; if (nivel.elementos) try { ELN = await (await fetch(`${base}/${nivel.elementos}`)).json(); } catch (e) {}
    if (ELN) { EL = EL || { piezas: {} }; for (const [k, v] of Object.entries(ELN.piezas)) EL.piezas[k] = Object.assign({}, v, { propia: true }); }
    const W = nivel.ancho, H = nivel.alto, P = nivel.personaje, CAM = nivel.camara;

    // ── capas
    const mundo = new PIXI.Container(), fondo = new PIXI.Container(), suelo = new PIXI.Container(), entidades = new PIXI.Container();
    const luces = new PIXI.Container(), efectosC = new PIXI.Container(), depuracion = new PIXI.Graphics(), atmosfera = new PIXI.Container();
    entidades.sortableChildren = true; luces.eventMode = "none";
    mundo.addChild(fondo, suelo, entidades, luces, efectosC, depuracion); app.stage.addChild(mundo, atmosfera);
    const capas = { fondo, suelo, entidades, luces, efectos: efectosC, atmosfera };

    // ── carga: teselas 2K + personaje + recortes
    const teselas = new L.Teselas(nivel, base, fondo, { nivelMax: calidad === "alta" ? 2 : 1, limite: movil ? 50 : 100, simultaneas: movil ? 4 : 6 });
    let pc = 0; const avisar = () => eventos.carga && eventos.carga(pc);
    const pjCfg = typeof op.personaje === "string" ? { archivo: op.personaje } : op.personaje;
    const texPJ = PIXI.Assets.load(pjCfg.archivo);
    const texEL = EL && EL.atlas ? PIXI.Assets.load(EL.atlas) : Promise.resolve(null);
    const texELN = ELN ? PIXI.Assets.load(`${base}/${ELN.atlas}`) : Promise.resolve(null);
    const texRec = nivel.recortes ? PIXI.Assets.load(`${base}/${nivel.recortes.atlas}`) : Promise.resolve(null);
    const texMini = PIXI.Assets.load(`${base}/${nivel.mini}`);
    await teselas.cargarBase(p => { pc = p * 0.8; avisar(); });
    const [tPJ, tRec, , tEL, tELN] = await Promise.all([texPJ, texRec, texMini, texEL, texELN]); pc = 0.9; avisar();
    const pieza = n => { const p = EL && EL.piezas[n], t = p && (p.propia ? tELN : tEL); return t ? new PIXI.Texture({ source: t.source, frame: new PIXI.Rectangle(p.x, p.y, p.w, p.h) }) : null; };
    const anclar = (s, n) => { const p = EL.piezas[n]; if (p.ancla === "centro") s.anchor.set(.5); else s.anchor.set(.5, .97); if (p.aditivo) s.blendMode = "add"; };
    const col = new L.Colision(nivel); pc = 1; avisar();

    const efectos = new L.Efectos(app, nivel, capas, calidad);

    // ── recortes de profundidad (columnas, árboles, pupitres…)
    const recortes = (nivel.recortes ? nivel.recortes.lista : []).map(r => {
      const s = new PIXI.Sprite(new PIXI.Texture({ source: tRec.source, frame: new PIXI.Rectangle(r.ax, r.ay, r.w, r.h) }));
      const k = 1 / (nivel.recortes.escala || 1);
      s.position.set(r.x, r.y); s.scale.set(k); s.zIndex = r.base; efectos.aplicarA(s); entidades.addChild(s); return Object.assign({ s }, r, { w: r.w * k, h: r.h * k });
    });

    // ── dados interactivos (independientes de la imagen de fondo)
    const texD = [texturaDado(false), texturaDado(true)], texHalo = L.texturaRadial(64, [[0, "rgba(255,214,110,0.9)"], [1, "rgba(255,214,110,0)"]]);
    const estado0 = op.estado || {};
    const dados = nivel.dados.map((d, i) => {
      const c = new PIXI.Container(); c.position.set(d.x, d.y); c.zIndex = d.y + 1;
      const halo = new PIXI.Sprite(texHalo); halo.anchor.set(.5); halo.scale.set(3.2); halo.blendMode = "add"; halo.alpha = 0;
      // aspecto del punto de interacción: aspectoDado {apagado, encendido, ancho, tinteApagado?, desplazamiento?, alturaHalo?}; cada dado puede fijar «elemento» (mismo recurso con tinte apagado, o su propio estado inicial), «elementoActivo» (estado activado propio) y «color»
      const AD = nivel.aspectoDado, nomA = d.elemento || (AD && AD.apagado), arte = AD && pieza(nomA);
      const sp = new PIXI.Sprite(arte || texD[0]);
      const anD = (AD && (d.ancho || AD.ancho)) || 0;   // cada dado puede fijar su propio «ancho» (espejos pintados de distinto tamaño)
      if (arte) { anclar(sp, nomA); sp.scale.set(anD / EL.piezas[nomA].w); c.position.y += anD * 0.05; halo.scale.set(anD / 40 * (AD.escalaHalo || 1)); halo.y = -anD * (AD.alturaHalo || 0.55);
        const dz = d.desplazamiento || AD.desplazamiento; if (dz) { c.position.x += dz[0]; c.position.y += dz[1]; }   // por punto: sobre el centro de su pedestal
        if (d.elemento && AD.tinteApagado) sp.tint = AD.tinteApagado; if (d.color) halo.tint = d.color; }
      else { sp.anchor.set(.5, .78); sp.scale.set(0.95); }
      c.addChild(halo, sp); entidades.addChild(c); efectos.aplicarA(sp);
      return Object.assign({ c, halo, sp, arte: !!arte, k0: sp.scale.x, on: false, fase: i * 0.8, chispa: 0 }, d);
    });

    // ── puerta del Oráculo
    const puerta = new PIXI.Sprite(L.texturaRadial(128, [[0, "rgba(255,236,170,1)"], [0.4, "rgba(255,200,90,0.5)"], [1, "rgba(255,200,90,0)"]]));
    puerta.anchor.set(.5, .8); puerta.position.set(nivel.oraculo.puerta[0], nivel.oraculo.puerta[1]); puerta.scale.set(4, 5); puerta.blendMode = "add"; puerta.alpha = 0;
    luces.addChild(puerta);
    // regla del juego: la puerta se abre con «minimo» aciertos (4 de 8 por defecto); los demás dados son voluntarios
    const MINIMO = Math.min((nivel.oraculo && nivel.oraculo.minimo) || 4, (nivel.dados || []).length || 4);
    let oraculoAbierto = false, dentroOraculo = false, victoria = false;
    // paso físico de la puerta: oraculo.paso o, por defecto, la zona de entrada ampliada hacia el interior del templo
    const OZ = nivel.oraculo.zona, ozx = OZ.map(p => p[0]), ozy = OZ.map(p => p[1]);
    const ox0 = Math.min(...ozx), ox1 = Math.max(...ozx), oy0 = Math.min(...ozy), oy1 = Math.max(...ozy);
    const PASO = nivel.oraculo.paso || [[ox0, oy0 - 260], [ox1, oy0 - 260], [ox1, oy1], [ox0, oy1]];
    const centroO = [(ox0 + ox1) / 2, (oy0 + oy1) / 2];
    let pasoAbierto = null; const ponerPaso = v => { if (pasoAbierto !== v) { pasoAbierto = v; col.pintar(PASO, v ? 1 : 0); } };
    let pendienteO = false;
    const cercaO = () => Math.hypot(pos.x - centroO[0], (pos.y - centroO[1]) * 1.4) < 520;
    function entrarOraculo() {   // camina hasta cruzar el umbral; la Sala se abre al cruzarlo
      if (!oraculoAbierto || cam.cine || pausado) return;
      if (enPoligono(pos.x, pos.y, OZ)) { eventos.oraculo && eventos.oraculo(); return; }
      const ru = col.camino(pos.x, pos.y, centroO[0], centroO[1]);
      if (ru && ru.length) { ruta = ru; pendiente = null; pendienteO = true; marca.position.set(centroO[0], centroO[1]); marca.alpha = 1; }
      else eventos.oraculo && eventos.oraculo();
    }

    // ── personaje
    const pj = new L.Personaje(tPJ, P.altura, pjCfg);
    // ── objetos del nivel (cofres, cristales, estandartes…) con estado activo opcional
    const objetos = (nivel.objetos || []).map(o => {
      const tx = pieza(o.elemento); if (!tx) return null;
      const s = new PIXI.Sprite(tx); anclar(s, o.elemento); s.scale.set((o.ancho || EL.piezas[o.elemento].w) / EL.piezas[o.elemento].w);
      s.position.set(o.x, o.y); s.zIndex = o.fondo ? -1e6 : o.y; if (o.oculto) s.alpha = 0; entidades.addChild(s); efectos.aplicarA(s);   // oculto: solo aparece al activarse   // fondo: pegado a la pared (p. ej. la puerta del templo), siempre detrás del personaje
      let halo = null; if (o.brillo) { halo = new PIXI.Sprite(texHalo); halo.anchor.set(.5); halo.blendMode = "add"; halo.scale.set((o.ancho || 200) / 30); halo.position.set(o.x, o.y - (o.ancho || 200) * .4); halo.alpha = 0; luces.addChild(halo); }
      return Object.assign({ s, halo, on: false }, o);
    }).filter(Boolean);
    function activarObjetos() {
      const n = dados.filter(x => x.on).length;
      objetos.forEach(o => {
        const cond = A => A === "oraculo" ? oraculoAbierto : /^Z/.test(A) ? !!(dados.find(d => d.id === A) || {}).on : /^progreso:/.test(A) ? n >= +A.split(":")[1] : false;
        if (o.desaparecer && !o.ido && cond(o.desaparecer)) {   // desaparecer: otra condición que lo retira (p. ej. el espejo agrietado cuando estalla)
          o.ido = true; const s0 = o.s, t0 = performance.now(); const f = () => { const k = (performance.now() - t0) / 900; s0.alpha = Math.max(0, s0.alpha - k); if (k < 1) requestAnimationFrame(f); else s0.visible = false; }; f();
        }
        const a = cond(o.activar || "");
        if (!a || o.on) return;
        o.on = true; if (o.ocultarAlActivar) { const s0 = o.s, t0 = performance.now(); const f = () => { const k = (performance.now() - t0) / 900; s0.alpha = Math.max(0, 1 - k); if (k < 1) requestAnimationFrame(f); else s0.visible = false; }; f(); }   // p. ej. la niebla del espejo que se disipa
        if (o.activo && pieza(o.activo)) { o.s.texture = pieza(o.activo); o.s.scale.set((o.anchoActivo || o.ancho || EL.piezas[o.activo].w) / EL.piezas[o.activo].w); }
        if (!o.sinEfecto) estallido(o.x, o.y - (o.ancho || 200) * .4);
      });
    }
    // ── efectos de las piezas del atlas
    const fx = [];
    function lanzarFx(nombre, x, y, opc) {
      const tx = pieza(nombre); if (!tx) return null; const s = new PIXI.Sprite(tx); anclar(s, nombre); s.blendMode = "add"; s.position.set(x, y);
      efectosC.addChild(s); const f = Object.assign({ s, t: 0, dur: 1.4, k: 1, sube: 0 }, opc); fx.push(f); return f;
    }
    // onda de energía dorada que se expande desde el dado
    const texOnda = L.texturaRadial(128, [[0, "rgba(255,210,110,0)"], [0.72, "rgba(255,210,110,0)"], [0.86, "rgba(255,226,150,0.85)"], [1, "rgba(255,210,110,0)"]]);
    function onda(x, y, color) {
      const s = new PIXI.Sprite(texOnda); s.anchor.set(.5); s.blendMode = "add"; s.position.set(x, y); if (color) s.tint = color; efectosC.addChild(s);
      fx.push({ s, t: 0, dur: 1.8, k: 0.6, crece: (W * 0.16) / 128, aplana: 0.6 });
    }
    // sonidos breves sintetizados (sin archivos): acierto, fallo, final, apertura
    let actx = null; const mudo = () => { try { return localStorage.getItem("ludeia25:mudo") === "1"; } catch (e) { return false; } };
    function sonido(tipo) {
      if (mudo()) return;
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) { return; }
      const notas = { acierto: [659, 784, 988], fallo: [233, 196], final: [523, 659, 784, 1047, 1319], apertura: [392, 523, 659, 784] }[tipo] || [];
      notas.forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * (tipo === "fallo" ? 0.16 : 0.09);
        o.type = tipo === "fallo" ? "triangle" : "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(tipo === "fallo" ? 0.08 : 0.1, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + (tipo === "final" ? 1.6 : 0.7)); o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + 1.8); });
    }
    function estallido(x, y, color) {
      const E = nivel.efectos || {};
      (E.encender || []).forEach((n, i) => { const f = lanzarFx(n, x, y, i === 0 ? { dur: 1.2, k: P.altura / 220, crece: 1.8 } : { dur: 2, k: P.altura / 300, sube: 120 }); if (f && color) f.s.tint = color; });
    }
    const rayo = nivel.efectos && nivel.efectos.oraculo ? lanzarFx(nivel.efectos.oraculo, nivel.oraculo.puerta[0], nivel.oraculo.puerta[1] + 10, { dur: 1e9, k: P.altura / 140, fijo: true }) : null;
    if (rayo) rayo.s.alpha = 0;
    const pos = estado0.pos ? { x: estado0.pos[0] * W, y: estado0.pos[1] * H } : { x: nivel.inicio[0], y: nivel.inicio[1] };
    entidades.addChild(pj.cont);
    // silueta cuando el personaje queda detrás de un elemento (columna, árbol…)
    const silueta = new PIXI.Sprite(pj.sprite.texture); silueta.anchor.copyFrom(pj.sprite.anchor); silueta.tint = 0xf2c14e; silueta.alpha = 0; efectosC.addChild(silueta);
    let ruta = null, vel = { x: 0, y: 0 };

    // ── cámara
    const cam = { cx: pos.x, cy: pos.y, zoom: 1, vista: CAM.vistaAlturas, vistaObj: CAM.vistaAlturas, offX: 0, offY: 0, cine: null };
    // «vista» = alturas de personaje que caben en pantalla (media geométrica de ancho y alto: igual de cómodo en vertical y horizontal)
    const zoomDe = vista => Math.sqrt(app.screen.width * app.screen.height) / (vista * P.altura * 1.26);
    cam.zoom = zoomDe(cam.vista);
    function limitarCamara() {
      const vw = app.screen.width / cam.zoom, vh = app.screen.height / cam.zoom;
      cam.cx = vw >= W ? W / 2 : Math.max(vw / 2, Math.min(W - vw / 2, cam.cx));
      cam.cy = vh >= H ? H / 2 : Math.max(vh / 2, Math.min(H - vh / 2, cam.cy));
    }
    function vistaMundo() { const vw = app.screen.width / cam.zoom, vh = app.screen.height / cam.zoom; return { x: cam.cx - vw / 2, y: cam.cy - vh / 2, w: vw, h: vh }; }

    // ── exploración (minimapa)
    const EX = 64, EY = 36, explorado = new Uint8Array(EX * EY); let miniGris = null, miniTmp = null;
    if (estado0.explorado) estado0.explorado.split("").forEach((c, i) => explorado[i] = c === "1" ? 1 : 0);
    const descubiertos = new Set(estado0.descubiertos || []);
    const mini = $("mini"), mctx = mini && mini.getContext("2d"); const imgMini = mini ? await new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = `${base}/${nivel.mini}`; }) : null;

    // ── estado inicial de dados
    (estado0.encendidos || []).forEach(id => encenderDado(id, true));
    { const n0 = dados.filter(d => d.on).length; if (n0 >= MINIMO) { oraculoAbierto = true; activarObjetos(); } if (n0 === dados.length) victoria = true; }
    ponerPaso(oraculoAbierto);

    function encenderDado(id, instantaneo) {
      const d = dados.find(x => x.id === id); if (!d || d.on) return;
      d.on = true; d.sp.texture = d.arte ? pieza(d.elementoActivo || d.elemento || nivel.aspectoDado.encendido) : texD[1]; d.sp.tint = 0xffffff; d.t0 = instantaneo ? -10 : 0;
      efectos.encender(id, instantaneo);
      const n = dados.filter(x => x.on).length;
      efectos.ponerProgreso(n / dados.length, n === dados.length, n, instantaneo);
      if (!instantaneo) { sonido(n === dados.length ? "final" : "acierto"); onda(d.x, d.c.y - 40, d.color); }
      if (!instantaneo) estallido(d.c.x, d.c.y - (nivel.aspectoDado ? nivel.aspectoDado.ancho * (nivel.aspectoDado.alturaHalo || 0.5) : 60), d.color);
      activarObjetos();
      $("hud-dados") && ($("hud-dados").textContent = `${n}/${dados.length}`);
    }

    // ── interacción
    // objetos con «interaccion» (p. ej. un atril): se consultan con E, toque o el aviso
    let pendienteObj = null;
    const objCercano = () => { let m = null, md = 1e9; objetos.forEach(o => { if (!o.interaccion) return; const dd = Math.hypot(o.x - pos.x, (o.y - pos.y) * 1.4); if (dd < (o.radio || 330) && dd < md) { md = dd; m = o; } }); return m; };
    function verObjeto(o) { pendienteObj = null; ruta = null; eventos.objeto && eventos.objeto(o.interaccion, o.elemento); }
    // ruta hasta un punto de interacción: si el punto exacto no es pisable, prueba alrededor (dentro de su radio) y elige la ruta más corta
    function rutaHacia(x, y, radio) {
      const largo = r => r.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) : 0), 0);
      let r = col.camino(pos.x, pos.y, x, y); if (r && r.length && Math.hypot(r[r.length - 1][0] - x, (r[r.length - 1][1] - y) * 1.4) < radio * 0.9) return r;
      let mejor = null, ml = 1e12;
      [0.12, 0.25, 0.45, 0.7, 0.88].forEach(k => { for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * 6.283) * radio * k, py = y + Math.sin(a / 16 * 6.283) * radio * k / 1.4;
        if (!col.pisable(px, py)) continue; const q = col.camino(pos.x, pos.y, px, py); if (!q || !q.length) continue;
        const f = q[q.length - 1]; if (Math.hypot(f[0] - x, (f[1] - y) * 1.4) > radio * 0.95) continue; const l = largo(q); if (l < ml) { ml = l; mejor = q; } } });
      return mejor || r;
    }
    function dadoCercano() { let m = null, md = 1e9; dados.forEach(d => { const dd = Math.hypot(d.x - pos.x, (d.y - pos.y) * 1.4); if (dd < d.radio && dd < md) { md = dd; m = d; } }); return m; }
    let pendiente = null;      // dado tocado de lejos: se abre al llegar
    function interactuar(dObj) {
      if (cam.cine || pausado) return;
      const d = dObj || dadoCercano(); if (d && !d.on) { pendiente = null; ruta = null; eventos.interactuar && eventos.interactuar(d.id); }
      else if (!dObj && oraculoAbierto && cercaO()) entrarOraculo();
      else if (!dObj && objCercano()) verObjeto(objCercano());
    }
    // ¿qué dado hay bajo el punto (mundo)? Usa el rectángulo real del dibujo, con margen para el dedo
    function dadoEn(wx, wy) {
      let m = null, md = 1e9;
      dados.forEach(d => { const b = d.sp.getBounds(), k = 1 / cam.zoom, mg = 30 * k;
        const x0 = (b.x - cam.offX) * k - mg, y0 = (b.y - cam.offY) * k - mg, x1 = x0 + b.width * k + 2 * mg, y1 = y0 + b.height * k + 2 * mg;
        if (wx > x0 && wx < x1 && wy > y0 && wy < y1) { const dd = Math.hypot(wx - d.x, wy - d.y); if (dd < md) { md = dd; m = d; } } });
      return m;
    }
    // un toque durante una cinemática no se pierde: se guarda (en coordenadas del mundo) y se atiende al terminar
    let toqueDiferido = null;
    function tocar(sx, sy) {
      if (pausado) return;
      const wx = (sx - cam.offX) / cam.zoom, wy = (sy - cam.offY) / cam.zoom;
      if (cam.cine) { toqueDiferido = [wx, wy]; return; }
      tocarMundo(wx, wy);
    }
    function tocarMundo(wx, wy) {
      const d = dadoEn(wx, wy);
      const ob = !(d && !d.on) && objetos.find(o => { if (!o.interaccion) return false; const b = o.s.getBounds(), k = 1 / cam.zoom, x0 = (b.x - cam.offX) * k, y0 = (b.y - cam.offY) * k; return wx > x0 && wx < x0 + b.width * k && wy > y0 && wy < y0 + b.height * k; });
      if (ob) { if (Math.hypot(ob.x - pos.x, (ob.y - pos.y) * 1.4) < (ob.radio || 330)) return verObjeto(ob); pendienteObj = ob; pendiente = null; ruta = rutaHacia(ob.x, ob.y + 90, ob.radio || 330); marca.position.set(ob.x, ob.y + 90); marca.alpha = 1; return; }
      if (!(d && !d.on) && oraculoAbierto && wx > ox0 - 120 && wx < ox1 + 120 && wy > oy0 - 700 && wy < oy1 + 80) return entrarOraculo();   // toque/clic sobre la puerta
      if (d && !d.on) {
        if (Math.hypot(d.x - pos.x, (d.y - pos.y) * 1.4) < d.radio * 1.15) return interactuar(d);
        pendiente = d; ruta = rutaHacia(d.x, d.y + 70, d.radio);
      } else { pendiente = null; ruta = rutaHacia(wx, wy, 700); }   // si el punto tocado no es pisable (césped, agua…), va al punto transitable más cercano
      marca.position.set(d ? d.x : wx, d ? d.y + 70 : wy); marca.alpha = 1;
    }
    const av0 = $("aviso"); if (av0) av0.onclick = () => interactuar();
    const marca = new PIXI.Graphics().ellipse(0, 0, 34, 16).stroke({ width: 5, color: 0xffd27a }); marca.alpha = 0; suelo.addChild(marca);

    let pausado = false, depurar = /depurar|debug/.test(location.search), stats = depurar;
    const controles = new L.Controles(app.canvas, {
      interactuar, tocar, cancelarRuta: () => { ruta = null; },
      zoom: d => { cam.vistaObj = Math.max(CAM.vistaMin, Math.min(CAM.vistaMax, cam.vistaObj + d)); },
      zoomFactor: f => { cam.vistaObj = Math.max(CAM.vistaMin, Math.min(CAM.vistaMax, cam.vistaObj * f)); },
      depurar: () => { depurar = !depurar; depuracion.clear(); }, estadisticas: () => { stats = !stats; $("stats").style.display = stats ? "block" : "none"; },
    });
    if (stats) $("stats").style.display = "block";

    function cinematica(foco, vista, titulo, hold) {
      cam.cine = { desde: [cam.cx, cam.cy, cam.vistaObj], a: [foco[0], foco[1], vista || cam.vistaObj], t: 0, ida: 1.3, hold: hold || 2.2, titulo };
      if (titulo) { const c = $("cartel"); c.textContent = titulo; c.classList.add("ver"); }
    }

    // ── bucle
    let acum = 0, fpsT = 0, fpsN = 0, fps = 0;
    app.ticker.add(tk => {
      const dt = Math.min(0.05, tk.deltaMS / 1000);
      fpsT += dt; fpsN++; if (fpsT > 0.5) { fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
      // movimiento
      let [mx, my] = (cam.cine || pausado) ? [0, 0] : controles.vector();
      if (toqueDiferido && !cam.cine && !pausado) { const q = toqueDiferido; toqueDiferido = null; tocarMundo(q[0], q[1]); }
      if (mx || my) toqueDiferido = null;
      if ((mx || my) && ruta) { ruta = null; pendiente = null; pendienteO = false; pendienteObj = null; }
      if (pendienteObj && !cam.cine && !pausado && Math.hypot(pendienteObj.x - pos.x, (pendienteObj.y - pos.y) * 1.4) < (pendienteObj.radio || 330)) verObjeto(pendienteObj);
      if (pendiente && !cam.cine && !pausado && Math.hypot(pendiente.x - pos.x, (pendiente.y - pos.y) * 1.4) < pendiente.radio) interactuar(pendiente);
      // aspectoDado.abrirAlLlegar: al detenerse junto a un punto pendiente, su pregunta se abre sola (una vez por acercamiento)
      if (nivel.aspectoDado && nivel.aspectoDado.abrirAlLlegar) {
        const dc = dadoCercano(); dados.forEach(x => { if (x !== dc) { x.llegada = 0; x.yaAbierto = false; } });
        if (dc && !dc.on && !dc.yaAbierto && !cam.cine && !pausado && !mx && !my && !(ruta && ruta.length)) { dc.llegada = (dc.llegada || 0) + dt; if (dc.llegada > 0.45) { dc.yaAbierto = true; interactuar(dc); } }
      }
      if (!mx && !my && ruta && ruta.length && !cam.cine && !pausado) {
        const [tx, ty] = ruta[0], dx = tx - pos.x, dy = ty - pos.y, d = Math.hypot(dx, dy);
        if (d < 24) { ruta.shift(); if (!ruta.length) ruta = null; } else { mx = dx / d; my = dy / d; }
      }
      const vmax = P.velocidad;
      vel.x = suave(vel.x, mx * vmax, 14, dt); vel.y = suave(vel.y, my * vmax, 14, dt);
      const antes = [pos.x, pos.y];
      [pos.x, pos.y] = col.mover(pos.x, pos.y, vel.x * dt, vel.y * dt);
      const real = [(pos.x - antes[0]) / dt, (pos.y - antes[1]) / dt];
      pj.actualizar(dt, real[0], real[1], vmax);
      pj.cont.position.set(pos.x, pos.y); pj.cont.zIndex = pos.y;
      marca.alpha = ruta ? 0.6 + Math.sin(performance.now() / 150) * .3 : Math.max(0, marca.alpha - dt * 2);

      // cámara: zona muerta + suavizado, o cinemática
      if (cam.cine) {
        const c = cam.cine; c.t += dt; const fase = c.t < c.ida ? c.t / c.ida : c.t < c.ida + c.hold ? 1 : Math.max(0, 1 - (c.t - c.ida - c.hold) / c.ida);
        const e = fase * fase * (3 - 2 * fase);
        const desde = c.t < c.ida + c.hold ? c.desde : [pos.x, pos.y, c.desde[2]];
        cam.cx = desde[0] + (c.a[0] - desde[0]) * e; cam.cy = desde[1] + (c.a[1] - desde[1]) * e; cam.vista = desde[2] + (c.a[2] - desde[2]) * e;
        if (c.t > c.ida * 2 + c.hold) { cam.cine = null; cam.vista = cam.vistaObj; $("cartel").classList.remove("ver"); }
      } else {
        cam.vista = suave(cam.vista, cam.vistaObj, 6, dt);
        const vw = app.screen.width / cam.zoom, vh = app.screen.height / cam.zoom, zx = vw * CAM.zonaMuerta[0], zy = vh * CAM.zonaMuerta[1];
        const adelanto = [vel.x * 0.35, vel.y * 0.25];
        const tx = pos.x + adelanto[0], ty = pos.y - P.altura * 0.4 + adelanto[1];
        let ox = 0, oy = 0; if (tx - cam.cx > zx) ox = tx - cam.cx - zx; else if (cam.cx - tx > zx) ox = tx - cam.cx + zx;
        if (ty - cam.cy > zy) oy = ty - cam.cy - zy; else if (cam.cy - ty > zy) oy = ty - cam.cy + zy;
        cam.cx = suave(cam.cx, cam.cx + ox, CAM.suavizado, dt); cam.cy = suave(cam.cy, cam.cy + oy, CAM.suavizado, dt);
      }
      cam.zoom = zoomDe(cam.vista); limitarCamara();
      cam.offX = app.screen.width / 2 - cam.cx * cam.zoom; cam.offY = app.screen.height / 2 - cam.cy * cam.zoom;
      mundo.scale.set(cam.zoom); mundo.position.set(cam.offX, cam.offY);
      const vm = vistaMundo();

      teselas.actualizar(vm, cam.zoom * app.renderer.resolution); teselas.animar(dt);
      // recortes visibles (cada uno lleva filtro: se ocultan los que están fuera)
      recortes.forEach(r => { r.s.visible = r.x < vm.x + vm.w && r.x + r.w > vm.x && r.y < vm.y + vm.h && r.y + r.h > vm.y; });
      const enVista = (x, y, m) => x > vm.x - m && x < vm.x + vm.w + m && y > vm.y - m && y < vm.y + vm.h + m;
      dados.forEach(d => { d.c.visible = enVista(d.x, d.y, 600); }); objetos.forEach(o => { o.s.visible = enVista(o.x, o.y, 500); });
      const tapado = recortes.some(r => r.s.visible && r.base > pos.y && pos.x > r.x && pos.x < r.x + r.w && pos.y - P.altura * 0.5 > r.y && pos.y - P.altura * 0.5 < r.base);
      silueta.texture = pj.sprite.texture; silueta.scale.copyFrom(pj.sprite.scale); silueta.rotation = pj.sprite.rotation;
      silueta.position.set(pos.x, pos.y + pj.sprite.y); silueta.alpha = suave(silueta.alpha, tapado ? 0.38 : 0, 10, dt);
      // dados: flotación y brillo
      const t = performance.now() / 1000;
      dados.forEach(d => {
        if (!d.arte) { d.sp.y = -Math.abs(Math.sin(t * 1.6 + d.fase)) * 10 - 6; d.sp.rotation = Math.sin(t * 0.9 + d.fase) * 0.08; }
        if (d.on) { d.t0 += dt; d.halo.alpha = (d.arte ? 0.35 : 0.55) + Math.sin(t * 3 + d.fase) * .15 + Math.max(0, 1.2 - d.t0); d.sp.scale.set(d.k0 * (1 + Math.max(0, 0.5 - d.t0) * 0.25));
          // aspectoDado.chispas: partículas mágicas del color del punto mientras está completado (solo si está en pantalla)
          if (nivel.aspectoDado && nivel.aspectoDado.chispas && d.c.visible && (d.chispa -= dt) < 0) { d.chispa = 1.6 + Math.random(); const f = lanzarFx("efecto_chispas", d.c.x + (Math.random() - .5) * 60, d.c.y + d.halo.y * 0.9, { dur: 1.8, k: P.altura / 520, sube: 90 }); if (f && d.color) f.s.tint = d.color; } }
      });
      // Oráculo
      const nOn = dados.filter(d => d.on).length;
      if (nOn >= MINIMO && !oraculoAbierto) { oraculoAbierto = true; activarObjetos(); ponerPaso(true); setTimeout(() => sonido("apertura"), 1700);
        setTimeout(() => { cinematica(nivel.oraculo.puerta, 10, "La puerta del Oráculo está abierta", 2.4); setTimeout(() => eventos.abierta && eventos.abierta(nOn), 3800); }, 1600); }
      if (nOn === dados.length && !victoria) { victoria = true;   // victoria: sin repetir la apertura
        setTimeout(() => { dados.forEach((d, i) => setTimeout(() => onda(d.x, d.c.y - 40), i * 120)); const sw = app.screen.width, sh = app.screen.height, zf = Math.max(sw / W, sh / H) * 1.02; const V = nivel.victoria || {}; if (V.foco) estallido(V.foco[0], V.foco[1] - 150); cinematica(V.foco || [W / 2, H / 2], V.vista || Math.min(CAM.vistaMax || 14, Math.sqrt(sw * sh) / (zf * P.altura * 1.26)), V.titulo || "¡Has derrotado a la Grisalla!", 2.8); eventos.victoria && eventos.victoria(); }, 1600); }
      puerta.alpha = suave(puerta.alpha, oraculoAbierto ? 0.75 + Math.sin(t * 2) * 0.15 : 0, 2, dt);
      const enO = enPoligono(pos.x, pos.y, nivel.oraculo.zona);
      if (enO && (!dentroOraculo || pendienteO) && oraculoAbierto && !cam.cine && !pausado) { pendienteO = false; ruta = null; eventos.oraculo && eventos.oraculo(); }
      dentroOraculo = enO;
      // descubrimientos
      if (!cam.cine) (nivel.descubrimientos || []).forEach(z => {
        if (descubiertos.has(z.id)) return; const [x, y, w, h] = z.zona;
        if (pos.x > x && pos.x < x + w && pos.y > y && pos.y < y + h) { descubiertos.add(z.id); cinematica(z.foco, z.vista, z.titulo); eventos.descubrir && eventos.descubrir(z.id, z.titulo); }
      });
      // aviso de interacción
      const av = $("aviso"); const d = dadoCercano();
      if (d && !cam.cine) { const zn = zonaDe(d.id), nom = zn ? ` · ${zn.saber || zn.nombre}` : ""; av.textContent = d.on ? `${Cap(VOC.singular)} ${d.id.slice(1)} ${VOC.participio}${nom}` : (movil ? `Toca aquí o ${VOC.articulo} ${VOC.singular} ${d.id.slice(1)}${nom}` : `Pulsa E o haz clic · ${VOC.singular} ${d.id.slice(1)}${nom}`); av.classList.add("ver"); }
      else if (!cam.cine && !enO && !(oraculoAbierto && cercaO()) && objCercano()) { const o = objCercano(); av.textContent = (movil ? "Toca aquí · " : "Pulsa E o haz clic · ") + (o.interaccion.titulo || ""); av.classList.add("ver"); }
      else if (oraculoAbierto && cercaO() && !enO && !cam.cine) { av.textContent = movil ? "Toca aquí o la puerta · Entrar en la Sala de la Carta" : "Pulsa E o haz clic en la puerta · Entrar en la Sala de la Carta"; av.classList.add("ver"); }
      else if (cercaO() && !oraculoAbierto) { av.textContent = `Puerta sellada · necesitas ${MINIMO} ${VOC.plural} (${dados.filter(x => x.on).length}/${MINIMO})`; av.classList.add("ver"); }
      else av.classList.remove("ver");

      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.t += dt;
        if (f.fijo) { f.s.alpha = puerta.alpha; f.s.scale.set(f.k * (1 + Math.sin(t * 2) * 0.03)); continue; }
        const e = f.t / f.dur; if (e >= 1) { f.s.destroy(); fx.splice(i, 1); continue; }
        f.s.alpha = e < .15 ? e / .15 : 1 - (e - .15) / .85; const ee = 1 - (1 - e) * (1 - e), kk = f.k * (1 + (f.crece || 0) * ee); f.s.scale.set(kk, kk * (f.aplana || 1)); f.s.y -= (f.sube || 0) * dt;
      }
      objetos.forEach(o => { if (o.halo) o.halo.alpha = suave(o.halo.alpha, o.on ? 0.5 + Math.sin(t * 2.5 + o.x) * .15 : 0.05, 2, dt); if (o.oculto && !o.ido) o.s.alpha = suave(o.s.alpha, o.on ? (o.fijo ? 1 : 0.85 + Math.sin(t * 2 + o.x) * .15) : 0, 1.5, dt); });   // fijo: aparece sólido, sin parpadeo
      efectos.actualizar(dt, cam, vm);
      // exploración y minimapa (4 veces por segundo)
      acum += dt;
      if (acum > 0.25) {
        acum = 0;
        const rx = 900, ex0 = Math.max(0, ((pos.x - rx) / W * EX) | 0), ex1 = Math.min(EX - 1, ((pos.x + rx) / W * EX) | 0), ey0 = Math.max(0, ((pos.y - rx * .7) / H * EY) | 0), ey1 = Math.min(EY - 1, ((pos.y + rx * .7) / H * EY) | 0);
        for (let y = ey0; y <= ey1; y++) for (let x = ex0; x <= ex1; x++) explorado[y * EX + x] = 1;
        if (mctx) {
          const mw = mini.width, mh = mini.height;
          if (!miniGris) { miniGris = document.createElement("canvas"); miniGris.width = mw; miniGris.height = mh; const gg = miniGris.getContext("2d"); gg.filter = "grayscale(1) brightness(0.75)"; gg.drawImage(imgMini, 0, 0, mw, mh); miniTmp = document.createElement("canvas"); miniTmp.width = mw; miniTmp.height = mh; }
          mctx.drawImage(miniGris, 0, 0); const tg = miniTmp.getContext("2d"); tg.globalCompositeOperation = "copy"; tg.drawImage(efectos.mapa.rec, 0, 0, mw, mh);
          tg.globalCompositeOperation = "source-in"; tg.drawImage(imgMini, 0, 0, mw, mh); mctx.drawImage(miniTmp, 0, 0);
          mctx.fillStyle = "rgba(8,9,20,0.92)";
          for (let y = 0; y < EY; y++) for (let x = 0; x < EX; x++) if (!explorado[y * EX + x]) mctx.fillRect(x * mw / EX, y * mh / EY, mw / EX + .6, mh / EY + .6);
          mctx.strokeStyle = "rgba(255,255,255,.7)"; mctx.lineWidth = 1; mctx.strokeRect(vm.x / W * mw, vm.y / H * mh, vm.w / W * mw, vm.h / H * mh);
          dados.forEach(d => { if (!explorado[((d.y / H * EY) | 0) * EX + ((d.x / W * EX) | 0)]) return; mctx.fillStyle = d.on ? "#f2c14e" : "#c9ccd8"; mctx.fillRect(d.x / W * mw - 2, d.y / H * mh - 2, 4, 4); });
          mctx.fillStyle = "#ff4d6d"; mctx.beginPath(); mctx.arc(pos.x / W * mw, pos.y / H * mh, 3, 0, 7); mctx.fill();
        }
        if (stats) $("stats").textContent = `${fps.toFixed(0)} fps · nivel ${teselas.niveles[teselas.nivelActual].nombre} · teselas ${teselas.enMemoria()} (+${teselas.cargando}) · zoom ${cam.zoom.toFixed(2)} · res ${app.renderer.resolution} · pos ${pos.x | 0},${pos.y | 0}`;
      }
      if (depurar) dibujarDepuracion();
    });

    function dibujarDepuracion() {
      const g = depuracion; g.clear(); const w = 4 / cam.zoom;
      (nivel.transitable || []).forEach(z => {
        g.poly(z.exterior.flat()).stroke({ width: w, color: 0x3cff8a, alpha: .9 });
        (z.agujeros || []).forEach(a => g.poly(a.flat()).stroke({ width: w, color: 0xff4d6d, alpha: .9 }));
      });
      dados.forEach(d => g.ellipse(d.x, d.y, d.radio, d.radio / 1.4).stroke({ width: w, color: 0xf2c14e, alpha: .8 }));
      g.poly(nivel.oraculo.zona.flat()).stroke({ width: w, color: 0xa47cff });
      recortes.forEach(r => { if (r.s.visible) g.moveTo(r.x, r.base).lineTo(r.x + r.w, r.base).stroke({ width: w, color: 0x6cb6ff, alpha: .8 }); });
      (nivel.descubrimientos || []).forEach(z => g.rect(...z.zona).stroke({ width: w, color: 0xffffff, alpha: .5 }));
      g.ellipse(pos.x, pos.y, col.radio, col.radio * .55).stroke({ width: w, color: 0xffffff });
      if (ruta) { g.moveTo(pos.x, pos.y); ruta.forEach(p => g.lineTo(p[0], p[1])); g.stroke({ width: w, color: 0xffd27a }); }
    }

    return {
      app, nivel, contenido, sonido, vocabulario: VOC,
      encenderDado: id => encenderDado(id, false),
      oraculoAbierto: v => { oraculoAbierto = !!v; ponerPaso(oraculoAbierto); },
      pausar: v => { pausado = !!v; },
      zoom: d => { cam.vistaObj = Math.max(CAM.vistaMin, Math.min(CAM.vistaMax, cam.vistaObj + d)); },
      depurar: () => { depurar = !depurar; depuracion.clear(); },
      cine: (foco, vista, titulo, dur) => cinematica(foco || nivel.oraculo.puerta, vista || 8, titulo || "", dur || 2.4),
      ondaEn: (x, y) => onda(x == null ? pos.x : x, y == null ? pos.y - 120 : y), estallidoEn: (x, y) => estallido(x == null ? pos.x : x, y == null ? pos.y - 120 : y),
      alInicio: () => { pos.x = nivel.inicio[0]; pos.y = nivel.inicio[1]; ruta = null; pendiente = null; pendienteO = false; cam.cx = pos.x; cam.cy = pos.y; },
      dentroOraculo: () => dentroOraculo,
      posicionNormalizada: () => [+(pos.x / W).toFixed(4), +(pos.y / H).toFixed(4)],
      estado: () => ({ encendidos: dados.filter(d => d.on).map(d => d.id), descubiertos: [...descubiertos], explorado: [...explorado].join(""), pos: [pos.x / W, pos.y / H] }),
      _interno: { pos, cam, col, teselas, dados, efectos, rutaHacia },
    };
  }
  L.crear = crear;
})(window.LUDEIA25 = window.LUDEIA25 || {});
