// E:\KISA_racing\js\renderer3d.js
// Bespoke WebGL2 Stylized Motorsport Renderer (Circuit Superstars x art of rally aesthetic)
// - 100% Restored V1 Approved Cars, Pure F1 Asphalt Track, Rolling Meadow Hills & Golden-Hour Atmosphere
// - Real CC0 Artist-Modeled .glb Architecture & Nature Assets (Kenney Racing Kit + Nature Kit)
// - Upgraded 4096x4096 Forward-Biased 9-Tap PCF Soft Shadow Map + Matte/Glossy Material Split

window.KISARenderer3D = (function () {
  'use strict';

  const M4 = {
    identity() {
      const m = new Float32Array(16);
      m[0] = m[5] = m[10] = m[15] = 1;
      return m;
    },
    multiply(a, b, out = new Float32Array(16)) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
      const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
      const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      for (let i = 0; i < 4; i++) {
        const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
        out[i * 4]     = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      }
      return out;
    },
    perspective(fovRad, aspect, near, far) {
      const f = 1.0 / Math.tan(fovRad * 0.5);
      const nf = 1.0 / (near - far);
      const m = new Float32Array(16);
      m[0] = f / aspect;
      m[5] = f;
      m[10] = (far + near) * nf;
      m[11] = -1;
      m[14] = 2 * far * near * nf;
      return m;
    },
    ortho(left, right, bottom, top, near, far) {
      const lr = 1 / (left - right);
      const bt = 1 / (bottom - top);
      const nf = 1 / (near - far);
      const m = new Float32Array(16);
      m[0] = -2 * lr;
      m[5] = -2 * bt;
      m[10] = 2 * nf;
      m[12] = (left + right) * lr;
      m[13] = (top + bottom) * bt;
      m[14] = (far + near) * nf;
      m[15] = 1;
      return m;
    },
    lookAt(eye, center, up) {
      let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
      let len = Math.hypot(zx, zy, zz) || 1;
      zx /= len; zy /= len; zz /= len;
      let xx = up[1] * zz - up[2] * zy;
      let xy = up[2] * zx - up[0] * zz;
      let xz = up[0] * zy - up[1] * zx;
      len = Math.hypot(xx, xy, xz) || 1;
      xx /= len; xy /= len; xz /= len;
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;
      const m = new Float32Array(16);
      m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
      m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
      m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
      m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
      m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
      m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
      m[15] = 1;
      return m;
    },
    composeTRS(x, y, z, yaw, pitch, roll, sx, sy, sz, out = new Float32Array(16)) {
      const h = -yaw;
      const ch = Math.cos(h), sh = Math.sin(h);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);

      const fx = ch * cp, fy = -sp, fz = sh * cp;
      const u1x = ch * sp, u1y = cp, u1z = sh * sp;
      const r0x = -sh, r0y = 0, r0z = ch;

      const ux = u1x * cr + r0x * sr;
      const uy = u1y * cr + r0y * sr;
      const uz = u1z * cr + r0z * sr;

      const rx = -u1x * sr + r0x * cr;
      const ry = -u1y * sr + r0y * cr;
      const rz = -u1z * sr + r0z * cr;

      out[0] = fx * sx; out[1] = fy * sx; out[2] = fz * sx; out[3] = 0;
      out[4] = ux * sy; out[5] = uy * sy; out[6] = uz * sy; out[7] = 0;
      out[8] = rx * sz; out[9] = ry * sz; out[10] = rz * sz; out[11] = 0;
      out[12] = x;      out[13] = y;      out[14] = z;      out[15] = 1;
      return out;
    },
    projectPoint(vp, x, y, z, width, height) {
      const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
      const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
      const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      if (cw <= 0.1) return null;
      const ndcX = cx / cw;
      const ndcY = cy / cw;
      return {
        x: (ndcX * 0.5 + 0.5) * width,
        y: (0.5 - ndcY * 0.5) * height,
        w: cw
      };
    }
  };

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // UV Coordinates in 2048x1024 Signage & Solid Swatch Atlas:
  // - UV_SOLID is pure #FFFFFF so terrain, cars, curbs & untextured GLB parts keep 100% pure un-muddied albedo!
  const UV_SOLID      = [0.02, 0.90, 0.10, 0.98];
  const UV_CHECKERS   = [0.02, 0.60, 0.24, 0.84];
  const UV_BANNER_GP  = [0.28, 0.60, 0.98, 0.77];
  const UV_BANNER_SUB = [0.28, 0.80, 0.98, 0.97];
  const UV_TEAM_BANNERS = [0, 1, 2, 3, 4, 5].map(i => [
    0.02,
    (i * 92 + 10) / 1024,
    0.98,
    ((i + 1) * 92 - 10) / 1024
  ]);

  const GLB_MODEL_LIST = [
    'pitsGarage.glb', 'pitsGarageCorner.glb', 'pitsOffice.glb', 'pitsOfficeCorner.glb',
    'pitsOfficeRoof.glb', 'radarEquipment.glb',
    'grandStandCovered.glb', 'grandStandAwning.glb', 'grandStandCoveredRound.glb',
    'overheadLights.glb', 'overheadRoundColored.glb',
    'bannerTowerRed.glb', 'tent.glb', 'tentLong.glb', 'tentClosed.glb',
    'billboard.glb', 'billboardLow.glb',
    'lightPostLarge.glb', 'lightPostModern.glb',
    'flagCheckers.glb', 'flagRed.glb', 'flagGreen.glb',
    'pylon.glb', 'barrierRed.glb', 'barrierWhite.glb',
    'starPine1.glb', 'starPine3.glb',
    'tree_pineTallA_detailed.glb', 'tree_pineTallB_detailed.glb',
    'tree_pineTallC_detailed.glb', 'tree_pineTallD_detailed.glb',
    'tree_pineRoundA.glb', 'tree_pineRoundB.glb', 'tree_pineRoundC.glb',
    'tree_detailed.glb', 'tree_detailed_fall.glb', 'tree_oak.glb', 'tree_oak_fall.glb',
    'tree_pineSmallA.glb', 'tree_pineSmallB.glb',
    'rock_largeA.glb', 'rock_largeB.glb', 'rock_largeC.glb',
    'stone_largeA.glb', 'stone_largeB.glb', 'stone_tallA.glb', 'stone_tallB.glb',
    'plant_bushDetailed.glb', 'plant_bushLarge.glb',
    'flower_yellowA.glb', 'flower_redA.glb',
    'tent_detailedOpen.glb', 'campfire_stones.glb', 'log_stackLarge.glb', 'canoe.glb'
  ];

  class MeshBuilder {
    constructor() {
      this.pos = [];
      this.norm = [];
      this.uv = [];
      this.col = [];
      this.idx = [];
    }
    addVertex(px, py, pz, nx, ny, nz, u, v, r, g, b, a = 1) {
      const i = this.pos.length / 3;
      this.pos.push(px, py, pz);
      this.norm.push(nx, ny, nz);
      this.uv.push(u, v);
      this.col.push(r, g, b, a);
      return i;
    }
    addQuad(p0, p1, p2, p3, rgb, uvRect = UV_SOLID, alpha = 1) {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const [u0, v0, u1, v1] = uvRect;
      const i0 = this.addVertex(p0[0], p0[1], p0[2], nx, ny, nz, u0, v0, rgb[0], rgb[1], rgb[2], alpha);
      const i1 = this.addVertex(p1[0], p1[1], p1[2], nx, ny, nz, u1, v0, rgb[0], rgb[1], rgb[2], alpha);
      const i2 = this.addVertex(p2[0], p2[1], p2[2], nx, ny, nz, u1, v1, rgb[0], rgb[1], rgb[2], alpha);
      const i3 = this.addVertex(p3[0], p3[1], p3[2], nx, ny, nz, u0, v1, rgb[0], rgb[1], rgb[2], alpha);
      this.idx.push(i0, i1, i2, i0, i2, i3);
    }
    addSculptBox(cx, cy, cz, sx, sy, sz, rgb, topScaleX = 1, topScaleZ = 1, frontTaperZ = 1, alpha = 1) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const b0 = [cx - hx, cy - hy, cz - hz];
      const b1 = [cx + hx, cy - hy, cz - hz * frontTaperZ];
      const b2 = [cx + hx, cy - hy, cz + hz * frontTaperZ];
      const b3 = [cx - hx, cy - hy, cz + hz];

      const t0 = [cx - hx * topScaleX, cy + hy, cz - hz * topScaleZ];
      const t1 = [cx + hx * topScaleX, cy + hy, cz - hz * topScaleZ * frontTaperZ];
      const t2 = [cx + hx * topScaleX, cy + hy, cz + hz * topScaleZ * frontTaperZ];
      const t3 = [cx - hx * topScaleX, cy + hy, cz + hz * topScaleZ];

      this.addQuad(t0, t3, t2, t1, rgb, UV_SOLID, alpha);
      this.addQuad(b0, b1, b2, b3, rgb, UV_SOLID, alpha);
      this.addQuad(b1, t1, t2, b2, rgb, UV_SOLID, alpha);
      this.addQuad(b3, t3, t0, b0, rgb, UV_SOLID, alpha);
      this.addQuad(b2, t2, t3, b3, rgb, UV_SOLID, alpha);
      this.addQuad(b0, t0, t1, b1, rgb, UV_SOLID, alpha);
    }
    addCylinderZ(cx, cy, cz, radius, widthZ, segments, tireRgb, rimRgb) {
      const hz = widthZ * 0.5;
      for (let s = 0; s < segments; s++) {
        const a0 = (s / segments) * Math.PI * 2;
        const a1 = ((s + 1) / segments) * Math.PI * 2;
        const x0 = cx + Math.cos(a0) * radius, y0 = cy + Math.sin(a0) * radius;
        const x1 = cx + Math.cos(a1) * radius, y1 = cy + Math.sin(a1) * radius;
        this.addQuad([x0, y0, cz - hz], [x1, y1, cz - hz], [x1, y1, cz + hz], [x0, y0, cz + hz], tireRgb);
        const rIn = radius * 0.62;
        const rx0 = cx + Math.cos(a0) * rIn, ry0 = cy + Math.sin(a0) * rIn;
        const rx1 = cx + Math.cos(a1) * rIn, ry1 = cy + Math.sin(a1) * rIn;
        this.addQuad([rx0, ry0, cz + hz], [x0, y0, cz + hz], [x1, y1, cz + hz], [rx1, ry1, cz + hz], tireRgb);
        this.addQuad([rx1, ry1, cz - hz], [x1, y1, cz - hz], [x0, y0, cz - hz], [rx0, ry0, cz - hz], tireRgb);
        const iC1 = this.addVertex(cx, cy, cz + hz + 0.01, 0, 0, 1, 0.05, 0.95, rimRgb[0], rimRgb[1], rimRgb[2], 1);
        const iA1 = this.addVertex(rx0, ry0, cz + hz + 0.01, 0, 0, 1, 0.05, 0.95, rimRgb[0], rimRgb[1], rimRgb[2], 1);
        const iB1 = this.addVertex(rx1, ry1, cz + hz + 0.01, 0, 0, 1, 0.05, 0.95, rimRgb[0], rimRgb[1], rimRgb[2], 1);
        this.idx.push(iC1, iA1, iB1);

        const iC2 = this.addVertex(cx, cy, cz - hz - 0.01, 0, 0, -1, 0.05, 0.95, rimRgb[0], rimRgb[1], rimRgb[2], 1);
        const iA2 = this.addVertex(rx1, ry1, cz - hz - 0.01, 0, 0, -1, 0.05, 0.95, rimRgb[0], rimRgb[1], rimRgb[2], 1);
        const iB2 = this.addVertex(rx0, ry0, cz - hz - 0.01, 0, 0, -1, 0.05, 0.95, rimRgb[0], rimRgb[1], rimRgb[2], 1);
        this.idx.push(iC2, iA2, iB2);
      }
    }
    addEllipticConeY(cx, baseY, cz, rxBot, rzBot, rxTop, rzTop, height, segments, rgb) {
      for (let s = 0; s < segments; s++) {
        const a0 = (s / segments) * Math.PI * 2;
        const a1 = ((s + 1) / segments) * Math.PI * 2;
        const p0 = [cx + Math.cos(a0) * rxBot, baseY, cz + Math.sin(a0) * rzBot];
        const p1 = [cx + Math.cos(a1) * rxBot, baseY, cz + Math.sin(a1) * rzBot];
        const p2 = [cx + Math.cos(a1) * rxTop, baseY + height, cz + Math.sin(a1) * rzTop];
        const p3 = [cx + Math.cos(a0) * rxTop, baseY + height, cz + Math.sin(a0) * rzTop];
        this.addQuad(p0, p3, p2, p1, rgb);
      }
    }
    upload(gl) {
      if (this.idx.length === 0) {
        return { vao: null, bufs: [], count: 0, type: gl.UNSIGNED_SHORT };
      }
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bufs = [];
      const bindAttr = (loc, data, size) => {
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        bufs.push(buf);
      };
      bindAttr(0, this.pos, 3);
      bindAttr(1, this.norm, 3);
      bindAttr(2, this.uv, 2);
      bindAttr(3, this.col, 4);

      const ibo = gl.createBuffer();
      const useU32 = this.pos.length / 3 > 65530;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        useU32 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
        gl.STATIC_DRAW
      );
      bufs.push(ibo);
      gl.bindVertexArray(null);
      return {
        vao,
        bufs,
        count: this.idx.length,
        type: useU32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
      };
    }
  }

  function destroyMesh(gl, mesh) {
    if (!mesh) return;
    if (mesh.vao) gl.deleteVertexArray(mesh.vao);
    if (mesh.bufs) mesh.bufs.forEach(b => gl.deleteBuffer(b));
  }

  function compileShader(gl, vsSrc, fsSrc) {
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error('Shader compile error: ' + gl.getShaderInfoLog(sh));
      }
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Program link error: ' + gl.getProgramInfoLog(prog));
    }
    return prog;
  }

  // Restored V1 Pure F1 Track Texture (NO highway center dashed lines!)
  function createTrackTexture(gl, isMobile) {
    const cv = document.createElement('canvas');
    cv.width = isMobile ? 512 : 1024;
    cv.height = isMobile ? 512 : 1024;
    const ctx = cv.getContext('2d');
    if (isMobile) ctx.scale(0.5, 0.5);

    ctx.fillStyle = '#2B303A';
    ctx.fillRect(0, 0, 512, 1024);

    const tarmacGrains = isMobile ? 3200 : 28000;
    for (let i = 0; i < tarmacGrains; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 1024;
      const v = 36 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
      ctx.fillRect(x, y, isMobile ? 3 : 2, isMobile ? 3 : 2);
    }
    const gradTarmac = ctx.createLinearGradient(60, 0, 452, 0);
    gradTarmac.addColorStop(0.0, 'rgba(255,255,255,0.03)');
    gradTarmac.addColorStop(0.28, 'rgba(15,18,24,0.22)');
    gradTarmac.addColorStop(0.50, 'rgba(20,24,30,0.14)');
    gradTarmac.addColorStop(0.72, 'rgba(15,18,24,0.22)');
    gradTarmac.addColorStop(1.0, 'rgba(255,255,255,0.03)');
    ctx.fillStyle = gradTarmac;
    ctx.fillRect(0, 0, 512, 1024);

    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(14, 0, 11, 1024);
    ctx.fillRect(487, 0, 11, 1024);

    const gradMud = ctx.createLinearGradient(512, 0, 1024, 0);
    gradMud.addColorStop(0.0, '#8C6239');
    gradMud.addColorStop(0.18, '#734B28');
    gradMud.addColorStop(0.50, '#5C3A1E');
    gradMud.addColorStop(0.82, '#734B28');
    gradMud.addColorStop(1.0, '#8C6239');
    ctx.fillStyle = gradMud;
    ctx.fillRect(512, 0, 512, 1024);

    const mudGrains = isMobile ? 3600 : 32000;
    for (let i = 0; i < mudGrains; i++) {
      const x = 512 + Math.random() * 512;
      const y = Math.random() * 1024;
      const dark = Math.random() < 0.55;
      ctx.fillStyle = dark ? 'rgba(42,24,10,0.28)' : 'rgba(208,166,112,0.24)';
      ctx.fillRect(x, y, 2 + Math.random() * 3, 3 + Math.random() * 6);
    }
    ctx.fillStyle = 'rgba(34, 19, 8, 0.30)';
    ctx.fillRect(635, 0, 38, 1024);
    ctx.fillRect(855, 0, 38, 1024);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  // Crisp Signage, AI Team Garage Fascia & Checkered Flag Atlas (with pure #FFFFFF swatch at UV_SOLID!)
  function createSignageAtlasTexture(gl, teams, cars, isMobile) {
    const cv = document.createElement('canvas');
    cv.width = isMobile ? 1024 : 2048;
    cv.height = isMobile ? 512 : 1024;
    const ctx = cv.getContext('2d');
    if (isMobile) ctx.scale(0.5, 0.5);

    // Pure white base so UV_SOLID [0.02..0.10, 0.90..0.98] is 100% pure #FFFFFF
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 2048, 1024);

    // 1. Up to 6 AI Team Pit Garage Fascia Banners (y = 0..552; clamped to 6 so y >= 552 atlas slots stay intact)
    teams.slice(0, 6).forEach((tm, idx) => {
      const y0 = idx * 92;
      const tCars = (cars || []).filter(c => c.teamIdx === idx);
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, y0, 2048, 90);
      ctx.fillStyle = tm.primary;
      ctx.fillRect(0, y0, 64, 90);
      ctx.fillRect(1984, y0, 64, 90);
      ctx.fillRect(0, y0 + 78, 2048, 12);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '900 42px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const c0 = tCars[0]?.num || '01', c1 = tCars[1]?.num || '02';
      ctx.fillText(`#${c0} · #${c1}   ${tm.name.toUpperCase()}   ·   AI INFINITE ARENA`, 1024, y0 + 42);
    });

    // 2. Crisp Racing Checkerboard Tile for flagCheckers.glb [0.02..0.24, 0.60..0.84]
    const cx0 = 20, cy0 = 600, cw = 480, ch = 264;
    const cols = 8, rows = 6;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#111827';
        ctx.fillRect(cx0 + (c * cw) / cols, cy0 + (r * ch) / rows, cw / cols + 1, ch / rows + 1);
      }
    }

    // 3. Championship Billboard Banner [0.28..0.98, 0.60..0.77]
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(550, 600, 1460, 195);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(550, 600, 1460, 16);
    ctx.fillRect(550, 779, 1460, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 58px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('B站 AI 无限竞技场 · GRAND PRIX', 1280, 702);

    // 4. AI Teams Trackside Sponsor Board [0.28..0.98, 0.80..0.97]
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(550, 810, 1460, 190);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(550, 810, 1460, 14);
    ctx.fillRect(550, 986, 1460, 14);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 38px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText('CLAUDE · DEEPSEEK · GPT · GEMINI · GROK · DOUBAO  |  裁判长: 千问', 1280, 908);

    // Re-guarantee pure white swatch at UV_SOLID [0.02..0.10, 0.90..0.98]
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 890, 260, 134);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  // Crisp 2048x2048 AI Team Car Livery & 12-or-24-Car FIA Number Roundel Atlas!
  function getCarNumberTileUV(carId, totalCars) {
    const dense = (totalCars || 0) > 12;
    const cols = dense ? 8 : 6;
    const rows = dense ? 3 : 2;
    const tileW = dense ? 250 : 336;
    const tileH = dense ? 176 : 265;
    const padX = dense ? 12 : 18;
    const padY = dense ? 10 : 16;
    const col = carId % cols;
    const row = Math.floor(carId / cols) % rows;
    const x0 = 24 + col * tileW + padX;
    const y0 = 1270 + row * tileH + padY;
    const w = tileW - padX * 2, h = (dense ? 174 : 264) - padY * 2;
    return [x0 / 2048, y0 / 2048, (x0 + w) / 2048, (y0 + h) / 2048];
  }

  function createCarLiveryAtlasTexture(gl, teams, cars, isMobile) {
    const S = 2048;
    const cv = document.createElement('canvas');
    cv.width = isMobile ? 1024 : 2048;
    cv.height = isMobile ? 1024 : 2048;
    const ctx = cv.getContext('2d');
    if (isMobile) ctx.scale(0.5, 0.5);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, S, S);

    const bh = Math.round(S * 0.10); // 205px per team band (v in [idx*0.10 .. (idx+1)*0.10])

    // Band 0: CLAUDE (2020 Shelby GT500 — Pure Warm Amber-Orange #F27D42 + Twin Ivory Shelby Racing Stripes)
    {
      const y0 = 0 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#F27D42';
      ctx.fillRect(0, y0, S, bh);
      const sw = bh * 0.068, gap = bh * 0.022;
      ctx.fillStyle = '#FFF7ED';
      ctx.fillRect(0, mid - gap - sw, S, sw);
      ctx.fillRect(0, mid + gap, S, sw);
    }

    // Band 1: DEEPSEEK (2019 Camaro ZL1 1LE — Pure Whale-Ocean Royal Blue #2563EB + Satin Carbon 1LE Hood + Glacier Cyan #38BDF8 Spears)
    {
      const y0 = 1 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#2563EB';
      ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#1C2028';
      ctx.fillRect(S * 0.57, mid - bh * 0.19, S * 0.36, bh * 0.38);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(S * 0.10, mid - bh * 0.225, S * 0.85, bh * 0.035);
      ctx.fillRect(S * 0.10, mid + bh * 0.190, S * 0.85, bh * 0.035);
    }

    // Band 2: GPT (F1 Mercedes W13 — OpenAI Emerald #10B981 Works F1 + Crisp Pearl White Nosecone & Center Spine)
    {
      const y0 = 2 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#10B981';
      ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(S * 0.55, mid - bh * 0.10, S * 0.45, bh * 0.20);
      ctx.fillRect(S * 0.15, mid - bh * 0.055, S * 0.42, bh * 0.11);
    }

    // Band 3: GEMINI (Hellcat Jailbreak HPE1000 — Nebula Violet #7C3AED + Matte Black Hood + Dual-Star Magenta/Cyan Stripes)
    {
      const y0 = 3 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#7C3AED';
      ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#18181E';
      ctx.fillRect(S * 0.56, mid - bh * 0.20, S * 0.39, bh * 0.40);
      ctx.fillStyle = '#E879F9';
      ctx.fillRect(S * 0.06, mid - bh * 0.058, S * 0.50, bh * 0.040);
      ctx.fillRect(S * 0.56, mid - bh * 0.235, S * 0.39, bh * 0.035);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(S * 0.06, mid + bh * 0.018, S * 0.50, bh * 0.040);
      ctx.fillRect(S * 0.56, mid + bh * 0.200, S * 0.39, bh * 0.035);
    }

    // Band 4: GROK (Tesla Cybertruck — Pure Authentic Brushed Cold-Rolled Stainless Steel with fine brushed grain!)
    {
      const y0 = 4 * bh;
      ctx.fillStyle = '#C7D0D9';
      ctx.fillRect(0, y0, S, bh);
      for (let i = 0; i < 420; i++) {
        const gy = y0 + Math.random() * bh;
        ctx.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(30,41,59,0.05)';
        ctx.fillRect(0, gy, S, 1.2);
      }
    }

    // Band 5: DOUBAO (Toyota GR Yaris WRC — Works Diagonal Livery: Crisp White Nose + Gold Slash + Energetic Cyan #06B6D4 Rear!)
    {
      const y0 = 5 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#06B6D4';
      ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(S * 0.50, y0);
      ctx.lineTo(S, y0);
      ctx.lineTo(S, y0 + bh);
      ctx.lineTo(S * 0.50, y0 + bh);
      ctx.lineTo(S * 0.62, mid);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(S * 0.44, y0);
      ctx.lineTo(S * 0.51, y0);
      ctx.lineTo(S * 0.63, mid);
      ctx.lineTo(S * 0.51, y0 + bh);
      ctx.lineTo(S * 0.44, y0 + bh);
      ctx.lineTo(S * 0.56, mid);
      ctx.closePath();
      ctx.fill();
    }

    // 12 (6x2) or up to 24 (8x3) FIA Motorsport Car Number Roundels at y = 1270..1800
    const denseRoundels = (cars || []).length > 12;
    const rCols = denseRoundels ? 8 : 6;
    const rTileW = denseRoundels ? 250 : 336;
    const rTileH = denseRoundels ? 174 : 264;
    const rStepY = denseRoundels ? 176 : 265;
    const rScale = denseRoundels ? 0.68 : 1.0;
    (cars || []).slice(0, denseRoundels ? 24 : 12).forEach((car, idx) => {
      const col = idx % rCols;
      const row = Math.floor(idx / rCols);
      const bx = 24 + col * rTileW;
      const by = 1270 + row * rStepY;
      const bw = rTileW, bhTile = rTileH;
      const tm = teams[car.teamIdx] || teams[0];
      const isWingman = car.carIndexInTeam === 1;

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(bx + 10 * rScale, by + 8 * rScale, bw - 20 * rScale, bhTile - 16 * rScale, 26 * rScale);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.roundRect(bx + 18 * rScale, by + 16 * rScale, bw - 36 * rScale, bhTile - 32 * rScale, 20 * rScale);
      ctx.fill();

      ctx.fillStyle = tm.primary;
      ctx.beginPath();
      ctx.roundRect(bx + 24 * rScale, by + 22 * rScale, bw - 48 * rScale, 54 * rScale, [14 * rScale, 14 * rScale, 0, 0]);
      ctx.fill();
      if (isWingman) {
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(bx + 24 * rScale, by + 68 * rScale, bw - 48 * rScale, 10 * rScale);
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(32 * rScale)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${tm.short} · ${isWingman ? '2号车' : '1号车'}`, bx + bw * 0.5, by + 48 * rScale);

      ctx.fillStyle = '#0F172A';
      ctx.font = `italic 900 ${Math.round(132 * rScale)}px "Segoe UI", Impact, sans-serif`;
      ctx.fillText(String(car.num || '01'), bx + bw * 0.5 - 4 * rScale, by + 164 * rScale);

      ctx.fillStyle = isWingman ? '#FACC15' : tm.primary;
      ctx.fillRect(bx + 36 * rScale, by + bhTile - 34 * rScale, bw - 72 * rScale, 10 * rScale);
    });

    // Guarantee pure #FFFFFF at UV_SOLID [0.02..0.14, 0.88..0.99]
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 1800, 360, 248);

    // Official Chief-Referee Qwen Black-and-White Motorsport Target Car Roundels ("千问 · 靶车1 / Q1" & "Q2") at y = 1804..2036
    [1, 2].forEach((slotNum, idx) => {
      const bx = 420 + idx * 360;
      const by = 1804;
      const bw = 336, bhTile = 232;
      ctx.fillStyle = '#09090B';
      ctx.beginPath();
      ctx.roundRect(bx + 10, by + 6, bw - 20, bhTile - 12, 24);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(bx + 18, by + 14, bw - 36, bhTile - 28, 18);
      ctx.fill();

      // Classic Motorsport Black Header + Black/White Checkered Racing Trim
      ctx.fillStyle = '#09090B';
      ctx.beginPath();
      ctx.roundRect(bx + 24, by + 20, bw - 48, 48, [12, 12, 0, 0]);
      ctx.fill();
      const sqW = 18;
      for (let sx = bx + 24, ci = 0; sx < bx + bw - 24; sx += sqW, ci++) {
        ctx.fillStyle = (ci % 2 === 0) ? '#09090B' : '#FFFFFF';
        ctx.fillRect(sx, by + 68, Math.min(sqW, bx + bw - 24 - sx), 8);
        ctx.fillStyle = (ci % 2 === 1) ? '#09090B' : '#E4E4E7';
        ctx.fillRect(sx, by + bhTile - 30, Math.min(sqW, bx + bw - 24 - sx), 10);
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 29px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`千问 · 靶车${slotNum}`, bx + bw * 0.5, by + 44);

      ctx.fillStyle = '#09090B';
      ctx.font = 'italic 900 116px "Segoe UI", Impact, sans-serif';
      ctx.fillText(`Q${slotNum}`, bx + bw * 0.5 - 2, by + 146);
    });

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function createRenderer(canvas3d, hudCanvas2d, track, sim) {
    const isMobileDevice = (typeof window !== 'undefined') && (
      /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent || '') ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    );
    const gl = canvas3d.getContext('webgl2', {
      antialias: isMobileDevice,
      alpha: false,
      preserveDrawingBuffer: !isMobileDevice,
      powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('WebGL2 not available');
    const ctx2d = hudCanvas2d.getContext('2d');

    const extFloat = gl.getExtension('EXT_color_buffer_float');
    const extFloatLin = gl.getExtension('OES_texture_float_linear');
    // Disable RGBA16F HDR MSAA on mobile GPUs (prevents Mali/Adreno FRAMEBUFFER_INCOMPLETE black screens!)
    let useHdr = !isMobileDevice && !!(extFloat && extFloatLin);
    const extAniso = gl.getExtension('EXT_texture_filter_anisotropic');

    const trackTex = createTrackTexture(gl, isMobileDevice);
    const signTex = createSignageAtlasTexture(gl, sim.teams, sim.cars, isMobileDevice);
    let carLiveryTex = createCarLiveryAtlasTexture(gl, sim.teams, sim.cars, isMobileDevice);
    let contextLost = false;
    canvas3d.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      contextLost = true;
      console.warn('[KISA Renderer3D] WebGL2 context lost on device');
    }, false);
    canvas3d.addEventListener('webglcontextrestored', () => {
      contextLost = false;
      window.location.reload();
    }, false);
    const solidWhiteTex = (() => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    })();
    let lastCarAtlasSig = (sim.cars || []).map(c => `${c.num}:${c.team.primary}`).join('|');
    if (extAniso) {
      const maxAniso = gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      for (const tx of [trackTex, signTex, carLiveryTex]) {
        gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
      }
    }

    const shadowProg = compileShader(gl, `#version 300 es
      layout(location=0) in vec3 aPos;
      uniform mat4 uLightVP;
      uniform mat4 uModel;
      void main() {
        gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
      }
    `, `#version 300 es
      precision highp float;
      void main() {}
    `);

    const sceneProg = compileShader(gl, `#version 300 es
      layout(location=0) in vec3 aPos;
      layout(location=1) in vec3 aNorm;
      layout(location=2) in vec2 aUV;
      layout(location=3) in vec4 aCol;

      uniform mat4 uVP;
      uniform mat4 uModel;
      uniform mat4 uLightVP;

      out vec3 vWorldPos;
      out vec3 vNormal;
      out vec2 vUV;
      out vec4 vColor;
      out vec4 vShadowCoord;

      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(uModel) * aNorm);
        vUV = aUV;
        vColor = aCol;
        vShadowCoord = uLightVP * wp;
        gl_Position = uVP * wp;
      }
    `, `#version 300 es
      precision highp float;
      in vec3 vWorldPos;
      in vec3 vNormal;
      in vec2 vUV;
      in vec4 vColor;
      in vec4 vShadowCoord;

      uniform sampler2D uTex;
      uniform sampler2D uShadowMap;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform vec4 uTint;
      uniform float uEmissive;
      uniform float uRoughness;
      uniform float uTime;
      uniform float uRain;
      uniform int uIsWater;
      uniform int uIsCar;
      uniform float uGhostFade;
      uniform int uCarLightCount;
      uniform vec4 uCarLightPos[8];
      uniform vec4 uCarLightDir[8];
      uniform vec4 uWetZone;

      out vec4 fragColor;

      float sampleShadowPCF(vec4 sc) {
        vec3 proj = sc.xyz / sc.w;
        proj = proj * 0.5 + 0.5;
        if (proj.x < 0.008 || proj.x > 0.992 || proj.y < 0.008 || proj.y > 0.992 || proj.z > 0.998) {
          return 1.0;
        }
        float bias = max(0.00085 * (1.0 - max(dot(normalize(vNormal), uSunDir), 0.0)), 0.00028);
        vec2 texel = vec2(1.0 / 4096.0);
        float lit = 0.0;
        for (int x = -1; x <= 1; x++) {
          for (int y = -1; y <= 1; y++) {
            float d = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel * 1.35).r;
            lit += (proj.z - bias <= d) ? 1.0 : 0.0;
          }
        }
        vec2 edge = smoothstep(vec2(0.0), vec2(0.07), proj.xy) * (1.0 - smoothstep(vec2(0.93), vec2(1.0), proj.xy));
        float mask = edge.x * edge.y;
        return mix(1.0, lit / 9.0, mask);
      }

      void main() {
        vec4 texCol = texture(uTex, vUV);
        vec3 srgbBase = clamp(vColor.rgb * texCol.rgb * uTint.rgb, 0.0, 2.0);
        vec3 base = pow(max(srgbBase, vec3(0.0001)), vec3(2.2));
        float alpha = vColor.a * texCol.a * uTint.a;

        vec3 N = normalize(vNormal);
        vec3 V = normalize(uCamPos - vWorldPos);

        if (uIsWater == 1) {
          float wave1 = sin(vWorldPos.x * 0.45 + uTime * 2.1) * cos(vWorldPos.z * 0.38 - uTime * 1.6);
          float wave2 = sin(vWorldPos.x * 1.1 - uTime * 3.0) * sin(vWorldPos.z * 0.95 + uTime * 2.4);
          N = normalize(vec3(wave1 * 0.07 + wave2 * 0.04, 1.0, wave2 * 0.06));
          float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.2);
          vec3 waterDeep = mix(vec3(0.09, 0.31, 0.49), vec3(0.08, 0.18, 0.28), uRain);
          vec3 waterRefl = mix(vec3(0.38, 0.66, 0.86), vec3(0.28, 0.38, 0.50), uRain);
          base = pow(max(mix(waterDeep, waterRefl, fresnel * 0.78), vec3(0.0001)), vec3(2.2));
        }

        float zoneMask = 0.0;
        if (uWetZone.w > 0.01) {
          float zx = smoothstep(uWetZone.x, uWetZone.x + 22.0, vWorldPos.x) * (1.0 - smoothstep(uWetZone.y - 22.0, uWetZone.y, vWorldPos.x));
          float zz = 1.0 - smoothstep(42.0, 68.0, abs(vWorldPos.z - uWetZone.z));
          zoneMask = zx * zz * uWetZone.w;
        }
        float effRain = clamp(max(uRain, zoneMask), 0.0, 1.0);
        float effRough = mix(uRoughness, min(uRoughness, 0.15), zoneMask * 0.85);
        if (zoneMask > 0.02 && uIsWater == 0 && uEmissive < 0.2) {
          base *= mix(1.0, 0.66, zoneMask);
        }

        float ndl = max(dot(N, uSunDir), 0.0);
        float shadow = mix(sampleShadowPCF(vShadowCoord), 0.72, effRain * 0.75);

        // V1 Golden-Hour Sun seamlessly transitioning to Crisp Overcast Grand Prix Rain Lighting when effRain > 0!
        vec3 skyAmb = mix(vec3(0.17, 0.26, 0.44), vec3(0.26, 0.34, 0.48), effRain);
        vec3 gndAmb = mix(vec3(0.15, 0.10, 0.065), vec3(0.09, 0.11, 0.14), effRain);
        vec3 hemi = mix(gndAmb, skyAmb, N.y * 0.5 + 0.5);
        vec3 sunCol = mix(vec3(2.36, 1.96, 1.49), vec3(0.95, 1.08, 1.28), effRain);

        vec3 H = normalize(uSunDir + V);
        float specPow = mix(96.0, 12.0, effRough);
        float specStrength = mix(0.66, 0.03, effRough);
        float spec = pow(max(dot(N, H), 0.0001), specPow) * specStrength * shadow;
        float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.5) * mix(0.12, 0.20, effRain) * max(N.y, 0.0);
        vec3 rimCol = mix(vec3(0.86, 0.74, 0.58), vec3(0.55, 0.68, 0.85), effRain);

        vec3 color = base * (hemi + sunCol * ndl * (0.15 + 0.85 * shadow)) + sunCol * spec * 0.48 + rimCol * rim;
        color += base * uEmissive;

        // Real Per-Pixel Dual-Projector Car Headlights & Crimson Brake Wet-Surface Reflections (ZERO fake cone stickers!)
        if (uCarLightCount > 0 && uEmissive < 0.8) {
          vec3 dynLight = vec3(0.0);
          for (int i = 0; i < 8; i++) {
            if (i >= uCarLightCount) break;
            vec3 cPos = uCarLightPos[i].xyz;
            vec3 rel = vWorldPos - cPos;
            float d2 = dot(rel.xz, rel.xz);
            if (d2 > 840.0) continue;
            vec4 cDir = uCarLightDir[i];
            float fwd = rel.x * cDir.z + rel.z * cDir.w;
            float lat = -rel.x * cDir.w + rel.z * cDir.z;

            if (cDir.x > 0.02 && fwd > 1.95 && fwd < 28.5 && rel.y < 1.35) {
              float df = fwd - 1.95;
              float halfW = 0.28 + df * 0.21;
              float lDist = (lat + 0.62 + df * 0.025) / halfW;
              float rDist = (lat - 0.62 - df * 0.025) / halfW;
              float beamProf = clamp(exp(-lDist * lDist * 1.55) + exp(-rDist * rDist * 1.55), 0.0, 1.32);
              float vCut = 1.0 - smoothstep(0.25, 1.25, rel.y + df * 0.032);
              float atten = smoothstep(1.95, 2.75, fwd) * (1.0 - smoothstep(19.5, 28.5, fwd)) / (1.0 + df * 0.085 + df * df * 0.0062);
              float spot = beamProf * vCut * atten * cDir.x;
              if (spot > 0.003) {
                vec3 lVec = normalize(vec3(cPos.x + cDir.z * 2.0 - vWorldPos.x, max(0.38, cPos.y + 0.18 - vWorldPos.y), cPos.z + cDir.w * 2.0 - vWorldPos.z));
                vec3 hVec = normalize(lVec + V);
                float wSpec = pow(max(dot(N, hVec), 0.0001), mix(18.0, 64.0, effRain)) * mix(0.22, 1.55, effRain);
                dynLight += vec3(1.0, 0.94, 0.82) * (base * 3.1 + vec3(wSpec * 0.72)) * spot;
              }
            }

            if (cDir.y > 0.02 && fwd < -1.90 && fwd > -10.5 && rel.y < 1.15) {
              float db = -fwd - 1.90;
              float rHalfW = 0.72 + db * 0.24;
              float bProf = exp(-(lat * lat) / (rHalfW * rHalfW) * 1.35);
              float rAtten = smoothstep(-1.90, -2.45, fwd) * (1.0 - smoothstep(-6.8, -10.5, fwd)) / (1.0 + db * 0.22 + db * db * 0.035);
              float rSpot = bProf * rAtten * cDir.y;
              if (rSpot > 0.003) {
                vec3 rlVec = normalize(vec3(cPos.x - cDir.z * 2.1 - vWorldPos.x, max(0.35, cPos.y + 0.15 - vWorldPos.y), cPos.z - cDir.w * 2.1 - vWorldPos.z));
                vec3 rhVec = normalize(rlVec + V);
                float rwSpec = pow(max(dot(N, rhVec), 0.0001), mix(14.0, 48.0, effRain)) * mix(0.18, 1.35, effRain);
                dynLight += vec3(1.0, 0.06, 0.11) * (base * 2.4 + vec3(rwSpec * 0.65)) * rSpot;
              }
            }
          }
          color += dynLight;
        }

        // Anti-Clip Camera Ghost Dissolve + Automotive Clearcoat Sky Sheen for 3D Cars!
        // Note: uGhostFade > 1.5 means protected/intro car (100% solid); other cars only dissolve at <0.90m physical lens penetration!
        if (uIsCar == 1) {
          float pxCamDist = length(vWorldPos - uCamPos);
          float ghostVis = (uGhostFade > 1.5) ? 1.0 : clamp(uGhostFade * smoothstep(0.30, 0.90, pxCamDist), 0.0, 1.0);
          if (ghostVis < 0.04) discard;
          if (ghostVis < 0.995) {
            float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            if (ign > ghostVis) discard;
          }
          if (uEmissive < 0.5) {
            float ccFresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.8) * (1.0 - clamp(effRough * 2.1, 0.0, 1.0));
            color += mix(vec3(0.42, 0.56, 0.78), vec3(0.28, 0.36, 0.50), effRain) * ccFresnel * 0.75;
          }
        }

        // Crystal-Clear Long-Range Aerial Perspective (ZERO muddy beige/gray smog! Warm sunrise glow in sun, dark storm curtain in rain)
        float horizDist = length(vWorldPos.xz - uCamPos.xz);
        float satClear = clamp(1.0 - (uCamPos.y - 130.0) / 260.0, 0.04, 1.0);
        float fog = clamp((horizDist - mix(430.0, 250.0, uRain)) / mix(920.0, 620.0, uRain), 0.0, mix(0.16, 0.44, uRain)) * satClear;
        vec3 fogSrgb = mix(vec3(0.96, 0.80, 0.62), vec3(0.10, 0.14, 0.22), uRain);
        vec3 fogCol = pow(fogSrgb, vec3(2.2));
        color = mix(color, fogCol, fog);

        fragColor = vec4(color, alpha);
      }
    `);

    const postProg = compileShader(gl, `#version 300 es
      out vec2 vUV;
      void main() {
        vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        vUV = pos;
        gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
      }
    `, `#version 300 es
      precision highp float;
      in vec2 vUV;
      uniform sampler2D uSceneTex;
      uniform vec2 uResolution;
      uniform float uTiltShift;
      uniform int uPixelMode;
      out vec4 fragColor;

      vec3 acesFilm(vec3 x) {
        float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      void main() {
        vec2 uv = vUV;
        if (uPixelMode == 1) {
          vec2 grid = floor(uResolution / 3.0);
          uv = (floor(uv * grid) + 0.5) / grid;
        }

        vec2 texel = 1.0 / uResolution;
        vec3 col = texture(uSceneTex, uv).rgb;

        float edgeDist = abs(uv.y - 0.52);
        float blurAmt = smoothstep(0.32, 0.50, edgeDist) * uTiltShift * (uPixelMode == 1 ? 0.0 : 2.4);
        if (blurAmt > 0.05) {
          vec3 acc = col * 2.0;
          acc += texture(uSceneTex, uv + vec2(texel.x, 0.0) * blurAmt).rgb;
          acc += texture(uSceneTex, uv - vec2(texel.x, 0.0) * blurAmt).rgb;
          acc += texture(uSceneTex, uv + vec2(0.0, texel.y) * blurAmt).rgb;
          acc += texture(uSceneTex, uv - vec2(0.0, texel.y) * blurAmt).rgb;
          col = acc / 6.0;
        }

        vec3 bloom = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float ang = float(i) * 0.785398;
          vec2 dir = vec2(cos(ang), sin(ang));
          vec3 s1 = texture(uSceneTex, uv + dir * texel * 3.5).rgb;
          vec3 s2 = texture(uSceneTex, uv + dir * texel * 8.0).rgb;
          bloom += max(s1 - vec3(1.14), vec3(0.0)) * 0.55;
          bloom += max(s2 - vec3(1.34), vec3(0.0)) * 0.35;
        }
        col += bloom * 0.07;

        // Lightweight CAS-style contrast-adaptive edge sharpen for crisp 1080p/2K/4K detail
        if (uPixelMode == 0) {
          vec3 nN = texture(uSceneTex, uv + vec2(0.0, texel.y)).rgb;
          vec3 nS = texture(uSceneTex, uv - vec2(0.0, texel.y)).rgb;
          vec3 nE = texture(uSceneTex, uv + vec2(texel.x, 0.0)).rgb;
          vec3 nW = texture(uSceneTex, uv - vec2(texel.x, 0.0)).rgb;
          vec3 avg4 = (nN + nS + nE + nW) * 0.25;
          col = max(vec3(0.0), col + clamp((col - avg4) * 0.26, -0.09, 0.09));
        }

        col = acesFilm(col * 1.04);
        if (uPixelMode == 1) {
          col = floor(col * 36.0 + 0.5) / 36.0;
        }
        float vig = 1.0 - dot(vUV - 0.5, vUV - 0.5) * 0.24;
        col *= vig;
        col = pow(col, vec3(1.0 / 2.2));
        fragColor = vec4(col, 1.0);
      }
    `);

    // Clean Stylized Sky Dome + Sun Halo + Distant Misty Alpine Horizon Shader!
    const skyProg = compileShader(gl, `#version 300 es
      out vec2 vUV;
      void main() {
        vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        vUV = pos;
        gl_Position = vec4(pos * 2.0 - 1.0, 0.9999, 1.0);
      }
    `, `#version 300 es
      precision highp float;
      in vec2 vUV;
      uniform vec3 uCamFwd;
      uniform vec3 uCamRight;
      uniform vec3 uCamUp;
      uniform float uTanHalfFov;
      uniform float uAspect;
      uniform vec3 uSunDir;
      uniform float uRain;
      uniform float uTime;
      out vec4 fragColor;

      void main() {
        vec2 ndc = vUV * 2.0 - 1.0;
        vec3 ray = normalize(uCamFwd + ndc.x * uAspect * uTanHalfFov * uCamRight + ndc.y * uTanHalfFov * uCamUp);

        float h = clamp(ray.y, 0.0, 1.0);
        // Sunny = Radiant Coral-Gold Sunrise into Pure Saturated Cobalt-Azure Sky (ZERO murky beige haze!)
        // Rain  = Oppressive Brooding Dark Slate-Indigo Thunderhead Storm Sky!
        vec3 sunHorizon  = pow(vec3(0.99, 0.72, 0.46), vec3(2.2));
        vec3 sunLowSky   = pow(vec3(0.30, 0.60, 0.94), vec3(2.2));
        vec3 sunZenith   = pow(vec3(0.11, 0.31, 0.74), vec3(2.2));

        vec3 rainHorizon = pow(vec3(0.11, 0.14, 0.21), vec3(2.2));
        vec3 rainLowSky  = pow(vec3(0.07, 0.10, 0.16), vec3(2.2));
        vec3 rainZenith  = pow(vec3(0.04, 0.06, 0.11), vec3(2.2));

        vec3 sunnySky = mix(sunHorizon, sunLowSky, smoothstep(0.0, 0.11, h));
        sunnySky = mix(sunnySky, sunZenith, smoothstep(0.10, 0.68, h));

        vec3 stormSky = mix(rainHorizon, rainLowSky, smoothstep(0.0, 0.18, h));
        stormSky = mix(stormSky, rainZenith, smoothstep(0.16, 0.72, h));

        // Hero Sunrise Solar Disc & Coral-Amber Rim Glow right above the horizon (8.5° elevation)!
        vec3 sunriseDir = normalize(vec3(uSunDir.x, 0.15, uSunDir.z));
        float sunAmt = max(dot(ray, sunriseDir), 0.0);
        vec3 sunGlow = pow(vec3(1.0, 0.78, 0.44), vec3(2.2)) * (pow(sunAmt, 7.0) * 0.30 + pow(sunAmt, 36.0) * 0.62);
        vec3 sunDisc = pow(vec3(1.0, 0.94, 0.78), vec3(2.2)) * smoothstep(0.9986, 0.9996, sunAmt) * 2.6;
        sunnySky += sunGlow + sunDisc;

        // Subtle Sunlit Sunrise Cirrus Wisps (Sunny) vs Heavy Rolling Dark Storm-Cloud Billows (Rain)!
        vec2 cUv = ray.xz / (max(ray.y, 0.035) + 0.16);
        float w1 = sin(cUv.x * 1.35 + uTime * 0.035) * cos(cUv.y * 1.15 - uTime * 0.025);
        float w2 = sin(cUv.x * 2.90 - cUv.y * 2.10 + uTime * 0.055) * 0.5;
        float w3 = cos(cUv.x * 5.40 + cUv.y * 4.30 - uTime * 0.08) * 0.25;
        float cloudNoise = clamp(0.5 + 0.34 * (w1 + w2 + w3), 0.0, 1.0);
        float cloudBand = smoothstep(0.02, 0.14, h) * (1.0 - smoothstep(0.55, 0.92, h));

        // Golden-pink sunrise clouds
        float cirrus = smoothstep(0.58, 0.86, cloudNoise) * cloudBand;
        vec3 cirrusCol = mix(pow(vec3(0.96, 0.94, 0.98), vec3(2.2)), pow(vec3(1.0, 0.72, 0.45), vec3(2.2)), pow(sunAmt, 2.5) * 0.85);
        sunnySky = mix(sunnySky, cirrusCol, cirrus * 0.34);

        // Oppressive dark storm thunderheads + cold silver-blue rifts + rare distant sheet lightning inside clouds!
        float darkBelly = smoothstep(0.32, 0.78, cloudNoise) * smoothstep(0.01, 0.12, h);
        float rift = smoothstep(0.76, 0.95, 1.0 - cloudNoise) * smoothstep(0.05, 0.28, h);
        stormSky = mix(stormSky, pow(vec3(0.03, 0.04, 0.07), vec3(2.2)), darkBelly * 0.72);
        stormSky += pow(vec3(0.20, 0.30, 0.44), vec3(2.2)) * rift * 0.45;
        float lightning = pow(max(0.0, sin(uTime * 1.9) * sin(uTime * 7.3 + 1.2)), 26.0) * smoothstep(0.55, 0.90, cloudNoise) * (1.0 - smoothstep(0.04, 0.32, h));
        stormSky += pow(vec3(0.55, 0.72, 1.0), vec3(2.2)) * lightning * 1.35;

        vec3 sky = mix(sunnySky, stormSky, uRain);

        // Crisp Alpine Mountain Silhouettes on the horizon (deep cobalt-purple in sunrise, brooding charcoal in storm)
        float az = atan(ray.z, ray.x);
        float ridgeFar = 0.055 + 0.026 * sin(az * 5.0 + 0.7) + 0.014 * cos(az * 11.0 - 1.1) + 0.006 * sin(az * 23.0);
        float ridgeMid = 0.028 + 0.017 * sin(az * 7.0 - 0.8) + 0.009 * cos(az * 17.0 + 2.0);

        vec3 farMtnSun  = mix(pow(vec3(0.32, 0.40, 0.62), vec3(2.2)), pow(vec3(0.68, 0.48, 0.44), vec3(2.2)), pow(sunAmt, 3.0) * 0.65);
        vec3 midMtnSun  = mix(pow(vec3(0.22, 0.29, 0.46), vec3(2.2)), pow(vec3(0.46, 0.34, 0.36), vec3(2.2)), pow(sunAmt, 3.0) * 0.55);
        vec3 farMtnRain = pow(vec3(0.08, 0.10, 0.16), vec3(2.2));
        vec3 midMtnRain = pow(vec3(0.05, 0.07, 0.12), vec3(2.2));

        float mFar = 1.0 - smoothstep(ridgeFar - 0.004, ridgeFar + 0.0025, ray.y);
        float mMid = 1.0 - smoothstep(ridgeMid - 0.0035, ridgeMid + 0.0025, ray.y);
        if (ray.y > -0.05) {
          sky = mix(sky, mix(farMtnSun, farMtnRain, uRain), mFar * 0.82);
          sky = mix(sky, mix(midMtnSun, midMtnRain, uRain), mMid * 0.90);
        }

        fragColor = vec4(sky, 1.0);
      }
    `);
    const emptyFullscreenVao = gl.createVertexArray();

    // Single-Draw-Call 3D Volumetric Raindrops with Real Headlight & Taillight Forward-Scattering (0.00ms CPU upload/frame!)
    const RAIN_DROP_COUNT = 2400;
    const rainProg = compileShader(gl, `#version 300 es
      layout(location=0) in vec4 aRain; // xyz = [0..1) random seed, w = cornerIdx (0..3)
      uniform mat4 uVP;
      uniform vec3 uCamRight;
      uniform vec3 uRainBoxCenter;
      uniform vec3 uRainBoxSpan;
      uniform float uTime;
      uniform float uRainDensity;
      uniform int uCarLightCount;
      uniform vec4 uCarLightPos[8];
      uniform vec4 uCarLightDir[8];

      out vec4 vDropCol;
      out vec2 vDropUv;

      void main() {
        float fallSpeed = 20.5 + fract(aRain.x * 13.7) * 6.5;
        vec3 rawWorld = vec3(
          aRain.x * uRainBoxSpan.x - uTime * 3.1,
          aRain.y * uRainBoxSpan.y - uTime * fallSpeed,
          aRain.z * uRainBoxSpan.z - uTime * 1.6
        );
        vec3 boxMin = uRainBoxCenter - uRainBoxSpan * 0.5;
        vec3 dropPos = boxMin + mod(rawWorld - boxMin, uRainBoxSpan);

        // Evaluate 3D Mie / Tyndall light scattering when raindrop passes through any car's headlights or brake lights!
        vec3 litRgb = vec3(0.54, 0.64, 0.78);
        float litAlpha = 0.12 * uRainDensity;
        float litBoost = 0.0;

        for (int i = 0; i < 8; i++) {
          if (i >= uCarLightCount) break;
          vec3 cPos = uCarLightPos[i].xyz;
          vec3 rel = dropPos - cPos;
          float d2 = dot(rel.xz, rel.xz);
          if (d2 > 625.0 || rel.y < -0.75 || rel.y > 2.25) continue;
          vec4 cDir = uCarLightDir[i];
          float fwd = rel.x * cDir.z + rel.z * cDir.w;
          float lat = -rel.x * cDir.w + rel.z * cDir.z;

          if (cDir.x > 0.02 && fwd > 2.02 && fwd < 23.5) {
            float df = fwd - 2.02;
            float coneR = 0.24 + df * 0.19;
            float coneY = 0.30 + df * 0.085;
            float dyN = (rel.y - (-0.04 - df * 0.025)) / coneY;
            float lN = (lat + 0.62 + df * 0.025) / coneR;
            float rN = (lat - 0.62 - df * 0.025) / coneR;
            float inBeam = (exp(-(lN * lN + dyN * dyN) * 1.55) + exp(-(rN * rN + dyN * dyN) * 1.55)) * cDir.x;
            float scatter = inBeam * (1.0 - smoothstep(16.0, 23.5, fwd)) / (1.0 + df * 0.12);
            if (scatter > 0.012) {
              litRgb += vec3(3.9, 3.55, 2.80) * scatter;
              litAlpha = max(litAlpha, min(0.95, 0.18 + scatter * 1.35));
              litBoost = max(litBoost, scatter);
            }
          }

          if (cDir.y > 0.02 && fwd < -2.02 && fwd > -9.5) {
            float db = -fwd - 2.02;
            float rConeR = 0.68 + db * 0.22;
            float rConeY = 0.36 + db * 0.11;
            float dyN = rel.y / rConeY;
            float latN = lat / rConeR;
            float rIn = exp(-(latN * latN + dyN * dyN) * 1.45) * cDir.y;
            float rScat = rIn * (1.0 - smoothstep(-6.5, -9.5, fwd)) / (1.0 + db * 0.24);
            if (rScat > 0.012) {
              litRgb += vec3(3.6, 0.16, 0.24) * rScat;
              litAlpha = max(litAlpha, min(0.92, 0.16 + rScat * 1.20));
              litBoost = max(litBoost, rScat * 0.85);
            }
          }
        }

        int cid = int(aRain.w + 0.5);
        float uSide = (cid == 0 || cid == 3) ? -1.0 : 1.0;
        float vAlong = (cid >= 2) ? 1.0 : 0.0;

        float halfW = 0.013 + min(0.016, litBoost * 0.015);
        float dropLen = (0.58 + fract(aRain.z * 7.3) * 0.28) * (0.75 + 0.25 * uRainDensity);
        vec3 slantAxis = normalize(vec3(-0.14, -1.0, -0.07));
        vec3 worldVert = dropPos + uCamRight * (uSide * halfW) + slantAxis * ((vAlong - 0.5) * dropLen);

        vDropCol = vec4(litRgb, litAlpha);
        vDropUv = vec2(uSide, vAlong);
        gl_Position = uVP * vec4(worldVert, 1.0);
      }
    `, `#version 300 es
      precision highp float;
      in vec4 vDropCol;
      in vec2 vDropUv;
      out vec4 fragColor;
      void main() {
        float radial = 1.0 - vDropUv.x * vDropUv.x;
        float tipFade = sin(clamp(vDropUv.y, 0.0, 1.0) * 3.14159265);
        float a = vDropCol.a * radial * tipFade;
        if (a < 0.008) discard;
        fragColor = vec4(vDropCol.rgb * a, a);
      }
    `);

    const rainVao = gl.createVertexArray();
    {
      const rData = new Float32Array(RAIN_DROP_COUNT * 6 * 4);
      let rSeed = 987654321;
      const rRand = () => {
        rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
        return rSeed / 4294967296;
      };
      const corners = [0, 1, 2, 0, 2, 3];
      let ptr = 0;
      for (let i = 0; i < RAIN_DROP_COUNT; i++) {
        const sx = rRand(), sy = rRand(), sz = rRand();
        for (let k = 0; k < 6; k++) {
          rData[ptr++] = sx;
          rData[ptr++] = sy;
          rData[ptr++] = sz;
          rData[ptr++] = corners[k];
        }
      }
      gl.bindVertexArray(rainVao);
      const rb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, rb);
      gl.bufferData(gl.ARRAY_BUFFER, rData, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }

    // Graphics quality setting ('low' or mobile auto-reduces shadow res, DPR, MSAA for smooth framerate & zero black screens!)
    const isLowGfx = (() => {
      try {
        const pref = localStorage.getItem('kisa_gfx');
        if (pref === 'low') return true;
        if (pref === 'high') return isMobileDevice; // Mobile GPUs always stay safe-capped
        return isMobileDevice;
      } catch (_) { return isMobileDevice; }
    })();
    const SHADOW_RES = isMobileDevice ? 512 : (isLowGfx ? 1024 : 2048);
    const shadowFbo = gl.createFramebuffer();
    const shadowDepthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowDepthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_RES, SHADOW_RES, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowDepthTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const shadowOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    let fbWidth = 0, fbHeight = 0, fbSamples = -1;
    let msaaFbo = null, msaaColorRb = null, msaaDepthRb = null;
    let resolveFbo = null, resolveTex = null, resolveDepthRb = null;
    let directBackbuffer = false;

    function destroySceneFbos() {
      if (msaaFbo) { gl.deleteFramebuffer(msaaFbo); msaaFbo = null; }
      if (msaaColorRb) { gl.deleteRenderbuffer(msaaColorRb); msaaColorRb = null; }
      if (msaaDepthRb) { gl.deleteRenderbuffer(msaaDepthRb); msaaDepthRb = null; }
      if (resolveFbo) { gl.deleteFramebuffer(resolveFbo); resolveFbo = null; }
      if (resolveTex) { gl.deleteTexture(resolveTex); resolveTex = null; }
      if (resolveDepthRb) { gl.deleteRenderbuffer(resolveDepthRb); resolveDepthRb = null; }
    }

    function tryBuildSceneFbos(w, h, samples, hdrFlag) {
      destroySceneFbos();
      const internalFmt = hdrFlag ? gl.RGBA16F : gl.RGBA8;
      const texType = hdrFlag ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

      resolveFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFbo);
      resolveTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, resolveTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, texType, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, resolveTex, 0);

      if (samples > 0) {
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          return false;
        }
        msaaFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
        msaaColorRb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, msaaColorRb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, internalFmt, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaaColorRb);

        msaaDepthRb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, msaaDepthRb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaaDepthRb);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return ok;
      } else {
        // Single-sampled direct-to-texture FBO (2x faster & ultra-reliable on mobile tile GPUs!)
        resolveDepthRb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, resolveDepthRb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, resolveDepthRb);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return ok;
      }
    }

    function ensureFramebuffers(w, h, targetSamples = 4) {
      const maxS = gl.getParameter(gl.MAX_SAMPLES) || 0;
      const desiredSamples = targetSamples > 0 ? Math.min(targetSamples, maxS) : 0;
      if (w === fbWidth && h === fbHeight && desiredSamples === fbSamples && (directBackbuffer || resolveFbo)) return;
      fbWidth = w;
      fbHeight = h;
      fbSamples = desiredSamples;
      directBackbuffer = false;

      // 1) Try requested mode (MSAA or single-sampled)
      if (tryBuildSceneFbos(w, h, desiredSamples, useHdr)) return;
      // 2) Fallback: disable HDR & MSAA -> rock-solid RGBA8 single-sampled FBO
      console.warn('[KISA Renderer3D] Primary FBO incomplete, falling back to RGBA8 single-sampled FBO');
      useHdr = false;
      fbSamples = 0;
      if (tryBuildSceneFbos(w, h, 0, false)) return;
      // 3) Ultimate safety net: render directly to default screen backbuffer (NEVER black screen!)
      console.warn('[KISA Renderer3D] Offscreen FBO unsupported, rendering directly to backbuffer');
      destroySceneFbos();
      directBackbuffer = true;
    }

    // =========================================================================
    // RESTORED V1 SMOOTH ROLLING TERRAIN FUNCTION (Pure Sunlit Albedo, Zero Creases!)
    // =========================================================================
    function terrainHeightAndColor(x, z) {
      const q = track.queryTrack(x, z);
      const distFromCenter = Math.abs(q.lateral);
      const clearHalf = q.halfWidth + 7.5;

      // Flatten cleanly around Pit Lane, Paddock Garages & North Grandstand Apron (Grand Prix mode only)
      if (!track.isTestTrack) {
        const inPitZone = (x > -265 && x < 165 && z > -208 && z < -154);
        if (inPitZone) {
          return { y: -0.14, rgb: [0.29, 0.32, 0.37] };
        }
        const inNorthStandApron = (x > -185 && x < 115 && z > -252 && z < -222);
        if (inNorthStandApron) {
          return { y: -0.10, rgb: [0.31, 0.49, 0.30] };
        }
      }

      const lk = track.lake;
      const lDist = Math.hypot((x - lk.x) / lk.rx, (z - lk.z) / lk.rz);
      if (lDist < 1.15 && distFromCenter > clearHalf + 8) {
        const depth = clamp((1.12 - lDist) * 3.8, -0.3, 3.2);
        // smooth shore gradient (no stair-stepped sand ring): grass -> warm sand -> wet sand under the water line
        const sandT = clamp((1.15 - lDist) / 0.17, 0, 1);
        const wetT = clamp((1.0 - lDist) / 0.10, 0, 1);
        const rgb = [
          0.42 + (0.76 - 0.42) * sandT - 0.22 * wetT,
          0.53 + (0.68 - 0.53) * sandT - 0.20 * wetT,
          0.38 + (0.54 - 0.38) * sandT - 0.14 * wetT
        ];
        return { y: -0.2 - depth, rgb };
      }

      if (distFromCenter < clearHalf) {
        // Smooth track-aligned FIA lawn mowing stripes (curves organically with every bend, zero square grid blocks!)
        const mow = Math.sin(q.s * 0.24) > 0 ? 0.022 : -0.016;
        const col = q.sample.surface === 'tarmac'
          ? [0.40 + mow, 0.54 + mow, 0.37 + mow * 0.5]
          : [0.62, 0.53, 0.41];
        return { y: q.elev - 0.16, rgb: col };
      }

      // Smooth Rolling Alpine Hills (velvety continuous slopes!)
      const blend = clamp((distFromCenter - clearHalf) / 48.0, 0, 1);
      const hillNoise = Math.sin(x * 0.016) * Math.cos(z * 0.018) * 14.0
                      + Math.sin(x * 0.037 + 1.4) * Math.sin(z * 0.033) * 6.5
                      + Math.max(0, (Math.hypot(x, z) - 375) * 0.13);
      const y = q.elev - 0.12 + blend * blend * (4.0 + Math.max(-1.2, hillNoise));

      let rgb;
      if (y > 14.5) {
        const rockMix = clamp((y - 14.5) / 6.0, 0, 1);
        rgb = [
          0.39 * (1 - rockMix) + 0.47 * rockMix,
          0.52 * (1 - rockMix) + 0.51 * rockMix,
          0.36 * (1 - rockMix) + 0.45 * rockMix
        ];
      } else if (q.sample.sector === 3 && distFromCenter < clearHalf + 38) {
        const dirtFade = clamp((distFromCenter - clearHalf) / 38.0, 0, 1);
        rgb = [
          0.60 * (1 - dirtFade) + 0.39 * dirtFade,
          0.52 * (1 - dirtFade) + 0.52 * dirtFade,
          0.40 * (1 - dirtFade) + 0.36 * dirtFade
        ];
      } else {
        // Subtle mowing stripe near track shoulder fading smoothly into painterly meadow
        const vergeFade = 1.0 - clamp((distFromCenter - clearHalf) / 22.0, 0, 1);
        const mow = (Math.sin(q.s * 0.24) > 0 ? 0.020 : -0.015) * vergeFade;
        const n2 = Math.sin(x * 0.032 + z * 0.026) * 0.5 + 0.5;
        rgb = [0.37 + n2 * 0.035 + mow, 0.51 + n2 * 0.03 + mow, 0.35 + n2 * 0.02];
      }
      return { y, rgb };
    }

    // Populate Track Curbs, Checkerboard & Clean Safety Guardrails into a MeshBuilder
    function appendBaseTrackProps(propsBuilder) {
      const samples = track.samples;
      const N = samples.length;
      const sf = samples[0], sfNext = samples[1];

      // Start/Finish Checkered Strip across s = 0
      for (let t = 0; t < 12; t++) {
        for (let row = 0; row < 2; row++) {
          const f0 = -0.5 + t / 12, f1 = -0.5 + (t + 1) / 12;
          const w = sf.width;
          const ax = sf.x + sf.tx * (row * 1.1), az = sf.z + sf.tz * (row * 1.1);
          const bx = ax + sf.tx * 1.1, bz = az + sf.tz * 1.1;
          const col = (t + row) % 2 === 0 ? [0.96, 0.96, 0.98] : [0.12, 0.14, 0.18];
          propsBuilder.addQuad(
            [ax + sf.rx * w * f0, sf.y + 0.035, az + sf.rz * w * f0],
            [ax + sf.rx * w * f1, sf.y + 0.035, az + sf.rz * w * f1],
            [bx + sf.rx * w * f1, sfNext.y + 0.035, bz + sf.rz * w * f1],
            [bx + sf.rx * w * f0, sfNext.y + 0.035, bz + sf.rz * w * f0],
            col
          );
        }
      }

      // 3D Red-White Curbs & Outer Safety Guardrails (exact V1 clean look!)
      for (let i = 0; i < N; i++) {
        const s0 = samples[i], s1 = samples[(i + 1) % N];
        const hw0 = s0.width * 0.5, hw1 = s1.width * 0.5;
        const curbCol = (i % 2 === 0) ? [0.88, 0.19, 0.19] : [0.95, 0.96, 0.98];

        if (s0.hasInsideCurb) {
          const sg = s0.turnSign;
          const cIn0 = hw0 - 0.5, cOut0 = hw0 + 1.2;
          const cIn1 = hw1 - 0.5, cOut1 = hw1 + 1.2;
          const pA = [s0.x + s0.rx * sg * cIn0, s0.y + 0.035, s0.z + s0.rz * sg * cIn0];
          const pB = [s0.x + s0.rx * sg * cOut0, s0.y + 0.095, s0.z + s0.rz * sg * cOut0];
          const pC = [s1.x + s1.rx * sg * cOut1, s1.y + 0.095, s1.z + s1.rz * sg * cOut1];
          const pD = [s1.x + s1.rx * sg * cIn1, s1.y + 0.035, s1.z + s1.rz * sg * cIn1];
          if (sg > 0) propsBuilder.addQuad(pA, pB, pC, pD, curbCol);
          else propsBuilder.addQuad(pB, pA, pD, pC, curbCol);
        }
        if (s0.hasOutsideCurb) {
          const sg = -s0.turnSign;
          const cIn0 = hw0 - 0.4, cOut0 = hw0 + 1.15;
          const cIn1 = hw1 - 0.4, cOut1 = hw1 + 1.15;
          const pA = [s0.x + s0.rx * sg * cIn0, s0.y + 0.035, s0.z + s0.rz * sg * cIn0];
          const pB = [s0.x + s0.rx * sg * cOut0, s0.y + 0.085, s0.z + s0.rz * sg * cOut0];
          const pC = [s1.x + s1.rx * sg * cOut1, s1.y + 0.085, s1.z + s1.rz * sg * cOut1];
          const pD = [s1.x + s1.rx * sg * cIn1, s1.y + 0.035, s1.z + s1.rz * sg * cIn1];
          if (sg > 0) propsBuilder.addQuad(pA, pB, pC, pD, curbCol);
          else propsBuilder.addQuad(pB, pA, pD, pC, curbCol);
        }

        for (const side of [-1, 1]) {
          const onPitSide = !track.isTestTrack && (side === 1) && (s0.z < -180 && s0.x > -255 && s0.x < 155);
          if (onPitSide) continue;
          const railDist = hw0 + 4.2, railDist1 = hw1 + 4.2;
          const isDirtWall = s0.surface !== 'tarmac';
          if (isDirtWall && i % 2 !== 0) continue;

          const rx0 = s0.x + s0.rx * side * railDist, rz0 = s0.z + s0.rz * side * railDist;
          const rx1 = s1.x + s1.rx * side * railDist1, rz1 = s1.z + s1.rz * side * railDist1;
          const railCol = isDirtWall
            ? ((i % 4 === 0) ? [0.92, 0.45, 0.16] : [0.95, 0.93, 0.89])
            : [0.85, 0.88, 0.92];
          const hBot = isDirtWall ? 0.16 : 0.24, hTop = isDirtWall ? 0.68 : 0.72;
          propsBuilder.addQuad([rx0, s0.y + hBot, rz0], [rx0, s0.y + hTop, rz0], [rx1, s1.y + hTop, rz1], [rx1, s1.y + hBot, rz1], railCol);
          propsBuilder.addQuad([rx1, s1.y + hBot, rz1], [rx1, s1.y + hTop, rz1], [rx0, s0.y + hTop, rz0], [rx0, s0.y + hBot, rz0], railCol);
          // Crisp 3D top rail cap + steel support post every 3rd segment!
          if (!isDirtWall) {
            const outOff = side * 0.16;
            propsBuilder.addQuad(
              [rx0, s0.y + hTop, rz0],
              [rx0 + s0.rx * outOff, s0.y + hTop, rz0 + s0.rz * outOff],
              [rx1 + s1.rx * outOff, s1.y + hTop, rz1 + s1.rz * outOff],
              [rx1, s1.y + hTop, rz1],
              [0.94, 0.96, 0.98]
            );
            if (i % 3 === 0) {
              propsBuilder.addSculptBox(rx0 + s0.rx * side * 0.12, s0.y + 0.36, rz0 + s0.rz * side * 0.12, 0.16, 0.72, 0.16, [0.32, 0.36, 0.42]);
            }
          }
        }
      }

      // If Test Proving Ground mode: paint a Double-Width Checkered Finish Line right at s = 850m!
      if (track.isTestTrack && track.testFinishS) {
        const fin = track.sampleAtS(track.testFinishS);
        for (let t = 0; t < 12; t++) {
          for (let row = 0; row < 3; row++) {
            const f0 = -0.5 + t / 12, f1 = -0.5 + (t + 1) / 12;
            const w = fin.width;
            const ax = fin.x + fin.tx * (row * 1.15), az = fin.z + fin.tz * (row * 1.15);
            const bx = ax + fin.tx * 1.15, bz = az + fin.tz * 1.15;
            const col = (t + row) % 2 === 0 ? [0.98, 0.96, 0.85] : [0.10, 0.12, 0.16];
            propsBuilder.addQuad(
              [ax + fin.rx * w * f0, fin.y + 0.036, az + fin.rz * w * f0],
              [ax + fin.rx * w * f1, fin.y + 0.036, az + fin.rz * w * f1],
              [bx + fin.rx * w * f1, fin.y + 0.036, bz + fin.rz * w * f1],
              [bx + fin.rx * w * f0, fin.y + 0.036, bz + fin.rz * w * f0],
              col
            );
          }
        }
      }

      // Painted Pit Box Ground Pads for all 6 AI Teams + Crisp Pit-Entry Asphalt Guide Stripes
      if (!track.isTestTrack && track.pitWaypoints.length >= 2) {
        for (let t = 0; t < track.pitBoxes.length; t++) {
          const pb = track.pitBoxes[t];
          const tCol = hexToRgb(sim.teams[t].primary);
          propsBuilder.addSculptBox(pb.x, 0.032, pb.z, 8.2, 0.02, 4.0, tCol);
          propsBuilder.addSculptBox(pb.x, 0.036, pb.z, 7.2, 0.02, 3.1, [0.16, 0.19, 0.23]);
        }
        const wp0 = track.pitWaypoints[0], wp1 = track.pitWaypoints[1];
        for (let c = 1; c <= 4; c++) {
          const u = c / 5.2;
          const cx = wp0.x + (wp1.x - wp0.x) * u;
          const cz = wp0.z + (wp1.z - wp0.z) * u;
          propsBuilder.addSculptBox(cx, 0.034, cz, 2.2, 0.015, 0.45, [0.22, 0.78, 0.98]);
        }
      }
    }

    // Build Rich CC0 .glb Architecture, Paddock, Grandstands, Cliffs, Rocks & Woodland Groves!
    function buildGlbWorldProps(lib) {
      const matteBuilder = new MeshBuilder();
      const glossyBuilder = new MeshBuilder();
      appendBaseTrackProps(matteBuilder);

      const place = (key, opts) => {
        const model = lib[key];
        if (!model) return;
        window.KISAGltfLoader.appendModelInstance(
          matteBuilder,
          glossyBuilder,
          model,
          Object.assign({ solidUV: [0.05, 0.94], checkerUV: UV_CHECKERS }, opts)
        );
      };


      // ===== Venue detail: spectators on every grandstand tier (added, nothing removed) =====
      // Seats are read straight from each stand model ("red" up-facing tier tops), so people sit exactly on the steps.
      let crowdRng = 777123;
      const crowdRand = () => { crowdRng = (crowdRng * 1664525 + 1013904223) >>> 0; return crowdRng / 4294967296; };
      const crowdShirts = sim.teams.map(tm => hexToRgb(tm.primary)).concat([
        [0.95, 0.95, 0.96], [0.16, 0.17, 0.20], [0.22, 0.30, 0.48], [0.55, 0.57, 0.60],
        [0.86, 0.24, 0.22], [0.96, 0.78, 0.22], [0.45, 0.68, 0.88], [0.93, 0.93, 0.90]
      ]);
      const crowdSkin = [[0.93, 0.78, 0.65], [0.86, 0.67, 0.53], [0.70, 0.52, 0.40], [0.52, 0.37, 0.27]];
      const crowdHair = [[0.12, 0.10, 0.09], [0.30, 0.20, 0.12], [0.55, 0.42, 0.26], [0.08, 0.08, 0.09]];
      let crowdCount = 0;
      function addSpectator(x, y, z, standing) {
        const shirt = crowdShirts[Math.floor(crowdRand() * crowdShirts.length)];
        const skin = crowdSkin[Math.floor(crowdRand() * crowdSkin.length)];
        const tH = standing ? 0.78 : 0.56;
        const base = y + (standing ? 0.62 : 0.10);
        matteBuilder.addSculptBox(x, base + tH * 0.5, z, 0.46, tH, 0.34, shirt, 0.86, 0.86);
        matteBuilder.addSculptBox(x, base + tH + 0.15, z, 0.25, 0.27, 0.25, skin);
        const r = crowdRand();
        if (r < 0.30) {
          // cap in a team colour
          const cap = crowdShirts[Math.floor(crowdRand() * 6)];
          matteBuilder.addSculptBox(x, base + tH + 0.31, z, 0.29, 0.07, 0.30, cap);
        } else if (r < 0.75) {
          matteBuilder.addSculptBox(x, base + tH + 0.30, z, 0.26, 0.06, 0.26, crowdHair[Math.floor(crowdRand() * crowdHair.length)]);
        }
        if (crowdRand() < 0.14) {
          // a cheering arm in the air
          const side = crowdRand() < 0.5 ? -1 : 1;
          matteBuilder.addSculptBox(x + side * 0.27, base + tH + 0.18, z, 0.11, 0.48, 0.11, skin);
        }
        crowdCount++;
      }
      function addCrowdToStand(key, opts) {
        const model = lib[key];
        if (!model) return;
        const piv = opts.useTilePivot ? model.tilePivot : model.center;
        const sx = opts.sx !== undefined ? opts.sx : (opts.scale || 1);
        const sy = opts.sy !== undefined ? opts.sy : (opts.scale || 1);
        const sz = opts.sz !== undefined ? opts.sz : (opts.scale || 1);
        const cosY = Math.cos(opts.rotY || 0), sinY = Math.sin(opts.rotY || 0);
        const toWorld = (px, py, pz) => {
          const lx = (px - piv[0]) * sx, ly = (py - piv[1]) * sy, lz = (pz - piv[2]) * sz;
          return [opts.x + lx * cosY + lz * sinY, (opts.y || 0) + ly, opts.z - lx * sinY + lz * cosY];
        };
        const occupancy = opts.occupancy ?? 0.86;
        for (const part of model.parts) {
          if (part.matName !== 'red') continue;
          let topY = -1e9;
          for (let i = 0; i < part.pos.length / 3; i++) topY = Math.max(topY, part.pos[i * 3 + 1]);
          for (let t = 0; t < part.indices.length; t += 3) {
            const ia = part.indices[t], ib = part.indices[t + 1], ic = part.indices[t + 2];
            const A = toWorld(part.pos[ia * 3], part.pos[ia * 3 + 1], part.pos[ia * 3 + 2]);
            const B = toWorld(part.pos[ib * 3], part.pos[ib * 3 + 1], part.pos[ib * 3 + 2]);
            const C = toWorld(part.pos[ic * 3], part.pos[ic * 3 + 1], part.pos[ic * 3 + 2]);
            const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
            const wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
            const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            const area2 = Math.hypot(nx, ny, nz);
            if (area2 < 1e-6 || Math.abs(ny) / area2 < 0.85) continue; // tier tops only
            const isPlatform = Math.abs(part.pos[ia * 3 + 1] - topY) < 1e-3;
            const area = area2 * 0.5;
            const density = isPlatform ? 0.32 : 1.25; // people per m^2 (back walkway: a standing crowd)
            const n = Math.floor(area * density * occupancy + crowdRand());
            for (let k = 0; k < n; k++) {
              let a = crowdRand(), b = crowdRand();
              if (a + b > 1) { a = 1 - a; b = 1 - b; }
              addSpectator(A[0] + ux * a + wx * b, A[1] + uy * a + wy * b, A[2] + uz * a + wz * b, isPlatform);
            }
          }
        }
      }
      const placeStand = (key, opts) => {
        place(key, opts);
        addCrowdToStand(key, opts);
      };

      const samples = track.samples;
      const N = samples.length;
      const sf = samples[0];

      // 1. START / FINISH ROUNDED ARCH GANTRY + CHECKERED FLAGS
      place('overheadLights', {
        x: sf.x, y: sf.y - 0.05, z: sf.z,
        rotY: -Math.PI * 0.5, // Spans across Z, start lights face -X toward grid!
        sx: 22.8, sy: 13.8, sz: 13.8,
        matColors: { red: [0.93, 0.36, 0.22] }
      });
      place('flagCheckers', { x: sf.x - 1.5, y: sf.y, z: sf.z - 12.6, rotY: 0, scale: 7.2 });
      place('flagCheckers', { x: sf.x - 1.5, y: sf.y, z: sf.z + 12.6, rotY: 0, scale: 7.2 });

      // 2. GRAND PRIX PADDOCK vs 720m 3-STAGE DRAMATIC PROVING GROUND ARCHITECTURE
      if (track.isTestTrack) {
        const sGate1 = track.sampleAtS(275);
        const sGate2 = track.sampleAtS(545);
        const sFin = track.sampleAtS(track.testFinishS || 720);
        [
          { sp: sGate1, col: [0.18, 0.62, 0.96] },
          { sp: sGate2, col: [0.95, 0.52, 0.16] }
        ].forEach(cfg => {
          place('overheadRoundColored', {
            x: cfg.sp.x, y: cfg.sp.y - 0.1, z: cfg.sp.z,
            rotY: Math.atan2(-cfg.sp.tx, -cfg.sp.tz),
            sx: cfg.sp.width + 7.2, sy: 11.2, sz: 11.2,
            matColors: { red: cfg.col }
          });
        });
        // High-Pressure Wet-Weather Sprinkler Floodlight Masts along Stage 2 Storm Zone!
        [345, 405, 465, 520].forEach((sPos, idx) => {
          const sp = track.sampleAtS(sPos);
          const side = idx % 2 === 0 ? -1 : 1;
          const dist = sp.width * 0.5 + 3.8;
          place('lightPostLarge', {
            x: sp.x + sp.rx * side * dist,
            y: sp.y - 0.1,
            z: sp.z + sp.rz * side * dist,
            rotY: Math.atan2(sp.tx, sp.tz) + (side > 0 ? Math.PI : 0),
            scale: 12.2
          });
        });
        // Checkered Finish Gantry + Flags + Observation Grandstands squarely straddling the track at 720m!
        place('overheadLights', {
          x: sFin.x, y: sFin.y - 0.05, z: sFin.z,
          rotY: Math.atan2(-sFin.tx, -sFin.tz),
          sx: 22.8, sy: 13.8, sz: 13.8,
          matColors: { red: [0.95, 0.72, 0.14] }
        });
        place('flagCheckers', { x: sFin.x - sFin.rx * 12.8, y: sFin.y, z: sFin.z - sFin.rz * 12.8, rotY: 0, scale: 7.4 });
        place('flagCheckers', { x: sFin.x + sFin.rx * 12.8, y: sFin.y, z: sFin.z + sFin.rz * 12.8, rotY: 0, scale: 7.4 });
        [-325, -270, 235, 280].forEach((gx, idx) => {
          const gz = gx < 0 ? -80.0 : -55.0;
          placeStand('grandStandCovered', {
            x: gx, y: -0.1, z: gz, rotY: 0,
            sx: 26.0, sy: 10.2, sz: 14.0, useTilePivot: true,
            matColors: { red: idx % 2 === 0 ? [0.20, 0.55, 0.88] : [0.94, 0.60, 0.18] }
          });
        });
      } else {
        // NORTH MAIN STRAIGHT: 3-STORY RACE CONTROL COMPLEX + COVERED STADIUM GRANDSTANDS (facing +Z South!)
        const ctrlX = -38.0, ctrlZ = -235.5;
        const ctrlS = 14.2;
        place('pitsGarageCorner', {
          x: ctrlX, y: -0.1, z: ctrlZ, rotY: 0, scale: ctrlS, useTilePivot: true,
          matColors: { red: [0.94, 0.46, 0.20] }
        });
        place('pitsOfficeCorner', {
          x: ctrlX, y: -0.1 + 0.69 * ctrlS, z: ctrlZ, rotY: 0, scale: ctrlS, useTilePivot: true,
          matColors: { red: [0.94, 0.46, 0.20] }
        });
        place('pitsOfficeRoof', {
          x: ctrlX, y: -0.1 + (0.69 + 0.49) * ctrlS, z: ctrlZ, rotY: 0, sx: ctrlS, sy: ctrlS * 0.85, sz: ctrlS, useTilePivot: true,
          matColors: { red: [0.90, 0.32, 0.24] }
        });
        const wingX = ctrlX - ctrlS;
        place('pitsGarage', {
          x: wingX, y: -0.1, z: ctrlZ, rotY: 0, scale: ctrlS, useTilePivot: true,
          matColors: { red: [0.22, 0.56, 0.90] }, bannerUV: UV_BANNER_GP
        });
        place('pitsOffice', {
          x: wingX, y: -0.1 + 0.69 * ctrlS, z: ctrlZ, rotY: 0, scale: ctrlS, useTilePivot: true,
          matColors: { red: [0.22, 0.56, 0.90] }
        });
        place('radarEquipment', {
          x: wingX, y: -0.1 + (0.69 + 0.49) * ctrlS, z: ctrlZ, rotY: 0.4, scale: ctrlS * 0.9, useTilePivot: true
        });
        place('bannerTowerRed', {
          x: ctrlX + 11.5, y: -0.1, z: -229.0, rotY: 0, scale: 11.5,
          matColors: { red: [0.94, 0.46, 0.20] }
        });

        const standSeatColors = [
          [0.90, 0.30, 0.28],
          [0.20, 0.55, 0.88],
          [0.94, 0.60, 0.18]
        ];
        const standXs = [-168, -138, -108, -78, -6, 24, 54, 84, 114];
        standXs.forEach((gx, idx) => {
          const sCol = standSeatColors[idx % standSeatColors.length];
          placeStand('grandStandCovered', {
            x: gx, y: -0.1, z: -234.0, rotY: 0,
            sx: 27.5, sy: 10.6, sz: 14.5, useTilePivot: true,
            matColors: { red: sCol }
          });
          const flagKey = idx % 3 === 0 ? 'flagCheckers' : (idx % 3 === 1 ? 'flagRed' : 'flagGreen');
          place(flagKey, { x: gx - 11.0, y: -0.1, z: -226.8, rotY: 0, scale: 6.2 });
          if (idx % 2 === 0) {
            place('lightPostLarge', { x: gx + 13.5, y: -0.1, z: -242.5, rotY: 0, scale: 14.5 });
          }
        });

        // 3. AI TEAM PIT GARAGES + VIP SUITES + HOSPITALITY TENTS (scales cleanly for 1..12 teams)
        const compactPits = (track.pitBoxSpacing || 36) < 26;
        const pitBayOffsets = compactPits ? [0] : [-6.1, 6.1];
        for (let t = 0; t < track.pitBoxes.length; t++) {
          const pb = track.pitBoxes[t];
          const tm = sim.teams[t];
          if (!tm) continue;
          const tCol = hexToRgb(tm.primary);
          const gz = -169.5;
          const gScaleX = compactPits ? 11.4 : 12.2, gScaleY = 7.6, gScaleZ = 10.5;

          for (const dx of pitBayOffsets) {
            place('pitsGarage', {
              x: pb.x + dx, y: -0.14, z: gz, rotY: Math.PI,
              sx: gScaleX, sy: gScaleY, sz: gScaleZ, useTilePivot: true,
              matColors: { red: tCol },
              bannerUV: UV_TEAM_BANNERS[t % UV_TEAM_BANNERS.length]
            });
          }
          place('pitsOffice', {
            x: pb.x + pitBayOffsets[0], y: -0.14 + 0.69 * gScaleY, z: gz, rotY: Math.PI,
            sx: gScaleX, sy: 5.8, sz: gScaleZ * 0.96, useTilePivot: true,
            matColors: { red: tCol }
          });
          if (!compactPits) {
            place('tent', {
              x: pb.x + 14.6, y: -0.14, z: gz - 0.8, rotY: Math.PI,
              scale: 6.8, useTilePivot: true,
              matColors: { red: tCol }
            });
            place('lightPostModern', {
              x: pb.x - 14.2, y: -0.14, z: -176.8, rotY: Math.PI, scale: 9.2
            });
          }
        }

        // ===== Venue detail (added): pit wall with team stands, crews + tyre stacks in every box, adboards =====
        {
          const B = matteBuilder;
          const concrete = [0.90, 0.91, 0.92], wallDark = [0.18, 0.20, 0.24];
          // Continuous pit wall between the main straight and the pit lane (sits just behind the invisible track wall)
          const pwZ = -196.6, pwX0 = -170, pwX1 = 66;
          B.addSculptBox((pwX0 + pwX1) * 0.5, 0.55, pwZ, pwX1 - pwX0, 1.1, 0.45, concrete);
          B.addSculptBox((pwX0 + pwX1) * 0.5, 1.12, pwZ, pwX1 - pwX0, 0.06, 0.52, wallDark);
          B.addSculptBox((pwX0 + pwX1) * 0.5, 0.30, pwZ + 0.24, pwX1 - pwX0, 0.16, 0.02, [0.95, 0.47, 0.18]);
          const person = (x, z, shirt, seated) => {
            const skin = crowdSkin[Math.floor(crowdRand() * crowdSkin.length)];
            const legH = seated ? 0.45 : 0.85;
            B.addSculptBox(x, legH * 0.5, z, 0.36, legH, 0.26, [0.14, 0.15, 0.18]);
            B.addSculptBox(x, legH + 0.32, z, 0.50, 0.64, 0.32, shirt, 0.9, 0.9);
            B.addSculptBox(x, legH + 0.80, z, 0.26, 0.28, 0.26, skin);
            B.addSculptBox(x, legH + 0.97, z, 0.29, 0.07, 0.30, shirt);
          };
          for (let t = 0; t < track.pitBoxes.length; t++) {
            const pb = track.pitBoxes[t];
            const tCol = hexToRgb(sim.teams[t].primary);
            // Team pit-wall stand: raised platform, team canopy, two timing screens, two engineers
            const sx = pb.x - 4, sz = pwZ + 1.75;
            B.addSculptBox(sx, 0.35, sz, 5.2, 0.7, 2.2, [0.30, 0.32, 0.36]);
            for (const dx of [-2.4, 2.4]) B.addSculptBox(sx + dx, 1.95, sz + 0.9, 0.12, 2.5, 0.12, [0.25, 0.27, 0.30]);
            B.addSculptBox(sx, 3.25, sz + 0.3, 5.6, 0.14, 2.9, tCol);
            for (const dx of [-1.2, 1.2]) {
              B.addSculptBox(sx + dx, 1.65, sz - 0.65, 1.0, 0.62, 0.08, [0.08, 0.09, 0.11]);
              B.addSculptBox(sx + dx, 1.65, sz - 0.60, 0.86, 0.50, 0.02, [0.28, 0.62, 0.85]);
              person(sx + dx, sz + 0.25, tCol, true);
            }
            // Pit crew waiting on the garage side of the box (clear of the car's path in and out)
            const crewZ = -178.6;
            person(pb.x + 3.4, crewZ, tCol, false);
            person(pb.x + 4.5, crewZ + 1.1, tCol, false);
            person(pb.x - 11.8, crewZ, tCol, false);
            person(pb.x - 12.8, crewZ + 1.0, tCol, false);
            // Spare tyre stacks (black with a team-coloured rim band) and a tool trolley
            for (const [tx, tz] of [[pb.x + 6.2, -177.2], [pb.x + 7.2, -177.2]]) {
              for (let k = 0; k < 4; k++) {
                B.addEllipticConeY(tx, k * 0.26, tz, 0.34, 0.34, 0.34, 0.34, 0.25, 12, [0.10, 0.10, 0.11]);
                B.addEllipticConeY(tx, k * 0.26 + 0.11, tz, 0.345, 0.345, 0.345, 0.345, 0.04, 12, tCol);
              }
            }
            B.addSculptBox(pb.x - 14.6, 0.55, -177.4, 1.3, 0.9, 0.7, [0.86, 0.20, 0.20]);
            B.addSculptBox(pb.x - 14.6, 1.04, -177.4, 1.36, 0.08, 0.76, [0.20, 0.21, 0.24]);

            // ----- Garage interiors (added): every bay gets a branded back wall, data screens, engineers, tyres in blankets, cabinets -----
            // Bay geometry (pitsGarage, rotY = PI, 12.2 x 7.6 x 10.5): inside x = X +/- 5.12, floor y ~ 0.01, ceiling y ~ 3.28,
            // doors open at z = -174.75, back wall at z = -165.2.
            const slab = (x0, x1, y0, y1, z0, z1, col) =>
              B.addSculptBox((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), col);
            const tDark = [tCol[0] * 0.55, tCol[1] * 0.55, tCol[2] * 0.55];
            const bannerUV = UV_TEAM_BANNERS[t % UV_TEAM_BANNERS.length];
            const zBack = -165.2, zDoor = -174.75;
            for (const dx of pitBayOffsets) {
              const X = pb.x + dx;
              // epoxy floor + team line at the door
              slab(X - 5.1, X + 5.1, 0.012, 0.045, zDoor + 0.05, zBack - 0.05, [0.64, 0.66, 0.70]);
              slab(X - 5.1, X + 5.1, 0.012, 0.055, zDoor + 0.35, zDoor + 0.65, tCol);
              // back wall: team-colour dado, dark upper panel, banner, three data screens
              slab(X - 5.1, X + 5.1, 0.04, 1.12, zBack - 0.06, zBack - 0.01, tCol);
              slab(X - 5.1, X + 5.1, 1.12, 1.18, zBack - 0.07, zBack - 0.01, [0.86, 0.87, 0.89]);
              slab(X - 5.1, X + 5.1, 1.18, 3.26, zBack - 0.05, zBack - 0.01, [0.13, 0.14, 0.17]);
              {
                const bz = zBack - 0.075, by0 = 2.34, by1 = 3.02, bw = 4.1;
                // viewer looks +z here (+x is screen-left); this atlas orientation needs v0/v1 swapped on this face
                B.addQuad([X + bw, by0, bz], [X - bw, by0, bz], [X - bw, by1, bz], [X + bw, by1, bz], [1, 1, 1],
                  [bannerUV[0], bannerUV[3], bannerUV[2], bannerUV[1]]);
              }
              for (const sxOff of [-1.18, 0, 1.18]) {
                slab(X + sxOff - 0.52, X + sxOff + 0.52, 1.42, 2.10, zBack - 0.12, zBack - 0.05, [0.06, 0.07, 0.09]);
                slab(X + sxOff - 0.46, X + sxOff + 0.46, 1.48, 2.04, zBack - 0.135, zBack - 0.11,
                  sxOff === 0 ? [0.30, 0.64, 0.86] : [0.24, 0.52, 0.42]);
              }
              // engineers' desk in front of the screen wall, two engineers watching it
              slab(X - 1.85, X + 1.85, 0.0, 0.76, zBack - 1.15, zBack - 0.45, [0.22, 0.23, 0.27]);
              slab(X - 1.90, X + 1.90, 0.76, 0.82, zBack - 1.20, zBack - 0.40, [0.80, 0.82, 0.85]);
              person(X - 0.8, zBack - 1.75, tCol, true);
              person(X + 0.8, zBack - 1.75, tCol, true);
              // tyre sets in team-colour warming blankets against the back wall
              for (const tx of [X - 4.05, X - 3.25, X - 2.45, X + 2.45, X + 3.25, X + 4.05]) {
                const tz = zBack - 0.5;
                B.addEllipticConeY(tx, 0.02, tz, 0.35, 0.35, 0.35, 0.35, 1.04, 12, tCol);
                for (let k = 1; k < 4; k++) B.addEllipticConeY(tx, 0.02 + k * 0.26 - 0.02, tz, 0.356, 0.356, 0.356, 0.356, 0.04, 12, tDark);
                B.addEllipticConeY(tx, 1.06, tz, 0.35, 0.35, 0.06, 0.06, 0.05, 12, [0.10, 0.10, 0.11]);
              }
              // roll cabinets along both side walls
              for (const side of [-1, 1]) {
                const cx = X + side * (5.12 - 0.36);
                for (const cz of [-167.25, -169.35]) {
                  slab(cx - 0.34, cx + 0.34, 0.06, 1.02, cz - 0.85, cz + 0.85, [0.19, 0.20, 0.23]);
                  slab(cx - 0.37, cx + 0.37, 1.02, 1.07, cz - 0.88, cz + 0.88, [0.78, 0.80, 0.83]);
                  const fx = cx - side * 0.35;
                  for (const dy of [0.30, 0.55, 0.80]) slab(fx - 0.012, fx + 0.012, dy - 0.025, dy + 0.025, cz - 0.78, cz + 0.78, [0.62, 0.64, 0.68]);
                  slab(fx - 0.013, fx + 0.013, 0.90, 0.98, cz - 0.80, cz + 0.80, tCol);
                }
              }
              // ceiling light strips
              for (const lx of [-2.6, 2.6]) slab(X + lx - 0.2, X + lx + 0.2, 3.17, 3.23, zDoor + 0.6, zBack - 0.6, [0.98, 0.98, 0.95]);
            }
            // rooftop plant on the single-storey bay (the other bay carries the hospitality office)
            for (const ax of [pb.x + 3.6, pb.x + 8.6]) {
              slab(ax - 1.1, ax + 1.1, 5.18, 6.06, -168.8, -167.2, [0.80, 0.82, 0.85]);
              for (const fo of [-0.55, 0.55]) B.addEllipticConeY(ax + fo, 6.06, -168.0, 0.42, 0.42, 0.42, 0.42, 0.04, 14, [0.24, 0.25, 0.28]);
            }
            // ----- Team motorhome (added) in the paddock strip behind the garages -----
            {
              const mx = pb.x, mz0 = -160.8, mz1 = -156.4, gy = -0.14;
              const white = [0.93, 0.94, 0.95], glass = [0.17, 0.24, 0.33];
              slab(mx - 8.0, mx + 8.0, gy, 3.3, mz0, mz1, white);
              slab(mx - 8.03, mx + 8.03, 0.55, 0.82, mz0 - 0.03, mz1 + 0.03, tCol);
              slab(mx - 7.6, mx + 7.6, 1.05, 2.75, mz0 - 0.05, mz0 + 0.2, glass);
              slab(mx - 7.0, mx + 7.0, 3.3, 6.0, mz0 + 0.6, mz1 - 0.2, white);
              slab(mx - 6.6, mx + 6.6, 3.85, 5.45, mz0 + 0.55, mz0 + 0.8, glass);
              slab(mx - 7.1, mx + 7.1, 6.0, 6.22, mz0 + 0.5, mz1 - 0.1, tCol);
              slab(mx - 7.95, mx + 7.95, 3.3, 4.25, mz0 + 0.02, mz0 + 0.07, [0.62, 0.72, 0.80]);
              slab(mx - 3.2, mx + 3.2, 2.95, 3.08, mz0 - 1.25, mz0, tCol);
              for (const px of [-3.0, 3.0]) slab(mx + px - 0.05, mx + px + 0.05, gy, 2.95, mz0 - 1.2, mz0 - 1.1, [0.55, 0.57, 0.60]);
              person(mx - 4.6, -162.6, tCol, false);
              person(mx + 5.2, -162.2, crowdShirts[6 + (t % 4)], false);
            }
          }
          // Advertising boards along the main-straight fence in front of the grandstands
          const adZ = -223.75, adY0 = 0.18, adY1 = 1.28, adW = 7.4;
          const adUVs = [UV_BANNER_GP, UV_BANNER_SUB].concat(UV_TEAM_BANNERS);
          let ai = 0;
          for (let ax = -236; ax + adW < 148; ax += adW + 0.6) {
            if (ax < sf.x + 6 && ax + adW > sf.x - 6) continue; // keep the start gantry leg clear
            B.addSculptBox(ax + adW * 0.5, (adY0 + adY1) * 0.5, adZ - 0.12, adW, adY1 - adY0, 0.18, wallDark);
            const uv = adUVs[ai % adUVs.length];
            // atlas U runs the other way on this face: swap u0/u1 so the text reads correctly from the track
            B.addQuad([ax, adY0, adZ], [ax + adW, adY0, adZ], [ax + adW, adY1, adZ], [ax, adY1, adZ], [1, 1, 1], [uv[2], uv[1], uv[0], uv[3]]);
            ai++;
          }
        }

        // 4. SECTOR 2 & SECTOR 3 ARCHWAYS
        [
          { idx: Math.floor(N * 0.34), col: [0.22, 0.58, 0.92] },
          { idx: Math.floor(N * 0.67), col: [0.92, 0.52, 0.18] }
        ].forEach(cfg => {
          const sp = samples[cfg.idx];
          const rot = Math.atan2(-sp.tx, -sp.tz);
          place('overheadRoundColored', {
            x: sp.x, y: sp.y - 0.1, z: sp.z, rotY: rot,
            sx: sp.width + 7.2, sy: 11.2, sz: 11.2,
            matColors: { red: cfg.col }
          });
        });
      }

      // Turn 1 Outer Curved Grandstand & Canyon Hairpin Sunny Grandstand (verified safe clearance!)
      const extraStands = [
        { key: 'grandStandCoveredRound', x: 318, z: -214, rotY: -0.75, sx: 18, sy: 10.5, sz: 18, col: [0.90, 0.32, 0.28] },
        { key: 'grandStandAwning',       x:  12, z:  205, rotY:  1.95, sx: 24, sy: 10.0, sz: 14, col: [0.94, 0.58, 0.18] },
        { key: 'grandStandAwning',       x: 242, z:  296, rotY:  3.05, sx: 24, sy: 10.0, sz: 14, col: [0.22, 0.56, 0.90] }
      ];
      for (const st of extraStands) {
        const q = track.queryTrack(st.x, st.z);
        if (Math.abs(q.lateral) > q.halfWidth + 15.5) {
          const th = terrainHeightAndColor(st.x, st.z);
          placeStand(st.key, {
            x: st.x, y: th.y - 0.25, z: st.z, rotY: st.rotY,
            sx: st.sx, sy: st.sy, sz: st.sz,
            matColors: { red: st.col }
          });
        }
      }

      // Curated Trackside Billboards & Marshal Towers along outside of key corners
      const billboardSpots = [0.11, 0.22, 0.41, 0.54, 0.63, 0.78, 0.89];
      billboardSpots.forEach((frac, idx) => {
        const sp = samples[Math.floor(N * frac)];
        const outSign = -sp.turnSign || -1;
        const dist = sp.width * 0.5 + 11.5;
        const bx = sp.x + sp.rx * outSign * dist;
        const bz = sp.z + sp.rz * outSign * dist;
        const q = track.queryTrack(bx, bz);
        if (Math.abs(q.lateral) < q.halfWidth + 9.5) return;
        const by = terrainHeightAndColor(bx, bz).y - 0.15;
        // billboard.glb banner face is +Z, so rotY = atan2(-tx, -tz) faces oncoming cars!
        const rot = Math.atan2(-sp.tx, -sp.tz);
        place(idx % 2 === 0 ? 'billboard' : 'billboardLow', {
          x: bx, y: by, z: bz, rotY: rot, scale: 9.2,
          bannerUV: idx % 2 === 0 ? UV_BANNER_GP : UV_BANNER_SUB
        });
        if (idx % 3 === 0) {
          const tx = sp.x + sp.rx * outSign * (dist + 6.5);
          const tz = sp.z + sp.rz * outSign * (dist + 6.5);
          const qT = track.queryTrack(tx, tz);
          if (Math.abs(qT.lateral) > qT.halfWidth + 13.0) {
            place('bannerTowerRed', {
              x: tx, y: terrainHeightAndColor(tx, tz).y - 0.15, z: tz,
              rotY: Math.atan2(-sp.tx, -sp.tz), scale: 10.5,
              matColors: { red: idx === 0 ? [0.92, 0.34, 0.26] : [0.20, 0.62, 0.45] }
            });
          }
        }
      });

      // 5. SCENIC LAKESIDE BEACH CAMP & SECTOR 3 RALLY SERVICE PARK VIGNETTES!
      const lk = track.lake;
      const shoreX = lk.x - lk.rx * 0.86, shoreZ = lk.z - lk.rz * 0.42;
      if (Math.abs(track.queryTrack(shoreX, shoreZ).lateral) > 22) {
        const sy = terrainHeightAndColor(shoreX, shoreZ).y;
        place('canoe', { x: shoreX + 3.5, y: -0.05, z: shoreZ + 2.0, rotY: 0.85, scale: 5.2 });
        place('tent_detailedOpen', { x: shoreX - 5.5, y: sy, z: shoreZ - 3.5, rotY: 0.6, scale: 6.2 });
        place('campfire_stones', { x: shoreX - 1.5, y: sy, z: shoreZ - 1.2, rotY: 0, scale: 4.5 });
        place('log_stackLarge', { x: shoreX - 8.5, y: sy, z: shoreZ - 1.5, rotY: 1.2, scale: 5.0 });
      }

      // Sector 3 Rally Woods Service Camp (x = -305, z = 232)
      const campX = -302, campZ = 234;
      if (Math.abs(track.queryTrack(campX, campZ).lateral) > 24) {
        const cy = terrainHeightAndColor(campX, campZ).y - 0.15;
        place('tentLong', { x: campX, y: cy, z: campZ, rotY: 2.35, scale: 8.2, matColors: { red: [0.92, 0.48, 0.18] } });
        place('tentClosed', { x: campX - 14, y: cy, z: campZ - 8, rotY: 2.1, scale: 7.5, matColors: { red: [0.22, 0.56, 0.88] } });
        place('log_stackLarge', { x: campX + 11, y: cy, z: campZ + 5, rotY: 0.5, scale: 6.0 });
      }

      // 6. N2 CURVED STAR-SKIRT PINE GROVES, DUAL-TONE FORKED BROADLEAF TREES, CORNER SAFETY WALLS & BOULDERS!
      // 6.0 Classic Red-White Corner Safety Barrier Stacks along outside of heavy-braking turns
      for (let i = 0; i < N; i += 2) {
        const sp = samples[i];
        if (sp.surface !== 'tarmac' || Math.abs(sp.smoothCurv) < 0.017) continue;
        const outSign = -sp.turnSign || -1;
        const bDist = sp.width * 0.5 + 4.95;
        const bx = sp.x + sp.rx * outSign * bDist;
        const bz = sp.z + sp.rz * outSign * bDist;
        if (bz < -180 && bx > -255 && bx < 155) continue;
        place((i % 4 === 0) ? 'barrierRed' : 'barrierWhite', {
          x: bx, y: sp.y - 0.05, z: bz,
          rotY: Math.atan2(sp.tx, sp.tz),
          sx: 8.5, sy: 6.5, sz: 6.5
        });
      }

      let rng = 20261130;
      const rand = () => {
        rng = (rng * 1664525 + 1013904223) >>> 0;
        return rng / 4294967296;
      };

      const uprightTallPines  = ['tree_pineTallC_detailed', 'tree_pineTallD_detailed', 'tree_pineTallA_detailed', 'tree_pineTallB_detailed', 'starPine1', 'starPine3'];
      const uprightRoundPines = ['tree_pineRoundA', 'tree_pineRoundB', 'tree_pineRoundC'];
      const summerBroadKeys   = ['tree_detailed', 'tree_oak'];
      const autumnBroadKeys   = ['tree_detailed_fall', 'tree_oak_fall'];
      const saplingKeys       = ['tree_pineSmallA', 'tree_pineSmallB'];
      const rockKeys          = ['rock_largeA', 'rock_largeB', 'rock_largeC', 'stone_largeA', 'stone_largeB', 'stone_tallA', 'stone_tallB'];

      const greenShades = [
        [0.18, 0.42, 0.29], // Deep Alpine Spruce
        [0.23, 0.48, 0.33], // Sunlit Forest Pine
        [0.28, 0.53, 0.34], // Lush Meadow Cedar
        [0.20, 0.45, 0.31]  // Mountain Fir
      ];
      const summerCrownPairs = [
        { low: [0.20, 0.45, 0.30], high: [0.30, 0.56, 0.35] },
        { low: [0.24, 0.49, 0.32], high: [0.35, 0.59, 0.36] }
      ];
      const autumnCrownPairs = [
        { low: [0.84, 0.46, 0.19], high: [0.95, 0.67, 0.25] }, // Golden Amber Maple
        { low: [0.76, 0.33, 0.18], high: [0.90, 0.52, 0.21] }, // Warm Russet Maple
        { low: [0.88, 0.55, 0.20], high: [0.96, 0.73, 0.28] }  // Sunlit Honey Larch
      ];
      const darkBark = [0.36, 0.24, 0.16];
      const rockShades = [
        [0.56, 0.53, 0.50],
        [0.62, 0.56, 0.49],
        [0.49, 0.48, 0.47]
      ];

      function isClearOfPaddockAndLake(x, z, padRoad = 14.0) {
        if (!track.isTestTrack && x > -278 && x < 178 && z > -258 && z < -150) return false;
        if (track.isTestTrack && z < -42 && z > -96 && (x < -225 || x > 340)) return false;
        const q = track.queryTrack(x, z);
        if (Math.abs(q.lateral) < q.halfWidth + padRoad) return false;
        if (Math.hypot((x - lk.x) / lk.rx, (z - lk.z) / lk.rz) < 1.06) return false;
        for (const st of extraStands) {
          if (Math.hypot(x - st.x, z - st.z) < 20.0) return false;
        }
        return true;
      }

      // 6A. Natural Mossy Boulders nestled smoothly into Canyon Slopes & Rally Shoulders
      for (let r = 0; r < 210; r++) {
        const rx = -510 + rand() * 980;
        const rz = -380 + rand() * 780;
        if (!isClearOfPaddockAndLake(rx, rz, 13.0)) continue;
        const th = terrainHeightAndColor(rx, rz);
        const rKey = rockKeys[Math.floor(rand() * rockKeys.length)];
        const rShade = rockShades[Math.floor(rand() * rockShades.length)];
        const sc = (th.y > 6.0 ? 6.2 : 3.8) + rand() * 5.2;
        place(rKey, {
          x: rx, y: th.y - 0.35, z: rz,
          rotY: rand() * Math.PI * 2,
          scale: sc,
          matColors: { dirt: rShade, stone: rShade, grass: [0.30, 0.51, 0.30] }
        });
      }

      // 6B. Lush N2 Curved Star-Skirt Pine Groves + Dual-Tone Forked Broadleaf Trees (~1,580 sculpted trees!)
      let treeCount = 0;
      const treeSpots = [];
      for (let g = 0; g < 575; g++) {
        const gx = -540 + rand() * 1040;
        const gz = -400 + rand() * 830;
        const members = 2 + Math.floor(rand() * 4);

        for (let m = 0; m < members; m++) {
          const tx = gx + (m === 0 ? 0 : (rand() - 0.5) * 20.0);
          const tz = gz + (m === 0 ? 0 : (rand() - 0.5) * 20.0);
          if (!isClearOfPaddockAndLake(tx, tz, 13.8)) continue;

          const q = track.queryTrack(tx, tz);
          const th = terrainHeightAndColor(tx, tz);
          const isAutumn = (q.sample.sector === 3 && rand() < 0.46) || rand() < 0.17;

          const nearTrack = Math.abs(q.lateral) < q.halfWidth + 85.0;
          let key, scale, matCols;
          if (isAutumn) {
            const pair = autumnCrownPairs[Math.floor(rand() * autumnCrownPairs.length)];
            if (nearTrack && rand() < 0.56) {
              // Upright Kenney Autumn Maple / Oak along trackside corridor (0.0~0.1 deg upright trunk!)
              key = autumnBroadKeys[Math.floor(rand() * autumnBroadKeys.length)];
              scale = (m === 0 ? 9.4 : 7.4) + rand() * 3.0;
              matCols = { leafsFall: pair.low, leafsCrown: pair.high, _defaultMat: pair.high, woodBark: darkBark, woodBirch: [0.86, 0.82, 0.75] };
            } else {
              // Upright Golden Autumn Larch / Tall Pine!
              key = uprightTallPines[Math.floor(rand() * uprightTallPines.length)];
              const isTallMesh = key.startsWith('tree_pineTall');
              scale = (isTallMesh ? (m === 0 ? 7.6 : 5.8) : (m === 0 ? 12.2 : 9.2)) + rand() * 3.2;
              matCols = { leafsDark: pair.low, _defaultMat: pair.high, woodBark: darkBark, woodBarkDark: darkBark };
            }
          } else {
            const gCol = greenShades[Math.floor(rand() * greenShades.length)];
            const gHigh = [Math.min(1, gCol[0] * 1.18), Math.min(1, gCol[1] * 1.16), Math.min(1, gCol[2] * 1.12)];
            const roll = rand();
            if (roll < 0.58) {
              // Crisp Upright Alpine Tall Spruce / Fir!
              key = uprightTallPines[Math.floor(rand() * uprightTallPines.length)];
              const isTallMesh = key.startsWith('tree_pineTall');
              scale = (isTallMesh ? (m === 0 ? 8.0 : 6.0) : (m === 0 ? 12.5 : 9.0)) + rand() * 3.4;
              matCols = { leafsDark: gCol, _defaultMat: gHigh, woodBark: darkBark, woodBarkDark: darkBark };
            } else if (roll < 0.82) {
              // Full-bodied Upright Round Alpine Pine!
              key = uprightRoundPines[Math.floor(rand() * uprightRoundPines.length)];
              scale = (m === 0 ? 9.2 : 7.0) + rand() * 3.0;
              matCols = { leafsDark: gCol, _defaultMat: gHigh, woodBarkDark: darkBark };
            } else if (roll < 0.94 && nearTrack) {
              // Upright Summer Broadleaf Oak / Maple along trackside corridor!
              const sPair = summerCrownPairs[Math.floor(rand() * summerCrownPairs.length)];
              key = summerBroadKeys[Math.floor(rand() * summerBroadKeys.length)];
              scale = (m === 0 ? 9.2 : 7.2) + rand() * 2.8;
              matCols = { leafsGreen: sPair.low, leafsFall: sPair.low, _defaultMat: sPair.high, woodBark: darkBark };
            } else {
              key = saplingKeys[Math.floor(rand() * saplingKeys.length)];
              scale = 5.4 + rand() * 2.2;
              matCols = { leafsDark: gCol, leafsGreen: gCol, woodBarkDark: darkBark };
            }
          }

          place(key, {
            x: tx, y: th.y - 0.18, z: tz,
            rotY: rand() * Math.PI * 2,
            scale,
            leanX: (rand() - 0.5) * 0.012,
            leanZ: (rand() - 0.5) * 0.012,
            foliageGrad: true,
            matColors: matCols
          });
          treeCount++;
          treeSpots.push(tx, tz);
        }
      }

      // 6D. Low Meadow Shrubbery & Sunlit Wildflower Patches along outer grass verges
      for (let b = 0; b < 170; b++) {
        const bx = -440 + rand() * 860;
        const bz = -320 + rand() * 660;
        if (!isClearOfPaddockAndLake(bx, bz, 10.2)) continue;
        const th = terrainHeightAndColor(bx, bz);
        if (th.y > 10.5) continue;
        const isFlower = rand() < 0.42;
        const key = isFlower
          ? (rand() < 0.55 ? 'flower_yellowA' : 'flower_redA')
          : (rand() < 0.5 ? 'plant_bushDetailed' : 'plant_bushLarge');
        place(key, {
          x: bx, y: th.y - 0.08, z: bz,
          rotY: rand() * Math.PI * 2,
          scale: isFlower ? (3.2 + rand() * 1.8) : (3.4 + rand() * 2.2)
        });
      }

      // ===== Venue detail (added): standing spectator banks behind a fence at the busiest corners =====
      let bankCount = 0;
      const fanBankSpots = [];
      window.__kisaFanBanks = fanBankSpots;
      if (!track.isTestTrack) {
        const cand = [];
        for (let i = 0; i < N; i += 6) {
          const sp = samples[i];
          if (sp.surface !== 'tarmac' || Math.abs(sp.smoothCurv) < 0.014) continue;
          cand.push({ i, c: Math.abs(sp.smoothCurv) });
        }
        cand.sort((a, b) => b.c - a.c);
        const chosen = [];
        for (const cd of cand) {
          if (bankCount >= 5) break;
          const sp = samples[cd.i];
          if (chosen.some(j => Math.abs(j - cd.i) < N * 0.08)) continue;
          const outSign = -sp.turnSign || -1;
          const dist = sp.width * 0.5 + 15.0;
          const cx = sp.x + sp.rx * outSign * dist, cz = sp.z + sp.rz * outSign * dist;
          const q = track.queryTrack(cx, cz);
          if (Math.abs(q.lateral) < q.halfWidth + 12) continue;          // never on another part of the track
          if (!isClearOfPaddockAndLake(cx, cz, 12.0)) continue;
          let blocked = false;
          for (let k = 0; k < treeSpots.length; k += 2) {
            if (Math.hypot(treeSpots[k] - cx, treeSpots[k + 1] - cz) < 9.0) { blocked = true; break; }
          }
          if (blocked) continue;
          chosen.push(cd.i);
          bankCount++;
          fanBankSpots.push([+cx.toFixed(1), +cz.toFixed(1), cd.i]);
          const th = terrainHeightAndColor(cx, cz);
          const tx = sp.tx, tz = sp.tz;                   // along the track
          const nx = -sp.rx * outSign, nz = -sp.rz * outSign; // towards the track
          const len = 18.0;
          // Fence: posts + two rails, parallel to the track
          for (let f = -len * 0.5; f <= len * 0.5 + 0.01; f += 2.25) {
            matteBuilder.addSculptBox(cx + tx * f + nx * 1.2, th.y + 0.6, cz + tz * f + nz * 1.2, 0.08, 1.2, 0.08, [0.30, 0.32, 0.36]);
          }
          for (const ry of [0.55, 1.12]) {
            const ax = cx - tx * len * 0.5 + nx * 1.2, az = cz - tz * len * 0.5 + nz * 1.2;
            const bx = cx + tx * len * 0.5 + nx * 1.2, bz = cz + tz * len * 0.5 + nz * 1.2;
            matteBuilder.addQuad([ax, th.y + ry - 0.04, az], [bx, th.y + ry - 0.04, bz], [bx, th.y + ry + 0.04, bz], [ax, th.y + ry + 0.04, az], [0.92, 0.47, 0.18]);
            matteBuilder.addQuad([bx, th.y + ry - 0.04, bz], [ax, th.y + ry - 0.04, az], [ax, th.y + ry + 0.04, az], [bx, th.y + ry + 0.04, bz], [0.92, 0.47, 0.18]);
          }
          // Three loose rows of standing fans behind the fence, a few team flags waving above them
          for (let row = 0; row < 3; row++) {
            for (let f = -len * 0.5 + 0.6; f < len * 0.5 - 0.4; f += 0.72) {
              if (crowdRand() < 0.18) continue;
              const jitA = (crowdRand() - 0.5) * 0.35, jitB = (crowdRand() - 0.5) * 0.3;
              const px = cx + tx * (f + jitA) - nx * (row * 0.95 + jitB);
              const pz = cz + tz * (f + jitA) - nz * (row * 0.95 + jitB);
              addSpectator(px, terrainHeightAndColor(px, pz).y - 0.55 + row * 0.12, pz, true);
            }
          }
          for (let fl = 0; fl < 3; fl++) {
            const f = -len * 0.35 + fl * len * 0.35 + (crowdRand() - 0.5) * 2;
            const px = cx + tx * f - nx * 1.4, pz = cz + tz * f - nz * 1.4;
            const py = terrainHeightAndColor(px, pz).y;
            const fc = crowdShirts[Math.floor(crowdRand() * 6)];
            matteBuilder.addSculptBox(px, py + 1.6, pz, 0.05, 3.2, 0.05, [0.85, 0.86, 0.88]);
            matteBuilder.addQuad([px, py + 2.55, pz], [px + tx * 1.4, py + 2.55, pz + tz * 1.4], [px + tx * 1.4, py + 3.15, pz + tz * 1.4], [px, py + 3.15, pz], fc);
            matteBuilder.addQuad([px + tx * 1.4, py + 2.55, pz + tz * 1.4], [px, py + 2.55, pz], [px, py + 3.15, pz], [px + tx * 1.4, py + 3.15, pz + tz * 1.4], fc);
          }
        }
      }

      // ===== Venue detail (added): marshal posts + TV camera towers behind the barriers, like a real circuit =====
      // Placed midway between the director's trackside camera posts (every 105 m from s = 20), so no camera eye sits inside one.
      let marshalPosts = 0, tvTowers = 0;
      const marshalSpots = [];
      window.__kisaMarshalSpots = marshalSpots;
      if (!track.isTestTrack) {
        const MB = matteBuilder;
        // oriented box: u = unit tangent (along), n = (-uz, ux) (across); faces always wound outward
        const obox = (cx, y0, y1, cz, ux, uz, along, across, col) => {
          const nx = -uz, nz = ux, ha = along * 0.5, hb = across * 0.5, cy = (y0 + y1) * 0.5;
          const P = (sa, sb, y) => [cx + ux * sa * ha + nx * sb * hb, y, cz + uz * sa * ha + nz * sb * hb];
          const faces = [
            [P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1)],
            [P(-1, -1, y0), P(-1, 1, y0), P(1, 1, y0), P(1, -1, y0)],
            [P(1, -1, y0), P(1, 1, y0), P(1, 1, y1), P(1, -1, y1)],
            [P(-1, 1, y0), P(-1, -1, y0), P(-1, -1, y1), P(-1, 1, y1)],
            [P(1, 1, y0), P(-1, 1, y0), P(-1, 1, y1), P(1, 1, y1)],
            [P(-1, -1, y0), P(1, -1, y0), P(1, -1, y1), P(-1, -1, y1)]
          ];
          for (const f of faces) {
            const ax = f[1][0] - f[0][0], ay = f[1][1] - f[0][1], az = f[1][2] - f[0][2];
            const bx = f[3][0] - f[0][0], by = f[3][1] - f[0][1], bz = f[3][2] - f[0][2];
            const qx = ay * bz - az * by, qy = az * bx - ax * bz, qz = ax * by - ay * bx;
            const mx = (f[0][0] + f[2][0]) * 0.5 - cx, my = (f[0][1] + f[2][1]) * 0.5 - cy, mz = (f[0][2] + f[2][2]) * 0.5 - cz;
            if (qx * mx + qy * my + qz * mz >= 0) MB.addQuad(f[0], f[1], f[2], f[3], col);
            else MB.addQuad(f[0], f[3], f[2], f[1], col);
          }
        };
        const crewMan = (x, y, z, suit, cap) => {
          const skin = crowdSkin[Math.floor(crowdRand() * crowdSkin.length)];
          MB.addSculptBox(x, y + 0.42, z, 0.34, 0.84, 0.26, suit);
          MB.addSculptBox(x, y + 1.16, z, 0.50, 0.64, 0.32, suit, 0.9, 0.9);
          MB.addSculptBox(x, y + 1.63, z, 0.26, 0.28, 0.26, skin);
          MB.addSculptBox(x, y + 1.80, z, 0.29, 0.07, 0.30, cap);
        };
        const billboardXZ = billboardSpots.map(frac => {
          const sp = samples[Math.floor(N * frac)];
          const o = -sp.turnSign || -1, d = sp.width * 0.5 + 11.5;
          return [sp.x + sp.rx * o * d, sp.z + sp.rz * o * d];
        });
        const nearAny = (x, z, list, r) => list.some(p => Math.hypot(p[0] - x, p[1] - z) < r);
        const treeNear = (x, z, r) => {
          for (let k = 0; k < treeSpots.length; k += 2) if (Math.hypot(treeSpots[k] - x, treeSpots[k + 1] - z) < r) return true;
          return false;
        };
        const orange = [0.96, 0.50, 0.14], white = [0.94, 0.95, 0.96], concrete = [0.70, 0.71, 0.73];
        let k = 0;
        for (let sAt = 72; sAt < track.totalLength - 40; sAt += 105, k++) {
          const sp = track.sampleAtS(sAt);
          const isTower = (k % 3 === 1);
          const curvOut = -(Math.sign(sp.smoothCurv || 0) || 1);   // sampleAtS() has no turnSign
          const sides = Math.abs(sp.smoothCurv || 0) > 0.006 ? [curvOut, -curvOut] : (k % 2 ? [1, -1] : [-1, 1]);
          for (const side of sides) {
            const dist = sp.width * 0.5 + (isTower ? 10.5 : 7.5);
            const px = sp.x + sp.rx * side * dist, pz = sp.z + sp.rz * side * dist;
            const q = track.queryTrack(px, pz);
            if (Math.abs(q.lateral) < q.halfWidth + (isTower ? 8.5 : 5.5)) continue; // other parts of the circuit
            if (!isClearOfPaddockAndLake(px, pz, 5.0)) continue;
            if (treeNear(px, pz, isTower ? 5.0 : 4.0)) continue;
            if (nearAny(px, pz, billboardXZ, 16) || nearAny(px, pz, fanBankSpots, 22) || nearAny(px, pz, marshalSpots, 60)) continue;
            marshalSpots.push([+px.toFixed(1), +pz.toFixed(1), isTower ? 1 : 0, sAt]);
            const ux = sp.tx, uz = sp.tz;
            const tnx = -sp.rx * side, tnz = -sp.rz * side;   // unit vector towards the track
            let gy = 1e9;
            for (const [da, db] of [[-1.8, -1.6], [1.8, -1.6], [-1.8, 1.6], [1.8, 1.6]]) {
              gy = Math.min(gy, terrainHeightAndColor(px + ux * da + tnx * db, pz + uz * da + tnz * db).y);
            }
            if (!isTower) {
              // concrete pad, white hut with an orange band + roof, window facing the track, two marshals, flag, extinguisher
              obox(px, gy - 0.45, gy + 0.12, pz, ux, uz, 3.6, 3.2, concrete);
              const hx = px - tnx * 0.7, hz = pz - tnz * 0.7;
              obox(hx, gy + 0.12, gy + 2.3, hz, ux, uz, 2.4, 1.5, white);
              obox(hx, gy + 1.55, gy + 1.78, hz, ux, uz, 2.43, 1.53, orange);
              obox(hx, gy + 2.3, gy + 2.46, hz, ux, uz, 2.9, 2.0, orange);
              obox(hx + tnx * 0.76, gy + 0.85, gy + 1.42, hz + tnz * 0.76, ux, uz, 1.6, 0.03, [0.16, 0.22, 0.30]);
              const m1x = px + tnx * 0.75 - ux * 0.65, m1z = pz + tnz * 0.75 - uz * 0.65;
              const m2x = px + tnx * 0.55 + ux * 0.75, m2z = pz + tnz * 0.55 + uz * 0.75;
              crewMan(m1x, gy + 0.12, m1z, orange, white);
              crewMan(m2x, gy + 0.12, m2z, orange, white);
              // yellow flag held out towards the track
              const fx = m2x + tnx * 0.35, fz = m2z + tnz * 0.35;
              obox(fx, gy + 0.95, gy + 2.45, fz, ux, uz, 0.04, 0.04, [0.80, 0.80, 0.82]);
              const fy0 = gy + 1.85, fy1 = gy + 2.40, fl = 0.75;
              MB.addQuad([fx, fy0, fz], [fx + ux * fl, fy0, fz + uz * fl], [fx + ux * fl, fy1, fz + uz * fl], [fx, fy1, fz], [0.98, 0.84, 0.12]);
              MB.addQuad([fx + ux * fl, fy0, fz + uz * fl], [fx, fy0, fz], [fx, fy1, fz], [fx + ux * fl, fy1, fz + uz * fl], [0.98, 0.84, 0.12]);
              MB.addEllipticConeY(px - ux * 1.45 + tnx * 0.2, gy + 0.12, pz - uz * 1.45 + tnz * 0.2, 0.12, 0.12, 0.12, 0.12, 0.55, 10, [0.86, 0.14, 0.14]);
              marshalPosts++;
            } else {
              // scaffold TV tower: four legs, braces, deck with railing, camera + operator, sun canopy
              const grey = [0.62, 0.64, 0.68], deckY = gy + 4.6;
              for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
                obox(px + ux * sa * 0.95 + tnx * sb * 0.95, gy - 0.3, deckY, pz + uz * sa * 0.95 + tnz * sb * 0.95, ux, uz, 0.1, 0.1, grey);
              }
              for (const ry of [gy + 1.6, gy + 3.2, deckY + 1.0]) {
                for (const sb of [-1, 1]) obox(px + tnx * sb * 0.95, ry, ry + 0.07, pz + tnz * sb * 0.95, ux, uz, 2.0, 0.06, grey);
                for (const sa of [-1, 1]) obox(px + ux * sa * 0.95, ry, ry + 0.07, pz + uz * sa * 0.95, ux, uz, 0.06, 2.0, grey);
              }
              for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
                obox(px + ux * sa * 0.95 + tnx * sb * 0.95, deckY, deckY + 1.05, pz + uz * sa * 0.95 + tnz * sb * 0.95, ux, uz, 0.07, 0.07, grey);
              }
              obox(px, deckY, deckY + 0.14, pz, ux, uz, 2.3, 2.3, [0.38, 0.40, 0.44]);
              const camX = px + tnx * 0.45, camZ = pz + tnz * 0.45;
              obox(camX, deckY + 0.14, deckY + 1.2, camZ, ux, uz, 0.08, 0.08, [0.14, 0.15, 0.17]);
              obox(camX, deckY + 1.2, deckY + 1.6, camZ, ux, uz, 0.36, 0.75, [0.12, 0.12, 0.14]);
              obox(camX + tnx * 0.45, deckY + 1.28, deckY + 1.52, camZ + tnz * 0.45, ux, uz, 0.22, 0.22, [0.05, 0.05, 0.06]);
              crewMan(px - tnx * 0.35, deckY + 0.14, pz - tnz * 0.35, [0.16, 0.18, 0.24], [0.16, 0.18, 0.24]);
              obox(px - tnx * 0.95 - ux * 0.95, deckY, deckY + 2.75, pz - tnz * 0.95 - uz * 0.95, ux, uz, 0.06, 0.06, grey);
              obox(px, deckY + 2.75, deckY + 2.88, pz, ux, uz, 2.7, 2.7, [0.20, 0.42, 0.78]);
              tvTowers++;
            }
            break;
          }
        }
      }

      window.__kisaGlbStats = {
        loadedModels: Object.keys(lib).length,
        treesPlaced: treeCount,
        spectators: crowdCount,
        cornerFanBanks: bankCount,
        marshalPosts,
        tvTowers,
        matteTris: matteBuilder.idx.length / 3,
        glossyTris: glossyBuilder.idx.length / 3
      };

      return {
        matte: matteBuilder.upload(gl),
        glossy: glossyBuilder.upload(gl)
      };
    }

    function buildStaticWorld() {
      // 1. Velvety Smooth-Normal Gouache Valley Terrain (8m shared-vertex mesh, ZERO square grid facets!)
      const terBuilder = new MeshBuilder();
      const X0 = -584, X1 = 544, Z0 = -448, Z1 = 488, GRID = 6;
      const nxCount = Math.floor((X1 - X0) / GRID);
      const nzCount = Math.floor((Z1 - Z0) / GRID);

      const hGrid = [];
      for (let iz = 0; iz <= nzCount; iz++) {
        const row = [];
        for (let ix = 0; ix <= nxCount; ix++) {
          const x = X0 + ix * GRID, z = Z0 + iz * GRID;
          row.push(Object.assign({ x, z }, terrainHeightAndColor(x, z)));
        }
        hGrid.push(row);
      }

      // Add shared vertices with smooth central-difference normals!
      for (let iz = 0; iz <= nzCount; iz++) {
        const izPrev = Math.max(0, iz - 1), izNext = Math.min(nzCount, iz + 1);
        for (let ix = 0; ix <= nxCount; ix++) {
          const ixPrev = Math.max(0, ix - 1), ixNext = Math.min(nxCount, ix + 1);
          const cell = hGrid[iz][ix];
          const dhdx = (hGrid[iz][ixNext].y - hGrid[iz][ixPrev].y) / ((ixNext - ixPrev) * GRID || 1);
          const dhdz = (hGrid[izNext][ix].y - hGrid[izPrev][ix].y) / ((izNext - izPrev) * GRID || 1);
          let nx = -dhdx, ny = 1.0, nz = -dhdz;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
          terBuilder.addVertex(cell.x, cell.y, cell.z, nx, ny, nz, 0.05, 0.94, cell.rgb[0], cell.rgb[1], cell.rgb[2], 1.0);
        }
      }

      const stride = nxCount + 1;
      for (let iz = 0; iz < nzCount; iz++) {
        for (let ix = 0; ix < nxCount; ix++) {
          const i00 = iz * stride + ix;
          const i10 = i00 + 1;
          const i01 = (iz + 1) * stride + ix;
          const i11 = i01 + 1;
          // CCW winding (+Y normal)
          terBuilder.idx.push(i00, i01, i11, i00, i11, i10);
        }
      }

      // 2. Restored V1 Pure F1 Road & Pit Lane Mesh
      const roadBuilder = new MeshBuilder();
      const samples = track.samples;
      const N = samples.length;
      for (let i = 0; i < N; i++) {
        const s0 = samples[i], s1 = samples[(i + 1) % N];
        const hw0 = s0.width * 0.5, hw1 = s1.width * 0.5;
        const p0L = [s0.x - s0.rx * hw0, s0.y + 0.01, s0.z - s0.rz * hw0];
        const p0R = [s0.x + s0.rx * hw0, s0.y + 0.01, s0.z + s0.rz * hw0];
        const p1R = [s1.x + s1.rx * hw1, s1.y + 0.01, s1.z + s1.rz * hw1];
        const p1L = [s1.x - s1.rx * hw1, s1.y + 0.01, s1.z - s1.rz * hw1];

        const isDirt = s0.surface !== 'tarmac';
        const uMin = isDirt ? 0.52 : 0.01;
        const uMax = isDirt ? 0.99 : 0.49;
        const v0 = (i * track.stepLen) * 0.06;
        const v1 = ((i + 1) * track.stepLen) * 0.06;
        const roadTint = s0.surface === 'gravel' ? [1.14, 1.05, 0.92] : [1, 1, 1];
        roadBuilder.addQuad(p0L, p0R, p1R, p1L, roadTint, [uMin, v0, uMax, v1]);
      }

      const pitPts = track.pitWaypoints;
      for (let i = 0; i < pitPts.length - 1; i++) {
        const a = pitPts[i], b = pitPts[i + 1];
        let tx = b.x - a.x, tz = b.z - a.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len; tz /= len;
        const rx = -tz, rz = tx;
        const pw = 6.2; // Wide enough to seamlessly span both fast-lane (-187.0) and painted pit boxes (-183.6)!
        // Tuck ramp ends (y = 0.006) cleanly beneath main track tarmac (y = 0.010) so zero diagonal cut seam appears!
        const ya = (i === 0) ? 0.006 : 0.025;
        const yb = (i === pitPts.length - 2) ? 0.006 : 0.025;
        roadBuilder.addQuad(
          [a.x - rx * pw, ya, a.z - rz * pw],
          [a.x + rx * pw, ya, a.z + rz * pw],
          [b.x + rx * pw, yb, b.z + rz * pw],
          [b.x - rx * pw, yb, b.z - rz * pw],
          [0.88, 0.92, 0.98],
          [0.01, 0, 0.49, len * 0.06]
        );
      }

      // 3. Initial fast synchronous curbs/barriers (immediately upgraded to full GLB world on load!)
      const initPropsBuilder = new MeshBuilder();
      appendBaseTrackProps(initPropsBuilder);

      const waterBuilder = new MeshBuilder();
      const lk = track.lake;
      {
        const segs = 72, rr = 1.0;
        const c = waterBuilder.addVertex(lk.x, lk.y, lk.z, 0, 1, 0, 0.05, 0.94, 1, 1, 1, 1);
        const ring = [];
        for (let k = 0; k <= segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          ring.push(waterBuilder.addVertex(lk.x + Math.cos(a) * lk.rx * rr, lk.y, lk.z + Math.sin(a) * lk.rz * rr, 0, 1, 0, 0.05, 0.94, 1, 1, 1, 1));
        }
        for (let k = 0; k < segs; k++) waterBuilder.idx.push(c, ring[k + 1], ring[k]);
      }

      return {
        terrain: terBuilder.upload(gl),
        road: roadBuilder.upload(gl),
        props: initPropsBuilder.upload(gl),
        glossyProps: null,
        water: waterBuilder.upload(gl)
      };
    }

    // =========================================================================
    // 100% RESTORED V1 APPROVED CAR BODY, WHEELS & ACTORS!
    // =========================================================================
    function buildCarBodyMesh(primaryHex, secondaryHex, accentHex) {
      const b = new MeshBuilder();
      const pri = hexToRgb(primaryHex);
      const sec = hexToRgb(secondaryHex);
      const acc = hexToRgb(accentHex);
      const dark = [0.11, 0.13, 0.16];
      const carbon = [0.17, 0.19, 0.23];

      b.addSculptBox(0.0, 0.18, 0, 4.15, 0.12, 1.72, carbon, 1.0, 1.0, 0.88);
      b.addSculptBox(-0.15, 0.42, 0, 2.55, 0.36, 0.92, pri, 0.82, 0.78, 0.88);
      b.addSculptBox(1.48, 0.31, 0, 1.25, 0.22, 0.72, pri, 0.75, 0.65, 0.42);
      b.addSculptBox(0.55, 0.56, 0, 2.35, 0.10, 0.32, sec, 0.9, 0.9, 0.55);
      b.addSculptBox(-0.18, 0.36, -0.66, 1.85, 0.30, 0.48, pri, 0.86, 0.85, 0.82);
      b.addSculptBox(-0.18, 0.36,  0.66, 1.85, 0.30, 0.48, pri, 0.86, 0.85, 0.82);
      b.addSculptBox(0.15, 0.48, -0.72, 1.35, 0.08, 0.36, acc);
      b.addSculptBox(0.15, 0.48,  0.72, 1.35, 0.08, 0.36, acc);

      b.addSculptBox(2.02, 0.16, 0, 0.48, 0.07, 1.86, sec, 1, 1, 0.95);
      b.addSculptBox(1.98, 0.26, -0.93, 0.56, 0.26, 0.06, pri);
      b.addSculptBox(1.98, 0.26,  0.93, 0.56, 0.26, 0.06, pri);

      b.addSculptBox(0.05, 0.64, 0, 0.95, 0.18, 0.56, dark, 0.8, 0.8, 0.85);
      b.addSculptBox(-0.02, 0.79, 0, 0.34, 0.28, 0.32, acc, 0.75, 0.75, 0.85);
      b.addSculptBox(0.18, 0.78, 0, 0.82, 0.06, 0.46, carbon);
      b.addSculptBox(-0.98, 0.76, 0, 1.05, 0.34, 0.06, sec);

      b.addSculptBox(-1.92, 0.62, -0.35, 0.22, 0.58, 0.06, carbon);
      b.addSculptBox(-1.92, 0.62,  0.35, 0.22, 0.58, 0.06, carbon);
      b.addSculptBox(-1.96, 0.92, 0, 0.44, 0.08, 1.72, pri);
      b.addSculptBox(-2.02, 0.99, 0, 0.22, 0.09, 1.68, acc);
      b.addSculptBox(-1.96, 0.78, -0.87, 0.54, 0.44, 0.06, sec);
      b.addSculptBox(-1.96, 0.78,  0.87, 0.54, 0.44, 0.06, sec);

      return b.upload(gl);
    }

    function buildWheelMesh(rimRgb = [0.82, 0.85, 0.90]) {
      const b = new MeshBuilder();
      b.addCylinderZ(0, 0, 0, 0.36, 0.34, 14, [0.13, 0.14, 0.16], rimRgb);
      return b.upload(gl);
    }

    function buildUnitBoxMesh() {
      const b = new MeshBuilder();
      b.addSculptBox(0, 0, 0, 1, 1, 1, [1, 1, 1]);
      return b.upload(gl);
    }

    // Orbiting Smooth Rounded Classic Heater Shields ("柔和圆润的经典盾牌形状"):
    // Smooth 40-segment Bezier+Fillet silhouette (gently arched crown + rounded shoulders + smooth curved sides + soft rounded bottom tip)
    // with Royal Gold Beveled Trim (金色描边) + Translucent Holographic Ice-Blue Core (蓝色全息)!
    function buildShieldWingMeshes() {
      const goldB = new MeshBuilder();
      const holoB = new MeshBuilder();

      function cubicBez(p0, p1, p2, p3, t) {
        const mt = 1.0 - t;
        const c0 = mt * mt * mt;
        const c1 = 3.0 * mt * mt * t;
        const c2 = 3.0 * mt * t * t;
        const c3 = t * t * t;
        return [
          c0 * p0[0] + c1 * p1[0] + c2 * p2[0] + c3 * p3[0],
          c0 * p0[1] + c1 * p1[1] + c2 * p2[1] + c3 * p3[1]
        ];
      }

      // Build clockwise 40-point C1-continuous smooth rounded classic shield outline (ZERO sharp corners or spikes!)
      const perimOuter = [];
      // A) Gently arched top crown from (-0.305, 0.352) -> (0, 0.382) -> (+0.305, 0.352)
      const topSteps = 8;
      for (let i = 0; i <= topSteps; i++) {
        const f = i / topSteps;
        const u = -0.305 + f * 0.610;
        const v = 0.352 + 0.030 * Math.cos((f * 2.0 - 1.0) * Math.PI * 0.5);
        perimOuter.push([u, v]);
      }
      // B) Smooth rounded top-right shoulder fillet (center = (+0.305, +0.284), radius = 0.068)
      const filSteps = 5;
      for (let i = 1; i <= filSteps; i++) {
        const ang = Math.PI * 0.5 * (1.0 - i / filSteps); // PI/2 -> 0
        perimOuter.push([0.305 + Math.cos(ang) * 0.068, 0.284 + Math.sin(ang) * 0.068]);
      }
      // C) Smooth right curved side -> soft rounded bottom tip (horizontal tangent at bottom = ZERO sharp point!)
      const sideSteps = 13;
      const rP0 = [0.373, 0.284], rP1 = [0.380, -0.055], rP2 = [0.175, -0.372], rP3 = [0.0, -0.372];
      for (let i = 1; i <= sideSteps; i++) {
        perimOuter.push(cubicBez(rP0, rP1, rP2, rP3, i / sideSteps));
      }
      // D) Symmetric smooth left curved side from rounded bottom tip back up to top-left shoulder
      const lP0 = [0.0, -0.372], lP1 = [-0.175, -0.372], lP2 = [-0.380, -0.055], lP3 = [-0.373, 0.284];
      for (let i = 1; i <= sideSteps; i++) {
        perimOuter.push(cubicBez(lP0, lP1, lP2, lP3, i / sideSteps));
      }
      // E) Smooth rounded top-left shoulder fillet (center = (-0.305, +0.284), radius = 0.068)
      for (let i = 1; i < filSteps; i++) {
        const ang = Math.PI - Math.PI * 0.5 * (i / filSteps); // PI -> PI/2
        perimOuter.push([-0.305 + Math.cos(ang) * 0.068, 0.284 + Math.sin(ang) * 0.068]);
      }

      const borderScale = 0.855; // Smooth, even ~5.2cm gold border around the entire rounded shield!
      const perimInner = perimOuter.map(([u, v]) => [u * borderScale, v * borderScale]);

      function shieldPos(u, v, zOff = 0) {
        // Soft pillowed 3D dome surface (zero sharp central ridge!) + gentle 9° inward cant
        const r2 = (u / 0.40) * (u / 0.40) + (v / 0.42) * (v / 0.42) * 0.72;
        const domeZ = 0.058 * Math.max(0.0, 1.0 - r2);
        const tiltZ = -v * 0.14;
        return [u, v, domeZ + tiltZ + zOff];
      }

      const goldBright = [0.99, 0.81, 0.16];
      const goldDeep   = [0.86, 0.63, 0.09];
      const goldCrown  = [1.00, 0.88, 0.34];
      const halfThick  = 0.020;

      // 1) Smooth Rounded 3D Beveled Royal Gold Shield Border (ZERO sharp spikes or boxes!)
      const M = perimOuter.length;
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        const o0F = shieldPos(perimOuter[i][0], perimOuter[i][1],  halfThick);
        const o1F = shieldPos(perimOuter[j][0], perimOuter[j][1],  halfThick);
        const i1F = shieldPos(perimInner[j][0], perimInner[j][1],  halfThick);
        const i0F = shieldPos(perimInner[i][0], perimInner[i][1],  halfThick);

        const o0B = shieldPos(perimOuter[i][0], perimOuter[i][1], -halfThick);
        const o1B = shieldPos(perimOuter[j][0], perimOuter[j][1], -halfThick);
        const i1B = shieldPos(perimInner[j][0], perimInner[j][1], -halfThick);
        const i0B = shieldPos(perimInner[i][0], perimInner[i][1], -halfThick);

        const faceCol = (perimOuter[i][1] > 0.30) ? goldCrown : goldBright;
        goldB.addQuad(i0F, i1F, o1F, o0F, faceCol, [0.05, 0.95, 0.05, 0.95], 0.98);
        goldB.addQuad(o0B, o1B, i1B, i0B, faceCol, [0.05, 0.95, 0.05, 0.95], 0.98);
        goldB.addQuad(o0F, o1F, o1B, o0B, goldDeep, [0.05, 0.95, 0.05, 0.95], 0.99);
        goldB.addQuad(i1F, i0F, i0B, i1B, goldDeep, [0.05, 0.95, 0.05, 0.95], 0.98);
      }

      // 2) Smooth Pillowed Translucent Holographic Ice-Blue Shield Core
      const ctrF = shieldPos(0.0, 0.01, 0.003);
      const ctrB = shieldPos(0.0, 0.01, -0.003);
      const iCtrF = holoB.addVertex(ctrF[0], ctrF[1], ctrF[2], 0, 0.14, 0.99, 0.05, 0.95, 0.09, 0.64, 1.0, 0.34);
      const iCtrB = holoB.addVertex(ctrB[0], ctrB[1], ctrB[2], 0, -0.14, -0.99, 0.05, 0.95, 0.09, 0.64, 1.0, 0.34);
      const ringF = [], ringB = [];
      for (let i = 0; i < M; i++) {
        const u = perimInner[i][0], v = perimInner[i][1];
        const pF = shieldPos(u, v, 0.003);
        const pB = shieldPos(u, v, -0.003);
        let nx = u * 0.42, ny = v * 0.32 + 0.14, nz = 0.94;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        ringF.push(holoB.addVertex(pF[0], pF[1], pF[2], nx, ny, nz, 0.05, 0.95, 0.20, 0.85, 1.0, 0.60));
        ringB.push(holoB.addVertex(pB[0], pB[1], pB[2], -nx, -ny, -nz, 0.05, 0.95, 0.20, 0.85, 1.0, 0.60));
      }
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        holoB.idx.push(iCtrF, ringF[i], ringF[j]);
        holoB.idx.push(iCtrB, ringB[j], ringB[i]);
      }

      // Soft Inner Glowing Cyan Rounded-Shield Crest Line
      const crestOuter = perimInner.map(([u, v]) => [u * 0.63, v * 0.63]);
      const crestInner = perimInner.map(([u, v]) => [u * 0.54, v * 0.54]);
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        const a0 = shieldPos(crestInner[i][0], crestInner[i][1], 0.008);
        const a1 = shieldPos(crestInner[j][0], crestInner[j][1], 0.008);
        const b1 = shieldPos(crestOuter[j][0], crestOuter[j][1], 0.008);
        const b0 = shieldPos(crestOuter[i][0], crestOuter[i][1], 0.008);
        holoB.addQuad(a0, a1, b1, b0, [0.46, 0.95, 1.0], [0.05, 0.95, 0.05, 0.95], 0.68);
        holoB.addQuad(b0, b1, a1, a0, [0.46, 0.95, 1.0], [0.05, 0.95, 0.05, 0.95], 0.68);
      }

      return {
        goldFrame: goldB.upload(gl),
        holoCore: holoB.upload(gl)
      };
    }

    function buildRingWaveMesh() {
      const b = new MeshBuilder();
      b.addEllipticConeY(0, 0.06, 0, 1.05, 1.05, 0.88, 0.88, 0.36, 24, [0.25, 0.92, 1.0]);
      return b.upload(gl);
    }

    function buildPuffSphereMesh() {
      const b = new MeshBuilder();
      const rings = 5, segs = 12, r = 0.50;
      const verts = [];
      for (let i = 0; i <= rings; i++) {
        const v = (i / rings) * Math.PI;
        const ny = Math.cos(v), sr = Math.sin(v);
        const row = [];
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const nx = Math.cos(a) * sr, nz = Math.sin(a) * sr;
          row.push(b.addVertex(nx * r, ny * r, nz * r, nx, ny, nz, 0.05, 0.95, 1, 1, 1, 1));
        }
        verts.push(row);
      }
      for (let i = 0; i < rings; i++) {
        for (let s = 0; s < segs; s++) {
          const i0 = verts[i][s], i1 = verts[i][s + 1];
          const i2 = verts[i + 1][s + 1], i3 = verts[i + 1][s];
          b.idx.push(i0, i3, i2, i0, i2, i1);
        }
      }
      return b.upload(gl);
    }

    function buildHelicopterMesh() {
      const b = new MeshBuilder();
      b.addSculptBox(0.2, 0.0, 0, 3.4, 1.55, 1.65, [0.95, 0.42, 0.16], 0.82, 0.82, 0.75);
      b.addSculptBox(1.15, 0.15, 0, 1.35, 0.95, 1.42, [0.20, 0.32, 0.45], 0.8, 0.8, 0.7);
      b.addSculptBox(-2.4, 0.25, 0, 3.2, 0.45, 0.42, [0.94, 0.95, 0.97], 0.7, 0.7, 1.0);
      b.addSculptBox(-3.8, 0.75, 0, 0.65, 1.25, 0.12, [0.95, 0.42, 0.16]);
      b.addSculptBox(0.1, -1.05, -0.85, 3.1, 0.12, 0.12, [0.22, 0.25, 0.30]);
      b.addSculptBox(0.1, -1.05,  0.85, 3.1, 0.12, 0.12, [0.22, 0.25, 0.30]);
      return b.upload(gl);
    }

    // Unmistakable 3D Peeled Banana Skin Mesh (4 curved splayed yellow petals + cream inner flesh + dark brown stem!)
    function buildBananaPeelMesh() {
      const b = new MeshBuilder();
      const peelYellow = [0.98, 0.82, 0.07];
      const peelGold   = [0.92, 0.70, 0.05];
      const innerCream = [0.99, 0.94, 0.64];
      const stemBrown  = [0.26, 0.15, 0.05];

      // Central peeled crown & upright curved dark-brown banana stalk
      b.addEllipticConeY(0, 0.22, 0, 0.24, 0.24, 0.14, 0.14, 0.22, 10, peelYellow);
      b.addEllipticConeY(0, 0.42, 0, 0.12, 0.12, 0.08, 0.08, 0.22, 8, stemBrown);
      b.addSculptBox(0.05, 0.66, 0, 0.16, 0.10, 0.12, stemBrown);

      // 4 organic splayed peel petals arching from the crown down onto the asphalt with curled tips
      const angles = [0.0, 1.50, 3.12, 4.66];
      const prof = [
        { r: 0.14, y: 0.36, hw: 0.15, th: 0.07 },
        { r: 0.44, y: 0.25, hw: 0.22, th: 0.065 },
        { r: 0.74, y: 0.06, hw: 0.17, th: 0.055 },
        { r: 0.92, y: 0.11, hw: 0.08, th: 0.045 }
      ];
      for (const ang of angles) {
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const px = -sa, pz = ca;
        for (let k = 0; k < prof.length - 1; k++) {
          const s0 = prof[k], s1 = prof[k + 1];
          const isTip = (k === prof.length - 2);
          const topCol = isTip ? stemBrown : peelYellow;
          const botCol = isTip ? stemBrown : innerCream;
          const sideCol = isTip ? stemBrown : peelGold;

          const t0L = [ca * s0.r - px * s0.hw, s0.y + s0.th, sa * s0.r - pz * s0.hw];
          const t0R = [ca * s0.r + px * s0.hw, s0.y + s0.th, sa * s0.r + pz * s0.hw];
          const t1R = [ca * s1.r + px * s1.hw, s1.y + s1.th, sa * s1.r + pz * s1.hw];
          const t1L = [ca * s1.r - px * s1.hw, s1.y + s1.th, sa * s1.r - pz * s1.hw];

          const b0L = [t0L[0], s0.y, t0L[2]];
          const b0R = [t0R[0], s0.y, t0R[2]];
          const b1R = [t1R[0], s1.y, t1R[2]];
          const b1L = [t1L[0], s1.y, t1L[2]];

          // Outer yellow skin (faces up/out) + cream underside + side edges + tip cap
          b.addQuad(t0L, t1L, t1R, t0R, topCol);
          b.addQuad(b0L, b0R, b1R, b1L, botCol);
          b.addQuad(b0L, b1L, t1L, t0L, sideCol);
          b.addQuad(b0R, t0R, t1R, b1R, sideCol);
          if (isTip) {
            b.addQuad(b1L, b1R, t1R, t1L, stemBrown);
          }
        }
      }
      return b.upload(gl);
    }

    // 3D Knockable Orange-White Striped Highway Crash Barrel / Roadblock Drum!
    function buildRoadObstacleMesh() {
      const b = new MeshBuilder();
      const baseDark = [0.13, 0.15, 0.18];
      const safetyOrange = [0.98, 0.36, 0.06];
      const stripeWhite  = [0.96, 0.97, 0.99];

      // Heavy rubber octagonal base collar
      b.addEllipticConeY(0, 0.01, 0, 0.72, 0.72, 0.66, 0.66, 0.11, 12, baseDark);
      // 5 alternating orange & white reflective crash-barrel bands
      const bands = [
        { y: 0.12, h: 0.24, r0: 0.58, r1: 0.56, col: safetyOrange },
        { y: 0.36, h: 0.21, r0: 0.56, r1: 0.54, col: stripeWhite },
        { y: 0.57, h: 0.23, r0: 0.54, r1: 0.52, col: safetyOrange },
        { y: 0.80, h: 0.21, r0: 0.52, r1: 0.50, col: stripeWhite },
        { y: 1.01, h: 0.22, r0: 0.50, r1: 0.47, col: safetyOrange }
      ];
      for (const bd of bands) {
        b.addEllipticConeY(0, bd.y, 0, bd.r0, bd.r0, bd.r1, bd.r1, bd.h, 14, bd.col);
      }
      // Solid top lid + hazard warning handle bar
      b.addSculptBox(0, 1.24, 0, 0.86, 0.06, 0.86, safetyOrange);
      b.addSculptBox(0, 1.33, 0, 0.42, 0.14, 0.12, baseDark);
      return b.upload(gl);
    }

    // Thin Pirelli Sidewall Tire Compound Indicator Ring (Red = Dry Slick, Blue = Full Wet!)
    function buildTireSidewallRingMesh() {
      const b = new MeshBuilder();
      const segs = 20, rOut = 0.84, rIn = 0.67;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        const x0O = Math.cos(a0) * rOut, y0O = Math.sin(a0) * rOut;
        const x1O = Math.cos(a1) * rOut, y1O = Math.sin(a1) * rOut;
        const x0I = Math.cos(a0) * rIn,  y0I = Math.sin(a0) * rIn;
        const x1I = Math.cos(a1) * rIn,  y1I = Math.sin(a1) * rIn;
        b.addQuad([x0I, y0I, 0], [x0O, y0O, 0], [x1O, y1O, 0], [x1I, y1I, 0], [1, 1, 1]);
        b.addQuad([x1I, y1I, 0], [x1O, y1O, 0], [x0O, y0O, 0], [x0I, y0I, 0], [1, 1, 1]);
      }
      return b.upload(gl);
    }

    // Soft Feathered Radial Contact Shadow Oval (alpha = 1.0 at center -> 0.0 at edge, ZERO hard black box edge!)
    function buildCarDropShadowMesh() {
      const b = new MeshBuilder();
      const segs = 24, rxIn = 1.38, rzIn = 0.52, rxOut = 2.08, rzOut = 0.80;
      const iCtr = b.addVertex(0, 0, 0, 0, 1, 0, 0.05, 0.95, 1, 1, 1, 1.0);
      const ringIn = [], ringOut = [];
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        ringIn.push(b.addVertex(ca * rxIn, 0, sa * rzIn, 0, 1, 0, 0.05, 0.95, 1, 1, 1, 0.72));
        ringOut.push(b.addVertex(ca * rxOut, 0, sa * rzOut, 0, 1, 0, 0.05, 0.95, 1, 1, 1, 0.0));
      }
      for (let s = 0; s < segs; s++) {
        b.idx.push(iCtr, ringIn[s + 1], ringIn[s]);
        b.idx.push(ringIn[s], ringIn[s + 1], ringOut[s + 1], ringIn[s], ringOut[s + 1], ringOut[s]);
      }
      return b.upload(gl);
    }

    const staticWorld = buildStaticWorld();
    const teamCarMeshes = sim.teams.map(tm => buildCarBodyMesh(tm.primary, tm.secondary, tm.accent));
    const wheelMesh = buildWheelMesh([0.82, 0.85, 0.90]);      // Dry Slick fallback wheel
    const wetWheelMesh = buildWheelMesh([0.18, 0.74, 0.98]);   // Wet fallback wheel
    const tireRingMesh = buildTireSidewallRingMesh();
    const carShadowMesh = buildCarDropShadowMesh();
    const unitBox = buildUnitBoxMesh();
    const puffMesh = buildPuffSphereMesh();
    const shieldWings = buildShieldWingMeshes();
    const empRingMesh = buildRingWaveMesh();
    const heliBodyMesh = buildHelicopterMesh();
    const bananaPeelMesh = buildBananaPeelMesh();
    const roadObstacleMesh = buildRoadObstacleMesh();

    // Load Bespoke 6-Team Modern 3D Car Models + Sculpted Wheels + Conformed FIA Number Plates!
    let customTeamCars = null;
    let customCarDecalsByCarId = null;
    let qwenDroneDecals = null;

    function uploadPackedUvMesh(buf, info) {
      if (!info || !info.iCnt) return null;
      const verts = new Float32Array(buf, info.vOff, info.vCnt * 11);
      const indices = new Uint32Array(buf, info.iOff, info.iCnt);
      const pos = new Float32Array(info.vCnt * 3);
      const norm = new Float32Array(info.vCnt * 3);
      const uv = new Float32Array(info.vCnt * 2);
      const col = new Float32Array(info.vCnt * 4);
      for (let i = 0; i < info.vCnt; i++) {
        const o = i * 11;
        pos[i * 3]     = verts[o];     pos[i * 3 + 1] = verts[o + 1]; pos[i * 3 + 2] = verts[o + 2];
        norm[i * 3]    = verts[o + 3]; norm[i * 3 + 1]= verts[o + 4]; norm[i * 3 + 2]= verts[o + 5];
        uv[i * 2]      = verts[o + 6]; uv[i * 2 + 1]  = verts[o + 7];
        col[i * 4]     = verts[o + 8]; col[i * 4 + 1] = verts[o + 9]; col[i * 4 + 2] = verts[o + 10]; col[i * 4 + 3] = 1.0;
      }
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bufs = [];
      const bind = (loc, arr, sz) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 0, 0);
        bufs.push(b);
      };
      bind(0, pos, 3); bind(1, norm, 3); bind(2, uv, 2); bind(3, col, 4);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      bufs.push(ibo);
      gl.bindVertexArray(null);
      return { vao, bufs, count: info.iCnt, type: gl.UNSIGNED_INT };
    }

    function buildCarDecalVaoFromRect(buf, decalInfos, u0, v0, u1, v1) {
      if (!decalInfos || decalInfos.length === 0) return null;
      const b = new MeshBuilder();
      let vOffset = 0;
      for (const d of decalInfos) {
        const verts = new Float32Array(buf, d.vOff, d.vCnt * 8);
        const indices = new Uint32Array(buf, d.iOff, d.iCnt);
        for (let i = 0; i < d.vCnt; i++) {
          const o = i * 8;
          const lu = verts[o + 6], lv = verts[o + 7];
          b.addVertex(
            verts[o], verts[o + 1], verts[o + 2],
            verts[o + 3], verts[o + 4], verts[o + 5],
            u0 + lu * (u1 - u0), v0 + lv * (v1 - v0),
            1, 1, 1, 1
          );
        }
        for (let k = 0; k < indices.length; k++) {
          b.idx.push(indices[k] + vOffset);
        }
        vOffset += d.vCnt;
      }
      return b.upload(gl);
    }

    const MODEL_KEYS = ['claude', 'deepseek', 'gpt', 'gemini', 'grok', 'doubao'];
    const MODEL_DEFAULT_COLORS = {
      claude: '#F27D42', deepseek: '#2563EB', gpt: '#10B981',
      gemini: '#8B5CF6', grok: '#EF4444', doubao: '#06B6D4'
    };
    function resolveTeamModelKey(team) {
      if (!team) return 'claude';
      if (team.model && MODEL_KEYS.includes(team.model)) return team.model;
      if (team.id && MODEL_KEYS.includes(team.id)) return team.id;
      return MODEL_KEYS[(team.idx || 0) % MODEL_KEYS.length];
    }
    function getCustomCarForTeam(team) {
      if (!customTeamCars || !customTeamCars.length) return null;
      const key = resolveTeamModelKey(team);
      const found = customTeamCars.find(e => e.team === key);
      return found || customTeamCars[(team && team.idx ? team.idx : 0) % customTeamCars.length];
    }
    function needsCustomBodyTint(team) {
      if (!team || !team.primary) return false;
      const key = resolveTeamModelKey(team);
      const defCol = MODEL_DEFAULT_COLORS[key];
      return !defCol || String(team.primary).toUpperCase() !== defCol;
    }

    function buildCarDecalVaoForCar(buf, decalInfos, carId) {
      const [u0, v0, u1, v1] = getCarNumberTileUV(carId, sim.cars.length);
      return buildCarDecalVaoFromRect(buf, decalInfos, u0, v0, u1, v1);
    }

    const carPackPromise = (window.KISACarPackLoader && typeof window.KISACarPackLoader.loadCarPack === 'function')
      ? window.KISACarPackLoader.loadCarPack({
          onProgress(info) {
            if (info && info.message && !window.__kisaCustomCarsReady && window.KISATransition && typeof window.KISATransition.setLoadStatus === 'function') {
              window.KISATransition.setLoadStatus(info.message);
            }
          }
        })
      : Promise.all([
          fetch('assets/cars_processed/kisa_cars_v1.json?v=61').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
          fetch('assets/cars_processed/kisa_cars_v1.bin?v=61').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        ]).then(([manifest, binBuf]) => ({ manifest, binBuf }));

    carPackPromise.then(({ manifest, binBuf }) => {
      customTeamCars = manifest.cars.map(entry => ({
        team: entry.team,
        glossy: uploadPackedUvMesh(binBuf, entry.glossy),
        matte: uploadPackedUvMesh(binBuf, entry.matte),
        lightFront: uploadPackedUvMesh(binBuf, entry.lightFront),
        lightRear: uploadPackedUvMesh(binBuf, entry.lightRear),
        wheels: (entry.wheels || []).map(w => ({
          front: !!w.front,
          pivot: w.pivot,
          radius: w.radius || 0.35,
          outerZ: w.outerZ || 0.14,
          mesh: uploadPackedUvMesh(binBuf, w)
        })),
        decalRaw: entry.decals || []
      }));
      customCarDecalsByCarId = sim.cars.map(c => {
        const tc = getCustomCarForTeam(c.team);
        return tc ? buildCarDecalVaoForCar(binBuf, tc.decalRaw, c.id) : null;
      });
      const qwenBaseCar = customTeamCars[1] || customTeamCars[0];
      if (qwenBaseCar) {
        qwenDroneDecals = [0, 1].map(idx => {
          const bx = 420 + idx * 360 + 18, by = 1804 + 14, bw = 300, bh = 204;
          return buildCarDecalVaoFromRect(binBuf, qwenBaseCar.decalRaw, bx / 2048, by / 2048, (bx + bw) / 2048, (by + bh) / 2048);
        });
      }
      window.__kisaCustomCarsReady = true;
      document.body.dataset.customCarsReady = '1';
      console.info('[KISA_CUSTOM_CARS_READY] Loaded 6 bespoke 3D AI team cars!');
    }).catch(err => {
      console.warn('Custom car pack fallback to procedural cars:', err);
    });

    // Load all 56 CC0 .glb models asynchronously and swap into staticWorld seamlessly!
    window.__kisaGlbReady = false;
    if (window.KISAGltfLoader) {
      window.KISAGltfLoader.loadModelPack('assets/models/', GLB_MODEL_LIST)
        .then(lib => {
          const built = buildGlbWorldProps(lib);
          destroyMesh(gl, staticWorld.props);
          destroyMesh(gl, staticWorld.glossyProps);
          staticWorld.props = built.matte;
          staticWorld.glossyProps = built.glossy;
          window.__kisaGlbReady = true;
          document.body.dataset.glbReady = '1';
          document.body.dataset.glbStats = JSON.stringify(window.__kisaGlbStats);
          console.info('[KISA_GLB_READY]', JSON.stringify(window.__kisaGlbStats));
        })
        .catch(err => {
          console.error('GLB pack load error:', err);
          window.__kisaGlbError = String(err);
        });
    }

    // Skidmark VAO
    const skidVao = gl.createVertexArray();
    const skidPosBuf = gl.createBuffer();
    const skidColBuf = gl.createBuffer();
    gl.bindVertexArray(skidVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, skidPosBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const normZeroBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normZeroBuf);
    const upNorms = new Float32Array(12000 * 3);
    for (let i = 0; i < 12000; i++) upNorms[i * 3 + 1] = 1;
    gl.bufferData(gl.ARRAY_BUFFER, upNorms, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const uvZeroBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvZeroBuf);
    const solidUvs = new Float32Array(12000 * 2);
    for (let i = 0; i < 12000; i++) { solidUvs[i * 2] = 0.05; solidUvs[i * 2 + 1] = 0.94; }
    gl.bufferData(gl.ARRAY_BUFFER, solidUvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, skidColBuf);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const uShadow = {
      uLightVP: gl.getUniformLocation(shadowProg, 'uLightVP'),
      uModel: gl.getUniformLocation(shadowProg, 'uModel')
    };
    const uScene = {
      uVP: gl.getUniformLocation(sceneProg, 'uVP'),
      uModel: gl.getUniformLocation(sceneProg, 'uModel'),
      uLightVP: gl.getUniformLocation(sceneProg, 'uLightVP'),
      uTex: gl.getUniformLocation(sceneProg, 'uTex'),
      uShadowMap: gl.getUniformLocation(sceneProg, 'uShadowMap'),
      uCamPos: gl.getUniformLocation(sceneProg, 'uCamPos'),
      uSunDir: gl.getUniformLocation(sceneProg, 'uSunDir'),
      uTint: gl.getUniformLocation(sceneProg, 'uTint'),
      uEmissive: gl.getUniformLocation(sceneProg, 'uEmissive'),
      uRoughness: gl.getUniformLocation(sceneProg, 'uRoughness'),
      uTime: gl.getUniformLocation(sceneProg, 'uTime'),
      uRain: gl.getUniformLocation(sceneProg, 'uRain'),
      uIsWater: gl.getUniformLocation(sceneProg, 'uIsWater'),
      uIsCar: gl.getUniformLocation(sceneProg, 'uIsCar'),
      uGhostFade: gl.getUniformLocation(sceneProg, 'uGhostFade'),
      uCarLightCount: gl.getUniformLocation(sceneProg, 'uCarLightCount'),
      uCarLightPos: gl.getUniformLocation(sceneProg, 'uCarLightPos'),
      uCarLightDir: gl.getUniformLocation(sceneProg, 'uCarLightDir'),
      uWetZone: gl.getUniformLocation(sceneProg, 'uWetZone')
    };
    const uRain = {
      uVP: gl.getUniformLocation(rainProg, 'uVP'),
      uCamRight: gl.getUniformLocation(rainProg, 'uCamRight'),
      uRainBoxCenter: gl.getUniformLocation(rainProg, 'uRainBoxCenter'),
      uRainBoxSpan: gl.getUniformLocation(rainProg, 'uRainBoxSpan'),
      uTime: gl.getUniformLocation(rainProg, 'uTime'),
      uRainDensity: gl.getUniformLocation(rainProg, 'uRainDensity'),
      uCarLightCount: gl.getUniformLocation(rainProg, 'uCarLightCount'),
      uCarLightPos: gl.getUniformLocation(rainProg, 'uCarLightPos'),
      uCarLightDir: gl.getUniformLocation(rainProg, 'uCarLightDir')
    };
    const carLightPosUniform = new Float32Array(8 * 4);
    const carLightDirUniform = new Float32Array(8 * 4);

    function getCarLampFactor(car, baseWeatherLamp) {
      if (car.isSpectatorCar) return 0.0;
      if (!track.isTestTrack) return baseWeatherLamp;
      const inStormZone = (car.s >= 268 && car.s <= 562)
        ? Math.min(1.0, Math.min((car.s - 268) / 20.0, (562 - car.s) / 20.0))
        : 0.0;
      return Math.max(baseWeatherLamp, clamp(inStormZone, 0, 1) * 0.96);
    }
    const uPost = {
      uSceneTex: gl.getUniformLocation(postProg, 'uSceneTex'),
      uResolution: gl.getUniformLocation(postProg, 'uResolution'),
      uTiltShift: gl.getUniformLocation(postProg, 'uTiltShift'),
      uPixelMode: gl.getUniformLocation(postProg, 'uPixelMode')
    };
    const uSky = {
      uCamFwd: gl.getUniformLocation(skyProg, 'uCamFwd'),
      uCamRight: gl.getUniformLocation(skyProg, 'uCamRight'),
      uCamUp: gl.getUniformLocation(skyProg, 'uCamUp'),
      uTanHalfFov: gl.getUniformLocation(skyProg, 'uTanHalfFov'),
      uAspect: gl.getUniformLocation(skyProg, 'uAspect'),
      uSunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
      uRain: gl.getUniformLocation(skyProg, 'uRain'),
      uTime: gl.getUniformLocation(skyProg, 'uTime')
    };

    // Restored Exact V1 Crisp Sun Angle!
    const sunDir = (() => {
      const v = [0.54, 0.74, 0.40];
      const l = Math.hypot(v[0], v[1], v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    })();

    const identityMat = M4.identity();
    const tmpMat = new Float32Array(16);
    const carBodyMat = new Float32Array(16);
    const chassisPlaneMat = new Float32Array(16);
    const wheelLocalMat = new Float32Array(16);

    function computeCarRoadPose(car, cosH, sinH) {
      if (car.airborne) {
        return { yWheel: car.y + 0.012, yBody: car.y + 0.012, rPitch: car.pitch, rRoll: car.roll, bPitch: car.pitch, bRoll: car.roll };
      }
      const eF = track.queryTrack(car.x + cosH * 1.38, car.z + sinH * 1.38).elev;
      const eR = track.queryTrack(car.x - cosH * 1.38, car.z - sinH * 1.38).elev;
      const eRt = track.queryTrack(car.x - sinH * 0.80, car.z + cosH * 0.80).elev;
      const eLt = track.queryTrack(car.x + sinH * 0.80, car.z - cosH * 0.80).elev;
      const rPitch = -Math.atan2(eF - eR, 2.76);
      const rRoll  = -Math.atan2(eRt - eLt, 1.60);
      const roadY  = Math.max(car.y, 0.25 * (eF + eR + eRt + eLt)) + 0.012;
      return {
        yWheel: roadY,
        yBody:  roadY + 0.008,
        rPitch,
        rRoll,
        bPitch: rPitch + car.pitch * 0.42,
        bRoll:  rRoll  + car.roll  * 0.42
      };
    }
    const wheelOffsets = [
      { fx:  1.34, y: 0.35, z: -0.88, front: true },
      { fx:  1.34, y: 0.35, z:  0.88, front: true },
      { fx: -1.34, y: 0.36, z: -0.90, front: false },
      { fx: -1.34, y: 0.36, z:  0.90, front: false }
    ];

    function drawMesh(mesh, modelMat, progLocs, tint = [1, 1, 1, 1], emissive = 0, roughness = 0.55, isWater = 0) {
      if (!mesh || !mesh.vao || mesh.count === 0) return;
      gl.uniformMatrix4fv(progLocs.uModel, false, modelMat);
      if (progLocs.uTint) {
        gl.uniform4f(progLocs.uTint, tint[0], tint[1], tint[2], tint[3]);
        gl.uniform1f(progLocs.uEmissive, emissive);
        gl.uniform1f(progLocs.uRoughness, roughness);
        gl.uniform1i(progLocs.uIsWater, isWater);
      }
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
    }

    function renderDynamicActors(progLocs, isShadowPass, camStateRef) {
      const tNow = sim.state.time;

      // Refresh Car Number Atlas dynamically if user edited driver numbers in Pre-Race Setup!
      if (!isShadowPass) {
        const curSig = sim.cars.map(c => `${c.num}:${c.team.primary}`).join('|');
        if (curSig !== lastCarAtlasSig) {
          lastCarAtlasSig = curSig;
          gl.deleteTexture(carLiveryTex);
          carLiveryTex = createCarLiveryAtlasTexture(gl, sim.teams, sim.cars, isMobileDevice);
        }
        gl.bindTexture(gl.TEXTURE_2D, carLiveryTex);
        gl.uniform1i(progLocs.uIsCar, 1);
      }

      const weatherLampAmt = clamp(
        Math.max(sim.state.weather === 'rain_warn' ? 0.78 : (sim.state.weather === 'rain' ? 0.92 : 0.0), (sim.state.rainIntensity || 0) * 1.30),
        0.0,
        1.0
      );

      for (const car of sim.cars) {
        if (car.hiddenInTest) continue;
        const isFinGhost = !!(car.finished && (!car.finishTime || (sim.state.time - car.finishTime) >= 2.0));
        if (!isShadowPass && camStateRef) {
          if (camStateRef.shot === 'onboard' && camStateRef.hideTagCarId === car.id) continue;
          const shotStr = String(camStateRef.shot || '');
          const isIntroShot = shotStr.indexOf('grid_intro_') === 0;
          const isProtectedFocus = isIntroShot || (!isFinGhost && car.id === camStateRef.focusCarId && !['onboard', 'rear', 'junction', 'trackside'].includes(shotStr));
          const dCam = Math.hypot(car.x - camStateRef.eye[0], (car.y + 0.65) - camStateRef.eye[1], car.z - camStateRef.eye[2]);
          const gFade = isFinGhost
            ? clamp((dCam - 0.55) / 0.60, 0.0, 0.36)
            : (isProtectedFocus ? 2.0 : clamp((dCam - 0.55) / 0.60, 0.0, 1.0));
          if (gFade <= 0.02) continue;
          gl.uniform1f(progLocs.uGhostFade, gFade);
        }
        const spinAdd = car.bananaSpinTimer > 0 ? car.bananaSpinPhase : 0;
        const yaw = -(car.heading + spinAdd);
        const cosH = Math.cos(car.heading + spinAdd);
        const sinH = Math.sin(car.heading + spinAdd);

        const modelKey = resolveTeamModelKey(car.team);
        const customCar = customTeamCars && (car.isPaceDrone ? (customTeamCars[1] || customTeamCars[0]) : getCustomCarForTeam(car.team));
        const bodyGlow = isFinGhost ? 0.08 : (car.nitroTimer > 0 ? 0.28 : (car.overdriveTimer > 0 ? 0.34 : (car.isPaceDrone ? 0.05 : 0.0)));
        const useCustomTint = !car.isPaceDrone && !isFinGhost && needsCustomBodyTint(car.team);
        const customRgb = useCustomTint ? hexToRgb(car.team.primary) : null;
        const paceTint = car.isPaceDrone
          ? [0.96, 0.97, 0.99, 1.0]
          : (isFinGhost ? [0.52, 0.68, 0.80, 0.45] : (customRgb ? [customRgb[0], customRgb[1], customRgb[2], 1.0] : [1, 1, 1, 1]));
        const matteTint = car.isPaceDrone ? [0.09, 0.10, 0.12, 1.0] : (isFinGhost ? [0.42, 0.52, 0.64, 0.45] : [1, 1, 1, 1]);

        if (customCar && customCar.glossy) {
          const pose = computeCarRoadPose(car, cosH, sinH);
          const carZScale = (customCar.team === 'deepseek') ? 0.94 : 1.0;
          M4.composeTRS(car.x, pose.yBody, car.z, yaw, pose.bPitch, pose.bRoll, 1, 1, carZScale, carBodyMat);
          M4.composeTRS(car.x, pose.yWheel, car.z, yaw, pose.rPitch, pose.rRoll, 1, 1, carZScale, chassisPlaneMat);
          const paintRough = car.isPaceDrone ? 0.15 : ((modelKey === 'grok') ? 0.24 : 0.16);
          if (!isShadowPass && (car.isPaceDrone || useCustomTint)) gl.bindTexture(gl.TEXTURE_2D, solidWhiteTex);
          drawMesh(customCar.glossy, carBodyMat, progLocs, paceTint, bodyGlow, paintRough);
          if (!isShadowPass && useCustomTint) gl.bindTexture(gl.TEXTURE_2D, carLiveryTex);
          drawMesh(customCar.matte, carBodyMat, progLocs, matteTint, bodyGlow * 0.3, 0.62);
          if (!isShadowPass && car.isPaceDrone) gl.bindTexture(gl.TEXTURE_2D, carLiveryTex);

          if (!isShadowPass) {
            const dSlotIdx = Math.max(0, Math.min(1, (car.paceDroneSlot || 1) - 1));
            const decalVao = car.isPaceDrone
              ? (qwenDroneDecals && qwenDroneDecals[dSlotIdx])
              : (customCarDecalsByCarId && customCarDecalsByCarId[car.id]);
            if (decalVao) {
              drawMesh(decalVao, carBodyMat, progLocs, [1, 1, 1, 1], 0.06, 0.24);
            }
            // Black-and-White Motorsport Twin Racing Stripes + White/Silver FIA Safety-Car Strobe Bar!
            if (car.isPaceDrone) {
              gl.bindTexture(gl.TEXTURE_2D, solidWhiteTex);
              // Twin Carbon-Black Racing Stripes across hood & trunk for unmistakable B&W racecar contrast
              for (const zStr of [-0.16, 0.16]) {
                M4.composeTRS(1.22, 0.855, zStr, 0, 0.05, 0, 0.96, 0.018, 0.11, wheelLocalMat);
                M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
                drawMesh(unitBox, tmpMat, progLocs, [0.07, 0.08, 0.10, 1.0], 0.0, 0.25);
                M4.composeTRS(-1.52, 0.915, zStr, 0, -0.04, 0, 0.68, 0.018, 0.11, wheelLocalMat);
                M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
                drawMesh(unitBox, tmpMat, progLocs, [0.07, 0.08, 0.10, 1.0], 0.0, 0.25);
              }
              const strobeFlip = Math.sin(tNow * 15.0 + dSlotIdx * 2.1) > 0;
              M4.composeTRS(-0.12, 1.24, 0.0, 0, 0, 0, 0.22, 0.065, 0.88, wheelLocalMat);
              M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, [0.08, 0.09, 0.12, 1.0], 0.04, 0.3);
              M4.composeTRS(-0.12, 1.28, -0.26, 0, 0, 0, 0.18, 0.06, 0.30, wheelLocalMat);
              M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, [1.0, 1.0, 1.0, 1.0], strobeFlip ? 3.8 : 0.35, 0.1);
              M4.composeTRS(-0.12, 1.28,  0.26, 0, 0, 0, 0.18, 0.06, 0.30, wheelLocalMat);
              M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, [0.88, 0.93, 1.0, 1.0], !strobeFlip ? 3.8 : 0.35, 0.1);
              gl.bindTexture(gl.TEXTURE_2D, carLiveryTex);
            }

            const carLamp = getCarLampFactor(car, weatherLampAmt);
            const specHazard = car.isSpectatorCar ? (Math.sin(tNow * 6.5 + car.teamIdx * 1.1) > 0.15 ? 1.0 : 0.0) : 0.0;

            // Dynamic Front Headlights: crisp DRL in sun -> blazing warm-white Xenon high-beams in overcast/rain!
            const frontTint = specHazard > 0.5
              ? [1.0, 0.72, 0.18, 1.0]
              : (carLamp > 0.05 ? [1.0, 0.97, 0.88, 1.0] : [0.92, 0.96, 1.0, 1.0]);
            const frontEm = isFinGhost ? 0.0 : (specHazard > 0.5 ? 2.4 : (0.85 + carLamp * 3.6));
            drawMesh(customCar.lightFront, carBodyMat, progLocs, frontTint, frontEm, 0.08);

            const isBraking = !isFinGhost && ((car.brake > 0.10) || !!car.isHandbraking);
            let rearTint, rearEm;
            if (isFinGhost) {
              rearTint = [0.42, 0.52, 0.62, 0.5];
              rearEm = 0.06;
            } else if (specHazard > 0.5) {
              rearTint = [1.0, 0.55, 0.10, 1.0];
              rearEm = 2.4;
            } else if (isBraking) {
              rearTint = [1.0, 0.06, 0.10, 1.0];
              rearEm = 4.6;
            } else if (carLamp > 0.05) {
              rearTint = [0.96, 0.09, 0.13, 1.0];
              if (modelKey === 'gpt') {
                rearEm = 1.15 + 2.45 * (Math.sin(tNow * 50.0 + car.id) > 0 ? 1.0 : 0.0);
              } else {
                rearEm = 2.05 * carLamp;
              }
            } else {
              // Smoked ruby-cherry LED cruise taillights across all cars (never chalky white!), flaring blazing crimson on brake!
              rearTint = [0.74, 0.08, 0.12, 1.0];
              rearEm = 0.48;
            }
            drawMesh(customCar.lightRear, carBodyMat, progLocs, rearTint, rearEm, 0.06);
          }

          // Render all 4 unsprung sculpted wheels on chassisPlaneMat (100% flush with sloped road surface, ZERO hill/roll sink!)
          const ringRgb = car.tireCompound === 'wet' ? [0.16, 0.76, 1.0, 1.0] : [0.96, 0.24, 0.30, 1.0];
          for (const w of customCar.wheels) {
            const steer = w.front ? -car.steerAngle : 0;
            M4.composeTRS(w.pivot[0], w.pivot[1], w.pivot[2], steer, car.wheelSpin, 0, 1, 1, 1, wheelLocalMat);
            M4.multiply(chassisPlaneMat, wheelLocalMat, tmpMat);
            drawMesh(w.mesh, tmpMat, progLocs, [1, 1, 1, 1], 0, 0.62);

            if (!isShadowPass) {
              const zRing = w.outerZ + (w.outerZ >= 0 ? 0.008 : -0.008);
              M4.composeTRS(w.pivot[0], w.pivot[1], w.pivot[2] + zRing, steer, car.wheelSpin, 0, w.radius, w.radius, 1, wheelLocalMat);
              M4.multiply(chassisPlaneMat, wheelLocalMat, tmpMat);
              drawMesh(tireRingMesh, tmpMat, progLocs, ringRgb, 0.45, 0.35);
            }
          }
        } else {
          // Instant procedural fallback during the first ~40ms while binary car pack streams in
          M4.composeTRS(car.x, car.y + 0.04, car.z, yaw, car.pitch, car.roll, 1, 1, 1, tmpMat);
          drawMesh(teamCarMeshes[car.teamIdx], tmpMat, progLocs, paceTint, bodyGlow, 0.28);
          const activeWheel = car.tireCompound === 'wet' ? wetWheelMesh : wheelMesh;
          for (const wo of wheelOffsets) {
            const wx = car.x + cosH * wo.fx - sinH * wo.z;
            const wz = car.z + sinH * wo.fx + cosH * wo.z;
            const wYaw = yaw - (wo.front ? car.steerAngle : 0);
            M4.composeTRS(wx, car.y + wo.y, wz, wYaw, car.wheelSpin, 0, 1, 1, 1, tmpMat);
            drawMesh(activeWheel, tmpMat, progLocs, [1, 1, 1, 1], 0, 0.72);
          }
        }

        if (!isShadowPass && !isFinGhost && car.nitroTimer > 0) {
          const nx = car.x - cosH * 2.38;
          const nz = car.z - sinH * 2.38;
          M4.composeTRS(nx, car.y + 0.36, nz, yaw, 0, 0, 1.15, 0.22, 0.95, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, [0.28, 0.82, 1.0, 0.88], 3.2, 0.1);
        }
      }

      if (!isShadowPass) {
        gl.uniform1i(progLocs.uIsCar, 0);
        gl.uniform1f(progLocs.uGhostFade, 1.0);
        gl.bindTexture(gl.TEXTURE_2D, signTex);
      }

      for (const m of sim.missiles) {
        M4.composeTRS(m.x, m.y, m.z, -m.heading, 0, 0, 1.85, 0.34, 0.34, tmpMat);
        drawMesh(unitBox, tmpMat, progLocs, [1.0, 0.28, 0.38, 1.0], isShadowPass ? 0 : 2.5, 0.25);
      }

      for (const b of sim.bananas) {
        if (!isShadowPass) {
          M4.composeTRS(b.x, b.y + 0.015, b.z, 0, 0, 0, 1.35, 0.015, 1.35, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, [0.06, 0.05, 0.02, 0.45], 0, 1.0);
        }
        M4.composeTRS(b.x, b.y, b.z, b.rot || 0, 0, 0, 1.25, 1.22, 1.25, tmpMat);
        drawMesh(bananaPeelMesh, tmpMat, progLocs, [1.0, 1.0, 1.0, 1.0], isShadowPass ? 0 : 0.08, 0.58);
      }

      // 3D Knockable & Respawning Orange-White Striped Crash Barrel Obstacles!
      if (sim.obstacles) {
        for (const ob of sim.obstacles) {
          if (ob.state === 'cooldown') continue;
          const sc = ob.popScale != null ? ob.popScale : 1.0;
          M4.composeTRS(ob.x, ob.y, ob.z, ob.yaw || 0, ob.pitch || 0, ob.roll || 0, 1.16 * sc, 1.16 * sc, 1.16 * sc, tmpMat);
          drawMesh(roadObstacleMesh, tmpMat, progLocs, [1.0, 1.0, 1.0, 1.0], isShadowPass ? 0 : 0.10, 0.42);
        }
      }

      // 3D Anti-Runaway Leader Hazard Bombs (dark armored naval mine + pulsing crimson core!)
      if (sim.bombs) {
        for (const bm of sim.bombs) {
          const pulse = 0.5 + 0.5 * Math.sin(tNow * 16.0);
          M4.composeTRS(bm.x, bm.y + 0.25, bm.z, tNow * 1.8, 0, 0, 1.75, 1.65, 1.75, tmpMat);
          drawMesh(puffMesh, tmpMat, progLocs, [0.14, 0.16, 0.20, 1.0], 0.05, 0.26);
          // Crossed hazard spikes & blinking red nuclear beacon
          M4.composeTRS(bm.x, bm.y + 0.25, bm.z, tNow * 1.8, 0, 0, 2.05, 0.26, 0.26, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, [0.95, 0.55, 0.12, 1.0], isShadowPass ? 0 : 0.9, 0.3);
          M4.composeTRS(bm.x, bm.y + 0.25, bm.z, tNow * 1.8 + Math.PI * 0.5, 0, 0, 2.05, 0.26, 0.26, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, [0.95, 0.55, 0.12, 1.0], isShadowPass ? 0 : 0.9, 0.3);
          if (!isShadowPass) {
            const sc = 0.52 + pulse * 0.22;
            M4.composeTRS(bm.x, bm.y + 1.05, bm.z, 0, 0, 0, sc, sc, sc, tmpMat);
            drawMesh(puffMesh, tmpMat, progLocs, [1.0, 0.16, 0.18, 1.0], 2.2 + pulse * 3.4, 0.1);
          }
        }
      }

      // 3D On-Track Supply Crystals (4 rotating types: 🔥Magenta Overdrive / 🛡️Gold Pulse Armor / ⚡Cyan Charge / 🔧Emerald Repair)
      if (sim.trackItems) {
        for (const it of sim.trackItems) {
          if (!it.active) continue;
          const bob = Math.sin(tNow * 3.2 + it.id * 1.7) * 0.16;
          const col = it.type === 'overdrive'
            ? [1.0, 0.22, 0.66, 1.0]
            : (it.type === 'pulse_armor'
              ? [1.0, 0.82, 0.14, 1.0]
              : (it.type === 'charge' ? [0.18, 0.86, 1.0, 1.0] : [0.16, 0.95, 0.58, 1.0]));
          M4.composeTRS(it.x, it.y + bob, it.z, tNow * 2.2 + it.id, 0.68, 0.68, 1.02, 1.02, 1.02, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, col, isShadowPass ? 0 : 2.1, 0.15);
        }
      }

      for (const h of sim.helicopters) {
        M4.composeTRS(h.x, h.y, h.z, -h.heading, 0.10, 0, 1.25, 1.25, 1.25, tmpMat);
        drawMesh(heliBodyMesh, tmpMat, progLocs, [1, 1, 1, 1], 0, 0.35);

        M4.composeTRS(h.x, h.y + 1.18, h.z, h.rotorAngle, 0, 0, 7.8, 0.08, 0.38, tmpMat);
        drawMesh(unitBox, tmpMat, progLocs, [0.15, 0.18, 0.22, 0.9], 0, 0.5);
        M4.composeTRS(h.x, h.y + 1.18, h.z, h.rotorAngle + Math.PI * 0.5, 0, 0, 7.8, 0.08, 0.38, tmpMat);
        drawMesh(unitBox, tmpMat, progLocs, [0.95, 0.78, 0.18, 0.9], 0, 0.5);

        if (!isShadowPass && h.phase !== 'inbound' && h.phase !== 'outbound') {
          const midY = (h.y - 1.0 + h.car.y + 0.6) * 0.5;
          const cLen = Math.max(0.5, (h.y - 1.0) - (h.car.y + 0.6));
          M4.composeTRS(h.x, midY, h.z, 0, 0, 0, 0.09, cLen, 0.09, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, [0.85, 0.90, 0.95, 1.0], 0.5, 0.3);
        }
      }

      // Dynamic FIA Electronic Pit-Entry Boom Gate (Grand Prix mode only!)
      if (!track.isTestTrack) {
        const gateOpen = clamp(sim.state.pitGateOpen || 0, 0, 1);
        const gx = -222.0, hzSouth = -191.2, hzNorth = -201.8;
        // Sleek dark-slate Hinge Post (South side of pit ramp) & Receiver Post (North island)
        M4.composeTRS(gx, 0.72, hzSouth, 0, 0, 0, 0.52, 1.45, 0.52, tmpMat);
        drawMesh(unitBox, tmpMat, progLocs, [0.16, 0.20, 0.27, 1.0], 0, 0.35);
        M4.composeTRS(gx, 0.58, hzNorth, 0, 0, 0, 0.44, 1.15, 0.44, tmpMat);
        drawMesh(unitBox, tmpMat, progLocs, [0.16, 0.20, 0.27, 1.0], 0, 0.35);

        // Pivoting White & Sky-Cyan Boom Arm (pivots cleanly UP +85° around (gx, 1.12, hzSouth) to clear the pit road!)
        const theta = gateOpen * 1.48; // 0 rad (horizontal closed) -> 1.48 rad (~85° vertical open!)
        const armLen = 9.8;
        const armCx = gx;
        const armCy = 1.12 + (armLen * 0.5) * Math.sin(theta);
        const armCz = hzSouth - (armLen * 0.5) * Math.cos(theta);
        M4.composeTRS(armCx, armCy, armCz, Math.PI * 0.5, -theta, 0, armLen, 0.14, 0.14, tmpMat);
        drawMesh(unitBox, tmpMat, progLocs, [0.92, 0.96, 1.0, 1.0], isShadowPass ? 0 : 0.25, 0.25);

        if (!isShadowPass) {
          // Cyan/Emerald Status LED Beacons on top of both Pit Gate Pillars (NEVER looks like orange fire!)
          const ledCol = gateOpen > 0.25 ? [0.12, 1.0, 0.52, 1.0] : [0.20, 0.72, 1.0, 1.0];
          const ledEm = gateOpen > 0.25 ? 3.8 : 1.6;
          M4.composeTRS(gx, 1.56, hzSouth, 0, 0, 0, 0.42, 0.28, 0.42, tmpMat);
          drawMesh(puffMesh, tmpMat, progLocs, ledCol, ledEm, 0.15);
          M4.composeTRS(gx, 1.28, hzNorth, 0, 0, 0, 0.36, 0.24, 0.36, tmpMat);
          drawMesh(puffMesh, tmpMat, progLocs, ledCol, ledEm, 0.15);

          // Player Active BOX 3D Guidance: Pit-Entry Beacon + Luminous Team Pit-Box Parking Frame!
          const pBoxCar = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
          if (pBoxCar && (pBoxCar.wantsPit || pBoxCar.playerPitPhase === 'in_lane') && sim.pitBoxFor) {
            const pulse = 0.55 + 0.45 * Math.sin((sim.state.time || 0) * 6.5);
            const emGlow = 2.6 + pulse * 1.8;
            const guideCol = pBoxCar.playerPitPhase === 'in_lane'
              ? [0.10, 0.96, 0.62, 1.0]
              : [0.18, 0.92, 1.0, 1.0];

            // Overhead entry beacon bar above pit gate when approaching
            if (pBoxCar.playerPitPhase === 'none') {
              M4.composeTRS(gx, 3.6 + pulse * 0.25, (hzSouth + hzNorth) * 0.5, 0, 0, 0, 0.32, 0.24, 8.2, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, [0.12, 1.0, 0.55, 1.0], emGlow, 0.15);
            }

            // Glowing rectangular pit-box parking frame at the player's own team garage
            const pBox = sim.pitBoxFor(pBoxCar);
            if (pBox) {
              const bx = pBox.x, bz = pBox.z, by = 0.08;
              const bw = 5.4, bd = 2.9, barT = 0.18;
              // North & South longitudinal glowing borders
              M4.composeTRS(bx, by, bz - bd * 0.5, 0, 0, 0, bw, 0.07, barT, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, guideCol, emGlow, 0.15);
              M4.composeTRS(bx, by, bz + bd * 0.5, 0, 0, 0, bw, 0.07, barT, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, guideCol, emGlow, 0.15);
              // Front (stop line, bright amber-emerald) & Rear transverse borders
              M4.composeTRS(bx + bw * 0.5, by, bz, 0, 0, 0, barT * 1.3, 0.08, bd + barT, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, [0.98, 0.84, 0.16, 1.0], emGlow + 0.6, 0.15);
              M4.composeTRS(bx - bw * 0.5, by, bz, 0, 0, 0, barT, 0.07, bd + barT, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, guideCol, emGlow, 0.15);
              // Vertical stop-line beacon posts on both front corners so player spots their slot from 150m away
              const postH = 2.6 + pulse * 0.55;
              M4.composeTRS(bx + bw * 0.5, postH * 0.5, bz - bd * 0.5, 0, 0, 0, 0.14, postH, 0.14, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, guideCol, emGlow, 0.15);
              M4.composeTRS(bx + bw * 0.5, postH * 0.5, bz + bd * 0.5, 0, 0, 0, 0.14, postH, 0.14, tmpMat);
              drawMesh(unitBox, tmpMat, progLocs, guideCol, emGlow, 0.15);
              // Floating stop indicator orb above front center of box
              M4.composeTRS(bx + bw * 0.5, 2.95 + pulse * 0.3, bz, 0, 0, 0, 0.55, 0.34, 0.55, tmpMat);
              drawMesh(puffMesh, tmpMat, progLocs, [0.98, 0.85, 0.20, 1.0], emGlow + 0.8, 0.15);
            }
          }
        }
      }

      // Dynamic 5-Light Start/Finish Pods seated flush inside overheadLights.glb dark bezel!
      if (!isShadowPass) {
        const sf = track.samples[0];
        for (let li = 0; li < 5; li++) {
          const lz = sf.z - 2.2 + li * 1.1;
          const isCountdown = sim.state.racePhase === 'countdown';
          const litRed = isCountdown && li < sim.state.lightsLit;
          const litGreen = !isCountdown && sim.state.time < 3.2;
          const col = litRed ? [1.0, 0.12, 0.15, 1.0] : (litGreen ? [0.12, 1.0, 0.42, 1.0] : [0.16, 0.18, 0.22, 1.0]);
          const em = (litRed || litGreen) ? 3.4 : 0.0;
          M4.composeTRS(sf.x - 1.12, sf.y + 7.12, lz, 0, 0, 0, 0.14, 0.40, 0.40, tmpMat);
          drawMesh(unitBox, tmpMat, progLocs, col, em, 0.2);
        }
      }
    }

    function renderSkidmarksAndParticles(progLocs, camStateRef) {
      const segs = sim.skidSegments;
      if (segs.length > 0) {
        const count = Math.min(segs.length, 1800);
        const posArr = new Float32Array(count * 6 * 3);
        const colArr = new Float32Array(count * 6 * 4);
        let pOff = 0, cOff = 0;

        for (let i = 0; i < count; i++) {
          const s = segs[i];
          const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
          const len = Math.hypot(dx, dz) || 1;
          const rx = (-dz / len) * 0.72, rz = (dx / len) * 0.72;
          const rgb = hexToRgb(s.color);
          const pts = [
            [s.x1 - rx, s.y1, s.z1 - rz],
            [s.x1 + rx, s.y1, s.z1 + rz],
            [s.x2 + rx, s.y2, s.z2 + rz],
            [s.x1 - rx, s.y1, s.z1 - rz],
            [s.x2 + rx, s.y2, s.z2 + rz],
            [s.x2 - rx, s.y2, s.z2 - rz]
          ];
          for (const pt of pts) {
            posArr[pOff++] = pt[0]; posArr[pOff++] = pt[1]; posArr[pOff++] = pt[2];
            colArr[cOff++] = rgb[0]; colArr[cOff++] = rgb[1]; colArr[cOff++] = rgb[2]; colArr[cOff++] = s.alpha;
          }
        }

        gl.uniformMatrix4fv(progLocs.uModel, false, identityMat);
        gl.uniform4f(progLocs.uTint, 1, 1, 1, 1);
        gl.uniform1f(progLocs.uEmissive, 0);
        gl.uniform1f(progLocs.uRoughness, 0.9);
        gl.uniform1i(progLocs.uIsWater, 0);

        gl.bindVertexArray(skidVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, skidPosBuf);
        gl.bufferData(gl.ARRAY_BUFFER, posArr, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, skidColBuf);
        gl.bufferData(gl.ARRAY_BUFFER, colArr, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, count * 6);
      }

      gl.enable(gl.BLEND);
      gl.depthMask(false);

      // 1) Soft Feathered Contact AO Shadow under each car (aligned to road slope — ZERO black box edge!)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (const car of sim.cars) {
        if (car.hiddenInTest) continue;
        if (camStateRef && camStateRef.shot === 'onboard' && camStateRef.hideTagCarId === car.id) continue;
        const isProtectedSh = !!(camStateRef && car.id === camStateRef.focusCarId && !['onboard', 'rear', 'junction', 'trackside'].includes(camStateRef.shot));
        const dCamSh = camStateRef ? Math.hypot(car.x - camStateRef.eye[0], (car.y + 0.65) - camStateRef.eye[1], car.z - camStateRef.eye[2]) : 99;
        const shGhost = isProtectedSh ? 1.0 : clamp((dCamSh - 1.55) / 1.45, 0.0, 1.0);
        if (shGhost <= 0.02) continue;
        const spinAdd = car.bananaSpinTimer > 0 ? car.bananaSpinPhase : 0;
        const yaw = -(car.heading + spinAdd);
        const cosH = Math.cos(car.heading + spinAdd);
        const sinH = Math.sin(car.heading + spinAdd);
        const qGnd = track.queryTrack(car.x, car.z);
        const gndY = Math.min(car.y, qGnd.elev);
        const airH = Math.max(0, car.y - gndY);
        const shScale = clamp(1.0 - airH * 0.08, 0.56, 1.0);
        const shAlpha = clamp(0.42 - airH * 0.08, 0.10, 0.42) * shGhost;
        const eF = track.queryTrack(car.x + cosH * 1.38, car.z + sinH * 1.38).elev;
        const eR = track.queryTrack(car.x - cosH * 1.38, car.z - sinH * 1.38).elev;
        const eRt = track.queryTrack(car.x - sinH * 0.80, car.z + cosH * 0.80).elev;
        const eLt = track.queryTrack(car.x + sinH * 0.80, car.z - cosH * 0.80).elev;
        const rPitch = -Math.atan2(eF - eR, 2.76);
        const rRoll  = -Math.atan2(eRt - eLt, 1.60);
        M4.composeTRS(car.x, 0.25 * (eF + eR + eRt + eLt) + 0.024, car.z, yaw, rPitch, rRoll, shScale, 1.0, shScale, tmpMat);
        drawMesh(carShadowMesh, tmpMat, progLocs, [0.03, 0.04, 0.06, shAlpha], 0, 1.0);
      }

      // 2) Additive Vehicle Halos: Soft Feathered Rain/Overcast Headlight Road Cones + Vivid Crimson Brake Light Flares!
      const weatherLampFx = clamp(
        Math.max(sim.state.weather === 'rain_warn' ? 0.78 : (sim.state.weather === 'rain' ? 0.92 : 0.0), (sim.state.rainIntensity || 0) * 1.30),
        0.0,
        1.0
      );

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      for (const car of sim.cars) {
        if (car.hiddenInTest) continue;
        const isOnboardHost = !!(camStateRef && camStateRef.shot === 'onboard' && camStateRef.hideTagCarId === car.id);
        const isProtectedH = !!(camStateRef && car.id === camStateRef.focusCarId && !['onboard', 'rear', 'junction', 'trackside'].includes(camStateRef.shot));
        const dCamH = camStateRef ? Math.hypot(car.x - camStateRef.eye[0], (car.y + 0.65) - camStateRef.eye[1], car.z - camStateRef.eye[2]) : 99;
        const hGhost = isOnboardHost ? 0.0 : (isProtectedH ? 1.0 : clamp((dCamH - 1.55) / 1.45, 0.0, 1.0));
        if (hGhost <= 0.02) continue;
        const spinAdd = car.bananaSpinTimer > 0 ? car.bananaSpinPhase : 0;
        const yaw = -(car.heading + spinAdd);
        const cosH = Math.cos(car.heading + spinAdd);
        const sinH = Math.sin(car.heading + spinAdd);
        const pose = computeCarRoadPose(car, cosH, sinH);
        M4.composeTRS(car.x, pose.yBody, car.z, yaw, pose.bPitch, pose.bRoll, 1, 1, 1, carBodyMat);
        M4.composeTRS(car.x, pose.yWheel, car.z, yaw, pose.rPitch, pose.rRoll, 1, 1, 1, chassisPlaneMat);

        const carLamp = getCarLampFactor(car, weatherLampFx);
        if (carLamp > 0.05) {
          // Subtle point-source lens bloom right on the physical headlamp sockets (NO fake ground cone mesh!)
          for (const side of [-1, 1]) {
            M4.composeTRS(2.10, 0.56, side * 0.64, 0, 0, 0, 0.19, 0.19, 0.28, wheelLocalMat);
            M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
            drawMesh(puffMesh, tmpMat, progLocs, [1.0, 0.96, 0.86, 0.38 * carLamp], 2.8, 0.1);
          }
        }

        const isBraking = (car.brake > 0.10) || !!car.isHandbraking;
        if (isBraking || carLamp > 0.1) {
          const haloAlpha = isBraking ? 0.52 : (0.18 * carLamp);
          const haloEm = isBraking ? 3.8 : 1.8;
          const hSz = isBraking ? 0.25 : 0.16;
          const mkGlow = resolveTeamModelKey(car.team);
          const yRear = mkGlow === 'grok' ? 1.08 : (mkGlow === 'gpt' ? 0.44 : 0.74);
          const zRear = mkGlow === 'gpt' ? 0.0 : 0.58;
          if (zRear === 0.0) {
            M4.composeTRS(-2.36, yRear, 0.0, 0, 0, 0, hSz * 1.1, hSz * 1.1, hSz * 1.3, wheelLocalMat);
            M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
            drawMesh(puffMesh, tmpMat, progLocs, [1.0, 0.06, 0.10, haloAlpha], haloEm, 0.1);
          } else {
            for (const side of [-1, 1]) {
              M4.composeTRS(-2.22, yRear, side * zRear, 0, 0, 0, hSz, hSz, hSz * 1.65, wheelLocalMat);
              M4.multiply(carBodyMat, wheelLocalMat, tmpMat);
              drawMesh(puffMesh, tmpMat, progLocs, [1.0, 0.06, 0.10, haloAlpha], haloEm, 0.1);
            }
          }
        }

        if (car.shieldTimer > 0) {
          const mkShield = resolveTeamModelKey(car.team);
          const shBaseY = mkShield === 'gpt' ? 0.58 : (mkShield === 'grok' ? 0.72 : 0.64);
          const rxOrb = 2.62, rzOrb = 1.44;
          const tSh = sim.state.time;
          const pulse = 0.92 + 0.08 * Math.sin(tSh * 8.5 + car.id);

          // 5 Orbiting Classic Pentagonal Shields ("上四边形 + 下三角形"):
          // Spaced cleanly 72° apart with zero ground hoop so each shield silhouette reads 100% unmistakably!
          const SHIELD_COUNT = 5;
          const wingMats = [];
          for (let k = 0; k < SHIELD_COUNT; k++) {
            const phi = tSh * 1.12 + car.id * 0.85 + (k * Math.PI * 2) / SHIELD_COUNT;
            const cPhi = Math.cos(phi), sPhi = Math.sin(phi);
            const lx = -0.05 + cPhi * rxOrb;
            const lz = sPhi * rzOrb;
            const ly = shBaseY + 0.045 * Math.sin(tSh * 4.8 + k * 1.4);
            // Clockwise tangent -> local +X along contour, local +Z strictly outward normal to ellipse!
            const tx = rxOrb * sPhi, tz = -rzOrb * cPhi;
            const finYaw = -Math.atan2(tz, tx);
            const mFin = new Float32Array(16);
            M4.composeTRS(lx, ly, lz, finYaw, 0, 0, 1.0, 1.0, 1.0, wheelLocalMat);
            M4.multiply(carBodyMat, wheelLocalMat, mFin);
            const dFinCam = camStateRef
              ? Math.hypot(mFin[12] - camStateRef.eye[0], mFin[13] - camStateRef.eye[1], mFin[14] - camStateRef.eye[2])
              : 99;
            const finVis = clamp((dFinCam - 0.85) / 0.85, 0.0, 1.0) * hGhost;
            if (finVis > 0.03) wingMats.push({ mFin, finVis });
          }

          // Pass A: Translucent Holographic Ice-Blue Shield Core (additive glow)
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          for (const wf of wingMats) {
            drawMesh(shieldWings.holoCore, wf.mFin, progLocs, [1, 1, 1, 0.66 * pulse * wf.finVis], 1.35, 0.10);
          }
          // Pass B: Razor-Sharp Solid Royal Gold Beveled Shield Border (controlled emissive = zero over-bloom blur!)
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          for (const wf of wingMats) {
            drawMesh(shieldWings.goldFrame, wf.mFin, progLocs, [1, 1, 1, 0.98 * wf.finVis], 0.58 * pulse, 0.16);
          }
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        }
      }

      // Pulsing Crimson Danger Ring around active Leader Bombs & subtle glow ring under Supply Crystals!
      if (sim.bombs) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        for (const bm of sim.bombs) {
          const pulse = 0.5 + 0.5 * Math.sin(sim.state.time * 12.0);
          M4.composeTRS(bm.x, bm.y - 0.48, bm.z, sim.state.time * 2.5, 0, 0, 2.75, 0.45, 2.75, tmpMat);
          drawMesh(empRingMesh, tmpMat, progLocs, [1.0, 0.16, 0.16, 0.36 + pulse * 0.34], 2.8, 0.1);
        }
      }
      if (sim.trackItems) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        for (const it of sim.trackItems) {
          if (!it.active) continue;
          const pulse = 0.5 + 0.5 * Math.sin(sim.state.time * 8.5 + it.id);
          const baseRgb = it.type === 'overdrive'
            ? [1.0, 0.22, 0.66]
            : (it.type === 'pulse_armor'
              ? [1.0, 0.82, 0.14]
              : (it.type === 'charge' ? [0.18, 0.86, 1.0] : [0.16, 0.95, 0.58]));
          // 1) Outer & Inner Counter-Rotating Ground Aura Rings
          M4.composeTRS(it.x, it.y - 0.70, it.z, -sim.state.time * 2.4, 0, 0, 2.35 + pulse * 0.25, 0.38, 2.35 + pulse * 0.25, tmpMat);
          drawMesh(empRingMesh, tmpMat, progLocs, [baseRgb[0], baseRgb[1], baseRgb[2], 0.46], 2.5, 0.1);
          M4.composeTRS(it.x, it.y - 0.66, it.z, sim.state.time * 3.6, 0, 0, 1.35, 0.28, 1.35, tmpMat);
          drawMesh(empRingMesh, tmpMat, progLocs, [1.0, 1.0, 1.0, 0.34 + pulse * 0.20], 2.8, 0.1);
          // 2) Dramatic Vertical Sky-Drop Light Pillar Beacon ("给道具旁边来个特效")!
          const beamH = 4.2 + pulse * 0.8;
          M4.composeTRS(it.x, it.y + beamH * 0.42, it.z, sim.state.time * 1.8, 0, 0, 0.48 + pulse * 0.14, beamH, 0.48 + pulse * 0.14, tmpMat);
          drawMesh(empRingMesh, tmpMat, progLocs, [baseRgb[0], baseRgb[1], baseRgb[2], 0.22 + pulse * 0.14], 3.0, 0.1);
          // 3) Orbiting Satellite Sparkle Motes around each Item!
          for (let m = 0; m < 2; m++) {
            const orbAng = sim.state.time * 4.2 + it.id + m * Math.PI;
            const ox = it.x + Math.cos(orbAng) * 1.35;
            const oz = it.z + Math.sin(orbAng) * 1.35;
            const oy = it.y + 0.15 + Math.sin(sim.state.time * 6.0 + m * 2.0) * 0.45;
            M4.composeTRS(ox, oy, oz, 0, 0, 0, 0.30, 0.30, 0.30, tmpMat);
            drawMesh(puffMesh, tmpMat, progLocs, [baseRgb[0], baseRgb[1], baseRgb[2], 0.78], 3.2, 0.1);
          }
        }
      }

      for (const w of sim.empWaves) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        const alpha = clamp(w.ttl / 0.55, 0, 1) * 0.55;
        const wCol = w.isBombBlast
          ? [1.0, 0.32, 0.12, alpha]
          : (w.isPulseArmor ? [1.0, 0.84, 0.18, alpha] : [0.15, 0.92, 1.0, alpha]);
        M4.composeTRS(w.x, w.y, w.z, sim.state.time * 4.0, 0, 0, w.radius, 0.65, w.radius, tmpMat);
        drawMesh(empRingMesh, tmpMat, progLocs, wCol, 2.4, 0.1);
      }

      for (const p of sim.particles) {
        const life = clamp(p.ttl / p.maxTtl, 0, 1);
        const isAdditive = p.type === 'nitro' || p.type === 'fire' || p.type === 'spark' || p.type === 'missile_trail';
        if (isAdditive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        const rgb = hexToRgb(p.color);
        const alpha = isAdditive ? life * 0.68 : (p.type === 'water_spray' ? life * 0.19 : life * 0.42);
        const em = isAdditive ? 2.1 : (p.type === 'water_spray' ? 0.22 : 0.06);
        const sz = p.size * (isAdditive ? (0.48 + 0.42 * life) : (1.25 - 0.30 * life));
        M4.composeTRS(p.x, p.y, p.z, 0, 0, 0, sz, sz * 0.85, sz, tmpMat);
        drawMesh(puffMesh, tmpMat, progLocs, [rgb[0], rgb[1], rgb[2], alpha], em, 0.9);
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    function render2DOverlay(vpMat, camState, cssWidth, cssHeight, focusCarId, customDpr) {
      const dpr = customDpr || window.devicePixelRatio || 1;
      if (hudCanvas2d.width !== Math.floor(cssWidth * dpr) || hudCanvas2d.height !== Math.floor(cssHeight * dpr)) {
        hudCanvas2d.width = Math.floor(cssWidth * dpr);
        hudCanvas2d.height = Math.floor(cssHeight * dpr);
      }
      ctx2d.save();
      ctx2d.scale(dpr, dpr);
      ctx2d.clearRect(0, 0, cssWidth, cssHeight);

      // Subtle peripheral lens mist only (main raindrops are rendered in true 3D WebGL2 space with car-light scattering!)
      const rainInt = sim.state.rainIntensity || 0;
      if (rainInt > 0.12) {
        const dropCount = Math.floor(22 * rainInt);
        const t = sim.state.time;
        ctx2d.save();
        ctx2d.strokeStyle = `rgba(205, 232, 255, ${(0.075 * rainInt).toFixed(3)})`;
        ctx2d.lineWidth = 1.0;
        ctx2d.beginPath();
        for (let i = 0; i < dropCount; i++) {
          const seedX = (i * 173.37) % 1.0;
          const seedY = (i * 293.71) % 1.0;
          const speed = 1150 + (i % 5) * 140;
          const py = ((seedY * (cssHeight + 120) + t * speed) % (cssHeight + 120)) - 60;
          const px = ((seedX * (cssWidth + 160) - t * speed * 0.18) % (cssWidth + 160) + (cssWidth + 160)) % (cssWidth + 160) - 80;
          ctx2d.moveTo(px, py);
          ctx2d.lineTo(px - 5.5, py + 24.0);
        }
        ctx2d.stroke();
        ctx2d.restore();
      }

      if (camState.cleanFeed) {
        ctx2d.restore();
        return;
      }

      // Official F1 Top-Center 5-Red-Lights Start Gantry Pod (appears as camera cranes up for lights-out launch!)
      if (!track.isTestTrack) {
        const isCd = sim.state.racePhase === 'countdown';
        const cdVal = sim.state.countdown || 0;
        const showLightsPod = (isCd && cdVal <= 3.85) || (sim.state.racePhase === 'racing' && sim.state.time < 1.35);
        if (showLightsPod) {
          const slideIn = isCd ? clamp((3.85 - cdVal) / 0.35, 0, 1) : clamp((1.35 - sim.state.time) / 0.32, 0, 1);
          const podW = 264, podH = 66;
          const px = cssWidth * 0.5 - podW * 0.5;
          const py = 68 - (1.0 - slideIn) * 44;
          const isGo = !isCd;
          const litN = isCd ? (sim.state.lightsLit || 0) : 0;

          ctx2d.save();
          ctx2d.globalAlpha = slideIn;
          // Twin carbon gantry suspension struts
          ctx2d.fillStyle = '#0F172A';
          ctx2d.fillRect(px + 44, py - 14, 8, 16);
          ctx2d.fillRect(px + podW - 52, py - 14, 8, 16);

          // Carbon-fiber FIA 5-pod housing
          ctx2d.fillStyle = 'rgba(11, 15, 25, 0.95)';
          ctx2d.strokeStyle = isGo ? '#34D399' : (litN >= 5 ? '#EF4444' : 'rgba(148, 163, 184, 0.55)');
          ctx2d.lineWidth = 2.0;
          ctx2d.beginPath();
          ctx2d.roundRect(px, py, podW, podH, 11);
          ctx2d.fill();
          ctx2d.stroke();

          for (let li = 0; li < 5; li++) {
            const cx = px + 34 + li * 49;
            const slotW = 34, slotH = 50;
            ctx2d.fillStyle = '#060911';
            ctx2d.beginPath();
            ctx2d.roundRect(cx - slotW * 0.5, py + 8, slotW, slotH, 6);
            ctx2d.fill();

            const isLitRed = isCd && li < litN;
            // Upper lamp (dark standby or green launch flash) & Lower/Dual main F1 Red Lamps
            for (let row = 0; row < 2; row++) {
              const ly = py + 21 + row * 23;
              if (isLitRed) {
                const grad = ctx2d.createRadialGradient(cx, ly, 2, cx, ly, 16);
                grad.addColorStop(0, '#FFF1F2');
                grad.addColorStop(0.35, '#EF4444');
                grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
                ctx2d.fillStyle = grad;
                ctx2d.beginPath();
                ctx2d.arc(cx, ly, 16, 0, Math.PI * 2);
                ctx2d.fill();
                ctx2d.fillStyle = '#FF2E38';
              } else if (isGo && row === 0) {
                const gGrad = ctx2d.createRadialGradient(cx, ly, 2, cx, ly, 14);
                gGrad.addColorStop(0, '#ECFDF5');
                gGrad.addColorStop(0.4, '#10B981');
                gGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
                ctx2d.fillStyle = gGrad;
                ctx2d.beginPath();
                ctx2d.arc(cx, ly, 14, 0, Math.PI * 2);
                ctx2d.fill();
                ctx2d.fillStyle = '#34D399';
              } else {
                ctx2d.fillStyle = '#231419';
              }
              ctx2d.beginPath();
              ctx2d.arc(cx, ly, 8.2, 0, Math.PI * 2);
              ctx2d.fill();
            }
          }
          ctx2d.restore();
        }
      }

      // Floating Pit Gate Status Tag when Gate Raises for an Entering Car!
      if ((sim.state.pitGateOpen || 0) > 0.35 && !camState.isOverview) {
        const gpt = M4.projectPoint(vpMat, -222.0, 2.8, -196.5, cssWidth, cssHeight);
        if (gpt && gpt.x > 0 && gpt.x < cssWidth && gpt.y > 0 && gpt.y < cssHeight) {
          ctx2d.save();
          ctx2d.translate(gpt.x, gpt.y);
          ctx2d.fillStyle = 'rgba(6, 78, 59, 0.88)';
          ctx2d.strokeStyle = '#34D399';
          ctx2d.lineWidth = 1.4;
          ctx2d.beginPath();
          ctx2d.roundRect(-54, -10, 108, 20, 5);
          ctx2d.fill();
          ctx2d.stroke();
          ctx2d.fillStyle = '#ECFDF5';
          ctx2d.font = '800 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx2d.textAlign = 'center';
          ctx2d.textBaseline = 'middle';
          ctx2d.fillText('🟢 维修区抬杆通行', 0, 0.5);
          ctx2d.restore();
        }
      }

      // 90° Full-Track Satellite Overview Target Locator Reticles (for Bomb & 3+3 Double Item Batches!)
      if (camState.isOverview) {
        const activeLocators = [];
        if (sim.state.globalAlert && sim.state.globalAlert.locators) {
          activeLocators.push(...sim.state.globalAlert.locators);
        } else {
          for (const bm of (sim.bombs || [])) {
            activeLocators.push({ x: bm.x, y: bm.y + 1.0, z: bm.z, label: '💣 头名路障炸弹', color: '#EF4444' });
          }
          const b1 = (sim.trackItems || []).find(it => it.active && it.batch === 1 && Math.abs(it.latOffset) < 0.5);
          const b2 = (sim.trackItems || []).find(it => it.active && it.batch === 2 && Math.abs(it.latOffset) < 0.5);
          if (b1) activeLocators.push({ x: b1.x, y: b1.y + 1.0, z: b1.z, label: '🎁 第一批×3 (前排全宽)', color: '#38BDF8' });
          if (b2) activeLocators.push({ x: b2.x, y: b2.y + 1.0, z: b2.z, label: '🎁 第二批×3 (后排同款)', color: '#34D399' });
        }

        for (const loc of activeLocators) {
          const lpt = M4.projectPoint(vpMat, loc.x, loc.y, loc.z, cssWidth, cssHeight);
          if (!lpt) continue;
          const pulse = 0.5 + 0.5 * Math.sin(sim.state.time * 10.0);
          const rad = 22 + pulse * 8;
          ctx2d.save();
          ctx2d.translate(lpt.x, lpt.y);
          // Pulsing Radar Target Ring + Crosshair Ticks
          ctx2d.strokeStyle = loc.color;
          ctx2d.lineWidth = 2.4;
          ctx2d.beginPath();
          ctx2d.arc(0, 0, rad, 0, Math.PI * 2);
          ctx2d.stroke();
          ctx2d.beginPath();
          ctx2d.moveTo(-rad - 7, 0); ctx2d.lineTo(-rad + 5, 0);
          ctx2d.moveTo(rad - 5, 0);  ctx2d.lineTo(rad + 7, 0);
          ctx2d.moveTo(0, -rad - 7); ctx2d.lineTo(0, -rad + 5);
          ctx2d.moveTo(0, rad - 5);  ctx2d.lineTo(0, rad + 7);
          ctx2d.stroke();

          // Callout Pill above Target Ring
          ctx2d.font = '800 12px "Segoe UI", "Microsoft YaHei", sans-serif';
          const lw = ctx2d.measureText(loc.label).width + 20;
          ctx2d.fillStyle = 'rgba(10, 16, 28, 0.92)';
          ctx2d.strokeStyle = loc.color;
          ctx2d.lineWidth = 1.8;
          ctx2d.beginPath();
          ctx2d.roundRect(-lw * 0.5, -rad - 28, lw, 22, 6);
          ctx2d.fill();
          ctx2d.stroke();
          ctx2d.fillStyle = '#FFFFFF';
          ctx2d.textAlign = 'center';
          ctx2d.textBaseline = 'middle';
          ctx2d.fillText(loc.label, 0, -rad - 17);
          ctx2d.restore();
        }
      }

      // Floating 💣 Leader Bomb Warning Marker in 3D Viewport (when not already labeled by Overview Reticle)!
      if (sim.bombs && !camState.isOverview) {
        for (const bm of sim.bombs) {
          const bpt = M4.projectPoint(vpMat, bm.x, bm.y + 2.15, bm.z, cssWidth, cssHeight);
          if (bpt && bpt.x > 0 && bpt.x < cssWidth && bpt.y > 0 && bpt.y < cssHeight) {
            ctx2d.save();
            ctx2d.translate(bpt.x, bpt.y);
            const pulse = 0.5 + 0.5 * Math.sin(sim.state.time * 12.0);
            ctx2d.fillStyle = `rgba(185, 28, 28, ${(0.82 + pulse * 0.16).toFixed(2)})`;
            ctx2d.strokeStyle = '#FCA5A5';
            ctx2d.lineWidth = 1.5;
            ctx2d.beginPath();
            ctx2d.roundRect(-52, -11, 104, 22, 6);
            ctx2d.fill();
            ctx2d.stroke();
            ctx2d.fillStyle = '#FFFFFF';
            ctx2d.font = '800 11px "Segoe UI", "Microsoft YaHei", sans-serif';
            ctx2d.textAlign = 'center';
            ctx2d.textBaseline = 'middle';
            ctx2d.fillText('💣 高爆路障 · 避障!', 0, 0.5);
            ctx2d.restore();
          }
        }
      }

      for (const car of sim.cars) {
        if (car.hiddenInTest) continue;
        if (camState.hideTagCarId === car.id) continue; // on-board / rear-view cams sit inside this car
        const pt = M4.projectPoint(vpMat, car.x, car.y + 2.05, car.z, cssWidth, cssHeight);
        if (!pt || pt.w < 2.5 || pt.x < -80 || pt.x > cssWidth + 80 || pt.y < -60 || pt.y > cssHeight + 60) continue;

        const isFocus = car.id === focusCarId;
        const inLeftTower = pt.x < 292 && pt.y < 478;
        const inRightHud = pt.x > cssWidth - 310 && (pt.y < 370 || pt.y > cssHeight - 195);
        const inBottomBar = pt.y > cssHeight - 95 && Math.abs(pt.x - cssWidth * 0.5) < 380;
        if (!isFocus && (inLeftTower || inRightHud || inBottomBar)) continue;
        if (camState.isCloseUp && !isFocus && pt.w > 46 && car.pitState !== 'waiting') continue;

        ctx2d.save();
        ctx2d.translate(pt.x, pt.y);

        if (car.pitState === 'waiting' && car.redFlagHold) {
          const bw = 118, bh = 22;
          ctx2d.fillStyle = 'rgba(69, 10, 10, 0.92)';
          ctx2d.strokeStyle = '#EF4444';
          ctx2d.lineWidth = 1.6;
          ctx2d.beginPath();
          ctx2d.roundRect(-bw * 0.5, -34, bw, bh, 6);
          ctx2d.fill();
          ctx2d.stroke();
          ctx2d.fillStyle = '#FFFFFF';
          ctx2d.font = '800 11px "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx2d.textAlign = 'center';
          ctx2d.fillText(`🚩 红旗待命 · P${car.redFlagRank || car.rank}`, 0, -19);
        } else if (car.pitState === 'waiting' && car.pitWaitTotal > 0) {
          const bw = 148, bh = 22;
          ctx2d.fillStyle = 'rgba(12, 18, 28, 0.90)';
          ctx2d.strokeStyle = car.team.primary;
          ctx2d.lineWidth = 1.6;
          ctx2d.beginPath();
          ctx2d.roundRect(-bw * 0.5, -34, bw, bh, 6);
          ctx2d.fill();
          ctx2d.stroke();

          const prog = 1.0 - clamp(car.pitWaitRemaining / car.pitWaitTotal, 0, 1);
          ctx2d.fillStyle = car.team.primary;
          ctx2d.beginPath();
          ctx2d.roundRect(-bw * 0.5 + 3, -31, (bw - 6) * prog, bh - 6, 4);
          ctx2d.fill();

          ctx2d.fillStyle = '#FFFFFF';
          ctx2d.font = '700 11px "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx2d.textAlign = 'center';
          const pitTxt = car.redFlagRelease > 0
            ? `🚦 红旗放行倒计时 ${car.pitWaitRemaining.toFixed(1)}s`
            : (car.pitWaitTotal > 6.6
              ? `🔧 换${car.tireCompound === 'wet' ? '雨胎' : '干胎'}+修车 ${car.pitWaitRemaining.toFixed(1)}s`
              : `⚡ 极速换${car.tireCompound === 'wet' ? '雨胎' : '干胎'} ${car.pitWaitRemaining.toFixed(1)}s`);
          ctx2d.fillText(pitTxt, 0, -19);
        }

        const isTagFinGhost = !!(car.finished && (!car.finishTime || (sim.state.time - car.finishTime) >= 2.0));
        const tireTag = car.tireCompound === 'wet' ? '🔵' : '';
        const label = car.isSpectatorCar
          ? `🍿 候考围观 · ${car.team.short}`
          : (car.isPaceDrone
            ? `⚖️ 千问靶车 #Q${car.paceDroneSlot || 1}`
            : (isTagFinGhost
              ? `🏁 已完赛 · P${car.rank} #${car.num}`
              : `P${car.rank}  #${car.num} ${car.team.short} ${tireTag}${car.skillMeta.icon}`));
        const badgeStroke = isTagFinGhost ? 'rgba(148,163,184,0.35)' : (car.isPaceDrone ? '#F8FAFC' : ((isFocus || car.isSpectatorCar) ? car.team.primary : 'rgba(255,255,255,0.22)'));
        const badgeStripe = isTagFinGhost ? '#64748B' : (car.isPaceDrone ? '#FFFFFF' : car.team.primary);
        ctx2d.font = (isFocus && !isTagFinGhost) ? '700 11.5px "Segoe UI", "Microsoft YaHei", sans-serif' : '600 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
        const tw = ctx2d.measureText(label).width + 18;
        const th = (isFocus && !isTagFinGhost) ? 22 : 19;

        if (isTagFinGhost) ctx2d.globalAlpha = 0.58;
        ctx2d.fillStyle = (isFocus && !isTagFinGhost) ? 'rgba(15, 23, 42, 0.88)' : 'rgba(15, 23, 42, 0.72)';
        ctx2d.strokeStyle = badgeStroke;
        ctx2d.lineWidth = ((isFocus && !isTagFinGhost) || car.isPaceDrone) ? 1.6 : 1.0;
        ctx2d.beginPath();
        ctx2d.roundRect(-tw * 0.5, -th * 0.5, tw, th, 5);
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.fillStyle = badgeStripe;
        ctx2d.fillRect(-tw * 0.5 + 2, -th * 0.5 + 3, 3.5, th - 6);

        ctx2d.fillStyle = isTagFinGhost ? '#CBD5E1' : '#F8FAFC';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(label, 2, 0.5);

        const slickInRain = sim.state.trackWetness > 0.45 && car.tireCompound === 'slick';
        const wetOnDry = sim.state.trackWetness < 0.08 && sim.state.weather === 'sunny' && car.tireCompound === 'wet';
        const badlyDamaged = car.carHealth < 35 && car.pitState === 'none';
        if (!isTagFinGhost && (car.onFire || car.overdriveTimer > 0 || car.miniTurboTimer > 0 || badlyDamaged || car.tireHealth < 28 || slickInRain || wetOnDry)) {
          let warnTxt = '';
          let warnCol = '#F59E0B';
          if (car.onFire) { warnTxt = '🔥 起火!'; warnCol = '#EF4444'; }
          else if (car.overdriveTimer > 0) { warnTxt = '🔥 超载狂暴!'; warnCol = '#F472B6'; }
          else if (car.miniTurboTimer > 0) { warnTxt = '💜 漂移小喷!'; warnCol = '#C084FC'; }
          else if (badlyDamaged) { warnTxt = `🔧 车损严重 ${Math.round(car.carHealth)}%`; warnCol = '#F87171'; }
          else if (car.tireHealth < 28) { warnTxt = '⚠️ 轮胎磨损!'; warnCol = '#F59E0B'; }
          else if (slickInRain) { warnTxt = '💧 干胎推头水滑!'; warnCol = '#38BDF8'; }
          else if (wetOnDry) { warnTxt = '🌡️ 雨胎干地过热!'; warnCol = '#FB923C'; }
          ctx2d.fillStyle = warnCol;
          ctx2d.font = '800 10px "Microsoft YaHei", sans-serif';
          ctx2d.fillText(warnTxt, 0, -th * 0.5 - 8);
        }
        ctx2d.restore();
      }

      const isExportHiRes = cssWidth >= 1700;
      const isCompactMobile = !isExportHiRes && (cssWidth < 960 || cssHeight < 520 || document.body.classList.contains('is-touch-ui'));
      const isMapExpanded = !isExportHiRes && !!window.__kisaMinimapExpanded;
      const mapW = isExportHiRes
        ? 440
        : (isMapExpanded
          ? Math.min(350, Math.round(cssWidth * 0.54))
          : (isCompactMobile ? 128 : 344));
      const mapH = isExportHiRes
        ? 300
        : (isMapExpanded
          ? Math.min(238, Math.round(cssHeight * 0.64))
          : (isCompactMobile ? 82 : 236));
      const mapScale = isExportHiRes ? 1.48 : (isMapExpanded ? 0.95 : (isCompactMobile ? 0.48 : 1.15));
      const mx = cssWidth - mapW - (isExportHiRes ? 24 : (isCompactMobile ? 8 : 18));
      const my = isExportHiRes ? 20 : (isCompactMobile ? 36 : 16);
      window.__kisaMinimapRect = { x: mx, y: my, w: mapW, h: mapH };

      ctx2d.save();
      ctx2d.fillStyle = isMapExpanded ? 'rgba(9, 14, 26, 0.92)' : (isCompactMobile ? 'rgba(10, 16, 28, 0.72)' : 'rgba(13, 20, 33, 0.84)');
      ctx2d.strokeStyle = isMapExpanded ? 'rgba(56, 189, 248, 0.78)' : 'rgba(148, 197, 255, 0.34)';
      ctx2d.lineWidth = isExportHiRes ? 2.0 : (isMapExpanded ? 1.8 : (isCompactMobile ? 1.0 : 1.4));
      ctx2d.beginPath();
      ctx2d.roundRect(mx, my, mapW, mapH, isExportHiRes ? 16 : (isMapExpanded ? 13 : (isCompactMobile ? 9 : 14)));
      ctx2d.fill();
      ctx2d.stroke();

      if (!isCompactMobile || isMapExpanded) {
        ctx2d.fillStyle = 'rgba(241, 245, 249, 0.95)';
        ctx2d.font = `800 ${isExportHiRes ? 20 : (isMapExpanded ? 12.5 : 14.5)}px "Microsoft YaHei", sans-serif`;
        ctx2d.fillText(
          track.isTestTrack ? '🧪 测试赛道 720m 三关+双靶' : (isMapExpanded ? '赛道全图 · 点外侧收起' : '赛道全图 · S1/S2/S3'),
          mx + (isExportHiRes ? 20 : 12),
          my + (isExportHiRes ? 30 : (isMapExpanded ? 20 : 23))
        );
      } else {
        // Subtle corner expand glyph on compact mobile minimap
        ctx2d.fillStyle = 'rgba(56, 189, 248, 0.82)';
        ctx2d.font = '800 10px "Segoe UI", sans-serif';
        ctx2d.fillText('⤢', mx + mapW - 14, my + 12);
      }

      const showMapHeader = !isCompactMobile || isMapExpanded;
      const padX = isExportHiRes ? 32 : (showMapHeader ? 20 : 10);
      const padTop = isExportHiRes ? 56 : (showMapHeader ? 34 : 10);
      const padYTotal = isExportHiRes ? 78 : (showMapHeader ? 46 : 20);
      const toMapX = x => track.isTestTrack
        ? mx + padX + ((x + 410) / 765) * (mapW - padX * 2)
        : mx + padX + ((x + 415) / 780) * (mapW - padX * 2);
      const toMapY = z => track.isTestTrack
        ? my + (showMapHeader ? (isExportHiRes ? 64 : 40) : 14) + ((z + 95) / 165) * (mapH - (showMapHeader ? (isExportHiRes ? 92 : 54) : 24))
        : my + padTop + ((z + 245) / 555) * (mapH - padYTotal);

      ctx2d.lineWidth = isExportHiRes ? 8.2 : (isMapExpanded ? 5.0 : (isCompactMobile ? 3.2 : 6.0));
      ctx2d.lineCap = 'round';
      const sectorCols = ['#94A3B8', '#CBD5E1', '#D97706'];
      for (let sec = 1; sec <= 3; sec++) {
        ctx2d.strokeStyle = sectorCols[sec - 1];
        ctx2d.beginPath();
        let started = false;
        for (let i = 0; i < track.samples.length; i += 3) {
          const sp = track.samples[i];
          if (track.isTestTrack && sp.s > 735) break;
          if (sp.sector !== sec) { started = false; continue; }
          const px = toMapX(sp.x), py = toMapY(sp.z);
          if (!started) { ctx2d.moveTo(px, py); started = true; }
          else ctx2d.lineTo(px, py);
        }
        ctx2d.stroke();
      }

      if (!track.isTestTrack && track.pitWaypoints.length > 0) {
        ctx2d.strokeStyle = '#38BDF8';
        ctx2d.lineWidth = isExportHiRes ? 4.0 : 2.8;
        ctx2d.beginPath();
        track.pitWaypoints.forEach((wp, idx) => {
          const px = toMapX(wp.x), py = toMapY(wp.z);
          if (idx === 0) ctx2d.moveTo(px, py); else ctx2d.lineTo(px, py);
        });
        ctx2d.stroke();
      } else if (track.isTestTrack) {
        const s0 = track.samples[0];
        const sF = track.sampleAtS(track.testFinishS || 720);
        ctx2d.fillStyle = '#34D399';
        ctx2d.font = `800 ${isExportHiRes ? 16.5 : 12}px "Microsoft YaHei", sans-serif`;
        ctx2d.fillText('起点', toMapX(s0.x) - 10, toMapY(s0.z) - (isExportHiRes ? 18 : 13));
        ctx2d.fillStyle = '#FBBF24';
        ctx2d.fillText('🏁720m', toMapX(sF.x) - (isExportHiRes ? 42 : 28), toMapY(sF.z) - (isExportHiRes ? 18 : 13));
      }

      // Minimap Roadblock Obstacles, Sparse Supply Crystals & Active Leader Bomb!
      if (sim.obstacles) {
        ctx2d.fillStyle = '#FB923C';
        for (const ob of sim.obstacles) {
          if (ob.state === 'cooldown') continue;
          ctx2d.beginPath();
          ctx2d.arc(toMapX(ob.x), toMapY(ob.z), 3.3 * mapScale, 0, Math.PI * 2);
          ctx2d.fill();
        }
      }
      if (sim.trackItems) {
        const isz = 6.6 * mapScale;
        for (const it of sim.trackItems) {
          if (!it.active) continue;
          ctx2d.fillStyle = it.type === 'overdrive' ? '#EC4899' : (it.type === 'pulse_armor' ? '#FACC15' : (it.type === 'charge' ? '#38BDF8' : '#34D399'));
          ctx2d.fillRect(toMapX(it.x) - isz * 0.5, toMapY(it.z) - isz * 0.5, isz, isz);
        }
      }
      if (sim.bombs) {
        for (const bm of sim.bombs) {
          const bx = toMapX(bm.x), by = toMapY(bm.z);
          ctx2d.beginPath();
          ctx2d.arc(bx, by, (7.6 + Math.sin(sim.state.time * 12) * 1.8) * mapScale, 0, Math.PI * 2);
          ctx2d.fillStyle = 'rgba(239, 68, 68, 0.48)';
          ctx2d.fill();
          ctx2d.beginPath();
          ctx2d.arc(bx, by, 4.6 * mapScale, 0, Math.PI * 2);
          ctx2d.fillStyle = '#EF4444';
          ctx2d.fill();
        }
      }

      for (const car of sim.cars) {
        if (car.hiddenInTest) continue;
        const px = toMapX(car.x), py = toMapY(car.z);
        const isFocus = car.id === focusCarId;
        ctx2d.beginPath();
        ctx2d.arc(px, py, (isFocus ? 7.0 : 4.8) * mapScale, 0, Math.PI * 2);
        ctx2d.fillStyle = car.team.primary;
        ctx2d.fill();
        ctx2d.lineWidth = (isFocus ? 2.6 : 1.3) * mapScale;
        ctx2d.strokeStyle = isFocus ? '#FFFFFF' : '#0F172A';
        ctx2d.stroke();
      }
      ctx2d.restore();
      ctx2d.restore();
    }

    function render(camState, pixelMode, focusCarId, exportRes) {
      if (contextLost || gl.isContextLost()) return;
      const isExp = !!exportRes;
      const dpr = isExp ? 1 : (isMobileDevice ? Math.min(window.devicePixelRatio || 1, 1.0) : (isLowGfx ? 1 : Math.min(window.devicePixelRatio || 1, 2)));
      const cssW = isExp ? exportRes.w : (canvas3d.clientWidth || window.innerWidth);
      const cssH = isExp ? exportRes.h : (canvas3d.clientHeight || window.innerHeight);
      const w = Math.max(2, Math.floor(cssW * dpr));
      const h = Math.max(2, Math.floor(cssH * dpr));

      if (canvas3d.width !== w || canvas3d.height !== h) {
        canvas3d.width = w;
        canvas3d.height = h;
      }
      ensureFramebuffers(w, h, isExp ? 2 : (isMobileDevice ? 0 : (isLowGfx ? 2 : 4)));

      // PASS 1: Forward-Biased 4096x4096 Shadow Frustum (expands to cover full circuit during 90° Overview Cam!)
      const shadowSpan = camState.isOverview ? 450.0 : (camState.isCloseUp ? 92.0 : 128.0);
      let lookX = camState.target[0] - camState.eye[0];
      let lookZ = camState.target[2] - camState.eye[2];
      const lookLen = Math.hypot(lookX, lookZ) || 1;
      lookX /= lookLen; lookZ /= lookLen;
      const fwdShift = camState.isOverview ? 0.0 : (camState.isCloseUp ? 32.0 : 10.0);

      const snap = (shadowSpan * 2) / SHADOW_RES;
      const focusSnapX = Math.round((camState.target[0] + lookX * fwdShift) / snap) * snap;
      const focusSnapZ = Math.round((camState.target[2] + lookZ * fwdShift) / snap) * snap;

      const lightDist = camState.isOverview ? 420 : 165;
      const lightEye = [
        focusSnapX + sunDir[0] * lightDist,
        camState.target[1] + sunDir[1] * lightDist,
        focusSnapZ + sunDir[2] * lightDist
      ];
      const lightView = M4.lookAt(lightEye, [focusSnapX, camState.target[1], focusSnapZ], [0, 1, 0]);
      const lightProj = M4.ortho(-shadowSpan, shadowSpan, -shadowSpan, shadowSpan, 10, camState.isOverview ? 950 : 340);
      const lightVP = M4.multiply(lightProj, lightView);

      if (shadowOk) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
        gl.viewport(0, 0, SHADOW_RES, SHADOW_RES);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.clear(gl.DEPTH_BUFFER_BIT);

        gl.useProgram(shadowProg);
        gl.uniformMatrix4fv(uShadow.uLightVP, false, lightVP);
        drawMesh(staticWorld.props, identityMat, uShadow);
        drawMesh(staticWorld.glossyProps, identityMat, uShadow);
        renderDynamicActors(uShadow, true);
      }

      // PASS 2: Main 4x MSAA Stylized Scene Pass
      // Near plane can be pulled in for on-board cameras that sit right on the car body
      const projMat = M4.perspective(camState.fovRad, w / h, camState.near || 1.5, 1650.0);
      const viewMat = M4.lookAt(camState.eye, camState.target, [0, 1, 0]);
      const vpMat = M4.multiply(projMat, viewMat);

      const wetAmt = clamp(sim.state.trackWetness || 0, 0, 1);
      const testStormCam = track.isTestTrack
        ? clamp(Math.min((camState.target[0] - (-105)) / 45.0, (185 - camState.target[0]) / 45.0), 0, 1)
        : 0.0;
      const rainShaderAmt = clamp(
        track.isTestTrack
          ? testStormCam * 0.92
          : (sim.state.weather === 'rain' ? Math.max(0.86, sim.state.rainIntensity || 0) : (sim.state.weather === 'rain_warn' ? 0.38 : (sim.state.rainIntensity || 0) * 0.70)),
        0, 1
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, directBackbuffer ? null : (msaaFbo || resolveFbo));
      gl.viewport(0, 0, w, h);
      gl.clearColor(0.28 - 0.20 * rainShaderAmt, 0.52 - 0.41 * rainShaderAmt, 0.86 - 0.68 * rainShaderAmt, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Draw Sky Gradient + Solar Halo / Storm Overcast + Distant Misty Alpine Horizon Silhouette!
      let camRx = 1, camRy = 0, camRz = 0;
      {
        let fx = camState.target[0] - camState.eye[0];
        let fy = camState.target[1] - camState.eye[1];
        let fz = camState.target[2] - camState.eye[2];
        const fl = Math.hypot(fx, fy, fz) || 1;
        fx /= fl; fy /= fl; fz /= fl;
        let rx = -fz, ry = 0, rz = fx;
        const rl = Math.hypot(rx, ry, rz) || 1;
        rx /= rl; ry /= rl; rz /= rl;
        camRx = rx; camRy = ry; camRz = rz;
        const ux = ry * fz - rz * fy;
        const uy = rz * fx - rx * fz;
        const uz = rx * fy - ry * fx;

        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.useProgram(skyProg);
        gl.uniform3f(uSky.uCamFwd, fx, fy, fz);
        gl.uniform3f(uSky.uCamRight, rx, ry, rz);
        gl.uniform3f(uSky.uCamUp, ux, uy, uz);
        gl.uniform1f(uSky.uTanHalfFov, Math.tan(camState.fovRad * 0.5));
        gl.uniform1f(uSky.uAspect, w / h);
        gl.uniform3fv(uSky.uSunDir, sunDir);
        gl.uniform1f(uSky.uRain, rainShaderAmt);
        gl.uniform1f(uSky.uTime, sim.state.time);
        gl.bindVertexArray(emptyFullscreenVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);
      }

      // Pack up to 8 nearest active cars with headlights or brake lights for real per-pixel shader spotlights & 3D raindrop scattering!
      const baseWeatherLamp = clamp(
        Math.max(sim.state.weather === 'rain_warn' ? 0.78 : (sim.state.weather === 'rain' ? 0.96 : 0.0), (sim.state.rainIntensity || 0) * 1.30),
        0.0,
        1.0
      );
      const lightCands = [];
      for (const car of sim.cars) {
        if (car.hiddenInTest || car.isSpectatorCar) continue;
        const headAmt = getCarLampFactor(car, baseWeatherLamp);
        const isBrk = (car.brake > 0.10) || !!car.isHandbraking;
        const rearAmt = isBrk ? 1.0 : (headAmt > 0.05 ? headAmt * 0.45 : 0.0);
        if (headAmt > 0.03 || rearAmt > 0.08) {
          const dx = car.x - camState.target[0];
          const dz = car.z - camState.target[2];
          lightCands.push({ car, headAmt, rearAmt, d2: dx * dx + dz * dz });
        }
      }
      if (lightCands.length > 8) {
        lightCands.sort((a, b) => a.d2 - b.d2);
      }
      const activeLightCount = Math.min(8, lightCands.length);
      for (let i = 0; i < activeLightCount; i++) {
        const c = lightCands[i].car;
        const spinAdd = c.bananaSpinTimer > 0 ? c.bananaSpinPhase : 0;
        const hdg = c.heading + spinAdd;
        carLightPosUniform[i * 4]     = c.x;
        carLightPosUniform[i * 4 + 1] = c.y + 0.56;
        carLightPosUniform[i * 4 + 2] = c.z;
        carLightPosUniform[i * 4 + 3] = 1.0;
        carLightDirUniform[i * 4]     = lightCands[i].headAmt;
        carLightDirUniform[i * 4 + 1] = lightCands[i].rearAmt;
        carLightDirUniform[i * 4 + 2] = Math.cos(hdg);
        carLightDirUniform[i * 4 + 3] = Math.sin(hdg);
      }

      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      gl.useProgram(sceneProg);
      gl.uniformMatrix4fv(uScene.uVP, false, vpMat);
      gl.uniformMatrix4fv(uScene.uLightVP, false, lightVP);
      gl.uniform3fv(uScene.uCamPos, camState.eye);
      gl.uniform3fv(uScene.uSunDir, sunDir);
      gl.uniform1f(uScene.uTime, sim.state.time);
      gl.uniform1f(uScene.uRain, rainShaderAmt);
      gl.uniform1i(uScene.uIsCar, 0);
      gl.uniform1f(uScene.uGhostFade, 1.0);
      gl.uniform1i(uScene.uCarLightCount, activeLightCount);
      if (activeLightCount > 0) {
        gl.uniform4fv(uScene.uCarLightPos, carLightPosUniform);
        gl.uniform4fv(uScene.uCarLightDir, carLightDirUniform);
      }
      if (track.isTestTrack) {
        gl.uniform4f(uScene.uWetZone, -58.0, 165.0, -10.0, 0.94);
      } else {
        gl.uniform4f(uScene.uWetZone, 0.0, 0.0, 0.0, 0.0);
      }

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadowOk ? shadowDepthTex : solidWhiteTex);
      gl.uniform1i(uScene.uShadowMap, 1);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, signTex);
      gl.uniform1i(uScene.uTex, 0);

      // Velvety matte terrain, matte GLB foliage/buildings/rocks, and crisp specular GLB glass!
      drawMesh(staticWorld.terrain, identityMat, uScene, [1, 1, 1, 1], 0, 0.92 - wetAmt * 0.16);
      drawMesh(staticWorld.water, identityMat, uScene, [1, 1, 1, 1], 0.05, 0.08, 1);
      gl.disable(gl.CULL_FACE);
      drawMesh(staticWorld.props, identityMat, uScene, [1, 1, 1, 1], 0, 0.86 - wetAmt * 0.22);
      drawMesh(staticWorld.glossyProps, identityMat, uScene, [1, 1, 1, 1], 0, 0.14);

      // Track Ribbon: Darkens & becomes Mirror-Glossy (uRoughness 0.78 -> 0.16) when wet!
      gl.enable(gl.CULL_FACE);
      gl.bindTexture(gl.TEXTURE_2D, trackTex);
      const roadTint = [1.0 - 0.22 * wetAmt, 1.0 - 0.20 * wetAmt, 1.0 - 0.14 * wetAmt, 1.0];
      drawMesh(staticWorld.road, identityMat, uScene, roadTint, 0, 0.78 - 0.62 * wetAmt);

      // Cars, Bombs, Supply Crystals & VFX
      gl.bindTexture(gl.TEXTURE_2D, signTex);
      gl.disable(gl.CULL_FACE);
      renderDynamicActors(uScene, false, camState);
      renderSkidmarksAndParticles(uScene, camState);

      // Single-Draw-Call 3D Volumetric Raindrops (lit dynamically by real car headlights & crimson brake lights!)
      const globalRainInt = sim.state.rainIntensity || 0;
      const inTestSprinklerView = track.isTestTrack && camState.target[0] > -155 && camState.target[0] < 245;
      if (globalRainInt > 0.04 || inTestSprinklerView) {
        let rCx, rCy, rCz, rSx, rSy, rSz, rDens;
        if (globalRainInt > 0.04) {
          rCx = camState.target[0];
          rCy = camState.target[1] + 5.5;
          rCz = camState.target[2];
          rSx = camState.isOverview ? 240.0 : 52.0;
          rSy = camState.isOverview ? 46.0  : 20.0;
          rSz = camState.isOverview ? 240.0 : 52.0;
          rDens = clamp(globalRainInt * 1.15, 0.18, 1.0);
        } else {
          // Proving Ground Stage 2 Artificial Storm Sprinkler Curtain!
          rCx = clamp(camState.target[0], -36.0, 152.0);
          rCy = 5.6;
          rCz = clamp(camState.target[2], -36.0, 14.0);
          rSx = 74.0;
          rSy = 18.0;
          rSz = 58.0;
          rDens = 0.90;
        }
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);
        gl.useProgram(rainProg);
        gl.uniformMatrix4fv(uRain.uVP, false, vpMat);
        gl.uniform3f(uRain.uCamRight, camRx, camRy, camRz);
        gl.uniform3f(uRain.uRainBoxCenter, rCx, rCy, rCz);
        gl.uniform3f(uRain.uRainBoxSpan, rSx, rSy, rSz);
        gl.uniform1f(uRain.uTime, sim.state.time);
        gl.uniform1f(uRain.uRainDensity, rDens);
        gl.uniform1i(uRain.uCarLightCount, activeLightCount);
        if (activeLightCount > 0) {
          gl.uniform4fv(uRain.uCarLightPos, carLightPosUniform);
          gl.uniform4fv(uRain.uCarLightDir, carLightDirUniform);
        }
        gl.bindVertexArray(rainVao);
        const drawDrops = Math.max(400, Math.floor(RAIN_DROP_COUNT * rDens));
        gl.drawArrays(gl.TRIANGLES, 0, drawDrops * 6);
        gl.bindVertexArray(null);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      if (!directBackbuffer) {
        if (msaaFbo) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFbo);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolveFbo);
          gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        }

        // PASS 3: ACES Filmic + Soft Bloom + Tilt-Shift + Optional 2.5D Pixel Mode
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(postProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, resolveTex);
        gl.uniform1i(uPost.uSceneTex, 0);
        gl.uniform2f(uPost.uResolution, w, h);
        gl.uniform1f(uPost.uTiltShift, 0.0);
        gl.uniform1i(uPost.uPixelMode, pixelMode ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      const hudW = exportRes ? 1920 : cssW;
      const hudH = exportRes ? 1080 : cssH;
      const hudDpr = exportRes ? (exportRes.w / 1920) : undefined;
      render2DOverlay(vpMat, camState, hudW, hudH, focusCarId, hudDpr);
    }

    return { render };
  }

  return { createRenderer };
})();
