import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';

export function createActorMaterial(
  env: PastelEnvUniforms,
  map: THREE.Texture,
  options: { transparent?: boolean; alphaTest?: number; sheetFrames?: number } = {},
): THREE.ShaderMaterial {
  const isTranslucent = Boolean(options.transparent);
  const alphaCut = options.alphaTest ?? 0.36;
  const sheetFrames = Math.max(1, options.sheetFrames ?? 1);

  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uActorMap: { value: map },
      uTranslucent: { value: isTranslucent ? 1 : 0 },
      uAlphaCut: { value: alphaCut },
      uSheetFrames: { value: sheetFrames },
    },
    transparent: isTranslucent,
    depthWrite: !isTranslucent,
    depthTest: true,
    alphaToCoverage: !isTranslucent,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 instanceData;
      attribute vec3 instanceTint;
      attribute float instanceFrame;
      uniform mat4 uShadowMatrix;
      uniform float uSheetFrames;
      varying vec2 vUv;
      varying vec3 vPos, vShadow, vTint;
      varying vec4 vData;

      void main() {
        vData = instanceData;
        vTint = instanceTint;
        float localU = uv.x;
        if (instanceData.x < 0.0) {
          localU = 1.0 - localU;
        }
        float totalF = max(1.0, uSheetFrames);
        float fIdx = clamp(floor(instanceFrame + 0.5), 0.0, totalF - 1.0);
        vUv = vec2((fIdx + localU) / totalF, uv.y);

        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        vShadow = (uShadowMatrix * wp).xyz * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      uniform sampler2D uActorMap;
      uniform float uTranslucent;
      uniform float uAlphaCut;
      uniform vec4 uPointLights[4];
      uniform vec3 uPointColors[4];
      varying vec2 vUv;
      varying vec3 vPos, vShadow, vTint;
      varying vec4 vData;

      void main() {
        vec4 tex = texture2D(uActorMap, vUv);
        float alpha = tex.a * vData.z;
        if (uTranslucent < 0.5) {
          if (alpha < uAlphaCut) discard;
        } else if (alpha < 0.03) {
          discard;
        }

        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);

        // Keep chibi & RO sprite art vibrant & crisp while receiving tree shadows and glowing skill lights
        float sunLit = sampleSunShadow(vShadow, 0.85);
        vec3 envLight = mix(vec3(0.84, 0.89, 0.98), vec3(1.04, 1.02, 0.98), sunLit);

        // Receive dynamic skill/crystal point lights on 2.5D characters & RO monsters
        for (int i = 0; i < 4; i++) {
          vec3 l = uPointLights[i].xyz - vPos;
          float f = sat(1.0 - dot(l, l) * uPointLights[i].w);
          envLight += uPointColors[i] * (f * f) * 0.62;
        }

        vec3 col = tex.rgb * vTint * envLight;
        // Additive cyan/pastel glow boost for clones, dash afterimages, elites & skills
        col += vTint * vData.w * 0.42;
        // Hit-flash white punch
        col = mix(col, vec3(1.0, 0.96, 0.94), sat(vData.y));

        col = applyPastelFog(col, vPos, ray, dist);
        // Smooth coverage alpha for WebGL2 MSAA alphaToCoverage while writing crisp depth buffer
        float outAlpha = uTranslucent < 0.5 ? sat((alpha - uAlphaCut) / (1.0 - uAlphaCut) * 0.65 + 0.35) : alpha;
        gl_FragColor = vec4(col, outAlpha);
        #include <colorspace_fragment>
      }
    `,
  });
}
