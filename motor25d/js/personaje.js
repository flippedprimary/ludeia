/* LUDEIA 2.5D · Personaje ilustrado en 4 direcciones (hoja 3x3: frente, espalda, perfil
   × reposo, paso izquierdo, paso derecho). El perfil izquierdo es el derecho reflejado.
   El motor añade balanceo, inclinación y sombra para que el paso resulte natural. */
(function (L) {
  // opciones: { figura: px de la figura en reposo dentro del fotograma, pie: línea de los pies, escala }
  function Personaje(textura, alturaMundo, opciones) {
    opciones = opciones || {};
    this.cont = new PIXI.Container();
    const fw = textura.width / 3, fh = textura.height / 3;
    this.fr = {};
    ["frente", "espalda", "perfil"].forEach((d, r) => {
      this.fr[d] = [0, 1, 2].map(c => new PIXI.Texture({ source: textura.source, frame: new PIXI.Rectangle(c * fw, r * fh, fw, fh) }));
    });
    this.sombra = new PIXI.Sprite(L.texturaRadial(64, [[0, "rgba(10,8,20,0.55)"], [0.6, "rgba(10,8,20,0.3)"], [1, "rgba(10,8,20,0)"]]));
    this.sombra.anchor.set(.5);
    this.sprite = new PIXI.Sprite(this.fr.frente[0]); this.sprite.anchor.set(.5, (opciones.pie || fh - 14) / fh);
    this.cont.addChild(this.sombra, this.sprite);
    // la figura dibujada mide ~320 px sobre un fotograma de 384: se escala a la altura del nivel
    this.k = alturaMundo * (opciones.escala || 1) / (opciones.figura || fh * 320 / 384);
    this.sprite.scale.set(this.k); const ks = alturaMundo / 320; this.sombra.scale.set(ks * 1.9, ks * 0.7);
    this.dir = "frente"; this.espejo = false; this.fase = 0; this.t = 0;
  }
  Personaje.prototype.actualizar = function (dt, vx, vy, velMax) {
    this.t += dt;
    const v = Math.hypot(vx, vy), mov = v > 4;
    if (mov) {
      if (Math.abs(vy) > Math.abs(vx) * 1.15) this.dir = vy > 0 ? "frente" : "espalda";
      else { this.dir = "perfil"; this.espejo = vx < 0; }
      this.fase += dt * (5 + 5 * v / velMax);      // ciclo de paso según la velocidad
    } else this.fase = 0;
    const ciclo = Math.floor(this.fase) % 4;         // reposo, izq, reposo, der
    const f = mov ? [0, 1, 0, 2][ciclo] : 0;
    this.sprite.texture = this.fr[this.dir][f];
    const bob = mov ? Math.abs(Math.sin(this.fase * Math.PI / 2)) * 5 : Math.sin(this.t * 2.2) * 1.2;
    this.sprite.position.y = -bob;
    this.sprite.scale.x = this.k * (this.espejo && this.dir === "perfil" ? -1 : 1);
    this.sprite.scale.y = this.k * (mov ? 1 : 1 + Math.sin(this.t * 2.2) * 0.008);
    this.sprite.rotation = mov && this.dir === "perfil" ? (this.espejo ? -0.04 : 0.04) : 0;
    this.sombra.alpha = mov ? 0.85 + bob * 0.02 : 1;
  };
  L.Personaje = Personaje;
})(window.LUDEIA25 = window.LUDEIA25 || {});
