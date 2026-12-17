import * as THREE from 'three';

type Vec3Tuple = [number, number, number];

const _col = new THREE.Color();

function hexToLinear(hex: number): Vec3Tuple {
  _col.setHex(hex, THREE.SRGBColorSpace);
  return [_col.r, _col.g, _col.b];
}

function shadeTuple(c: Vec3Tuple, factor: number): Vec3Tuple {
  return [c[0] * factor, c[1] * factor, c[2] * factor];
}

function add3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function mul3(a: Vec3Tuple, k: number): Vec3Tuple {
  return [a[0] * k, a[1] * k, a[2] * k];
}

function cross3(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function unit3(a: Vec3Tuple): Vec3Tuple {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export class SculptBuilder {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private k: number[] = [];
  private m: THREE.Matrix4 | null = null;
  private stack: (THREE.Matrix4 | null)[] = [];

  public push(
    x = 0,
    y = 0,
    z = 0,
    ry = 0,
    scale: number | Vec3Tuple = 1,
    rx = 0,
    rz = 0,
  ): this {
    this.stack.push(this.m);
    const mat = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    const s = Array.isArray(scale) ? scale : ([scale, scale, scale] as Vec3Tuple);
    mat.scale(new THREE.Vector3(s[0], s[1], s[2]));
    mat.setPosition(x, y, z);
    if (this.m) mat.premultiply(this.m);
    this.m = mat;
    return this;
  }

  public pop(): this {
    this.m = this.stack.pop() ?? null;
    return this;
  }

  private tr(pt: Vec3Tuple): Vec3Tuple {
    if (!this.m) return pt;
    const e = this.m.elements;
    const [x, y, z] = pt;
    return [
      x * e[0] + y * e[4] + z * e[8] + e[12],
      x * e[1] + y * e[5] + z * e[9] + e[13],
      x * e[2] + y * e[6] + z * e[10] + e[14],
    ];
  }

  public tri(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    colA: number | Vec3Tuple,
    kind = 0,
    colB: number | Vec3Tuple = colA,
    colC: number | Vec3Tuple = colA,
  ): this {
    const wa = this.tr(a);
    const wb = this.tr(b);
    const wc = this.tr(c);
    const norm = unit3(cross3(sub3(wb, wa), sub3(wc, wa)));
    const ca = typeof colA === 'number' ? hexToLinear(colA) : colA;
    const cb = typeof colB === 'number' ? hexToLinear(colB) : colB;
    const cc = typeof colC === 'number' ? hexToLinear(colC) : colC;
    this.p.push(...wa, ...wb, ...wc);
    this.n.push(...norm, ...norm, ...norm);
    this.c.push(...ca, ...cb, ...cc);
    this.k.push(kind, kind, kind);
    return this;
  }

  public quad(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    d: Vec3Tuple,
    col: number | Vec3Tuple,
    kind = 0,
    col2: number | Vec3Tuple = col,
  ): this {
    this.tri(a, b, c, col, kind, col, col2);
    this.tri(c, d, a, col2, kind, col2, col);
    return this;
  }

  public box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    kind = 0,
    bevel = 0,
    ry = 0,
  ): this {
    if (ry !== 0) {
      this.push(x, y, z, ry);
      this.box(0, 0, 0, w, h, d, col, kind, bevel, 0);
      return this.pop();
    }
    const baseCol = hexToLinear(col);
    const hx = w * 0.5;
    const hy = h * 0.5;
    const hz = d * 0.5;
    const e = Math.min(bevel, hx * 0.45, hy * 0.45, hz * 0.45);
    if (e <= 0.002) {
      const a0 = x - hx, a1 = x + hx;
      const b0 = y - hy, b1 = y + hy;
      const c0 = z - hz, c1 = z + hz;
      const p0: Vec3Tuple = [a0, b0, c0], p1: Vec3Tuple = [a1, b0, c0];
      const p2: Vec3Tuple = [a1, b0, c1], p3: Vec3Tuple = [a0, b0, c1];
      const p4: Vec3Tuple = [a0, b1, c0], p5: Vec3Tuple = [a1, b1, c0];
      const p6: Vec3Tuple = [a1, b1, c1], p7: Vec3Tuple = [a0, b1, c1];
      return this
        .quad(p1, p0, p4, p5, baseCol, kind)
        .quad(p2, p1, p5, p6, baseCol, kind)
        .quad(p3, p2, p6, p7, baseCol, kind)
        .quad(p0, p3, p7, p4, baseCol, kind)
        .quad(p7, p6, p5, p4, shadeTuple(baseCol, 1.04), kind)
        .quad(p0, p1, p2, p3, shadeTuple(baseCol, 0.85), kind);
    }

    // Chamfered/bevelled box to catch crisp rim highlights like Tideshift
    const inner = [hx - e, hy - e, hz - e];
    const outer = [hx, hy, hz];
    const pt = (sx: number, sy: number, sz: number, pushAxis: number): Vec3Tuple => [
      x + sx * (pushAxis === 0 ? outer[0] : inner[0]),
      y + sy * (pushAxis === 1 ? outer[1] : inner[1]),
      z + sz * (pushAxis === 2 ? outer[2] : inner[2]),
    ];

    // 6 faces
    this.quad(pt(1, -1, -1, 0), pt(1, -1, 1, 0), pt(1, 1, 1, 0), pt(1, 1, -1, 0), baseCol, kind);
    this.quad(pt(-1, -1, 1, 0), pt(-1, -1, -1, 0), pt(-1, 1, -1, 0), pt(-1, 1, 1, 0), baseCol, kind);
    this.quad(pt(-1, 1, 1, 1), pt(1, 1, 1, 1), pt(1, 1, -1, 1), pt(-1, 1, -1, 1), shadeTuple(baseCol, 1.04), kind);
    this.quad(pt(-1, -1, -1, 1), pt(1, -1, -1, 1), pt(1, -1, 1, 1), pt(-1, -1, 1, 1), shadeTuple(baseCol, 0.86), kind);
    this.quad(pt(-1, -1, 1, 2), pt(1, -1, 1, 2), pt(1, 1, 1, 2), pt(-1, 1, 1, 2), baseCol, kind);
    this.quad(pt(1, -1, -1, 2), pt(-1, -1, -1, 2), pt(-1, 1, -1, 2), pt(1, 1, -1, 2), baseCol, kind);

    // 12 bevelled edges
    const rimCol = shadeTuple(baseCol, 1.05);
    for (const sy of [-1, 1]) {
      this.quad(pt(-1, sy, 1, 2), pt(1, sy, 1, 2), pt(1, sy, 1, 1), pt(-1, sy, 1, 1), sy > 0 ? rimCol : baseCol, kind);
      this.quad(pt(1, sy, -1, 2), pt(-1, sy, -1, 2), pt(-1, sy, -1, 1), pt(1, sy, -1, 1), sy > 0 ? rimCol : baseCol, kind);
      this.quad(pt(1, sy, -1, 1), pt(1, sy, 1, 1), pt(1, sy, 1, 0), pt(1, sy, -1, 0), sy > 0 ? rimCol : baseCol, kind);
      this.quad(pt(-1, sy, 1, 1), pt(-1, sy, -1, 1), pt(-1, sy, -1, 0), pt(-1, sy, 1, 0), sy > 0 ? rimCol : baseCol, kind);
    }
    this.quad(pt(1, -1, 1, 0), pt(1, -1, 1, 2), pt(1, 1, 1, 2), pt(1, 1, 1, 0), rimCol, kind);
    this.quad(pt(-1, -1, 1, 2), pt(-1, -1, 1, 0), pt(-1, 1, 1, 0), pt(-1, 1, 1, 2), rimCol, kind);
    this.quad(pt(1, -1, -1, 2), pt(1, -1, -1, 0), pt(1, 1, -1, 0), pt(1, 1, -1, 2), rimCol, kind);
    this.quad(pt(-1, -1, -1, 0), pt(-1, -1, -1, 2), pt(-1, 1, -1, 2), pt(-1, 1, -1, 0), rimCol, kind);

    // 8 chamfered corners
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pX = pt(sx, sy, sz, 0);
          const pY = pt(sx, sy, sz, 1);
          const pZ = pt(sx, sy, sz, 2);
          if (sx * sy * sz > 0) this.tri(pX, pZ, pY, rimCol, kind);
          else this.tri(pX, pY, pZ, rimCol, kind);
        }
      }
    }
    return this;
  }

  public lathe(
    x: number,
    y: number,
    z: number,
    profile: Array<[number, number, number?, number?, number?, number?]>,
    segments: number,
    col: number,
    kind = 0,
    phase = 0,
    arc = Math.PI * 2,
  ): this {
    let prev: Vec3Tuple[] | null = null;
    let prevCol = hexToLinear(col);
    for (const row of profile) {
      const h = row[0];
      const rx = row[1];
      const rz = row[2] ?? rx;
      const dx = row[3] ?? 0;
      const dz = row[4] ?? 0;
      const rowCol = row[5] !== undefined ? hexToLinear(row[5]) : hexToLinear(col);
      const ring: Vec3Tuple[] = [];
      for (let i = 0; i <= segments; i++) {
        const a = phase + (arc * i) / segments;
        ring.push([x + dx + Math.sin(a) * rx, y + h, z + dz + Math.cos(a) * rz]);
      }
      if (prev) {
        for (let i = 0; i < segments; i++) {
          if (prev[i][0] !== prev[i + 1][0] || prev[i][2] !== prev[i + 1][2]) {
            this.tri(prev[i], prev[i + 1], ring[i + 1], prevCol, kind, prevCol, rowCol);
          }
          if (rx !== 0 || rz !== 0) {
            this.tri(ring[i + 1], ring[i], prev[i], rowCol, kind, rowCol, prevCol);
          }
        }
      }
      prev = ring;
      prevCol = rowCol;
    }
    return this;
  }

  public cyl(
    x: number,
    y: number,
    z: number,
    rBottom: number,
    rTop: number,
    h: number,
    col: number,
    segments = 10,
    kind = 0,
    phase = 0,
    cap = true,
  ): this {
    const profile: Array<[number, number, number?, number?, number?, number?]> = [
      [0, rBottom],
      [h, rTop],
    ];
    if (cap && rBottom > 0) profile.unshift([0, 0]);
    if (cap && rTop > 0) profile.push([h, 0]);
    return this.lathe(x, y, z, profile, segments, col, kind, phase);
  }

  public ball(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    col: number,
    segments = 12,
    rings = 7,
    kind = 0,
  ): this {
    const base = hexToLinear(col);
    const prof: Array<[number, number, number?, number?, number?, number?]> = [];
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const a = (t - 0.5) * Math.PI;
      const s = i === 0 || i === rings ? 0 : Math.cos(a);
      const grad = 0.88 + 0.16 * t;
      prof.push([Math.sin(a) * ry, s * rx, s * rz, 0, 0, undefined]);
      void grad;
    }
    void base;
    return this.lathe(x, y, z, prof, segments, col, kind);
  }

  public beam(
    a: Vec3Tuple,
    b: Vec3Tuple,
    r0: number,
    r1: number,
    col: number,
    segments = 7,
    kind = 0,
    cap = false,
  ): this {
    const dir = unit3(sub3(b, a));
    const ref: Vec3Tuple = Math.abs(dir[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0];
    const u = unit3(cross3(dir, ref));
    const v = cross3(dir, u);
    const lcol = hexToLinear(col);
    let prev1: Vec3Tuple = [0, 0, 0];
    let prev2: Vec3Tuple = [0, 0, 0];
    for (let i = 0; i <= segments; i++) {
      const f = (Math.PI * 2 * i) / segments;
      const q = add3(mul3(u, Math.cos(f)), mul3(v, Math.sin(f)));
      const p1 = add3(a, mul3(q, r0));
      const p2 = add3(b, mul3(q, r1));
      if (i > 0) {
        if (r0 > 0) this.tri(prev1, p1, p2, lcol, kind);
        if (r1 > 0) this.tri(p2, prev2, prev1, lcol, kind);
        if (cap) {
          if (r0 > 0) this.tri(a, p1, prev1, lcol, kind);
          if (r1 > 0) this.tri(b, prev2, p2, lcol, kind);
        }
      }
      prev1 = p1;
      prev2 = p2;
    }
    return this;
  }

  public torus(
    x: number,
    y: number,
    z: number,
    radius: number,
    tube: number,
    col: number,
    kind = 0,
    n = 32,
    m = 6,
    plane: 'xz' | 'xy' = 'xz',
  ): this {
    const lcol = hexToLinear(col);
    let prev: Vec3Tuple[] | null = null;
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * Math.PI * 2;
      const u = Math.sin(f);
      const v = Math.cos(f);
      const ring: Vec3Tuple[] = [];
      for (let j = 0; j <= m; j++) {
        const b = (j / m) * Math.PI * 2;
        const d = radius + tube * Math.cos(b);
        const h = tube * Math.sin(b);
        if (plane === 'xy') ring.push([x + d * u, y + d * v, z + h]);
        else ring.push([x + d * u, y + h, z + d * v]);
        if (i > 0 && j > 0 && prev) {
          this.quad(prev[j - 1], prev[j], ring[j], ring[j - 1], lcol, kind);
        }
      }
      prev = ring;
    }
    return this;
  }

  public crystal(
    x: number,
    y: number,
    z: number,
    radius: number,
    halfHeight: number,
    colBottom: number,
    colTop: number,
    kind = 3,
    sides = 6,
  ): this {
    const cb = hexToLinear(colBottom);
    const mid = shadeTuple(cb, 1.15);
    const ct = hexToLinear(colTop);
    const apex: Vec3Tuple = [x, y + halfHeight, z];
    const nadir: Vec3Tuple = [x, y - halfHeight, z];
    const upY = y + halfHeight * 0.25;
    const loY = y - halfHeight * 0.25;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const u0: Vec3Tuple = [x + Math.cos(a0) * radius, upY, z + Math.sin(a0) * radius];
      const u1: Vec3Tuple = [x + Math.cos(a1) * radius, upY, z + Math.sin(a1) * radius];
      const d0: Vec3Tuple = [x + Math.cos(a0) * radius * 0.85, loY, z + Math.sin(a0) * radius * 0.85];
      const d1: Vec3Tuple = [x + Math.cos(a1) * radius * 0.85, loY, z + Math.sin(a1) * radius * 0.85];
      this.tri(u0, apex, u1, mid, kind, ct, mid);
      this.quad(d0, u0, u1, d1, cb, kind, mid);
      this.tri(nadir, d0, d1, shadeTuple(cb, 0.9), kind, cb, cb);
    }
    return this;
  }

  public buildGeometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('kind', new THREE.Float32BufferAttribute(this.k, 1));
    g.computeBoundingSphere();
    return g;
  }

  public mount(parent: THREE.Object3D, material: THREE.Material, name = 'SculptMesh'): THREE.Mesh {
    const mesh = new THREE.Mesh(this.buildGeometry(), material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
}
