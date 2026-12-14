// E:\KISA_racing_open\js\tutorial.js
// AAA Spotlight Coach-Mark Interactive Onboarding Tour (First-Visit Only per Screen)
// Supports: 'slots' (Save Slots Modal), 'garage' (3D Garage), 'race' (Live Race HUD)

(function () {
  'use strict';

  const LS_KEY = 'kisa_tour_done_v1';
  let rootEl = null;
  let spotEl = null;
  let cardEl = null;
  let badgeEl = null;
  let dotsEl = null;
  let titleEl = null;
  let descEl = null;
  let btnNextEl = null;
  let btnSkipEl = null;

  let activeTour = null; // { id, steps, idx, onFinish }

  function loadDoneMap() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      const obj = raw ? JSON.parse(raw) : null;
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function markDone(id) {
    const m = loadDoneMap();
    m[id] = true;
    try { localStorage.setItem(LS_KEY, JSON.stringify(m)); } catch (_) {}
  }

  function isDone(id) {
    return !!loadDoneMap()[id];
  }

  function resetAll() {
    try { localStorage.removeItem(LS_KEY); } catch (_) {}
  }

  function ensureDom() {
    if (rootEl) return rootEl;
    const style = document.createElement('style');
    style.id = 'kisa-tour-style';
    style.textContent = `
      #kisa-tour-layer {
        position: fixed;
        inset: 0;
        z-index: 9300;
        display: none;
        pointer-events: auto;
        font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      }
      #kisa-tour-layer.open {
        display: block;
      }
      #kt-blocker {
        position: fixed;
        inset: 0;
        cursor: pointer;
        background: transparent;
      }
      #kt-spot {
        position: fixed;
        border-radius: 10px;
        border: 2px solid #38BDF8;
        box-shadow:
          0 0 0 9999px rgba(4, 7, 15, 0.78),
          0 0 28px rgba(56, 189, 248, 0.65),
          inset 0 0 18px rgba(56, 189, 248, 0.22);
        pointer-events: none;
        transition:
          left 0.30s cubic-bezier(0.2, 0.9, 0.25, 1),
          top 0.30s cubic-bezier(0.2, 0.9, 0.25, 1),
          width 0.30s cubic-bezier(0.2, 0.9, 0.25, 1),
          height 0.30s cubic-bezier(0.2, 0.9, 0.25, 1);
        animation: ktPulse 1.8s ease-in-out infinite;
      }
      @keyframes ktPulse {
        0%, 100% { border-color: #38BDF8; box-shadow: 0 0 0 9999px rgba(4, 7, 15, 0.78), 0 0 24px rgba(56, 189, 248, 0.60), inset 0 0 14px rgba(56, 189, 248, 0.18); }
        50%      { border-color: #BAE6FD; box-shadow: 0 0 0 9999px rgba(4, 7, 15, 0.78), 0 0 38px rgba(56, 189, 248, 0.90), inset 0 0 22px rgba(56, 189, 248, 0.32); }
      }
      #kt-card {
        position: fixed;
        width: min(352px, calc(100vw - 28px));
        padding: 16px 18px 15px;
        border-radius: 10px;
        background: linear-gradient(160deg, rgba(13, 19, 34, 0.97), rgba(7, 10, 18, 0.99));
        border: 1px solid rgba(125, 211, 252, 0.42);
        border-top: 3px solid #E11D48;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.12);
        color: #F8FAFC;
        pointer-events: auto;
        transition: left 0.28s cubic-bezier(0.2, 0.9, 0.25, 1), top 0.28s cubic-bezier(0.2, 0.9, 0.25, 1);
        animation: ktCardPop 0.24s cubic-bezier(0.18, 0.92, 0.25, 1) both;
      }
      @keyframes ktCardPop {
        0%   { opacity: 0; transform: translateY(10px) scale(0.96); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      .kt-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .kt-badge {
        font-size: 10.5px;
        font-weight: 900;
        letter-spacing: 0.14em;
        color: #38BDF8;
        text-transform: uppercase;
      }
      .kt-dots {
        display: flex;
        gap: 5px;
      }
      .kt-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.18);
        transition: all 0.2s ease;
      }
      .kt-dot.active {
        width: 18px;
        border-radius: 4px;
        background: linear-gradient(90deg, #E11D48, #38BDF8);
      }
      .kt-dot.done {
        background: #34D399;
      }
      .kt-title {
        font-size: 17px;
        font-weight: 900;
        color: #FFFFFF;
        margin-bottom: 6px;
        letter-spacing: 0.01em;
      }
      .kt-desc {
        font-size: 13px;
        line-height: 1.6;
        color: #CBD5E1;
        margin-bottom: 14px;
      }
      .kt-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .kt-skip {
        background: transparent;
        border: none;
        color: #94A3B8;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        padding: 5px 6px;
      }
      .kt-skip:hover { color: #E2E8F0; text-decoration: underline; }
      .kt-next {
        padding: 8px 18px;
        border-radius: 6px;
        border: 1px solid rgba(251, 113, 133, 0.72);
        background: linear-gradient(120deg, #E11D48, #F43F5E);
        color: #FFFFFF;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 6px 18px rgba(225, 29, 72, 0.42);
        transition: filter 0.12s ease, transform 0.10s ease;
      }
      .kt-next:hover { filter: brightness(1.12); transform: translateY(-1px); }
      .kt-hint {
        font-size: 10.5px;
        color: #64748B;
        margin-top: 8px;
        text-align: right;
      }
    `;
    document.head.appendChild(style);

    rootEl = document.createElement('div');
    rootEl.id = 'kisa-tour-layer';
    rootEl.innerHTML = `
      <div id="kt-blocker" title="点击任意处继续下一步"></div>
      <div id="kt-spot"></div>
      <div id="kt-card" role="dialog" aria-modal="true">
        <div class="kt-top">
          <span class="kt-badge" id="kt-badge">新手引导 · 1 / 1</span>
          <div class="kt-dots" id="kt-dots"></div>
        </div>
        <div class="kt-title" id="kt-title"></div>
        <div class="kt-desc" id="kt-desc"></div>
        <div class="kt-foot">
          <button type="button" class="kt-skip" id="kt-skip">跳过引导</button>
          <button type="button" class="kt-next" id="kt-next">下一步 →</button>
        </div>
        <div class="kt-hint">点击屏幕任意处或按 空格 / 回车 继续</div>
      </div>
    `;
    document.body.appendChild(rootEl);

    spotEl = rootEl.querySelector('#kt-spot');
    cardEl = rootEl.querySelector('#kt-card');
    badgeEl = rootEl.querySelector('#kt-badge');
    dotsEl = rootEl.querySelector('#kt-dots');
    titleEl = rootEl.querySelector('#kt-title');
    descEl = rootEl.querySelector('#kt-desc');
    btnNextEl = rootEl.querySelector('#kt-next');
    btnSkipEl = rootEl.querySelector('#kt-skip');

    rootEl.querySelector('#kt-blocker').addEventListener('click', () => advance());
    btnNextEl.addEventListener('click', e => { e.stopPropagation(); advance(); });
    btnSkipEl.addEventListener('click', e => { e.stopPropagation(); finish(); });

    window.addEventListener('resize', () => { if (activeTour) renderCurrentStep(); });
    window.addEventListener('keydown', e => {
      if (!activeTour) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        advance();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      }
    }, true);

    return rootEl;
  }

  function resolveTargetRect(step) {
    if (!step || !step.selector) return null;
    const sels = Array.isArray(step.selector) ? step.selector : [step.selector];
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= 10 && r.height >= 10 && r.bottom > 0 && r.right > 0) {
        return r;
      }
    }
    return null;
  }

  function positionCardNearRect(r) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = Math.min(352, vw - 28);
    const ch = cardEl.offsetHeight || 195;
    const gap = 16;
    const margin = 14;

    let left, top;
    if (!r) {
      left = (vw - cw) * 0.5;
      top = (vh - ch) * 0.5;
    } else if (vw - r.right >= cw + gap + margin) {
      // Place cleanly to the RIGHT of highlighted box
      left = r.right + gap;
      top = r.top + (r.height - ch) * 0.35;
    } else if (r.left >= cw + gap + margin) {
      // Place cleanly to the LEFT of highlighted box
      left = r.left - cw - gap;
      top = r.top + (r.height - ch) * 0.35;
    } else if (vh - r.bottom >= ch + gap + margin) {
      // Place BELOW
      left = r.left + (r.width - cw) * 0.5;
      top = r.bottom + gap;
    } else if (r.top >= ch + gap + margin) {
      // Place ABOVE
      left = r.left + (r.width - cw) * 0.5;
      top = r.top - ch - gap;
    } else {
      // Centered fallback for huge panels
      left = (vw - cw) * 0.5;
      top = Math.min(vh - ch - margin, Math.max(margin, r.top + 24));
    }

    left = Math.max(margin, Math.min(vw - cw - margin, left));
    top = Math.max(margin, Math.min(vh - ch - margin, top));
    cardEl.style.left = `${Math.round(left)}px`;
    cardEl.style.top = `${Math.round(top)}px`;
  }

  function renderCurrentStep() {
    if (!activeTour) return;
    const { steps, idx } = activeTour;
    const step = steps[idx];
    if (!step) { finish(); return; }

    const rect = resolveTargetRect(step);
    const pad = step.pad != null ? step.pad : 7;
    if (rect) {
      spotEl.style.display = '';
      spotEl.style.left = `${Math.max(4, rect.left - pad)}px`;
      spotEl.style.top = `${Math.max(4, rect.top - pad)}px`;
      spotEl.style.width = `${Math.min(window.innerWidth - 8, rect.width + pad * 2)}px`;
      spotEl.style.height = `${Math.min(window.innerHeight - 8, rect.height + pad * 2)}px`;
    } else {
      spotEl.style.display = 'none';
    }

    badgeEl.textContent = `新手引导 · ${idx + 1} / ${steps.length}`;
    dotsEl.innerHTML = steps.map((_, i) =>
      `<span class="kt-dot${i === idx ? ' active' : (i < idx ? ' done' : '')}"></span>`
    ).join('');
    titleEl.textContent = step.title || '';
    descEl.textContent = step.desc || '';
    btnNextEl.textContent = idx >= steps.length - 1 ? (step.doneText || '✅ 完成，开始体验！') : '下一步 →';

    // Re-trigger crisp pop animation
    cardEl.style.animation = 'none';
    void cardEl.offsetWidth;
    cardEl.style.animation = '';
    positionCardNearRect(rect);
  }

  function advance() {
    if (!activeTour) return;
    activeTour.idx++;
    while (activeTour.idx < activeTour.steps.length) {
      const st = activeTour.steps[activeTour.idx];
      if (!st.selector || resolveTargetRect(st)) break;
      activeTour.idx++;
    }
    if (activeTour.idx >= activeTour.steps.length) {
      finish();
    } else {
      renderCurrentStep();
    }
  }

  function finish() {
    if (!activeTour) return;
    const { id, onFinish } = activeTour;
    markDone(id);
    activeTour = null;
    if (rootEl) rootEl.classList.remove('open');
    if (typeof onFinish === 'function') {
      try { onFinish(); } catch (e) { console.error('[KISATutorial] onFinish error:', e); }
    }
  }

  function start(tourId, steps, opts) {
    opts = opts || {};
    if (!opts.force && isDone(tourId)) {
      if (typeof opts.onFinish === 'function') opts.onFinish();
      return false;
    }
    ensureDom();
    const validSteps = (steps || []).filter(st => !st.selector || resolveTargetRect(st));
    if (!validSteps.length) {
      markDone(tourId);
      if (typeof opts.onFinish === 'function') opts.onFinish();
      return false;
    }
    if (typeof opts.onStart === 'function') {
      try { opts.onStart(); } catch (_) {}
    }
    activeTour = {
      id: tourId,
      steps: validSteps,
      idx: 0,
      onFinish: opts.onFinish || null
    };
    rootEl.classList.add('open');
    renderCurrentStep();
    return true;
  }

  window.KISATutorial = {
    start,
    isDone,
    resetAll,
    isActive: () => !!activeTour
  };
})();
