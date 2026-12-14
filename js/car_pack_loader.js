// E:\KISA_racing_open\js\car_pack_loader.js
// Shared, Mobile-Resilient 3D Car Pack Loader (Gzip 6.3MB + Real Byte Progress + Stall Watchdog + Auto-Retry + Raw Fallback)
// Used by BOTH index.html (garage3d.js) and game.html (renderer3d.js) so the browser caches kisa_cars_v1.bin.gz once!
window.KISACarPackLoader = (function () {
  'use strict';

  const PACK_VER = '61';
  const KNOWN_GZ_BYTES = 6630000;
  const KNOWN_RAW_BYTES = 17517984;

  function formatMB(bytes) {
    return (Math.max(0, bytes) / (1024 * 1024)).toFixed(1);
  }

  function computeRequiredBinBytes(manifest) {
    let maxEnd = 0;
    if (!manifest || !Array.isArray(manifest.cars)) return 0;
    const scan = (m) => {
      if (!m) return;
      if (typeof m.vOff === 'number' && typeof m.vCnt === 'number') {
        maxEnd = Math.max(maxEnd, m.vOff + m.vCnt * 44);
      }
      if (typeof m.iOff === 'number' && typeof m.iCnt === 'number') {
        maxEnd = Math.max(maxEnd, m.iOff + m.iCnt * 4);
      }
    };
    manifest.cars.forEach(c => {
      scan(c.glossy);
      scan(c.matte);
      scan(c.lightFront);
      scan(c.lightRear);
      (c.wheels || []).forEach(scan);
      (c.decals || []).forEach(scan);
    });
    return maxEnd;
  }

  function fetchWithStallProgress(url, fallbackTotal, onChunkProgress, stallTimeoutMs) {
    return new Promise((resolve, reject) => {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      let stallTimer = null;
      let settled = false;

      const finishErr = (err) => {
        if (settled) return;
        settled = true;
        if (stallTimer) clearTimeout(stallTimer);
        reject(err);
      };
      const finishOk = (bytes) => {
        if (settled) return;
        settled = true;
        if (stallTimer) clearTimeout(stallTimer);
        resolve(bytes);
      };
      const armStall = () => {
        if (stallTimer) clearTimeout(stallTimer);
        stallTimer = setTimeout(() => {
          try { if (controller) controller.abort(); } catch (_) {}
          finishErr(new Error('下载超时（网络卡顿）'));
        }, stallTimeoutMs || 22000);
      };

      armStall();
      fetch(url, {
        cache: 'default',
        signal: controller ? controller.signal : undefined
      }).then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        armStall();
        const clHeader = res.headers && res.headers.get ? res.headers.get('Content-Length') : null;
        const parsedCL = clHeader ? parseInt(clHeader, 10) : 0;
        const total = (parsedCL && parsedCL > 1024) ? parsedCL : fallbackTotal;

        if (!res.body || typeof res.body.getReader !== 'function') {
          const ab = await res.arrayBuffer();
          const u8 = new Uint8Array(ab);
          if (onChunkProgress) onChunkProgress(u8.byteLength, Math.max(total, u8.byteLength));
          finishOk(u8);
          return;
        }

        const reader = res.body.getReader();
        const chunks = [];
        let loaded = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength) {
            armStall();
            chunks.push(value);
            loaded += value.byteLength;
            if (onChunkProgress) onChunkProgress(loaded, Math.max(total, loaded));
          }
        }
        const merged = new Uint8Array(loaded);
        let offset = 0;
        for (let i = 0; i < chunks.length; i++) {
          merged.set(chunks[i], offset);
          offset += chunks[i].byteLength;
        }
        finishOk(merged);
      }).catch(err => {
        finishErr(err);
      });
    });
  }

  async function maybeDecompressGzip(u8) {
    // Check gzip magic header 0x1F 0x8B so we NEVER double-decompress if a proxy auto-inflated it
    const isGzip = u8.byteLength >= 2 && u8[0] === 0x1f && u8[1] === 0x8b;
    if (!isGzip) {
      return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    }
    if (typeof DecompressionStream !== 'function') {
      throw new Error('NO_DECOMPRESSION_STREAM');
    }
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    return await new Response(stream).arrayBuffer();
  }

  function delay(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  async function loadCarPack(opts) {
    opts = opts || {};
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const base = opts.basePath || 'assets/cars_processed/';
    const jsonUrl = `${base}kisa_cars_v1.json?v=${PACK_VER}`;
    const gzUrl = `${base}kisa_cars_v1.bin.gz?v=${PACK_VER}`;
    const rawUrl = `${base}kisa_cars_v1.bin?v=${PACK_VER}`;

    const canGzip = typeof DecompressionStream === 'function';
    const maxAttempts = 3;
    let manifest = null;
    let requiredBytes = 0;
    let useRawFallback = !canGzip;
    let lastErr = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (!manifest) {
          onProgress({
            stage: 'manifest',
            pct: 5,
            loadedBytes: 0,
            totalBytes: useRawFallback ? KNOWN_RAW_BYTES : KNOWN_GZ_BYTES,
            attempt,
            maxAttempts,
            message: attempt > 1
              ? `正在重试连接 3D 车模清单 (第 ${attempt}/${maxAttempts} 次)...`
              : '正在连接 3D 赛车模型清单...'
          });
          const mRes = await fetch(jsonUrl, { cache: 'default' });
          if (!mRes.ok) throw new Error(`清单加载失败 (HTTP ${mRes.status})`);
          manifest = await mRes.json();
          requiredBytes = computeRequiredBinBytes(manifest);
        }

        const targetUrl = useRawFallback ? rawUrl : gzUrl;
        const expectedTotal = useRawFallback ? KNOWN_RAW_BYTES : KNOWN_GZ_BYTES;
        let lastUiTs = 0;

        onProgress({
          stage: 'download',
          pct: 8,
          loadedBytes: 0,
          totalBytes: expectedTotal,
          attempt,
          maxAttempts,
          message: attempt > 1
            ? `正在重新下载 3D 车模包 (第 ${attempt}/${maxAttempts} 次)...`
            : `正在下载 3D 车模包 (0.0 / ${formatMB(expectedTotal)} MB)...`
        });

        const rawBytes = await fetchWithStallProgress(
          targetUrl,
          expectedTotal,
          (loaded, total) => {
            const now = performance.now();
            if (now - lastUiTs < 75 && loaded < total) return;
            lastUiTs = now;
            const frac = total > 0 ? Math.min(1, loaded / total) : 0;
            // Map download to 8% -> 88%
            const pct = Math.min(88, Math.max(8, Math.round(8 + frac * 80)));
            onProgress({
              stage: 'download',
              pct,
              loadedBytes: loaded,
              totalBytes: total,
              attempt,
              maxAttempts,
              message: `正在下载 3D 车模包 (${formatMB(loaded)} / ${formatMB(total)} MB · ${Math.round(frac * 100)}%)`
            });
          },
          22000
        );

        onProgress({
          stage: 'decompress',
          pct: 91,
          loadedBytes: rawBytes.byteLength,
          totalBytes: rawBytes.byteLength,
          attempt,
          maxAttempts,
          message: '下载完成 · 正在解压并装配 6 款 3D 赛车...'
        });

        const binBuf = await maybeDecompressGzip(rawBytes);

        if (requiredBytes > 0 && binBuf.byteLength < requiredBytes) {
          throw new Error(`模型数据不完整 (${binBuf.byteLength} / ${requiredBytes} B)`);
        }

        onProgress({
          stage: 'ready',
          pct: 96,
          loadedBytes: rawBytes.byteLength,
          totalBytes: rawBytes.byteLength,
          attempt,
          maxAttempts,
          message: '正在上传 3D 赛车网格到 GPU...'
        });

        return { manifest, binBuf };
      } catch (err) {
        lastErr = err;
        console.warn(`[KISACarPackLoader] Attempt ${attempt}/${maxAttempts} failed:`, err);
        const msg = String(err && err.message || err || '');
        // If .bin.gz returned 404 or browser couldn't inflate gzip, switch to raw .bin on next attempt!
        if (!useRawFallback && (msg.includes('HTTP 404') || msg.includes('NO_DECOMPRESSION_STREAM') || msg.includes('Decompression') || msg.includes('gzip'))) {
          useRawFallback = true;
        }
        if (attempt < maxAttempts) {
          onProgress({
            stage: 'retry',
            pct: 6,
            loadedBytes: 0,
            totalBytes: useRawFallback ? KNOWN_RAW_BYTES : KNOWN_GZ_BYTES,
            attempt: attempt + 1,
            maxAttempts,
            message: `网络波动，1 秒后自动重试 (第 ${attempt + 1}/${maxAttempts} 次)...`
          });
          await delay(1200);
        }
      }
    }

    throw lastErr || new Error('3D 车模包加载失败');
  }

  return { loadCarPack, formatMB };
})();
