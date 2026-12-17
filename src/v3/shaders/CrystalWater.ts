import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';
import { WATER_Y, WORLD_HALF } from '../world/TerrainHeightmap';

export function createCrystalWaterMesh(
  env: PastelEnvUniforms,
  riverDepthTex: THREE.DataTexture,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, 26, 96, 32);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uRiverDepth: { value: riverDepthTex },
      uWorldSpan: { value: WORLD_HALF * 2 },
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
        // Subtle vertical ripple surface motion (keeps riverbank edge clean)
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

        // Emerald-Mint Shallows -> Bright Cerulean Channel
        vec3 shallowMint = mix(vec3(0.26, 0.88, 0.80), vec3(0.58, 0.82, 0.92), uMood * 0.55);
        vec3 deepAqua = mix(vec3(0.06, 0.56, 0.72), vec3(0.22, 0.34, 0.58), uMood * 0.62);
        vec3 baseWater = mix(shallowMint, deepAqua, smoothstep(0.18, 0.82, depth));
        baseWater += vec3(0.03, 0.05, 0.04) * w1;

        // Animated pastel caustic ribbons & crisp double-band shoreline foam
        float caustic = smoothstep(0.58, 0.68, w1 + w2 * 0.24);
        float shoreBand = 1.0 - smoothstep(0.02, 0.22, edgeDist + w1 * 0.045);
        float innerRipple = (1.0 - smoothstep(0.20, 0.36, edgeDist + w2 * 0.05))
                          * smoothstep(0.10, 0.19, edgeDist + w2 * 0.05);

        vec3 foamColor = mix(vec3(0.95, 1.0, 1.0), vec3(1.0, 0.88, 0.82), uMood * 0.65);
        vec3 col = baseWater + foamColor * (caustic * 0.28 + shoreBand * 0.72 + innerRipple * 0.34);

        // Sky Fresnel reflection on grazing angles
        float fresnel = pow(1.0 - sat(eye.y), 3.6);
        vec3 skyRef = mix(uSkyHorizon, uSkyMiddle, 0.45);
        col = mix(col, skyRef, fresnel * 0.46);

        // Baked bridge & bank shadow tint on water surface
        float sunLit = sampleSunShadow(vShadow, 0.85);
        col *= mix(0.76, 1.04, sunLit);

        // Sparkling sun gleams riding wave crests
        float gleamPow = pow(sat(dot(reflect(ray, vec3(0.0, 1.0, 0.0)), uSunDir)), 24.0);
        float sparkle = smoothstep(0.38, 0.62, w1 + w2 * 0.22) * gleamPow;
        col += uSunColor * sparkle * (0.65 + 0.65 * uMood) * sunLit;

        col = applyPastelFog(col, vPos, ray, dist);
        float alpha = clamp(0.56 + smoothstep(0.05, 0.55, depth) * 0.36 + shoreBand * 0.25, 0.52, 0.94);

        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'EmeraldCreekWater';
  mesh.position.set(0, WATER_Y, 17.3);
  mesh.renderOrder = 2;
  return mesh;
}
