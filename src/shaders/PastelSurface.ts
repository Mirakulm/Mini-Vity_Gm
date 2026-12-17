import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';
import { WORLD_HALF } from '../world/TerrainHeightmap';

export const KIND_STONE = 0;
export const KIND_WOOD = 1;
export const KIND_GOLD = 2;
export const KIND_CRYSTAL = 3;
export const KIND_SAKURA = 4;
export const KIND_FOLIAGE = 5;
export const KIND_RUNE = 6;

const SHARED_POINT_LIGHTS_GLSL = /* glsl */ `
uniform vec4 uPointLights[4];
uniform vec3 uPointColors[4];
uniform vec3 uHeroFocus;
uniform float uCutaway;

vec3 evalPointLights(vec3 base, vec3 pos, vec3 N) {
  vec3 addLight = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 delta = uPointLights[i].xyz - pos;
    float d2 = dot(delta, delta);
    float falloff = sat(1.0 - d2 * uPointLights[i].w);
    float ndl = 0.32 + 0.68 * sat(dot(N, normalize(delta)));
    addLight += (base * 0.46 + 0.10) * uPointColors[i] * (falloff * falloff) * ndl;
  }
  return addLight;
}

void applyCameraCutaway(vec3 pos, float dist) {
  if (uCutaway < 0.5 || dist > 14.0) return;
  vec3 axis = uHeroFocus - cameraPosition;
  vec3 delta = pos - cameraPosition;
  float denom = max(0.01, dot(axis, axis));
  float t = dot(delta, axis) / denom;
  float rad = length(delta - axis * sat(t)) / max(0.65, 0.50 + 0.72 * t);
  if (t > 0.05 && t < 0.92 && rad < 1.35 && pos.y > uHeroFocus.y - 0.6) {
    float alpha = smoothstep(0.95, 1.35, rad);
    if (hash2(floor(gl_FragCoord.xy)) > alpha) discard;
  }
}
`;

