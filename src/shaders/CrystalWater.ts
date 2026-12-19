import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';
import { WATER_Y, WORLD_HALF } from '../world/TerrainHeightmap';

export function createCrystalWaterMesh(
  env: PastelEnvUniforms,
  riverDepthTex: THREE.DataTexture,
  liquidMode: 0 | 1 | 2 | 3 | 4 | 5 = 0,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 160, 160);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uRiverDepth: { value: riverDepthTex },
      uWorldSpan: { value: WORLD_HALF * 2 },
      uLiquidMode: { value: liquidMode },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform mat4 uShadowMatrix;
      varying vec3 vPos, vShadow;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += 0.025 * sin(uTime * 2.1 + wp.x * 0.42 + wp.z * 0.55);
        vPos = wp.xyz;
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      uniform sampler2D uRiverDepth;
      uniform float uWorldSpan;
      uniform float uLiquidMode;
      uniform vec3 uHeroWorldPos;
      varying vec3 vPos, vShadow;

      float wave(vec2 a) {
        return sin(a.x + sin(a.y * 1.85)) * 0.36
             + 0.31 * sin(2.3 * a.y - 1.15 * a.x)
             + 0.24 * cos(a.x * 2.0 + a.y * 3.3)
             + 0.09 * sin(a.x * 3.9 + 1.45 * a.y);
      }

      float causticPattern(vec2 uv, float t) {
        float c1 = sin(uv.x * 2.2 + t * 1.1 + sin(uv.y * 1.9 - t * 0.7));
        float c2 = cos(uv.y * 2.6 - t * 0.9 + cos(uv.x * 2.1 + t * 0.6));
        return smoothstep(0.62, 0.98, abs(c1 + c2) * 0.52);
      }

      void main() {
        float halfSpan = uWorldSpan * 0.5;
        vec2 depthUv = (vPos.xz + halfSpan) / uWorldSpan;
        vec3 depthSample = texture2D(uRiverDepth, depthUv).rgb;
        float depth = depthSample.r;
        float edgeDist = depthSample.g;
        if (depth <= 0.015) discard;

        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);
        vec3 eye = -ray;

        vec2 q = vPos.xz;
        float t = uTime;
        vec2 wuv = q * vec2(0.82, 1.42) + vec2(t * 0.58, t * 0.36);
        float w1 = wave(wuv);
        float wx = wave(wuv + vec2(0.18, 0.0)) - w1;
        float wz = wave(wuv + vec2(0.0, 0.18)) - w1;
        float w2 = wave(q * 0.42 - vec2(t * 0.42, t * 0.16));
        vec3 wNorm = normalize(vec3(-wx * 0.55, 1.0, -wz * 0.55));

        if (uLiquidMode > 1.5 && uLiquidMode < 2.5) {
          // Volcano: Glowing Molten Magma Channels
          float flow = fbm2(q * 0.65 + vec2(t * 0.28, -t * 0.16));
          float vein = smoothstep(0.32, 0.72, flow + w1 * 0.25);
          vec3 crust = vec3(0.22, 0.07, 0.05);
          vec3 magma = mix(vec3(1.0, 0.30, 0.04), vec3(1.0, 0.92, 0.38), pow(vein, 1.42));
          float shoreGlow = 1.0 - smoothstep(0.0, 0.26, edgeDist);
          vec3 col = mix(crust, magma, sat(vein * 0.94 + shoreGlow * 0.58));
          col += vec3(1.0, 0.58, 0.16) * shoreGlow * 0.55;
          col = applyPastelFog(col, vPos, ray, dist);
          gl_FragColor = vec4(col, 0.96);
          #include <colorspace_fragment>
          return;
        }

        vec3 shallowCol;
        vec3 deepCol;
        vec3 foamColor;

        if (uLiquidMode > 4.5) {
          shallowCol = vec3(0.56, 0.92, 1.0);
          deepCol = vec3(0.16, 0.52, 0.88);
          foamColor = vec3(1.0, 1.0, 1.0);
        } else if (uLiquidMode > 3.5) {
          shallowCol = vec3(0.18, 0.90, 0.80);
          deepCol = vec3(0.04, 0.58, 0.72);
          foamColor = vec3(0.98, 0.96, 0.86);
        } else if (uLiquidMode > 2.5) {
          shallowCol = vec3(0.66, 0.44, 0.98);
          deepCol = vec3(0.24, 0.14, 0.58);
          foamColor = vec3(0.84, 0.96, 1.0);
        } else if (uLiquidMode > 0.5) {
          shallowCol = mix(vec3(0.30, 0.94, 0.88), vec3(0.46, 0.88, 0.98), uMood * 0.45);
          deepCol = mix(vec3(0.05, 0.58, 0.82), vec3(0.10, 0.42, 0.72), uMood * 0.5);
          foamColor = vec3(0.96, 1.0, 1.0);
        } else {
          // Southwind crystalline emerald-to-cerulean stream
          shallowCol = mix(vec3(0.20, 0.84, 0.78), vec3(0.48, 0.76, 0.86), uMood * 0.55);
          deepCol = mix(vec3(0.04, 0.46, 0.68), vec3(0.16, 0.28, 0.54), uMood * 0.62);
          foamColor = mix(vec3(0.96, 1.0, 1.0), vec3(1.0, 0.90, 0.80), uMood * 0.65);
        }

        vec3 baseWater = mix(shallowCol, deepCol, smoothstep(0.12, 0.86, depth));
        baseWater += vec3(0.025, 0.045, 0.05) * w1;

        // Crisp organic caustics + broken lace shoreline foam
        float foamNoise = noise2(q * 7.5 + vec2(t * 0.45, -t * 0.25));
        float caust = causticPattern(q * 0.85, t) * (1.0 - smoothstep(0.25, 0.88, depth) * 0.55);
        float shoreEdge = edgeDist + (w1 * 0.032 + (foamNoise - 0.5) * 0.085);
        float shoreBand = (1.0 - smoothstep(0.01, 0.16, shoreEdge)) * (0.65 + 0.35 * foamNoise);
        float innerRipple = (1.0 - smoothstep(0.16, 0.28, edgeDist + w2 * 0.055))
                          * smoothstep(0.09, 0.15, edgeDist + w2 * 0.055) * 0.55;

        // Hero wading ripple rings
        float heroD = length(vPos.xz - uHeroWorldPos.xz);
        float heroRipple = 0.0;
        if (heroD < 3.6 && uHeroWorldPos.y < 0.75) {
          float waveR = fract(t * 0.95) * 3.2;
          heroRipple = (1.0 - smoothstep(0.0, 0.35, abs(heroD - waveR))) * (1.0 - heroD / 3.6) * 0.62;
        }

        vec3 col = baseWater + foamColor * (caust * 0.26 + shoreBand * 0.76 + innerRipple + heroRipple);

        float fresnel = pow(1.0 - sat(dot(wNorm, eye)), 3.2);
        vec3 skyRef = mix(uSkyHorizon, uSkyMiddle, 0.52);
        col = mix(col, skyRef, fresnel * 0.48);

        float cloud = sampleCloudShadow(vPos.xz);
        float sunLit = sampleSunShadow(vShadow, 0.85) * cloud;
        col *= mix(0.74, 1.05, sunLit);

        // Shimmering wave-normal sun specular glints
        vec3 refl = reflect(ray, wNorm);
        float gleamBroad = pow(sat(dot(refl, uSunDir)), 28.0);
        float gleamSharp = pow(sat(dot(refl, uSunDir)), 120.0);
        float sparkle = (gleamBroad * 0.38 + gleamSharp * 1.45) * smoothstep(0.12, 0.55, foamNoise + 0.18 * w1);
        col += uSunColor * sparkle * (0.72 + 0.68 * uMood) * sunLit;

        col = applyPastelFog(col, vPos, ray, dist);
        col = applyPastelGrade(col);
        float baseAlpha = uLiquidMode > 0.5 && uLiquidMode < 1.5 ? 0.44 : 0.52;
        float alpha = clamp(baseAlpha + smoothstep(0.04, 0.58, depth) * 0.38 + shoreBand * 0.28 + heroRipple * 0.2, 0.38, 0.93);

        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'EmeraldCreekWater';
  mesh.position.set(0, WATER_Y, 0);
  mesh.renderOrder = 2;
  return mesh;
}
