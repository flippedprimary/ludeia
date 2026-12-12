/* LUDEIA 2.5D · Grisalla, luces, niebla, partículas y agua.
   La Grisalla es un filtro propio que desatura y oscurece según un mapa en coordenadas
   del mundo (blanco = gris). Al encender un dado se «borra» su zona del mapa y el color vuelve. */
(function (L) {
  const VERT = `in vec2 aPosition;
out vec2 vTextureCoord; out vec2 vWorldUV;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
uniform vec4 uView; uniform vec2 uMapInv;
void main(void){
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vWorldUV = (p - uView.xy) * uView.z * uMapInv;
  vec2 q = p;
  q.x = q.x * (2.0 / uOutputTexture.x) - 1.0;
  q.y = q.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(q, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}`;
  const FRAG = `in vec2 vTextureCoord; in vec2 vWorldUV;
out vec4 finalColor;
uniform sampler2D uTexture; uniform sampler2D uMask;
uniform float uAmount; uniform float uSat; uniform float uDark; uniform vec3 uTint;
void main(){
  vec4 c = texture(uTexture, vTextureCoord);
  float m = texture(uMask, clamp(vWorldUV, 0.001, 0.999)).r * uAmount;
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 g = mix(vec3(l), c.rgb, uSat) * uDark + uTint * c.a;
  finalColor = vec4(mix(c.rgb, g, m), c.a);
}`;

  function texturaRadial(r, paradas) {
    const cv = document.createElement("canvas"); cv.width = cv.height = r * 2; const g = cv.getContext("2d");
    const gr = g.createRadialGradient(r, r, 0, r, r, r); paradas.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return PIXI.Texture.from(cv);
  }
  function texturaNiebla() {
    const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d");
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 120;
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    return PIXI.Texture.from(cv);
  }

  function Efectos(app, nivel, capas, calidad) {
    this.app = app; this.n = nivel; this.capas = capas; this.q = calidad;
    const gz = nivel.grisalla || {};
    this.gz = gz; this.progreso = 0; this.global = 1; this.globalObjetivo = 1;
    // mapa de la Grisalla: zonas que cubren todo el escenario (grisalla.js)
    this.mapa = new L.MapaGrisalla(nivel); this.mapa.actualizar(0);
    this.texMapa = PIXI.Texture.from(this.mapa.lienzo); this.mapa.textura = this.texMapa;
    this.uni = new PIXI.UniformGroup({
      uView: { value: new Float32Array([0, 0, 1, 0]), type: "vec4<f32>" },
      uMapInv: { value: new Float32Array([1 / nivel.ancho, 1 / nivel.alto]), type: "vec2<f32>" },
      uAmount: { value: 1, type: "f32" }, uSat: { value: gz.saturacion ?? 0.06, type: "f32" },
      uDark: { value: gz.oscuridad ?? 0.62, type: "f32" }, uTint: { value: new Float32Array([0.02, 0.025, 0.05]), type: "vec3<f32>" },
    });
    this.filtro = new PIXI.Filter({
      glProgram: PIXI.GlProgram.from({ vertex: VERT, fragment: FRAG, name: "grisalla" }),
      resources: { grisallaUniforms: this.uni, uMask: this.texMapa.source },
    });
    // grisalla.modo: "gris" (por defecto: empieza desaturado y los aciertos recuperan zonas) | "color" (a todo color, sin filtro)
    this.color = gz.modo === "color"; if (this.color) { this.global = this.globalObjetivo = 0; } else capas.fondo.filters = [this.filtro];

    // luces (mezcla aditiva); cada luz pertenece a la zona del dado más cercano
    this.texLuz = texturaRadial(128, [[0, "rgba(255,255,255,0.9)"], [0.35, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]]);
    this.luces = (nivel.luces || []).map((l, i) => {
      const s = new PIXI.Sprite(this.texLuz); s.anchor.set(.5); s.position.set(l.x, l.y); s.scale.set(l.r / 128); s.tint = l.color || "#ffd27a"; s.blendMode = "add";
      capas.luces.addChild(s);
      return Object.assign({ sprite: s, fase: i * 1.7 }, l);
    });
    // niebla en dos capas (espacio de pantalla, con paralaje)
    const tn = texturaNiebla();
    this.niebla = [0.6, 1].map((k, i) => {
      const t = new PIXI.TilingSprite({ texture: tn, width: app.screen.width, height: app.screen.height });
      t.tint = i ? 0xcfd3e6 : 0xa9aec8; t.alpha = 0; t.tileScale.set(1.6 + i); capas.atmosfera.addChild(t); return { t, k, v: i ? 14 : -9 };
    });
    // viñeta
    this.vineta = new PIXI.Sprite(texturaRadial(256, [[0, "rgba(0,0,0,0)"], [0.62, "rgba(0,0,0,0)"], [1, "rgba(5,6,18,0.75)"]]));
    capas.atmosfera.addChild(this.vineta);
    // partículas (polvo de Grisalla / motas doradas)
    this.texPunto = texturaRadial(16, [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]);
    const cant = (nivel.particulas || []).reduce((s, p) => s + (p.cantidad || 0), 0);
    this.part = Array.from({ length: Math.round(cant * (calidad === "baja" ? .35 : 1)) }, (_, i) => {
      const s = new PIXI.Sprite(this.texPunto); s.anchor.set(.5); capas.efectos.addChild(s); s.blendMode = "add";
      return { s, x: 0, y: 0, vx: 0, vy: 0, vida: 0, fase: i };
    });
    // agua: reflejos animados en elipses definidas por el nivel
    this.agua = (nivel.agua || []).map(a => {
      const brillo = new PIXI.Graphics(); capas.suelo.addChild(brillo); return Object.assign({ g: brillo }, a);
    });
    this.t = 0;
  }

  Efectos.prototype.encender = function (idDado, instantaneo) { if (!this.color && this.gz.recuperar !== false) this.mapa.encender(idDado, instantaneo); };
  Efectos.prototype.ponerProgreso = function (p, completo, encendidos, instantaneo) {
    this.progreso = p; if (this.color) return; if (this.gz.recuperar !== false) this.mapa.umbral(encendidos, instantaneo);
    if (completo) { this.mapa.todo(); this.globalObjetivo = 0; if (instantaneo) this.global = 0; }
  };
  Efectos.prototype.aplicarA = function (obj) { if (!this.color) obj.filters = [this.filtro]; };

  Efectos.prototype.actualizar = function (dt, camara, vistaMundo) {
    this.t += dt; const u = this.uni.uniforms;
    u.uView[0] = camara.offX; u.uView[1] = camara.offY; u.uView[2] = 1 / camara.zoom;
    this.global += (this.globalObjetivo - this.global) * Math.min(1, dt * 0.8);
    u.uAmount = this.global;
    this.mapa.actualizar(dt);   // expansión del color (solo recalcula mientras crece)
    // luces: tenues en zona gris, plenas al recuperarse
    this.luces.forEach(l => {
      const rec = Math.max(this.mapa.en(l.x, l.y), 1 - this.global);
      const pulso = 1 + Math.sin(this.t * 7 + l.fase) * (l.parpadeo || 0) * 0.5 + Math.sin(this.t * 13.3 + l.fase) * (l.parpadeo || 0) * 0.3;
      l.sprite.alpha = (0.07 + 0.5 * rec) * pulso;
    });
    // niebla
    const sw = this.app.screen.width, sh = this.app.screen.height;
    this.niebla.forEach(n => {
      n.t.width = sw; n.t.height = sh;
      n.t.tilePosition.set(-camara.cx * camara.zoom * n.k + this.t * n.v, -camara.cy * camara.zoom * n.k + this.t * n.v * .3);
      n.t.alpha = (this.gz.niebla ?? .5) * this.global * (1 - this.mapa.en(camara.cx, camara.cy) * 0.75) * (n.k === 1 ? .55 : .8);
    });
    this.vineta.width = sw * 1.25; this.vineta.height = sh * 1.35; this.vineta.position.set(-sw * .125, -sh * .175);
    this.vineta.alpha = 0.55 + 0.4 * this.global * (1 - this.mapa.en(camara.cx, camara.cy) * 0.6);
    // partículas: nacen dentro de la vista
    const v = vistaMundo;
    this.part.forEach(p => {
      p.vida -= dt;
      if (p.vida <= 0 || p.x < v.x - 200 || p.x > v.x + v.w + 200 || p.y < v.y - 200 || p.y > v.y + v.h + 200) {
        p.x = v.x + Math.random() * v.w; p.y = v.y + Math.random() * v.h; p.vida = 4 + Math.random() * 6; p.max = p.vida;
        p.vx = (Math.random() - .5) * 18; p.vy = -6 - Math.random() * 14;
        const dorado = Math.random() < Math.max(this.mapa.en(p.x, p.y), 1 - this.global);
        p.s.tint = dorado ? 0xffd27a : 0xc9ccd8; p.tam = dorado ? 0.35 + Math.random() * 0.5 : 0.2 + Math.random() * 0.4;
      }
      p.x += (p.vx + Math.sin(this.t * .9 + p.fase) * 10) * dt; p.y += p.vy * dt;
      const f = p.vida / p.max; p.s.alpha = Math.sin(f * Math.PI) * .55; p.s.scale.set(p.tam); p.s.position.set(p.x, p.y);
    });
    // agua
    this.agua.forEach(a => {
      a.g.clear();
      for (let i = 0; i < 5; i++) {
        const k = (this.t * .25 + i / 5) % 1;
        a.g.ellipse(a.x, a.y, a.rx * (.2 + .8 * k), a.ry * (.2 + .8 * k)).stroke({ width: 5, color: 0xe6f0ff, alpha: (1 - k) * .35 });
      }
    });
  };

  L.Efectos = Efectos;
  L.texturaRadial = texturaRadial;
})(window.LUDEIA25 = window.LUDEIA25 || {});
