// E:\KISA_racing\js\gltf_loader.js
// Lightweight, Zero-Dependency WebGL2 Binary glTF 2.0 (.glb) Loader & Static Scene Instancer
// Supports node hierarchies, TRS/matrix baking, inverse-transpose normal scaling, material palette remapping,
// and custom UV tile projection for Championship & AI Team banners!

window.KISAGltfLoader = (function () {
  'use strict';

  function mat4Identity() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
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
  }

  function mat4FromTRS(t, q, s) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const sx = s[0], sy = s[1], sz = s[2];

    const out = new Float32Array(16);
    out[0] = (1 - (yy + zz)) * sx;
    out[1] = (xy + wz) * sx;
    out[2] = (xz - wy) * sx;
    out[3] = 0;

    out[4] = (xy - wz) * sy;
    out[5] = (1 - (xx + zz)) * sy;
    out[6] = (yz + wx) * sy;
    out[7] = 0;

    out[8] = (xz + wy) * sz;
    out[9] = (yz - wx) * sz;
    out[10] = (1 - (xx + yy)) * sz;
    out[11] = 0;

    out[12] = t[0];
    out[13] = t[1];
    out[14] = t[2];
    out[15] = 1;
    return out;
  }

  const TYPE_COMPONENTS = {
    SCALAR: 1,
    VEC2: 2,
    VEC3: 3,
    VEC4: 4,
    MAT4: 16
  };

  function readAccessorFloat(gltf, binView, binByteOffset, accIdx) {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const comps = TYPE_COMPONENTS[acc.type] || 1;
    const baseOff = binByteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const stride = bv.byteStride || (comps * 4);
    const out = new Float32Array(acc.count * comps);
    for (let i = 0; i < acc.count; i++) {
      const rowOff = baseOff + i * stride;
      for (let c = 0; c < comps; c++) {
        out[i * comps + c] = binView.getFloat32(rowOff + c * 4, true);
      }
    }
    return out;
  }

  function readAccessorIndices(gltf, binView, binByteOffset, accIdx) {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const baseOff = binByteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const ct = acc.componentType;
    const elemBytes = ct === 5125 ? 4 : (ct === 5123 ? 2 : 1);
    const stride = bv.byteStride || elemBytes;
    const out = new Uint32Array(acc.count);
    for (let i = 0; i < acc.count; i++) {
      const off = baseOff + i * stride;
      if (ct === 5125) out[i] = binView.getUint32(off, true);
      else if (ct === 5123) out[i] = binView.getUint16(off, true);
      else out[i] = binView.getUint8(off);
    }
    return out;
  }

  function parseGlbBuffer(arrayBuffer, name = '') {
    const dv = new DataView(arrayBuffer);
    const magic = dv.getUint32(0, true);
    if (magic !== 0x46546C67) {
      throw new Error(`Invalid GLB header in ${name}`);
    }
    const jsonLen = dv.getUint32(12, true);
    const jsonBytes = new Uint8Array(arrayBuffer, 20, jsonLen);
    const gltf = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));

    const binHeaderOff = 20 + jsonLen;
    const binByteOffset = binHeaderOff + 8;

    const materials = (gltf.materials || []).map(m => {
      const pbr = m.pbrMetallicRoughness || {};
      const factor = pbr.baseColorFactor || [1, 1, 1, 1];
      return {
        name: m.name || '_defaultMat',
        color: [factor[0], factor[1], factor[2], factor[3] !== undefined ? factor[3] : 1],
        hasTex: !!pbr.baseColorTexture
      };
    });

    const parts = [];
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    function visitNode(nodeIdx, parentMat) {
      const node = gltf.nodes[nodeIdx];
      let localMat;
      if (node.matrix) {
        localMat = new Float32Array(node.matrix);
      } else {
        localMat = mat4FromTRS(
          node.translation || [0, 0, 0],
          node.rotation || [0, 0, 0, 1],
          node.scale || [1, 1, 1]
        );
      }
      const worldMat = mat4Multiply(parentMat, localMat);

      if (node.mesh !== undefined) {
        const mesh = gltf.meshes[node.mesh];
        for (const prim of mesh.primitives) {
          const rawPos = readAccessorFloat(gltf, dv, binByteOffset, prim.attributes.POSITION);
          const rawNorm = prim.attributes.NORMAL !== undefined
            ? readAccessorFloat(gltf, dv, binByteOffset, prim.attributes.NORMAL)
            : null;
          const rawUv = prim.attributes.TEXCOORD_0 !== undefined
            ? readAccessorFloat(gltf, dv, binByteOffset, prim.attributes.TEXCOORD_0)
            : null;
          const indices = prim.indices !== undefined
            ? readAccessorIndices(gltf, dv, binByteOffset, prim.indices)
            : null;

          const vCount = rawPos.length / 3;
          const pos = new Float32Array(rawPos.length);
          const norm = new Float32Array(rawPos.length);
          const uv = rawUv || new Float32Array(vCount * 2);

          let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;

          for (let i = 0; i < vCount; i++) {
            const px = rawPos[i * 3], py = rawPos[i * 3 + 1], pz = rawPos[i * 3 + 2];
            const wx = worldMat[0] * px + worldMat[4] * py + worldMat[8] * pz + worldMat[12];
            const wy = worldMat[1] * px + worldMat[5] * py + worldMat[9] * pz + worldMat[13];
            const wz = worldMat[2] * px + worldMat[6] * py + worldMat[10] * pz + worldMat[14];
            pos[i * 3] = wx;
            pos[i * 3 + 1] = wy;
            pos[i * 3 + 2] = wz;

            if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
            if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
            if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;

            if (rawNorm) {
              const nx = rawNorm[i * 3], ny = rawNorm[i * 3 + 1], nz = rawNorm[i * 3 + 2];
              let wnx = worldMat[0] * nx + worldMat[4] * ny + worldMat[8] * nz;
              let wny = worldMat[1] * nx + worldMat[5] * ny + worldMat[9] * nz;
              let wnz = worldMat[2] * nx + worldMat[6] * ny + worldMat[10] * nz;
              const nl = Math.hypot(wnx, wny, wnz) || 1;
              norm[i * 3] = wnx / nl;
              norm[i * 3 + 1] = wny / nl;
              norm[i * 3 + 2] = wnz / nl;
            } else {
              norm[i * 3 + 1] = 1;
            }
          }

          if (indices && rawUv) {
            for (let k = 0; k < indices.length; k++) {
              const vi = indices[k];
              const u = uv[vi * 2], v = uv[vi * 2 + 1];
              if (u < uMin) uMin = u; if (u > uMax) uMax = u;
              if (v < vMin) vMin = v; if (v > vMax) vMax = v;
            }
          }

          const mat = prim.material !== undefined && materials[prim.material]
            ? materials[prim.material]
            : { name: '_defaultMat', color: [1, 1, 1, 1], hasTex: false };

          parts.push({
            pos,
            norm,
            uv,
            indices,
            matName: mat.name,
            baseColor: mat.color,
            hasTex: mat.hasTex,
            uvBounds: [uMin, vMin, uMax, vMax]
          });
        }
      }

      if (node.children) {
        for (const cIdx of node.children) {
          visitNode(cIdx, worldMat);
        }
      }
    }

    const scene = (gltf.scenes && gltf.scenes[gltf.scene || 0]) || { nodes: [0] };
    const rootIdentity = mat4Identity();
    for (const rootIdx of scene.nodes) {
      visitNode(rootIdx, rootIdentity);
    }

    return {
      name,
      parts,
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
      size: [maxX - minX, maxY - minY, maxZ - minZ],
      center: [(minX + maxX) * 0.5, minY, (minZ + maxZ) * 0.5],
      // Kenney Racing Kit 1x1 modular architectural grid center
      tilePivot: [0.15, -0.01, -1.15]
    };
  }

  // Curated Motorsport & Alpine Nature Material Remapping (harmonized with V1 Golden-Hour Palette!)
  const DEFAULT_MATERIAL_PALETTE = {
    grey:         [0.94, 0.95, 0.97],
    _defaultMat:  [0.96, 0.97, 0.99],
    glass:        [0.20, 0.33, 0.48],
    road:         [0.20, 0.23, 0.28],
    red:          [0.89, 0.28, 0.26],
    colorRed:     [0.86, 0.28, 0.26],
    colorYellow:  [0.95, 0.76, 0.20],
    pylon:        [0.95, 0.45, 0.16],
    leafsDark:    [0.19, 0.42, 0.29],
    leafsGreen:   [0.26, 0.49, 0.33],
    leafsFall:    [0.86, 0.53, 0.21],
    leafsCrown:   [0.93, 0.67, 0.26],
    grass:        [0.31, 0.51, 0.32],
    dirt:         [0.57, 0.53, 0.49],
    stone:        [0.54, 0.52, 0.50],
    bark:         [0.42, 0.28, 0.19],
    wood:         [0.52, 0.35, 0.23],
    woodBark:     [0.38, 0.25, 0.17],
    woodBarkDark: [0.33, 0.21, 0.15],
    woodBirch:    [0.90, 0.86, 0.80],
    woodDark:     [0.30, 0.20, 0.14],
    woodInner:    [0.74, 0.58, 0.40],
    tankco:       [1.00, 1.00, 1.00],
    checkers:     [1.00, 1.00, 1.00]
  };

  // Append an instanced GLB model into matteBuilder & glossyBuilder (glass/metal get crisp specular!)
  function appendModelInstance(matteBuilder, glossyBuilder, model, opts) {
    if (!model) return;
    const x = opts.x || 0;
    const y = opts.y || 0;
    const z = opts.z || 0;
    const rotY = opts.rotY || 0;
    const uniformScale = opts.scale !== undefined ? opts.scale : 1.0;
    const sx = opts.sx !== undefined ? opts.sx : uniformScale;
    const sy = opts.sy !== undefined ? opts.sy : uniformScale;
    const sz = opts.sz !== undefined ? opts.sz : uniformScale;
    const leanX = opts.leanX || 0;
    const leanZ = opts.leanZ || 0;

    const piv = opts.useTilePivot ? model.tilePivot : model.center;
    const pivX = piv[0], pivY = piv[1], pivZ = piv[2];

    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);

    const solidUV = opts.solidUV || [0.04, 0.94];
    const matOverrides = opts.matColors || null;

    for (const part of model.parts) {
      if (!part.indices || part.indices.length === 0) continue;

      const isGlossy = part.matName === 'glass';
      const targetBuilder = (isGlossy && glossyBuilder) ? glossyBuilder : matteBuilder;

      const rgb = (matOverrides && matOverrides[part.matName])
        || DEFAULT_MATERIAL_PALETTE[part.matName]
        || part.baseColor;

      // Determine UV mapping: solid white swatch for untextured parts, or normalized banner/checker rect!
      let uvRect = null;
      if (part.matName === 'tankco' && opts.bannerUV) {
        uvRect = opts.bannerUV;
      } else if (part.matName === 'checkers' && opts.checkerUV) {
        uvRect = opts.checkerUV;
      }

      const [bu0, bv0, bu1, bv1] = part.uvBounds;
      const du = (bu1 - bu0) || 1;
      const dvSpan = (bv1 - bv0) || 1;

      const baseVertIdx = targetBuilder.pos.length / 3;
      const vCount = part.pos.length / 3;

      for (let i = 0; i < vCount; i++) {
        const lx = (part.pos[i * 3] - pivX) * sx;
        const ly = (part.pos[i * 3 + 1] - pivY) * sy;
        const lz = (part.pos[i * 3 + 2] - pivZ) * sz;

        // Right-handed rotation around +Y (+Z front rotates toward +X when rotY > 0; det = +1!)
        const rx = lx * cosY + lz * sinY + ly * leanX;
        const rz = -lx * sinY + lz * cosY + ly * leanZ;
        const wy = y + ly;

        // Inverse-transpose normal transform for non-uniform scale
        const inx = part.norm[i * 3] / sx;
        const iny = part.norm[i * 3 + 1] / sy;
        const inz = part.norm[i * 3 + 2] / sz;
        let wnx = inx * cosY + inz * sinY;
        let wny = iny;
        let wnz = -inx * sinY + inz * cosY;
        const nl = Math.hypot(wnx, wny, wnz) || 1;
        wnx /= nl; wny /= nl; wnz /= nl;

        let uOut = solidUV[0], vOut = solidUV[1];
        if (uvRect) {
          const nu = (part.uv[i * 2] - bu0) / du;
          const nv = (part.uv[i * 2 + 1] - bv0) / dvSpan;
          uOut = uvRect[0] + Math.max(0, Math.min(1, nu)) * (uvRect[2] - uvRect[0]);
          vOut = uvRect[1] + Math.max(0, Math.min(1, nv)) * (uvRect[3] - uvRect[1]);
        }

        targetBuilder.pos.push(x + rx, wy, z + rz);
        targetBuilder.norm.push(wnx, wny, wnz);
        targetBuilder.uv.push(uOut, vOut);
        // Optional subtle botanical crown sunlight lift (0.91 at lower skirt -> 1.06 at crown tip; never muddy!)
        let shade = 1.0;
        if (opts.foliageGrad && part.matName.startsWith('leafs')) {
          const hFrac = Math.max(0, Math.min(1, (part.pos[i * 3 + 1] - pivY) / (model.size[1] || 1)));
          shade = 0.91 + 0.15 * hFrac;
        }
        targetBuilder.col.push(
          Math.min(1.15, rgb[0] * shade),
          Math.min(1.15, rgb[1] * shade),
          Math.min(1.15, rgb[2] * shade),
          1.0
        );
      }

      for (let k = 0; k < part.indices.length; k++) {
        targetBuilder.idx.push(baseVertIdx + part.indices[k]);
      }
    }
  }

  async function loadModelPack(baseUrl, modelNames) {
    const entries = await Promise.all(
      modelNames.map(async (fn) => {
        const resp = await fetch(baseUrl + fn);
        if (!resp.ok) throw new Error(`Failed to load GLB ${fn}: ${resp.status}`);
        const buf = await resp.arrayBuffer();
        const key = fn.replace(/\.glb$/i, '');
        return [key, parseGlbBuffer(buf, key)];
      })
    );
    return Object.fromEntries(entries);
  }

  return {
    parseGlbBuffer,
    appendModelInstance,
    loadModelPack
  };
})();
