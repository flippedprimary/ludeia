/* LUDEIA 2.5D · Controles: teclado, joystick táctil, tocar para ir, pellizco y rueda. */
(function (L) {
  function Controles(lienzo, cb) {
    this.cb = cb; this.teclas = {}; this.joy = null; this.punteros = new Map(); this.pinch = null;
    const KM = { ArrowUp: "u", KeyW: "u", ArrowDown: "d", KeyS: "d", ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r" };
    window.addEventListener("keydown", e => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (KM[e.code]) { this.teclas[KM[e.code]] = true; e.preventDefault(); this.cb.cancelarRuta && this.cb.cancelarRuta(); }
      else if (["KeyE", "Enter", "Space"].includes(e.code)) { e.preventDefault(); this.cb.interactuar(); }
      else if (e.key === "+" || e.code === "NumpadAdd" || e.code === "Equal") this.cb.zoom(-1.5);
      else if (e.key === "-" || e.code === "NumpadSubtract" || e.code === "Minus") this.cb.zoom(1.5);
      else if (e.code === "F2") { e.preventDefault(); this.cb.depurar(); }
      else if (e.code === "F3") { e.preventDefault(); this.cb.estadisticas(); }
    });
    window.addEventListener("keyup", e => { if (KM[e.code]) this.teclas[KM[e.code]] = false; });
    window.addEventListener("blur", () => { this.teclas = {}; this.joy = null; });
    lienzo.addEventListener("wheel", e => { e.preventDefault(); this.cb.zoom(Math.sign(e.deltaY) * 0.8); }, { passive: false });

    const joyBase = document.getElementById("joy"), joyPomo = document.getElementById("joy-pomo");
    lienzo.addEventListener("pointerdown", e => {
      lienzo.setPointerCapture(e.pointerId);
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), tipo: e.pointerType });
      if (this.punteros.size === 2) {               // pellizco
        const [a, b] = [...this.punteros.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); this.joy = null; joyBase.style.display = "none"; return;
      }
      // joystick: toque en la mitad izquierda inferior de la pantalla
      if (e.pointerType !== "mouse" && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35) {
        this.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
        joyBase.style.display = "block"; joyBase.style.left = e.clientX + "px"; joyBase.style.top = e.clientY + "px"; joyPomo.style.transform = "translate(-50%,-50%)";
        this.cb.cancelarRuta && this.cb.cancelarRuta();
      }
    });
    lienzo.addEventListener("pointermove", e => {
      const p = this.punteros.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      if (this.pinch && this.punteros.size === 2) {
        const [a, b] = [...this.punteros.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        this.cb.zoomFactor(this.pinch / d); this.pinch = d; return;
      }
      if (this.joy && this.joy.id === e.pointerId) {
        let dx = e.clientX - this.joy.x0, dy = e.clientY - this.joy.y0; const R = 56, d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        this.joy.dx = dx / R; this.joy.dy = dy / R; joyPomo.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }
    });
    const fin = e => {
      const p = this.punteros.get(e.pointerId); this.punteros.delete(e.pointerId);
      if (this.punteros.size < 2) this.pinch = null;
      const toque = p && e.type === "pointerup" && performance.now() - p.t0 < 400 && Math.hypot(p.x - p.x0, p.y - p.y0) < 14;
      if (this.joy && this.joy.id === e.pointerId) { this.joy = null; joyBase.style.display = "none"; }
      if (toque) this.cb.tocar(e.clientX, e.clientY);   // un toque corto es un toque aunque empiece en la zona del joystick
    };
    lienzo.addEventListener("pointerup", fin); lienzo.addEventListener("pointercancel", fin);
  }
  // vector de movimiento normalizado (8 direcciones con teclado, analógico con joystick)
  Controles.prototype.vector = function () {
    if (this.joy) { const m = Math.hypot(this.joy.dx, this.joy.dy); return m < 0.15 ? [0, 0] : [this.joy.dx, this.joy.dy]; }
    const t = this.teclas; let x = (t.r ? 1 : 0) - (t.l ? 1 : 0), y = (t.d ? 1 : 0) - (t.u ? 1 : 0);
    const m = Math.hypot(x, y); return m ? [x / m, y / m] : [0, 0];
  };
  L.Controles = Controles;
})(window.LUDEIA25 = window.LUDEIA25 || {});
