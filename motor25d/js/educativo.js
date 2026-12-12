/* LUDEIA 2.5D · Capa educativa común (15 niveles). Reutiliza la lógica del juego original (fuente/index.html):
   identificación y grupo, vidas/intentos/rachas, control de acceso (abrir/cerrar/código), envío a Apps Script con
   confirmación, progreso en directo para la Torre de Control, informe PDF, mazo de cartas, Luz del Faro y rangos.
   Usa las MISMAS claves de localStorage que el juego original («oracle:perfil», «oracle:<id>:state», «oracle:acc:S<n>»),
   así que el progreso, el mazo y el acceso se comparten con el modo clásico.
   Diferencias del 2.5D (acordadas): la puerta se abre con 4 dados encendidos (cualquier orden) y los dados encendidos
   no se apagan al empezar un nuevo recorrido (el color recuperado se conserva). */
(function (L) {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const fFecha = ms => new Date(ms).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const VMAX = 5;

  function Educativo(op) {   // op: { A (contenido.json), endpoint, sesiones, base, minimo, $ }
    const E = this, A = op.A, ENDPOINT = op.endpoint || "", N = A.zonas.length;
    E.A = A; E.ENDPOINT = ENDPOINT; E.conServidor = !!ENDPOINT && ENDPOINT.indexOf("http") === 0;
    E.V = Object.assign({ singular: "dado", plural: "dados", verbo: "encender", participio: "encendido", lugar: "el reino" }, A.vocab || {});
    E.PERFIL = ls.get("oracle:perfil") || {};
    if (!E.PERFIL.id) { E.PERFIL.id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); ls.set("oracle:perfil", E.PERFIL); }
    const S = E.S = ls.get("oracle:" + A.id + ":state") || { nombre: "", grupo: "", personaje: null, inicio: null, recorrido: 1, vidas: 3, zonas: {}, vidasPerdidas: 0, reinicios: 0, pistas: 0, oraculo: {}, oIdx: 0, enviado: false, fin: null, histRec: [] };
    E.save = () => { const c = Object.assign({}, S); delete c.resp; delete c.idx; delete c.verRespuestas; ls.set("oracle:" + A.id + ":state", c); };
    E.zs = id => { if (!S.zonas[id]) S.zonas[id] = { estado: "pend", intentos: 0, primero: false, pistas: 0, orden: shuffle([0, 1, 2, 3]), hist: [] }; return S.zonas[id]; };
    E.okCount = () => A.zonas.filter(z => E.zs(z.id).estado === "ok").length;
    E.firstCount = () => A.zonas.filter(z => E.zs(z.id).primero).length;
    E.abierta = () => E.okCount() >= (op.minimo || 4);
    E.N = N; E.pos = () => [0, 0]; E.juego = null;
  }
  const P = Educativo.prototype;

  // ── acceso (abrir/cerrar sesiones, código), idéntico al original
  P.cargarEstado = async function () { try { const j = await (await fetch(this.ENDPOINT + "?accion=estado")).json(); return j.ok ? j.sesiones : null; } catch (e) { return null; } };
  P.tokenOk = function (n, id) { try { return localStorage.getItem("oracle:acc:S" + n) === String(id); } catch (e) { return false; } };
  P.comprobarAcceso = async function () {   // → {ok} | {ok:false, msg, codigo}
    if (!this.conServidor) return { ok: true };
    const n = this.A.numSesion, Es = await this.cargarEstado();
    if (!Es) return { ok: false, msg: "No se ha podido comprobar si la sesión está abierta. Revisa tu conexión e inténtalo de nuevo." };
    const s = Es[n];
    if (!s || !s.abierta) return { ok: false, msg: s && s.modo === "programada" && s.desde > Date.now() ? `Esta sesión se abrirá el ${fFecha(s.desde)}.` : "Este reino está cerrado. Tu docente lo abrirá durante la clase en directo." };
    if (s.codigo && !this.tokenOk(n, s.id)) return { ok: false, codigo: true, msg: "Escribe el código de acceso que te ha dado tu docente en la clase." };
    return { ok: true };
  };
  P.enviarCodigo = async function (c) {
    const n = this.A.numSesion;
    try { const j = await (await fetch(this.ENDPOINT + "?" + new URLSearchParams({ accion: "entrar", sesion: n, codigo: c }))).json();
      if (j.ok) { (j.sesiones && j.sesiones.length ? j.sesiones : [n]).forEach(k => { try { localStorage.setItem("oracle:acc:S" + k, String(j.id)); } catch (e) {} }); return true; } } catch (e) {}
    return false;
  };

  // ── entrada en la sesión (nuevo intento si ya la terminó, como el original)
  P.entrar = function (nombre, grupo) {
    const S = this.S, E = this;
    E.PERFIL.nombre = nombre; E.PERFIL.grupo = grupo; ls.set("oracle:perfil", E.PERFIL);
    if (S.fin) {
      (S.intentosPrevios = S.intentosPrevios || []).push({ fin: S.fin, primera: E.firstCount(), completadas: E.okCount(), valoracion: S.valoracion ? S.valoracion.global : "" });
      Object.assign(S, { recorrido: 1, vidas: 3, zonas: {}, vidasPerdidas: 0, reinicios: 0, pistas: 0, oraculo: {}, oIdx: 0, enviado: false, fin: null, valoracion: null, histRec: [], racha: 0, vidasExtra: 0, portalAvisado: false, oEntrada: null, inicio: Date.now(), zonaActual: "", m25: null });
    }
    S.nombre = nombre; S.grupo = grupo; if (!S.personaje && E.PERFIL.personaje) S.personaje = E.PERFIL.personaje;
    if (!S.inicio) S.inicio = Date.now(); E.save();
  };
  P.estadoMotor = function () {   // estado inicial del motor 2.5D a partir del estado educativo
    const m = this.S.m25 || {};
    return { encendidos: this.A.zonas.filter(z => this.zs(z.id).estado === "ok").map(z => z.id), pos: m.pos || null, descubiertos: m.descubiertos || [], explorado: m.explorado || "" };
  };
  P.guardarMotor = function (est) { if (!est) return; this.S.m25 = { pos: est.pos, descubiertos: est.descubiertos, explorado: est.explorado }; this.save(); };

  // ── respuesta a una pregunta (vidas, pista sin perder vida, rachas y nuevo recorrido): devuelve qué mostrar
  P.responder = function (z, oi) {
    const E = this, S = E.S, st = E.zs(z.id); st.intentos++;
    const ok = oi === z.correcta, r = { ok, extra: false, sinVidas: false, primerFallo: false };
    st.hist.push({ recorrido: S.recorrido, eleccion: z.opciones[oi], correcta: ok, t: Date.now() });
    if (ok) {
      st.estado = "ok"; st.primero = st.intentos === 1; r.primero = st.primero;
      if (st.primero) { S.racha = (S.racha || 0) + 1; if (S.racha >= 2) { S.racha = 0; if (S.vidas < VMAX) { S.vidas++; S.vidasExtra = (S.vidasExtra || 0) + 1; r.extra = true; } } } else S.racha = 0;
      if (E.abierta() && !S.portalAvisado) { S.portalAvisado = true; r.portal = true; }
      E.save(); E.vivo("mapa", true); return r;
    }
    S.racha = 0;
    const fallos = st.hist.filter(h => h.recorrido === S.recorrido && !h.correcta).length;
    if (fallos === 1) { st.orden = shuffle(st.orden); r.primerFallo = true; E.save(); E.vivo("pregunta", true); return r; }
    S.vidas--; S.vidasPerdidas++; st.orden = shuffle(st.orden);
    if (S.vidas <= 0) r.sinVidas = true;
    E.save(); E.vivo("pregunta", true); return r;
  };
  P.nuevoRecorrido = function () {   // sin vidas: 3 vidas, vuelta al inicio, opciones barajadas; los dados encendidos se conservan
    const E = this, S = E.S;
    S.histRec.push({ recorrido: S.recorrido, aciertos: E.okCount(), primera: E.firstCount() });
    S.recorrido++; S.reinicios++; S.vidas = 3; S.racha = 0;
    E.A.zonas.forEach(z => { const st = E.zs(z.id); if (st.estado !== "ok") { st.intentos = 0; st.orden = shuffle([0, 1, 2, 3]); } });
    E.save();
  };

  // ── Sala de la Carta: valoración (sala.js) + final, envío, informe
  P.payload = function () {
    const E = this, S = E.S, A = E.A, OQ = A.oraculo.preguntas;
    const z = A.zonas.map(z => { const st = E.zs(z.id); return { id: z.id, estado: st.estado, primero: st.primero, intentos: st.intentos, pistas: st.pistas, historial: st.hist }; });
    return { numSesion: A.numSesion, sesion: A.sesion, aventura: A.titulo, nombre: S.nombre, grupo: S.grupo, personaje: S.personaje, inicio: S.inicio, fin: S.fin,
      minutos: Math.round(((S.fin || Date.now()) - S.inicio) / 60000), recorridos: S.recorrido, aciertos: E.okCount(), primera: E.firstCount(),
      vidasPerdidas: S.vidasPerdidas, reinicios: S.reinicios, pistas: S.pistas, zonas: z, oraculo: OQ.map(q => ({ id: q.id, titulo: q.titulo, texto: q.texto, respuesta: S.oraculo[q.id] || "" })),
      caso: A.oraculo.caso, preguntaGuia: A.preguntaGuia || "", valoracion: S.valoracion || null, motor: "2.5d" };
  };
  P.enviar = function (estado, intento) {   // estado(texto) actualiza el mensaje en pantalla
    const E = this, S = E.S; intento = intento || 0;
    if (!E.conServidor) return estado("Descarga tu informe en PDF y entrégalo como indique tu docente.");
    if (S.enviado) return estado("✓ Tu trabajo ya está en la Torre de Control. Puedes descargar tu informe en PDF.");
    estado(intento ? "Reintentando el envío…" : "Enviando tu trabajo a la Torre de Control…");
    const p = E.payload(); p.id = E.PERFIL.id; const key = `${E.PERFIL.id}_${E.A.numSesion}_${S.fin}`;
    try { fetch(E.ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(p) }).catch(() => {}); } catch (e) {}
    const espera = (E.esperas || [4000, 10000, 25000, 60000])[Math.min(intento, 3)] + Math.floor(Math.random() * (E.esperas ? 50 : 3000));
    setTimeout(async () => {
      let ok = false; try { const j = await (await fetch(E.ENDPOINT + "?" + new URLSearchParams({ accion: "recibido", key }))).json(); ok = !!j.recibido; } catch (e) {}
      if (ok) { S.enviado = true; E.save(); estado("✓ Tu trabajo ya está en la Torre de Control. Descarga también tu informe en PDF."); }
      else if (intento < 5) E.enviar(estado, intento + 1);
      else estado("No se ha podido confirmar el envío. Pulsa «Reenviar resultados» o descarga tu informe en PDF y entrégalo a tu docente.");
    }, espera);
  };
  P.fileBase = function () { return `LUDEIA_Sesion${this.A.numSesion}_${(this.S.nombre || "estudiante").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_")}`; };
  P.pdf = function () {   // mismo informe que el juego original
    const E = this, S = E.S, A = E.A, V = E.V, OQ = A.oraculo.preguntas, J = window.jspdf && window.jspdf.jsPDF; if (!J) throw new Error("sin jsPDF");
    const doc = new J({ unit: "mm", format: "a4" }), W = 180, Lm = 15; let y = 18;
    const clean = s => String(s || "").replace(/[★✓✔]/g, "+").replace(/[✗✖]/g, "x").replace(/➜/g, ">").replace(/[^\x00-\xFF€«»¿¡–—…“”‘’·]/g, "");
    const line = (txt, size, style, color) => { doc.setFont("helvetica", style || "normal"); doc.setFontSize(size || 10); doc.setTextColor(...(color || [20, 20, 20]));
      doc.splitTextToSize(clean(txt), W).forEach(l => { if (y > 282) { doc.addPage(); y = 18; } doc.text(l, Lm, y); y += size ? size * .45 : 4.6; }); y += 1.2; };
    line("LUDEIA · Informe de la partida", 16, "bold", [60, 40, 120]);
    line(`${A.titulo}${A.capitulo ? " · " + A.capitulo : ""}`, 11, "bold"); if (A.asignatura) line(A.asignatura, 9); line(`${A.sesion}${A.tema ? " · " + A.tema : ""}`, 9);
    line(`Estudiante: ${S.nombre} · ${S.grupo} · Fecha: ${new Date(S.fin || Date.now()).toLocaleDateString("es-ES")}`, 10, "bold");
    line(`${cap(V.plural)}: ${E.okCount()}/${E.N} · A la primera: ${E.firstCount()} · Vidas perdidas: ${S.vidasPerdidas} · Recorridos: ${S.recorrido} · Pistas: ${S.pistas}`, 10); y += 2;
    line(`Los ocho ${V.plural}`, 13, "bold", [60, 40, 120]);
    A.zonas.forEach(z => { const st = E.zs(z.id); line(`${z.id} · ${z.nombre} (${z.saber})`, 10, "bold"); line(z.pregunta, 9);
      line("Tus respuestas: " + (st.hist.map(x => (x.correcta ? "[correcta] " : "[incorrecta] ") + x.eleccion).join(" | ") || "-"), 9, "italic");
      line("Respuesta correcta: " + z.opciones[z.correcta], 9); line(z.explicacion, 9, "normal", [70, 70, 70]); y += 1; });
    y += 2; line("La Sala de la Carta", 13, "bold", [60, 40, 120]); line("Pregunta guía: " + (A.preguntaGuia || ""), 10, "italic");
    A.oraculo.caso.forEach(p => line(p, 9)); y += 1;
    OQ.forEach((q, i) => { line(`${i + 1}. ${q.titulo}`, 10, "bold"); line(q.texto, 9, "italic", [70, 70, 70]); line(S.oraculo[q.id] || "(sin respuesta)", 10); y += 1; });
    const v = S.valoracion; if (v) { y += 2; line("La valoración del Faro", 13, "bold", [60, 40, 120]); line(v.global, 10, "italic");
      v.detalle.forEach((d, i) => { line(`${i + 1}. ${d.titulo}`, 10, "bold"); d.pos.forEach(x => line("+ " + x, 9, "normal", [20, 110, 60])); d.err.forEach(x => line("x " + x, 9, "normal", [170, 30, 30])); d.mej.forEach(x => line("> " + x, 9, "normal", [150, 90, 0])); }); }
    y += 3; line("Informe formativo generado por LUDEIA. Valoración orientativa; no constituye una calificación oficial.", 8, "italic", [110, 110, 110]);
    doc.save(E.fileBase() + ".pdf"); return doc;
  };

  // ── mazo de cartas, Luz del Faro y rango del Arquitecto del Juego (mismo cálculo que el original)
  P.mazo = function () {
    let top = null, k = 0; const cartas = [];
    (this.sesiones || []).forEach(av => { const st = ls.get("oracle:" + av.id + ":state"), ok = !!(st && (st.fin || (st.intentosPrevios || []).length)); if (ok) { k++; top = av; } cartas.push({ n: av.numSesion, carta: av.carta, ok }); });
    return { luz: top ? top.faro : 0, rango: top ? top.rango : "Aprendiz", total: k, cartas };
  };
  P.htmlMazo = function (base) {
    const m = this.mazo();
    return `<div class="faro-bar"><span>🗼 Luz del Faro</span><div class="bar"><i style="width:${m.luz}%"></i></div><strong>${m.luz} %</strong></div>
      <p class="sub" style="margin:4px 0 8px">Rango: <strong>${esc(m.rango)}</strong> · Mazo Primordial: <strong>${m.total}/15</strong> cartas</p>
      <div class="cartas">${m.cartas.map(c => c.ok ? `<div class="carta ok" title="${esc(c.carta)}" style="background-image:url(${base}/cartas/${c.n}.webp)"><small>${c.n}</small></div>` : `<div class="carta" title="Carta por descubrir"><span>?</span><small>${c.n}</small></div>`).join("")}</div>`;
  };

  // ── progreso en directo (Torre de Control): mismos campos y límites de frecuencia que el original + posición 2.5D normalizada
  P.vivo = function (estado, forzar) {
    const E = this, S = E.S; if (!E.conServidor) return;
    if (estado) E._estado = estado;
    const now = Date.now(), np = E.pos(), posK = Math.round(np[0] * 60) + "," + Math.round(np[1] * 34);
    if (forzar) { if (now - (E._last || 0) < 3000) { clearTimeout(E._p); E._p = setTimeout(() => E.vivo(null, true), 3200); return; } }
    else if (now - (E._last || 0) < 20000 || (posK === E._lastPos && now - (E._last || 0) < 60000)) return;
    E._last = now; E._lastPos = posK;
    const A = E.A, OQ = A.oraculo.preguntas;
    const d = { tipo: "vivo", id: E.PERFIL.id, numSesion: A.numSesion, nombre: S.nombre || E.PERFIL.nombre, grupo: S.grupo || E.PERFIL.grupo, personaje: S.personaje, estado: E._estado || "mapa",
      x: +(np[0] * 34).toFixed(1), y: +(np[1] * 28).toFixed(1), nx: np[0], ny: np[1], motor: "2.5d", nivel: E.nivelId || "",
      zonaActual: S.zonaActual || "", vidas: S.vidas, racha: S.racha || 0, vidasExtra: S.vidasExtra || 0, recorrido: S.recorrido, completadas: E.okCount(), primera: E.firstCount(),
      vidasPerdidas: S.vidasPerdidas, pistas: S.pistas, abierto: E.abierta(),
      zonas: A.zonas.map(z => { const st = E.zs(z.id); return { id: z.id, estado: st.estado, primero: st.primero, intentos: st.intentos, pistas: st.pistas, hist: st.hist.map(h => ({ r: h.recorrido, e: h.eleccion, c: h.correcta })) }; }),
      oraculo: OQ.map(q => ({ id: q.id, r: S.oraculo[q.id] || "" })), valoracion: S.valoracion || null, ts: Date.now() };
    try { fetch(E.ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(d) }).catch(() => {}); } catch (e) {}
  };

  L.Educativo = Educativo; L.esc = esc; L.cap = cap; L.fFecha = fFecha;
})(window.LUDEIA25 = window.LUDEIA25 || {});
