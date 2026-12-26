function ludeiaVideoFinal(src,clave,forzar){
  // gran final de LUDEIA: vídeo a pantalla completa al conseguir la última carta (una vez; «forzar» lo repite)
  try{if(!forzar&&localStorage.getItem(clave))return Promise.resolve(false);}catch(e){}
  if(document.getElementById("ludeia-vf"))return Promise.resolve(false);
  return new Promise(function(res){
    var d=document.createElement("div");d.id="ludeia-vf";d.setAttribute("role","dialog");d.setAttribute("aria-label","Gran final de LUDEIA");
    d.style.cssText="position:fixed;inset:0;z-index:2147483000;background:#000;display:flex;align-items:center;justify-content:center";
    var bs="position:absolute;font:600 16px Georgia,serif;color:#fff3d6;background:rgba(20,16,50,.75);border:1px solid #f2c14e;border-radius:10px;padding:10px 18px;cursor:pointer";
    d.innerHTML='<video playsinline preload="auto" style="width:100%;height:100%;object-fit:contain;background:#000"></video>'+
      '<button type="button" id="vf-play" style="'+bs+';display:none;font-size:22px;padding:16px 28px">▶ Ver el gran final</button>'+
      '<button type="button" id="vf-skip" style="'+bs+';top:16px;right:16px">Saltar ⏭</button>';
    document.body.appendChild(d);
    var v=d.querySelector("video"),play=d.querySelector("#vf-play"),hecho=false;
    function cerrar(visto){if(hecho)return;hecho=true;if(visto){try{localStorage.setItem(clave,String(Date.now()));}catch(e){}}try{v.pause();}catch(e){}d.remove();res(visto);}
    v.onended=function(){cerrar(true);};v.onerror=function(){cerrar(false);};
    d.querySelector("#vf-skip").onclick=function(){cerrar(true);};
    function intentar(){var p=v.play();if(p&&p.catch)p.catch(function(){play.style.display="block";});}
    play.onclick=function(){play.style.display="none";v.muted=false;intentar();};
    v.src=src;intentar();
  });
}
/* LUDEIA 2.5D · Partida (común a los 15 niveles): identificación → acceso → personaje → exploración con la capa educativa
   (preguntas con vidas, Sala de la Carta, envío, informe, mazo, progreso en directo y cierre de sesión por el docente).
   El servidor se configura en config.json ({"endpoint": "https://script.google.com/.../exec"}); vacío = sin servidor (PDF). */
