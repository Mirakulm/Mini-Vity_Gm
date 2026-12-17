import * as THREE from 'three';

export interface PastelEnvUniforms {
  uTime: { value: number };
  uMood: { value: number };
  uNoiseTex: { value: THREE.DataTexture };
  uSunDir: { value: THREE.Vector3 };
  uKeyDir: { value: THREE.Vector3 };
  uSkyZenith: { value: THREE.Color };
  uSkyMiddle: { value: THREE.Color };
  uSkyHorizon: { value: THREE.Color };
  uCloudLit: { value: THREE.Color };
  uCloudShade: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uKeyColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uBounceCool: { value: THREE.Color };
  uBounceWarm: { value: THREE.Color };
  uFogDist: { value: number };
  uShadowTex: { value: THREE.Texture | null };
  uShadowMatrix: { value: THREE.Matrix4 };
  uShadowEnabled: { value: number };
  uShadowStep: { value: number };
  uPointLights: { value: THREE.Vector4[] };
  uPointColors: { value: THREE.Vector3[] };
  uHeroFocus: { value: THREE.Vector3 };
  uCutaway: { value: number };
  [uniform: string]: { value: unknown };
}

interface MoodPalette {
  zenith: THREE.Color;
  middle: THREE.Color;
  horizon: THREE.Color;
  cloudLit: THREE.Color;
  cloudShade: THREE.Color;
  sunColor: THREE.Color;
  keyColor: THREE.Color;
  fogColor: THREE.Color;
  bounceCool: THREE.Color;
  bounceWarm: THREE.Color;
  sunDir: THREE.Vector3;
  keyDir: THREE.Vector3;
  fogDist: number;
}

const MORNING_PALETTE: MoodPalette = {
  zenith: new THREE.Color(0x3a99f2),
  middle: new THREE.Color(0x8cd5ff),
  horizon: new THREE.Color(0xfff0db),
  cloudLit: new THREE.Color(0xffffff),
  cloudShade: new THREE.Color(0xb2cef5),
  sunColor: new THREE.Color(0xfff4d2),
  keyColor: new THREE.Color(0xffeec9),
  fogColor: new THREE.Color(0xd5efff),
  bounceCool: new THREE.Color(0x78a2de),
  bounceWarm: new THREE.Color(0xa6e4c4),
  sunDir: new THREE.Vector3(0.42, 0.42, -0.80).normalize(),
  keyDir: new THREE.Vector3(0.55, 0.74, 0.38).normalize(),
  fogDist: 158,
};

const DUSK_PALETTE: MoodPalette = {
  zenith: new THREE.Color(0x3d3b7e),
  middle: new THREE.Color(0xc96fa0),
  horizon: new THREE.Color(0xffbe89),
  cloudLit: new THREE.Color(0xffe0c4),
  cloudShade: new THREE.Color(0x906eb0),
  sunColor: new THREE.Color(0xffc87d),
  keyColor: new THREE.Color(0xffba82),
  fogColor: new THREE.Color(0xf0a89b),
  bounceCool: new THREE.Color(0x8470b8),
  bounceWarm: new THREE.Color(0xdea08e),
  sunDir: new THREE.Vector3(0.48, 0.24, -0.84).normalize(),
  keyDir: new THREE.Vector3(0.58, 0.66, 0.48).normalize(),
  fogDist: 138,
};

export function createPastelEnvUniforms(noiseTex: THREE.DataTexture): PastelEnvUniforms {
  return {
    uTime: { value: 0 },
    uMood: { value: 0 },
    uNoiseTex: { value: noiseTex },
    uSunDir: { value: MORNING_PALETTE.sunDir.clone() },
    uKeyDir: { value: MORNING_PALETTE.keyDir.clone() },
    uSkyZenith: { value: MORNING_PALETTE.zenith.clone() },
    uSkyMiddle: { value: MORNING_PALETTE.middle.clone() },
    uSkyHorizon: { value: MORNING_PALETTE.horizon.clone() },
    uCloudLit: { value: MORNING_PALETTE.cloudLit.clone() },
    uCloudShade: { value: MORNING_PALETTE.cloudShade.clone() },
    uSunColor: { value: MORNING_PALETTE.sunColor.clone() },
    uKeyColor: { value: MORNING_PALETTE.keyColor.clone() },
    uFogColor: { value: MORNING_PALETTE.fogColor.clone() },
    uBounceCool: { value: MORNING_PALETTE.bounceCool.clone() },
    uBounceWarm: { value: MORNING_PALETTE.bounceWarm.clone() },
    uFogDist: { value: MORNING_PALETTE.fogDist },
    uShadowTex: { value: null },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uShadowEnabled: { value: 0 },
    uShadowStep: { value: 1 / 2048 },
    uPointLights: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -1000, 0, 1)) },
    uPointColors: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
    uHeroFocus: { value: new THREE.Vector3(0, 2, -2) },
    uCutaway: { value: 0 },
  };
}

