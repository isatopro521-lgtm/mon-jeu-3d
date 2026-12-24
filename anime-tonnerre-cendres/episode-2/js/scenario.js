// Mise en scene complete de "TONNERRE & CENDRES — Episode 1" : plans, cameras, animations, effets, voix.
// Tout est fonction du temps t (secondes) ; la physique (cheveux, echarpe) est simulee image par image.
import * as THREE from 'three';
import { Decor } from './decor.js';
import { FX3D } from './fx3d.js';
import { FX2D } from './fx2d.js';
import { Piste, POSES, variante, ajoute, melange } from './poses.js';
import { LUM } from './toon.js';
import { EASE, clamp, lerp, smooth, remap, noise1, rng, DEG } from './util.js';
import { PLANS } from './plans.js';
import { VOIX_CUES, DUREE } from './cues.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COUL = { kael: '#2f7dff', kael_enfant: '#2f7dff', vorax: '#9a3cff', mira: '#e2a23a', malvera: '#d8283a', roko: '#8a6a4a', zena: '#c82a5a', ombre: '#5a0a14', narrateur: '#3a3a4a' };
const NOMS = { kael: 'KAËL', kael_enfant: 'KAËL (enfant)', vorax: 'VORAX', mira: 'MIRA', malvera: 'MALVÉRA', roko: 'ROKO', zena: 'ZÉNA', ombre: '???', narrateur: 'NARRATEUR' };
globalThis.FANTOMES = true;

export class Scenario {
  constructor(ctx) { Object.assign(this, ctx); this.duree = DUREE; this.planPrec = -1; }

