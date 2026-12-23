// Materiaux "anime dessine" : aplats a 2 tons, ombres de visage nettes, liseré de contre-jour,
// reflet de cheveux en forme d'anneau, contours d'encre par coque inversee.
// Tout est calcule en espace "gamma" (comme un peintre) : pas de gestion de couleurs Three.
import * as THREE from 'three';

// Eclairage partage par toute la scene (mis a jour a chaque image par la mise en scene).
export const LUM = {
  key: new THREE.Vector3(0.5, 0.6, 0.6).normalize(),   // direction (monde) VERS la lumiere
  keyCol: new THREE.Color(1.0, 0.93, 0.86),
  shadeCol: new THREE.Color(0.58, 0.52, 0.72),          // couleur multipliee dans l'ombre (froide)
  rim: new THREE.Vector3(-0.4, 0.3, -0.85).normalize(),  // contre-jour
  rimCol: new THREE.Color(1.0, 0.62, 0.35),
  rimAmt: 1.0,
  sepia: 0,
};

const VERT_SKIN = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
`;
const VERT_BODY = /* glsl */`
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #ifdef USE_INSTANCING
    transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
    objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
`;

const vertToon = /* glsl */`
${VERT_SKIN}
uniform mat4 uHeadInv;
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vHL; varying vec3 vW;
void main(){
${VERT_BODY}
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vW = wp.xyz;
  vHL = (uHeadInv * wp).xyz;
  vN = normalize(normalMatrix * objectNormal);
  vV = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const fragToon = /* glsl */`
uniform sampler2D map; uniform float hasMap;
uniform vec3 color; uniform float alphaTest; uniform float opacity;
uniform vec3 uKey; uniform vec3 uKeyCol; uniform vec3 uShade; uniform vec3 uRim; uniform vec3 uRimCol; uniform float uRimAmt;
uniform vec3 uKeyHead; uniform vec3 uEmissive; uniform float uKind; uniform float uShift;
uniform float uFringe; uniform float uGlow; uniform vec3 uGlowCol; uniform float uSepia; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vHL; varying vec3 vW;
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec4 tex = hasMap > 0.5 ? texture2D(map, vUv) : vec4(1.0);
  float a = tex.a * opacity;
  if (a < alphaTest) discard;
  vec3 base = tex.rgb * color;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(-vV);
  float ndl = dot(n, uKey);
  float lit = smoothstep(uShift - 0.015, uShift + 0.015, ndl);
  vec3 col;
  if (uKind > 2.5) {
    // yeux : quasi sans ombre, legerement assombris si tout le visage est dans l'ombre
    col = base * mix(vec3(0.85), uKeyCol, 0.6);
  } else {
    if (uKind > 0.5 && uKind < 1.5) {
      // visage : ombre nette facon anime (demi-visage + frange), pas d'ombres "molles" de relief
      float side = -uKeyHead.x * vHL.x;
      float edge = mix(0.05, 0.004, abs(uKeyHead.x)) + 0.004 * sin(vHL.y * 260.0);
      float fl = 1.0 - step(edge, side) * step(0.25, abs(uKeyHead.x));
      // frange : bande d'ombre sous la ligne des cheveux, bord en dents de scie
      float fr = step(uFringe + 0.006 * abs(sin(vHL.x * 95.0)), vHL.y);
      fl *= 1.0 - fr * 0.85;
      // contre-plongee de la lumiere : visage dans l'ombre si la lumiere vient de derriere
      fl *= smoothstep(-0.55, -0.35, uKeyHead.z);
      lit = fl;
    } else if (uKind < 0.5) {
      // ombre portee du menton sur le cou
      float neck = step(vHL.y, -0.055) * step(vHL.y, 0.0) * step(abs(vHL.x), 0.07) * step(-0.07, vHL.z) * step(vHL.y, -0.06 - vHL.z * 0.4);
      lit *= 1.0 - neck;
    }
    col = base * mix(uShade, uKeyCol, lit);
    // liseré de contre-jour, net
    float fres = 1.0 - max(dot(n, v), 0.0);
    float rim = smoothstep(0.58, 0.63, fres) * smoothstep(-0.1, 0.35, dot(n, uRim));
    col += (base * 0.6 + 0.4) * uRimCol * rim * uRimAmt;
    if (uKind > 1.5) {
      // reflet "anneau" des cheveux : bande en zigzag sur la normale en espace vue
      float ny = n.y + 0.07 * sin(vUv.x * 160.0) + 0.04 * sin(vUv.x * 57.0);
      float band = smoothstep(0.30, 0.33, ny) * (1.0 - smoothstep(0.45, 0.48, ny)) * step(0.0, n.z);
      col += band * (0.18 + 0.25 * lit) * mix(vec3(1.0), uKeyCol, 0.5);
    }
  }
  col += uEmissive;
  // lueur (transformation) : remplit vers la couleur de l'aura en gardant les aplats
  col = mix(col, uGlowCol * (0.75 + 0.25 * lit), uGlow);
  if (uSepia > 0.0) {
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(l * 1.08, l * 0.92, l * 0.72), uSepia);
  }
  gl_FragColor = vec4(col, a);
}`;

// Coque inversee : contour d'epaisseur constante a l'ecran (plus fine au loin).
const vertHull = /* glsl */`
${VERT_SKIN}
uniform float uWidth; uniform vec2 uRes;
varying vec2 vUv;
void main(){
${VERT_BODY}
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vec4 p = projectionMatrix * mv;
  vec3 vn = normalize(normalMatrix * objectNormal);
  vec2 dir = (projectionMatrix * vec4(vn, 0.0)).xy;
  float l = length(dir);
  dir = l > 1e-5 ? dir / l : vec2(0.0);
  float w = uWidth * clamp(3.2 / max(p.w, 0.1), 0.35, 1.25);
  p.xy += dir * w / uRes * 2.0 * p.w;
  p.z += 0.0008 * p.w;
  gl_Position = p;
}`;
const fragHull = /* glsl */`
uniform sampler2D map; uniform float hasMap; uniform float alphaTest; uniform vec3 uInk;
varying vec2 vUv;
void main(){
  float a = hasMap > 0.5 ? texture2D(map, vUv).a : 1.0;
  if (a < max(alphaTest, 0.5)) discard;
  gl_FragColor = vec4(uInk, 1.0);
}`;

export const RES = new THREE.Vector2(1080, 1920);
const tmpV = new THREE.Vector3();

export function toonMaterial({ map = null, color = 0xffffff, kind = 0, alphaTest = 0, transparent = false, side = THREE.FrontSide, shift = 0.0, fringe = 0.06 }) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map }, hasMap: { value: map ? 1 : 0 }, color: { value: new THREE.Color(color) },
      alphaTest: { value: alphaTest }, opacity: { value: 1 },
      uKey: { value: new THREE.Vector3() }, uKeyCol: { value: LUM.keyCol }, uShade: { value: LUM.shadeCol },
      uRim: { value: new THREE.Vector3() }, uRimCol: { value: LUM.rimCol }, uRimAmt: { value: 1 },
      uKeyHead: { value: new THREE.Vector3(0, 0, 1) }, uHeadInv: { value: new THREE.Matrix4() },
      uEmissive: { value: new THREE.Color(0, 0, 0) }, uKind: { value: kind }, uShift: { value: shift },
      uFringe: { value: fringe }, uGlow: { value: 0 }, uGlowCol: { value: new THREE.Color(0.8, 0.95, 1) },
      uSepia: { value: 0 }, uTime: { value: 0 },
    },
    vertexShader: vertToon, fragmentShader: fragToon, transparent, side,
  });
  m.userData.toon = true;
  return m;
}

