import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

function makeQuadMaterial(uniforms, fragmentShader) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending
  });
}

// ---------------------------------------------------------------- color grade

const COLOR_GRADE_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uTemperature;
uniform float uSaturation;
uniform float uContrast;
uniform float uLift;
uniform float uVignette;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
varying vec2 vUv;
void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  vec3 col = src.rgb;

  col.r *= 1.0 + uTemperature * 0.10;
  col.b *= 1.0 - uTemperature * 0.11;

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uSaturation);

  col = (col - 0.5) * uContrast + 0.5 + uLift;

  luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(1.0), uShadowTint, smoothstep(0.55, 0.08, luma) * 0.55);
  col *= mix(vec3(1.0), uHighlightTint, smoothstep(0.5, 0.95, luma) * 0.45);

  vec2 d = vUv - 0.5;
  col *= clamp(1.0 - dot(d, d) * uVignette * 2.2, 0.0, 1.0);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), src.a);
}
`;

const GRADE_KEYS = [
  { h: 0, temp: -0.35, sat: 0.92, contrast: 1.06, lift: 0.012, vignette: 0.34, shadow: [0.92, 0.98, 1.14], high: [1.04, 1.0, 0.94] },
  { h: 5.5, temp: 0.35, sat: 1.08, contrast: 1.05, lift: 0.006, vignette: 0.3, shadow: [0.96, 0.97, 1.08], high: [1.06, 1.0, 0.94] },
  { h: 8, temp: 0.05, sat: 1.06, contrast: 1.04, lift: 0.004, vignette: 0.26, shadow: [0.98, 1.0, 1.04], high: [1.02, 1.0, 0.98] },
  { h: 12.5, temp: 0.0, sat: 1.08, contrast: 1.05, lift: 0.003, vignette: 0.24, shadow: [0.97, 1.0, 1.05], high: [1.03, 1.0, 0.97] },
  { h: 17.8, temp: 0.5, sat: 1.12, contrast: 1.07, lift: 0.004, vignette: 0.3, shadow: [1.0, 0.96, 1.06], high: [1.08, 1.01, 0.9] },
  { h: 20, temp: -0.1, sat: 1.0, contrast: 1.06, lift: 0.008, vignette: 0.32, shadow: [0.94, 0.96, 1.12], high: [1.04, 1.0, 0.97] },
  { h: 24, temp: -0.35, sat: 0.92, contrast: 1.06, lift: 0.012, vignette: 0.34, shadow: [0.92, 0.98, 1.14], high: [1.04, 1.0, 0.94] }
];

const _shadow = new THREE.Color();
const _high = new THREE.Color();
const _shadowB = new THREE.Color();
const _highB = new THREE.Color();

export class ColorGradePass extends Pass {
  constructor({ atmosphere }) {
    super();
    this.atmosphere = atmosphere;
    this._time = 0;
    this._reduced = false;
    this.uniforms = {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uTemperature: { value: 0 },
      uSaturation: { value: 1 },
      uContrast: { value: 1 },
      uLift: { value: 0 },
      uVignette: { value: 0.26 },
      uShadowTint: { value: new THREE.Color(1, 1, 1) },
      uHighlightTint: { value: new THREE.Color(1, 1, 1) }
    };
    this.material = makeQuadMaterial(this.uniforms, COLOR_GRADE_FRAGMENT);
    this._quad = new FullScreenQuad(this.material);
  }

  setReduced(v) {
    this._reduced = !!v;
  }

  setSize() {}

  _applyTime() {
    const hour = this.atmosphere.hour;
    let a = GRADE_KEYS[0];
    let b = GRADE_KEYS[GRADE_KEYS.length - 1];
    for (let i = 0; i < GRADE_KEYS.length - 1; i++) {
      if (hour >= GRADE_KEYS[i].h && hour <= GRADE_KEYS[i + 1].h) {
        a = GRADE_KEYS[i];
        b = GRADE_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.h - a.h);
    const t = Math.max(0, Math.min(1, (hour - a.h) / span));
    const s = t * t * (3 - 2 * t);
    const lerp = (x, y) => x + (y - x) * s;
    const u = this.uniforms;
    u.uTemperature.value = lerp(a.temp, b.temp);
    u.uSaturation.value = lerp(a.sat, b.sat);
    u.uContrast.value = lerp(a.contrast, b.contrast);
    u.uLift.value = lerp(a.lift, b.lift);
    u.uVignette.value = this._reduced ? 0 : lerp(a.vignette, b.vignette);
    _shadow.setRGB(...a.shadow);
    _shadowB.setRGB(...b.shadow);
    _shadow.lerp(_shadowB, s);
    u.uShadowTint.value.copy(_shadow);
    _high.setRGB(...a.high);
    _highB.setRGB(...b.high);
    _high.lerp(_highB, s);
    u.uHighlightTint.value.copy(_high);
  }

  render(renderer, writeBuffer, readBuffer, deltaTime = 0.016) {
    this._time += Math.min(0.1, Math.max(0, deltaTime || 0));
    this._applyTime();
    this.uniforms.uTime.value = this._time;
    this.uniforms.tDiffuse.value = readBuffer.texture;

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this._quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this._quad.dispose();
  }
}