  async init() {
    this.decor = new Decor(this.scene).init();
    this.fx3 = new FX3D(this.scene).init(); this.fx3.initPlus();
    this.fx2 = new FX2D(this.fx, this.W, this.H);
    try { this.voix = await (await fetch('voix/voix.json')).json(); } catch (e) { this.voix = {}; }
    this.toonAutres = [...this.decor.toon, ...this.fx3.toonMats, this.persos.kael.echarpe.mat];
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const k in this.persos) {
      const p = this.persos[k];
      p.vrm.scene.traverse((o) => { if (o.isMesh) o.layers.enable(2); });
    }
    this.persos.kael.echarpe.mesh.layers.enable(2);
    for (const k in this.persos) this.persos[k].degats(0);
    // positions de repos des os bruts (pour l'etirement des membres)
    this.plans = PLANS;
    this.cues = VOIX_CUES.map((c) => ({ ...c, d: (this.voix[c.id] && this.voix[c.id].duree) || 2.0 }));
    const ecrits = this.cues.filter((c) => !c.pasDeTexte).sort((a, b) => a.t - b.t);
    ecrits.forEach((c, i) => { if (ecrits[i + 1]) c.suivante = ecrits[i + 1].t; });
  }

  // ---------- API utilisee par les plans ----------
  _api(t, lt, plan) {
    const S = this; const api = {
      t, lt, plan, THREE, V, EASE, clamp, lerp, smooth, remap, noise1, rng, DEG, POSES, variante, LUM,
      fx3: S.fx3, fx2: S.fx2, post: S.post.u, camera: S.camera, decor: S.decor, persos: S.persos,
      vues: null, fantomes: [], etirements: [], shake: 0,
      // temps deforme (arrets sur image, ralentis)
      tw: S._warp(lt, plan),
      perso: (nom, piste, opts = {}) => S._perso(nom, piste, api, opts),
      cam: (cles, opts = {}) => S._cam(cles, api, opts),
      secousse: (amp, t0, decroit = 6) => { const d = (opts_t(api, t0)); if (d >= 0) api.shake += amp * Math.exp(-d * decroit); },
    };
    return api;
  }
  _warp(lt, plan) {
    // segments [debut, fin, vitesse] en temps local ; vitesse 0 = arret sur image
    if (!plan.temps) return lt;
    let tw = 0, cur = 0;
    for (const [a, b, r] of plan.temps) {
      if (lt <= a) break;
      tw += Math.min(lt, a) - cur; cur = a;
      const e = Math.min(lt, b); tw += (e - a) * r; cur = e;
      if (lt <= b) return tw;
    }
    return tw + (lt - cur);
  }

  _perso(nom, piste, api, opts) {
    const p = this.persos[nom]; p.root.visible = true;
    let tt = opts.temps !== undefined ? opts.temps : api.tw;
    const cad = opts.cadence || api.plan.cadence || 12;   // 12 = "en deux", 8 = "en trois", 24 = sakuga
    if (api.plan.deux !== false && !opts.continu) tt = Math.floor(tt * cad + 1e-4) / cad;
    const ech = piste.echantillon(tt);
    const pose = ech.pose;
    if (opts.retouche) opts.retouche(pose, tt);
    // respiration / tension
    if (!opts.fige) { ajoute(pose, 'chest', [Math.sin(api.t * 2.2) * 1.5, 0, 0]); }
    p.appliquer(pose);
    const r = ech.racine;
    p.root.position.set(r.pos[0], r.pos[1], r.pos[2]);
    p.root.rotation.set(r.pitch * DEG, r.yaw * DEG, r.roll * DEG, 'YXZ');
    p._sol = opts.sol !== undefined ? opts.sol : r.pos[1] < 0.02 && Math.abs(r.pitch) < 30;
    p._expr = opts.expr || {};
    p._regard = opts.regard || null;
    p._ech = ech;
    p.vrm.humanoid.update(); p.root.updateMatrixWorld(true);   // positions des os a jour pour les effets places dans f()
    return ech;
  }

  _cam(cles, api, opts) {
    if (api.camFixe && !opts.camera) return opts.camera || this.camera;
    // cles : [t, [x,y,z] position, [x,y,z] visee, fov, roulis(deg), ease]
    const lt = opts.temps !== undefined ? opts.temps : api.lt;
    let i = 0; while (i < cles.length - 1 && lt >= cles[i + 1][0]) i++;
    const a = cles[i], b = cles[Math.min(i + 1, cles.length - 1)];
    const f = a === b ? 0 : (EASE[b[5] || 'io'])(clamp((lt - a[0]) / (b[0] - a[0])));
    const P = V(...a[1]).lerp(V(...b[1]), f), L = V(...a[2]).lerp(V(...b[2]), f);
    const fov = lerp(a[3] || 35, b[3] || 35, f), roll = lerp(a[4] || 0, b[4] || 0, f);
    const cam = opts.camera || this.camera;
    cam.position.copy(P); cam.up.set(0, 1, 0); cam.lookAt(L);
    cam.rotateZ(roll * DEG);
    cam.fov = fov; cam.updateProjectionMatrix();
    return cam;
  }

  _ancrer(p) {
    // pieds/genoux poses sur le sol : on mesure le point le plus bas et on remonte/descend la racine
    p.vrm.humanoid.update(); p.root.updateMatrixWorld(true);
    const h = p.vrm.humanoid; let m = 1e9; const v = new THREE.Vector3();
    for (const [os, off] of [['leftFoot', 0.075], ['rightFoot', 0.075], ['leftToes', 0.025], ['rightToes', 0.025], ['leftLowerLeg', 0.06], ['rightLowerLeg', 0.06], ['hips', 0.12]]) {
      const n = h.getRawBoneNode(os); if (!n) continue; n.getWorldPosition(v); m = Math.min(m, v.y - off);
    }
    p.root.position.y -= m;
  }

  _etirer(p, os, k) {
    const n = p.vrm.humanoid.getRawBoneNode(os); if (!n) return;
    n.scale.set(k, 1 + (k - 1) * 0.15, 1 + (k - 1) * 0.15); // VRM0 : les bras sont le long de X
  }

  _expressions(nom, p, t) {
    const e = { ...p._expr };
    // clignement automatique
    if (e.blink === undefined) { const ph = (t + (nom === 'vorax' ? 1.3 : 0)) % 3.7; e.blink = ph < 0.12 ? Math.sin(ph / 0.12 * Math.PI) : 0; }
    // bouche : battements simples facon anime (3 positions, changees toutes les 2 images), seulement pendant la replique
    for (const c of this.cues) {
      const qui = c.perso === 'kael_enfant' ? 'kael' : c.perso;
      if (qui !== nom || c.horsChamp) continue; const d = t - c.t; if (d < 0 || d > c.d) continue;
      const env = this.voix[c.id] && this.voix[c.id].env; if (!env) continue;
      const i = Math.floor(d * 12) * 2; const v = Math.max(env[Math.min(env.length - 1, i)] || 0, env[Math.min(env.length - 1, i + 1)] || 0);
      const ouv = v > 0.55 ? 0.85 : v > 0.22 ? 0.45 : 0;
      e.aa = Math.max(e.aa || 0, ouv); e.oh = Math.max(e.oh || 0, ouv * 0.25);
    }
    p.setExpr(e);
  }

  // ---------- image ----------
  etat(t, dt, dessiner) {
    const { persos, camera, post, fx3, fx2 } = this;
    let pi = this.plans.findIndex((p) => t >= p.t0 && t < p.t1); if (pi < 0) pi = this.plans.length - 1;
    const plan = this.plans[pi]; const lt = t - plan.t0;
    const cut = pi !== this.planPrec; this.planPrec = pi;
    // remise a zero
    for (const k in persos) { const p = persos[k]; p.root.visible = false; p.lueur('hair', 0); p.lueur('iris', 0); p.lueur('skin', 0); p.lueur('cloth', 0); p.lueur('face', 0); p.emissif('iris', 0x000000); p.emissif('hair', 0x000000); p.vent(null, 0); p.forme(0); p.degats(plan.degats?.[k] || 0); p.root.scale.setScalar(1); }
    this.decor.lieu(plan.lieu || 'ville'); this.decor.teinte(1, 1, 1);
    persos.kael.echarpe.visible(true);
    fx3.raz();
    Object.assign(LUM, { rimAmt: 1, sepia: 0 });
    LUM.key.set(-0.45, 0.65, 0.62).normalize(); LUM.keyCol.setRGB(1.0, 0.92, 0.85); LUM.shadeCol.setRGB(0.56, 0.5, 0.72);
    LUM.rim.set(0.15, 0.3, -1).normalize(); LUM.rimCol.setRGB(1.0, 0.6, 0.35);
    const u = post.u;
    Object.assign(u.uImpact, { value: 0 }); u.uInvert.value = 0; u.uFlash.value = 0; u.uFlashCol.value.setRGB(1, 1, 1); u.uSepia.value = 0; u.uChroma.value = 0;
    u.uHeat.value = 0; u.uRadial.value = 0; u.uLeak.value = 0; u.uVig.value = 0.35; u.uTintAmt.value = 0; u.uDark.value = 0; u.uBloom.value = 0.9; u.uSat.value = 1.12; u.uSplit.value = 0; u.uGrain.value = 0.022;
    this.decor.sepia(0); this.decor.solMat.uniforms.uGlowCol.value.setRGB(0, 0, 0);
    this.decor.groupe.visible = true;

    let api = this._api(t, lt, plan);
    api.cut = cut; this.derniereApi = api;
    if (dessiner) fx2.raz();
    plan.f(api);
    if (plan.cadre) {
      // cadrage qui depend de la position des tetes : on pose les personnages, on place la camera,
      // puis on rejoue le plan pour que les effets (auras face camera...) suivent la camera finale
      for (const k in persos) { const p = persos[k]; if (!p.root.visible) continue; if (p._sol) this._ancrer(p); p.vrm.humanoid.update(); p.root.updateMatrixWorld(true); }
      plan.cadre(api); camera.updateMatrixWorld();
      fx3.raz(); this.decor.solMat.uniforms.uGlowCol.value.setRGB(0, 0, 0);
      api = this._api(t, lt, plan); api.cut = cut; api.camFixe = true; this.derniereApi = api;
      plan.f(api);
    }


    // personnages : ancrage au sol, puis plan.apres (cameras/effets qui suivent les os), puis physique
    for (const k in persos) {
      const p = persos[k]; if (!p.root.visible) continue;
      if (p._sol) this._ancrer(p);
      p.vrm.humanoid.update(); p.root.updateMatrixWorld(true);
    }
    if (plan.apres) plan.apres(api);
    const cams = api.vues || [{ camera }];
    for (const v of cams) v.camera.updateMatrixWorld();
    for (const k in persos) {
      const p = persos[k]; if (!p.root.visible) continue;
      if (p._regard) p.regarder(p._regard);
      this._expressions(k, p, t);
      if (cut) { p.vrm.springBoneManager?.reset(); }
      const n = cut ? 6 : 1;
      for (let i = 0; i < n; i++) p.maj(dt, cams[0].camera);
      for (const os of ['rightLowerArm', 'leftLowerArm', 'rightLowerLeg', 'leftLowerLeg', 'rightUpperArm', 'leftUpperArm']) { const n2 = p.vrm.humanoid.getRawBoneNode(os); if (n2) n2.scale.set(1, 1, 1); }
      for (const e of api.etirements) if (e.perso === k) this._etirer(p, e.os, e.k);
      p.root.updateMatrixWorld(true);
    }
    // camera finale (+ tremblement)
    
    if (api.shake > 0) for (const v of cams) {
      const c = v.camera; const s = api.shake;
      c.position.x += noise1(t * 37) * 0.08 * s; c.position.y += noise1(t * 41 + 9) * 0.08 * s;
      c.rotateZ(noise1(t * 29 + 3) * 0.02 * s);
      u.uChroma.value = Math.max(u.uChroma.value, Math.min(1.5, s * 0.4));
    }
    for (const v of cams) v.camera.updateMatrixWorld();
    this.decor.maj(t, cams[0].camera);
    if (persos.kael.root.visible) { const e = persos.kael.echarpe; if (cut) e.init = false; e.maj(cut ? 1 : dt, t); for (let i = 0; cut && i < 10; i++) e.maj(dt, t); }
    else persos.kael.echarpe.visible(false);
    // eclairage des materiaux non-personnages
    for (const m of this.toonAutres) {
      const uu = m.uniforms;
      uu.uKey.value.copy(LUM.key).transformDirection(cams[0].camera.matrixWorldInverse);
      uu.uRim.value.copy(LUM.rim).transformDirection(cams[0].camera.matrixWorldInverse);
      uu.uSepia.value = LUM.sepia; uu.uRimAmt.value = LUM.rimAmt;
    }
    fx3.finir(cams[0].camera);
    if (!dessiner) return;
    if (plan.dessin2D) plan.dessin2D(api);
    this._sousTitres(t, api);
    if (plan.apres2D) plan.apres2D(api);
    // rendu
    this._rendre(api, cams);
  }

  _rendre(api, cams) {
    const { renderer, scene, post } = this;
    post.rendre(scene, cams, api.fond !== undefined ? api.fond : (this.decor.groupe.visible ? this.decor.bg : 0x0b0712));
    // images remanentes : on redessine le personnage a des instants passes, en silhouette lumineuse
    if (api.fantomes.length && globalThis.FANTOMES) {
      const r = renderer; r.setRenderTarget(post.rtColor); r.autoClear = false;
      for (const f of api.fantomes) {
        const p = this.persos[f.perso]; const save = { pos: p.root.position.clone(), rot: p.root.rotation.clone() };
        for (let i = 0; i < f.n; i++) {
              const tt = f.t - (i + 1) * f.pas;
          const ech = f.piste.echantillon(tt);
          p.appliquer(ech.pose); p.root.position.set(...ech.racine.pos); p.root.rotation.set(ech.racine.pitch * DEG, ech.racine.yaw * DEG, ech.racine.roll * DEG, 'YXZ');
          if (ech.racine.pos[1] < 0.02) this._ancrer(p);
          // recule la silhouette derriere le vrai personnage (ne le recouvre jamais)
          const dirc = new THREE.Vector3().subVectors(p.root.position, cams[0].camera.position).normalize();
          p.root.position.addScaledVector(dirc, 0.45);
          p.vrm.humanoid.update(); p.root.updateMatrixWorld(true);
          this.ghostMat.color.set(f.col || 0x66aaff); this.ghostMat.opacity = Math.min(0.16, (f.op || 0.45) * 0.3) * (1 - i / (f.n + 0.5));
          scene.overrideMaterial = this.ghostMat;
          for (const c of cams) { c.camera.layers.set(2); r.render(scene, c.camera); c.camera.layers.set(0); }
          scene.overrideMaterial = null;
        }
        p.root.position.copy(save.pos); p.root.rotation.copy(save.rot);
      }
      // recomposer l'image finale avec les fantomes
      post._pass(post.mFinal, null);
    }
  }

  _sousTitres(t, api) {
    for (const c of this.cues) {
      if (c.pasDeTexte || c.cri) continue;   // le cri est deja ecrit en grand (nom de l'attaque)
      const d = t - c.t; const D = Math.min(c.d + 0.45, (c.suivante ?? 1e9) - c.t - 0.04);
      if (d < -0.05 || d > D) continue;
      const a = clamp(Math.min((d + 0.05) / 0.12, (D - d) / 0.2));
      this.fx2.sousTitre(NOMS[c.perso], c.texte, COUL[c.perso], clamp(d / Math.max(0.6, c.d * 0.8)), a, !!c.pensee);
    }
  }
}
function opts_t(api, t0) { return api.lt - t0; }
