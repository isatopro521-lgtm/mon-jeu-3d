// Post-traitement : traits d'encre interieurs (profondeur + normales), halo lumineux (bloom),
// etalonnage des couleurs, grain papier, vignette, sepia (flash-back) et "impact frames" noir & blanc.
import * as THREE from 'three';

const quadVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const brightFrag = /* glsl */`
uniform sampler2D tColor; uniform float uThresh; varying vec2 vUv;
void main(){ vec3 c = texture2D(tColor, vUv).rgb; float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThresh, uThresh + 0.25, l), 1.0); }`;

const blurFrag = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 s = texture2D(tSrc, vUv).rgb * 0.2270270270;
  s += texture2D(tSrc, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(tSrc, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(tSrc, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  s += texture2D(tSrc, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(s, 1.0);
}`;

const finalFrag = /* glsl */`
uniform sampler2D tColor; uniform sampler2D tNormal; uniform sampler2D tDepth; uniform sampler2D tBloom; uniform sampler2D tBloom2;
uniform vec2 uRes; uniform float uNear; uniform float uFar;
uniform vec3 uInk; uniform float uLine; uniform float uBloom; uniform float uSat; uniform float uSepia;
uniform float uImpact; uniform float uInvert; uniform float uFlash; uniform vec3 uFlashCol; uniform float uGrain; uniform float uTime;
uniform float uVig; uniform float uChroma; uniform vec3 uTint; uniform float uTintAmt; uniform float uDark; uniform float uSplit;
uniform float uHeat; uniform vec2 uHeatC; uniform float uHeatR; uniform float uRadial; uniform vec2 uRadialC; uniform float uLeak; uniform vec3 uLeakCol;
varying vec2 vUv;
float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
void main(){
  vec2 px = 1.0 / uRes;
  vec2 uv = vUv;
  vec3 col;
  // distorsion de chaleur autour d'une aura
  if (uHeat > 0.0) {
    vec2 dq = (uv - uHeatC) * vec2(1.0, 1.777);
    float fall = 1.0 - smoothstep(uHeatR * 0.5, uHeatR, length(dq));
    uv += (vec2(vnoise(uv * vec2(30.0, 50.0) + vec2(0.0, -uTime * 4.0)), vnoise(uv * vec2(50.0, 30.0) + vec2(uTime * 3.0, 0.0))) - 0.5) * 0.012 * uHeat * fall;
  }
  if (uRadial > 0.0) {   // flou radial des zooms rapides
    vec3 acc = vec3(0.0); for (int i = 0; i < 8; i++) { float f = float(i) / 7.0; acc += texture2D(tColor, mix(uv, uRadialC, f * uRadial * 0.12)).rgb; }
    col = acc / 8.0;
  } else if (uChroma > 0.0) {
    vec2 d = (uv - 0.5) * uChroma * 0.012;
    col = vec3(texture2D(tColor, uv + d).r, texture2D(tColor, uv).g, texture2D(tColor, uv - d).b);
  } else col = texture2D(tColor, uv).rgb;

  // --- traits interieurs ---
  float edge = 0.0;
  if (uLine > 0.0) {
    vec4 n0 = texture2D(tNormal, uv);
    float d0 = lin(texture2D(tDepth, uv).r);
    float o = uLine;
    vec2 offs[4]; offs[0] = vec2(o, 0.0); offs[1] = vec2(-o, 0.0); offs[2] = vec2(0.0, o); offs[3] = vec2(0.0, -o);
    for (int i = 0; i < 4; i++) {
      vec2 q = uv + offs[i] * px;
      vec4 n1 = texture2D(tNormal, q);
      float d1 = lin(texture2D(tDepth, q).r);
      float nd = (n0.a > 0.5 && n1.a > 0.5) ? (1.0 - dot(n0.rgb * 2.0 - 1.0, n1.rgb * 2.0 - 1.0)) : 0.0;
      float dd = abs(d1 - d0) / min(d0, d1);
      float e = max(smoothstep(0.35, 0.6, nd), smoothstep(0.035, 0.06, dd) * step(0.5, max(n0.a, n1.a)));
      edge = max(edge, e);
    }
  }
  col = mix(col, uInk, edge * 0.92);

  // --- halo ---
  vec3 bl = texture2D(tBloom, uv).rgb + texture2D(tBloom2, uv).rgb * 0.8;
  col += bl * uBloom;

  // --- etalonnage ---
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  col = mix(col, col * uTint, uTintAmt);
  if (uSepia > 0.0) {
    float s = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 sep = vec3(s * 1.1 + 0.04, s * 0.93 + 0.02, s * 0.7);
    sep *= 0.85 + 0.25 * vnoise(uv * vec2(3.0, 5.0) + uTime * 0.3);
    col = mix(col, sep, uSepia);
  }
  // vignette
  vec2 c = uv - 0.5; c.x *= 0.75;
  col *= 1.0 - uVig * smoothstep(0.25, 0.75, length(c));
  col *= 1.0 - uDark;

  // --- impact frame : noir & blanc a fort contraste (+ inversion) ---
  if (uImpact > 0.0) {
    float s = dot(col, vec3(0.299, 0.587, 0.114));
    float th = 0.42 + 0.08 * (vnoise(uv * 220.0) - 0.5);
    float bw = step(th, s);
    bw = max(bw, edge > 0.5 ? 0.0 : 0.0);
    if (edge > 0.5) bw = 0.0;
    vec3 imp = vec3(bw);
    if (uInvert > 0.5) imp = 1.0 - imp;
    imp = mix(imp, imp * vec3(1.0, 0.92, 0.95), 0.2);
    col = mix(col, imp, uImpact);
  }
  col = mix(col, uFlashCol, uFlash);
  if (uLeak > 0.0) { float lk = smoothstep(0.9, 0.0, length((uv - vec2(1.05, 0.95)) * vec2(0.8, 1.2))); col += uLeakCol * lk * uLeak; }

  // --- grain papier ---
  float g = h21(floor(uv * uRes / 1.5) + floor(uTime * 12.0) * 17.0) - 0.5;
  float fib = vnoise(uv * vec2(900.0, 60.0)) * 0.5 + vnoise(uv * vec2(70.0, 1100.0)) * 0.5;
  col += g * uGrain + (fib - 0.5) * uGrain * 0.8;
  if (uSplit > 0.0 && abs(uv.y - 0.5) < 3.0 * px.y) col = vec3(0.02);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class Post {
  constructor(renderer, w, h) {
    this.r = renderer; this.w = w; this.h = h;
    const dt = () => { const d = new THREE.DepthTexture(w, h); d.type = THREE.UnsignedIntType; return d; };
    this.rtColor = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: dt() });
    this.rtNormal = new THREE.WebGLRenderTarget(w, h, { depthTexture: dt() });
    const bw = Math.round(w / 4), bh = Math.round(h / 4); const hf = { type: THREE.HalfFloatType };
    this.rtB1 = new THREE.WebGLRenderTarget(bw, bh, hf); this.rtB2 = new THREE.WebGLRenderTarget(bw, bh, hf);
    const cw = Math.round(w / 12), ch = Math.round(h / 12);
    this.rtC1 = new THREE.WebGLRenderTarget(cw, ch, hf); this.rtC2 = new THREE.WebGLRenderTarget(cw, ch, hf);
    this.quadScene = new THREE.Scene(); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    this.mBright = new THREE.ShaderMaterial({ uniforms: { tColor: { value: null }, uThresh: { value: 1.0 } }, vertexShader: quadVert, fragmentShader: brightFrag, depthTest: false, depthWrite: false });
    this.mBlur = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: quadVert, fragmentShader: blurFrag, depthTest: false, depthWrite: false });
    this.mFinal = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.rtColor.texture }, tNormal: { value: this.rtNormal.texture }, tDepth: { value: this.rtNormal.depthTexture },
        tBloom: { value: this.rtB1.texture }, tBloom2: { value: this.rtC1.texture },
        uRes: { value: new THREE.Vector2(w, h) }, uNear: { value: 0.1 }, uFar: { value: 400 },
        uInk: { value: new THREE.Color(0.07, 0.04, 0.1) }, uLine: { value: 1.2 * w / 1080 }, uBloom: { value: 0.9 }, uSat: { value: 1.12 },
        uSepia: { value: 0 }, uImpact: { value: 0 }, uInvert: { value: 0 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) },
        uGrain: { value: 0.025 }, uTime: { value: 0 }, uVig: { value: 0.35 }, uChroma: { value: 0 },
        uTint: { value: new THREE.Color(1, 1, 1) }, uTintAmt: { value: 0 }, uDark: { value: 0 }, uSplit: { value: 0 },
        uHeat: { value: 0 }, uHeatC: { value: new THREE.Vector2(0.5, 0.5) }, uHeatR: { value: 0.4 }, uRadial: { value: 0 }, uRadialC: { value: new THREE.Vector2(0.5, 0.5) }, uLeak: { value: 0 }, uLeakCol: { value: new THREE.Color(1, 0.6, 0.3) },
      },
      vertexShader: quadVert, fragmentShader: finalFrag, depthTest: false, depthWrite: false,
    });
    this.normalMat = new THREE.MeshNormalMaterial();
    this.u = this.mFinal.uniforms;
  }

  _pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quadScene, this.quadCam); }

  // vues : [{camera, viewport:[x,y,w,h] en fraction}] — plusieurs vues = ecran partage
  rendre(scene, vues, bg) {
    const r = this.r;
    for (const [rt, normal] of [[this.rtColor, false], [this.rtNormal, true]]) {
      r.setRenderTarget(rt);
      r.setClearColor(normal ? 0x000000 : bg, normal ? 0 : 1);
      r.setScissorTest(false); r.clear();
      for (const v of vues) {
        const [x, y, w, h] = v.viewport || [0, 0, 1, 1];
        rt.viewport.set(x * this.w, y * this.h, w * this.w, h * this.h);
        rt.scissor.set(x * this.w, y * this.h, w * this.w, h * this.h);
        rt.scissorTest = vues.length > 1;
        r.setRenderTarget(rt);
        if (normal) {
          v.camera.layers.set(1);
          scene.overrideMaterial = this.normalMat;
          const bgv = scene.background; scene.background = null;
          r.render(scene, v.camera);
          scene.overrideMaterial = null; scene.background = bgv;
          v.camera.layers.set(0);
        } else {
          r.render(scene, v.camera);
        }
      }
      rt.viewport.set(0, 0, this.w, this.h); rt.scissor.set(0, 0, this.w, this.h); rt.scissorTest = false;
    }
    const cam = vues[0].camera; this.u.uNear.value = cam.near; this.u.uFar.value = cam.far;
    // halo
    this.mBright.uniforms.tColor.value = this.rtColor.texture; this._pass(this.mBright, this.rtB1);
    const bw = this.rtB1.width, bh = this.rtB1.height;
    for (let i = 0; i < 2; i++) {
      this.mBlur.uniforms.tSrc.value = this.rtB1.texture; this.mBlur.uniforms.uDir.value.set((1 + i) / bw, 0); this._pass(this.mBlur, this.rtB2);
      this.mBlur.uniforms.tSrc.value = this.rtB2.texture; this.mBlur.uniforms.uDir.value.set(0, (1 + i) / bh); this._pass(this.mBlur, this.rtB1);
    }
    this.mBlur.uniforms.tSrc.value = this.rtB1.texture; this.mBlur.uniforms.uDir.value.set(0, 0); this._pass(this.mBlur, this.rtC1);
    const cw = this.rtC1.width, ch = this.rtC1.height;
    for (let i = 0; i < 2; i++) {
      this.mBlur.uniforms.tSrc.value = this.rtC1.texture; this.mBlur.uniforms.uDir.value.set((1.5 + i) / cw, 0); this._pass(this.mBlur, this.rtC2);
      this.mBlur.uniforms.tSrc.value = this.rtC2.texture; this.mBlur.uniforms.uDir.value.set(0, (1.5 + i) / ch); this._pass(this.mBlur, this.rtC1);
    }
    this._pass(this.mFinal, null);
  }
}
