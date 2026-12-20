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

        // Rich RO-style warm sun vs cool ambient shadow contrast (eliminates chalky flat wash)
        float lightBand = sunLit * smoothstep(-0.18, 0.58, diff);
        vec3 coolShadow = mix(uBounceCool * 0.62, uBounceWarm * 0.72, sat(N.y * 0.5 + 0.5));
        vec3 ambient = mix(coolShadow, vec3(0.46, 0.56, 0.74), 0.18 - 0.10 * uMood);
        float dayBaseFloor = mix(0.22, 0.08, uMood);
        vec3 lit = base * mix(ambient, uKeyColor * (1.06 + 0.08 * uMood), dayBaseFloor + (1.0 - dayBaseFloor) * lightBand);

        // Gentle sun specular sheen on smooth stones/meadow slopes
        vec3 halfVec = normalize(uKeyDir - ray);
        float spec = pow(sat(dot(N, halfVec)), 18.0);
        lit += uKeyColor * spec * 0.055 * sunLit;

        lit += evalPointLights(base * 1.18, vPos, N);
        lit = applyPastelFog(lit, vPos, ray, dist);
        // Subtle filmic highlight rolloff keeps dusk embers & sunlit stone crisp
        lit = lit / (vec3(1.0) + max(vec3(0.0), lit - vec3(0.78)) * 0.42);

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

export function createPlazaDecalMaterial(
  env: PastelEnvUniforms,
  plazaTex: THREE.Texture,
  hearthPos: THREE.Vector3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uPlazaMap: { value: plazaTex },
      uHearthPos: { value: hearthPos.clone() },
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    vertexShader: /* glsl */ `
      uniform mat4 uShadowMatrix;
      varying vec3 vPos, vShadow;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      ${SHARED_POINT_LIGHTS_GLSL}
      uniform sampler2D uPlazaMap;
      uniform vec3 uHearthPos;
      varying vec3 vPos, vShadow;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uPlazaMap, vUv);
        if (tex.a < 0.03) discard;

        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);
        vec3 N = vec3(0.0, 1.0, 0.0);

        // Soft feathered rim so stone circle hugs grass organically
        float rFromCenter = length(vUv - vec2(0.5)) * 2.0;
        float rimFade = smoothstep(1.0, 0.87, rFromCenter);
        float alpha = tex.a * rimFade;
        if (alpha < 0.02) discard;

        float diff = dot(N, uKeyDir);
        float sunLit = sampleSunShadow(vShadow, max(0.0, diff));
        float lightBand = sunLit * smoothstep(-0.1, 0.6, diff);

        // Stronger warm/cool mood contrast + campfire radial amber falloff
        vec3 coolShadow = mix(uBounceCool * 0.54, uBounceWarm * 0.64, 0.45);
        vec3 ambient = mix(coolShadow, vec3(0.56, 0.62, 0.72), 0.16 - 0.10 * uMood);
        float baseFloor = mix(0.32, 0.10, uMood);
        vec3 lit = tex.rgb * mix(ambient, uKeyColor * (1.02 + 0.08 * uMood), baseFloor + (1.0 - baseFloor) * lightBand);

        // Dramatic radial campfire light pool + slight outer plaza vignette (like Stitch dusk art!)
        float hearthDist = length(vPos.xz - uHearthPos.xz);
        float flicker = 0.94 + 0.06 * sin(uTime * 6.5) * cos(uTime * 4.1);
        float innerWarm = exp(-hearthDist * hearthDist * 0.036) * flicker;
        lit += tex.rgb * vec3(1.25, 0.56, 0.16) * innerWarm * mix(0.36, 1.35, uMood);
        lit *= mix(1.0, mix(0.64, 1.08, smoothstep(10.5, 1.8, hearthDist)), uMood * 0.68);

        lit += evalPointLights(tex.rgb * 1.1, vPos, N) * 0.55;
        lit = applyPastelFog(lit, vPos, ray, dist);
        lit = lit / (vec3(1.0) + max(vec3(0.0), lit - vec3(0.84)) * 0.36);

        gl_FragColor = vec4(lit, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createDioramaSpriteMaterial(
  env: PastelEnvUniforms,
  map: THREE.Texture,
  options: { sway?: number; glowBias?: number; instanced?: boolean; doubleSide?: boolean } = {},
): THREE.ShaderMaterial {
  const swayAmt = options.sway ?? 0;
  const glowBias = options.glowBias ?? 0;
  const isInstanced = Boolean(options.instanced);
  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uSpriteMap: { value: map },
      uSwayAmt: { value: swayAmt },
      uGlowBias: { value: glowBias },
    },
    side: options.doubleSide === false ? THREE.FrontSide : THREE.DoubleSide,
    alphaTest: 0.34,
    transparent: false,
    depthWrite: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwayAmt;
      varying vec2 vUv;
      varying vec3 vPos;
      varying float vShadeVar;

      void main() {
        vUv = uv;
        vec3 localPos = position;
        float heightFactor = clamp(uv.y, 0.0, 1.0);
        ${isInstanced ? 'mat4 worldMat = modelMatrix * instanceMatrix;' : 'mat4 worldMat = modelMatrix;'}
        vec4 origin = worldMat * vec4(0.0, 0.0, 0.0, 1.0);
        if (uSwayAmt > 0.001) {
          float wave = 0.7 * sin(uTime * 1.7 + origin.x * 0.42 + origin.z * 0.37)
                     + 0.3 * sin(uTime * 2.9 - origin.x * 0.7);
          localPos.x += wave * uSwayAmt * heightFactor * heightFactor;
        }
        vec4 wp = worldMat * vec4(localPos, 1.0);
        vPos = wp.xyz;
        vShadeVar = 0.92 + 0.14 * fract(sin(dot(origin.xz, vec2(12.9898, 78.233))) * 43758.5453);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      ${SHARED_POINT_LIGHTS_GLSL}
      uniform sampler2D uSpriteMap;
      uniform float uGlowBias;
      varying vec2 vUv;
      varying vec3 vPos;
      varying float vShadeVar;

      void main() {
        vec4 tex = texture2D(uSpriteMap, vUv);
        if (tex.a < 0.34) discard;

        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);

        // Preserve painterly hand-painted daylight beauty while honoring Dusk twilight & campfire glow
        vec3 base = tex.rgb * vShadeVar;
        float sunSide = sat(vUv.x * 0.55 + vUv.y * 0.55 - 0.15);
        vec3 dayTint = mix(vec3(0.95, 0.98, 1.0), vec3(1.06, 1.02, 0.95), sunSide);
        vec3 duskTint = mix(vec3(0.50, 0.39, 0.58), vec3(1.02, 0.73, 0.54), sunSide);
        vec3 lit = base * mix(dayTint, duskTint, uMood);

        // Warm emissive windows/lanterns/runes boost softly at dusk!
        float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float warmGlow = sat((tex.r - tex.b * 0.85) * 1.6) * smoothstep(0.52, 0.92, luma);
        float cyanGlow = sat((tex.b + tex.g * 0.65 - tex.r * 1.45) * 1.5) * smoothstep(0.42, 0.85, luma);
        lit += tex.rgb * warmGlow * mix(0.18, 0.95, uMood) * (0.4 + uGlowBias);
        lit += tex.rgb * cyanGlow * (0.28 + 0.55 * uMood) * uGlowBias;

        // Campfire & lantern point-light spill onto painted wood, stone & foliage!
        lit += evalPointLights(base * 0.95, vPos, vec3(0.0, 0.55, 0.83)) * mix(0.42, 1.15, uMood);
        lit = applyPastelFog(lit, vPos, ray, dist);
        lit = lit / (vec3(1.0) + max(vec3(0.0), lit - vec3(0.86)) * 0.32);

        gl_FragColor = vec4(lit, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createContactShadowMaterial(env: PastelEnvUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...env },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMood;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - vec2(0.5)) * 2.0);
        float a = smoothstep(1.0, 0.16, d);
        vec3 col = mix(vec3(0.18, 0.25, 0.28), vec3(0.12, 0.08, 0.20), uMood);
        gl_FragColor = vec4(col, a * a * mix(0.38, 0.58, uMood));
      }
    `,
  });
}

