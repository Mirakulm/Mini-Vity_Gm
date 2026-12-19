import * as THREE from 'three';

const _c = new THREE.Color();

export class StarGlowBatch {
  public readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly cap: number;
  private count = 0;

  constructor(scene: THREE.Scene, cap = 512) {
    this.cap = cap;
    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.attributes.position);
    geo.setAttribute('uv', plane.attributes.uv);
    for (const [key, size] of [
      ['posSize', 4],
      ['tint', 4],
      ['shape', 2],
    ] as const) {
      geo.setAttribute(
        key,
        new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size).setUsage(
          THREE.DynamicDrawUsage,
        ),
      );
    }
    geo.instanceCount = 0;
    this.geo = geo;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 posSize;
        attribute vec4 tint;
        attribute vec2 shape;
        varying vec4 vTint;
        varying vec2 vQ;
        varying float vMode;

        void main() {
          vQ = uv * 2.0 - 1.0;
          vTint = tint;
          vMode = shape.y;
          vec4 mv = viewMatrix * vec4(posSize.xyz, 1.0);
          mv.xy += position.xy * posSize.w * vec2(1.0, abs(shape.x));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec4 vTint;
        varying vec2 vQ;
        varying float vMode;

        void main() {
          float r = length(vQ);
          float u = max(0.0, 1.0 - r);
          float a = u * u * u;
          if (vMode > 0.5) {
            a = pow(u, 2.2) + exp(-abs(vQ.x * vQ.y) * 72.0) * u * 0.95;
          }
          gl_FragColor = vec4(vTint.rgb, a * vTint.a);
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'StarGlowBatch';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  public put(
    x: number,
    y: number,
    z: number,
    size: number,
    hex: number,
    alpha = 1,
    aspect = 1,
    starMode = 0,
  ): void {
    if (this.count >= this.cap || alpha <= 0 || size <= 0) return;
    _c.setHex(hex, THREE.SRGBColorSpace);
    const i = this.count++;
    const attrs = this.geo.attributes as Record<string, THREE.InstancedBufferAttribute>;
    attrs.posSize.setXYZW(i, x, y, z, size);
    attrs.tint.setXYZW(i, _c.r, _c.g, _c.b, alpha);
    attrs.shape.setXY(i, aspect, starMode);
  }

  public flush(): void {
    this.geo.instanceCount = this.count;
    const attrs = this.geo.attributes as Record<string, THREE.InstancedBufferAttribute>;
    attrs.posSize.needsUpdate = true;
    attrs.tint.needsUpdate = true;
    attrs.shape.needsUpdate = true;
    this.count = 0;
  }

  public dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

interface PetalSlot {
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  sway: number;
  scale: number;
  color: THREE.Color;
}

export class SakuraPetalBatch {
  public readonly mesh: THREE.InstancedMesh;
  private readonly slots: PetalSlot[] = [];
  private readonly dummy = new THREE.Object3D();
  private riseMode = false;

  constructor(
    scene: THREE.Scene,
    sampleGroundY: (x: number, z: number) => number,
    count = 240,
  ) {
    const geo = new THREE.PlaneGeometry(0.26, 0.22);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uRiseMode: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vDist;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0, 0.78, 0.88);
          #endif
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vDist = length(wp.xyz - cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uRiseMode;
        varying vec2 vUv;
        varying vec3 vColor;
        varying float vDist;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float alpha;
          vec3 col;
          if (uRiseMode > 0.5) {
            // Soft rising ember / magical spore / snow motes
            float r = length(p);
            alpha = pow(max(0.0, 1.0 - r), 2.1) * 0.92;
            col = mix(vColor, vec3(1.0, 0.98, 0.9), max(0.0, 1.0 - r * 1.4));
          } else {
            // Curved notched teardrop sakura petal silhouette (zero sharp rectangle corners!)
            p.x *= 1.15 - p.y * 0.28;
            float notch = smoothstep(0.0, 0.35, abs(p.x)) * 0.26;
            float tipPinch = smoothstep(-0.9, -0.1, p.y);
            float d = length(vec2(p.x / (0.28 + 0.68 * tipPinch), (p.y + notch * step(0.15, p.y)) * 0.98));
            alpha = (1.0 - smoothstep(0.68, 0.96, d)) * 0.88;
            if (alpha < 0.04) discard;
            // Delicate gradient from deeper blush base to luminous ivory tip
            col = mix(vColor * 0.88, mix(vColor, vec3(1.0, 0.97, 0.99), 0.65), smoothstep(-0.8, 0.85, p.y));
          }
          // Soft fade very close to camera so petals never smack flat across the lens
          alpha *= smoothstep(1.8, 5.2, vDist);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.name = 'SakuraPetalBatch';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;

    const palette = [0xffb4d4, 0xffd6ea, 0xff9ec8, 0xfff2f8];
    let s = 9173;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return (s >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 62;
      const z = (rand() - 0.5) * 64;
      const baseH = sampleGroundY(x, z);
      const slot: PetalSlot = {
        x,
        y: baseH + 1.2 + rand() * 11.5,
        z,
        phase: rand() * Math.PI * 2,
        speed: 0.9 + rand() * 0.9,
        sway: 0.6 + rand() * 1.1,
        scale: 0.72 + rand() * 0.72,
        color: new THREE.Color(palette[i % palette.length]),
      };
      this.slots.push(slot);
      this.mesh.setColorAt(i, slot.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public setTheme(palette: readonly number[], riseMode: boolean): void {
    this.riseMode = riseMode;
    const mat = this.mesh.material as THREE.ShaderMaterial;
    mat.uniforms.uRiseMode.value = riseMode ? 1 : 0;
    mat.blending = riseMode ? THREE.AdditiveBlending : THREE.NormalBlending;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.color.setHex(palette[i % palette.length], THREE.SRGBColorSpace);
      this.mesh.setColorAt(i, slot.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(
    dt: number,
    elapsed: number,
    sampleGroundY: (x: number, z: number) => number,
    focusX = 0,
    focusZ = 0,
  ): void {
    const d = this.dummy;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (this.riseMode) {
        s.y += dt * (s.speed * 1.25);
        s.x += dt * 0.45 * Math.sin(elapsed + s.phase);
        s.z -= dt * 0.35;
      } else {
        s.y -= dt * s.speed;
        s.x -= dt * 1.15;
        s.z += dt * 0.85;
      }
      const gx = s.x + Math.sin(elapsed * 1.6 + s.phase) * s.sway;
      const gz = s.z + Math.cos(elapsed * 1.3 + s.phase) * s.sway * 0.75;
      const floorY = sampleGroundY(gx, gz) + 0.15;
      const dx = Math.abs(s.x - focusX);
      const dz = Math.abs(s.z - focusZ);

      if (this.riseMode) {
        if (s.y > floorY + 13.5 || dx > 42 || dz > 42) {
          s.x = focusX - 36 + ((i * 19.3) % 72);
          s.z = focusZ - 36 + ((i * 23.7) % 72);
          s.y = sampleGroundY(s.x, s.z) + 0.25 + (i % 5) * 0.35;
        }
      } else if (s.y < floorY || dx > 42 || dz > 42) {
        s.x = focusX - 34 + ((i * 19.3) % 72);
        s.z = focusZ - 38 + ((i * 23.7) % 72);
        s.y = sampleGroundY(s.x, s.z) + 9.5 + (i % 7) * 0.9;
      }

      d.position.set(gx, s.y, gz);
      d.rotation.set(
        elapsed * 2.1 + s.phase,
        elapsed * 1.5 + s.phase * 0.7,
        Math.sin(elapsed * 2.8 + s.phase) * 0.9,
      );
      d.scale.setScalar(this.riseMode ? s.scale * 0.82 : s.scale);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
