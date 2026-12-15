// KISA Racing — Lightweight Standalone WebGL2 3D Car Showroom (zero dependencies)
// Loads assets/cars_processed/kisa_cars_v1.{json,bin} once and renders the 6 bespoke 3D car models
// on a glowing motorsport turntable for both the Start Screen and the 3D Garage Editor.
window.KISAGarage3D = (function () {
  'use strict';

  const MODEL_KEYS = ['claude', 'deepseek', 'gpt', 'gemini', 'grok', 'doubao'];
  const MODEL_DEFAULT_COLORS = {
    claude: '#F27D42',
    deepseek: '#2563EB',
    gpt: '#10B981',
    gemini: '#8B5CF6',
    grok: '#EF4444',
    doubao: '#06B6D4'
  };

  function hexToRgb(hex) {
    const s = String(hex || '#38BDF8').replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s, 16);
    if (Number.isNaN(n)) return [0.22, 0.74, 0.97];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // Minimal 4x4 column-major matrix math
  function mat4Identity() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad * 0.5);
    const nf = 1.0 / (near - far);
    const out = new Float32Array(16);
    out[0] = f / Math.max(0.1, aspect);
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }
  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    let xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }
  function mat4TRS(tx, ty, tz, rotY, sx, sy, sz) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return new Float32Array([
      c * sx, 0, -s * sx, 0,
      0, sy, 0, 0,
      s * sz, 0, c * sz, 0,
      tx, ty, tz, 1
    ]);
  }

  // Build the 6-band Season 1 bespoke livery atlas (matching renderer3d.js UV bands 0..5)
  function createLiveryAtlas(gl) {
    const S = 1024;
    const cv = document.createElement('canvas');
    cv.width = S;
    cv.height = S;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, S, S);
    const bh = Math.round(S * 0.10);

    // 0: Claude (Shelby GT500)
    {
      const y0 = 0 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#F27D42'; ctx.fillRect(0, y0, S, bh);
      const sw = bh * 0.068, gap = bh * 0.022;
      ctx.fillStyle = '#FFF7ED';
      ctx.fillRect(0, mid - gap - sw, S, sw);
      ctx.fillRect(0, mid + gap, S, sw);
    }
    // 1: DeepSeek (Camaro ZL1 1LE)
    {
      const y0 = 1 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#2563EB'; ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#1C2028'; ctx.fillRect(S * 0.57, mid - bh * 0.19, S * 0.36, bh * 0.38);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(S * 0.10, mid - bh * 0.225, S * 0.85, bh * 0.035);
      ctx.fillRect(S * 0.10, mid + bh * 0.190, S * 0.85, bh * 0.035);
    }
    // 2: GPT (F1 W13)
    {
      const y0 = 2 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#10B981'; ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(S * 0.55, mid - bh * 0.10, S * 0.45, bh * 0.20);
      ctx.fillRect(S * 0.15, mid - bh * 0.055, S * 0.42, bh * 0.11);
    }
    // 3: Gemini (Hellcat)
    {
      const y0 = 3 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#7C3AED'; ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#18181E'; ctx.fillRect(S * 0.56, mid - bh * 0.20, S * 0.39, bh * 0.40);
      ctx.fillStyle = '#E879F9';
      ctx.fillRect(S * 0.06, mid - bh * 0.058, S * 0.50, bh * 0.040);
      ctx.fillRect(S * 0.56, mid - bh * 0.235, S * 0.39, bh * 0.035);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(S * 0.06, mid + bh * 0.018, S * 0.50, bh * 0.040);
      ctx.fillRect(S * 0.56, mid + bh * 0.200, S * 0.39, bh * 0.035);
    }
    // 4: Grok (Cybertruck brushed stainless steel)
    {
      const y0 = 4 * bh;
      ctx.fillStyle = '#C7D0D9'; ctx.fillRect(0, y0, S, bh);
      for (let i = 0; i < 200; i++) {
        ctx.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(30,41,59,0.05)';
        ctx.fillRect(0, y0 + (i / 200) * bh, S, 1.2);
      }
    }
    // 5: Doubao (GR Yaris WRC)
    {
      const y0 = 5 * bh, mid = y0 + bh * 0.5;
      ctx.fillStyle = '#06B6D4'; ctx.fillRect(0, y0, S, bh);
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(S * 0.50, y0); ctx.lineTo(S, y0); ctx.lineTo(S, y0 + bh);
      ctx.lineTo(S * 0.50, y0 + bh); ctx.lineTo(S * 0.62, mid); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(S * 0.44, y0); ctx.lineTo(S * 0.51, y0); ctx.lineTo(S * 0.63, mid);
      ctx.lineTo(S * 0.51, y0 + bh); ctx.lineTo(S * 0.44, y0 + bh); ctx.lineTo(S * 0.56, mid); ctx.closePath(); ctx.fill();
    }

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  function createSolidWhiteTex(gl) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  }

  function compileProgram(gl, vsSrc, fsSrc) {
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh));
      }
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p));
    }
    return p;
  }

  function createShowroom(canvas, opts) {
    opts = opts || {};
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
    if (!gl) {
      setTimeout(() => {
        if (typeof opts.onError === 'function') opts.onError('浏览器暂不支持 WebGL2');
      }, 60);
      return {
        ready: false,
        isReady: () => false,
        retryLoad: () => {},
        bindDragElement: () => {},
        setCar: () => {},
        setMode: () => {},
        destroy: () => {}
      };
    }

    const vsCar = `#version 300 es
      layout(location=0) in vec3 aPos;
      layout(location=1) in vec3 aNorm;
      layout(location=2) in vec2 aUv;
      layout(location=3) in vec3 aCol;
      uniform mat4 uVP;
      uniform mat4 uModel;
      out vec3 vWorldPos;
      out vec3 vNorm;
      out vec2 vUv;
      out vec3 vCol;
      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        vWorldPos = wp.xyz;
        vNorm = normalize(mat3(uModel) * aNorm);
        vUv = aUv;
        vCol = aCol;
        gl_Position = uVP * wp;
      }
    `;

    const fsCar = `#version 300 es
      precision highp float;
      in vec3 vWorldPos;
      in vec3 vNorm;
      in vec2 vUv;
      in vec3 vCol;
      uniform sampler2D uTex;
      uniform vec3 uEye;
      uniform vec4 uTint;
      uniform float uRough;
      uniform float uEmissive;
      uniform vec3 uAccent;
      out vec4 fragColor;
      void main() {
        vec3 N = normalize(vNorm);
        vec3 V = normalize(uEye - vWorldPos);
        vec3 texC = texture(uTex, vUv).rgb;
        vec3 base = texC * vCol * uTint.rgb;

        // High-contrast motorsport studio lighting: crisp overhead softbox key, cool cyan rim, deep obsidian shadows
        vec3 L1 = normalize(vec3(2.8, 7.5, 3.6));
        vec3 L2 = normalize(vec3(-5.2, 2.6, -4.0));
        vec3 L3 = normalize(vec3(0.2, 1.2, -5.5));

        float ndl1 = max(dot(N, L1), 0.0);
        float ndl2 = max(dot(N, L2), 0.0);
        float ndl3 = max(dot(N, L3), 0.0);

        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);
        float rough = clamp(uRough, 0.04, 0.98);
        float shininess = mix(140.0, 14.0, rough);
        float spec1 = pow(max(dot(N, H1), 0.0001), shininess) * mix(1.45, 0.12, rough);
        float spec2 = pow(max(dot(N, H2), 0.0001), shininess * 0.55) * mix(0.75, 0.06, rough);
        // Clearcoat overhead strip reflection across car roof & hood
        vec3 R = reflect(-V, N);
        float softbox = smoothstep(0.68, 0.96, R.y) * smoothstep(0.45, 0.0, abs(R.z)) * mix(0.62, 0.02, rough);
        float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 4.2) * mix(0.68, 0.04, rough);

        // Linearize base color so paint stays rich & saturated and matte tires stay true dark rubber
        vec3 linBase = pow(max(base, 0.0001), vec3(1.55));
        vec3 ambEnv = mix(vec3(0.03, 0.04, 0.06), vec3(0.16, 0.20, 0.27), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
        vec3 lit = linBase * (ambEnv + vec3(1.15, 1.12, 1.06) * ndl1 * 1.05 + vec3(0.38, 0.68, 1.0) * ndl2 * 0.36 + uAccent * ndl3 * 0.24);
        lit += vec3(1.0, 0.98, 0.94) * (spec1 + softbox) + vec3(0.48, 0.80, 1.0) * spec2 + mix(vec3(0.72, 0.88, 1.0), uAccent, 0.55) * fresnel;
        lit += base * uEmissive;

        // Filmic ACES-like curve preserving deep blacks and crisp specular highlights
        vec3 mapped = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
        fragColor = vec4(pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2)), uTint.a);
      }
    `;

    const vsFloor = `#version 300 es
      layout(location=0) in vec3 aPos;
      uniform mat4 uVP;
      out vec3 vPos;
      void main() {
        vPos = aPos;
        gl_Position = uVP * vec4(aPos, 1.0);
      }
    `;

    const fsFloor = `#version 300 es
      precision highp float;
      in vec3 vPos;
      uniform vec3 uAccent;
      uniform float uTime;
      out vec4 fragColor;
      void main() {
        float r = length(vPos.xz);
        if (r > 13.0) discard;
        // Dark polished showroom floor + glowing neon turntable ring + subtle radial grid
        float disk = smoothstep(3.45, 3.35, r);
        float ring1 = exp(-pow((r - 3.32) * 18.0, 2.0));
        float ring2 = exp(-pow((r - 2.68) * 28.0, 2.0)) * 0.45;
        float carShadow = exp(-dot(vPos.xz / vec2(2.35, 1.15), vPos.xz / vec2(2.35, 1.15)) * 1.45) * 0.72;
        float grid = (smoothstep(0.96, 1.0, abs(sin(vPos.x * 2.5))) + smoothstep(0.96, 1.0, abs(sin(vPos.z * 2.5)))) * 0.06 * smoothstep(10.0, 3.2, r);
        float sweep = 0.75 + 0.25 * sin(atan(vPos.z, vPos.x) * 2.0 - uTime * 1.8);

        vec3 col = mix(vec3(0.03, 0.05, 0.09), vec3(0.06, 0.09, 0.14), disk);
        col *= (1.0 - carShadow);
        col += uAccent * (ring1 * (0.95 * sweep) + ring2 * 0.55) + vec3(0.35, 0.65, 0.95) * grid;
        float alpha = smoothstep(12.5, 4.2, r);
        fragColor = vec4(col, alpha);
      }
    `;

    const carProg = compileProgram(gl, vsCar, fsCar);
    const floorProg = compileProgram(gl, vsFloor, fsFloor);
    const liveryTex = createLiveryAtlas(gl);
    const whiteTex = createSolidWhiteTex(gl);

    const carLoc = {
      uVP: gl.getUniformLocation(carProg, 'uVP'),
      uModel: gl.getUniformLocation(carProg, 'uModel'),
      uTex: gl.getUniformLocation(carProg, 'uTex'),
      uEye: gl.getUniformLocation(carProg, 'uEye'),
      uTint: gl.getUniformLocation(carProg, 'uTint'),
      uRough: gl.getUniformLocation(carProg, 'uRough'),
      uEmissive: gl.getUniformLocation(carProg, 'uEmissive'),
      uAccent: gl.getUniformLocation(carProg, 'uAccent')
    };
    const floorLoc = {
      uVP: gl.getUniformLocation(floorProg, 'uVP'),
      uAccent: gl.getUniformLocation(floorProg, 'uAccent'),
      uTime: gl.getUniformLocation(floorProg, 'uTime')
    };

    // Floor quad (-13..13)
    const floorVao = gl.createVertexArray();
    gl.bindVertexArray(floorVao);
    const fvbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fvbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -13, 0, -13,  13, 0, -13,  13, 0, 13,
      -13, 0, -13,  13, 0, 13,  -13, 0, 13
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    function uploadMesh(buf, info) {
      if (!info || !info.iCnt) return null;
      const verts = new Float32Array(buf, info.vOff, info.vCnt * 11);
      const indices = new Uint32Array(buf, info.iOff, info.iCnt);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      const stride = 11 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 32);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: info.iCnt };
    }

    const carsByKey = {};
    let loaded = false;
    let loadingInFlight = false;
    let activeModel = 'claude';
    let activePrimary = '#F27D42';
    let activeAccent = '#FFB347';
    let viewMode = 'title'; // 'title' | 'garage'
    let yawAngle = 0.55;
    let pitchAngle = 0.24;
    let dragging = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let autoCycleTimer = 0;
    let titleIdx = 0;
    let rafId = 0;
    let destroyed = false;

    function startLoadCarPack() {
      if (loaded || loadingInFlight || destroyed) return;
      loadingInFlight = true;
      const loaderPromise = (window.KISACarPackLoader && typeof window.KISACarPackLoader.loadCarPack === 'function')
        ? window.KISACarPackLoader.loadCarPack({
            onProgress(info) {
              if (!destroyed && typeof opts.onProgress === 'function') opts.onProgress(info);
            }
          })
        : Promise.all([
            fetch('assets/cars_processed/kisa_cars_v1.json?v=61').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
            fetch('assets/cars_processed/kisa_cars_v1.bin?v=61').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          ]).then(([manifest, binBuf]) => ({ manifest, binBuf }));

      loaderPromise.then(({ manifest, binBuf }) => {
        loadingInFlight = false;
        if (destroyed) return;
        manifest.cars.forEach(entry => {
          carsByKey[entry.team] = {
            team: entry.team,
            glossy: uploadMesh(binBuf, entry.glossy),
            matte: uploadMesh(binBuf, entry.matte),
            lightFront: uploadMesh(binBuf, entry.lightFront),
            lightRear: uploadMesh(binBuf, entry.lightRear),
            wheels: (entry.wheels || []).map(w => ({
              pivot: w.pivot,
              mesh: uploadMesh(binBuf, w)
            }))
          };
        });
        loaded = true;
        if (typeof opts.onReady === 'function') opts.onReady();
      }).catch(err => {
        loadingInFlight = false;
        console.warn('[KISA Garage3D] Could not load 3D car pack:', err);
        if (!destroyed && typeof opts.onError === 'function') {
          opts.onError(String(err && err.message || err || '网络异常'));
        }
      });
    }

    startLoadCarPack();

    // Drag to orbit support
    function bindDragElement(el) {
      if (!el) return;
      el.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        dragging = true;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        el.setPointerCapture && el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', e => {
        if (!dragging) return;
        const dx = e.clientX - lastPtrX;
        const dy = e.clientY - lastPtrY;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        yawAngle -= dx * 0.009;
        pitchAngle = Math.max(0.08, Math.min(0.68, pitchAngle + dy * 0.005));
      });
      const stopDrag = () => { dragging = false; };
      el.addEventListener('pointerup', stopDrag);
      el.addEventListener('pointercancel', stopDrag);
    }

    function drawPart(mesh, modelMat, tint, rough, emissive, useWhiteTex, vp, eye, accentRgb) {
      if (!mesh) return;
      gl.useProgram(carProg);
      gl.uniformMatrix4fv(carLoc.uVP, false, vp);
      gl.uniformMatrix4fv(carLoc.uModel, false, modelMat);
      gl.uniform3fv(carLoc.uEye, eye);
      gl.uniform4fv(carLoc.uTint, tint);
      gl.uniform1f(carLoc.uRough, rough);
      gl.uniform1f(carLoc.uEmissive, emissive);
      gl.uniform3fv(carLoc.uAccent, accentRgb);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, useWhiteTex ? whiteTex : liveryTex);
      gl.uniform1i(carLoc.uTex, 0);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    }

    let lastTs = performance.now();
    function renderFrame(now) {
      if (destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(2, Math.floor((canvas.clientWidth || window.innerWidth) * dpr));
      const ch = Math.max(2, Math.floor((canvas.clientHeight || window.innerHeight) * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      gl.viewport(0, 0, cw, ch);
      gl.clearColor(0.025, 0.04, 0.075, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      if (!dragging) {
        yawAngle += dt * (viewMode === 'title' ? 0.24 : 0.36);
      }

      // Auto-cycle hero cars smoothly on Title Screen every 6.5s
      if (viewMode === 'title') {
        autoCycleTimer += dt;
        if (autoCycleTimer >= 6.5) {
          autoCycleTimer = 0;
          titleIdx = (titleIdx + 1) % MODEL_KEYS.length;
          activeModel = MODEL_KEYS[titleIdx];
          activePrimary = MODEL_DEFAULT_COLORS[activeModel];
          activeAccent = activePrimary;
          if (typeof opts.onTitleCarCycle === 'function') opts.onTitleCarCycle(activeModel);
        }
      }

      const aspect = cw / ch;
      const dist = viewMode === 'title' ? 7.6 : 7.85;
      const target = viewMode === 'title' ? [-1.35, 0.42, 0.0] : [0.0, 0.40, 0.0];
      const camPitch = viewMode === 'title' ? 0.19 : Math.max(0.10, pitchAngle);
      const eye = [
        target[0] + Math.cos(camPitch) * Math.cos(yawAngle) * dist,
        target[1] + Math.sin(camPitch) * dist + 0.26,
        target[2] + Math.cos(camPitch) * Math.sin(yawAngle) * dist
      ];

      const proj = mat4Perspective((viewMode === 'title' ? 32 : 34) * Math.PI / 180, aspect, 0.1, 80.0);
      const view = mat4LookAt(eye, target, [0, 1, 0]);
      const vp = mat4Multiply(proj, view);
      const accentRgb = hexToRgb(activeAccent || activePrimary);

      // 1. Studio Turntable Floor
      gl.useProgram(floorProg);
      gl.uniformMatrix4fv(floorLoc.uVP, false, vp);
      gl.uniform3fv(floorLoc.uAccent, accentRgb);
      gl.uniform1f(floorLoc.uTime, now * 0.001);
      gl.depthMask(false);
      gl.bindVertexArray(floorVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.depthMask(true);

      // 2. Active 3D Car
      const car = loaded ? (carsByKey[activeModel] || carsByKey.claude) : null;
      if (car) {
        const zScale = car.team === 'deepseek' ? 0.94 : 1.0;
        const bodyMat = mat4TRS(0, 0, 0, 0, 1, 1, zScale);
        const defCol = MODEL_DEFAULT_COLORS[car.team] || '';
        const useCustomPaint = String(activePrimary || '').toUpperCase() !== defCol;
        const paintRgb = useCustomPaint ? hexToRgb(activePrimary) : [1, 1, 1];
        const paintRough = car.team === 'grok' ? 0.24 : 0.14;

        drawPart(car.glossy, bodyMat, [paintRgb[0], paintRgb[1], paintRgb[2], 1.0], paintRough, 0.01, useCustomPaint, vp, eye, accentRgb);
        drawPart(car.matte, bodyMat, [0.42, 0.44, 0.48, 1.0], 0.78, 0.0, false, vp, eye, accentRgb);
        drawPart(car.lightFront, bodyMat, [0.95, 0.98, 1.0, 1.0], 0.08, 2.2, true, vp, eye, accentRgb);
        drawPart(car.lightRear, bodyMat, [1.0, 0.08, 0.12, 1.0], 0.08, 1.9, true, vp, eye, accentRgb);

        for (const w of car.wheels) {
          const wm = mat4TRS(w.pivot[0], w.pivot[1], w.pivot[2] * zScale, 0, 1, 1, zScale);
          drawPart(w.mesh, wm, [0.55, 0.57, 0.60, 1.0], 0.72, 0.0, false, vp, eye, accentRgb);
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    }

    rafId = requestAnimationFrame(renderFrame);

    function releaseGlContext() {
      destroyed = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) {}
    }
    window.addEventListener('pagehide', releaseGlContext, { once: true });

    return {
      bindDragElement,
      isReady() {
        return loaded;
      },
      retryLoad() {
        startLoadCarPack();
      },
      setMode(mode) {
        viewMode = mode === 'garage' ? 'garage' : 'title';
      },
      setCar(modelKey, primaryHex, accentHex) {
        activeModel = MODEL_KEYS.includes(modelKey) ? modelKey : 'claude';
        activePrimary = primaryHex || MODEL_DEFAULT_COLORS[activeModel];
        activeAccent = accentHex || activePrimary;
      },
      destroy: releaseGlContext
    };
  }

  return { createShowroom, MODEL_KEYS, MODEL_DEFAULT_COLORS };
})();
