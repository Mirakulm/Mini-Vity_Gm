import * as THREE from 'three';
import { getWalkableHeight } from '../world/TerrainHeightmap';

const _col0 = new THREE.Color();
const _col1 = new THREE.Color();

function lerpColor(hexA: number, hexB: number, t: number): [number, number, number] {
  _col0.setHex(hexA, THREE.SRGBColorSpace);
  _col1.setHex(hexB, THREE.SRGBColorSpace);
  _col0.lerp(_col1, t);
  return [_col0.r, _col0.g, _col0.b];
}

export class Stream3D {
  public readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly shadeAttr: THREE.BufferAttribute;
  private readonly cap: number;
  private count = 0;

  constructor(scene: THREE.Scene, additive: boolean, cap = 36000, order = 6) {
    this.cap = cap;
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.shadeAttr = new THREE.BufferAttribute(new Float32Array(cap * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('shade', this.shadeAttr);
    this.geo.setDrawRange(0, 0);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 shade;
        varying vec4 vShade;
        void main() {
          vShade = shade;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec4 vShade;
        void main() {
          gl_FragColor = vShade;
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.name = additive ? 'Stream3DAdditive' : 'Stream3DNormal';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  public v(x: number, y: number, z: number, r: number, g: number, b: number, a: number): void {
    const i = this.count;
    if (i >= this.cap) return;
    this.posAttr.setXYZ(i, x, y, z);
    this.shadeAttr.setXYZW(i, r, g, b, a);
    this.count++;
  }

  public tri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    colA: [number, number, number],
    alA: number,
    colC: [number, number, number] = colA,
    alC: number = alA,
  ): void {
    if (this.count + 3 > this.cap) return;
    this.v(a[0], a[1], a[2], colA[0], colA[1], colA[2], alA);
    this.v(b[0], b[1], b[2], colA[0], colA[1], colA[2], alA);
    this.v(c[0], c[1], c[2], colC[0], colC[1], colC[2], alC);
  }

  public quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    colAB: [number, number, number],
    alAB: number,
    colCD: [number, number, number] = colAB,
    alCD: number = alAB,
  ): void {
    if (this.count + 6 > this.cap) return;
    this.v(a[0], a[1], a[2], colAB[0], colAB[1], colAB[2], alAB);
    this.v(b[0], b[1], b[2], colAB[0], colAB[1], colAB[2], alAB);
    this.v(c[0], c[1], c[2], colCD[0], colCD[1], colCD[2], alCD);
    this.v(c[0], c[1], c[2], colCD[0], colCD[1], colCD[2], alCD);
    this.v(d[0], d[1], d[2], colCD[0], colCD[1], colCD[2], alCD);
    this.v(a[0], a[1], a[2], colAB[0], colAB[1], colAB[2], alAB);
  }

  /** Feathered multi-layer 3D tilted crescent sword slash ribbon */
  public slashArc3D(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    width: number,
    startAng: number,
    sweepAng: number,
    tiltX: number,
    tiltZ: number,
    innerHex: number,
    outerHex: number,
    alpha: number,
    steps = 26,
  ): void {
    const outerCol = lerpColor(outerHex, innerHex, 0.22);
    const coreCol = lerpColor(innerHex, 0xffffff, 0.65);
    const trailCol = lerpColor(outerHex, innerHex, 0.08);
    let prevOut: [number, number, number] = [0, 0, 0];
    let prevMid: [number, number, number] = [0, 0, 0];
    let prevIn: [number, number, number] = [0, 0, 0];
    let prevAlpha = 0;

    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const taper = Math.sin(k * Math.PI);
      const leadBias = Math.pow(k, 0.68); // Brighter near leading blade tip
      const a = startAng + k * sweepAng;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lxOut = ca * radius;
      const lzOut = sa * radius;
      const wCur = width * (0.20 + 0.80 * taper);
      const lxMid = ca * Math.max(0.28, radius - wCur * 0.24);
      const lzMid = sa * Math.max(0.28, radius - wCur * 0.24);
      const lxIn = ca * Math.max(0.20, radius - wCur);
      const lzIn = sa * Math.max(0.20, radius - wCur);

      const yOut = cy + lxOut * tiltX + lzOut * tiltZ;
      const yMid = cy + lxMid * tiltX + lzMid * tiltZ;
      const yIn = cy + lxIn * tiltX + lzIn * tiltZ;

      const curOut: [number, number, number] = [cx + lxOut, yOut, cz + lzOut];
      const curMid: [number, number, number] = [cx + lxMid, yMid, cz + lzMid];
      const curIn: [number, number, number] = [cx + lxIn, yIn, cz + lzIn];
      const curAlpha = alpha * taper * (0.42 + 0.58 * leadBias);

      if (i > 0) {
        const segA = (prevAlpha + curAlpha) * 0.5;
        // Thin luminous white-tinted blade spine
        this.quad(prevOut, curOut, curMid, prevMid, coreCol, segA * 0.92, outerCol, segA * 0.65);
        // Wide feathered translucent trail fading smoothly to 0
        this.quad(prevMid, curMid, curIn, prevIn, outerCol, segA * 0.52, trailCol, 0.0);
      }
      prevOut = curOut;
      prevMid = curMid;
      prevIn = curIn;
      prevAlpha = curAlpha;
    }
  }

  /** Terrain-conforming 3D magic circle / shockwave ring / Boss warning border */
  public groundRing3D(
    cx: number,
    cz: number,
    radius: number,
    width: number,
    hex: number,
    alpha: number,
    yOffset = 0.08,
    startAng = 0,
    sweepAng = Math.PI * 2,
    steps = 30,
  ): void {
    const col = lerpColor(hex, hex, 0);
    const rOut = radius + width * 0.5;
    const rIn = Math.max(0.05, radius - width * 0.5);
    let prevOut: [number, number, number] = [0, 0, 0];
    let prevIn: [number, number, number] = [0, 0, 0];

    for (let i = 0; i <= steps; i++) {
      const a = startAng + (i / steps) * sweepAng;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ox = cx + ca * rOut;
      const oz = cz + sa * rOut;
      const ix = cx + ca * rIn;
      const iz = cz + sa * rIn;
      const oy = getWalkableHeight(ox, oz) + yOffset;
      const iy = getWalkableHeight(ix, iz) + yOffset;
      const curOut: [number, number, number] = [ox, oy, oz];
      const curIn: [number, number, number] = [ix, iy, iz];
      if (i > 0) {
        this.quad(prevOut, curOut, curIn, prevIn, col, alpha, col, alpha * 0.72);
      }
      prevOut = curOut;
      prevIn = curIn;
    }
  }

  /** Terrain-conforming filled telegraph disc for Boss AoE progress */
  public groundDisc3D(
    cx: number,
    cz: number,
    radius: number,
    hex: number,
    alpha: number,
    yOffset = 0.06,
    steps = 26,
  ): void {
    if (radius <= 0.02 || alpha <= 0.005) return;
    const col = lerpColor(hex, hex, 0);
    const cy = getWalkableHeight(cx, cz) + yOffset;
    const center: [number, number, number] = [cx, cy, cz];
    let prev: [number, number, number] = [0, 0, 0];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = cx + Math.cos(a) * radius;
      const pz = cz + Math.sin(a) * radius;
      const cur: [number, number, number] = [px, getWalkableHeight(px, pz) + yOffset, pz];
      if (i > 0) {
        this.tri(center, prev, cur, col, alpha * 0.65, col, alpha);
      }
      prev = cur;
    }
  }

  /** Multi-ring Sacred Mandala / Dharma / Arcane Floor Magic Circle (0 extra draw calls!) */
  public magicCircle3D(
    cx: number,
    cz: number,
    radius: number,
    outerHex: number,
    innerHex: number,
    alpha: number,
    spin: number,
    yOffset = 0.09,
    starPoints = 6,
  ): void {
    if (radius <= 0.25 || alpha <= 0.01) return;
    // Outer twin runic rings
    this.groundRing3D(cx, cz, radius, Math.max(0.14, radius * 0.065), outerHex, alpha * 0.96, yOffset, 0, Math.PI * 2, 32);
    this.groundRing3D(cx, cz, radius * 0.84, Math.max(0.08, radius * 0.032), innerHex, alpha * 0.85, yOffset + 0.01, 0, Math.PI * 2, 28);
    this.groundRing3D(cx, cz, radius * 0.42, Math.max(0.07, radius * 0.028), outerHex, alpha * 0.78, yOffset + 0.015, 0, Math.PI * 2, 22);
    // Soft glowing center seal
    this.groundDisc3D(cx, cz, radius * 0.36, innerHex, alpha * 0.26, yOffset, 18);

    const colOut = lerpColor(outerHex, 0xffffff, 0.28);
    const colIn = lerpColor(innerHex, 0xffffff, 0.42);
    const cy = getWalkableHeight(cx, cz) + yOffset + 0.02;

    const addGroundBar = (ax: number, az: number, bx: number, bz: number, halfW: number, col: [number, number, number], al: number) => {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const px = (-dz / len) * halfW;
      const pz = (dx / len) * halfW;
      this.quad(
        [ax - px, cy, az - pz],
        [ax + px, cy, az + pz],
        [bx + px, cy, bz + pz],
        [bx - px, cy, bz - pz],
        col,
        al,
      );
    };

    // Inscribed twin rotated sacred star polygons (6-point hexagram or 8-point lotus mandala!)
    const starR = radius * 0.82;
    const barW = Math.max(0.045, radius * 0.026);
    const halfStep = starPoints === 8 ? 3 : 2;
    for (let i = 0; i < starPoints; i++) {
      const a0 = spin + (i / starPoints) * Math.PI * 2;
      const a1 = spin + ((i + halfStep) / starPoints) * Math.PI * 2;
      addGroundBar(
        cx + Math.cos(a0) * starR,
        cz + Math.sin(a0) * starR,
        cx + Math.cos(a1) * starR,
        cz + Math.sin(a1) * starR,
        barW,
        colIn,
        alpha * 0.92,
      );
    }

    // Outer rune compass ticks (12 or 16 sacred script dashes between double rings)
    const ticks = starPoints * 2;
    for (let i = 0; i < ticks; i++) {
      const a = -spin * 0.65 + (i / ticks) * Math.PI * 2;
      const r0 = radius * 0.85;
      const r1 = radius * 0.99;
      addGroundBar(
        cx + Math.cos(a) * r0,
        cz + Math.sin(a) * r0,
        cx + Math.cos(a) * r1,
        cz + Math.sin(a) * r1,
        barW * (i % 2 === 0 ? 1.35 : 0.72),
        colOut,
        alpha * (i % 2 === 0 ? 0.95 : 0.68),
      );
    }
  }

  /** Camera-facing 3D ribbon beam (light pillars, jagged lightning, dash rays) */
  public beam3D(
    a: [number, number, number],
    b: [number, number, number],
    w0: number,
    w1: number,
    camPos: THREE.Vector3,
    hex0: number,
    alpha0: number,
    hex1: number = hex0,
    alpha1: number = alpha0,
  ): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const vx = camPos.x - a[0];
    const vy = camPos.y - a[1];
    const vz = camPos.z - a[2];
    // Cross product dir x view
    let sx = dy * vz - dz * vy;
    let sy = dz * vx - dx * vz;
    let sz = dx * vy - dy * vx;
    const len = Math.hypot(sx, sy, sz) || 1;
    sx /= len;
    sy /= len;
    sz /= len;

    if (this.count + 12 > this.cap) return;
    const c0Core = lerpColor(hex0, 0xffffff, 0.42);
    const c0Edge = lerpColor(hex0, hex0, 0);
    const c1Core = lerpColor(hex1, 0xffffff, 0.42);
    const c1Edge = lerpColor(hex1, hex1, 0);

    const alX = a[0] + sx * w0;
    const alY = a[1] + sy * w0;
    const alZ = a[2] + sz * w0;
    const arX = a[0] - sx * w0;
    const arY = a[1] - sy * w0;
    const arZ = a[2] - sz * w0;

    const blX = b[0] + sx * w1;
    const blY = b[1] + sy * w1;
    const blZ = b[2] + sz * w1;
    const brX = b[0] - sx * w1;
    const brY = b[1] - sy * w1;
    const brZ = b[2] - sz * w1;

    // Left feathered half (edge -> bright center spine)
    this.v(alX, alY, alZ, c0Edge[0], c0Edge[1], c0Edge[2], 0);
    this.v(a[0], a[1], a[2], c0Core[0], c0Core[1], c0Core[2], alpha0);
    this.v(b[0], b[1], b[2], c1Core[0], c1Core[1], c1Core[2], alpha1);
    this.v(b[0], b[1], b[2], c1Core[0], c1Core[1], c1Core[2], alpha1);
    this.v(blX, blY, blZ, c1Edge[0], c1Edge[1], c1Edge[2], 0);
    this.v(alX, alY, alZ, c0Edge[0], c0Edge[1], c0Edge[2], 0);

    // Right feathered half (bright center spine -> edge)
    this.v(a[0], a[1], a[2], c0Core[0], c0Core[1], c0Core[2], alpha0);
    this.v(arX, arY, arZ, c0Edge[0], c0Edge[1], c0Edge[2], 0);
    this.v(brX, brY, brZ, c1Edge[0], c1Edge[1], c1Edge[2], 0);
    this.v(brX, brY, brZ, c1Edge[0], c1Edge[1], c1Edge[2], 0);
    this.v(b[0], b[1], b[2], c1Core[0], c1Core[1], c1Core[2], alpha1);
    this.v(a[0], a[1], a[2], c0Core[0], c0Core[1], c0Core[2], alpha0);
  }