export function updateAtmosphere(env: PastelEnvUniforms, elapsed: number, mood: number): void {
  const m = Math.max(0, Math.min(1, mood));
  env.uTime.value = elapsed;
  env.uMood.value = m;
  env.uSkyZenith.value.lerpColors(MORNING_PALETTE.zenith, DUSK_PALETTE.zenith, m);
  env.uSkyMiddle.value.lerpColors(MORNING_PALETTE.middle, DUSK_PALETTE.middle, m);
  env.uSkyHorizon.value.lerpColors(MORNING_PALETTE.horizon, DUSK_PALETTE.horizon, m);
  env.uCloudLit.value.lerpColors(MORNING_PALETTE.cloudLit, DUSK_PALETTE.cloudLit, m);
  env.uCloudShade.value.lerpColors(MORNING_PALETTE.cloudShade, DUSK_PALETTE.cloudShade, m);
  env.uSunColor.value.lerpColors(MORNING_PALETTE.sunColor, DUSK_PALETTE.sunColor, m);
  env.uKeyColor.value.lerpColors(MORNING_PALETTE.keyColor, DUSK_PALETTE.keyColor, m);
  env.uFogColor.value.lerpColors(MORNING_PALETTE.fogColor, DUSK_PALETTE.fogColor, m);
  env.uBounceCool.value.lerpColors(MORNING_PALETTE.bounceCool, DUSK_PALETTE.bounceCool, m);
  env.uBounceWarm.value.lerpColors(MORNING_PALETTE.bounceWarm, DUSK_PALETTE.bounceWarm, m);
  env.uSunDir.value.lerpVectors(MORNING_PALETTE.sunDir, DUSK_PALETTE.sunDir, m).normalize();
  env.uKeyDir.value.lerpVectors(MORNING_PALETTE.keyDir, DUSK_PALETTE.keyDir, m).normalize();
  env.uFogDist.value = MORNING_PALETTE.fogDist + (DUSK_PALETTE.fogDist - MORNING_PALETTE.fogDist) * m;
}