export function createTerrainMaterial(
  env: PastelEnvUniforms,
  groundMap: THREE.CanvasTexture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uGroundMap: { value: groundMap },
      uWorldSpan: { value: WORLD_HALF * 2 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uShadowMatrix;
      uniform float uWorldSpan;
      varying vec3 vPos, vNormal, vShadow;
      varying vec2 vGroundUv;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        float halfSpan = uWorldSpan * 0.5;
        vGroundUv = vec2((wp.x + halfSpan) / uWorldSpan, 1.0 - (wp.z + halfSpan) / uWorldSpan);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      ${SHARED_POINT_LIGHTS_GLSL}
      uniform sampler2D uGroundMap;
      varying vec3 vPos, vNormal, vShadow;
      varying vec2 vGroundUv;

      void main() {
        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);
        vec3 N = normalize(vNormal);

        vec3 base = texture2D(uGroundMap, vGroundUv).rgb;

        // World-space FBM micro-texture for limestone cliff & meadow variation
        float slope = 1.0 - sat(N.y);
        float rockN = fbm2(vPos.xz * 2.4 + vPos.y * vec2(0.7, 0.9));
        float fineN = noise2(vPos.xz * 19.0);
        base *= mix(0.94 + 0.12 * fineN, 0.85 + 0.27 * rockN, smoothstep(0.08, 0.35, slope));

        float diff = dot(N, uKeyDir);
        float ndl = max(0.0, diff);
        float sunLit = sampleSunShadow(vShadow, ndl);

        // Bright healing RO Pastel warm/cool shading without blowing out whites
        float lightBand = sunLit * smoothstep(-0.16, 0.66, diff);
        vec3 coolShadow = mix(uBounceCool * 0.78, uBounceWarm * 0.84, sat(N.y * 0.5 + 0.5));
        vec3 ambient = mix(coolShadow, vec3(0.72, 0.80, 0.92), 0.34);
        vec3 lit = base * mix(ambient, uKeyColor * 0.98, 0.20 + 0.80 * lightBand);

        // Gentle sun specular sheen on smooth stones/meadow slopes
        vec3 halfVec = normalize(uKeyDir - ray);
        float spec = pow(sat(dot(N, halfVec)), 18.0);
        lit += uKeyColor * spec * 0.045 * sunLit;

        lit += evalPointLights(base, vPos, N);
        lit = applyPastelFog(lit, vPos, ray, dist);

        gl_FragColor = vec4(lit, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createSculptMaterial(
  env: PastelEnvUniforms,
  options: { doubleSide?: boolean; cutaway?: boolean; instanced?: boolean } = {},
): THREE.ShaderMaterial {
  const isInstanced = Boolean(options.instanced);
  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uLocalCutaway: { value: options.cutaway ? 1 : 0 },
    },
    side: options.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float kind;
      uniform float uTime;
      uniform mat4 uShadowMatrix;
      varying vec3 vPos, vNormal, vCol, vShadow;
      varying float vKind;

      void main() {
        ${isInstanced ? 'mat4 worldMat = modelMatrix * instanceMatrix;' : 'mat4 worldMat = modelMatrix;'}
        vec4 wp = worldMat * vec4(position, 1.0);
        vKind = kind;
        vCol = color;

        // Gentle GPU wind sway for Sakura & Foliage canopies
        if (kind > 3.5 && kind < 5.5) {
          float sway = 0.72 * sin(uTime * 1.75 + wp.x * 0.55 + wp.z * 0.48)
                     + 0.28 * sin(uTime * 3.1 + wp.y * 0.9 - wp.x * 0.7);
          wp.xyz += vec3(0.085, 0.025, 0.055) * sway;
        }

        vPos = wp.xyz;
        vNormal = normalize(mat3(worldMat) * normal);
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      ${SHARED_POINT_LIGHTS_GLSL}
      uniform float uLocalCutaway;
      varying vec3 vPos, vNormal, vCol, vShadow;
      varying float vKind;

      void main() {
        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);
        vec3 N = normalize(vNormal);
        if (!gl_FrontFacing) N = -N;

        if (uLocalCutaway > 0.5) {
          applyCameraCutaway(vPos, dist);
        }

        float kind = floor(vKind + 0.5);
        float diff = dot(N, uKeyDir);
        float ndl = max(0.0, diff);
        float sunLit = sampleSunShadow(vShadow, ndl);
        float rim = pow(1.0 - sat(-dot(N, ray)), 3.0);
        vec3 base = vCol;
        vec3 lit;

        if (kind == 3.0) {
          // Luminous Azure Resonance Crystal
          float pulse = 0.88 + 0.14 * sin(uTime * 2.8 + vPos.y * 1.6);
          float facet = 0.5 + 0.5 * abs(dot(N, normalize(vec3(0.5, 0.8, 0.3))));
          vec3 coreGlow = mix(base, vec3(0.84, 0.98, 1.0), rim * 0.65 + facet * 0.22);
          lit = coreGlow * (1.08 * pulse) + vec3(0.32, 0.84, 1.0) * rim * 0.50;
        } else if (kind == 6.0) {
          // Glowing Golden / Cyan Rune Ring & Lantern Glass
          float glowPulse = 0.90 + 0.14 * cos(uTime * 2.6 + vPos.x + vPos.z);
          lit = base * (1.14 * glowPulse) + base * rim * 0.30;
        } else {
          // World-space micro-detail for stone & warm wood
          if (kind < 1.5) {
            float grain = fbm2(vPos.xz * 3.8 + vPos.y * vec2(1.4, 2.2));
            base *= 0.90 + 0.20 * grain;
          }

          float lightBand = sunLit * smoothstep(-0.15, 0.65, diff);
          vec3 ambient = mix(uBounceCool * 0.72, uBounceWarm * 0.86, N.y * 0.45 + 0.55);
          vec3 halfVec = normalize(uKeyDir - ray);
          float spec = pow(sat(dot(N, halfVec)), 24.0);

          if (kind == 2.0) {
            // Gold / Brass trim
            float refY = reflect(ray, N).y;
            float sheenBand = pow(sat(1.0 - abs(refY - 0.34)), 6.0);
            lit = base * (0.58 + 0.34 * lightBand + 0.48 * sheenBand) + uKeyColor * spec * 0.58 + base * rim * 0.30;
          } else if (kind == 4.0 || kind == 5.0) {
            // Soft fluffy Sakura blossoms & Spring tree foliage (subsurface translucency)
            float wrap = sat(diff * 0.45 + 0.55);
            vec3 crownLift = mix(base * 0.80, base * 1.10, sat(N.y * 0.55 + 0.45));
            lit = crownLift * mix(ambient * 0.90, uKeyColor * 0.98, wrap * (0.42 + 0.58 * sunLit));
            lit += base * (rim * 0.20 + pow(sat(dot(ray, uKeyDir)), 4.0) * 0.14);
          } else {
            // Stone (0) & Wood (1): crisp sculpted facets without whiteout clipping
            lit = base * mix(ambient * 0.80, uKeyColor * 0.96, 0.20 + 0.80 * lightBand);
            lit += uKeyColor * spec * 0.065 * sunLit;
            lit += mix(uBounceCool, uKeyColor, sat(diff * 0.8 + 0.5)) * rim * 0.09;
          }

          lit += evalPointLights(base, vPos, N);
        }

        lit = applyPastelFog(lit, vPos, ray, dist);
        gl_FragColor = vec4(lit, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createWindGrassMaterial(env: PastelEnvUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...env },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 instanceTint;
      uniform float uTime;
      uniform mat4 uShadowMatrix;
      varying vec3 vPos, vCol, vShadow;
      varying float vTip;

      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float tip = sat(uv.y);
        vTip = tip;
        vCol = instanceTint;

        // Rolling pastoral breeze waves across Southwind Highlands
        float gust = 0.70 * sin(uTime * 2.25 + wp.x * 0.36 + wp.z * 0.28)
                   + 0.30 * cos(uTime * 3.8 - wp.x * 0.65 + wp.z * 0.52);
        wp.x += (0.14 * gust + 0.07) * (tip * tip);
        wp.z += (0.09 * gust + 0.04) * (tip * tip);

        vPos = wp.xyz;
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      ${SHARED_POINT_LIGHTS_GLSL}
      varying vec3 vPos, vCol, vShadow;
      varying float vTip;

      void main() {
        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);

        float sunLit = sampleSunShadow(vShadow, 0.75);
        vec3 rootCol = vCol * 0.78;
        vec3 tipCol = mix(vCol * 1.18, vec3(0.84, 0.96, 0.56), 0.35);
        vec3 base = mix(rootCol, tipCol, vTip);

        vec3 ambient = mix(uBounceCool * 0.85, uBounceWarm, 0.65);
        vec3 lit = base * mix(ambient, uKeyColor * 1.08, 0.40 + 0.60 * sunLit);
        lit += evalPointLights(base, vPos, vec3(0.0, 1.0, 0.0));
        lit = applyPastelFog(lit, vPos, ray, dist);

        gl_FragColor = vec4(lit, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createWildflowerMaterial(env: PastelEnvUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...env },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 instanceTint;
      uniform float uTime;
      uniform mat4 uShadowMatrix;
      varying vec3 vPos, vCol, vShadow;
      varying float vHead;

      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vHead = sat(uv.y);
        vCol = instanceTint;

        float sway = sin(uTime * 2.4 + wp.x * 0.45 + wp.z * 0.38);
        wp.x += 0.08 * sway * vHead;
        wp.z += 0.05 * sway * vHead;

        vPos = wp.xyz;
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      varying vec3 vPos, vCol, vShadow;
      varying float vHead;

      void main() {
        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);
        float sunLit = sampleSunShadow(vShadow, 0.8);
        vec3 col = mix(vec3(0.28, 0.56, 0.25), vCol * 1.12, smoothstep(0.15, 0.55, vHead));
        col *= mix(uBounceWarm * 0.92, uKeyColor * 1.08, 0.48 + 0.52 * sunLit);
        col = applyPastelFog(col, vPos, ray, dist);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}