export function hullMaterial(map, alphaTest, width = 3.0) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, hasMap: { value: map ? 1 : 0 }, alphaTest: { value: alphaTest },
      uWidth: { value: width }, uRes: { value: RES }, uInk: { value: new THREE.Color(0.07, 0.04, 0.1) } },
    vertexShader: vertHull, fragmentShader: fragHull, side: THREE.BackSide,
  });
}

// Met a jour les uniformes d'eclairage (en espace vue) de tous les materiaux toon d'une liste.
export function majLumiere(mats, camera, headInv, headWorldQuatInv) {
  const keyV = tmpV.copy(LUM.key).transformDirection(camera.matrixWorldInverse);
  const kx = keyV.x, ky = keyV.y, kz = keyV.z;
  const rimV = new THREE.Vector3().copy(LUM.rim).transformDirection(camera.matrixWorldInverse);
  const keyH = new THREE.Vector3().copy(LUM.key);
  if (headWorldQuatInv) keyH.applyQuaternion(headWorldQuatInv);
  for (const m of mats) {
    const u = m.uniforms;
    u.uKey.value.set(kx, ky, kz);
    u.uRim.value.copy(rimV);
    u.uRimAmt.value = LUM.rimAmt;
    u.uSepia.value = LUM.sepia;
    if (headInv) u.uHeadInv.value.copy(headInv);
    u.uKeyHead.value.copy(keyH);
  }
}