export function createPortalVortexMaterial(env: PastelEnvUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...env },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMood;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.48)) * vec2(2.08, 2.0);
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        float swirlA = sin(ang * 3.0 - uTime * 2.6 + r * 8.5);
        float swirlB = cos(ang * 5.0 - uTime * 1.8 + r * 12.0 - swirlA * 0.8);
        float bands = smoothstep(-0.2, 0.85, swirlA * 0.55 + swirlB * 0.45);
        float core = exp(-r * r * 5.5);
        float rim = smoothstep(0.62, 0.90, r) * smoothstep(1.0, 0.86, r);
        float mask = smoothstep(1.0, 0.72, r);

        vec3 deepIndigo = vec3(0.03, 0.20, 0.44);
        vec3 cyanGlow = vec3(0.14, 0.82, 0.98);
        vec3 aquaCore = vec3(0.76, 0.98, 1.0);

        vec3 col = mix(deepIndigo, cyanGlow, bands * 0.78 + rim * 0.65);
        col = mix(col, aquaCore, core * 0.72 + rim * 0.35);
        float pulse = 0.92 + 0.08 * sin(uTime * 3.4);
        col *= pulse * mix(1.0, 1.24, uMood);

        gl_FragColor = vec4(col, mask * (0.86 + 0.14 * core));
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createCampFlameMaterial(env: PastelEnvUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...env },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMood;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv;
        float sway = sin(uTime * 7.2 + p.y * 8.5) * 0.08 * p.y
                   + sin(uTime * 11.4 + p.y * 13.0) * 0.035 * p.y;
        float x = (p.x - 0.5 + sway) * (1.75 + p.y * 1.9);
        float y = p.y;

        float body = 1.0 - smoothstep(0.0, 0.62 * (1.0 - y * 0.82), abs(x));
        float vert = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.18, y + 0.14 * sin(uTime * 9.0 + x * 4.0));
        float tongue = body * vert;
        if (tongue < 0.02) discard;

        vec3 outer = vec3(1.0, 0.30, 0.06);
        vec3 mid = vec3(1.0, 0.72, 0.18);
        vec3 core = vec3(1.0, 0.98, 0.76);
        vec3 col = mix(outer, mid, smoothstep(0.18, 0.58, tongue));
        col = mix(col, core, smoothstep(0.55, 0.92, tongue * (1.1 - y * 0.6)));
        col *= mix(0.88, 1.32, uMood);

        gl_FragColor = vec4(col * tongue, tongue * 0.92);
        #include <colorspace_fragment>
      }
    `,
  });
}
