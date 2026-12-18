import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';
import { WATER_Y, WORLD_HALF } from '../world/TerrainHeightmap';

export function createCrystalWaterMesh(
  env: PastelEnvUniforms,
  riverDepthTex: THREE.DataTexture,
  liquidMode: 0 | 1 | 2 | 3 | 4 | 5 = 0,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 120, 120);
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
      varying vec3 vPos, vShadow;

      float wave(vec2 a) {
        return sin(a.x + sin(a.y * 1.85)) * 0.36
             + 0.31 * sin(2.3 * a.y - 1.15 * a.x)
             + 0.24 * cos(a.x * 2.0 + a.y * 3.3)
             + 0.09 * sin(a.x * 3.9 + 1.45 * a.y);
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
        float w1 = wave(q * vec2(0.75, 1.35) + vec2(t * 0.65, t * 0.42));
        float w2 = wave(q * 0.32 - vec2(t * 0.48, t * 0.18));

        if (uLiquidMode > 1.5 && uLiquidMode < 2.5) {
          // Volcano: Glowing Molten Magma Channels
          float flow = fbm2(q * 0.65 + vec2(t * 0.28, -t * 0.16));
          float vein = smoothstep(0.32, 0.72, flow + w1 * 0.25);
          vec3 crust = vec3(0.24, 0.08, 0.06);
          vec3 magma = mix(vec3(1.0, 0.32, 0.04), vec3(1.0, 0.90, 0.34), pow(vein, 1.45));
          float shoreGlow = 1.0 - smoothstep(0.0, 0.24, edgeDist);
          vec3 col = mix(crust, magma, sat(vein * 0.92 + shoreGlow * 0.55));
          col += vec3(1.0, 0.55, 0.15) * shoreGlow * 0.45;
          col = applyPastelFog(col, vPos, ray, dist);
          gl_FragColor = vec4(col, 0.95);
          #include <colorspace_fragment>
          return;
        }

        vec3 shallowCol;
        vec3 deepCol;
        vec3 foamColor;

        if (uLiquidMode > 4.5) {
          // Snow: Crystal Aurora Ice Water
          shallowCol = vec3(0.62, 0.92, 1.0);
          deepCol = vec3(0.22, 0.58, 0.92);
          foamColor = vec3(1.0, 1.0, 1.0);
        } else if (uLiquidMode > 3.5) {
          // Desert: Sunlit Turquoise Oasis
          shallowCol = vec3(0.22, 0.92, 0.82);
          deepCol = vec3(0.06, 0.64, 0.76);
          foamColor = vec3(0.98, 0.96, 0.84);
        } else if (uLiquidMode > 2.5) {
          // Cavern / Sanctum: Luminous Aether
          shallowCol = vec3(0.68, 0.48, 0.98);
          deepCol = vec3(0.28, 0.18, 0.62);
          foamColor = vec3(0.82, 0.96, 1.0);
        } else if (uLiquidMode > 0.5) {
          // Water: Crystal-Clear Frost-Mint Lagoon
          shallowCol = mix(vec3(0.38, 0.96, 0.92), vec3(0.54, 0.92, 1.0), uMood * 0.45);
          deepCol = mix(vec3(0.08, 0.68, 0.88), vec3(0.14, 0.48, 0.78), uMood * 0.5);
          foamColor = vec3(0.96, 1.0, 1.0);
        } else {
          // Prairie / Forest: Southwind Emerald-Mint Creek
          shallowCol = mix(vec3(0.26, 0.88, 0.80), vec3(0.58, 0.82, 0.92), uMood * 0.55);
          deepCol = mix(vec3(0.06, 0.56, 0.72), vec3(0.22, 0.34, 0.58), uMood * 0.62);
          foamColor = mix(vec3(0.95, 1.0, 1.0), vec3(1.0, 0.88, 0.82), uMood * 0.65);
        }

        vec3 baseWater = mix(shallowCol, deepCol, smoothstep(0.16, 0.82, depth));
        baseWater += vec3(0.03, 0.05, 0.04) * w1;

        float caustic = smoothstep(0.56, 0.68, w1 + w2 * 0.24);
        float shoreBand = 1.0 - smoothstep(0.02, 0.22, edgeDist + w1 * 0.045);
        float innerRipple = (1.0 - smoothstep(0.20, 0.36, edgeDist + w2 * 0.05))
                          * smoothstep(0.10, 0.19, edgeDist + w2 * 0.05);

        vec3 col = baseWater + foamColor * (caustic * 0.32 + shoreBand * 0.72 + innerRipple * 0.34);

        float fresnel = pow(1.0 - sat(eye.y), 3.6);
        vec3 skyRef = mix(uSkyHorizon, uSkyMiddle, 0.45);
        col = mix(col, skyRef, fresnel * 0.46);

        float sunLit = sampleSunShadow(vShadow, 0.85);
        col *= mix(0.78, 1.04, sunLit);

        float gleamPow = pow(sat(dot(reflect(ray, vec3(0.0, 1.0, 0.0)), uSunDir)), 24.0);
        float sparkle = smoothstep(0.38, 0.62, w1 + w2 * 0.22) * gleamPow;
        col += uSunColor * sparkle * (0.65 + 0.65 * uMood) * sunLit;

        col = applyPastelFog(col, vPos, ray, dist);
        float baseAlpha = uLiquidMode > 0.5 && uLiquidMode < 1.5 ? 0.44 : 0.56;
        float alpha = clamp(baseAlpha + smoothstep(0.05, 0.55, depth) * 0.38 + shoreBand * 0.25, 0.42, 0.94);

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
