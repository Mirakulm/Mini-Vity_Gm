import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';

export function createActorMaterial(
  env: PastelEnvUniforms,
  map: THREE.Texture,
  options: { transparent?: boolean } = {},
): THREE.ShaderMaterial {
  const isTranslucent = Boolean(options.transparent);
  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uActorMap: { value: map },
      uTranslucent: { value: isTranslucent ? 1 : 0 },
    },
    transparent: isTranslucent,
    depthWrite: !isTranslucent,
    alphaToCoverage: !isTranslucent,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 instanceData;
      attribute vec3 instanceTint;
      uniform mat4 uShadowMatrix;
      varying vec2 vUv;
      varying vec3 vPos, vShadow, vTint;
      varying vec4 vData;

      void main() {
        vData = instanceData;
        vTint = instanceTint;
        vUv = uv;
        if (instanceData.x < 0.0) {
          vUv.x = 1.0 - uv.x;
        }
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
      uniform vec4 uPointLights[4];
      uniform vec3 uPointColors[4];
      varying vec2 vUv;
      varying vec3 vPos, vShadow, vTint;
      varying vec4 vData;

      void main() {
        vec4 tex = texture2D(uActorMap, vUv);
        float alpha = tex.a * vData.z;
        if (uTranslucent < 0.5) {
          if (alpha < 0.34) discard;
        } else if (alpha < 0.03) {
          discard;
        }

        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);

        // Keep chibi sprite art vibrant & crisp while receiving tree shadows and glowing skill lights
        float sunLit = sampleSunShadow(vShadow, 0.85);
        vec3 envLight = mix(vec3(0.84, 0.89, 0.98), vec3(1.04, 1.02, 0.98), sunLit);

        // Receive dynamic skill/crystal point lights on 2.5D chibi characters
        for (int i = 0; i < 4; i++) {
          vec3 l = uPointLights[i].xyz - vPos;
          float f = sat(1.0 - dot(l, l) * uPointLights[i].w);
          envLight += uPointColors[i] * (f * f) * 0.55;
        }

        vec3 col = tex.rgb * vTint * envLight;
        // Additive cyan/pastel glow boost for clones, dash afterimages & skills
        col += vTint * vData.w * 0.42;
        // Hit-flash white punch
        col = mix(col, vec3(1.0, 0.96, 0.94), sat(vData.y));

        col = applyPastelFog(col, vPos, ray, dist);
        gl_FragColor = vec4(col, uTranslucent < 0.5 ? 1.0 : alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}
