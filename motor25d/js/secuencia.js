/* LUDEIA 2.5D · Secuencia final configurable (común a los 15 niveles). Se reproduce una sola vez, al conseguir la carta.
   escena.json → "secuenciaFinal": { "tipo": "despertar" | "caida", ...opciones }  o  { "pasos": [ ... ] } (lista completa a medida).
   Los tipos son listas de pasos predefinidas; las opciones del nivel cambian textos, colores, filtros, cámara y sonidos.
   Pasos: fondo · carta · color (Grisalla → todo color, temporal) · ocultarCarta · camara · filtro · nubes · particulas · destello · sonido · texto · narrativa · faro · rango · mazo · fin · espera.
   Es solo visual: no modifica el progreso, la carta ni los envíos; al terminar el escenario vuelve a su estado. */
(function (L) {
  const css = `
#seq{position:fixed;inset:0;z-index:30;pointer-events:auto;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;color:#f4ecff;font:600 clamp(17px,2.6vw,26px)/1.45 Georgia,serif;padding:24px;background:transparent;transition:background 1.5s;overflow:hidden}
#seq .nubes{position:absolute;left:-10%;right:-10%;top:-60%;height:80%;background:radial-gradient(ellipse at 30% 80%,#3a3a48ee,transparent 60%),radial-gradient(ellipse at 70% 75%,#2c2c38ee,transparent 55%),radial-gradient(ellipse at 50% 90%,#44445aee,transparent 65%);opacity:0;transition:top 5s ease-in,opacity 3s;-webkit-mask-image:linear-gradient(#000 45%,transparent);mask-image:linear-gradient(#000 45%,transparent)}
#seq .nubes.on{top:-15%;opacity:1}
#seq .carta{width:min(52vw,300px);border-radius:14px;box-shadow:0 0 70px var(--brillo,#f2c14e);transform:scale(.6) rotateY(80deg);opacity:0;transition:transform 1.4s cubic-bezier(.2,.9,.3,1.2),opacity 1s,box-shadow 1s}
#seq .carta.on{transform:scale(1) rotateY(0);opacity:1}
#seq .carta.vuela{transform:translateY(40vh) scale(.15);opacity:0;transition:transform 1.1s ease-in,opacity 1.1s ease-in}
#seq .txt{max-width:760px;min-height:3.2em;opacity:0;transition:opacity .9s;text-shadow:0 2px 12px #000}#seq .txt.on{opacity:1}#seq .txt:not(:empty){background:#0b0a1880;border-radius:16px;padding:10px 20px}
#seq .faro,#seq .rango,#seq .mazo{width:min(86vw,480px);opacity:0;transition:opacity .8s;margin-top:14px;font:600 16px system-ui}#seq .on{opacity:1}
#seq .bar{height:16px;border-radius:9px;background:#14152b;border:1px solid #6b5fb0;overflow:hidden;margin-top:6px}#seq .bar i{display:block;height:100%;background:linear-gradient(90deg,#f2c14e,#fff1c2);box-shadow:0 0 14px #f2c14e}
#seq .rango b{display:inline-block;font:700 clamp(20px,3vw,28px) Georgia,serif;color:#fff1c2;text-shadow:0 0 18px #f2c14e;transform:scale(.7);transition:transform .6s cubic-bezier(.2,.9,.3,1.4)}#seq .rango.on b{transform:scale(1)}
#seq .mazo .cs{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;margin-top:8px}#seq .mazo .c{width:30px;height:42px;border-radius:5px;background:#1d1e3a center/cover;border:1px solid #6b5fb0;transition:transform .6s,box-shadow .6s}
#seq .mazo .c.ok{border-color:#f2c14e}#seq .mazo .c.nueva{transform:scale(1.35);box-shadow:0 0 18px #f2c14e}
#seq .fin{font-size:clamp(22px,3.6vw,34px);color:#fff1c2;letter-spacing:.04em}
#seq .anticipo{display:block;font:italic 500 clamp(15px,2.1vw,20px)/1.5 Georgia,serif;color:#d9d0ff;margin-top:12px}
#seq button{margin-top:22px;font:600 16px system-ui;padding:12px 20px;border-radius:12px;border:1px solid #f2c14e;background:#f2c14e;color:#222;opacity:0;transition:opacity .8s}
#seq .flash{position:absolute;inset:0;background:var(--flash,#fff8e0);opacity:0;pointer-events:none;transition:opacity .25s}
#seq .chispa{position:absolute;width:8px;height:8px;border-radius:50%;background:var(--c,#ffe9a8);box-shadow:0 0 12px var(--c,#ffe9a8);pointer-events:none;animation:seqSube var(--d,2.6s) ease-out forwards}
@keyframes seqSube{0%{opacity:0;transform:translateY(0) scale(.4)}15%{opacity:1}100%{opacity:0;transform:translate(var(--x,0),-60vh) scale(1.2)}}
#juego canvas{transition:filter var(--tf,6s) ease-in}`;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const frases = s => String(s || "").split(/(?<=[.…!?])\s+/).map(x => x.trim()).filter(Boolean);

  // ── tipos predefinidos (listas de pasos); cfg = opciones del nivel
  const TIPOS = {
    // primera luz: la carta aparece, el reino despierta y recupera el color, el Faro sube, rango y mazo, cierre y anticipo
    despertar: c => [
      { fondo: "#0b0a18cc" }, { carta: true, brillo: c.brillo, sonido: "final", texto: c.textoCarta, ms: 2800 }, { particulas: 26, color: c.color },
      { ocultarCarta: true }, { fondo: "transparent" }, { camara: c.camara || { vista: 12, dur: 9 } },
      { filtro: c.filtroInicio || "saturate(.15) brightness(.7)", ms: 0 }, { espera: 300 }, { color: true }, { filtro: c.filtro || "saturate(1.45) brightness(1.18)", ms: 4500 },
      { particulas: 40, color: c.color }, { destello: .55 }, { sonido: "apertura" },
      ...(c.textos || []).map(t => ({ texto: t, ms: 3400 })),
      ...(c.textos ? [] : [{ narrativa: "cierre", hasta: "faro" }]),
      { fondo: "#0b0a18c4" }, { faro: c.faro || "auto", sonido: "acierto" }, { rango: true }, { mazo: true },
      { fin: c.fin || "Continuará…", anticipo: c.anticipo },
    ],
    // caída (sesión 9): la Grisalla irrumpe, Ludovica desaparece y la Luz del Faro cae
    caida: c => [
      { fondo: "#0b0a18cc" }, { carta: true, sonido: "acierto", texto: c.textoCarta, ms: 2600 },
      { ocultarCarta: true }, { fondo: "transparent" }, { camara: c.camara || { vista: 11, dur: 9 } },
      { filtro: c.filtro || "grayscale(.92) brightness(.5) contrast(1.1)", ms: 6000 }, { nubes: true }, { sonido: "fallo" },
      ...(c.textos || []).map(t => ({ texto: t, ms: 3600 })),
      ...(c.textos ? [] : [{ narrativa: "cierre", hasta: "faro.*%", destelloSi: "ludovica|dado" }]),
      { faro: c.faro || "auto" }, { espera: 1200 }, { fondo: "#0b0a18c4" }, { mazo: true }, { rango: true },
      { fin: c.fin || "", anticipo: c.anticipo },
    ],
  };

  async function reproducir(cfg, ctx) {
    const { A, juego, base, E } = ctx, canvas = document.querySelector("#juego canvas"), root = document.createElement("div");
    if (!document.getElementById("seq-css")) { const st = document.createElement("style"); st.id = "seq-css"; st.textContent = css; document.head.appendChild(st); }
    root.id = "seq"; root.innerHTML = `<div class="nubes"></div><div class="flash"></div><img class="carta" alt=""><div class="txt"></div>
      <div class="faro"><span>Luz del Faro</span> <strong class="n"></strong><div class="bar"><i></i></div></div><div class="rango"></div><div class="mazo"></div><button>Continuar</button>`;
    document.body.appendChild(root); juego.pausar(true);
    const q = s => root.querySelector(s), txt = q(".txt");
    const decir = async (t, ms) => { txt.classList.remove("on"); await espera(500); txt.textContent = t; txt.classList.add("on"); await espera(ms == null ? 3400 : ms); };
    const destello = v => { q(".flash").style.opacity = v || .8; setTimeout(() => q(".flash").style.opacity = 0, 380); };
    const chispas = (n, color) => { for (let i = 0; i < n; i++) { const s = document.createElement("i"); s.className = "chispa";
      s.style.cssText = `left:${10 + Math.random() * 80}%;top:${55 + Math.random() * 45}%;--x:${(Math.random() - .5) * 30}vw;--d:${2 + Math.random() * 2}s;--c:${color || "#ffe9a8"};animation-delay:${Math.random() * .9}s`;
      root.appendChild(s); setTimeout(() => s.remove(), 5200); } juego.estallidoEn(); juego.ondaEn(); };
    // Luz del Faro antes de esta carta = la de la última carta conseguida en otra sesión
    const faroPrevio = () => { const m = E ? E.sesiones.filter(s => s.numSesion !== A.numSesion && E.mazo().cartas.find(c => c.n === s.numSesion && c.ok)) : []; return m.length ? m[m.length - 1].faro : 0; };
    let colorPrevio = null;
    const pasos = cfg.pasos || (TIPOS[cfg.tipo] || TIPOS.despertar)(cfg);
    for (const p of pasos) {
      if (p.sonido && !p.carta && !p.faro) juego.sonido(p.sonido);
      if (p.fondo) root.style.background = p.fondo;
      if (p.carta) { if (A.cartaImg) { const c = q(".carta"); c.src = `${base}/${A.cartaImg}`; if (p.brillo) c.style.setProperty("--brillo", p.brillo); await espera(80); c.classList.add("on"); }
        juego.sonido(p.sonido || "final"); chispas(18, p.brillo); await decir(p.texto || `¡Has conseguido la ${A.carta || "carta"}!`, p.ms); }
      if (p.ocultarCarta) { q(".carta").classList.remove("on"); txt.classList.remove("on"); await espera(700); }
      if (p.camara) juego.cine(p.camara.foco || null, p.camara.vista || 11, p.camara.titulo || "", p.camara.dur || 9);
      if (p.filtro != null && canvas) { canvas.style.setProperty("--tf", (p.ms == null ? 6000 : p.ms) + "ms"); canvas.style.filter = p.filtro; }
      if (p.color) { const ef = juego._interno.efectos; if (!colorPrevio && !ef.color) colorPrevio = { g: ef.globalObjetivo, R: ef.mapa ? ef.mapa.zonas.map(z => z.Robj) : null }; ef.ponerProgreso(1, true, juego._interno.dados.length); }   // el reino recupera todo su color (solo durante la secuencia)
      if (p.nubes != null) q(".nubes").classList.toggle("on", !!p.nubes);
      if (p.particulas) chispas(p.particulas, p.color);
      if (p.destello) destello(p.destello);
      if (p.texto && !p.carta) { if (p.destelloEn) setTimeout(() => destello(.85), p.destelloEn); await decir(p.texto, p.ms); }
      if (p.narrativa) {
        let ls = frases(p.narrativa === "cierre" ? A.oraculo && A.oraculo.cierre : p.narrativa);
        const corte = p.hasta ? ls.findIndex(l => new RegExp(p.hasta, "i").test(l)) : -1; if (corte >= 0) ls = ls.slice(0, corte);
        ls = ls.filter(l => !/continuar/i.test(l));
        for (const l of ls) { if (p.destelloSi && new RegExp(p.destelloSi, "i").test(l)) setTimeout(() => { destello(.85); juego.estallidoEn(); juego.ondaEn(); juego.sonido("apertura"); }, 1200); await decir(l, p.ms || 3600); }
      }
      if (p.faro) {
        const [desde, hasta] = Array.isArray(p.faro) ? p.faro : [faroPrevio(), A.faro || 0], n = q(".faro .n"), bar = q(".faro i"), t0 = performance.now() + 600, dur = 2600;
        txt.classList.remove("on"); q(".faro").classList.add("on"); n.textContent = desde + " %"; bar.style.width = desde + "%";
        await new Promise(r => { const f = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / dur)), e = 1 - Math.pow(1 - k, 3), v = Math.round(desde + (hasta - desde) * e);
          n.textContent = v + " %"; bar.style.width = v + "%"; k < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
        if (p.sonido) juego.sonido(p.sonido); await espera(900);
      }
      if (p.rango) { const r = q(".rango"); r.innerHTML = `Rango alcanzado<br><b></b>`; r.querySelector("b").textContent = A.rango || (E && E.mazo().rango) || ""; r.classList.add("on"); juego.sonido("acierto"); await espera(p.ms || 1800); }
      if (p.mazo && E) {
        const m = E.mazo(), el = q(".mazo"), c = q(".carta");
        el.innerHTML = `Mazo Primordial: <strong class="t">${Math.max(0, m.total - 1)}</strong>/15<div class="cs">${m.cartas.map(x => `<div class="c${x.ok && x.n !== A.numSesion ? " ok" : ""}" data-n="${x.n}"${x.ok && x.n !== A.numSesion ? ` style="background-image:url(recursos/cartas/${x.n}.webp)"` : ""}></div>`).join("")}</div>`;
        el.classList.add("on"); await espera(500);
        if (A.cartaImg) { c.classList.add("on"); await espera(900); c.classList.add("vuela"); await espera(1000); c.classList.remove("on", "vuela"); }
        const nueva = el.querySelector(`.c[data-n="${A.numSesion}"]`); if (nueva) { nueva.classList.add("ok", "nueva"); nueva.style.backgroundImage = `url(recursos/cartas/${A.numSesion}.webp)`; }
        el.querySelector(".t").textContent = m.total; juego.sonido("acierto"); await espera(p.ms || 1800);
      }
      if (p.espera) await espera(p.espera);
      if (p.fin != null) {
        ["faro", "rango", "mazo"].forEach(k => q("." + k).classList.remove("on")); txt.classList.remove("on"); await espera(600);
        root.style.background = "#07060fdd"; txt.innerHTML = `<span class="fin"></span><span class="anticipo"></span>`;
        txt.querySelector(".fin").textContent = p.fin || "Continuará…"; txt.querySelector(".anticipo").textContent = p.anticipo || ""; txt.classList.add("on");
        await espera(1400); q("button").classList.add("on"); await new Promise(r => q("button").onclick = r);
      }
    }
    // vuelta al escenario tal como estaba (progreso intacto)
    if (colorPrevio) { const ef = juego._interno.efectos; ef.globalObjetivo = colorPrevio.g; if (colorPrevio.R) { ef.mapa.zonas.forEach((z, i) => z.Robj = colorPrevio.R[i]); ef.mapa.sucio = true; } }
    if (canvas) { canvas.style.setProperty("--tf", "1500ms"); canvas.style.filter = ""; }
    q(".nubes").classList.remove("on"); root.style.background = "transparent"; txt.classList.remove("on"); q("button").classList.remove("on");
    await espera(900); root.remove(); juego.pausar(false);
  }
  L.TIPOS_SECUENCIA = TIPOS;
  L.secuencia = (cfg, ctx) => (cfg ? reproducir(cfg, ctx) : Promise.resolve()).catch(e => { console.error(e); const s = document.getElementById("seq"); if (s) s.remove(); ctx.juego.pausar(false); });
})(window.LUDEIA25 = window.LUDEIA25 || {});