(async function () {
  const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), L = LUDEIA25, esc = L.esc, cap = L.cap;
  const cfg0 = await fetch("config.json", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
  const NIVEL = String(q.get("nivel") || (cfg0 && cfg0.nivel) || "01").padStart(2, "0"), BASE = "niveles/" + NIVEL;
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const json = async u => { try { const r = await fetch(u, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  let juego = null, calidad = leer("ludeia25:calidad", "");
  $("s-calidad").value = calidad || "";
  const abrir = id => { $(id).classList.add("ver"); juego && juego.pausar(true); };
  const cerrar = m => { m.classList.remove("ver"); if (!document.querySelector(".modal.ver") && !document.querySelector("#sala.ver")) juego && juego.pausar(false); };
  document.querySelectorAll("[data-cerrar]").forEach(b => b.onclick = () => cerrar(b.closest(".modal")));
  const msg = (t, html, cb) => { $("msg-t").textContent = t; $("msg-b").innerHTML = html; $("msg-ok").onclick = () => { cerrar($("m-msg")); cb && cb(); }; abrir("m-msg"); };
  if (!window.WebGLRenderingContext) { $("carga-txt").textContent = "Este navegador no admite WebGL: se usará el modo clásico."; return; }

  // ── datos: configuración, sesiones (cartas/Faro/rangos), contenido educativo del nivel
  const cfg = cfg0; const [ses, A, lvl] = await Promise.all([json("recursos/sesiones.json"), json(BASE + "/contenido.json"), json(BASE + "/level.json")]);
  if (!A || !A.zonas) { $("carga-txt").textContent = "Este nivel no tiene contenido educativo enlazado."; return; }
  const E = new L.Educativo({ A, endpoint: (cfg && cfg.endpoint) || "", minimo: (lvl && lvl.oraculo && lvl.oraculo.minimo) || 4 });
  E.sesiones = (ses && ses.sesiones) || []; E.nivelId = NIVEL; if (cfg) { E.intervaloCierre = cfg.intervaloCierre; E.esperas = cfg.esperasEnvio; } window.ludeiaEdu = E;
  if (lvl && lvl.vocabulario) Object.assign(E.V, lvl.vocabulario);   // terminología del nivel (escena.json)
  const S = E.S, V = E.V, N = E.N;
  const plur = s => s.replace(/o$/, "os").replace(/a$/, "as");   // «encendido» → «encendidos» (participio en plural)
  const ponVoc = () => { const m = { "voc-sg": V.singular, "voc-pl": V.plural, "voc-Pl": cap(V.plural), "voc-part": plur(V.participio || ""), "voc-art": V.articulo || "el" };
    Object.keys(m).forEach(c => document.querySelectorAll("." + c).forEach(e => e.textContent = m[c])); };
  ponVoc();
  document.title = `LUDEIA · ${A.titulo}`;
  $("hud-nombre").textContent = A.titulo || (lvl && lvl.nombre) || "";   // título de la aventura de la sesión

  // ── 1. identificación y grupo (mismo perfil que el juego original)
  $("carga").style.display = "none";
  $("id-t").textContent = `LUDEIA · ${A.titulo}`; $("id-sub").textContent = A.sesion || "";
  for (let g = 7; g <= 14; g++) { const o = document.createElement("option"); o.textContent = "Grupo " + g; $("id-grupo").appendChild(o); }
  $("id-nombre").value = E.PERFIL.nombre || ""; $("id-grupo").value = E.PERFIL.grupo || "";
  const hechos = E.okCount();
  $("id-info").textContent = S.fin ? "Ya completaste esta sesión: empezarás un nuevo intento (el anterior queda registrado)." : (S.inicio ? `Continuarás tu partida: ${hechos}/${N} ${V.plural} · ${S.vidas} vidas.` : "");
  $("id-narr").innerHTML = (A.narrativa || []).map(p => `<p>${esc(p)}</p>`).join("") + (A.mision ? `<p class="nota"><strong>Misión:</strong> ${esc(A.mision)}</p>` : "");
  $("id-mazo").innerHTML = E.htmlMazo("recursos");
  const volver = () => { try { sessionStorage.setItem("oracle:nav", "1"); } catch (e) {} location.href = "../index.html#menu"; };
  if (q.get("desde") === "portada") { $("id-volver").style.display = "inline"; $("id-volver").onclick = ev => { ev.preventDefault(); volver(); }; }
  // personaje: fila horizontal en la identificación; se puede cambiar cada vez que se entra
  const PJ = (await (await fetch("recursos/personajes.json")).json()).personajes;
  let pjSel = PJ.find(p => p.id === (S.personaje || leer("ludeia25:personaje", "") || E.PERFIL.personaje)) || (q.has("sinintro") ? PJ[0] : null);
  const pintaPj = () => $("id-pjs").querySelectorAll("button").forEach(b => b.setAttribute("aria-checked", !!pjSel && b.dataset.id === pjSel.id));
  $("id-pjs").innerHTML = PJ.map(p => `<button type="button" class="pj" role="radio" data-id="${p.id}"><i style="background-image:url(${p.archivo})"></i>${p.nombre}</button>`).join("");
  $("id-pjs").querySelectorAll("button").forEach(b => b.onclick = () => { pjSel = PJ.find(p => p.id === b.dataset.id); pintaPj(); });
  pintaPj();
  $("m-id").classList.add("ver");
  await new Promise(r => { $("id-ok").onclick = () => {
    if (!pjSel) { $("id-info").textContent = "Elige a tu personaje."; return; }
    const n = $("id-nombre").value.trim(), g = $("id-grupo").value;
    if (n.length < 3) { $("id-info").textContent = "Escribe tu nombre y apellidos para comenzar."; return $("id-nombre").focus(); }
    if (!g) { $("id-info").textContent = "Selecciona tu grupo."; return $("id-grupo").focus(); }
    $("m-id").classList.remove("ver"); r({ n, g });
  }; }).then(({ n, g }) => E.nombreGrupo = [n, g]);

  // ── 2. acceso (sesión abierta / código)
  async function pasarPuerta(aviso) {
    for (;;) {
      const r = await E.comprobarAcceso(); if (r.ok) { $("m-gate").classList.remove("ver"); return; }
      $("g-t").textContent = r.codigo ? "Código de acceso" : "Sesión cerrada"; $("g-msg").textContent = aviso || r.msg; aviso = null; $("g-status").textContent = "";
      $("g-cod").style.display = r.codigo ? "block" : "none"; $("m-gate").classList.add("ver");
      await new Promise(res => {
        $("g-reint").onclick = res;
        $("g-go").onclick = async () => { const c = $("g-input").value.trim(); if (!c) return; $("g-status").textContent = "Comprobando…"; if (await E.enviarCodigo(c)) res(); else $("g-status").textContent = "Código incorrecto o sesión cerrada."; };
      });
    }
  }
  await pasarPuerta();
  E.entrar(E.nombreGrupo[0], E.nombreGrupo[1]);

  // ── 3. personaje
  let elegido = pjSel;
  if (!elegido) {
    $("pjs").innerHTML = PJ.map(p => `<button class="pj" data-id="${p.id}"><i style="background-image:url(${p.archivo})"></i>${p.nombre}</button>`).join("");
    $("m-pj").classList.add("ver");
    elegido = await new Promise(r => $("pjs").querySelectorAll("button").forEach(b => b.onclick = () => r(PJ.find(p => p.id === b.dataset.id))));
    $("m-pj").classList.remove("ver");
  }
  S.personaje = elegido.id; E.PERFIL.personaje = elegido.id; escribir("ludeia25:personaje", elegido.id); escribir("oracle:perfil", E.PERFIL); E.save();
  $("carga").style.display = "flex";

  // ── 4. escenario
  const guardar = () => juego && E.guardarMotor(juego.estado());
  const hud = () => { $("hud-dados").textContent = E.okCount() + "/" + N; $("hud-vidas").textContent = "❤".repeat(Math.max(0, S.vidas)) + "♡".repeat(Math.max(0, 3 - S.vidas)); };
  try {
    juego = await L.crear({
      contenedor: $("juego"), nivel: BASE, personaje: elegido, calidad: calidad || undefined, estado: E.estadoMotor(),
      eventos: {
        carga: p => { $("barra").firstElementChild.style.width = (p * 100).toFixed(0) + "%"; },
        interactuar: id => abrirReto(id),
        oraculo: () => entrarSala(),
        abierta: () => abrir("m-abierta"),
        victoria: () => guardar(),
        descubrir: () => guardar(),
        objeto: info => msg(info.titulo || "", (Array.isArray(info.texto) ? info.texto : [info.texto || ""]).map(p => `<p>${esc(p)}</p>`).join("")),
      },
    });
  } catch (e) { console.error(e); $("carga-txt").textContent = "No se ha podido cargar el escenario: " + e.message; return; }
  window.juego = juego; E.juego = juego; E.pos = () => juego.posicionNormalizada();
  // solo en vistas previas (config.json «probarSecuencia»: true): botón 🎬 que reproduce la secuencia final del nivel; es solo visual, no toca el progreso ni envía nada
  if (cfg && cfg.probarSecuencia && lvl && lvl.secuenciaFinal) { const b = document.createElement("button"); b.id = "b-secuencia"; b.textContent = "🎬"; b.title = b.ariaLabel = "Ver la secuencia final";
    b.onclick = () => { if (document.getElementById("seq")) return; juego.pausar(true); L.secuencia(lvl.secuenciaFinal, { A, juego, base: BASE, nivel: lvl, E }).then(() => juego.pausar(false)); }; $("hud-der").prepend(b); }
  hud(); $("carga").style.display = "none";
  if (!S.m25 && !q.has("sinintro")) abrir("m-ayuda");
  E.vivo("mapa", true);
  if (S.fin) entrarSala();   // ya entregada en esta sesión (p. ej. recarga): muestra el final

  // ── preguntas: lógica del original (orden barajado, pista sin perder vida, vidas, rachas)
  let abiertoEn = 0;
  function abrirReto(id, fb) {
    const z = A.zonas.find(x => x.id === id); if (!z) return;
    const st = E.zs(id); S.zonaActual = id; E.save();
    $("reto-vidas").textContent = `Vidas: ${"❤".repeat(Math.max(0, S.vidas))} · ${cap(V.plural)}: ${E.okCount()}/${N} · recorrido ${S.recorrido}`;
    $("reto-t").textContent = `${cap(V.singular)} ${id.slice(1)} · ${z.saber || z.nombre}`; $("reto-p").textContent = z.pregunta;
    $("reto-f").innerHTML = fb || ""; $("reto-pista").style.display = "none";
    const done = st.estado === "ok";
    $("reto-o").innerHTML = ""; st.orden.forEach((oi, k) => { const b = document.createElement("button"); b.textContent = String.fromCharCode(65 + k) + ") " + z.opciones[oi]; b.dataset.oi = oi;
      if (done) { b.disabled = true; if (oi === z.correcta) b.classList.add("bien"); } else b.onclick = () => responder(z, oi, b); $("reto-o").appendChild(b); });
    if (done && !fb) $("reto-f").innerHTML = `<div class="fb ok"><strong>${cap(V.singular)} ${V.participio}.</strong> ${esc(z.explicacion)}</div>`;
    $("b-pista").style.display = done ? "none" : "";
    $("b-pista").onclick = () => { st.pistas++; S.pistas++; E.save(); $("reto-pista").style.display = "block"; $("reto-pista").innerHTML = "<strong>Pista:</strong> " + esc(z.pista); };
    abiertoEn = performance.now(); abrir("m-reto"); E.vivo("pregunta", true);
  }
  function responder(z, oi, b) {
    if (performance.now() - abiertoEn < 450) return;   // el toque que abre el reto no pulsa una respuesta
    const r = E.responder(z, oi); hud();
    if (r.ok) {
      b.classList.add("bien"); $("reto-o").querySelectorAll("button").forEach(x => x.disabled = true); $("b-pista").style.display = "none";
      $("reto-f").innerHTML = `<div class="fb ok"><strong>${r.primero ? "¡Correcto a la primera!" : "¡Correcto!"}</strong> ${esc(z.explicacion)}</div>` + (r.extra ? `<div class="fb ok"><strong>¡Dos aciertos seguidos a la primera! +1 vida.</strong></div>` : "");
      setTimeout(() => { cerrar($("m-reto")); juego.encenderDado(z.id); guardar(); hud(); }, r.extra ? 2200 : 1400);
      return;
    }
    juego.sonido("fallo");
    if (r.primerFallo) return abrirReto(z.id, `<div class="fb bad"><strong>No es correcto.</strong> Esta vez no pierdes vida: lee la pista y vuelve a intentarlo (las opciones han cambiado de orden).</div>`), ($("reto-pista").style.display = "block", $("reto-pista").innerHTML = "<strong>Pista:</strong> " + esc(z.pista));
    const fb = `<div class="fb bad"><strong>No es correcto.</strong> Pierdes una vida. ${S.vidas > 0 ? "Vuelve a intentarlo: las opciones han cambiado de orden." : ""}</div>`;
    if (r.sinVidas) { b.classList.add("mal"); $("reto-f").innerHTML = fb; $("reto-o").querySelectorAll("button").forEach(x => x.disabled = true);
      setTimeout(() => { cerrar($("m-reto")); msg("Te has quedado sin vidas", `<p>Vuelves al punto de partida con 3 vidas y las opciones en otro orden. Los ${V.plural} que ya has ${V.participio} se mantienen y tus respuestas quedan registradas.</p>`, () => { E.nuevoRecorrido(); juego.alInicio(); hud(); guardar(); }); }, 1300); return; }
    abrirReto(z.id, fb);
  }

  // ── Sala de la Carta (actividad competencial real) y final: carta, Faro, rango, envío, informe
  function entrarSala() {
    if (!S.fin && !S.oEntrada) { S.oEntrada = Date.now(); E.save(); }
    juego.pausar(true); E.vivo(S.fin ? "fin" : "oraculo", true);
    L.sala.abrir(A, { base: BASE, S, guardar: () => { E.save(); E.vivo("oraculo"); }, alCerrar: () => { juego.pausar(false); E.vivo("mapa", true); },
      alEntregar: () => { E._recienEntregada = true; E.save(); }, final: pintarFinal });
  }
  function estadoEnvio(t) { E._ultimo = t; const e = document.getElementById("f-estado"); if (e) e.textContent = t; }
  function iniciarEnvio() { if (E._envio || S.enviado) return; E._envio = true; E.enviar(estadoEnvio); }
  function pintarFinal(raiz, f) {
    // secuencia narrativa especial del nivel (escena.json «secuenciaFinal»), una vez por entrega; no toca el progreso
    // solo al conseguir la carta por primera vez (entrega hecha ahora, sin carta previa); nunca al recuperar una partida guardada ni en un nuevo intento
    const claveSeq = "ludeia25:secuencia:" + A.id;
    if (lvl && lvl.secuenciaFinal && E._recienEntregada && !leer(claveSeq, null) && !(S.intentosPrevios || []).length) {
      E._recienEntregada = false; escribir(claveSeq, S.fin); S.secuenciaVista = S.fin; E.save(); iniciarEnvio(); raiz.classList.remove("ver");
      L.secuencia(lvl.secuenciaFinal, { A, juego, base: BASE, nivel: lvl, E }).then(() => entrarSala()); return;
    }
    E._recienEntregada = false;
    const m = E.mazo(), p = E.payload();
    raiz.innerHTML = `<div class="card"><div class="et">SALA DE LA CARTA</div><h2>${esc(A.oraculo.tituloFinal || "¡Misión cumplida!")}</h2>
      ${A.carta ? `<div style="text-align:center">${A.cartaImg ? `<img class="cartabig" src="${BASE}/${A.cartaImg}" alt="${esc(A.carta)}">` : ""}Has ganado la <strong>${esc(A.carta)}</strong><br><span class="sub">Luz del Faro: ${A.faro} % · Rango: ${esc(A.rango || "")}</span></div>` : ""}
      <p>${esc(A.oraculo.cierre || "")}</p>
      <p>${cap(V.plural)}: <strong>${E.okCount()}/${N}</strong> · a la primera: <strong>${E.firstCount()}</strong> · vidas perdidas: ${S.vidasPerdidas} · pistas: ${S.pistas} · tiempo: ${p.minutos} min</p>
      <p class="sub" id="f-estado"></p>
      <div class="fila"><button class="b prim" id="f-pdf">Descargar informe PDF</button><button class="b" id="f-reenv">Reenviar resultados</button><button class="b" id="f-rev">Revisar mis respuestas</button><button class="b" id="f-salir">Volver al escenario</button>${q.get("desde") === "portada" ? '<button class="b" id="f-portada">Volver a las sesiones</button>' : ""}</div>
      <div id="f-val"></div><h3>Tu Mazo Primordial</h3>${E.htmlMazo("recursos")}</div>`;
    const st = estadoEnvio; if (E._ultimo) st(E._ultimo);
    if (A.numSesion === 15) {   // la última carta del Mazo Primordial: gran final en vídeo (automático una vez)
      const vfSrc = "../final/ludeia_final.mp4", vfClave = "ludeia:videoFinal:" + A.id;
      const fila = raiz.querySelector(".fila"); if (fila) fila.insertAdjacentHTML("beforeend", '<button class="b" id="f-vfinal">▶ Ver de nuevo el gran final</button>');
      const bv = raiz.querySelector("#f-vfinal"); if (bv) bv.onclick = () => ludeiaVideoFinal(vfSrc, vfClave, true);
      ludeiaVideoFinal(vfSrc, vfClave, false);
    }
    raiz.querySelector("#f-val").innerHTML = S.valoracion ? `<h3>La valoración del Faro</h3><div class="glob">${esc(S.valoracion.global)}</div>` : "";
    raiz.querySelector("#f-pdf").onclick = () => { try { E.pdf(); st("Informe PDF descargado."); } catch (e) { st("No se ha podido generar el PDF."); } };
    raiz.querySelector("#f-reenv").onclick = () => { S.enviado = false; E._envio = true; E.enviar(st, 0); };
    raiz.querySelector("#f-rev").onclick = f.revisar; if (raiz.querySelector("#f-portada")) raiz.querySelector("#f-portada").onclick = volver; raiz.querySelector("#f-salir").onclick = f.cerrar;
    E.vivo("fin", true); if (S.enviado) st("✓ Tu trabajo ya está en la Torre de Control. Puedes descargar tu informe en PDF."); else iniciarEnvio();
  }

  // ── controles de la interfaz
  $("b-mas").onclick = () => juego.zoom(-1); $("b-menos").onclick = () => juego.zoom(1);
  $("b-ayuda").onclick = () => abrir("m-ayuda");
  $("b-mazo").onclick = () => msg("Tu Mazo Primordial", E.htmlMazo("recursos"));
  const pintaSonido = () => $("b-sonido").style.opacity = leer("ludeia25:mudo", 0) ? .45 : 1; pintaSonido();
  $("b-sonido").onclick = () => { escribir("ludeia25:mudo", leer("ludeia25:mudo", 0) ? 0 : 1); pintaSonido(); };
  $("b-reiniciar").textContent = "Cambiar de personaje";
  $("b-reiniciar").onclick = () => { guardar(); location.reload(); };   // al volver a entrar, la fila de personajes permite elegir otro (se conserva el progreso)
  $("s-calidad").onchange = e => { escribir("ludeia25:calidad", e.target.value); location.reload(); };
  setInterval(guardar, 5000); addEventListener("pagehide", guardar);
  // progreso en directo (mismos intervalos que el original)
  setInterval(() => E.vivo(document.querySelector("#sala.ver") ? (S.fin ? "fin" : "oraculo") : document.querySelector("#m-reto.ver") ? "pregunta" : "mapa"), 5000 + Math.floor(Math.random() * 3000));
  // si el docente cierra la sesión mientras se juega: bloqueo con el progreso guardado
  setInterval(async () => {
    if (!E.conServidor) return; const r = await E.comprobarAcceso(); if (r.ok) return;
    guardar(); juego.pausar(true); document.querySelectorAll(".modal.ver").forEach(m => m.classList.remove("ver"));
    await pasarPuerta("Tu docente ha cerrado este reino. Tu progreso queda guardado en este navegador: podrás continuar cuando vuelva a abrirse."); juego.pausar(false);
  }, (E.intervaloCierre || 90000) * (1 + Math.random() * 0.33));
})();
