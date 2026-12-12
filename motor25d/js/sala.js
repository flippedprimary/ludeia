/* LUDEIA 2.5D · Sala de la Carta (común a los 15 niveles).
   Reutiliza la actividad competencial del juego original (contenido.oraculo de fuente/contenido/sesionNN.json):
   caso, preguntas con orientación, guardado automático, entrega con la misma valoración orientativa
   (criterios / errores / extensión) y la carta del nivel. Prototipo: no envía nada al servidor. */
(function (L) {
  const css = `
#sala{position:fixed;inset:0;z-index:20;display:none;overflow:auto;background:radial-gradient(ellipse at top,#2a2350ee,#0b0c1df5);color:#eef;font:15px/1.5 system-ui,sans-serif;padding:max(16px,env(safe-area-inset-top)) 12px 24px}
#sala.ver{display:block}#sala .card{max-width:760px;margin:0 auto;background:#171a33;border:1px solid #f2c14e55;border-radius:16px;padding:18px 18px 22px;box-shadow:0 10px 40px #000a}
#sala .et{letter-spacing:.18em;font-size:12px;color:#f2c14e}#sala h2{font:600 clamp(20px,3.4vw,28px) Georgia,serif;color:#fff1c2;margin:.2em 0 .4em}
#sala h3{margin:1em 0 .3em;color:#fff1c2}#sala .sub{opacity:.8}#sala .hint{background:#ffffff0d;border-left:3px solid #f2c14e;padding:8px 10px;border-radius:6px}
#sala details{margin:10px 0;background:#ffffff08;border-radius:8px;padding:6px 10px}#sala .steps{display:flex;gap:6px;margin:12px 0 4px;flex-wrap:wrap}
#sala .steps button{width:34px;height:34px;border-radius:50%;border:1px solid #f2c14e88;background:#0000;color:#fff;font-weight:700}
#sala .steps button.done{background:#3cbf7a55}#sala .steps button.cur{background:#f2c14e;color:#222}
#sala textarea{width:100%;min-height:150px;box-sizing:border-box;border-radius:10px;border:1px solid #f2c14e66;background:#0d0f22;color:#fff;padding:10px;font:inherit}
#sala .fila{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#sala button.b{padding:10px 14px;border-radius:10px;border:1px solid #f2c14e88;background:#252a52;color:#fff;font-weight:600}
#sala button.b.prim{background:#f2c14e;color:#222}#sala button.b:disabled{opacity:.4}
#sala .cartabig{display:block;max-width:220px;width:60%;margin:8px auto;border-radius:12px;box-shadow:0 0 30px #f2c14e88}
#sala .glob{background:#ffffff0d;padding:10px;border-radius:8px;margin:6px 0}#sala .vq ul{margin:.3em 0 .8em;padding-left:1.1em}
#sala li.p{color:#9fe8b8}#sala li.e{color:#ff9a9a}#sala li.m{color:#ffd88a}`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  // valoración idéntica a la del juego original
  function valorarPregunta(q, ans) {
    const a = norm(ans), words = (ans || "").trim().split(/\s+/).filter(Boolean).length, r = { pos: [], mej: [], err: [] };
    if (!words) { r.mej.push("No has respondido a esta pregunta."); return r; }
    (q.criterios || []).forEach(c => { const hits = c.g.filter(grp => grp.some(k => a.includes(norm(k)))).length; (hits >= c.min ? r.pos : r.mej).push(hits >= c.min ? c.pos : c.mej); });
    (q.errores || []).forEach(e => { if (e.si.some(k => a.includes(norm(k))) && !e.no.some(k => a.includes(norm(k)))) r.err.push(e.msg); });
    if (words < 15) r.mej.push("Tu respuesta es muy breve: desarrolla más tu argumentación.");
    else if (words >= 60) r.pos.push("Desarrollas la respuesta con detalle.");
    return r;
  }
  function valorar(OQ, resp) {
    const det = OQ.map(q => Object.assign({ id: q.id, titulo: q.titulo }, valorarPregunta(q, resp[q.id])));
    const p = det.reduce((s, d) => s + d.pos.length, 0), m = det.reduce((s, d) => s + d.mej.length + d.err.length, 0), ratio = p / Math.max(1, p + m);
    const global = ratio >= .75 ? "Trabajo sólido: tu propuesta recoge la mayoría de los elementos clave. Revisa los detalles señalados para pulirla." :
      ratio >= .45 ? "Vas por buen camino: tu propuesta tiene una base adecuada, pero conviene completar los aspectos señalados como mejorables." :
        "Tu propuesta necesita más desarrollo: revisa las orientaciones de cada pregunta y completa los elementos que faltan.";
    return { global, detalle: det, positivos: p, mejoras: m };
  }
  const htmlValoracion = v => `<h3>La valoración del Faro</h3><div class="glob">${esc(v.global)}</div>` + v.detalle.map((d, i) => `<div class="vq"><strong>${i + 1}. ${esc(d.titulo)}</strong><ul>${d.pos.map(x => `<li class="p">✔ ${esc(x)}</li>`).join("")}${d.err.map(x => `<li class="e">✖ ${esc(x)}</li>`).join("")}${d.mej.map(x => `<li class="m">➜ ${esc(x)}</li>`).join("")}</ul></div>`).join("") + `<p class="sub">Valoración orientativa y automática. Tu docente revisará tu trabajo.</p>`;

  let raiz = null;
  // abrir(contenido, { base, clave, alCerrar, alEntregar })
  function abrir(C, op) {
    const O = C && C.oraculo; if (!O) return false;
    if (!raiz) { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); raiz = document.createElement("div"); raiz.id = "sala"; raiz.setAttribute("role", "dialog"); document.body.appendChild(raiz); }
    // estado compartido con la capa educativa (mismo formato que el juego original: S.oraculo, S.oIdx, S.fin, S.valoracion)
    const OQ = O.preguntas || [], S = op.S, guardar = op.guardar || (() => {});
    S.oraculo = S.oraculo || {}; S.resp = S.oraculo; if (S.idx == null) S.idx = S.oIdx || 0;
    const _g = guardar; const guardarIdx = () => { S.oIdx = S.idx; _g(); };
    const cerrar = () => { raiz.classList.remove("ver"); op.alCerrar && op.alCerrar(); };
    const final = () => {
      if (op.final) { op.final(raiz, { cerrar, revisar: () => { S.verRespuestas = true; pintar(); } }); return; }
      raiz.innerHTML = `<div class="card"><div class="et">SALA DE LA CARTA</div><h2>${esc(O.tituloFinal || "¡Misión cumplida!")}</h2>
        ${C.carta ? `<div style="text-align:center">${C.cartaImg ? `<img class="cartabig" src="${op.base}/${C.cartaImg}" alt="${esc(C.carta)}">` : ""}Has ganado la <strong>${esc(C.carta)}</strong>${C.faro != null ? `<br><span class="sub">Luz del Faro: ${C.faro} % · Rango: ${esc(C.rango || "")}</span>` : ""}</div>` : ""}
        <p>${esc(O.cierre || "")}</p>${htmlValoracion(S.valoracion)}
        <div class="fila"><button class="b" id="s-rev">Revisar mis respuestas</button><button class="b prim" id="s-salir">Volver al escenario</button></div></div>`;
      raiz.querySelector("#s-salir").onclick = cerrar; raiz.querySelector("#s-rev").onclick = () => { S.verRespuestas = true; pintar(); };
    };
    const pintar = () => {
      if (S.fin && !S.verRespuestas) return final();
      const i = Math.min(S.idx || 0, OQ.length - 1), q = OQ[i], hechas = OQ.filter(x => (S.resp[x.id] || "").trim()).length;
      raiz.innerHTML = `<div class="card"><div class="et">SALA DE LA CARTA</div><h2>${esc(O.titulo)}</h2><p class="sub">${esc(O.intro)}</p>
        ${C.preguntaGuia ? `<p class="hint"><strong>Pregunta guía de la sesión:</strong> ${esc(C.preguntaGuia)}</p>` : ""}
        <details open><summary><strong>El caso</strong></summary>${(O.caso || []).map(p => `<p>${esc(p)}</p>`).join("")}</details>
        <div class="steps">${OQ.map((x, k) => `<button data-k="${k}" title="${esc(x.titulo)}" class="${(S.resp[x.id] || "").trim() ? "done" : ""} ${k === i ? "cur" : ""}">${k + 1}</button>`).join("")}</div>
        <h3>${i + 1}. ${esc(q.titulo)}</h3><label for="s-ans">${esc(q.texto)}</label>
        ${q.orientacion ? `<div class="hint" style="margin:6px 0 10px"><strong>Orientación:</strong> ${esc(q.orientacion)}</div>` : ""}
        <textarea id="s-ans"></textarea><div class="sub" id="s-guard">Respondidas: ${hechas}/${OQ.length} · se guarda automáticamente</div>
        <div class="fila"><button class="b" id="s-ant" ${i === 0 ? "disabled" : ""}>Anterior</button><button class="b" id="s-sig" ${i === OQ.length - 1 ? "disabled" : ""}>Siguiente</button>
        <button class="b prim" id="s-ent">${S.fin ? "Ver mi carta" : "Entregar y ganar la carta"}</button><button class="b" id="s-volver">Volver al escenario</button></div></div>`;
      const ta = raiz.querySelector("#s-ans"); ta.value = S.resp[q.id] || "";
      ta.oninput = () => { S.resp[q.id] = ta.value; guardar(); raiz.querySelector("#s-guard").textContent = `Respondidas: ${OQ.filter(x => (S.resp[x.id] || "").trim()).length}/${OQ.length} · guardado`; };
      raiz.querySelectorAll(".steps button").forEach(b => b.onclick = () => { S.idx = +b.dataset.k; guardarIdx(); pintar(); });
      raiz.querySelector("#s-ant").onclick = () => { S.idx = i - 1; guardarIdx(); pintar(); };
      raiz.querySelector("#s-sig").onclick = () => { S.idx = i + 1; guardarIdx(); pintar(); };
      raiz.querySelector("#s-volver").onclick = cerrar;
      raiz.querySelector("#s-ent").onclick = () => {
        if (S.fin) { S.verRespuestas = false; return pintar(); }
        const vac = OQ.filter(x => !(S.resp[x.id] || "").trim()).length;
        if (vac && !window.confirm(`Te faltan ${vac} preguntas por responder. ¿Quieres entregar igualmente?`)) return;
        S.valoracion = valorar(OQ, S.resp); S.fin = Date.now(); S.verRespuestas = false; guardar(); op.alEntregar && op.alEntregar(S); final();
      };
      raiz.scrollTop = 0;
    };
    pintar(); raiz.classList.add("ver"); return true;
  }
  L.sala = { abrir, valorar };
})(window.LUDEIA25 = window.LUDEIA25 || {});
