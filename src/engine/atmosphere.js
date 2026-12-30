import * as THREE from 'three';

const presets = {
  day: {
    zenith: 0x1174e0, horizon: 0x9ce2ff, cloud: 0xffffff, cloudShadow: 0x8cc2eb, sun: 0xfff3c8,
    direction: [0.46, 0.72, 0.52], fog: 0x9ad8f7, ambient: 0xd9f0ff,
    ground: 0x588a4a, ambientIntensity: 1.55, sunIntensity: 3.1, exposure: 1.04
  },
  golden: {
    zenith: 0x3b4d9a, horizon: 0xffa65e, cloud: 0xffe4c4, cloudShadow: 0xc27aa0, sun: 0xffd07a,
    direction: [0.76, 0.28, -0.58], fog: 0xe3a080, ambient: 0xb5c2f2,
    ground: 0x8c5b48, ambientIntensity: 1.25, sunIntensity: 3.35, exposure: 1.03
  },
  night: {
    zenith: 0x07102c, horizon: 0x203568, cloud: 0x334b7a, cloudShadow: 0x182545, sun: 0xd0e2ff,
    direction: [-0.42, 0.52, -0.74], fog: 0x1d305c, ambient: 0x8ea9ec,
    ground: 0x3b4a68, ambientIntensity: 0.92, sunIntensity: 0.62, exposure: 1.12
  }
};

const vertexShader = `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Céu estilo anime (inspirado em céus azuis vibrantes com nuvens cúmulos volumosas e sombreadas).
const fragmentShader = `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 cloudColor;
uniform vec3 cloudShadow;
uniform vec3 sunColor;
uniform vec3 sunDirection;
uniform float night;
uniform float time;
varying vec3 vDirection;

float hash(vec2 p) {
  // Hash sem sin(): o hash fract(sin(dot))*43758 cria faixas em GPUs D3D/ANGLE.
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = noise(p) * 0.56;
  v += noise(p * 2.07 + vec2(7.3, 11.4)) * 0.28;
  v += noise(p * 4.13 + vec2(-5.2, 3.8)) * 0.16;
  return v;
}

