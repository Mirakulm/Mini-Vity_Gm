import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from './PastelAtmosphere';

export function createActorMaterial(
  env: PastelEnvUniforms,
  map: THREE.Texture,
  options: { transparent?: boolean; alphaTest?: number; sheetFrames?: number; paletteRemap?: number } = {},
): THREE.ShaderMaterial {
  const isTranslucent = Boolean(options.transparent);
  const alphaCut = options.alphaTest ?? 0.46;
  const sheetFrames = Math.max(1, options.sheetFrames ?? 1);
  const paletteRemap = options.paletteRemap ?? 0;

  return new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uActorMap: { value: map },
      uTranslucent: { value: isTranslucent ? 1 : 0 },
      uAlphaCut: { value: alphaCut },
      uSheetFrames: { value: sheetFrames },
      uPaletteRemap: { value: paletteRemap },
      uHasAppear: { value: 0 },
      uSkinMul: { value: new THREE.Vector3(1, 1, 1) },
      uHairTint: { value: new THREE.Vector3(1, 1, 1) },
      uRimTint: { value: new THREE.Vector3(1, 1, 1) },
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
      uniform float uTime;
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

        // Gentle foot-pinned breeze ripple (boots at uv.y = 0 stay 100% planted; hair/capes sway softly)
        vec3 posed = position;
        vec4 baseW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float phase = uTime * 2.15 + baseW.x * 0.45 + baseW.z * 0.35;
        float pin = pow(clamp(uv.y, 0.0, 1.0), 2.1);
        float windX = (sin(phase + uv.y * 1.4) * 0.016 + sin(phase * 1.9 + uv.x * 2.2) * 0.008) * pin;
        posed.x += windX;

        vec4 wp = modelMatrix * instanceMatrix * vec4(posed, 1.0);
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
      uniform float uPaletteRemap;
      uniform float uSheetFrames;
      uniform float uHasAppear;
      uniform vec3 uSkinMul, uHairTint, uRimTint;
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

        // Crisp 5-tap micro-sharpening so zoomed-in characters stay needle sharp (no misty haze!)
        vec2 duv = vec2(0.0022 / max(1.0, uSheetFrames), 0.0032);
        vec3 nSum = (
          texture2D(uActorMap, vUv + vec2(duv.x, 0.0)).rgb +
          texture2D(uActorMap, vUv - vec2(duv.x, 0.0)).rgb +
          texture2D(uActorMap, vUv + vec2(0.0, duv.y)).rgb +
          texture2D(uActorMap, vUv - vec2(0.0, duv.y)).rgb
        ) * 0.25;
        vec3 albedo = clamp(tex.rgb + (tex.rgb - nSum) * 0.42, 0.0, 1.0);

        vec3 delta = vPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);

        // Selective outfit remap (e.g. Commander Raine: cobalt cape/armor -> royal scarlet-crimson)
        if (uPaletteRemap > 0.5) {
          float blueMask = smoothstep(0.04, 0.20, albedo.b - albedo.r) * smoothstep(0.01, 0.14, albedo.b - albedo.g * 0.85);
          vec3 crimson = vec3(albedo.b * 0.96, albedo.g * 0.30, albedo.r * 0.42 + 0.04);
          albedo = mix(albedo, crimson, blueMask * 0.96);
        }

        // Subtle appearance tinting that preserves crisp hand-inked RO shading & ivory garments
        if (uHasAppear > 0.5) {
          float lumaA = dot(albedo, vec3(0.299, 0.587, 0.114));
          float skinMask = smoothstep(0.06, 0.18, albedo.r - albedo.b) * smoothstep(0.38, 0.66, lumaA) * smoothstep(0.03, 0.14, albedo.r - albedo.g * 0.92);
          albedo = mix(albedo, clamp(albedo * uSkinMul, 0.0, 1.0), skinMask * 0.42);
          float topMask = smoothstep(0.68, 0.92, fract(vUv.y));
          float midSat = smoothstep(0.14, 0.52, lumaA) * (1.0 - skinMask) * (1.0 - smoothstep(0.80, 0.94, lumaA));
          albedo = mix(albedo, clamp(mix(albedo, uHairTint * (0.55 + lumaA * 0.95), 0.36), 0.0, 1.0), topMask * midSat * 0.22);
        }

        // Preserve refined hand-inked RO palette without blowing out warm earth/ivory tones
        float aLuma = dot(albedo, vec3(0.299, 0.587, 0.114));
        albedo = clamp(mix(vec3(aLuma), albedo, 1.02), 0.0, 1.0);

        // Rich directional sunlight vs cool shaded depth + grounded boot ambient occlusion
        float sunLit = sampleSunShadow(vShadow, 0.85) * sampleCloudShadow(vPos.xz);
        float footAo = mix(0.76, 1.0, smoothstep(0.0, 0.28, vUv.y));
        float sideShade = 0.88 + 0.16 * smoothstep(0.15, 0.85, fract(vUv.x * uSheetFrames));
        vec3 envLight = mix(vec3(0.56, 0.54, 0.64), vec3(1.10, 1.04, 0.94), sunLit) * footAo * sideShade;

        for (int i = 0; i < 4; i++) {
          vec3 l = uPointLights[i].xyz - vPos;
          float f = sat(1.0 - dot(l, l) * uPointLights[i].w);
          envLight += uPointColors[i] * (f * f) * 0.82;
        }

        float aL = texture2D(uActorMap, vUv + vec2(-duv.x * 1.1, 0.0)).a;
        float aR = texture2D(uActorMap, vUv + vec2(duv.x * 1.1, 0.0)).a;
        float aU = texture2D(uActorMap, vUv + vec2(0.0, duv.y * 1.6)).a;
        float edge = sat(1.0 - min(min(aL, aR), aU)) * step(0.24, tex.a);

        vec3 col = albedo * vTint * envLight;
        vec3 rimCol = uHasAppear > 0.5 ? mix(uSkyHorizon, uRimTint, 0.35) : mix(vec3(0.78, 0.86, 0.98), uSunColor, 0.68);
        col += rimCol * edge * (0.20 + 0.34 * sunLit);
        col += vTint * vData.w * 0.42;
        float hf = sat(vData.y);
        vec3 flashLit = min(vec3(1.42), col * 1.62 + vec3(0.28, 0.21, 0.14));
        col = mix(col, flashLit, hf * 0.62) + edge * vec3(1.0, 0.88, 0.68) * hf * 0.72;

        // Keep foreground characters crisp by reducing fog wash near camera
        col = applyPastelFog(col, vPos, ray, max(0.0, dist - 26.0));
        float outAlpha = uTranslucent < 0.5 ? sat((alpha - uAlphaCut) / (1.0 - uAlphaCut) * 0.85 + 0.15) : alpha;
        gl_FragColor = vec4(col, outAlpha);
        #include <colorspace_fragment>
      }
    `,
  });
}