export const PASTEL_COMMON_GLSL = /* glsl */ `
uniform float uTime, uMood, uFogDist, uShadowEnabled, uShadowStep;
uniform vec3 uSunDir, uKeyDir, uSkyZenith, uSkyMiddle, uSkyHorizon;
uniform vec3 uCloudLit, uCloudShade, uSunColor, uKeyColor, uFogColor, uBounceCool, uBounceWarm;
uniform sampler2D uNoiseTex, uShadowTex;

float sat(float x) { return clamp(x, 0.0, 1.0); }

float hash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise2(vec2 p) {
  return texture2D(uNoiseTex, p / 256.0).r;
}

float fbm2(vec2 p) {
  mat2 r = mat2(1.68, 1.24, -1.24, 1.68);
  return noise2(p) * 0.50
       + noise2(r * p + 7.12) * 0.27
       + noise2(r * r * p - 11.4) * 0.15
       + noise2(r * r * r * p) * 0.08;
}

float sampleSunShadow(vec3 shadowCoord, float ndl) {
  if (uShadowEnabled < 0.5) return 1.0;
  if (any(lessThan(shadowCoord, vec3(0.002))) || any(greaterThan(shadowCoord, vec3(0.998)))) return 1.0;
  float bias = 0.0012 + 0.0014 * (1.0 - max(0.0, ndl));
  float depth = shadowCoord.z - bias;
  vec2 s = vec2(uShadowStep * 1.15);
  float lit = 0.0;
  lit += step(depth, texture2D(uShadowTex, shadowCoord.xy + s).r);
  lit += step(depth, texture2D(uShadowTex, shadowCoord.xy - s).r);
  lit += step(depth, texture2D(uShadowTex, shadowCoord.xy + vec2(-s.x, s.y)).r);
  lit += step(depth, texture2D(uShadowTex, shadowCoord.xy + vec2(s.x, -s.y)).r);
  return lit * 0.25;
}

vec3 applyPastelFog(vec3 col, vec3 worldPos, vec3 ray, float dist) {
  float sunScatter = pow(max(0.0, dot(ray, uSunDir)), 7.0);
  vec3 air = mix(uFogColor, uSkyHorizon, 0.26 + 0.36 * sunScatter);
  float altFactor = exp(-max(0.0, worldPos.y + 1.0) * 0.022);
  float t = max(0.0, dist - 22.0) / uFogDist;
  float f = 1.0 - exp(-t * (0.56 + 0.44 * t) * (0.60 + 0.50 * altFactor));
  vec3 result = mix(col, air, clamp(f, 0.0, 0.74));
  return result + uSunColor * sunScatter * 0.10 * smoothstep(14.0, 72.0, dist);
}
`;

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const SKY_FS = /* glsl */ `
${PASTEL_COMMON_GLSL}
varying vec3 vDir;

vec3 renderStars(vec3 ray, float freq) {
  vec2 p = ray.xz / (abs(ray.y) + 0.48) * freq;
  vec2 cell = floor(p);
  float h = hash2(cell);
  float mag = hash2(cell + 31.7);
  vec2 d = fract(p) - vec2(0.24 + 0.52 * hash2(cell - 4.1), 0.20 + 0.60 * hash2(cell + 9.2));
  float dist = length(d);
  float br = step(0.89, h) * (0.55 + 0.45 * sin(uTime * 1.9 + mag * 90.0));
  float v = (1.0 - smoothstep(0.0, 0.045 + mag * 0.025, dist)) + 0.15 * exp(-dist * 7.5);
  return v * br * mix(vec3(0.55, 0.78, 1.0), vec3(1.0, 0.92, 0.74), mag);
}

void main() {
  vec3 ray = normalize(vDir);
  float h = ray.y;
  float sunDist = length(ray - uSunDir);
  float sunGlow = exp(-sunDist * 2.7);

  vec3 col = mix(uSkyHorizon, uSkyMiddle, pow(smoothstep(-0.08, 0.34, h), 0.72));
  col = mix(col, uSkyZenith, smoothstep(0.14, 0.74, h));
  col += uSunColor * (0.18 * sunGlow + 0.06 * exp(-abs(h - 0.03) * 10.0));

  if (h > 0.02 && uMood > 0.35) {
    float twilightFactor = smoothstep(0.35, 0.95, uMood);
    col += renderStars(ray, 42.0) * smoothstep(0.06, 0.38, h) * twilightFactor * 0.68;
  }

  // Soft painterly RO cumulus & cirrus cloud sea
  float t = uTime * 0.008;
  vec2 cp = ray.xz / (max(0.0, h) + 0.115) * vec2(1.45, 2.05) + vec2(t * 2.2, t * 0.45);
  float lowBank = fbm2(cp * 0.58 + 3.4);
  float midFluff = fbm2(cp * 1.25 + lowBank * 1.4 - vec2(t * 0.9, 0.0));
  float wisp = fbm2(cp * 2.9 + midFluff * 1.7);
  float cloudDensity = lowBank * 0.46 + midFluff * 0.36 + wisp * 0.18;
  float cloudMask = smoothstep(0.47, 0.70, cloudDensity) * smoothstep(0.86, 0.14, h) * smoothstep(-0.04, 0.07, h);

  float selfShadow = smoothstep(0.44, 0.75, cloudDensity + 0.08 * fbm2(cp * 1.3 + uSunDir.xz * 0.65));
  vec3 cloudCol = mix(uCloudShade, uCloudLit, sat(0.28 + 0.68 * selfShadow + 0.15 * h));
  cloudCol += uSunColor * smoothstep(0.48, 0.58, cloudDensity) * smoothstep(0.68, 0.54, cloudDensity) * (0.14 + 0.32 * sunGlow);
  col = mix(col, cloudCol, cloudMask * 0.84);

  // Soft sunny halo & glowing sun disc
  float rad = 0.085;
  float sd = sunDist / rad;
  col += uSunColor * (0.28 * exp(-abs(sd - 1.0) * 1.5) + 0.22 * exp(-abs(sd - 1.0) * 4.5));
  col = mix(col, uSunColor * 1.25 + vec3(0.08, 0.06, 0.02), smoothstep(1.04, 0.92, sd));

  // Blend horizon smoothly below y = 0
  col = mix(col, uSkyHorizon, smoothstep(0.05, -0.08, h) * 0.92);
  col += (hash2(gl_FragCoord.xy) - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export function createPastelSkyDome(env: PastelEnvUniforms): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: env,
    vertexShader: SKY_VS,
    fragmentShader: SKY_FS,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  sky.name = 'PastelSkyDome';
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  return sky;
}