void main() {
  vec3 d = normalize(vDirection);
  float h = clamp(d.y, 0.0, 1.0);

  // Gradiente de céu em três faixas suaves com brilho vibrante no horizonte.
  vec3 skyLow = mix(horizon, zenith, smoothstep(0.0, 0.38, h));
  vec3 color = mix(skyLow, zenith * 0.92, smoothstep(0.35, 0.92, h));
  float hBand = exp(-abs(h - 0.02) * 7.5);
  color = mix(color, mix(horizon, vec3(1.0, 0.98, 0.93), 0.22 * (1.0 - night)), hBand * 0.38);

  // Disco solar/lunar estilizado + halo suave.
  float facing = max(dot(d, normalize(sunDirection)), 0.0);
  color += sunColor * pow(max(facing, 0.0001), 14.0) * mix(0.24, 0.05, night);
  color += sunColor * pow(max(facing, 0.0001), 90.0) * mix(0.45, 0.16, night);
  color = mix(color, sunColor * mix(2.1, 1.05, night), smoothstep(0.9982, 0.9994, facing));

  // Estrelas cintilantes à noite.
  if (night > 0.2 && d.y > 0.04) {
    // Direção horizontal normalizada em vez de atan(): contínua em toda a volta (sem costura em ±PI).
    vec2 hDir = d.xz / max(length(d.xz), 0.001);
    vec2 starGrid = hDir * 29.0 + vec2(asin(clamp(d.y, -1.0, 1.0)) * 29.0, 0.0);
    vec2 cell = floor(starGrid);
    float density = hash(cell);
    vec2 center = vec2(hash(cell + 19.0), hash(cell - 7.0)) * 0.56 + 0.22;
    float point = 1.0 - smoothstep(0.03, 0.095, length(fract(starGrid) - center));
    float twinkle = 0.68 + 0.32 * sin(time * 2.4 + density * 40.0);
    float stars = point * step(0.9, density) * smoothstep(0.04, 0.24, d.y) * night;
    color += vec3(0.68, 0.82, 1.0) * stars * density * twinkle;
  }

  // Nuvens cúmulos grandes em estilo anime (sombra azulada embaixo + topo iluminado).
  if (d.y > 0.01) {
    vec2 proj = d.xz / (d.y + 0.22);
    vec2 drift = vec2(time * 0.018, time * 0.007);

    // Camada alta (nuvens amplas de fundo)
    vec2 p1 = proj * 1.9 + drift * 0.65;
    float c1 = fbm(p1);
    float mask1 = smoothstep(0.48, 0.57, c1) * smoothstep(0.01, 0.13, d.y);
    float shade1 = smoothstep(0.48, 0.69, fbm(p1 + normalize(sunDirection).xz * 0.09 + vec2(0.0, 0.05)));
    vec3 col1 = mix(cloudShadow, cloudColor, mix(0.35, 1.0, shade1));
    color = mix(color, col1, mask1 * 0.82);

    // Camada de horizonte tipo cumulus gigantes (como em Dragon Ball Z!)
    // Usa a direção horizontal normalizada (círculo contínuo) em vez de atan(),
    // que tinha descontinuidade em ±PI e desenhava uma costura vertical no céu.
    vec2 hDir = d.xz / max(length(d.xz), 0.001);
    float billow = fbm(hDir * 3.1 + vec2(time * 0.018, time * 0.007) + vec2(2.4, d.y * 5.2));
    float puffEdge = 0.12 + billow * 0.22;
    float wall = (1.0 - smoothstep(puffEdge - 0.035, puffEdge + 0.015, d.y)) * smoothstep(0.01, 0.08, d.y);
    float puffLit = smoothstep(0.36, 0.64, billow + (d.y - 0.09) * 1.35);
    vec3 wallCol = mix(cloudShadow * 1.05, cloudColor, smoothstep(0.18, 0.82, puffLit));
    color = mix(color, wallCol, wall * 0.72 * (1.0 - night * 0.55));
  }

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const TIME_KEYS = [
  { h: 0, zenith: 0x07102c, horizon: 0x1e3058, cloud: 0x2d4370, cloudShadow: 0x152240, sun: 0xc2d8ff, fog: 0x1d305c, ambient: 0x8ea9ec, ground: 0x3b4a68, ambientI: 0.9, sunI: 0.55, exp: 1.12, night: 1 },
  { h: 5.5, zenith: 0x2c4896, horizon: 0xffa675, cloud: 0xffd7c2, cloudShadow: 0xb884a8, sun: 0xffc688, fog: 0xd19b8a, ambient: 0xc4bce8, ground: 0x6a5b54, ambientI: 1.18, sunI: 1.95, exp: 1.05, night: 0.35 },
  { h: 8, zenith: 0x1b7be0, horizon: 0xade8ff, cloud: 0xffffff, cloudShadow: 0x93c8ee, sun: 0xfff0c2, fog: 0xaae2fa, ambient: 0xdcf1ff, ground: 0x5d8d4c, ambientI: 1.5, sunI: 2.95, exp: 1.04, night: 0 },
  { h: 12.5, zenith: 0x1174e0, horizon: 0x9ce2ff, cloud: 0xffffff, cloudShadow: 0x8cc2eb, sun: 0xfff4cf, fog: 0x9ad8f7, ambient: 0xdcf0ff, ground: 0x588a4a, ambientI: 1.6, sunI: 3.15, exp: 1.04, night: 0 },
  { h: 17.8, zenith: 0x3b4d9a, horizon: 0xffa65e, cloud: 0xffe4c4, cloudShadow: 0xc27aa0, sun: 0xffd07a, fog: 0xe3a080, ambient: 0xb5c2f2, ground: 0x8c5b48, ambientI: 1.25, sunI: 3.3, exp: 1.03, night: 0.1 },
  { h: 20, zenith: 0x162452, horizon: 0x4b4776, cloud: 0x4b4b75, cloudShadow: 0x26294b, sun: 0xd0dcff, fog: 0x333c63, ambient: 0x91a7dc, ground: 0x48506b, ambientI: 1.0, sunI: 0.85, exp: 1.09, night: 0.85 },
  { h: 24, zenith: 0x07102c, horizon: 0x1e3058, cloud: 0x2d4370, cloudShadow: 0x152240, sun: 0xc2d8ff, fog: 0x1d305c, ambient: 0x8ea9ec, ground: 0x3b4a68, ambientI: 0.9, sunI: 0.55, exp: 1.12, night: 1 }
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _biomeTint = new THREE.Color(0xffffff);
function lerpHex(out, a, b, t) {
  _cA.setHex(a);
  _cB.setHex(b);
  out.copy(_cA).lerp(_cB, t);
}

// Céu procedural original sem assets externos.
export function createAtmosphere(scene, camera, renderer, hemisphere, sun) {
  const uniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    cloudColor: { value: new THREE.Color() },
    cloudShadow: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDirection: { value: new THREE.Vector3() },
    night: { value: 0 },
    time: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, side: THREE.BackSide,
    depthWrite: false, fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), material);
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  scene.add(sky);

  let currentHour = 11.5;
  let nightFactor = 0;
  let biomeMix = 0;
  let clock = 0;

  // Ambiente HDRI procedural: PMREM gerado a partir do próprio shader do céu.
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(sky.geometry, material);
  envSky.frustumCulled = false;
  envScene.add(envSky);
  let pmrem = null;
  let envRT = null;
  let envHour = -999;
  let envDirty = true;

  function refreshEnvironment() {
    try {
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      envSky.updateMatrixWorld();
      const next = pmrem.fromScene(envScene, 0, 0.1, 600);
      scene.environment = next.texture;
      scene.environmentIntensity = 0.5 * (1 - nightFactor * 0.45);
      if (envRT) envRT.dispose();
      envRT = next;
      envDirty = false;
      envHour = currentHour;
    } catch {
      envDirty = false;
      envHour = currentHour;
    }
  }

  function applyFogWithBiome() {
    if (biomeMix > 0.001 && scene.fog?.color) {
      scene.fog.color.lerp(_biomeTint, biomeMix * (1 - nightFactor * 0.72));
    }
  }

  function apply(name) {
    const p = Object.hasOwn(presets, name) ? presets[name] : presets.day;
    envDirty = true;
    currentHour = name === 'night' ? 0.5 : name === 'golden' ? 17.8 : 11.5;
    nightFactor = name === 'night' ? 1 : 0;
    uniforms.night.value = nightFactor;
    uniforms.zenith.value.setHex(p.zenith);
    uniforms.horizon.value.setHex(p.horizon);
    uniforms.cloudColor.value.setHex(p.cloud);
    uniforms.cloudShadow.value.setHex(p.cloudShadow);
    uniforms.sunColor.value.setHex(p.sun);
    uniforms.sunDirection.value.set(...p.direction).normalize();
    scene.fog.color.setHex(p.fog);
    applyFogWithBiome();
    hemisphere.color.setHex(p.ambient);
    hemisphere.groundColor.setHex(p.ground);
    hemisphere.intensity = p.ambientIntensity;
    sun.color.setHex(p.sun);
    sun.intensity = p.sunIntensity;
    sun.position.copy(uniforms.sunDirection.value).multiplyScalar(42);
    renderer.toneMappingExposure = p.exposure;
  }

  function setTimeOfDay(hour) {
    const next = ((Number(hour) % 24) + 24) % 24;
    // Saltos grandes (troca de preset) atualizam o ambiente na hora; a deriva
    // lenta do ciclo diário usa um limiar mais espaçado no update().
    const jump = Math.abs(next - currentHour);
    if (jump > 0.05 && jump < 23.9) envDirty = true;
    currentHour = next;
    let a = TIME_KEYS[0], b = TIME_KEYS[TIME_KEYS.length - 1];
    for (let i = 0; i < TIME_KEYS.length - 1; i++) {
      if (currentHour >= TIME_KEYS[i].h && currentHour <= TIME_KEYS[i + 1].h) {
        a = TIME_KEYS[i];
        b = TIME_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.h - a.h);
    const t = Math.max(0, Math.min(1, (currentHour - a.h) / span));
    const smooth = t * t * (3 - 2 * t);
    lerpHex(uniforms.zenith.value, a.zenith, b.zenith, smooth);
    lerpHex(uniforms.horizon.value, a.horizon, b.horizon, smooth);
    lerpHex(uniforms.cloudColor.value, a.cloud, b.cloud, smooth);
    lerpHex(uniforms.cloudShadow.value, a.cloudShadow, b.cloudShadow, smooth);
    lerpHex(uniforms.sunColor.value, a.sun, b.sun, smooth);
    lerpHex(scene.fog.color, a.fog, b.fog, smooth);
    applyFogWithBiome();
    lerpHex(hemisphere.color, a.ambient, b.ambient, smooth);
    lerpHex(hemisphere.groundColor, a.ground, b.ground, smooth);
    sun.color.copy(uniforms.sunColor.value);
    hemisphere.intensity = a.ambientI + (b.ambientI - a.ambientI) * smooth;
    sun.intensity = a.sunI + (b.sunI - a.sunI) * smooth;
    renderer.toneMappingExposure = a.exp + (b.exp - a.exp) * smooth;
    nightFactor = a.night + (b.night - a.night) * smooth;
    uniforms.night.value = nightFactor;

    const dayAngle = ((currentHour - 6) / 12) * Math.PI;
    const isNightArc = currentHour < 6 || currentHour > 18;
    const sx = isNightArc ? -Math.cos((currentHour / 24) * Math.PI * 2) * 0.55 : Math.cos(dayAngle) * 0.78;
    const sy = isNightArc ? 0.52 : Math.max(0.2, Math.sin(dayAngle) * 0.85);
    const sz = isNightArc ? -0.68 : 0.44;
    uniforms.sunDirection.value.set(sx, sy, sz).normalize();
    sun.position.copy(uniforms.sunDirection.value).multiplyScalar(42);
  }

  function setBiomeFog(hex, strength = 0.35) {
    if (typeof hex === 'number') {
      _biomeTint.setHex(hex);
      biomeMix = Math.max(0, Math.min(0.65, strength));
    } else {
      biomeMix = 0;
    }
  }

  apply('day');
  return {
    apply,
    setTimeOfDay,
    setBiomeFog,
    get sky() { return sky; },
    get hour() { return currentHour; },
    get nightFactor() { return nightFactor; },
    get sunDirection() { return uniforms.sunDirection.value; },
    get sunColor() { return uniforms.sunColor.value; },
    update: (dt = 0.016) => {
      clock += Math.min(0.1, Math.max(0, dt));
      uniforms.time.value = clock;
      sky.position.copy(camera.position);
      if (envDirty || Math.abs(currentHour - envHour) > 0.5) refreshEnvironment();
    },
    dispose: () => {
      if (envRT) { envRT.dispose(); envRT = null; }
      if (pmrem) { pmrem.dispose(); pmrem = null; }
      scene.environment = null;
      sky.geometry.dispose();
      material.dispose();
    }
  };
}