  /** True 3D helical energy spiral wrapping around dashes, orbs & pillars */
  public helix3D(
    a: [number, number, number],
    b: [number, number, number],
    r0: number,
    r1: number,
    turns: number,
    width: number,
    camPos: THREE.Vector3,
    hex: number,
    alpha: number,
    phase = 0,
    steps = 26,
  ): void {
    const ax = b[0] - a[0];
    const ay = b[1] - a[1];
    const az = b[2] - a[2];
    const alen = Math.hypot(ax, ay, az) || 1;
    const dx = ax / alen;
    const dy = ay / alen;
    const dz = az / alen;
    const ref: [number, number, number] = Math.abs(dy) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    let ux = dy * ref[2] - dz * ref[1];
    let uy = dz * ref[0] - dx * ref[2];
    let uz = dx * ref[1] - dy * ref[0];
    const ulen = Math.hypot(ux, uy, uz) || 1;
    ux /= ulen;
    uy /= ulen;
    uz /= ulen;
    const wx = dy * uz - dz * uy;
    const wy = dz * ux - dx * uz;
    const wz = dx * uy - dy * ux;

    let prevPt: [number, number, number] = [0, 0, 0];
    let prevW = width * 0.4;
    let prevAlpha = 0;

    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const rad = r0 + (r1 - r0) * k;
      const ang = phase + k * turns * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = a[0] + ax * k + (ux * ca + wx * sa) * rad;
      const py = a[1] + ay * k + (uy * ca + wy * sa) * rad;
      const pz = a[2] + az * k + (uz * ca + wz * sa) * rad;
      const curPt: [number, number, number] = [px, py, pz];
      const env = Math.sin(k * Math.PI);
      const curW = width * (0.25 + 0.75 * env);
      const curAlpha = alpha * (0.2 + 0.8 * env);
      if (i > 0) {
        this.beam3D(prevPt, curPt, prevW, curW, camPos, hex, prevAlpha, hex, curAlpha);
      }
      prevPt = curPt;
      prevW = curW;
      prevAlpha = curAlpha;
    }
  }

  public finish(): void {
    this.geo.setDrawRange(0, this.count);
    this.mesh.visible = this.count > 0;
    if (this.count > 0) {
      this.posAttr.clearUpdateRanges();
      this.posAttr.addUpdateRange(0, this.count * 3);
      this.posAttr.needsUpdate = true;

      this.shadeAttr.clearUpdateRanges();
      this.shadeAttr.addUpdateRange(0, this.count * 4);
      this.shadeAttr.needsUpdate = true;
    }
    this.count = 0;
  }

  public dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
