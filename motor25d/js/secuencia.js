/* LUDEIA 2.5D · Secuencias narrativas tras conseguir la carta (común). Configuración en escena.json:
   "secuenciaFinal": {"tipo": "caida", "faro": [desde, hasta]}. Usa solo recursos existentes: la imagen de la carta,
   la cámara cinemática, las ondas y destellos del motor, los sonidos y el texto de cierre original de la sesión
   (oraculo.cierre). Es solo visual: no modifica el progreso, los senderos abiertos ni la carta. */
(function (L) {
  const css = `
#seq{position:fixed;inset:0;z-index:30;pointer-events:auto;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;color:#f4ecff;font:600 clamp(17px,2.6vw,26px)/1.45 Georgia,serif;padding:24px;background:transparent;transition:background 1.5s}
#seq .nubes{position:absolute;left:-10%;right:-10%;top:-60%;height:80%;background:radial-gradient(ellipse at 30% 80%,#3a3a48ee,transparent 60%),radial-gradient(ellipse at 70% 75%,#2c2c38ee,transparent 55%),radial-gradient(ellipse at 50% 90%,#44445aee,transparent 65%);opacity:0;transition:top 5s ease-in,opacity 3s;-webkit-mask-image:linear-gradient(#000 45%,transparent);mask-image:linear-gradient(#000 45%,transparent)}
#seq .nubes.on{top:-15%;opacity:1}
#seq .carta{width:min(46vw,260px);border-radius:14px;box-shadow:0 0 60px #f2c14e;transform:scale(.6) rotateY(80deg);opacity:0;transition:transform 1.4s cubic-bezier(.2,.9,.3,1.2),opacity 1s}
#seq .carta.on{transform:scale(1) rotateY(0);opacity:1}
#seq .txt{max-width:760px;min-height:3.2em;opacity:0;transition:opacity .9s;text-shadow:0 2px 12px #000}#seq .txt.on{opacity:1}
#seq .faro{width:min(80vw,460px);opacity:0;transition:opacity .8s;margin-top:14px;font:600 16px system-ui}#seq .faro.on{opacity:1}
#seq .bar{height:16px;border-radius:9px;background:#14152b;border:1px solid #6b5fb0;overflow:hidden;margin-top:6px}#seq .bar i{display:block;height:100%;background:linear-gradient(90deg,#f2c14e,#fff1c2)}
#seq .fin{font-size:clamp(22px,3.6vw,34px);color:#fff1c2;letter-spacing:.04em}
#seq button{margin-top:22px;font:600 16px system-ui;padding:12px 20px;border-radius:12px;border:1px solid #f2c14e;background:#f2c14e;color:#222;opacity:0;transition:opacity .8s}#seq button.on{opacity:1}
#seq .flash{position:absolute;inset:0;background:#fff8e0;opacity:0;pointer-events:none;transition:opacity .25s}
#juego canvas{transition:filter 6s ease-in}`;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const frases = s => String(s || "").split(/(?<=[.…!?])\s+/).map(x => x.trim()).filter(Boolean);

  async function caida(cfg, ctx) {
    const { A, juego, base } = ctx, root = document.createElement("div"), canvas = document.querySelector("#juego canvas");
    if (!document.getElementById("seq-css")) { const st = document.createElement("style"); st.id = "seq-css"; st.textContent = css; document.head.appendChild(st); }
    root.id = "seq"; root.innerHTML = `<div class="nubes"></div><div class="flash"></div><img class="carta" alt=""><div class="txt"></div><div class="faro"><span>Luz del Faro</span> <strong class="n"></strong><div class="bar"><i></i></div></div><button>Continuar</button>`;
    document.body.appendChild(root); juego.pausar(true);
    const q = s => root.querySelector(s), txt = q(".txt"), [desde, hasta] = cfg.faro || [A.faro || 0, A.faro || 0];
    const decir = async (t, ms) => { txt.classList.remove("on"); await espera(500); txt.textContent = t; txt.classList.add("on"); await espera(ms); };
    const lineas = frases(A.oraculo && A.oraculo.cierre), ultima = lineas.length && /continuar/i.test(lineas[lineas.length - 1]) ? lineas.pop() : "";
    // 1. presentación de la carta
    root.style.background = "#0b0a18cc";
    if (A.cartaImg) { q(".carta").src = `${base}/${A.cartaImg}`; await espera(80); q(".carta").classList.add("on"); }
    juego.sonido("acierto"); await decir(A.carta || "", 2600);
    // 2. oscurecimiento progresivo y llegada de la Grisalla (cámara hacia el templo)
    q(".carta").classList.remove("on"); txt.classList.remove("on"); await espera(700);
    root.style.background = "transparent"; juego.cine(null, 11, "", 9);
    if (canvas) canvas.style.filter = cfg.filtro || "grayscale(.92) brightness(.5) contrast(1.1)";
    q(".nubes").classList.add("on"); juego.sonido("fallo");
    // 3. narración original del cierre (el destello acompaña al dado de Ludovica)
    for (const l of lineas) {
      if (/faro/i.test(l) && /%/.test(l)) { await decir(l, 200); break; }
      if (/ludovica|dado/i.test(l)) { setTimeout(() => { q(".flash").style.opacity = .85; juego.estallidoEn(); juego.ondaEn(); juego.sonido("apertura"); setTimeout(() => q(".flash").style.opacity = 0, 380); }, 1200); }
      await decir(l, 3600);
    }
    // 4. caída animada de la Luz del Faro
    q(".faro").classList.add("on"); const n = q(".faro .n"), bar = q(".faro i"), t0 = performance.now(), dur = 2600;
    await new Promise(r => { const f = () => { const k = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round(desde + (hasta - desde) * e);
      n.textContent = v + " %"; bar.style.width = v + "%"; k < 1 ? requestAnimationFrame(f) : r(); }; n.textContent = desde + " %"; bar.style.width = desde + "%"; setTimeout(() => requestAnimationFrame(f), 600); });
    await espera(1200);
    // 5. mensaje final
    txt.classList.remove("on"); q(".faro").classList.remove("on"); await espera(600);
    root.style.background = "#07060fdd"; txt.innerHTML = `<span class="fin"></span>`; txt.querySelector(".fin").textContent = ultima || "Continuará…"; txt.classList.add("on");
    await espera(1400); q("button").classList.add("on");
    await new Promise(r => q("button").onclick = r);
    // vuelta al escenario tal como estaba (progreso intacto)
    if (canvas) canvas.style.filter = ""; q(".nubes").classList.remove("on"); root.style.background = "transparent"; txt.classList.remove("on"); q("button").classList.remove("on");
    await espera(900); root.remove(); juego.pausar(false);
  }
  L.secuencia = (cfg, ctx) => (cfg && cfg.tipo === "caida" ? caida(cfg, ctx) : Promise.resolve()).catch(e => { console.error(e); const s = document.getElementById("seq"); if (s) s.remove(); ctx.juego.pausar(false); });
})(window.LUDEIA25 = window.LUDEIA25 || {});
