// E:\KISA_racing_open\js\transition.js
// AAA Motorsport Diagonal Slash Scene-Transition + Real Asset Loading Spinner Engine

(function () {
  'use strict';

  const SS_KEY = 'kisa_wipe_v1';
  let busy = false;
  let overlayEl = null;
  let kickerEl = null;
  let titleEl = null;
  let loaderRowEl = null;
  let loaderTextEl = null;
  let waitingForReady = false;
  let waitReleaseTimer = null;
  let waitPollTimer = null;
  let hasIncomingPagePayload = false;

  // Peek sessionStorage immediately so index.html knows whether to skip cold Boot Splash
  try {
    const rawPeek = sessionStorage.getItem(SS_KEY);
    if (rawPeek) {
      const p = JSON.parse(rawPeek);
      if (p && Date.now() - (p.ts || 0) < 12000) hasIncomingPagePayload = true;
    }
  } catch (_) {}

  function ensureStyleAndDom() {
    if (overlayEl) return overlayEl;
    const style = document.createElement('style');
    style.id = 'kisa-wipe-style';
    style.textContent = `
      #kisa-wipe {
        position: fixed;
        inset: 0;
        z-index: 9999;
        pointer-events: none;
        overflow: hidden;
        --wipe-accent: #E11D48;
        visibility: hidden;
      }
      #kisa-wipe.is-active {
        visibility: visible;
        pointer-events: auto;
      }
      .kw-layer {
        position: absolute;
        top: -12%;
        bottom: -12%;
        left: -26%;
        right: -26%;
        transform: translateX(118%) skewX(-14deg);
        will-change: transform;
      }
      .kw-lead {
        background: linear-gradient(90deg, var(--wipe-accent), #FB7185);
        transition: transform 0.28s cubic-bezier(0.76, 0, 0.24, 1);
      }
      .kw-cyan {
        background: linear-gradient(90deg, #0EA5E9, #38BDF8);
        transition: transform 0.30s cubic-bezier(0.76, 0, 0.24, 1) 0.03s;
      }
      .kw-main {
        background:
          repeating-linear-gradient(-45deg, rgba(255,255,255,0.018) 0 12px, transparent 12px 24px),
          radial-gradient(680px 280px at 50% 45%, rgba(225, 29, 72, 0.16), transparent 70%),
          linear-gradient(135deg, #070A12 0%, #0D1322 55%, #060911 100%);
        border-left: 4px solid var(--wipe-accent);
        border-right: 3px solid rgba(56, 189, 248, 0.72);
        box-shadow: 0 0 60px rgba(0, 0, 0, 0.9);
        transition: transform 0.31s cubic-bezier(0.76, 0, 0.24, 1) 0.05s;
      }
      #kisa-wipe.state-cover .kw-layer {
        transform: translateX(0%) skewX(-14deg);
      }
      #kisa-wipe.state-instant .kw-layer {
        transition: none !important;
        transform: translateX(0%) skewX(-14deg);
      }
      #kisa-wipe.state-out .kw-main {
        transform: translateX(-122%) skewX(-14deg);
        transition: transform 0.34s cubic-bezier(0.65, 0, 0.35, 1) 0s;
      }
      #kisa-wipe.state-out .kw-cyan {
        transform: translateX(-122%) skewX(-14deg);
        transition: transform 0.34s cubic-bezier(0.65, 0, 0.35, 1) 0.035s;
      }
      #kisa-wipe.state-out .kw-lead {
        transform: translateX(-122%) skewX(-14deg);
        transition: transform 0.34s cubic-bezier(0.65, 0, 0.35, 1) 0.065s;
      }

      .kw-center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 9px;
        opacity: 0;
        transform: translateX(26px);
        transition: opacity 0.16s ease 0.12s, transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1) 0.10s;
      }
      #kisa-wipe.state-cover .kw-center,
      #kisa-wipe.state-instant .kw-center {
        opacity: 1;
        transform: translateX(0);
      }
      #kisa-wipe.state-instant .kw-center {
        transition: none !important;
      }
      #kisa-wipe.state-out .kw-center {
        opacity: 0;
        transform: translateX(-34px);
        transition: opacity 0.14s ease 0s, transform 0.18s ease 0s;
      }
      .kw-kicker {
        font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: 12px;
        font-weight: 900;
        letter-spacing: 0.28em;
        text-transform: uppercase;
        color: #38BDF8;
        text-shadow: 0 2px 14px rgba(56, 189, 248, 0.45);
      }
      .kw-title {
        font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: clamp(26px, 4.2vw, 46px);
        font-weight: 900;
        font-style: italic;
        letter-spacing: 0.06em;
        color: #FFFFFF;
        text-shadow: 0 6px 28px rgba(0, 0, 0, 0.85);
      }
      .kw-bar {
        width: 164px;
        height: 3px;
        border-radius: 2px;
        background: linear-gradient(90deg, transparent, var(--wipe-accent), #38BDF8, transparent);
        box-shadow: 0 0 14px var(--wipe-accent);
      }

      /* Sleek Dual-Arc Motorsport Loading Spinner (shown when scene is loading heavy 3D assets!) */
      .kw-loader-row {
        display: none;
        align-items: center;
        gap: 11px;
        margin-top: 12px;
        padding: 7px 16px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.11);
      }
      #kisa-wipe.is-loading .kw-loader-row {
        display: inline-flex;
      }
      .kw-spinner {
        position: relative;
        width: 22px;
        height: 22px;
        flex-shrink: 0;
      }
      .kw-spinner::before,
      .kw-spinner::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: 50%;
        border: 2.5px solid transparent;
      }
      .kw-spinner::before {
        border-top-color: var(--wipe-accent);
        border-right-color: var(--wipe-accent);
        animation: kwSpin 0.72s linear infinite;
      }
      .kw-spinner::after {
        inset: 4px;
        border-bottom-color: #38BDF8;
        border-left-color: #38BDF8;
        animation: kwSpinRev 0.96s linear infinite;
      }
      @keyframes kwSpin { to { transform: rotate(360deg); } }
      @keyframes kwSpinRev { to { transform: rotate(-360deg); } }
      .kw-loader-text {
        font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-size: 12.5px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #CBD5E1;
      }
    `;
    document.head.appendChild(style);

    overlayEl = document.createElement('div');
    overlayEl.id = 'kisa-wipe';
    overlayEl.innerHTML = `
      <div class="kw-layer kw-lead"></div>
      <div class="kw-layer kw-cyan"></div>
      <div class="kw-layer kw-main"></div>
      <div class="kw-center">
        <div class="kw-kicker" id="kw-kicker">KISA RACING</div>
        <div class="kw-title" id="kw-title">AI 竞速之王</div>
        <div class="kw-bar"></div>
        <div class="kw-loader-row" id="kw-loader-row">
          <span class="kw-spinner" aria-hidden="true"></span>
          <span class="kw-loader-text" id="kw-loader-text">正在加载 3D 赛场与赛车资源...</span>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);
    kickerEl = overlayEl.querySelector('#kw-kicker');
    titleEl = overlayEl.querySelector('#kw-title');
    loaderRowEl = overlayEl.querySelector('#kw-loader-row');
    loaderTextEl = overlayEl.querySelector('#kw-loader-text');
    return overlayEl;
  }

  function applyContent(opts) {
    const el = ensureStyleAndDom();
    if (kickerEl) kickerEl.textContent = (opts && opts.kicker) || 'KISA RACING';
    if (titleEl) titleEl.textContent = (opts && opts.title) || 'AI 竞速之王';
    el.style.setProperty('--wipe-accent', (opts && opts.accent) || '#E11D48');
    if (loaderTextEl && opts && opts.loadingText) {
      loaderTextEl.textContent = opts.loadingText;
    }
    return el;
  }

  function run(opts) {
    opts = opts || {};
    const onMid = typeof opts.onMid === 'function' ? opts.onMid : null;
    const onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
    if (busy) {
      if (onMid) onMid();
      if (onDone) onDone();
      return;
    }
    busy = true;
    const el = applyContent(opts);
    const loadCls = opts.showSpinner ? ' is-loading' : '';
    el.className = 'is-active' + loadCls;
    void el.offsetWidth;
    el.className = 'is-active state-cover' + loadCls;

    setTimeout(() => {
      try { if (onMid) onMid(); } catch (e) { console.error('[KISATransition] onMid error:', e); }
      setTimeout(() => {
        el.className = 'is-active state-out';
        setTimeout(() => {
          el.className = '';
          busy = false;
          if (onDone) onDone();
        }, 410);
      }, opts.holdMs != null ? opts.holdMs : 110);
    }, 310);
  }

  function navigate(url, opts) {
    opts = opts || {};
    const isGameTarget = /game\.html/i.test(String(url || ''));
    const waitLoad = opts.waitLoad != null ? !!opts.waitLoad : isGameTarget;
    const loadingText = opts.loadingText || (isGameTarget ? '正在加载 3D 赛道与赛车模型...' : '正在切换场景...');
    try {
      sessionStorage.setItem(SS_KEY, JSON.stringify({
        kicker: opts.kicker || 'KISA RACING',
        title: opts.title || '载入中...',
        accent: opts.accent || '#E11D48',
        waitLoad,
        loadingText,
        ts: Date.now()
      }));
    } catch (_) {}
    if (busy) {
      window.location.href = url;
      return;
    }
    busy = true;
    const el = applyContent({
      kicker: opts.kicker,
      title: opts.title,
      accent: opts.accent,
      loadingText
    });
    const loadCls = waitLoad ? ' is-loading' : '';
    el.className = 'is-active' + loadCls;
    void el.offsetWidth;
    el.className = 'is-active state-cover' + loadCls;
    setTimeout(() => {
      window.location.href = url;
    }, 320);
  }

  function finishLoad(statusText) {
    if (!waitingForReady) return;
    waitingForReady = false;
    if (waitReleaseTimer) { clearTimeout(waitReleaseTimer); waitReleaseTimer = null; }
    if (waitPollTimer) { clearInterval(waitPollTimer); waitPollTimer = null; }
    if (statusText && loaderTextEl) loaderTextEl.textContent = statusText;
    // Wait 2 animation frames so GPU draws the freshly loaded 3D scene before curtain sweeps open!
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!overlayEl) return;
        overlayEl.className = 'is-active state-out';
        setTimeout(() => {
          if (overlayEl) overlayEl.className = '';
        }, 420);
      });
    });
  }

  function setLoadStatus(text) {
    if (loaderTextEl && text) loaderTextEl.textContent = text;
  }

  function startGameAssetLoadGate(opts) {
    const el = applyContent(opts);
    el.className = 'is-active state-instant is-loading';
    void el.offsetWidth;
    waitingForReady = true;
    const startTs = Date.now();
    const minHoldMs = 420; // keep spinner smooth & readable without flashing
    const maxHoldMs = 5500; // hard safety cap so it NEVER hangs!

    waitPollTimer = setInterval(() => {
      const carsOk = !!window.__kisaCustomCarsReady;
      const glbOk = !!window.__kisaGlbReady;
      const elapsed = Date.now() - startTs;
      if (carsOk && !glbOk) {
        setLoadStatus('赛车模型就绪 · 正在装配 3D 场馆与看台...');
      } else if (!carsOk && glbOk) {
        setLoadStatus('场馆装配就绪 · 正在涂装 3D 参赛赛车...');
      }
      if (carsOk && glbOk && elapsed >= minHoldMs) {
        finishLoad('赛场渲染就绪 · 准备发车！');
      }
    }, 60);

    waitReleaseTimer = setTimeout(() => {
      finishLoad('赛场就绪！');
    }, maxHoldMs);
  }

  function playArrivalReveal(opts, delayMs) {
    const el = applyContent(opts);
    el.className = 'is-active state-instant';
    void el.offsetWidth;
    setTimeout(() => {
      el.className = 'is-active state-out';
      setTimeout(() => {
        el.className = '';
      }, 420);
    }, delayMs || 120);
  }

  function initAutoReveal() {
    let payload = null;
    try {
      const raw = sessionStorage.getItem(SS_KEY);
      if (raw) {
        sessionStorage.removeItem(SS_KEY);
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - (parsed.ts || 0) < 12000) payload = parsed;
      }
    } catch (_) {}

    const isGamePage = !!document.getElementById('gl-canvas');
    if (payload) {
      if (payload.waitLoad && isGamePage) {
        startGameAssetLoadGate(payload);
      } else {
        playArrivalReveal(payload, 130);
      }
    } else if (isGamePage) {
      // Direct cold open of game.html (e.g., bookmark or F5 refresh): show sleek loading spinner until 3D cars/world finish!
      startGameAssetLoadGate({
        kicker: 'STARTING GRID',
        title: '正在进入赛道',
        accent: '#E11D48',
        loadingText: '正在加载 3D 赛道与赛车模型...'
      });
    }
    // Note: index.html cold load is handled by the dedicated AAA Boot Splash Screen (#boot-screen)!
  }

  if (document.body) {
    initAutoReveal();
  } else {
    document.addEventListener('DOMContentLoaded', initAutoReveal, { once: true });
  }

  window.KISATransition = {
    run,
    navigate,
    reveal: playArrivalReveal,
    finishLoad,
    setLoadStatus,
    hasIncomingPagePayload
  };
})();
