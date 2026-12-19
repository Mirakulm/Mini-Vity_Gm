import * as THREE from 'three';
import { PASTEL_COMMON_GLSL, type PastelEnvUniforms } from '../shaders/PastelAtmosphere';
import {
  ALTAR_BASE_Y,
  WATERFALL_L_X,
  WATERFALL_POOL_Z,
  WATERFALL_R_X,
  WATER_Y,
} from './TerrainHeightmap';

export interface WaterfallSystem {
  group: THREE.Group;
  setLiquidMode: (mode: 0 | 1 | 2 | 3 | 4 | 5) => void;
  dispose: () => void;
}

/**
 * Twin curved animated waterfall cascades framing the Northern Boss Sanctuary cliff.
 * Uses a single merged BufferGeometry + custom scrolling foam ShaderMaterial (1 draw call).
 */
export function createWaterfallSystem(env: PastelEnvUniforms): WaterfallSystem {
  const group = new THREE.Group();
  group.name = 'TwinWaterfalls';

  const buildRibbon = (cx: number, width: number, topY: number, topZ: number, botY: number, botZ: number) => {
    const segU = 10;
    const segV = 18;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = top crest, 1 = plunge pool splash
      const y = topY + (botY - topY) * (v * v * 0.68 + v * 0.32);
      const z = topZ + (botZ - topZ) * Math.pow(v, 0.72) + Math.sin(v * Math.PI) * 0.65;
      const wScale = 1.0 + v * 0.32;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const x = cx + (u - 0.5) * width * wScale;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + segU + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    // Add curved bottom mist apron lying right over the plunge pool surface
    const baseOffset = positions.length / 3;
    const ringSegs = 20;
    for (let i = 0; i <= ringSegs; i++) {
      const a = (i / ringSegs) * Math.PI * 2;
      positions.push(cx + Math.cos(a) * 0.8, botY + 0.08, WATERFALL_POOL_Z + Math.sin(a) * 0.8);
      uvs.push(i / ringSegs, 1.05);
      positions.push(cx + Math.cos(a) * 3.9, botY + 0.03, WATERFALL_POOL_Z + Math.sin(a) * 3.6);
      uvs.push(i / ringSegs, 1.35);
    }
    for (let i = 0; i < ringSegs; i++) {
      const a = baseOffset + i * 2;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }

    return { positions, uvs, indices };
  };

  const left = buildRibbon(WATERFALL_L_X, 5.2, ALTAR_BASE_Y + 0.1, -24.4, WATER_Y, WATERFALL_POOL_Z - 1.6);
  const right = buildRibbon(WATERFALL_R_X, 5.2, ALTAR_BASE_Y + 0.1, -24.4, WATER_Y, WATERFALL_POOL_Z - 1.6);

  const lVerts = left.positions.length / 3;
  const allPos = new Float32Array([...left.positions, ...right.positions]);
  const allUv = new Float32Array([...left.uvs, ...right.uvs]);
  const allIdx = [...left.indices, ...right.indices.map((i) => i + lVerts)];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(allUv, 2));
  geo.setIndex(allIdx);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      uLiquidMode: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PASTEL_COMMON_GLSL}
      uniform float uLiquidMode;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec3 delta = vWorldPos - cameraPosition;
        float dist = length(delta);
        vec3 ray = delta / max(dist, 0.0001);

        vec3 baseCol;
        vec3 foamCol;
        if (uLiquidMode > 1.5 && uLiquidMode < 2.5) {
          baseCol = vec3(1.0, 0.34, 0.06);
          foamCol = vec3(1.0, 0.90, 0.38);
        } else if (uLiquidMode > 4.5) {
          baseCol = vec3(0.45, 0.85, 1.0);
          foamCol = vec3(0.95, 1.0, 1.0);
        } else if (uLiquidMode > 2.5 && uLiquidMode < 3.5) {
          baseCol = vec3(0.56, 0.36, 0.95);
          foamCol = vec3(0.86, 0.96, 1.0);
        } else {
          baseCol = mix(vec3(0.18, 0.78, 0.90), vec3(0.32, 0.62, 0.82), uMood * 0.45);
          foamCol = mix(vec3(0.96, 1.0, 1.0), vec3(1.0, 0.92, 0.84), uMood * 0.5);
        }

        if (vUv.y > 1.01) {
          // Animated misty plunge-pool splash ring
          float ringT = (vUv.y - 1.05) / 0.30;
          float ripple = sin(ringT * 14.0 - uTime * 3.8 + sin(vUv.x * 31.4 + uTime) * 0.9);
          float alpha = (1.0 - smoothstep(0.0, 1.0, ringT)) * (0.28 + 0.24 * smoothstep(0.2, 0.9, ripple));
          vec3 mistCol = applyPastelFog(foamCol, vWorldPos, ray, dist);
          gl_FragColor = vec4(mistCol, alpha);
          #include <colorspace_fragment>
          return;
        }

        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float flowA = fbm2(vec2(vUv.x * 11.0, vUv.y * 5.2 - uTime * 2.15));
        float flowB = fbm2(vec2(vUv.x * 19.0 + 3.1, vUv.y * 8.4 - uTime * 3.4));
        float streak = smoothstep(0.36, 0.76, flowA * 0.62 + flowB * 0.48);
        float crest = (1.0 - smoothstep(0.0, 0.18, vUv.y)) * 0.62;
        float splash = smoothstep(0.76, 1.0, vUv.y) * 0.72;
        vec3 col = mix(baseCol, foamCol, sat(streak * 0.72 + crest + splash));
        col += foamCol * 0.24 * (crest + splash);
        col = applyPastelFog(col, vWorldPos, ray, dist);
        float alpha = edgeFade * (0.68 + 0.24 * streak + crest * 0.2);
        gl_FragColor = vec4(col, sat(alpha));
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  group.add(mesh);

  return {
    group,
    setLiquidMode(mode) {
      mat.uniforms.uLiquidMode.value = mode;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

interface BirdAgent {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  yBase: number;
  speed: number;
  phase: number;
  scale: number;
  flapSpeed: number;
}

export interface SkyFlockSystem {
  mesh: THREE.InstancedMesh;
  update: (elapsed: number) => void;
  setColors: (primaryHex: number, tipHex: number) => void;
  dispose: () => void;
}

/**
 * Ambient flock of 20 wing-flapping sky birds / wind spirits circling lazily above the valley (1 draw call).
 */
export function createSkyFlockSystem(count = 20): SkyFlockSystem {
  const geo = new THREE.BufferGeometry();
  // Simple crisp V-wing soaring silhouette oriented along +Z forward
  const verts = new Float32Array([
    // Left wing
    0, 0, 0.28, -0.78, 0.04, -0.16, 0, 0, -0.22,
    // Right wing
    0, 0, 0.28, 0, 0, -0.22, 0.78, 0.04, -0.16,
  ]);
  const sides = new Float32Array([0, 1, 0, 0, 0, 1]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('aWing', new THREE.BufferAttribute(sides, 1));
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xffffff) },
      uColB: { value: new THREE.Color(0xbae6fd) },
    },
    side: THREE.DoubleSide,
    transparent: true,
    vertexShader: /* glsl */ `
      attribute float aWing;
      attribute float aPhase;
      attribute float aFlap;
      uniform float uTime;
      varying float vWing;
      void main() {
        vec3 p = position;
        float flap = sin(uTime * aFlap + aPhase) * 0.42;
        p.y += flap * aWing;
        vWing = aWing;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying float vWing;
      void main() {
        vec3 col = mix(uColA, uColB, vWing * 0.65);
        gl_FragColor = vec4(col, 0.88);
        #include <colorspace_fragment>
      }
    `,
  });

  const agents: BirdAgent[] = [];
  const phases = new Float32Array(count);
  const flaps = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const groupIdx = i % 3;
    const baseCenters: ReadonlyArray<[number, number]> = [
      [-10, 6],
      [34, -18],
      [8, 42],
    ];
    const [cx, cz] = baseCenters[groupIdx];
    agents.push({
      cx: cx + ((i * 19) % 24) - 12,
      cz: cz + ((i * 13) % 22) - 11,
      rx: 26 + (i % 5) * 8,
      rz: 18 + (i % 4) * 7,
      yBase: 19 + (i % 6) * 3.2,
      speed: 0.14 + (i % 5) * 0.028,
      phase: i * 1.13,
      scale: 0.72 + (i % 4) * 0.18,
      flapSpeed: 5.2 + (i % 5) * 0.9,
    });
    phases[i] = i * 1.7;
    flaps[i] = 5.4 + (i % 5) * 0.9;
  }
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  geo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(flaps, 1));

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'SkyFlock';
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();

  return {
    mesh,
    update(elapsed: number) {
      mat.uniforms.uTime.value = elapsed;
      for (let i = 0; i < count; i++) {
        const b = agents[i];
        const t = elapsed * b.speed + b.phase;
        const x = b.cx + Math.sin(t) * b.rx;
        const z = b.cz + Math.sin(t * 2.0) * b.rz * 0.55;
        const y = b.yBase + Math.sin(t * 1.5 + i) * 1.6;
        const dx = Math.cos(t) * b.rx * b.speed;
        const dz = Math.cos(t * 2.0) * b.rz * 1.1 * b.speed;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, Math.atan2(dx, dz), Math.sin(t) * 0.22);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    setColors(primaryHex: number, tipHex: number) {
      mat.uniforms.uColA.value.setHex(primaryHex);
      mat.uniforms.uColB.value.setHex(tipHex);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
