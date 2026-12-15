// E:\KISA_racing\js\main.js
// Smart Broadcast Auto-Director + UI Controller + Interactive Subscription Pit-Stop Workflow

(function () {
  'use strict';

  const canvas3d = document.getElementById('gl-canvas');
  const hudCanvas = document.getElementById('hud-canvas');

  const urlParams = new URLSearchParams(window.location.search);
  const isTestArena = urlParams.get('arena') === 'test';
  document.body.classList.toggle('is-test-arena', isTestArena);

  // Mobile Touch Detection + Auto Low-GFX Thermal Safeguard (single bundle for PC + Mobile!)
  const isCoarseTouch = (() => {
    try {
      return (navigator.maxTouchPoints > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        ('ontouchstart' in window && window.innerWidth <= 1024);
    } catch (_) { return false; }
  })();
  const touchPref = (() => {
    const qp = urlParams.get('touch');
    if (qp === '1' || qp === 'on') return 'on';
    if (qp === '0' || qp === 'off') return 'off';
    try { return localStorage.getItem('kisa_touch_controls') || 'auto'; } catch (_) { return 'auto'; }
  })();
  let useTouchUI = (touchPref === 'on') || (touchPref === 'auto' && isCoarseTouch);
  document.body.classList.toggle('is-touch-ui', useTouchUI);
  try {
    if (isCoarseTouch && !localStorage.getItem('kisa_gfx')) {
      localStorage.setItem('kisa_gfx', 'low');
    }
  } catch (_) {}

  // Read Season / Rules / Laps from URL params + localStorage (written by index.html / menu.js)
  const seasonParam = urlParams.get('season'); // 's1' | 'custom' | null
  const customSeasonRaw = (() => {
    try {
      const s = localStorage.getItem('kisa_custom_season_v1');
      return s ? JSON.parse(s) : null;
    } catch (_) { return null; }
  })();
  const useCustomSeason = (seasonParam === 'custom') && customSeasonRaw && Array.isArray(customSeasonRaw.teams) && customSeasonRaw.teams.length > 0;
  const useSeason1Preset = (seasonParam === 's1') || (!seasonParam && !localStorage.getItem('kisa_teams_setup_v2') && !!window.KISA_SEASON1);

  const rulesParam = 'S2_BALANCED';
  const lapsParam = Number(urlParams.get('laps') || (useCustomSeason && customSeasonRaw.laps) || (() => {
    try { return localStorage.getItem('kisa_laps'); } catch (_) { return null; }
  })() || 5) || 5;

  function buildSimTeamsFromCustom(cs) {
    const mode = Number(cs.mode) === 1 ? 1 : 2;
    const enforceMode = cs.mode === 1 || cs.mode === 2;
    return cs.teams.slice(0, 12).map((t, idx) => {
      const carsSrc = Array.isArray(t.cars) && t.cars.length > 0 ? t.cars : [{ num: String(idx * 2 + 1).padStart(2, '0'), driver: `${t.short || 'T'}-1`, stats: { speed: 3, stability: 2, handling: 3, charge: 2 }, skill: 'nitro', control: 'ai' }];
      const carsList = (enforceMode ? carsSrc.slice(0, mode) : carsSrc.slice(0, 3)).map((c, ci) => ({
        num: c.num || String(idx * 2 + ci + 1).padStart(2, '0'),
        driver: c.driver || `${t.short || 'TM'}-${ci + 1}`,
        stats: Object.assign({ speed: 3, stability: 2, handling: 3, charge: 2 }, c.stats || {}),
        skill: c.skill || 'nitro',
        control: c.control === 'human' ? 'human' : 'ai',
        style: Object.assign({ apexBias: 0.92, brakeMargin: 0.99, aggro: 0.72 }, c.style || {})
      }));
      return {
        id: t.id || `team_${idx + 1}`,
        model: t.model || t.id || ['claude', 'deepseek', 'gpt', 'gemini', 'grok', 'doubao'][idx % 6],
        name: t.name || `车队 ${idx + 1}`,
        short: t.short != null ? String(t.short).trim() : '',
        principal: t.principal || t.name || `领队 ${idx + 1}`,
        primary: t.primary || '#38BDF8',
        secondary: t.secondary || '#0F172A',
        accent: t.accent || '#FACC15',
        pitQuotes: Array.isArray(t.pitQuotes) && t.pitQuotes.length ? t.pitQuotes : ['BOX BOX！进站换胎！'],
        scriptNotes: t.scriptNotes || '',
        cars: carsList
      };
    });
  }

  const simInitOpts = {
    rules: rulesParam,
    laps: lapsParam
  };
  if (useCustomSeason) {
    simInitOpts.teams = buildSimTeamsFromCustom(customSeasonRaw);
  }

  const track = isTestArena ? window.KISATrack.buildTestTrack() : window.KISATrack.buildTrack();
  const sim = window.KISASim.createSimulation(track, simInitOpts);
  try {
    const savedSens = Number(localStorage.getItem('kisa_steer_sens'));
    if (Number.isFinite(savedSens) && savedSens >= 0.45 && savedSens <= 1.7) {
      sim.state.steerSensitivity = savedSens;
    }
  } catch (_) {}
  let currentBgmStage = 'race';
  window.KISABgm?.play('race', 0.9);
  const renderer = window.KISARenderer3D.createRenderer(canvas3d, hudCanvas, track, sim);
  const audio = window.KISAAudio ? window.KISAAudio.createAudioEngine() : null;
  const replay = window.KISAStudio.createReplayRecorder(track, sim);
  window.__kisaDebug = { track, sim, replay, audio, isTestArena, renderer, simInitOpts };

  // Display active ruleset badge in top bar
  const elRulesTag = document.getElementById('rules-tag');
  if (elRulesTag && sim.RULES) {
    elRulesTag.textContent = `${sim.RULES.label} · ${sim.state.totalLaps}圈`;
    elRulesTag.classList.toggle('is-classic', sim.RULES.id === 'S1_CLASSIC');
  }

  // Helper: apply bundled Season 1 final scripts (v3, Gemini v2) to a team index
  function applySeason1TeamCode(teamIdx, s1Key, applyCarsMeta) {
    const s1 = window.KISA_SEASON1 && window.KISA_SEASON1.teams && window.KISA_SEASON1.teams[s1Key];
    if (!s1 || !Array.isArray(s1.versions) || s1.versions.length === 0) return false;
    const latest = s1.versions[s1.versions.length - 1];
    const quotes = s1.versions.map(v => v.principalQuote).filter(Boolean).reverse();
    const setup = {
      script: latest.script,
      scriptNotes: latest.scriptNotes || '',
      principalQuotes: quotes
    };
    if (applyCarsMeta && Array.isArray(latest.cars)) {
      setup.cars = latest.cars;
    }
    try {
      sim.applyTeamSetup(teamIdx, setup, { skipValidation: true });
      sim.setTeamCodeVersion(teamIdx, latest.version || s1.versions.length);
      return true;
    } catch (e) {
      console.warn('[KISA] 加载第一届脚本失败:', s1Key, e);
      return false;
    }
  }

  // Persist 6 AI Teams' Custom Setups & 2-Attempt Proving Ground Scores across Test Arena <-> Grand Prix Finals!
  const LS_TEAMS_KEY = 'kisa_teams_setup_v2';
  const LS_EXAM_KEY = 'kisa_test_exam_records_v2';

  function loadPersistedTeams() {
    try {
      const raw = localStorage.getItem(LS_TEAMS_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      const failed = [];
      arr.forEach((entry, idx) => {
        if (!entry || !sim.teams[idx]) return;
        // Drop legacy pre-blind-rule scripts that still reference removed obs.idealOffset / obs.refSpeed
        if (entry.script && /\bobs\s*\.\s*(idealOffset|refSpeed)\b/.test(entry.script)) {
          entry = Object.assign({}, entry, { script: null });
        }
        // No AI code saved for this team yet: it stays on the built-in AI with the default cars
        // (re-applying it would only hit the "sample script is not AI code" check and raise a false alarm).
        if (entry.script) {
          try {
            sim.applyTeamSetup(idx, entry);
          } catch (e) {
            // Saved script fails the (stricter) multi-scenario dry run: still load it, so the team keeps ITS OWN code
            // (runtime errors then show up as limp mode + error count instead of silently using the built-in AI).
            try {
              sim.applyTeamSetup(idx, entry, { skipValidation: true });
              failed.push(`${sim.teams[idx].name}：${e.message}`);
            } catch (e2) {
              failed.push(`${sim.teams[idx].name}：脚本无法加载，已回退为默认脚本（${e2.message}）`);
            }
          }
        }
      });
      if (failed.length) {
        setTimeout(() => alert(`⚠️ 以下车队保存的脚本未通过试运行，比赛中遇到对应场景会报错并进入安全慢行：\n\n${failed.join('\n\n')}\n\n建议把报错发给对应 AI 修复后重新导入。`), 300);
      }
    } catch (e) {}
  }

  // Grand Prix starting order = total time each AI spent rewriting its code after the two 科目三 reports
  // (v2 round + v3 round; each round runs from sending the report until the code imported successfully, bug-fix
  // rounds included), fastest first. Teams with fewer timed rounds go behind; teams without any time behind them,
  // ordered by 科目三 best score, then by lot.
  function applyGridOrderFromExams() {
    const timed = [];
    const scored = [];
    const rest = [];
    sim.teams.forEach((tm, idx) => {
      const rec = examRecords[idx];
      const rounds = rec ? examRoundsTimed(rec) : 0;
      if (rounds > 0) timed.push({ idx, rounds, sec: examTotalSec(rec) });
      else if (rec && rec.bestScore != null) scored.push({ idx, score: rec.bestScore });
      else rest.push(idx);
    });
    timed.sort((a, b) => b.rounds - a.rounds || a.sec - b.sec || Math.random() - 0.5);
    scored.sort((a, b) => b.score - a.score || Math.random() - 0.5);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    const order = timed.map(t => t.idx).concat(scored.map(s => s.idx), rest);
    sim.setGridOrder(order);
    console.info('[KISA] 正赛发车顺序（按 v2+v3 两轮改代码总用时，越快越靠前）：', order.map(i => {
      const rec = examRecords[i];
      const rounds = rec ? examRoundsTimed(rec) : 0;
      return `${sim.teams[i].name}${rounds ? `(${Math.round(examTotalSec(rec))}s/${rounds}轮)` : ''}`;
    }).join(' > '));
    return order;
  }

  // ---- 科目三 records: per-round AI rewrite time, number of code versions handed in, code version label ----
  function freshExamRecord() {
    return {
      attemptsUsed: 0, bestScore: null, bestGrade: null, lastResult: null,
      results: [],                 // [test 1 result, test 2 result]
      roundSec: [null, null],      // AI rewrite time: [v2 round, v3 round]
      roundSaved: [false, false],  // a changed setup was saved in that round (-> code version label)
      submits: [0, 0, 0],          // different code versions handed in: [v1, v2 round, v3 round], failed ones included
      lastSubmitHash: '',
      timerRound: 0                // the round whose stopwatch was started by copying its report
    };
  }

  function normalizeExamRecord(raw) {
    const rec = Object.assign(freshExamRecord(), raw || {});
    const fix = (arr, len, def) => Array.from({ length: len }, (_, k) => (Array.isArray(arr) && arr[k] != null ? arr[k] : def));
    rec.roundSec = fix(rec.roundSec, 2, null);
    rec.roundSaved = fix(rec.roundSaved, 2, false);
    rec.submits = fix(rec.submits, 3, 0);
    rec.results = Array.isArray(rec.results) ? rec.results : [];
    // records written before the two-report format only had the v2 time
    if (rec.roundSec[0] == null && Number(rec.v2ResponseSec) > 0) { rec.roundSec[0] = Number(rec.v2ResponseSec); rec.roundSaved[0] = true; }
    delete rec.v2ResponseSec;
    return rec;
  }

  function examRoundsTimed(rec) {
    return (rec.roundSec || []).filter(v => Number(v) > 0).length;
  }

  function examTotalSec(rec) {
    return (rec.roundSec || []).reduce((a, v) => a + (Number(v) > 0 ? Number(v) : 0), 0);
  }

  // v1 = first import, +1 for each 科目三 round in which a changed setup was saved (v2, v3)
  function syncCodeVersions() {
    sim.teams.forEach((tm, i) => {
      const rec = examRecords[i];
      sim.setTeamCodeVersion(i, 1 + (rec ? rec.roundSaved.filter(Boolean).length : 0));
    });
  }

  function teamSetupSignature(teamIdx) {
    const tm = sim.teams[teamIdx];
    const cars = sim.cars.filter(c => c.teamIdx === teamIdx).sort((a, b) => a.carIndexInTeam - b.carIndexInTeam)
      .map(c => [c.stats.speed, c.stats.stability, c.stats.handling, c.stats.charge, c.skillId]);
    return `${tm.customCodeStr}|${JSON.stringify(cars)}`;
  }

  function hashText(s) {
    const str = String(s || '').trim();
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return `${str.length}:${h}`;
  }

  // Count every different code version an AI handed in (including ones that failed the dry run), per round.
  // Pressing save again on the same code, or saving the code the team already runs, does not count.
  function countSubmission(teamIdx, text) {
    const rec = examRecords[teamIdx];
    if (!rec || !String(text || '').trim()) return;
    const round = Math.min(2, rec.attemptsUsed || 0);
    if (!isTestArena && round > 0) return; // only the pre-race rounds (v2 / v3 are written in the test arena)
    const h = hashText(text);
    if (h === rec.lastSubmitHash || h === hashText(sim.teams[teamIdx].customCodeStr)) return;
    rec.lastSubmitHash = h;
    rec.submits[round] = (rec.submits[round] || 0) + 1;
    saveExamRecords(examRecords);
  }

  function savePersistedTeams() {
    try {
      const arr = sim.teams.map((tm, idx) => {
        const tCars = sim.cars.filter(c => c.teamIdx === idx).sort((a, b) => a.carIndexInTeam - b.carIndexInTeam);
        return {
          principalQuotes: (tm.aiQuotes || []).slice(), // every BOX BOX line the AI wrote (v3, v2, v1)
          scriptNotes: tm.scriptNotes,
          cars: tCars.map(c => ({ driver: c.driver, stats: Object.assign({}, c.stats), skill: c.skillId })),
          // Only persist custom script if the user actually imported one; otherwise keep null so built-in AI runs cleanly
          script: tm.customScriptFn ? tm.customCodeStr : null
        };
      });
      localStorage.setItem(LS_TEAMS_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  function loadExamRecords() {
    try {
      const raw = localStorage.getItem(LS_EXAM_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sim.teams.map((_, idx) => normalizeExamRecord(parsed[idx]));
      }
    } catch (e) {}
    return sim.teams.map(() => freshExamRecord());
  }

  function saveExamRecords(recs) {
    try { localStorage.setItem(LS_EXAM_KEY, JSON.stringify(recs)); } catch (e) {}
  }

  let examRecords = loadExamRecords();
  if (useCustomSeason) {
    // Load each custom team's configured AI source (custom script / Season 1 preset / built-in AI)
    customSeasonRaw.teams.slice(0, sim.teams.length).forEach((t, idx) => {
      const src = t.driverSource || (t.script && t.script.trim().length > 15 ? 'custom' : 'builtin');
      if (src === 'season1') {
        const key = t.season1Team || t.id || 'claude';
        applySeason1TeamCode(idx, key, false);
      } else if (src === 'custom' && t.script && t.script.trim().length > 15) {
        try {
          sim.applyTeamSetup(idx, {
            script: t.script,
            scriptNotes: t.scriptNotes || '',
            principalQuotes: Array.isArray(t.pitQuotes) ? t.pitQuotes : []
          }, { skipValidation: true });
          sim.setTeamCodeVersion(idx, t.scriptVersion || 1);
        } catch (e) {
          console.warn('[KISA] 自定义脚本加载失败，回退内置AI:', t.name, e);
        }
      }
    });
    if (!isTestArena) sim.restartRace();
  } else if (useSeason1Preset && window.KISA_SEASON1) {
    // Load Season 1 final AI codes (v3, Gemini v2) directly!
    sim.teams.forEach((tm, idx) => {
      applySeason1TeamCode(idx, tm.id, true);
    });
    if (!isTestArena) sim.restartRace();
  } else {
    loadPersistedTeams();
    syncCodeVersions();
    if (!isTestArena) applyGridOrderFromExams();
  }

  // Detect Human-Locked Mode: if any car in Garage was set to control === 'human',
  // the player is locked to driving THAT single car for the entire race (all other cars run AI).
  // If ALL cars are 'ai', the player can freely toggle test-drive (E) on any car and hand control back to AI.
  const lockedHumanCar = !isTestArena ? (sim.cars.find(c => c.control === 'human') || null) : null;
  const lockedHumanCarId = lockedHumanCar ? lockedHumanCar.id : null;
  function enforceLockedHumanControl() {
    if (lockedHumanCarId == null) return;
    sim.cars.forEach(c => { c.isPlayerControlled = (c.id === lockedHumanCarId); });
    director.focusCarId = lockedHumanCarId;
    director.manualFocusId = lockedHumanCarId;
  }

  // Camera & Director State
  const director = {
    mode: 'auto', // 'auto' | 'broadcast' | 'closeup' | 'junction' | 'overview' | 'drive'
    pixelMode: false,
    manualFocusId: null,
    focusCarId: 0,
    prevFocusCarId: -1,
    prevShotKind: '',
    autoCloseUpTimer: 0,
    autoJunctionTimer: 0,
    junctionAnchorS: null,
    junctionHoldTimer: 0,
    autoSwitchCooldown: 7.5,
    smoothElev: 0,
    eye: [-85, 58, -150],
    target: [-35, 1.0, -210],
    fovRad: 32 * Math.PI / 180,
    smoothDirX: 1,
    smoothDirZ: 0,
    autoKind: 'broadcast',   // current auto-director angle (see AUTO_SHOT_SECONDS)
    shotsOnFocus: 0,
    tracksidePostIdx: -1,
    sideSign: 1,
    rigHeading: null,
    currentShot: 'broadcast',
    rearMirrorHold: false,
    _prevRearHold: false
  };

  const replayState = {
    active: false,
    playing: true,
    speed: 1.0,
    currentRt: 0,
    fastSimRunning: false
  };

  const exportState = {
    active: false,
    includeHud: true,
    currentRt: 0,
    endRt: 0,
    startRt: 0,
    canvas: null,
    ctx: null,
    recorder: null,
    chunks: [],
    videoTrack: null,
    mimeInfo: null
  };

  // DOM References
  const elLap = document.getElementById('lap-text');
  const elClock = document.getElementById('clock-text');
  const elWeatherTag = document.getElementById('weather-tag');
  const elCamTag = document.getElementById('cam-tag');
  const elGlobalBanner = document.getElementById('global-alert-banner');
  const elGlobalTitle = document.getElementById('global-alert-title');
  const elGlobalSub = document.getElementById('global-alert-sub');
  const elCutoffPill = document.getElementById('gp-cutoff-pill');
  const elTowerRows = document.getElementById('tower-rows');
  const elTowerTitle = document.getElementById('tower-title');
  const elTowerGapTitle = document.getElementById('tower-gap-title');
  const elRadioStack = document.getElementById('radio-stack');

  const elTeleDriver = document.getElementById('tele-driver');
  const elTeleQuota = document.getElementById('tele-quota');
  const elTeleSpeed = document.getElementById('tele-speed');
  const elTeleSurface = document.getElementById('tele-surface');
  const elLblTire = document.getElementById('lbl-tire');
  const elBarTire = document.getElementById('bar-tire');
  const elValTire = document.getElementById('val-tire');
  const elBarHp = document.getElementById('bar-hp');
  const elValHp = document.getElementById('val-hp');
  const elRfCard = document.getElementById('rf-rank-card');
  const elLblSkill = document.getElementById('lbl-skill');
  const elBarSkill = document.getElementById('bar-skill');
  const elValSkill = document.getElementById('val-skill');
  const elBarDrift = document.getElementById('bar-drift');
  const elValDrift = document.getElementById('val-drift');
  const elGearCluster = document.getElementById('gear-cluster');
  const elGearLadder = document.getElementById('gear-ladder');
  const gearCells = elGearLadder ? Array.from(elGearLadder.querySelectorAll('.gl-cell')) : [];
  const elTeleGearMode = document.getElementById('tele-gear-mode');
  const elBarRpm = document.getElementById('bar-rpm');
  const elValRpm = document.getElementById('val-rpm');
  const elDriveKeysBar = document.getElementById('drive-keys-bar');
  const elMoreDrawer = document.getElementById('more-tools-drawer');
  const elTeleStats = document.getElementById('tele-stats');

  elGearCluster?.addEventListener('click', () => {
    sim.state.playerInput.toggleGearMode = true;
  });

  const elPitBackdrop = document.getElementById('pit-modal-backdrop');
  const elModalTitle = document.getElementById('modal-car-title');
  const elPitPrompt = document.getElementById('pit-prompt-box');
  const elPitCode = document.getElementById('pit-code-box');
  const elPitSlider = document.getElementById('pit-mins-slider');
  const elPitMinsVal = document.getElementById('pit-mins-val');
  const elPitWaitPreview = document.getElementById('pit-wait-preview');
  const btnTireSlick = document.getElementById('btn-tire-slick');
  const btnTireWet = document.getElementById('btn-tire-wet');
  let selectedModalTire = 'slick';

  // Build 14 Timing Tower DOM rows once for zero-GC fast updates
  const rowEls = [];
  for (let i = 0; i < sim.cars.length; i++) {
    const row = document.createElement('div');
    row.className = 'tower-row';
    row.innerHTML = `
      <span class="pos-num">P1</span>
      <span class="team-stripe"></span>
      <span class="driver-cell"><span class="team-abbr"></span><span class="drv-name"></span> <span class="skill-badge"></span></span>
      <span class="tire-pill">100%</span>
      <span class="hp-pill">🛠100</span>
      <span class="gap-cell">LEADER</span>
      <span class="tower-team-callout"></span>
    `;
    row.addEventListener('click', () => {
      if (performance.now() - (window.__kisaTowerJustExpandedAt || 0) < 280) return;
      const cid = Number(row.dataset.carId);
      if (Number.isNaN(cid)) return;
      if (lockedHumanCarId != null) {
        if (cid !== lockedHumanCarId) {
          sim.state.globalAlert = {
            kind: 'items',
            title: `🔒 人类锁定驾驶模式 · 全程操控 #${lockedHumanCar.num} ${lockedHumanCar.driver}`,
            sub: '车库已将该车设为人类操控，不可切换操控其他 AI 赛车（全 AI 阵容才支持自由试驾切换）',
            ttl: 2.6,
            maxTtl: 2.6,
            locators: []
          };
        }
        enforceLockedHumanControl();
        return;
      }
      const wasDriving = sim.cars.some(c => c.isPlayerControlled);
      if (wasDriving) {
        director.manualFocusId = cid;
        director.focusCarId = cid;
        sim.cars.forEach(c => { c.isPlayerControlled = (c.id === cid); });
        syncDriveBtnUI();
        return;
      }
      if (replayState.active && typeof handleReplayTowerCarClick === 'function') {
        handleReplayTowerCarClick(cid);
        return;
      }
      director.manualFocusId = cid;
      director.focusCarId = cid;
    });
    elTowerRows.appendChild(row);
    rowEls.push(row);
  }

  // Camera Mode Buttons (always blur after click so Space key never re-clicks a focused toolbar button!)
  const camBtns = document.querySelectorAll('[data-cam]');
  camBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      btn.blur();
      if (lockedHumanCarId != null) {
        enforceLockedHumanControl();
        director.mode = btn.dataset.cam === 'auto' ? 'drive' : btn.dataset.cam;
        syncDriveBtnUI();
        syncModeButtons();
        return;
      }
      sim.cars.forEach(c => { c.isPlayerControlled = false; });
      director.mode = btn.dataset.cam;
      if (director.mode === 'auto') director.manualFocusId = null;
      syncDriveBtnUI();
      syncModeButtons();
    });
  });

  const btnDrive = document.getElementById('btn-drive');
  const btnBoxToggle = document.getElementById('btn-box-toggle');
  const elPitAssistPill = document.getElementById('pit-assist-pill');
  const elPitDrawer = document.getElementById('pit-right-drawer');
  const elPrdCarTitle = document.getElementById('prd-car-title');
  const elPrdQuota = document.getElementById('prd-quota');
  const elPrdCurTire = document.getElementById('prd-cur-tire');
  const elPrdCurHp = document.getElementById('prd-cur-hp');
  const elPrdCurWx = document.getElementById('prd-cur-wx');
  const elPrdConfigView = document.getElementById('prd-config-view');
  const elPrdProgressView = document.getElementById('prd-progress-view');
  const elPrdRepairChk = document.getElementById('prd-repair-chk');
  const elPrdRepairSec = document.getElementById('prd-repair-sec');
  const elPrdRepairSub = document.getElementById('prd-repair-sub');
  const elPrdTotalSec = document.getElementById('prd-total-sec');
  const elPrdConfirmBtn = document.getElementById('prd-confirm-btn');
  const elPrdProgTitle = document.getElementById('prd-prog-title');
  const elPrdProgFill = document.getElementById('prd-prog-fill');
  const elPrdProgDetail = document.getElementById('prd-prog-detail');
  const elPrdProgRem = document.getElementById('prd-prog-rem');
  const elPrdProgFoot = document.getElementById('prd-prog-foot');
  const prdTireBtns = Array.from(document.querySelectorAll('#pit-right-drawer .prd-opt-btn[data-tire]'));
  const playerPitSelection = { tire: 'medium', repair: true };
  let playerPitServicingCarId = null;

  function tireMetaOf(t) {
    if (sim.getTireMeta) return sim.getTireMeta(t);
    const map = {
      soft:   { icon: '🔴', name: '软胎',   short: '软', color: '#F43F5E' },
      medium: { icon: '🟡', name: '中性胎', short: '中', color: '#FACC15' },
      hard:   { icon: '⚪', name: '硬胎',   short: '硬', color: '#E2E8F0' },
      wet:    { icon: '🔵', name: '全雨胎', short: '雨', color: '#38BDF8' }
    };
    return map[t === 'slick' ? 'medium' : t] || map.medium;
  }

  function updatePlayerPitDrawerPreview(car) {
    if (!car) return;
    const tireSec = playerPitSelection.tire === 'keep' ? 0.0 : 6.0;
    const repRaw = sim.pitRepairSeconds ? sim.pitRepairSeconds(car) : Math.max(0, 100 - car.carHealth) / 10;
    const needRep = repRaw >= 0.08;
    const repSec = (playerPitSelection.repair && needRep) ? repRaw : 0.0;
    const total = Math.max(2.5, tireSec + repSec);
    if (elPrdRepairSec) elPrdRepairSec.textContent = needRep ? `+${repRaw.toFixed(1)}s` : '已满血';
    if (elPrdRepairSub) elPrdRepairSub.textContent = needRep ? `当前耐久 ${Math.round(car.carHealth)}%，勾选可恢复至 100%` : '车身完好无损，无需维修';
    if (elPrdTotalSec) elPrdTotalSec.textContent = `${total.toFixed(1)} 秒`;
    prdTireBtns.forEach(b => b.classList.toggle('active', b.dataset.tire === playerPitSelection.tire));
    if (elPrdRepairChk) elPrdRepairChk.checked = !!playerPitSelection.repair;
  }

  function openPlayerPitDrawer(car) {
    if (!elPitDrawer || !car) return;
    const isWetWx = sim.state.weather === 'rain' || sim.state.weather === 'rain_warn' || sim.state.trackWetness > 0.34;
    const lapsLeft = Math.max(1, (sim.state.totalLaps || 5) - (car.lap || 1));
    const recTire = isWetWx ? 'wet' : (lapsLeft <= 2 ? 'soft' : (lapsLeft === 3 ? 'medium' : 'hard'));
    playerPitSelection.tire = recTire;
    playerPitSelection.repair = car.carHealth < 96;
    playerPitServicingCarId = null;

    const curTm = tireMetaOf(car.tireCompound);
    if (elPrdCarTitle) elPrdCarTitle.textContent = `#${car.num} ${car.driver}`;
    if (elPrdQuota) elPrdQuota.textContent = `进站 ${car.team.pitStopsLeft ?? 0}/3`;
    if (elPrdCurTire) elPrdCurTire.textContent = `${curTm.icon} ${curTm.name} ${Math.round(car.tireHealth)}%`;
    if (elPrdCurHp) elPrdCurHp.textContent = `${Math.round(car.carHealth)}%`;
    if (elPrdCurWx) {
      elPrdCurWx.textContent = sim.state.weather === 'rain'
        ? '🌧️ 降雨湿滑'
        : (sim.state.weather === 'rain_warn' ? '🌦️ 即将降雨' : '☀️ 晴朗干地');
    }
    ['soft', 'medium', 'hard', 'wet'].forEach(k => {
      const tag = document.getElementById(`prd-rec-${k}`);
      if (tag) tag.style.display = (k === recTire) ? 'inline-block' : 'none';
    });

    if (elPrdConfigView) elPrdConfigView.style.display = '';
    if (elPrdProgressView) elPrdProgressView.style.display = 'none';
    updatePlayerPitDrawerPreview(car);
    elPitDrawer.classList.add('open');
    document.body.classList.add('is-pit-drawer-open');
  }

  function confirmPlayerPitDrawer() {
    const car = sim.state.pendingPitCar;
    if (!car || !car.isPlayerControlled) return;
    const res = sim.applyPlayerPitService(car, {
      tireAction: playerPitSelection.tire,
      repair: playerPitSelection.repair
    });
    sim.state.pendingPitCar = null;
    sim.state.racePhase = 'racing';
    playerPitServicingCarId = car.id;
    const newTm = tireMetaOf(car.tireCompound);
    if (elPrdQuota) elPrdQuota.textContent = `进站 ${car.team.pitStopsLeft ?? 0}/3`;
    if (elPrdCurTire) elPrdCurTire.textContent = `${newTm.icon} ${newTm.name} ${Math.round(car.tireHealth)}%`;
    if (elPrdCurHp) elPrdCurHp.textContent = `${Math.round(car.carHealth)}%`;
    if (elPrdConfigView) elPrdConfigView.style.display = 'none';
    if (elPrdProgressView) elPrdProgressView.style.display = '';
    if (elPrdProgTitle) elPrdProgTitle.textContent = '🔧 技师团队正在全力作业...';
    const tireLbl = res.tireAction === 'keep' ? '保留原胎' : `更换${newTm.icon}${newTm.name}`;
    if (elPrdProgDetail) elPrdProgDetail.textContent = res.doRepair ? `${tireLbl} + 车身维修` : tireLbl;
    if (elPrdProgFoot) elPrdProgFoot.textContent = car.playerPitAuto ? '🤖 自动接管：作业完成后自动驶出维修站' : '🎮 手动模式：作业完成后踩 W 驶出维修站';
  }

  prdTireBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      playerPitSelection.tire = btn.dataset.tire || 'slick';
      updatePlayerPitDrawerPreview(sim.state.pendingPitCar);
    });
  });
  elPrdRepairChk?.addEventListener('change', () => {
    playerPitSelection.repair = !!elPrdRepairChk.checked;
    updatePlayerPitDrawerPreview(sim.state.pendingPitCar);
  });
  elPrdConfirmBtn?.addEventListener('click', confirmPlayerPitDrawer);

  function triggerPlayerBoxToggle() {
    const pCar = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
    if (!pCar || isTestArena || !sim.togglePlayerBox) return;
    const r = sim.togglePlayerBox(pCar);
    if (!r.ok) {
      sim.state.globalAlert = {
        kind: 'items',
        title: `🔧 无法切换 BOX：${r.reason}`,
        sub: pCar.playerPitPhase === 'in_lane' ? '你已在维修通道内：按 E 自动接管，或手动停入发光车位框' : '请确认剩余进站次数及当前圈数',
        ttl: 2.2,
        maxTtl: 2.2,
        locators: []
      };
    } else if (r.wantsPit) {
      sim.state.globalAlert = {
        kind: 'items',
        title: '🟢 BOX 进站已开启 · 维修通道闸门抬起',
        sub: '沿主直道右侧开进维修区（进站前可再按 Q 取消）；进入通道后按 E 可自动接管进出站！',
        ttl: 3.0,
        maxTtl: 3.0,
        locators: []
      };
    } else {
      sim.state.globalAlert = {
        kind: 'items',
        title: '⚪ 已取消本圈 BOX 进站',
        sub: '随时可再按 Q 或点下方 BOX 按钮重新开启',
        ttl: 1.8,
        maxTtl: 1.8,
        locators: []
      };
    }
    syncDriveBtnUI();
  }
  btnBoxToggle?.addEventListener('click', () => {
    btnBoxToggle.blur();
    const pCar = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
    if (pCar && pCar.playerPitPhase === 'in_lane' && sim.engagePlayerPitAutopilot) {
      if (sim.engagePlayerPitAutopilot(pCar)) {
        sim.state.globalAlert = {
          kind: 'items',
          title: '🤖 维修站自动接管已开启',
          sub: '系统正精准引导进入本队维修框，作业完成后将自动驶出汇入赛道',
          ttl: 2.6,
          maxTtl: 2.6,
          locators: []
        };
      }
      return;
    }
    triggerPlayerBoxToggle();
  });

  function syncDriveBtnUI() {
    if (lockedHumanCarId != null) {
      btnDrive.classList.add('active', 'is-locked-human');
      btnDrive.textContent = `🔒 驾驶 #${lockedHumanCar.num}`;
      btnDrive.title = '车库已设为人类锁定驾驶，全程控制本车（点击回到追尾驾驶视角）';
      elDriveKeysBar?.classList.add('open');
      if (btnBoxToggle) btnBoxToggle.style.display = isTestArena ? 'none' : '';
      return;
    }
    const pCar = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest);
    if (pCar) {
      btnDrive.classList.add('active');
      btnDrive.textContent = `🏎️ 交回 AI (T)`;
      elDriveKeysBar?.classList.add('open');
      if (btnBoxToggle) btnBoxToggle.style.display = isTestArena ? 'none' : '';
    } else {
      btnDrive.classList.remove('active');
      btnDrive.textContent = '🏎️ 接管试驾 (T)';
      elDriveKeysBar?.classList.remove('open');
      if (btnBoxToggle) btnBoxToggle.style.display = 'none';
    }
  }

  function setPlayerDriveMode(enabling) {
    btnDrive.blur();
    if (lockedHumanCarId != null) {
      enforceLockedHumanControl();
      director.mode = 'drive';
      syncDriveBtnUI();
      syncModeButtons();
      return;
    }
    if (enabling) {
      if (replayState.active) exitReplayMode();
      if (replayState.fastSimRunning) replayState.fastSimRunning = false;
      if (sim.state.racePhase === 'finished') {
        if (isTestArena) {
          const tIdx = sim.state.testExam ? sim.state.testExam.teamIdx : 0;
          sim.startTestTrackExam(tIdx, 1, true);
        } else {
          sim.restartRace();
        }
        replay.reset();
        replay.captureStep();
      }
      if (sim.state.racePhase === 'countdown' && sim.state.countdown > 0.6) {
        sim.state.countdown = 0.55; // Snappy green light when user jumps in to drive!
      }
      const targetId = (isTestArena && sim.state.testExam) ? sim.state.testExam.carId : director.focusCarId;
      const focusCar = sim.cars[targetId] || sim.cars.find(c => !c.hiddenInTest) || sim.cars[0];
      sim.cars.forEach(c => { c.isPlayerControlled = false; });
      focusCar.isPlayerControlled = true;
      director.focusCarId = focusCar.id;
      director.manualFocusId = focusCar.id;
      director.mode = 'drive';
      sim.state.globalAlert = {
        kind: 'items',
        title: `🎮 已接管手动驾驶 · #${focusCar.num} ${focusCar.driver}`,
        sub: 'W油门 · S刹车/倒车 · A/D转向 · 空格漂移 · E技能/进站接管 · Q预约BOX进站 · Shift/Ctrl升降档 · R切AT/MT',
        ttl: 3.4,
        maxTtl: 3.4,
        locators: []
      };
    } else {
      sim.cars.forEach(c => { c.isPlayerControlled = false; });
      director.mode = isTestArena ? 'closeup' : 'auto';
      if (!isTestArena) director.manualFocusId = null;
      setMouseSteer(false);
    }
    syncDriveBtnUI();
    syncModeButtons();
  }

  // ---- Tap-to-Expand Leaderboard & Minimap (Game stays LIVE without pausing; tap outside to collapse!) ----
  const elTouchTower = document.getElementById('timing-tower');
  window.__kisaMinimapExpanded = false;

  if (elTouchTower) {
    elTouchTower.addEventListener('pointerdown', e => {
      if (!document.body.classList.contains('is-touch-ui')) return;
      if (!elTouchTower.classList.contains('is-expanded')) {
        // First tap on compact leaderboard -> smoothly expand without pausing race!
        elTouchTower.classList.add('is-expanded');
        window.__kisaTowerJustExpandedAt = performance.now();
        window.__kisaMinimapExpanded = false;
        e.stopPropagation();
      } else if (e.target.closest('.tower-header')) {
        // Tapping header while expanded collapses it immediately
        elTouchTower.classList.remove('is-expanded');
        e.stopPropagation();
      }
    }, true);
  }

  document.addEventListener('pointerdown', e => {
    // Never hijack multi-touch driving pedals / joystick!
    if (e.target && e.target.closest && e.target.closest('#touch-controls-layer')) return;

    const inTower = !!(elTouchTower && elTouchTower.contains(e.target));
    const mr = window.__kisaMinimapRect;
    const inMinimap = !!(mr &&
      e.clientX >= mr.x && e.clientX <= mr.x + mr.w &&
      e.clientY >= mr.y && e.clientY <= mr.y + mr.h &&
      !(e.target && e.target.closest && e.target.closest('#top-nav-pill, #pit-right-drawer, .modal-backdrop.open')));

    if (inMinimap) {
      window.__kisaMinimapExpanded = !window.__kisaMinimapExpanded;
      if (window.__kisaMinimapExpanded && elTouchTower) elTouchTower.classList.remove('is-expanded');
      return;
    }

    // Tap anywhere else on screen -> auto-collapse expanded leaderboard & expanded minimap!
    if (!inTower && elTouchTower && elTouchTower.classList.contains('is-expanded')) {
      elTouchTower.classList.remove('is-expanded');
    }
    if (window.__kisaMinimapExpanded) {
      window.__kisaMinimapExpanded = false;
    }
  });

  // ---- Multi-Touch Mobile Motorsport Gamepad Wiring (independent pointerIds -> zero finger conflict!) ----
  document.getElementById('btn-rotate-dismiss')?.addEventListener('click', () => {
    document.body.classList.add('rotate-dismissed');
  });
  const elTouchLayer = document.getElementById('touch-controls-layer');
  const elTcLeftZone = document.getElementById('tc-left-zone');
  const elTcJoyPad = document.getElementById('tc-joy-pad');
  const elTcJoyBase = document.getElementById('tc-joystick-base');
  const elTcJoyKnob = document.getElementById('tc-joystick-knob');
  const elTcJoyDriftTag = document.getElementById('tc-joy-drift-tag');
  const btnTcSteerMode = document.getElementById('tc-steer-mode-btn');
  const btnTcRear = document.getElementById('tc-rear-btn');
  const btnTcLeft = document.getElementById('tc-left-btn');
  const btnTcRight = document.getElementById('tc-right-btn');
  const btnTcGas = document.getElementById('tc-gas-btn');
  const btnTcBrake = document.getElementById('tc-brake-btn');
  const btnTcDrift = document.getElementById('tc-drift-btn');
  const elTcDriftLbl = document.getElementById('tc-drift-lbl');
  const elTcDriftSub = document.getElementById('tc-drift-sub');
  const btnTcSkill = document.getElementById('tc-skill-btn');
  const elTcSkillLbl = document.getElementById('tc-skill-lbl');
  const elTcSkillSub = document.getElementById('tc-skill-sub');
  const btnTcBox = document.getElementById('tc-box-btn');
  const btnTcGearUp = document.getElementById('tc-gear-up');
  const btnTcGearDn = document.getElementById('tc-gear-down');
  const btnTcGearMode = document.getElementById('tc-gear-mode');

  // Block mobile browser pinch-zoom / multi-touch gesture hijacking inside gamepad layer so 3~4 simultaneous touches NEVER conflict!
  if (elTouchLayer) {
    const blockTouchGesture = e => {
      if (e.target && e.target.closest && e.target.closest('#touch-controls-layer')) {
        e.preventDefault();
      }
    };
    elTouchLayer.addEventListener('touchstart', blockTouchGesture, { passive: false });
    elTouchLayer.addEventListener('touchmove', blockTouchGesture, { passive: false });
  }

  // Unified Drift State: keyboard Space OR manual Drift button OR Joystick Over-Pull Auto-Drift (zero mutual clobber!)
  let btnTouchDrift = false;
  let joyAutoDrift = false;
  function syncDriftInput() {
    sim.state.playerInput.drift = (heldDriftKeys.size > 0) || btnTouchDrift || joyAutoDrift;
  }

  function bindTouchHold(el, onDown, onUp) {
    if (!el) return;
    const activePtrs = new Set();
    const release = e => {
      if (e && e.pointerId != null) {
        if (!activePtrs.has(e.pointerId)) return;
        activePtrs.delete(e.pointerId);
      } else {
        activePtrs.clear();
      }
      if (activePtrs.size === 0) {
        el.classList.remove('pressed');
        if (onUp) onUp();
      }
    };
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      const wasIdle = activePtrs.size === 0;
      activePtrs.add(e.pointerId);
      try { el.setPointerCapture?.(e.pointerId); } catch (_) {}
      if (wasIdle) {
        el.classList.add('pressed');
        window.KISABgm?.vibrate(10);
        if (onDown) onDown();
      }
    });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }

  // Large Left-Pad Floating Analog Steering Joystick + Over-Pull Outer-Ring Auto-Drift!
  // Touch ANYWHERE in bottom-left 44vw x 60dvh zone -> zero missed touches; drag past ring rim -> automatic handbrake drift while holding Gas!
  if (elTcJoyPad && elTcJoyBase && elTcJoyKnob) {
    let joyPtr = null;
    let wasFullLock = false;
    let anchorX = 0;
    let anchorY = 0;
    let joyW = 136;

    const updateJoy = (clientX, clientY) => {
      const rawDx = clientX - anchorX;
      const rawDy = clientY - anchorY;
      // Full 100% clean grip steering reached at ~33% of base width (unaffected by vertical thumb drift!)
      const effectiveR = Math.max(24, joyW * 0.33);
      const rawLinear = Math.max(-1, Math.min(1, rawDx / effectiveR));
      const deadzone = 0.04;
      const absL = Math.abs(rawLinear);
      const linearSteer = absL <= deadzone
        ? 0
        : Math.sign(rawLinear) * ((absL - deadzone) / (1 - deadzone));

      // Two-step Intentional Up-Push Drift:
      // 1) Steer solidly into the turn (|linearSteer| >= 0.55)
      // 2) Deliberately push thumb CLEARLY UP past the top rim of the joystick circle (rawDy <= -0.58 * joyW)
      // Normal diagonal/arc thumb sweeps inside the circle NEVER accidentally trigger drift!
      const driftUpOn = Math.max(66, joyW * 0.58);
      const driftUpOff = Math.max(46, joyW * 0.42);
      const hasSteerForDrift = Math.abs(linearSteer) >= 0.55;
      const isArmingUp = hasSteerForDrift && !joyAutoDrift && rawDy <= -(joyW * 0.38);
      const nextAutoDrift = hasSteerForDrift && (joyAutoDrift ? (rawDy <= -driftUpOff) : (rawDy <= -driftUpOn));
      if (nextAutoDrift !== joyAutoDrift) {
        joyAutoDrift = nextAutoDrift;
        if (joyAutoDrift) window.KISABgm?.vibrate(16);
        syncDriftInput();
      }

      // Visual knob follows horizontal steering cleanly and rises up past the top rim when pushing into Drift!
      const visualR = Math.max(24, joyW * 0.42);
      const maxUpVisual = Math.max(76, joyW * 0.64);
      const vx = Math.max(-visualR, Math.min(visualR, rawDx));
      const clampedUpDy = rawDy < 0 ? rawDy * 0.96 : rawDy * 0.30;
      const vy = Math.max(-maxUpVisual, Math.min(visualR * 0.40, clampedUpDy));
      elTcJoyKnob.style.transform = `translate(${vx.toFixed(1)}px, ${vy.toFixed(1)}px)`;

      const absOut = Math.abs(linearSteer);
      const isFull = absOut >= 0.92 && !joyAutoDrift;
      elTcJoyKnob.classList.toggle('steer-mid', absOut >= 0.40 && !isFull && !joyAutoDrift);
      elTcJoyKnob.classList.toggle('steer-full', isFull);
      elTcJoyKnob.classList.toggle('steer-drift', joyAutoDrift);
      elTcJoyBase.classList.toggle('is-drift-arming', isArmingUp);
      elTcJoyBase.classList.toggle('is-auto-drift', joyAutoDrift);
      if (elTcJoyDriftTag) {
        elTcJoyDriftTag.textContent = joyAutoDrift ? '💨 漂移中' : (isArmingUp ? '▲ 再往上推' : '▲ 推至圈外漂移');
      }
      if (isFull && !wasFullLock) window.KISABgm?.vibrate(8);
      wasFullLock = isFull;

      sim.state.playerInput.touchSteer = linearSteer;
    };

    const resetJoy = e => {
      if (joyPtr == null || (e && e.pointerId != null && e.pointerId !== joyPtr)) return;
      joyPtr = null;
      wasFullLock = false;
      joyAutoDrift = false;
      syncDriftInput();
      elTcJoyBase.classList.remove('is-dragging', 'is-drift-arming', 'is-auto-drift');
      elTcJoyBase.style.transform = 'translate(0px, 0px)';
      elTcJoyKnob.style.transform = 'translate(0px, 0px)';
      elTcJoyKnob.classList.remove('steer-mid', 'steer-full', 'steer-drift');
      if (elTcJoyDriftTag) elTcJoyDriftTag.textContent = '▲ 推至圈外漂移';
      sim.state.playerInput.touchSteer = null;
    };

    elTcJoyPad.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      if (joyPtr != null) return;
      joyPtr = e.pointerId;
      try { elTcJoyPad.setPointerCapture?.(e.pointerId); } catch (_) {}

      // Measure resting joystick rect (clear any previous offset first)
      elTcJoyBase.style.transform = 'translate(0px, 0px)';
      const rect = elTcJoyBase.getBoundingClientRect();
      joyW = Math.max(100, rect.width || 136);
      const restCx = rect.left + joyW * 0.5;
      const restCy = rect.top + joyW * 0.5;

      // Touching near the resting circle keeps its anchor; touching anywhere else in the large left pad floats the joystick right under your thumb!
      const distFromRest = Math.hypot(e.clientX - restCx, e.clientY - restCy);
      if (distFromRest <= joyW * 0.52) {
        anchorX = restCx;
        anchorY = restCy;
      } else {
        const minCx = Math.max(joyW * 0.60, 78);
        const maxCx = Math.max(minCx + 20, window.innerWidth * 0.38 - joyW * 0.30);
        const minCy = Math.max(window.innerHeight * 0.44, 128);
        const maxCy = Math.max(minCy + 10, window.innerHeight - joyW * 0.52 - 6);
        anchorX = Math.max(minCx, Math.min(maxCx, e.clientX));
        anchorY = Math.max(minCy, Math.min(maxCy, e.clientY));
        elTcJoyBase.style.transform = `translate(${(anchorX - restCx).toFixed(1)}px, ${(anchorY - restCy).toFixed(1)}px)`;
      }
      elTcJoyBase.classList.add('is-dragging');
      updateJoy(e.clientX, e.clientY);
    });
    elTcJoyPad.addEventListener('pointermove', e => {
      if (e.pointerId !== joyPtr) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    elTcJoyPad.addEventListener('pointerup', resetJoy);
    elTcJoyPad.addEventListener('pointercancel', resetJoy);
    elTcJoyPad.addEventListener('lostpointercapture', resetJoy);
  }

  btnTcSteerMode?.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    const isBtns = elTcLeftZone?.classList.toggle('mode-buttons');
    btnTcSteerMode.textContent = isBtns ? '◀▶ 按键模式' : '🕹️ 摇杆模式';
    joyAutoDrift = false;
    syncDriftInput();
    sim.state.playerInput.touchSteer = null;
    sim.state.playerInput.left = false;
    sim.state.playerInput.right = false;
  });
  bindTouchHold(btnTcRear, () => { director.rearMirrorHold = true; btnTcRear.classList.add('active'); }, () => { director.rearMirrorHold = false; btnTcRear.classList.remove('active'); });
  bindTouchHold(btnTcLeft, () => { sim.state.playerInput.left = true; }, () => { sim.state.playerInput.left = false; });
  bindTouchHold(btnTcRight, () => { sim.state.playerInput.right = true; }, () => { sim.state.playerInput.right = false; });
  bindTouchHold(btnTcGas, () => { sim.state.playerInput.up = true; }, () => { sim.state.playerInput.up = false; });
  bindTouchHold(btnTcBrake, () => { sim.state.playerInput.down = true; }, () => { sim.state.playerInput.down = false; });
  bindTouchHold(btnTcDrift, () => { btnTouchDrift = true; syncDriftInput(); }, () => { btnTouchDrift = false; syncDriftInput(); });
  bindTouchHold(btnTcGearUp, () => { sim.state.playerInput.shiftUp = true; }, null);
  bindTouchHold(btnTcGearDn, () => { sim.state.playerInput.shiftDown = true; }, null);
  btnTcGearMode?.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    window.KISABgm?.vibrate(14);
    sim.state.playerInput.toggleGearMode = true;
  });
  btnTcBox?.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    window.KISABgm?.vibrate(20);
    triggerPlayerBoxToggle();
  });
  btnTcSkill?.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    btnTcSkill.classList.add('pressed');
    window.KISABgm?.vibrate(26);
    setTimeout(() => btnTcSkill.classList.remove('pressed'), 120);
    const pCarPit = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
    if (pCarPit && pCarPit.playerPitPhase === 'in_lane' && sim.engagePlayerPitAutopilot) {
      if (sim.engagePlayerPitAutopilot(pCarPit)) {
        sim.state.globalAlert = {
          kind: 'items',
          title: '🤖 维修站自动接管已开启',
          sub: '系统正精准引导进入本队维修框，作业完成后将自动驶出',
          ttl: 2.4, maxTtl: 2.4, locators: []
        };
      }
    } else {
      sim.state.playerInput.skill = true;
    }
  });

  // ---- Mouse steering for the test drive (U toggles): mouse left/right of screen centre = steering wheel ----
  const mouseSteerUi = document.createElement('div');
  mouseSteerUi.id = 'mouse-steer-ui';
  mouseSteerUi.innerHTML = '<div class="ms-label">🖱️ 鼠标转向（U 关闭）</div><div class="ms-track"><div class="ms-center"></div><div class="ms-knob"></div></div>';
  document.body.appendChild(mouseSteerUi);
  const mouseSteerKnob = mouseSteerUi.querySelector('.ms-knob');
  let mouseSteerOn = false;
  function setMouseSteer(on) {
    mouseSteerOn = !!on;
    sim.state.playerInput.mouseSteer = mouseSteerOn ? 0 : null;
    mouseSteerUi.classList.toggle('open', mouseSteerOn);
  }
  window.addEventListener('mousemove', e => {
    if (!mouseSteerOn) return;
    // full lock at 30% of the screen width from the centre, small dead zone so a resting hand drives straight
    let v = (e.clientX - window.innerWidth * 0.5) / (window.innerWidth * 0.30);
    v = Math.max(-1, Math.min(1, v));
    const dz = 0.04;
    v = Math.abs(v) < dz ? 0 : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz);
    sim.state.playerInput.mouseSteer = v;
    mouseSteerKnob.style.left = `${50 + v * 50}%`;
  }, { passive: true });

  btnDrive.addEventListener('click', () => {
    if (lockedHumanCarId != null) {
      setPlayerDriveMode(true);
      return;
    }
    const currentlyDriving = sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest);
    setPlayerDriveMode(!currentlyDriving);
  });
  if (lockedHumanCarId != null) {
    enforceLockedHumanControl();
    director.mode = 'drive';
    if (sim.state.racePhase === 'countdown' && sim.state.countdown > 3.8) {
      sim.state.countdown = 3.8; // Snappy 5-red-lights start when human is driving!
    }
    sim.state.globalAlert = {
      kind: 'items',
      title: `🏎️ 玩家锁定驾驶 · #${lockedHumanCar.num} ${lockedHumanCar.driver}`,
      sub: 'W油门 · S刹车/倒车 · A/D转向 · 空格/Shift手刹漂移 · E放技能 · B进站 · C切视角',
      ttl: 4.2,
      maxTtl: 4.2,
      locators: []
    };
  }
  syncDriveBtnUI();

  // Simplified Bottom Bar buttons: Cycle Camera (C), Quick Restart, More Tools Drawer
  function cycleCameraView() {
    const isDriving = sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest);
    const list = isDriving ? ['drive', 'onboard', 'tcam'] : ['auto', 'broadcast', 'closeup', 'onboard', 'overview'];
    const curIdx = list.indexOf(director.mode);
    director.mode = list[(curIdx + 1) % list.length];
    if (director.mode === 'auto' && lockedHumanCarId == null) director.manualFocusId = null;
    if (lockedHumanCarId != null) enforceLockedHumanControl();
    syncDriveBtnUI();
    syncModeButtons();
  }
  document.getElementById('btn-cycle-cam')?.addEventListener('click', e => {
    e.currentTarget.blur();
    cycleCameraView();
  });
  document.getElementById('btn-quick-restart')?.addEventListener('click', e => {
    e.currentTarget.blur();
    if (replayState.active) exitReplayMode();
    document.body.classList.remove('is-results-screen');
    elResBackdrop?.classList.remove('open');
    currentBgmStage = 'race';
    window.KISABgm?.play('race', 0.8);
    sim.restartRace();
    replay.reset();
    replay.captureStep(true);
    if (lockedHumanCarId != null) {
      enforceLockedHumanControl();
      director.mode = 'drive';
      if (sim.state.countdown > 3.8) sim.state.countdown = 3.8;
    }
    syncDriveBtnUI();
    syncModeButtons();
  });
  const btnMoreTools = document.getElementById('btn-more-tools');
  const closeMoreToolsDrawer = () => {
    elMoreDrawer?.classList.remove('open');
    btnMoreTools?.classList.remove('active');
  };
  btnMoreTools?.addEventListener('click', e => {
    e.currentTarget.blur();
    const open = elMoreDrawer?.classList.toggle('open');
    btnMoreTools.classList.toggle('active', !!open);
  });
  document.getElementById('btn-more-tools-close')?.addEventListener('click', e => {
    e.stopPropagation();
    closeMoreToolsDrawer();
  });
  elMoreDrawer?.addEventListener('click', e => {
    if (e.target.closest('button')) {
      closeMoreToolsDrawer();
    }
  });
  document.addEventListener('pointerdown', e => {
    if (!elMoreDrawer?.classList.contains('open')) return;
    if (e.target && e.target.closest && (e.target.closest('#more-tools-drawer') || e.target.closest('#btn-more-tools') || e.target.closest('#btn-mt-more'))) return;
    closeMoreToolsDrawer();
  }, true);

  // Header "✕ 关闭" buttons on all modals so users are NEVER trapped on mobile!
  document.getElementById('btn-setup-head-close')?.addEventListener('click', () => document.getElementById('btn-setup-close')?.click());
  document.getElementById('btn-pit-head-close')?.addEventListener('click', () => document.getElementById('btn-pit-cancel')?.click());
  document.getElementById('btn-stats-head-close')?.addEventListener('click', () => document.getElementById('btn-stats-close')?.click());
  document.getElementById('btn-issue-head-close')?.addEventListener('click', () => document.getElementById('btn-issue-close')?.click());

  // Mobile Quick-Tools Popover (Fast-Sim / Cycle Cam / Drive-AI / Restart / More Tools anytime while driving!)
  const btnMobileTools = document.getElementById('btn-mobile-tools');
  const elMobileToolsPop = document.getElementById('mobile-tools-popover');
  const closeMobileToolsPop = () => {
    elMobileToolsPop?.classList.remove('open');
    btnMobileTools?.classList.remove('active');
  };
  btnMobileTools?.addEventListener('click', e => {
    e.stopPropagation();
    const nextOpen = elMobileToolsPop?.classList.toggle('open');
    btnMobileTools.classList.toggle('active', !!nextOpen);
    const btnMtDrive = document.getElementById('btn-mt-drive');
    if (btnMtDrive) {
      const isDrv = sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest);
      btnMtDrive.textContent = lockedHumanCarId != null ? '🔒 人类锁定驾驶' : (isDrv ? '🤖 交回 AI 观战' : '🏎️ 接管试驾');
    }
  });
  document.getElementById('btn-mt-fastsim')?.addEventListener('click', () => {
    closeMobileToolsPop();
    document.getElementById('btn-fast-sim')?.click();
  });
  document.getElementById('btn-mt-cam')?.addEventListener('click', () => {
    closeMobileToolsPop();
    cycleCameraView();
  });
  document.getElementById('btn-mt-drive')?.addEventListener('click', () => {
    closeMobileToolsPop();
    btnDrive?.click();
  });
  document.getElementById('btn-mt-restart')?.addEventListener('click', () => {
    closeMobileToolsPop();
    document.getElementById('btn-quick-restart')?.click();
  });
  document.getElementById('btn-mt-more')?.addEventListener('click', () => {
    closeMobileToolsPop();
    const open = elMoreDrawer?.classList.toggle('open');
    btnMoreTools?.classList.toggle('active', !!open);
  });
  document.addEventListener('pointerdown', e => {
    if (!elMobileToolsPop?.classList.contains('open')) return;
    if (e.target && e.target.closest && (e.target.closest('#mobile-tools-popover') || e.target.closest('#btn-mobile-tools'))) return;
    closeMobileToolsPop();
  }, true);

  const btnPixel = document.getElementById('btn-pixel');
  btnPixel.addEventListener('click', () => {
    director.pixelMode = !director.pixelMode;
    btnPixel.classList.toggle('active', director.pixelMode);
    btnPixel.textContent = director.pixelMode ? '🎨 2.5D像素' : '🎨 微缩3D';
  });

  // One-click Dynamic Weather Toggle Demo (Sunny <-> Heavy Rain)!
  const btnWeatherTest = document.getElementById('btn-weather-test');
  btnWeatherTest.addEventListener('click', () => {
    sim.toggleWeatherDemo();
    const raining = sim.state.weather === 'rain' || sim.state.weather === 'rain_warn';
    btnWeatherTest.classList.toggle('active', raining);
  });

  // One-click 2-Batch (3+3) Track Item Airdrop Demo ("千问嫌无聊投道具 + 自动切路口蹲点第三人称看众车抢道具!")
  document.getElementById('btn-items-test').addEventListener('click', () => {
    if (sim.state.racePhase === 'countdown') {
      sim.state.countdown = 0.05;
    }
    const items = sim.spawnItemWave(true);
    if (items && items.length > 0 && director.mode !== 'overview' && director.mode !== 'drive') {
      director.junctionAnchorS = items[0].s;
      director.autoJunctionTimer = 7.5;
      director.autoSwitchCooldown = 8.0;
      if (director.mode !== 'junction') {
        director.mode = 'auto';
        director.manualFocusId = null;
      }
      syncModeButtons();
    }
  });

  // One-click Anti-Runaway Leader Bomb Drop Demo (auto-cuts to oncoming junction view ahead of bomb looking back at leader)!
  document.getElementById('btn-bomb-test').addEventListener('click', () => {
    if (sim.state.racePhase === 'countdown') {
      sim.state.countdown = 0.05;
    }
    const bm = sim.spawnLeaderBomb(true);
    if (bm && director.mode !== 'overview' && director.mode !== 'drive') {
      director.junctionAnchorS = bm.s;
      director.autoJunctionTimer = 6.8;
      director.autoSwitchCooldown = 7.6;
      if (director.mode !== 'junction') {
        director.mode = 'auto';
        director.manualFocusId = null;
      }
      syncModeButtons();
    }
  });

  // One-click Live Pit-Lane Road & Raising Boom-Gate Demo!
  document.getElementById('btn-pit-lane-test').addEventListener('click', () => {
    if (sim.state.racePhase === 'countdown') {
      sim.state.countdown = 0.05;
    }
    const car = sim.cars[director.focusCarId] || sim.cars[0];
    car.rescuedByHeli = false;
    car.pitState = 'none';
    car.pitPath = null;
    if (car.lap < 1) car.lap = 1;
    // Place car 58m before Pit Entry on the inside lane so user watches the gate lift & smooth ramp pathing!
    const sApproach = (track.pitEntryS - 58 + track.totalLength) % track.totalLength;
    const sp = track.sampleAtS(sApproach);
    const lat = sp.width * 0.32;
    car.x = sp.x + sp.rx * lat;
    car.z = sp.z + sp.rz * lat;
    car.y = sp.y;
    car.s = sApproach;
    car.prevS = sApproach;
    car.heading = Math.atan2(sp.tz, sp.tx);
    car.speed = 28.0;
    car.vx = Math.cos(car.heading) * 28.0;
    car.vz = Math.sin(car.heading) * 28.0;
    car.wantsPit = true;
    car.desiredPitTire = (sim.state.weather === 'rain' || sim.state.trackWetness > 0.4) ? 'wet' : 'slick';
    car.desiredPitMode = 'tire_only';
    director.manualFocusId = car.id;
    director.focusCarId = car.id;
    director.mode = 'broadcast';
    syncModeButtons();
  });

  // One-click Pit-Stop Pause & Script Hot-Reload Demo!
  document.getElementById('btn-pit-now').addEventListener('click', () => {
    const car = sim.cars[director.focusCarId] || sim.cars[0];
    const box = track.pitBoxes[car.teamIdx];
    // Teleport car smoothly into its team Pit Box & open Subscription Pause Modal so user can test immediately!
    car.rescuedByHeli = false;
    car.x = box.x;
    car.z = box.z;
    car.y = 0.04;
    car.heading = 0;
    car.speed = 0;
    car.vx = 0;
    car.vz = 0;
    car.pitState = 'waiting';
    sim.state.racePhase = 'paused_pit';
    sim.state.pendingPitCar = car;
    director.manualFocusId = car.id;
    director.focusCarId = car.id;
    director.eye = [box.x - 12.0, 20.5, box.z - 37.5];
    director.target = [box.x + 2.0, 3.2, box.z + 11.0];
    openPitModal(car);
  });

  // One-click Helicopter Rescue Demo!
  document.getElementById('btn-heli-test').addEventListener('click', () => {
    const car = sim.cars[director.focusCarId] || sim.cars[8]; // Default focus or Grok
    car.onFire = true;
    car.fireTimer = 3.0;
    sim.summonHelicopter(car, '主动呼叫直升机吊装演示');
    director.manualFocusId = car.id;
    director.autoCloseUpTimer = 4.2;
  });

  const EXTRA_CAM_MODES = ['side', 'onboard', 'tcam', 'rear', 'front', 'trackside'];
  const selCamExtra = document.getElementById('sel-cam-extra');
  if (selCamExtra) {
    selCamExtra.addEventListener('change', () => {
      selCamExtra.blur();
      if (!selCamExtra.value) return;
      if (lockedHumanCarId != null) {
        enforceLockedHumanControl();
      } else {
        sim.cars.forEach(c => { c.isPlayerControlled = false; });
      }
      director.mode = selCamExtra.value;
      syncDriveBtnUI();
      syncModeButtons();
    });
  }

  function syncModeButtons() {
    camBtns.forEach(b => b.classList.toggle('active', b.dataset.cam === director.mode));
    if (selCamExtra) {
      const isExtra = EXTRA_CAM_MODES.includes(director.mode);
      selCamExtra.value = isExtra ? director.mode : '';
      selCamExtra.classList.toggle('active', isExtra);
    }
  }

  // Built-in WebAudio Toggle & Automatic Browser Audio Gesture Unlock!
  const btnAudioToggle = document.getElementById('btn-audio-toggle');
  function syncAudioBtnUI() {
    if (!btnAudioToggle || !audio) return;
    const on = audio.isEnabled();
    btnAudioToggle.classList.toggle('active', on);
    btnAudioToggle.textContent = on ? '🔊 音效' : '🔇 静音';
  }
  if (btnAudioToggle && audio) {
    btnAudioToggle.addEventListener('click', () => {
      audio.toggle();
      window.KISABgm?.setMuted(!audio.isEnabled());
      syncAudioBtnUI();
    });
  }
  window.addEventListener('pointerdown', () => audio?.unlock(), { passive: true });

  // Forza Horizon-style Keyboard Controls:
  // WASD/Arrows Drive (S = ABS Brake -> Auto Reverse), Space & Shift = Handbrake Drift,
  // E = Active Skill, B = Pit, C = Cycle Camera, T = Toggle Free Test-Drive, Q = Mouse Steer, M = Mute
  let lastDriveHintTs = 0;
  const heldDriftKeys = new Set();
  window.addEventListener('keydown', e => {
    audio?.unlock();
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    const isRangeInput = tag === 'INPUT' && e.target.type === 'range';
    if (isRangeInput) {
      if (e.code !== 'KeyK' && e.code !== 'KeyP') return;
    } else if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }
    if (elPitBackdrop.classList.contains('open') || document.getElementById('setup-modal-backdrop')?.classList.contains('open')) return;

    // Prevent Space or Arrow keys from scrolling or clicking focused HTML buttons!
    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault();
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
    }

    if (e.code === 'KeyT' && !e.repeat) {
      if (lockedHumanCarId != null) {
        cycleCameraView();
        return;
      }
      const currentlyDriving = sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest);
      setPlayerDriveMode(!currentlyDriving);
      return;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      cycleCameraView();
      return;
    }

    const isMoveKey = (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyD' || e.code === 'ArrowRight');
    const anyDriving = sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest);
    if (isMoveKey && !anyDriving && (performance.now() - lastDriveHintTs > 3500)) {
      lastDriveHintTs = performance.now();
      sim.state.globalAlert = {
        kind: 'items',
        title: '🎮 当前为 AI 观战模式！想亲自手操请按【T 键】或点底部【🏎️ 接管试驾】',
        sub: 'W油门 · S刹车/倒车 · A/D转向 · 空格/Shift手刹漂移 · E放技能',
        ttl: 2.8,
        maxTtl: 2.8,
        locators: []
      };
    }

    if (e.code === 'KeyW' || e.code === 'ArrowUp') sim.state.playerInput.up = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') sim.state.playerInput.down = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') sim.state.playerInput.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') sim.state.playerInput.right = true;
    if (e.code === 'KeyV') {
      director.rearMirrorHold = false;
    }
    if (e.code === 'Space') {
      heldDriftKeys.add(e.code);
      syncDriftInput();
    }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
      sim.state.playerInput.shiftUp = true;
    }
    if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && !e.repeat) {
      e.preventDefault();
      sim.state.playerInput.shiftDown = true;
    }
    if (e.code === 'KeyR' && !e.repeat) {
      sim.state.playerInput.toggleGearMode = true;
      const pCarNow = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest);
      if (pCarNow) {
        const nextIsAuto = pCarNow.gearMode === 'manual';
        sim.state.globalAlert = {
          kind: 'items',
          title: nextIsAuto ? '⚙️ 已切换为【自动挡 AT】' : '⚙️ 已切换为【手动挡 MT】',
          sub: nextIsAuto ? '系统将根据车速自动升降 1~6 档（按 Shift / Ctrl 可随时接管手动换挡）' : 'Shift 升档 · Ctrl 降档（停稳可降入 R 倒挡）· 再按 R 切回自动挡',
          ttl: 2.2,
          maxTtl: 2.2,
          locators: []
        };
      }
    }
    if (e.code === 'KeyV') {
      director.rearMirrorHold = true;
    }
    // Right-Side Pit Strategy Drawer keyboard shortcuts (1~5 / Enter) while paused in pit box!
    if (elPitDrawer?.classList.contains('open') && sim.state.racePhase === 'paused_pit' && sim.state.pendingPitCar?.isPlayerControlled) {
      if (e.code === 'Digit1') { playerPitSelection.tire = 'soft'; updatePlayerPitDrawerPreview(sim.state.pendingPitCar); return; }
      if (e.code === 'Digit2') { playerPitSelection.tire = 'medium'; updatePlayerPitDrawerPreview(sim.state.pendingPitCar); return; }
      if (e.code === 'Digit3') { playerPitSelection.tire = 'hard'; updatePlayerPitDrawerPreview(sim.state.pendingPitCar); return; }
      if (e.code === 'Digit4') { playerPitSelection.tire = 'wet'; updatePlayerPitDrawerPreview(sim.state.pendingPitCar); return; }
      if (e.code === 'Digit5') { playerPitSelection.tire = 'keep'; updatePlayerPitDrawerPreview(sim.state.pendingPitCar); return; }
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); confirmPlayerPitDrawer(); return; }
      return;
    }

    if (e.code === 'KeyE' && !e.repeat) {
      const pCarPit = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
      if (pCarPit && pCarPit.playerPitPhase === 'in_lane' && sim.engagePlayerPitAutopilot) {
        if (sim.engagePlayerPitAutopilot(pCarPit)) {
          sim.state.globalAlert = {
            kind: 'items',
            title: '🤖 维修站自动接管已开启',
            sub: '系统正精准引导进入本队维修框，作业完成后将自动驶出汇入赛道',
            ttl: 2.6,
            maxTtl: 2.6,
            locators: []
          };
        }
      } else {
        sim.state.playerInput.skill = true;
      }
    }
    if ((e.code === 'KeyQ' || e.code === 'KeyB') && !e.repeat) {
      const hasPlayer = sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
      if (hasPlayer && !isTestArena) triggerPlayerBoxToggle();
    }
    if (e.code === 'KeyU' && !e.repeat && sim.cars.some(c => c.isPlayerControlled && !c.hiddenInTest)) setMouseSteer(!mouseSteerOn);
    if (e.code === 'KeyM' && audio) { audio.toggle(); window.KISABgm?.setMuted(!audio.isEnabled()); syncAudioBtnUI(); }
    if (e.code === 'KeyK' && !e.repeat && replayState.active && !document.getElementById('issue-report-modal-backdrop')?.classList.contains('open')) {
      toggleIssueMark();
      return;
    }
    if (e.code === 'KeyP' && !e.repeat && replayState.active && !document.getElementById('issue-report-modal-backdrop')?.classList.contains('open')) {
      togglePinMark();
      return;
    }
    const clearDriveIfFree = () => {
      if (lockedHumanCarId != null) enforceLockedHumanControl();
      else sim.cars.forEach(c => { c.isPlayerControlled = false; });
    };
    if (e.code === 'Digit1') { clearDriveIfFree(); director.mode = lockedHumanCarId != null ? 'drive' : 'auto'; if (lockedHumanCarId == null) director.manualFocusId = null; syncDriveBtnUI(); syncModeButtons(); }
    if (e.code === 'Digit2') { clearDriveIfFree(); director.mode = 'broadcast'; syncDriveBtnUI(); syncModeButtons(); }
    if (e.code === 'Digit3') { clearDriveIfFree(); director.mode = 'closeup'; syncDriveBtnUI(); syncModeButtons(); }
    if (e.code === 'Digit4') { clearDriveIfFree(); director.junctionAnchorS = null; director.mode = 'junction'; syncDriveBtnUI(); syncModeButtons(); }
    const extraCamKeys = { Digit5: 'side', Digit6: 'onboard', Digit7: 'tcam', Digit8: 'rear', Digit9: 'front', Digit0: 'trackside' };
    if (extraCamKeys[e.code]) {
      clearDriveIfFree();
      director.mode = extraCamKeys[e.code];
      syncDriveBtnUI();
      syncModeButtons();
    }
  });

  window.addEventListener('keyup', e => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') sim.state.playerInput.up = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') sim.state.playerInput.down = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') sim.state.playerInput.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') sim.state.playerInput.right = false;
    if (e.code === 'KeyV') {
      director.rearMirrorHold = false;
    }
    if (e.code === 'Space') {
      heldDriftKeys.delete(e.code);
      syncDriftInput();
    }
  });
  window.addEventListener('blur', () => {
    heldDriftKeys.clear();
    btnTouchDrift = false;
    joyAutoDrift = false;
    director.rearMirrorHold = false;
    sim.state.playerInput.up = false;
    sim.state.playerInput.down = false;
    sim.state.playerInput.left = false;
    sim.state.playerInput.right = false;
    sim.state.playerInput.drift = false;
    sim.state.playerInput.touchSteer = null;
  });

  // Pit-Stop Modal Logic
  function syncModalTireButtons() {
    btnTireSlick.classList.toggle('active', selectedModalTire === 'slick');
    btnTireWet.classList.toggle('active', selectedModalTire === 'wet');
  }
  btnTireSlick.addEventListener('click', () => { selectedModalTire = 'slick'; syncModalTireButtons(); });
  btnTireWet.addEventListener('click', () => { selectedModalTire = 'wet'; syncModalTireButtons(); });

  function updatePitSliderPreview() {
    const mins = Number(elPitSlider.value);
    const waitSec = 6.0 + (mins / 10.0) * 3.0;
    elPitMinsVal.textContent = `${mins} 分钟`;
    elPitWaitPreview.textContent = `改脚本读条：6s换胎 + ${((mins / 10) * 3).toFixed(1)}s = ${waitSec.toFixed(1)} 秒`;
  }
  elPitSlider.addEventListener('input', updatePitSliderPreview);

  function openPitModal(car) {
    closeMoreToolsDrawer();
    closeMobileToolsPop();
    selectedModalTire = (sim.state.weather === 'rain' || sim.state.weather === 'rain_warn' || sim.state.trackWetness > 0.36) ? 'wet' : 'slick';
    syncModalTireButtons();
    elModalTitle.textContent = `🔧 维修区紧急改代码 · #${car.num} ${car.driver}（${car.team.name} · 进站剩余 ${car.team.pitStopsLeft}/3 · 唯一1次改代码机会！）`;
    elPitPrompt.value = sim.buildPitPromptReport(car);
    elPitCode.value = car.team.customCodeStr;
    updatePitSliderPreview();
    elPitBackdrop.scrollTop = 0;
    elPitBackdrop.classList.add('open');
  }

  document.getElementById('btn-copy-prompt').addEventListener('click', () => {
    navigator.clipboard?.writeText(elPitPrompt.value);
    const btn = document.getElementById('btn-copy-prompt');
    btn.textContent = '✅ 已复制战报！可粘贴给订阅AI';
    setTimeout(() => { btn.textContent = '📋 复制战报提示词'; }, 2000);
  });

  document.getElementById('btn-pit-apply').addEventListener('click', () => {
    const car = sim.state.pendingPitCar;
    if (car) {
      const newCode = elPitCode.value;
      if (newCode && newCode.trim() !== String(car.team.customCodeStr || '').trim()) {
        try {
          const cleaned = cleanPastedDriveCode(newCode);
          const skills = sim.cars.filter(c => c.teamIdx === car.teamIdx).map(c => c.skillId);
          sim.validateDriveScript(cleaned, skills);
        } catch (err) {
          const goOn = confirm(`❌ 新代码试运行报错：\n${err.message}\n\n【确定】仍然提交：报错代码不会生效，本车队继续用旧代码，改码机会照样用掉。\n【取消】返回修改（可把报错发给 AI 让它修）。`);
          if (!goOn) return;
        }
      }
      sim.applyPitModification(car, Number(elPitSlider.value), newCode, null, selectedModalTire, 'upgrade');
    }
    sim.state.pendingPitCar = null;
    sim.state.racePhase = 'racing';
    elPitBackdrop.classList.remove('open');
  });

  document.getElementById('btn-pit-cancel').addEventListener('click', () => {
    const car = sim.state.pendingPitCar;
    if (car) {
      sim.applyPitModification(car, 0, null, null, selectedModalTire, 'tire_only');
    }
    sim.state.pendingPitCar = null;
    sim.state.racePhase = 'racing';
    elPitBackdrop.classList.remove('open');
  });

  // =========================================================================
  // Per-team stopwatches (AI generation time) — used for the v2 + v3 grid order
  // =========================================================================
  // storageKey: keep the stopwatches across page reloads (wall-clock based), so a refresh mid-round loses nothing.
  function makeTeamTimers(n, storageKey) {
    let t = Array.from({ length: n }, () => ({ acc: 0, start: null }));
    if (storageKey) {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (Array.isArray(saved)) {
          t = t.map((x, i) => (saved[i] && Number.isFinite(saved[i].acc))
            ? { acc: Math.max(0, saved[i].acc), start: Number.isFinite(saved[i].start) ? saved[i].start : null }
            : x);
        }
      } catch (e) {}
    }
    const persist = () => {
      if (!storageKey) return;
      try { localStorage.setItem(storageKey, JSON.stringify(t)); } catch (e) {}
    };
    return {
      get(i) { const x = t[i]; return x.acc + (x.start ? Math.max(0, Date.now() - x.start) / 1000 : 0); },
      start(i) { if (!t[i].start) { t[i].start = Date.now(); persist(); } },
      pause(i) { const x = t[i]; if (x.start) { x.acc += Math.max(0, Date.now() - x.start) / 1000; x.start = null; persist(); } },
      reset(i) { t[i].acc = 0; t[i].start = null; persist(); },
      set(i, v) { t[i].acc = Math.max(0, Number(v) || 0); t[i].start = null; persist(); },
      running(i) { return !!t[i].start; }
    };
  }

  function bindTimerUi(timers, ids, getIdx, onTick) {
    const disp = document.getElementById(ids.display);
    const inp = document.getElementById(ids.input);
    document.getElementById(ids.start).addEventListener('click', () => timers.start(getIdx()));
    document.getElementById(ids.pause).addEventListener('click', () => timers.pause(getIdx()));
    document.getElementById(ids.reset).addEventListener('click', () => timers.reset(getIdx()));
    inp.addEventListener('change', () => timers.set(getIdx(), inp.value));
    setInterval(() => {
      const i = getIdx();
      if (i == null || i < 0) return;
      const v = timers.get(i);
      disp.textContent = `${v.toFixed(1)}s${timers.running(i) ? ' ⏱️' : ''}`;
      if (document.activeElement !== inp) inp.value = v > 0 ? Math.round(v) : '';
      if (onTick) onTick(i, v);
    }, 200);
  }

  // Same rules as sim.js cleanPastedCode: keep everything declared above drive(), drop only chat prose.
  function cleanPastedDriveCode(str) {
    let cleaned = String(str || '').trim();
    const fences = [...cleaned.matchAll(/```(?:javascript|json|js)?[ \t]*\r?\n?([\s\S]*?)```/gi)].map(m => m[1].trim());
    if (fences.length > 0) cleaned = fences.find(f => f.includes('drive')) || fences[0];
    if (cleaned.startsWith('{') && cleaned.includes('"script"')) {
      try { const p = JSON.parse(cleaned); if (p && p.script) return String(p.script).trim(); } catch (e) {}
    }
    if (fences.length === 0) {
      const m = cleaned.match(/^[ 	]*(?:let |const |var |function |\/\/|\/\*|['"]use strict['"])/m);
      if (m && m.index > 0) cleaned = cleaned.slice(m.index);
    }
    return cleaned;
  }

  // =========================================================================
  // 🚩 RAIN RED FLAG — repair + fresh tyres only (no code change, no penalty); see sim.applyRedFlagDecisions
  // =========================================================================
  // Live "standings at the red flag" card (procession / pause / staged release)
  function currentRedFlagStage() {
    if (replayState.active) return sim.state.redFlagStageView || 'none';
    return sim.state.redFlag ? sim.state.redFlag.stage : 'none';
  }

  function updateRedFlagCard() {
    if (!elRfCard) return;
    const stage = currentRedFlagStage();
    const show = !isTestArena && (stage === 'procession' || stage === 'paused' || stage === 'grid');
    elRfCard.classList.toggle('visible', show);
    if (!show) return;
    const ranked = sim.cars.filter(c => !c.hiddenInTest && c.redFlagRank).sort((a, b) => a.redFlagRank - b.redFlagRank);
    const title = stage === 'grid' ? '🚦 红旗重启 · 同一起跑线 · 差距计入总时间' : '🚩 红旗时排名 · 全场驶入维修区';
    const rows = ranked.map(c => {
      let st;
      if (stage === 'grid') {
        st = `修满 · 新${c.tireCompound === 'wet' ? '雨胎' : '干胎'}`;
      } else if (stage === 'releasing') {
        st = c.pitState === 'waiting' ? `出站 ${c.pitWaitRemaining.toFixed(1)}s` : (c.pitState === 'exiting' ? '出站中' : '已出站');
      } else {
        st = (c.pitState === 'waiting' && c.redFlagHold) ? '已停好' : (c.rescuedByHeli ? '🚁吊装' : '驶入中');
      }
      const gap = c.redFlagRank === 1 ? '领跑' : `+${(c.redFlagGap || 0).toFixed(1)}s`;
      const shortTag = (c.team && c.team.short && c.team.short.trim()) ? `<span style="color:${c.team.accent || '#BAE6FD'};margin-right:5px;font-size:11px;">[${c.team.short.trim()}]</span>` : '';
      return `<div class="rf-row"><span>P${c.redFlagRank}</span><span style="background:${c.team.primary};height:14px;"></span><span>${shortTag}#${c.num} ${c.driver.split(' ')[0]}</span><span style="color:#94A3B8;text-align:right;">${gap}</span><span style="color:#FDE68A;text-align:right;">${st}</span></div>`;
    }).join('');
    const html = `<div class="rf-card-title">${title}</div>${rows}`;
    if (elRfCard._html !== html) { elRfCard.innerHTML = html; elRfCard._html = html; }
  }

  // =========================================================================
  // 📊 百场统计 — re-run the broadcast race's exact configuration N times (Web Workers, no rendering)
  // The broadcast race itself is race #1 (designated in advance, not picked afterwards).
  // =========================================================================
  const LS_BROADCAST_KEY = 'kisa_broadcast_record_v1';
  let broadcastRecord = null;
  try {
    const raw = localStorage.getItem(LS_BROADCAST_KEY);
    if (raw) broadcastRecord = JSON.parse(raw);
  } catch (e) {}

  // Same cars, same code (each team's v3, used for the whole race), same grid
  function buildBatchConfig() {
    return {
      rules: sim.RULES ? sim.RULES.id : 'S2_BALANCED',
      laps: sim.state.totalLaps || 5,
      simTeams: simInitOpts.teams || null,
      gridOrder: sim.state.gridOrder.slice(),
      teams: sim.teams.map((tm, i) => {
        const tCars = sim.cars.filter(c => c.teamIdx === i).sort((a, b) => a.carIndexInTeam - b.carIndexInTeam);
        return {
          name: tm.name,
          short: tm.short,
          color: tm.primary,
          custom: !!tm.customScriptFn,
          code: tm.customCodeStr,
          version: tm.scriptVersion,
          cars: tCars.map(c => ({ driver: c.driver, stats: Object.assign({}, c.stats), skill: c.skillId }))
        };
      })
    };
  }

  // =========================================================================
  // Post-Race Final Standings Modal (Driver Standings + Team Constructors)
  // =========================================================================
  const elResBackdrop = document.getElementById('results-modal-backdrop');
  const elResTitle = document.getElementById('res-title');
  const elResMeta = document.getElementById('res-meta');
  const elResWinnerBadge = document.getElementById('res-winner-badge');
  const elResDriverTbody = document.getElementById('res-driver-tbody');
  const elResTeamTbody = document.getElementById('res-team-tbody');
  let resultsShownSerial = -1;

  function fmtRaceClock(sec) {
    if (sec == null || !Number.isFinite(sec)) return 'DNF';
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(2).padStart(5, '0');
    return `${m}:${s}`;
  }

  function showFinalResultsModal() {
    if (!elResBackdrop || isTestArena) return;
    const ptsTable = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
    const ptsFor = pos => (pos >= 1 && pos <= ptsTable.length ? ptsTable[pos - 1] : 0);
    const gpCars = sim.cars.filter(c => !c.hiddenInTest && !c.isSpectatorCar).slice().sort((a, b) => a.rank - b.rank);
    const winner = gpCars[0];

    const renderStandingsDom = () => {
      const wp = sim.state.weatherPlan;
      const wxText = (wp && wp.willRain)
        ? `${wp.label || '随机降雨'}${sim.state.redFlag ? ' · 暴雨红旗' : ''}`
        : '全程晴朗干地';
      const totalPits = gpCars.reduce((acc, c) => acc + (c.pitCount || 0), 0);
      if (elResTitle) elResTitle.textContent = 'GRAND PRIX 最终成绩单';
      if (elResMeta) {
        elResMeta.innerHTML = [
          `<span class="res-meta-chip">🏁 ${sim.state.totalLaps} 圈正赛</span>`,
          `<span class="res-meta-chip">🏎️ ${sim.teams.length} 支车队 · ${gpCars.length} 台赛车</span>`,
          `<span class="res-meta-chip is-wx">🌤️ 随机天气：${wxText}</span>`,
          `<span class="res-meta-chip">🔧 全场进站 ${totalPits} 次</span>`
        ].join('');
      }
      if (elResWinnerBadge && winner) {
        const wShort = winner.team.short ? ` (${winner.team.short})` : '';
        elResWinnerBadge.innerHTML = `<span class="res-dot" style="background:${winner.team.primary};width:12px;height:12px;"></span><span>🏆 冠军 #${winner.num} ${winner.driver}${wShort} · ${fmtRaceClock((winner.finishTime || sim.state.time) + (winner.rfTimeOffset || 0))}</span>`;
      }

      // Render AAA 3-Column Olympic Podium Showcase (P2 Left · P1 CHAMPION Center · P3 Right)
      const elPodiumRow = document.getElementById('res-podium-row');
      if (elPodiumRow) {
        const podiumOrder = [
          { car: gpCars[1], pos: 2, cls: 'is-p2', tag: '🥈 2ND PLACE' },
          { car: gpCars[0], pos: 1, cls: 'is-p1', tag: '🏆 1ST · CHAMPION' },
          { car: gpCars[2], pos: 3, cls: 'is-p3', tag: '🥉 3RD PLACE' }
        ].filter(p => !!p.car);
        elPodiumRow.innerHTML = podiumOrder.map(p => {
          const c = p.car;
          const isHuman = c.id === lockedHumanCarId || c.isPlayerControlled;
          const totalT = c.finishTime != null ? (c.finishTime + (c.rfTimeOffset || 0)) : null;
          const tStr = p.pos === 1
            ? fmtRaceClock(totalT || sim.state.time)
            : (c.finished ? `+${(c.gapToLeader || 0).toFixed(2)}s` : `未冲线`);
          return `<div class="podium-card ${p.cls}" style="--podium-col:${c.team.primary};">
            <div class="podium-rank-row">
              <span class="podium-rank-tag">${p.tag}</span>
              <span class="podium-num">#${c.num}</span>
            </div>
            <div class="podium-driver">${c.driver}${isHuman ? '<span class="res-human-tag">玩家</span>' : ''}</div>
            <div class="podium-team"><span class="res-dot" style="background:${c.team.primary};margin-right:0;"></span>${c.team.name}</div>
            <div class="podium-foot">
              <span class="podium-time">${tStr}</span>
              <span class="podium-pts">+${ptsFor(p.pos)} PTS</span>
            </div>
          </div>`;
        }).join('');
      }

      if (elResDriverTbody) {
        elResDriverTbody.innerHTML = gpCars.map((c, idx) => {
          const pos = idx + 1;
          const pts = ptsFor(pos);
          const totalT = c.finishTime != null ? (c.finishTime + (c.rfTimeOffset || 0)) : null;
          const timeText = pos === 1
            ? fmtRaceClock(totalT || sim.state.time)
            : (c.finished ? `+${(c.gapToLeader || 0).toFixed(2)}s` : `未冲线 (+${(c.gapToLeader || 0).toFixed(1)}s)`);
          const isHuman = c.id === lockedHumanCarId || c.isPlayerControlled;
          const cls = [pos <= 3 ? `is-podium-${pos}` : '', isHuman ? 'is-human-row' : ''].filter(Boolean).join(' ');
          const medal = pos === 1 ? '🥇' : (pos === 2 ? '🥈' : (pos === 3 ? '🥉' : `P${pos}`));
          return `<tr class="${cls}">
            <td>${medal}</td>
            <td>#${c.num} ${c.driver}${isHuman ? '<span class="res-human-tag">玩家</span>' : ''}</td>
            <td><span class="res-dot" style="background:${c.team.primary}"></span>${c.team.short || c.team.name}</td>
            <td>${timeText}</td>
            <td class="res-pts">+${pts}</td>
            <td>${c.pitCount || 0}</td>
            <td>${(c.telemetry && c.telemetry.fires) || 0}</td>
          </tr>`;
        }).join('');
      }

      const teamAgg = sim.teams.map((tm, i) => ({
        idx: i, name: tm.name, short: tm.short, color: tm.primary,
        pts: 0, bestPos: 99, pits: 0, fires: 0
      }));
      gpCars.forEach((c, idx) => {
        const pos = idx + 1;
        const ta = teamAgg[c.teamIdx];
        if (!ta) return;
        ta.pts += ptsFor(pos);
        ta.bestPos = Math.min(ta.bestPos, pos);
        ta.pits += c.pitCount || 0;
        ta.fires += (c.telemetry && c.telemetry.fires) || 0;
      });
      teamAgg.sort((a, b) => b.pts - a.pts || a.bestPos - b.bestPos);

      if (elResTeamTbody) {
        elResTeamTbody.innerHTML = teamAgg.map((ta, idx) => {
          const pos = idx + 1;
          const medal = pos === 1 ? '🥇' : (pos === 2 ? '🥈' : (pos === 3 ? '🥉' : `P${pos}`));
          const cls = pos <= 3 ? `is-podium-${pos}` : '';
          return `<tr class="${cls}">
            <td>${medal}</td>
            <td><span class="res-dot" style="background:${ta.color}"></span>${ta.name}</td>
            <td class="res-pts">${ta.pts}</td>
            <td>P${ta.bestPos < 99 ? ta.bestPos : '-'}</td>
            <td>${ta.pits}</td>
            <td>${ta.fires}</td>
          </tr>`;
        }).join('');
      }

      document.body.classList.add('is-results-screen');
      elResBackdrop.classList.add('open');
      currentBgmStage = 'podium';
      window.KISABgm?.play('podium', 0.95);
    };

    if (window.KISATransition && !elResBackdrop.classList.contains('open')) {
      window.KISATransition.run({
        kicker: 'CHECKERED FLAG · GRAND PRIX',
        title: '完赛颁奖 · 最终排名',
        accent: '#F59E0B',
        onMid: renderStandingsDom
      });
    } else {
      renderStandingsDom();
    }
  }

  document.getElementById('btn-res-close')?.addEventListener('click', () => {
    document.body.classList.remove('is-results-screen');
    elResBackdrop?.classList.remove('open');
  });
  document.getElementById('btn-res-rematch')?.addEventListener('click', () => {
    const doRematch = () => {
      document.body.classList.remove('is-results-screen');
      elResBackdrop?.classList.remove('open');
      currentBgmStage = 'race';
      window.KISABgm?.play('race', 0.8);
      sim.restartRace();
      replay.reset();
      replay.captureStep(true);
      if (lockedHumanCarId != null) {
        enforceLockedHumanControl();
        director.mode = 'drive';
        if (sim.state.countdown > 3.8) sim.state.countdown = 3.8;
      }
      syncDriveBtnUI();
      syncModeButtons();
    };
    if (window.KISATransition) {
      window.KISATransition.run({ kicker: 'NEW GRAND PRIX', title: '再来 1 局 · 发车集结', accent: '#E11D48', onMid: doRematch });
    } else {
      doRematch();
    }
  });
  document.getElementById('btn-res-replay')?.addEventListener('click', () => {
    const goReplay = () => {
      document.body.classList.remove('is-results-screen');
      elResBackdrop?.classList.remove('open');
      enterReplayMode(replay.getDurationRange().minRt);
    };
    if (window.KISATransition) {
      window.KISATransition.run({ kicker: 'REPLAY THEATRE', title: '进入本场回放', accent: '#38BDF8', onMid: goReplay });
    } else {
      goReplay();
    }
  });

  // Wire AAA page-to-page slash transitions on Home & Garage links!
  function bindPageTransitionLink(id, kicker, title, accent) {
    const el = document.getElementById(id);
    if (!el || !window.KISATransition) return;
    el.addEventListener('click', e => {
      const href = el.getAttribute('href');
      if (!href) return;
      e.preventDefault();
      window.KISATransition.navigate(href, { kicker, title, accent });
    });
  }
  bindPageTransitionLink('btn-home-menu', 'MAIN MENU', '返回主界面', '#38BDF8');
  bindPageTransitionLink('btn-back-garage', '3D GARAGE · SHOWROOM', '进入 3D 车库', '#E11D48');
  bindPageTransitionLink('btn-res-garage', '3D GARAGE · SHOWROOM', '返回 3D 车库', '#E11D48');
  bindPageTransitionLink('btn-res-home', 'MAIN MENU', '返回主界面', '#38BDF8');

  // =========================================================================
  // In-Race AAA 2-View Pause Menu (Main Menu <-> Settings Sub-Panel)
  // =========================================================================
  let racePaused = false;
  let tourPaused = false;
  let pauseSubView = 'main'; // 'main' | 'settings'
  const elPauseBackdrop = document.getElementById('pause-modal-backdrop');
  const elPmMainView = document.getElementById('pm-main-view');
  const elPmSettingsView = document.getElementById('pm-settings-view');
  const elPmKicker = document.getElementById('pm-kicker');
  const elPmTitle = document.getElementById('pm-title');
  const btnPauseToggle = document.getElementById('btn-pause-toggle');
  const pmBgmSlider = document.getElementById('pm-bgm-slider');
  const pmBgmVal = document.getElementById('pm-bgm-val');
  const pmSfxSlider = document.getElementById('pm-sfx-slider');
  const pmSfxVal = document.getElementById('pm-sfx-val');
  const pmSensSlider = document.getElementById('pm-sens-slider');
  const pmSensVal = document.getElementById('pm-sens-val');
  const pmVibOn = document.getElementById('pm-vib-on');
  const pmVibOff = document.getElementById('pm-vib-off');
  const pmTouchOn = document.getElementById('pm-touch-on');
  const pmTouchOff = document.getElementById('pm-touch-off');

  function setPauseSubView(viewName) {
    pauseSubView = viewName === 'settings' ? 'settings' : 'main';
    const isSet = pauseSubView === 'settings';
    if (elPmMainView) elPmMainView.style.display = isSet ? 'none' : '';
    if (elPmSettingsView) elPmSettingsView.style.display = isSet ? '' : 'none';
    if (elPmKicker) elPmKicker.textContent = isSet ? 'SETTINGS · 快捷设置' : 'RACE PAUSED · 比赛已暂停';
    if (elPmTitle) elPmTitle.textContent = isSet ? '⚙️ 游戏设置' : '⏸ 游戏暂停';
    if (isSet) syncPauseSettingsUI();
  }

  function syncPauseSettingsUI() {
    const bgmPct = window.KISABgm ? window.KISABgm.getVolume() : Number(localStorage.getItem('kisa_bgm_vol') || 45);
    const sfxPct = (() => {
      try { const v = localStorage.getItem('kisa_volume'); return v == null ? 70 : Math.round(Number(v)); } catch (_) { return 70; }
    })();
    const sensNow = Number(sim.state.steerSensitivity) || 1.0;
    const vibOn = window.KISABgm ? window.KISABgm.isVibrationEnabled() : true;
    if (pmBgmSlider) pmBgmSlider.value = String(bgmPct);
    if (pmBgmVal) pmBgmVal.textContent = `${bgmPct}%`;
    if (pmSfxSlider) pmSfxSlider.value = String(sfxPct);
    if (pmSfxVal) pmSfxVal.textContent = `${sfxPct}%`;
    if (pmSensSlider) pmSensSlider.value = String(Math.round(sensNow * 100));
    if (pmSensVal) pmSensVal.textContent = `${sensNow.toFixed(2)}x`;
    pmVibOn?.classList.toggle('active', vibOn);
    pmVibOff?.classList.toggle('active', !vibOn);
    pmTouchOn?.classList.toggle('active', useTouchUI);
    pmTouchOff?.classList.toggle('active', !useTouchUI);
  }

  function setRacePaused(paused) {
    if (replayState.active || elResBackdrop?.classList.contains('open')) return;
    racePaused = !!paused;
    if (racePaused) {
      setPauseSubView('main');
      elPauseBackdrop?.classList.add('open');
      audio?.silenceContinuous();
      window.KISABgm?.setDucked(true);
    } else {
      elPauseBackdrop?.classList.remove('open');
      window.KISABgm?.setDucked(false);
    }
    btnPauseToggle?.classList.toggle('active', racePaused);
  }

  btnPauseToggle?.addEventListener('click', () => {
    btnPauseToggle.blur();
    setRacePaused(!racePaused);
  });
  document.getElementById('btn-pause-x')?.addEventListener('click', () => setRacePaused(false));
  document.getElementById('btn-pause-resume')?.addEventListener('click', () => setRacePaused(false));
  document.getElementById('btn-pause-settings-resume')?.addEventListener('click', () => setRacePaused(false));
  document.getElementById('btn-pause-open-settings')?.addEventListener('click', () => setPauseSubView('settings'));
  document.getElementById('btn-pause-back')?.addEventListener('click', () => setPauseSubView('main'));
  document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
    setRacePaused(false);
    const doRestart = () => {
      currentBgmStage = 'race';
      window.KISABgm?.play('race', 0.8);
      sim.restartRace();
      replay.reset();
      replay.captureStep(true);
      if (lockedHumanCarId != null) {
        enforceLockedHumanControl();
        director.mode = 'drive';
        if (sim.state.countdown > 3.8) sim.state.countdown = 3.8;
      }
      syncDriveBtnUI();
      syncModeButtons();
    };
    if (window.KISATransition) {
      window.KISATransition.run({ kicker: 'RESTART RACE', title: '重新发车', accent: '#E11D48', onMid: doRestart });
    } else {
      doRestart();
    }
  });
  document.getElementById('btn-pause-garage')?.addEventListener('click', () => {
    setRacePaused(false);
    if (window.KISATransition) window.KISATransition.navigate('index.html#garage', { kicker: '3D GARAGE', title: '返回 3D 车库', accent: '#E11D48' });
    else window.location.href = 'index.html#garage';
  });
  document.getElementById('btn-pause-home')?.addEventListener('click', () => {
    setRacePaused(false);
    if (window.KISATransition) window.KISATransition.navigate('index.html', { kicker: 'MAIN MENU', title: '返回主界面', accent: '#38BDF8' });
    else window.location.href = 'index.html';
  });

  pmBgmSlider?.addEventListener('input', () => {
    const v = Number(pmBgmSlider.value);
    if (pmBgmVal) pmBgmVal.textContent = `${v}%`;
    window.KISABgm?.setVolume(v);
  });
  pmSfxSlider?.addEventListener('input', () => {
    const v = Number(pmSfxSlider.value);
    if (pmSfxVal) pmSfxVal.textContent = `${v}%`;
    try { localStorage.setItem('kisa_volume', String(v)); } catch (_) {}
    audio?.setVolume(v / 100);
    syncAudioBtnUI();
  });
  pmSensSlider?.addEventListener('input', () => {
    const s = Math.round(Number(pmSensSlider.value)) / 100;
    sim.state.steerSensitivity = s;
    if (pmSensVal) pmSensVal.textContent = `${s.toFixed(2)}x`;
    try { localStorage.setItem('kisa_steer_sens', s.toFixed(2)); } catch (_) {}
  });
  pmVibOn?.addEventListener('click', () => {
    try { localStorage.setItem('kisa_vibration', 'on'); } catch (_) {}
    window.KISABgm?.vibrate(25);
    syncPauseSettingsUI();
  });
  pmVibOff?.addEventListener('click', () => {
    try { localStorage.setItem('kisa_vibration', 'off'); } catch (_) {}
    syncPauseSettingsUI();
  });
  pmTouchOn?.addEventListener('click', () => {
    useTouchUI = true;
    document.body.classList.add('is-touch-ui');
    try { localStorage.setItem('kisa_touch_controls', 'on'); } catch (_) {}
    syncPauseSettingsUI();
  });
  pmTouchOff?.addEventListener('click', () => {
    useTouchUI = false;
    document.body.classList.remove('is-touch-ui');
    try { localStorage.setItem('kisa_touch_controls', 'off'); } catch (_) {}
    syncPauseSettingsUI();
  });

  // First-Visit Spotlight Tour for Live Race HUD (freezes race cleanly until completed!)
  function runRaceTour() {
    if (isTestArena || !window.KISATutorial || window.KISATutorial.isDone('race')) return;
    if (replayState.active || elResBackdrop?.classList.contains('open')) return;
    window.KISATutorial.start('race', [
      {
        selector: '#timing-tower',
        title: '🏆 左侧 · 实时排名与车况榜',
        desc: '实时显示全场名次、干/雨胎配方与寿命、车辆耐久和圈速差距。观战时点击任意车手名字，可以直接切过去跟拍他！'
      },
      {
        selector: '#top-banner',
        title: '🌤️ 顶部 · 圈数、随机天气与暂停',
        desc: '展示当前圈数、计时与动态随机天气（晴/小雨/中雨/暴雨）；点最右侧「⏸ 暂停」或按 ESC 可随时暂停比赛、调灵敏度与音乐音量。'
      },
      {
        selector: '#telemetry-card',
        title: '📊 右下 · 数字仪表盘与 6 速变速箱',
        desc: '查看车速、6 速档位条（Shift/Ctrl 升降档、R 切自动/手动）、轮胎寿命、车况耐久、技能充能与漂移小喷条。'
      },
      {
        selector: '#director-bar',
        title: '🎮 底部 · 手操接管、进站与快进',
        desc: '点「接管试驾 (T)」可随时自己开车（WASD 驾驶、空格漂移、E 技能/进站自动接管、Q 预约 BOX 进站、按住 V 看后视镜）；也可点「快进看排名」快速看赛果。'
      },
      {
        selector: '#top-nav-pill',
        title: '🏠 随时返回车库或主界面',
        desc: '想调整阵容或重新配车随时点这里返回。新手引导全部完成，点击下方按钮立刻发车开跑！',
        doneText: '🏁 开始比赛！'
      }
    ], {
      onStart: () => {
        tourPaused = true;
        audio?.silenceContinuous();
      },
      onFinish: () => {
        tourPaused = false;
      }
    });
  }
  if (!isTestArena && window.KISATutorial && !window.KISATutorial.isDone('race')) {
    tourPaused = true; // hold countdown quietly until loading curtain clears & tour starts
    const waitTourCheck = setInterval(() => {
      const wipe = document.getElementById('kisa-wipe');
      const wipeStillUp = wipe && wipe.classList.contains('is-active') && !wipe.classList.contains('state-out');
      if (!wipeStillUp) {
        clearInterval(waitTourCheck);
        setTimeout(() => {
          if (!runRaceTour()) tourPaused = false;
        }, 280);
      }
    }, 120);
    setTimeout(() => {
      clearInterval(waitTourCheck);
      if (tourPaused && !(window.KISATutorial && window.KISATutorial.isActive())) {
        if (!runRaceTour()) tourPaused = false;
      }
    }, 6200);
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' && !e.repeat) {
      if (elSetupBackdrop?.classList.contains('open') || elPitBackdrop?.classList.contains('open')) return;
      if (elPitDrawer?.classList.contains('open') && sim.state.racePhase === 'paused_pit') return;
      if (racePaused && pauseSubView === 'settings') {
        setPauseSubView('main');
      } else {
        setRacePaused(!racePaused);
      }
    }
  });

  // Hide local-server-only FFmpeg video export buttons when hosted statically (GitHub Pages / Bilibili Toy)
  (async function detectLocalExportServer() {
    const isLocalHost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    let hasServer = false;
    if (isLocalHost && urlParams.get('localExport') === '1') {
      try {
        const r = await fetch('/api/export/ping', { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (j && j.ok) hasServer = true;
      } catch (_) {}
    }
    if (hasServer) return;
    const selDir = document.getElementById('sel-export-dir');
    const btnBatch = document.getElementById('btn-rep-batch-export');
    const selEng = document.getElementById('sel-export-engine');
    if (selDir) selDir.style.display = 'none';
    if (btnBatch) btnBatch.style.display = 'none';
    if (selEng) {
      selEng.value = 'realtime';
      Array.from(selEng.options).forEach(o => {
        if (o.value.startsWith('offline')) o.disabled = true;
      });
    }
  })();

  // Called the moment the live (broadcast) race ends — before the replay overwrites the car states
  function captureBroadcastRecord() {
    if (isTestArena || !window.KISABatch) return;
    if (broadcastRecord && broadcastRecord.serial === sim.state.raceSerial && broadcastRecord.sessionId === SESSION_ID) return;
    const result = window.KISABatch.collectResult(sim, { broadcast: true, redFlag: sim.state.redFlag && sim.state.redFlag.results ? {
      time: sim.state.redFlag.triggerTime != null ? +sim.state.redFlag.triggerTime.toFixed(1) : null,
      tires: sim.cars.filter(c => !c.hiddenInTest).map(c => c.tireCompound)
    } : null });
    broadcastRecord = {
      serial: sim.state.raceSerial,
      sessionId: SESSION_ID,
      capturedAt: new Date().toISOString(),
      finished: sim.state.racePhase === 'finished',
      config: buildBatchConfig(),
      result
    };
    try { localStorage.setItem(LS_BROADCAST_KEY, JSON.stringify(broadcastRecord)); } catch (e) {}
    console.info('[KISA] 转播场结果已记录（百场统计的第 1 场）');
  }
  const SESSION_ID = Math.random().toString(36).slice(2);

  const elStatsBackdrop = document.getElementById('stats-modal-backdrop');
  const elStatsProgress = document.getElementById('stats-progress');
  const elStatsResults = document.getElementById('stats-results');
  const elStatsNote = document.getElementById('stats-config-note');
  const elStatsCount = document.getElementById('stats-count');
  const elStatsWorkers = document.getElementById('stats-workers');
  elStatsWorkers.value = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  let statsRun = null;   // { workers, results, total, ... } while running
  let statsLast = null;  // { record, results, summary } after a run

  function statsConfigNote(rec) {
    const cfg = rec.config;
    const grid = cfg.gridOrder.map(i => cfg.teams[i].short).join(' > ');
    const codes = cfg.teams.map(t => `${t.short}:${t.custom ? `v${t.version || '?'}` : '内置AI'}`).join('  ');
    return `转播场：${rec.finished ? '已完赛' : '未完整完赛（按最后状态计）'} · 记录于 ${rec.capturedAt.replace('T', ' ').slice(0, 19)}
发车顺序：${grid}
参赛代码（全场同一份，红旗只修车换胎、不改代码）：${codes}`;
  }

  function openStatsModal() {
    if (isTestArena) { alert('百场统计只在五圈正赛使用。'); return; }
    if (!broadcastRecord) {
      alert('请先完整跑完一场正赛（转播场）。跑完后它会作为百场统计的第 1 场，再用完全相同的配置批量跑其余场次。');
      return;
    }
    elStatsNote.textContent = statsConfigNote(broadcastRecord);
    elStatsNote.style.whiteSpace = 'pre-line';
    elStatsBackdrop.classList.add('open');
    if (statsLast && statsLast.record === broadcastRecord) renderStatsResults(statsLast.summary, statsLast.results.length);
  }

  function stopStatsRun(msg) {
    if (!statsRun) return;
    statsRun.workers.forEach(w => w.terminate());
    statsRun = null;
    if (msg) elStatsProgress.textContent = msg;
  }

  function startStatsRun() {
    if (statsRun) return;
    const rec = broadcastRecord;
    const total = Math.max(2, Math.min(1000, Math.round(Number(elStatsCount.value) || 100)));
    const nWorkers = Math.max(1, Math.min(16, Math.round(Number(elStatsWorkers.value) || 4)));
    const results = new Array(total).fill(null);
    results[0] = Object.assign({}, rec.result, { broadcast: true });
    const queue = [];
    for (let k = 1; k < total; k++) queue.push(k);
    const t0 = performance.now();
    let done = 1;
    elStatsResults.innerHTML = '';
    const workers = [];
    statsRun = { workers, results, total };

    const update = () => {
      const el = (performance.now() - t0) / 1000;
      const perRace = done > 1 ? el / (done - 1) : 0;
      const eta = perRace * (total - done);
      elStatsProgress.textContent = `已完成 ${done}/${total} 场` + (done > 1 && done < total ? ` · 预计还要 ${Math.floor(eta / 60)}分${Math.round(eta % 60)}秒` : '');
    };
    const finish = () => {
      const all = results.filter(Boolean);
      const summary = window.KISABatch.aggregate(all, rec.config.teams.map(t => ({ name: t.name, short: t.short, color: t.color })));
      statsLast = { record: rec, results: all, summary };
      stopStatsRun(`✅ 完成 ${all.length} 场 · 用时 ${((performance.now() - t0) / 1000).toFixed(0)}s`);
      renderStatsResults(summary, all.length);
    };
    const feed = (w) => {
      if (!statsRun) return;
      const k = queue.shift();
      if (k == null) {
        w.busy = false;
        if (workers.every(x => !x.busy)) finish();
        return;
      }
      w.busy = true;
      w.postMessage({ cmd: 'run', raceIdx: k, config: rec.config });
    };
    for (let i = 0; i < Math.min(nWorkers, total - 1); i++) {
      const w = new Worker('js/batch_worker.js?v=60');
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'result') {
          results[m.raceIdx] = m.res;
          done++;
          update();
          feed(w);
        } else if (m.type === 'error') {
          console.warn('[KISA] 百场统计：第', m.raceIdx + 1, '场出错', m.message);
          done++;
          update();
          feed(w);
        }
      };
      w.onerror = (err) => {
        console.error('[KISA] 百场统计线程错误', err.message || err);
        stopStatsRun(`❌ 线程出错：${err.message || err}`);
      };
      workers.push(w);
      feed(w);
    }
    update();
  }

  function renderStatsResults(summary, n) {
    const teamsMeta = broadcastRecord.config.teams;
    const f2 = v => v.toFixed(2);
    const teamRows = summary.teams.map(t => `
      <tr>
        <td>${t.rank}</td>
        <td class="st-team-name" style="color:${t.color};">${t.name}</td>
        <td class="st-pts">${t.avgPoints.toFixed(1)}</td>
        <td>${t.wins}</td>
        <td>${t.podiums}</td>
        <td>${f2(t.avgPos)}</td>
        <td>${f2(t.firesPerRace)} / ${f2(t.helisPerRace)}</td>
        <td>${t.avgHealth.toFixed(0)}%</td>
        <td>${f2(t.avgPits)}</td>
      </tr>`).join('');
    const carRows = summary.cars.map((c, k) => `
      <tr>
        <td>${k + 1}</td>
        <td style="color:${teamsMeta[c.teamIdx].color};">#${c.num} ${String(c.driver).split(' ')[0]}</td>
        <td>${f2(c.avgPos)}</td>
        <td>${c.wins}</td>
        <td>${c.podiums}</td>
      </tr>`).join('');
    const b = summary.broadcast;
    let verdict = '没有转播场数据';
    if (b.available) {
      const bOrderTxt = b.teamOrder.map(i => teamsMeta[i].short).join(' > ');
      const aOrderTxt = summary.teams.map(t => t.short).join(' > ');
      const wc = b.winnerCar;
      verdict = `
        <div>🎬 转播场（第 ${b.raceNumber} 场，预先指定，非挑选）车队排名：<b>${bOrderTxt}</b>${wc ? `　冠军车 #${wc.num} ${String(wc.driver).split(' ')[0]}` : ''}</div>
        <div>📊 ${n} 场综合车队排名：<b>${aOrderTxt}</b></div>
        <div class="${b.championSame ? 'st-ok' : 'st-diff'}">${b.championSame ? '✅ 冠军车队一致' : '⚠️ 冠军车队不一致'}：转播场冠军【${teamsMeta[b.teamOrder[0]].name}】在 ${n} 场里拿到车队第一的比例 ${(b.broadcastChampionWinRate * 100).toFixed(0)}%</div>
        <div class="${b.top3SameSet ? 'st-ok' : 'st-diff'}">${b.top3SameSet ? '✅ 前三名车队一致' : `⚠️ 前三名车队重合 ${b.top3Overlap}/3`}${b.exactSameOrder ? '（六队完整顺序也完全一致）' : ''}</div>`;
    }
    elStatsResults.innerHTML = `
      <div class="st-grid">
        <div class="st-box">
          <div class="st-box-title">🏆 车队排名 · F1 积分（25-18-15-12-10-8-6-4-2-1，两车相加）· 共 ${n} 场</div>
          <table>
            <tr><th>#</th><th>车队</th><th>场均积分</th><th>冠军</th><th>领奖台</th><th>平均名次</th><th>起火/吊装 每场</th><th>平均耐久</th><th>平均进站</th></tr>
            ${teamRows}
          </table>
        </div>
        <div class="st-box">
          <div class="st-box-title">🏎️ 个人车平均名次</div>
          <table>
            <tr><th>#</th><th>车</th><th>平均名次</th><th>冠军</th><th>领奖台</th></tr>
            ${carRows}
          </table>
        </div>
      </div>
      <div class="st-box" style="margin-top:12px;">
        <div class="st-box-title">🎬 转播场 vs 百场结果</div>
        <div class="st-verdict">${verdict}</div>
      </div>`;
    document.getElementById('stats-title').textContent = `📊 百场统计 · 同一套代码重复跑 ${n} 场`;
  }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  document.getElementById('btn-batch-stats').addEventListener('click', openStatsModal);
  document.getElementById('btn-batch-stats-rep').addEventListener('click', openStatsModal);
  document.getElementById('btn-stats-start').addEventListener('click', startStatsRun);
  document.getElementById('btn-stats-stop').addEventListener('click', () => stopStatsRun('⏹️ 已停止（结果未统计）'));
  document.getElementById('btn-stats-close').addEventListener('click', () => elStatsBackdrop.classList.remove('open'));
  document.getElementById('btn-stats-json').addEventListener('click', () => {
    if (!statsLast) { alert('还没有统计结果'); return; }
    const payload = {
      generatedAt: new Date().toISOString(),
      note: '第 1 场 = 转播场（预先指定，非挑选）；其余场次用完全相同的配置无画面批量跑',
      config: statsLast.record.config,
      summary: statsLast.summary,
      races: statsLast.results
    };
    downloadText(`kisa_stats_${statsLast.results.length}races.json`, JSON.stringify(payload, null, 1), 'application/json');
  });
  document.getElementById('btn-stats-csv').addEventListener('click', () => {
    if (!statsLast) { alert('还没有统计结果'); return; }
    const csv = window.KISABatch.toCsv(statsLast.summary, statsLast.results, statsLast.record.config.teams.map(t => ({ name: t.name })));
    downloadText(`kisa_stats_${statsLast.results.length}races.csv`, csv, 'text/csv;charset=utf-8');
  });

  // Smart Broadcast Auto-Director Camera Logic (Calm 7.5s+ TV Pacing + Instant Hard Cuts + Trackside Junction Spectator Cam!)
  // ===== Extra broadcast camera angles (side / on-board / chase / rear / head-on / trackside) =====
  const CAM_LABELS = {
    auto_car: '🎥 智能围绕该车',
    broadcast: '🦅 50°全局', closeup: '🎬 贴地特写', junction: '📹 路口迎头', overview: '🗺️ 全图俯视',
    side: '🚗 侧面跟拍', onboard: '👁️ 车载视角', tcam: '🎯 车尾追拍', rear: '🪞 后视镜', front: '⚡ 迎面跟拍',
    trackside: '📡 路边机位', pit: '🔧 维修区'
  };
  // How long the auto director holds each kind of shot (steady TV pacing for smooth voice-over commentary)
  const AUTO_SHOT_SECONDS = { broadcast: 7.4, trackside: 7.2, side: 5.5, closeup: 7.4, onboard: 4.4, tcam: 6.8, front: 5.0, rear: 4.4 };

  // Roadside camera posts every ~85m, standing on the OUTSIDE of the bend, 2.8m up — crisp low apex TV cams.
  const tracksidePosts = (() => {
    const posts = [];
    if (track.isTestTrack) return posts;
    const step = 85;
    for (let s = 20; s < track.totalLength - 10; s += step) {
      const sp = track.sampleAtS(s);
      const outSide = -(sp.turnSign || 1);
      const off = sp.width * 0.5 + 7.5;
      posts.push({ s, x: sp.x + sp.rx * off * outSide, y: sp.y + 2.8, z: sp.z + sp.rz * off * outSide });
    }
    return posts;
  })();

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function signedTrackGap(fromS, toS) {
    let ds = toS - fromS;
    if (ds < -track.totalLength * 0.5) ds += track.totalLength;
    if (ds > track.totalLength * 0.5) ds -= track.totalLength;
    return ds;
  }

  function resolveRamVictimCar(ev) {
    if (!ev) return null;
    if (ev.victimId != null && sim.cars[ev.victimId]) return sim.cars[ev.victimId];
    const m = typeof ev.label === 'string' ? ev.label.match(/顶飞\s*#(\d+)/) : null;
    if (m) {
      const vc = sim.cars.find(c => c.num === m[1]);
      if (vc) return vc;
    }
    return null;
  }

  // Deterministic pseudo-random (same race + same moment + same variant seed => identical auto shot)
  function directorRand(seed) {
    const s = seed + (director._bakeVariantSeed || 0) * 137.13;
    const v = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    return v - Math.floor(v);
  }

  // Distance (m along the track) to the nearest CROSS-TEAM ENEMY ahead / behind (never confuses teammates for rivals!)
  function neighbourGaps(car) {
    let ahead = 999, behind = 999, aheadCar = null, behindCar = null, packCount = 1;
    const L = track.totalLength;
    for (const o of sim.cars) {
      if (o.id === car.id || o.teamIdx === car.teamIdx || o.hiddenInTest || o.isSpectatorCar ||
          o.pitState !== 'none' || o.rescuedByHeli || o.finished) continue;
      let ds = o.s - car.s;
      if (ds < -L * 0.5) ds += L;
      if (ds > L * 0.5) ds -= L;
      const dist3d = Math.hypot(o.x - car.x, o.z - car.z);
      if (Math.abs(ds) < 18 || dist3d < 18) packCount++;
      if (ds > 0 && ds < ahead) { ahead = ds; aheadCar = o; }
      if (ds < 0 && -ds < behind) { behind = -ds; behindCar = o; }
    }
    return { ahead, behind, aheadCar, behindCar, packCount };
  }

  // Score every cross-team battle on track: locks onto P1 title fights against enemy teams,
  // hunts exciting midfield brawls when leaders separate, and chases trailing finishers post-P1!
  function analyzeRaceBattles(onTrackCars) {
    const anyFinished = sim.cars.some(c => !c.hiddenInTest && c.finished);
    let best = null;
    let runnerUp = null;
    let p1EnemyGap = 999;

    const p1 = onTrackCars.find(c => c.rank === 1);
    const topEnemy = p1 && onTrackCars.find(c => c.teamIdx !== p1.teamIdx);
    const p1TimeGap = (p1 && topEnemy)
      ? Math.max(0, (topEnemy.gapToLeader || 0) - (p1.gapToLeader || 0))
      : 999;
    if (p1 && topEnemy) {
      p1EnemyGap = Math.abs(signedTrackGap(topEnemy.s, p1.s));
    }

    const isLateMode = sim.state.time >= 228.0;

    for (const c of onTrackCars) {
      const g = neighbourGaps(c);
      const tightGap = Math.min(g.ahead, g.behind);
      const duelPartner = g.ahead <= g.behind ? g.aheadCar : g.behindCar;
      const topRank = duelPartner ? Math.min(c.rank, duelPartner.rank) : c.rank;
      const hasAction = (c.nitroTimer > 0 || c.overdriveTimer > 0 || c.miniTurboTimer > 0 ||
        c.shieldTimer > 0 || c.bananaSpinTimer > 0 || c.onFire || c.airborne);
      const partnerAction = duelPartner && (duelPartner.nitroTimer > 0 || duelPartner.overdriveTimer > 0 ||
        duelPartner.miniTurboTimer > 0 || duelPartner.bananaSpinTimer > 0 || duelPartner.onFire);
      const nearMissile = sim.missiles && sim.missiles.some(m => Math.hypot(m.x - c.x, m.z - c.z) < 32);
      const closingFast = (g.ahead < 16.0 && g.aheadCar && (c.speed - g.aheadCar.speed) > 2.2) ? 34 : 0;

      let isFighting, isFinalHalfSprint = false, nearFinishLine = false, score;
      if (!isLateMode) {
        // v101 first half (<04:00): protect real head-to-head title duels (<38m apart), let midfield 0.1s packs beat solo leaders!
        const isClockTitleContender = p1TimeGap <= 2.8 && p1EnemyGap < 38.0 && (c.id === p1.id || c.id === topEnemy.id);
        isFighting = tightGap < 20.0 || g.packCount >= 3 || isClockTitleContender;
        const closeness = tightGap < 4.5 ? 105
          : tightGap < 8.5 ? 86
          : tightGap < 13.0 ? 64
          : tightGap < 18.0 ? 38
          : tightGap < 22.0 ? 18 : 0;
        const titleMult = (topRank <= 2 && (tightGap < 22.0 || isClockTitleContender)) ? 2.65
          : (topRank <= 4 && tightGap < 22.0) ? 1.7
          : (tightGap < 22.0 ? 1.2 : 1.0);
        const packBonus = g.packCount >= 3 ? Math.min(62, (g.packCount - 2) * 30) : 0;
        const heatBonus = (hasAction ? 30 : 0) + (partnerAction ? 22 : 0) + (nearMissile ? 34 : 0) + ((g.ahead < 15.0 && g.aheadCar && (c.speed - g.aheadCar.speed) > 2.2) ? 34 : 0);
        const lastLapBoost = (c.lap >= sim.state.totalLaps && c.rank <= 4) ? 1.35 : 1.0;
        let finishSprint = 0;
        const onFinalApproach = c.lap >= sim.state.totalLaps && c.s > track.totalLength * 0.66;
        if (!anyFinished && onFinalApproach) {
          if (c.rank === 1) finishSprint = 240 + (c.s / Math.max(1, track.totalLength)) * 80;
          else if (c.rank === 2 && p1TimeGap <= 4.5) finishSprint = 195 + (c.s / Math.max(1, track.totalLength)) * 70;
          nearFinishLine = c.rank <= 2 && finishSprint > 0;
        } else if (anyFinished) {
          const lineBonus = c.lap >= sim.state.totalLaps ? (c.s / Math.max(1, track.totalLength)) * 55 : 0;
          finishSprint = 42 + lineBonus + Math.max(0, 14 - c.rank) * 4;
          nearFinishLine = c.lap >= sim.state.totalLaps && c.s > track.totalLength * 0.68 && (c.speed || 0) > 10;
        }
        const soloFallback = !isFighting ? Math.max(1, 14 - c.rank * 1.1) : 0;
        const clockDuelBonus = isClockTitleContender
          ? (175 + (p1TimeGap <= 1.5 ? 60 : 0) + (c.lap >= sim.state.totalLaps ? 45 : 0))
          : 0;
        score = ((closeness + packBonus) * titleMult + heatBonus) * lastLapBoost + finishSprint + clockDuelBonus + soloFallback;
      } else {
        // v94+v100 anti-solo, physical-battle & unmissable P1/P2 finish-sprint scoring (>=04:00)
        isFinalHalfSprint = p1TimeGap <= 2.5 && c.lap >= sim.state.totalLaps && c.s > track.totalLength * 0.55 && (c.id === p1.id || c.id === topEnemy.id);
        const isPhysicalBattle = tightGap < 21.0 || g.packCount >= 3 || (tightGap < 32.0 && (hasAction || partnerAction || nearMissile));
        isFighting = isPhysicalBattle || isFinalHalfSprint;
        const closeness = tightGap < 4.5 ? 110
          : tightGap < 8.5 ? 90
          : tightGap < 13.5 ? 68
          : tightGap < 19.0 ? 42
          : tightGap < 25.0 ? 20 : 0;
        const titleMult = (topRank <= 2 && (tightGap < 24.0 || isFinalHalfSprint)) ? 2.6
          : (topRank <= 4 && tightGap < 24.0) ? 1.65
          : (tightGap < 24.0 ? 1.15 : 1.0);
        const packBonus = g.packCount >= 3 ? Math.min(68, (g.packCount - 2) * 32) : 0;
        const heatBonus = (tightGap < 35.0 ? ((hasAction ? 28 : 0) + (partnerAction ? 22 : 0)) : 0) + (nearMissile ? 40 : 0) + (closingFast ? 36 : 0);
        const lastLapBoost = (c.lap >= sim.state.totalLaps && (tightGap < 22.0 || isFinalHalfSprint)) ? 1.35 : 1.0;
        let finishSprint = 0;
        nearFinishLine = c.lap >= sim.state.totalLaps && c.s > track.totalLength * 0.64 && (c.speed || 0) > 10;
        if (!anyFinished && nearFinishLine) {
          if (c.rank === 1) finishSprint = 240 + (c.s / Math.max(1, track.totalLength)) * 80;
          else if (c.rank === 2 && p1TimeGap <= 4.5) finishSprint = 195 + (c.s / Math.max(1, track.totalLength)) * 70;
        } else if (anyFinished && nearFinishLine) {
          finishSprint = 48 + (c.s / Math.max(1, track.totalLength)) * 65;
        }
        const movingOk = (c.speed || 0) > 12;
        const gapCatchBonus = movingOk && tightGap < 65.0 ? (65.0 - tightGap) * 0.25 : 0;
        const soloFallback = !isFighting ? (movingOk ? Math.max(1, 8 - c.rank * 0.4 + gapCatchBonus) : 0.1) : 0;
        const clockDuelBonus = isFinalHalfSprint ? (180 + (p1TimeGap <= 1.5 ? 60 : 0)) : 0;
        score = ((closeness + packBonus) * titleMult + heatBonus) * lastLapBoost + finishSprint + clockDuelBonus + soloFallback;
      }

      const preferCar = (g.ahead < 13.5 && g.ahead <= g.behind) ? c
        : (g.behind < 13.5 && g.behindCar && g.behindCar.pitState === 'none') ? g.behindCar
        : c;

      const cand = { car: preferCar, anchorCar: c, partner: duelPartner, tightGap, g, isFighting, isFinalHalfSprint, nearFinishLine, topRank, score };
      if (!best || cand.score > best.score) {
        if (best && best.car.teamIdx !== cand.car.teamIdx) runnerUp = best;
        best = cand;
      } else if (!runnerUp || (cand.score > runnerUp.score && cand.car.teamIdx !== best.car.teamIdx)) {
        runnerUp = cand;
      }
    }
    return { best, runnerUp, p1EnemyGap, p1TimeGap, p1, topEnemy, anyFinished };
  }

  function chooseAutoKind(car, preferClose, gHint) {
    const g = gHint || neighbourGaps(car);
    const inDuel = Math.min(g.ahead, g.behind) < 16.0;
    const isChaser = g.ahead < 13.5;
    const inPack = g.packCount >= 3;

    // Pure 3rd-person broadcast angles in Auto mode (no blind 1st-person onboard or backward rear flips!)
    // Manual hotkeys & custom override chips can still use onboard/rear/front anytime.
    const w = {
      tcam: isChaser ? 4.2 : (inDuel ? 3.4 : 2.8),
      closeup: inDuel ? 4.4 : (inPack ? 3.2 : 2.0),
      trackside: (inPack || inDuel) ? 2.4 : 2.8,
      broadcast: inDuel ? 1.2 : (inPack ? 2.8 : 3.6),
      side: (director.autoKind !== 'side' && (g.ahead < 9.5 || g.behind < 9.5)) ? 1.4 : 0,
      onboard: 0,
      rear: 0,
      front: sim.state.time < 9.0 ? 2.2 : 0
    };
    if (director.autoKind) w[director.autoKind] = 0;
    const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
    let r = directorRand(Math.floor(sim.state.time * 4) + car.id * 31.7) * total;
    for (const [k, v] of Object.entries(w)) {
      r -= v;
      if (r <= 0) return k;
    }
    return 'closeup';
  }

  function setAutoShot(kind, customHold) {
    director.shotAge = 0;
    director.autoKind = kind;
    director.autoSwitchCooldown = customHold || AUTO_SHOT_SECONDS[kind] || 7.0;
    director.tracksidePostIdx = -1;
  }

  function findActiveDirectorOverride(rt) {
    if (!replayState.active && !exportState.active) return null;
    if (director._overrideDisabledInExport) return null;
    const issues = replay.getIssueMarkers ? replay.getIssueMarkers() : [];
    for (let i = 0; i < issues.length; i++) {
      const mk = issues[i];
      if (mk && mk.carId != null && mk.carId >= 0 && rt >= mk.startRt && rt <= mk.endRt) {
        return { startRt: mk.startRt, endRt: mk.endRt, carId: mk.carId, cam: mk.cam || 'auto_car', isFromIssue: true };
      }
    }
    const list = replay.getDirectorOverrides ? replay.getDirectorOverrides() : [];
    for (let i = 0; i < list.length; i++) {
      const ov = list[i];
      if (ov && rt >= ov.startRt && rt <= ov.endRt) return ov;
    }
    return null;
  }

  function findLockedSegmentAt(rt) {
    if (!replayState.active && !exportState.active) return null;
    const locked = replay.getLockedSegments ? replay.getLockedSegments() : [];
    for (let i = 0; i < locked.length; i++) {
      const z = locked[i];
      if (z && rt >= z.startRt - 0.001 && rt <= z.endRt + 0.001) return z;
    }
    return null;
  }

  function mergeLockedIntoSchedule(autoList, lockedList) {
    let pieces = (autoList || []).map(s => ({ ...s }));
    if (!Array.isArray(lockedList) || !lockedList.length) return pieces;
    const zones = lockedList.slice().sort((a, b) => a.startRt - b.startRt);
    for (const z of zones) {
      const shots = z ? (Array.isArray(z.shots) ? z.shots : z.frozenShots) : null;
      if (!shots || !shots.length) continue;
      const next = [];
      for (const p of pieces) {
        if (p.endRt <= z.startRt + 0.001 || p.startRt >= z.endRt - 0.001) {
          next.push(p);
        } else {
          if (p.startRt < z.startRt - 0.02) next.push({ ...p, endRt: +z.startRt.toFixed(2) });
          if (p.endRt > z.endRt + 0.02) next.push({ ...p, startRt: +z.endRt.toFixed(2) });
        }
      }
      for (const sh of shots) {
        next.push({ ...sh });
      }
      next.sort((a, b) => (a.startRt - b.startRt) || (a.endRt - b.endRt));
      pieces = next;
    }
    return pieces;
  }

  function findScheduledShot(rt) {
    if ((!replayState.active && !exportState.active) || director._bakingSchedule) return null;
    const sched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : null;
    if (!Array.isArray(sched) || sched.length === 0) return null;
    let lo = 0, hi = sched.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const seg = sched[mid];
      if (rt < seg.startRt) hi = mid - 1;
      else if (rt > seg.endRt) lo = mid + 1;
      else return seg;
    }
    return sched[Math.max(0, Math.min(sched.length - 1, lo))];
  }

  function bakeReplayDirectorSchedule(variantSeedOverride) {
    if (!replay.setDirectorSchedule || replay.getFrameCount() < 2) return [];
    const rng = replay.getDurationRange();
    if (isTestArena) {
      const testCid = (sim.state.testExam && sim.state.testExam.carId != null) ? sim.state.testExam.carId : 0;
      const lockedCam = (director.mode && director.mode !== 'auto' && director.mode !== 'drive') ? director.mode : 'closeup';
      const single = [{ startRt: +rng.minRt.toFixed(2), endRt: +rng.maxRt.toFixed(2), cam: lockedCam, carId: testCid, anchorS: null, postIdx: -1, sideSign: 1 }];
      replay.setDirectorSchedule(single);
      return single;
    }
    const seed = variantSeedOverride != null
      ? variantSeedOverride
      : (replay.getDirectorVariantSeed ? replay.getDirectorVariantSeed() : 0);
    if (replay.setDirectorVariantSeed) replay.setDirectorVariantSeed(seed);
    const savedRt = replayState.currentRt;
    const savedPlaying = replayState.playing;
    const savedMode = director.mode;
    const savedManual = director.manualFocusId;
    const savedFocus = director.focusCarId;
    const savedPrevFocus = director.prevFocusCarId;
    const savedPrevShot = director.prevShotKind;
    const savedEye = director.eye.slice();
    const savedTarget = director.target.slice();
    const savedFov = director.fovRad;

    director._bakingSchedule = true;
    director._bakeVariantSeed = seed;
    replayState.playing = false;
    if (isTestArena) {
      const testCid = (sim.state.testExam && sim.state.testExam.carId != null) ? sim.state.testExam.carId : 0;
      const rawC = elExportCam ? elExportCam.value : 'closeup';
      director.mode = rawC === 'auto' ? 'closeup' : rawC;
      director.manualFocusId = (elExportCar && elExportCar.value !== 'auto') ? Number(elExportCar.value) : testCid;
      director.focusCarId = director.manualFocusId;
    } else {
      director.mode = 'auto';
      director.manualFocusId = null;
    }
    director.prevFocusCarId = -1;
    director.prevShotKind = '';
    director.lastClearedGateS = null;
    director.autoJunctionTimer = 0;
    director.calmOverviewTimer = 0;
    director.lastCalmOverviewSimT = -99;
    director.autoSwitchCooldown = 0;
    director.autoCloseUpTimer = 0;
    director.shotAge = 0;
    director.duelStreakSec = 0;
    director.ramHoldUntil = -1;
    director.ramEvtKey = null;

    const segments = [];
    const step = 0.1;
    let cur = null;

    try {
      for (let rt = rng.minRt; rt <= rng.maxRt + 0.001; rt += step) {
        const crt = Math.min(rng.maxRt, rt);
        replayState.currentRt = crt;
        replay.restoreAtReplayTime(crt, step);
        const cs = updateDirectorCamera(step);
        const anchorR = cs.shot === 'junction' && director.junctionAnchorS != null ? Math.round(director.junctionAnchorS) : null;
        const postIdx = cs.shot === 'trackside' ? director.tracksidePostIdx : -1;
        const sig = `${cs.shot}|${cs.focusCarId}|${anchorR ?? ''}|${postIdx}`;
        if (!cur || cur._sig !== sig) {
          if (cur) {
            cur.endRt = +crt.toFixed(2);
            delete cur._sig;
            segments.push(cur);
          }
          cur = {
            _sig: sig,
            startRt: +crt.toFixed(2),
            endRt: +rng.maxRt.toFixed(2),
            cam: cs.shot,
            carId: cs.focusCarId,
            anchorS: cs.shot === 'junction' && director.junctionAnchorS != null ? +director.junctionAnchorS.toFixed(1) : null,
            postIdx,
            sideSign: director.sideSign || 1
          };
        } else {
          cur.endRt = +crt.toFixed(2);
        }
      }
      if (cur) {
        cur.endRt = +rng.maxRt.toFixed(2);
        delete cur._sig;
        segments.push(cur);
      }
      // Collapse stray <2.1s non-intro/non-junction/non-overview micro-cuts iteratively so zero 0.4s-1.8s blips remain
      let smoothed = segments.map(s => ({ ...s }));
      let shrunk = true;
      while (shrunk) {
        shrunk = false;
        const nextPass = [];
        for (let i = 0; i < smoothed.length; i++) {
          const sg = smoothed[i];
          const dur = sg.endRt - sg.startRt;
          const isIntro = sg.cam && sg.cam.startsWith('grid_intro_');
          if (nextPass.length > 0 && !isIntro && dur < 2.1 && sg.cam !== 'junction' && sg.cam !== 'overview') {
            nextPass[nextPass.length - 1].endRt = sg.endRt;
            shrunk = true;
          } else if (nextPass.length > 0 && nextPass[nextPass.length - 1].cam === sg.cam &&
                     nextPass[nextPass.length - 1].carId === sg.carId &&
                     nextPass[nextPass.length - 1].anchorS === sg.anchorS &&
                     nextPass[nextPass.length - 1].postIdx === sg.postIdx) {
            nextPass[nextPass.length - 1].endRt = sg.endRt;
            shrunk = true;
          } else {
            nextPass.push(sg);
          }
        }
        smoothed = nextPass;
      }
      const locked = replay.getLockedSegments ? replay.getLockedSegments() : [];
      const issues = replay.getIssueMarkers ? replay.getIssueMarkers() : [];
      const issueFrozen = issues.filter(m => m && Array.isArray(m.frozenShots) && m.frozenShots.length);
      const merged = mergeLockedIntoSchedule(smoothed, [...issueFrozen, ...locked]);
      replay.setDirectorSchedule(merged);
      return merged;
    } finally {
      director._bakingSchedule = false;
      director._bakeVariantSeed = 0;
      replayState.currentRt = savedRt;
      replayState.playing = savedPlaying;
      director.mode = savedMode;
      director.manualFocusId = savedManual;
      director.focusCarId = savedFocus;
      director.prevFocusCarId = savedPrevFocus;
      director.prevShotKind = savedPrevShot;
      director.eye = savedEye;
      director.target = savedTarget;
      director.fovRad = savedFov;
      replay.restoreAtReplayTime(savedRt, 0);
    }
  }

  function updateDirectorCamera(dt) {
    director.autoSwitchCooldown -= dt;
    director.shotAge = (director.shotAge || 0) + dt;
    const racingNow = sim.state.racePhase === 'racing';

    const onTrackCars = sim.cars
      .filter(c => !c.hiddenInTest && !c.finished && !c.rescuedByHeli && c.pitState === 'none')
      .sort((a, b) => a.rank - b.rank);

    // Custom Replay Override Window: guarantees user-picked car + angle without touching locked schedule outside window
    const activeOverride = director._bakingSchedule ? null : findActiveDirectorOverride(replayState.currentRt);
    if (activeOverride) {
      director._inOverride = true;
      if (activeOverride.carId != null && sim.cars[activeOverride.carId]) {
        director.focusCarId = activeOverride.carId;
      }
      director.autoJunctionTimer = 0;
      director.autoCloseUpTimer = 0;
    } else if (director._inOverride) {
      director._inOverride = false;
      director.autoSwitchCooldown = 0;
      director.shotAge = 0;
    }

    // Time-Locked Replay Storyboard: makes scrubbing backward/forward & 0.5x/2x/export 100% deterministic to timestamp `rt`!
    const scheduledShot = (!activeOverride && director.mode === 'auto' && director.manualFocusId === null &&
      (replayState.active || exportState.active) && !director._bakingSchedule)
      ? findScheduledShot(replayState.currentRt)
      : null;

    let overviewAlertNow = false;
    let isGpIntro = false;
    let introBeat = 0;

    if (scheduledShot) {
      if (scheduledShot.carId != null && sim.cars[scheduledShot.carId]) {
        director.focusCarId = scheduledShot.carId;
      }
      if (scheduledShot.anchorS != null) director.junctionAnchorS = scheduledShot.anchorS;
      if (scheduledShot.postIdx != null && scheduledShot.postIdx >= 0) director.tracksidePostIdx = scheduledShot.postIdx;
      if (scheduledShot.sideSign != null) director.sideSign = scheduledShot.sideSign;
      if (scheduledShot.cam && scheduledShot.cam.startsWith('grid_intro_')) {
        isGpIntro = true;
        introBeat = Number(scheduledShot.cam.slice(-1)) || 4;
      }
    } else {
    // Never jump to high-altitude satellite overview when cars approach a bomb, on final lap, or in a tight title fight!
    const preBattles = analyzeRaceBattles(onTrackCars);
    const roadLapNow = onTrackCars.reduce((m, c) => Math.max(m, c.lap || 1), 1);
    const hasImminentBomb = !!(sim.bombs && sim.bombs.some(bm =>
      onTrackCars.some(c => { const ds = signedTrackGap(c.s, bm.s); return ds > -15.0 && ds < 145.0; })
    ));
    const suppressOverview = hasImminentBomb || roadLapNow >= sim.state.totalLaps ||
      preBattles.p1TimeGap <= 3.0 || !!(preBattles.best && preBattles.best.tightGap < 15.0);
    overviewAlertNow = (!activeOverride && director.mode === 'auto' && racingNow && !suppressOverview && (sim.state.overviewCamTimer || 0) > 0);
    const overviewJustEnded = !!(director.wasAutoOverview && !overviewAlertNow);
    director.wasAutoOverview = overviewAlertNow;

    const hadEventShot = director.autoCloseUpTimer > 0 || director.autoJunctionTimer > 0;
    if (director.autoCloseUpTimer > 0) director.autoCloseUpTimer -= dt;
    if (director.calmOverviewTimer > 0) director.calmOverviewTimer -= dt;
    if (director.autoJunctionTimer > 0) {
      director.autoJunctionTimer -= dt;
      director.junctionElapsed = (director.junctionElapsed || 0) + dt;
    } else {
      director.junctionElapsed = 0;
    }
    if (director.junctionHoldTimer > 0) director.junctionHoldTimer -= dt;

    // Stage 2 -> Stage 3 Auto-Release: for bombs, track trailing top pack AND hold ~2.6s aftermath AFTER impact blast!
    if (director.mode === 'auto' && director.autoJunctionTimer > 0 && director.junctionAnchorS != null) {
      const anch = director.junctionAnchorS;
      const isBombGate = !!director.junctionIsBomb;
      const maxTotalSec = isBombGate ? 7.4 : 2.9;
      const hasLiveItemAtGate = sim.trackItems && sim.trackItems.some(it => it.active && Math.abs(signedTrackGap(anch, it.s)) < 8.0);
      const hasLiveBombAtGate = sim.bombs && sim.bombs.some(bm => Math.abs(signedTrackGap(anch, bm.s)) < 8.0);
      const hasBombBlastAtGate = isBombGate && (
        (sim.empWaves && sim.empWaves.some(w => w.isBombBlast)) ||
        sim.cars.some(c => !c.hiddenInTest && !c.finished && (c.airborne || (c.speed || 0) < 23) &&
          Math.abs(signedTrackGap(anch, c.s)) < 28.0)
      );
      const packIds = director.junctionPackIds;
      const maxTailWait = isBombGate ? 120.0 : 80.0;

      const packStillApproaching = (director.junctionElapsed < maxTotalSec - 0.8) &&
        (hasLiveItemAtGate || hasLiveBombAtGate) &&
        sim.cars.some(c => {
          if (c.hiddenInTest || c.finished || c.pitState !== 'none' || c.rescuedByHeli) return false;
          if (packIds && !packIds.has(c.id)) return false;
          const ds = signedTrackGap(c.s, anch);
          return ds > -4.0 && ds < maxTailWait;
        });

      if (director.junctionElapsed >= maxTotalSec) {
        director.autoJunctionTimer = 0;
      } else if (hasBombBlastAtGate) {
        director.junctionAftermath = Math.max(director.junctionAftermath ?? 0, 2.5);
        director.autoJunctionTimer = Math.max(director.autoJunctionTimer, 2.5);
      } else if (packStillApproaching) {
        director.junctionAftermath = Math.max(director.junctionAftermath ?? 0, isBombGate ? 1.8 : 0.55);
        director.autoJunctionTimer = Math.max(director.autoJunctionTimer, isBombGate ? 2.0 : 0.8);
      } else {
        director.junctionAftermath = (director.junctionAftermath ?? (isBombGate ? 1.8 : 0.55)) - dt;
        if (director.junctionAftermath <= 0) {
          director.autoJunctionTimer = 0;
        }
      }
    }

    // An event shot just ended: allow immediate fresh cut unless already inside a close duel
    if (hadEventShot && director.autoCloseUpTimer <= 0 && director.autoJunctionTimer <= 0) {
      director.autoSwitchCooldown = 0;
    }

    // Pick best action car / suspense-protected broadcast sequence in Auto mode
    if (director.mode === 'auto' && !activeOverride) {
      let gateTargetS = null;
      let gateCarId = null;
      let gateLeadDist = 0;
      let gateIsBomb = false;

      const p1FinalApproach = !!(preBattles.p1 && !preBattles.anyFinished && preBattles.p1.lap >= sim.state.totalLaps && preBattles.p1.s > track.totalLength * 0.66);

      // Bombs take highest priority, cutting ~2.2s before arrival (<82m), but stalled/distant tail cars don't steal final-lap finishes
      if (sim.bombs && sim.bombs.length > 0) {
        const bm = sim.bombs[0];
        let bestD = 999;
        for (const c of onTrackCars) {
          if (p1FinalApproach && (c.rank > 3 || (c.gapToLeader || 0) > 35)) continue;
          if ((c.speed || 0) < 8.5) continue;
          const ds = signedTrackGap(c.s, bm.s);
          if (ds > -4.0 && ds < 82.0 && ds < bestD) {
            bestD = ds;
            gateTargetS = bm.s;
            gateCarId = c.id;
            gateLeadDist = ds;
            gateIsBomb = true;
          }
        }
      }
      // Generic item boxes ONLY trigger junction cam if on-screen focus car (or immediate duel partner) hits them — zero cross-map jump cuts!
      if (gateTargetS == null && !p1FinalApproach && director.shotAge >= 4.2 && sim.trackItems && sim.trackItems.some(it => it.active)) {
        const itemDetectDist = 48.0;
        const fcGate = sim.cars[director.focusCarId];
        for (const c of onTrackCars) {
          const isCurOrNeighbor = fcGate && (c.id === fcGate.id || Math.abs(signedTrackGap(fcGate.s, c.s)) < 24.0);
          if (!isCurOrNeighbor) continue;
          const gateIt = sim.trackItems.find(it => {
            if (!it.active) return false;
            const ds = signedTrackGap(c.s, it.s);
            return ds > -4.0 && ds < itemDetectDist;
          });
          if (gateIt) {
            gateTargetS = gateIt.s;
            gateCarId = c.id;
            gateLeadDist = signedTrackGap(c.s, gateIt.s);
            break;
          }
        }
      }

      if (overviewAlertNow) {
        director.autoJunctionTimer = 0;
        director.autoCloseUpTimer = 0;
      } else if (director.manualFocusId === null && gateTargetS != null &&
                 (gateIsBomb || overviewJustEnded || (director.shotAge >= 3.0 && director.autoJunctionTimer <= 0)) &&
                 Math.abs(signedTrackGap(director.lastClearedGateS ?? -999, gateTargetS)) > 6.0) {
        // Stage 2: Lock onto front car + contending trailing batch (<=95m bomb so P2-P4 collisions stay on cam / <=24m items)
        const packSpreadBehindLead = gateIsBomb ? 95.0 : 24.0;
        const maxBatchDist = gateLeadDist + packSpreadBehindLead;
        const packIds = new Set([gateCarId]);
        for (const c of onTrackCars) {
          const ds = signedTrackGap(c.s, gateTargetS);
          if (ds > -4.0 && ds <= maxBatchDist) packIds.add(c.id);
        }
        director.shotAge = 0;
        director.focusCarId = gateCarId;
        director.junctionAnchorS = gateTargetS;
        director.lastClearedGateS = gateTargetS;
        director.junctionIsBomb = gateIsBomb;
        director.junctionPackIds = packIds;
        director.junctionElapsed = 0;
        director.junctionAftermath = gateIsBomb ? 1.8 : 0.55;
        director.autoJunctionTimer = gateIsBomb ? 6.2 : 2.8;
        director.autoCloseUpTimer = 0;
        director.autoSwitchCooldown = gateIsBomb ? 6.2 : 3.0;
      } else if (director.manualFocusId === null) {
        if (director.lastClearedGateS != null) {
          const stillThere = (sim.trackItems && sim.trackItems.some(it => it.active && Math.abs(signedTrackGap(director.lastClearedGateS, it.s)) < 6.0)) ||
                             (sim.bombs && sim.bombs.some(bm => Math.abs(signedTrackGap(director.lastClearedGateS, bm.s)) < 6.0));
          if (!stillThere) director.lastClearedGateS = null;
        }

        const isLateNow = sim.state.time >= 228.0;
        const { best: bestBattle, runnerUp: altBattle, p1EnemyGap, p1TimeGap, p1: titleP1, topEnemy: titleP2, anyFinished } = preBattles;
        const curFocus = sim.cars[director.focusCarId];
        const curGaps = curFocus ? neighbourGaps(curFocus) : { ahead: 999, behind: 999, packCount: 1 };
        const curTightGap = Math.min(curGaps.ahead, curGaps.behind);
        const curEnemyPartner = curGaps.ahead <= curGaps.behind ? curGaps.aheadCar : curGaps.behindCar;
        const isClockDuelFocus = isLateNow
          ? !!(p1TimeGap <= 2.5 && curFocus && titleP1 && titleP2 &&
              curFocus.lap >= sim.state.totalLaps && curFocus.s > track.totalLength * 0.55 &&
              (curFocus.id === titleP1.id || curFocus.id === titleP2.id))
          : !!(p1TimeGap <= 2.8 && curFocus && titleP1 && titleP2 && (curFocus.id === titleP1.id || curFocus.id === titleP2.id));
        const curIsFighting = !!(curFocus && !curFocus.finished && curFocus.pitState === 'none' &&
          !curFocus.rescuedByHeli && (curTightGap < (isLateNow ? 15.0 : 12.5) || isClockDuelFocus || curFocus.onFire || curFocus.airborne || curFocus.bananaSpinTimer > 0));
        const curIsTitleDuel = isLateNow
          ? !!(curIsFighting && (isClockDuelFocus || ((curFocus.rank <= 2 || (curEnemyPartner && curEnemyPartner.rank <= 2)) && curTightGap < 18.0)))
          : !!(curIsFighting && (isClockDuelFocus || curFocus.rank <= 2 || (curEnemyPartner && curEnemyPartner.rank <= 2)));
        if (curIsFighting) director.duelStreakSec = (director.duelStreakSec || 0) + dt;
        else director.duelStreakSec = 0;

        // If focused car finished >2.0s ago (ghosted): NEVER stay locked — immediately cut to arriving P2/P3 or live racing!
        const isCurFinGhost = !!(curFocus && curFocus.finished && (!curFocus.finishTime || (sim.state.time - curFocus.finishTime) >= 2.0));
        if (anyFinished && curFocus && curFocus.finished && racingNow &&
            ((isCurFinGhost && onTrackCars.length > 0) || director.shotAge >= 2.2) && director.autoJunctionTimer <= 0) {
          director.ramHoldUntil = -1;
          const nextArriver = onTrackCars.find(c =>
            c.rank <= 3 && c.lap >= sim.state.totalLaps && c.s > track.totalLength * 0.72 && (c.gapToLeader || 99) <= 5.5
          );
          if (nextArriver) {
            director.calmOverviewTimer = 0;
            director.focusCarId = nextArriver.id;
            director.autoCloseUpTimer = 0;
            setAutoShot('closeup', 5.2);
          } else {
            director.autoSwitchCooldown = 0;
          }
        }

        // Leave stalled (<8.5 m/s) non-burning cars quickly so we never stare 10s at a parked wreck!
        if (curFocus && !curFocus.finished && curFocus.pitState === 'none' && !curFocus.onFire &&
            (curFocus.speed || 0) < 8.5 && director.shotAge >= 2.2 && director.autoJunctionTimer <= 0 &&
            onTrackCars.some(c => (c.speed || 0) > 14)) {
          director.autoSwitchCooldown = 0;
        }

        // Only 1 lone tail straggler left on track -> show 5.5s closing shot then pull up to calm full-track overview!
        if (anyFinished && onTrackCars.length === 1 && curFocus && curFocus.id === onTrackCars[0].id &&
            director.shotAge >= 5.5 && (director.calmOverviewTimer || 0) <= 0 && director.autoJunctionTimer <= 0) {
          director.calmOverviewTimer = 6.5;
          director.shotAge = 0;
          director.autoSwitchCooldown = 6.5;
        }

        // Focused car is in pits while others race on track: leave pits IMMEDIATELY on scrub/init, else after 2.4s brief check
        if (onTrackCars.length > 0 && curFocus && curFocus.pitState !== 'none' && racingNow &&
            (director.prevFocusCarId === -1 || director.shotAge >= 2.4) && director.autoSwitchCooldown > 0 && director.autoJunctionTimer <= 0) {
          director.autoSwitchCooldown = 0;
        }

        const ramLockedNow = sim.state.time < (director.ramHoldUntil || -1);
        if (!ramLockedNow && !isLateNow) {
          // v101 Urgent Title Reunion for first half (<04:00): only cut back when P1/P2 are genuinely battling (<38m)
          if (bestBattle && (bestBattle.topRank <= 2 || (p1TimeGap <= 2.4 && p1EnemyGap < 38.0)) && bestBattle.isFighting &&
              curFocus && (!titleP1 || curFocus.id !== titleP1.id) && (!titleP2 || curFocus.id !== titleP2.id) &&
              director.shotAge >= 4.5 && director.autoJunctionTimer <= 0) {
            director.calmOverviewTimer = 0;
            director.focusCarId = bestBattle.car.id;
            director.autoCloseUpTimer = 0;
            setAutoShot(chooseAutoKind(bestBattle.car, true, neighbourGaps(bestBattle.car)), 6.2);
          }
        } else if (!ramLockedNow) {
          // v94+v100 battle focus for second half (>=04:00) — minimum 5.0s hold prevents rapid car hopping!
          if (bestBattle && bestBattle.isFighting && !curIsFighting &&
              curFocus && curFocus.id !== bestBattle.car.id &&
              director.shotAge >= 5.0 && director.autoJunctionTimer <= 0) {
            director.calmOverviewTimer = 0;
            director.focusCarId = bestBattle.car.id;
            director.autoCloseUpTimer = 0;
            setAutoShot(chooseAutoKind(bestBattle.car, true, neighbourGaps(bestBattle.car)), 6.6);
          }
          if (bestBattle && bestBattle.isFighting && (bestBattle.isFinalHalfSprint || (bestBattle.topRank <= 2 && bestBattle.tightGap < 16.0)) &&
              curFocus && curFocus.id !== bestBattle.car.id &&
              director.shotAge >= 4.4 && director.autoJunctionTimer <= 0) {
            director.calmOverviewTimer = 0;
            director.focusCarId = bestBattle.car.id;
            director.autoCloseUpTimer = 0;
            setAutoShot(chooseAutoKind(bestBattle.car, true, neighbourGaps(bestBattle.car)), 6.6);
          }
        }

        // Predictive event cut: on ram_launch, track the LAUNCHED VICTIM in 50° broadcast so overtakes/pileups stay on screen!
        const predNow = replayState.active ? replay.getPredictiveCameraTarget(replayState.currentRt) : null;
        const ramVictimNow = (predNow && predNow.event && predNow.event.type === 'ram_launch') ? resolveRamVictimCar(predNow.event) : null;
        const predTargetCar = (ramVictimNow && ramVictimNow.pitState === 'none' && !ramVictimNow.finished) ? ramVictimNow : (predNow ? sim.cars[predNow.carId] : null);
        const predPriority = predNow ? (predNow.priority ?? 50) : 0;
        const blockDistantPred = predTargetCar && (
          (onTrackCars.length > 0 && predTargetCar.finished) ||
          (p1FinalApproach && predTargetCar.rank > 4) ||
          (predTargetCar.rank > 5 && (predTargetCar.gapToLeader || 0) > 35 && (predTargetCar.speed || 0) * 3.6 < 25)
        );
        const allowPredInterrupt = !ramLockedNow && predNow && predNow.event && predTargetCar && !blockDistantPred &&
          (onTrackCars.length === 0 || predTargetCar.pitState === 'none') &&
          director.autoJunctionTimer <= 0 &&
          (predTargetCar.id !== director.focusCarId || !!ramVictimNow) &&
          (!curIsTitleDuel || predPriority >= 100 || predTargetCar.rank <= 2);

        if (allowPredInterrupt && (director.shotAge >= 4.4 || !!ramVictimNow) &&
            (['bomb', 'ram_launch', 'overtake', 'fire'].includes(predNow.event.type))) {
          const dtAhead = predNow.event.t - replayState.currentRt;
          if (dtAhead >= 0.9 && !(ramVictimNow && director.ramEvtKey === predNow.event.t)) {
            director.calmOverviewTimer = 0;
            director.focusCarId = predTargetCar.id;
            director.autoCloseUpTimer = 0;
            director.shotsOnFocus = 1;
            const pGaps = neighbourGaps(predTargetCar);
            if (ramVictimNow) {
              director.ramEvtKey = predNow.event.t;
              director.ramHoldUntil = sim.state.time + 5.8;
              setAutoShot('broadcast', 6.4);
            } else {
              const shotAngle = predNow.event.type === 'overtake'
                ? (predTargetCar.rank <= 2 ? 'broadcast' : (pGaps.ahead < 18 || pGaps.behind < 18 ? 'closeup' : 'tcam'))
                : chooseAutoKind(predTargetCar, true, pGaps);
              setAutoShot(shotAngle, predNow.event.type === 'overtake' ? 6.8 : 6.4);
            }
          }
        }

        // In replay/export, predictive lookahead already handles crashes 1-2.8s early; disable late post-impact hijacks!
        const majorEvt = (!replayState.active && !exportState.active) ? sim.highlightEvents.find(ev => {
          if ((sim.state.time - ev.time) >= 0.45 || ev.carId == null || (ev.type !== 'ram_launch' && ev.type !== 'fire')) return false;
          const ec = sim.cars[ev.carId];
          if (!ec || (onTrackCars.length > 0 && ec.pitState !== 'none')) return false;
          if (curIsTitleDuel && ec.rank > 3 && ev.type === 'fire') return false;
          return true;
        }) : null;
        const minAge = majorEvt && majorEvt.type === 'ram_launch' ? 3.2 : 4.6;

        // Break out of calm full-track overview early if real physical battle, bomb, or finish sprint starts!
        const p1NearFinishNow = !!(titleP1 && titleP1.lap >= sim.state.totalLaps && titleP1.s > track.totalLength * 0.72);
        if ((director.calmOverviewTimer || 0) > 0 && (isLateNow
            ? (majorEvt || p1NearFinishNow || (bestBattle && bestBattle.isFighting && (bestBattle.tightGap < 16.0 || bestBattle.isFinalHalfSprint)))
            : (majorEvt || (bestBattle && bestBattle.isFighting && bestBattle.tightGap < 15.0) || p1TimeGap <= 2.6 || roadLapNow >= sim.state.totalLaps))) {
          director.calmOverviewTimer = 0;
          director.autoSwitchCooldown = 0;
        }

        if (majorEvt && director.shotAge >= minAge && majorEvt.carId !== director.focusCarId &&
            (!curIsTitleDuel || sim.cars[majorEvt.carId]?.rank <= 2)) {
          director.calmOverviewTimer = 0;
          director.shotAge = 0;
          director.focusCarId = majorEvt.carId;
          director.autoCloseUpTimer = majorEvt.type === 'ram_launch' ? 5.2 : 0;
          if (majorEvt.type !== 'ram_launch') setAutoShot('tcam', 6.2);
          director.autoJunctionTimer = 0;
          director.autoSwitchCooldown = 7.2;
        } else if (curIsFighting && director.shotAge < 12.5 && director.autoSwitchCooldown <= 0 &&
                   !(director.duelStreakSec > 14.0 && curTightGap > 8.5 && curFocus.lap < sim.state.totalLaps && altBattle && altBattle.isFighting)) {
          // Suspense Lock on cross-team battle in clear 3rd-person angles!
          const curG = neighbourGaps(curFocus);
          const nextHold = curFocus.rank <= 2 ? 6.6 : 6.0;
          let nextFocus = curFocus;
          if (curG.ahead < 10.5 && curG.aheadCar && curG.aheadCar.rank <= 4 && director.autoKind === 'tcam') {
            nextFocus = curFocus;
          } else if (isClockDuelFocus && curTightGap > 14.0 && titleP1 && titleP2) {
            nextFocus = curFocus.id === titleP1.id ? titleP2 : titleP1;
          }
          director.focusCarId = nextFocus.id;
          director.autoCloseUpTimer = 0;
          setAutoShot(chooseAutoKind(nextFocus, true, neighbourGaps(nextFocus)), nextHold);
        } else if (director.autoSwitchCooldown <= 0) {
          const pred = replayState.active ? replay.getPredictiveCameraTarget(replayState.currentRt) : null;
          const predCar = pred ? sim.cars[pred.carId] : null;
          const isHotPredType = pred && pred.event && ['bomb', 'overtake', 'ram_launch', 'fire'].includes(pred.event.type);
          const usePred = isHotPredType && predCar && predCar.pitState === 'none' && (!predCar.finished || onTrackCars.length === 0) &&
            (!bestBattle || !bestBattle.isFighting || pred.priority >= 90 || predCar.rank <= 2);

          const anyCloseBattle = !!(bestBattle && bestBattle.isFighting);
          const anyoneCrossingLineSoon = !!(bestBattle && bestBattle.nearFinishLine);
          const isCalmWindow = isLateNow
            ? (!usePred && !anyCloseBattle && !p1NearFinishNow && !anyoneCrossingLineSoon &&
               sim.state.time > 18.0 && (sim.state.time - (director.lastCalmOverviewSimT ?? -99)) >= 13.0)
            : (!usePred && (!bestBattle || !bestBattle.isFighting) && p1TimeGap > 3.2 &&
               !anyFinished && roadLapNow < sim.state.totalLaps && sim.state.time > 18.0 &&
               (sim.state.time - (director.lastCalmOverviewSimT ?? -99)) >= 20.0);

          if (isCalmWindow) {
            director.calmOverviewTimer = isLateNow ? 5.2 : 4.8;
            director.lastCalmOverviewSimT = sim.state.time;
            director.shotAge = 0;
            director.autoCloseUpTimer = 0;
            director.autoSwitchCooldown = isLateNow ? 5.4 : 5.0;
          } else if (usePred) {
            const ramV = (pred.event && pred.event.type === 'ram_launch') ? resolveRamVictimCar(pred.event) : null;
            const pTgt = (ramV && ramV.pitState === 'none' && !ramV.finished) ? ramV : predCar;
            const keepCar = pTgt.id === director.focusCarId;
            director.focusCarId = pTgt.id;
            director.autoCloseUpTimer = 0;
            const pGaps = neighbourGaps(pTgt);
            if (ramV) {
              director.ramEvtKey = pred.event.t;
              director.ramHoldUntil = sim.state.time + 5.8;
              setAutoShot('broadcast', 6.4);
            } else {
              setAutoShot(chooseAutoKind(pTgt, !!pred.closeUp || keepCar, pGaps));
            }
          } else if (bestBattle) {
            const needFresh = director.duelStreakSec > 14.0 && curTightGap > 8.5 && altBattle && altBattle.isFighting;
            const gachaAlt = (director._bakeVariantSeed || 0) > 0 && altBattle && altBattle.isFighting &&
              bestBattle.tightGap > 1.2 && directorRand(sim.state.time * 1.7 + 9.1) < 0.42;
            let chosen = (needFresh || gachaAlt) ? altBattle.car : bestBattle.car;
            if (isLateNow && !bestBattle.isFighting && !bestBattle.nearFinishLine && chosen.id === director.focusCarId && onTrackCars.length > 1) {
              const otherMoving = onTrackCars.filter(c => c.id !== director.focusCarId && (c.speed || 0) > 12);
              if (otherMoving.length > 0) {
                chosen = otherMoving[Math.floor(directorRand(sim.state.time * 2.3) * otherMoving.length)] || chosen;
              }
            }
            const targetCar = (!needFresh && !gachaAlt && curIsFighting && (!bestBattle.topRank || bestBattle.topRank > 2) && curFocus && !curFocus.finished)
              ? curFocus : chosen;
            if (targetCar.teamIdx !== curFocus?.teamIdx) director.duelStreakSec = 0;
            const tGaps = neighbourGaps(targetCar);
            director.shotsOnFocus = (targetCar.id === director.focusCarId) ? (director.shotsOnFocus || 0) + 1 : 1;
            director.focusCarId = targetCar.id;
            director.autoCloseUpTimer = 0;
            const holdDur = isLateNow
              ? (!bestBattle.isFighting ? 4.4 : undefined)
              : ((p1EnemyGap > 24 && !bestBattle.isFighting) ? 5.8 : undefined);
            setAutoShot(sim.state.time < 10 ? 'front' : chooseAutoKind(targetCar, bestBattle.tightGap < 11.0, tGaps), holdDur);
          }
        }
      }
    }

    isGpIntro = (!activeOverride && !isTestArena && director.mode === 'auto' && sim.state.racePhase === 'countdown' && !sim.state.rfRestart);
    introBeat = 0;
    if (isGpIntro) {
      const cd = sim.state.countdown || 0;
      introBeat = cd > 8.7 ? 1 : (cd > 6.1 ? 2 : (cd > 3.8 ? 3 : 4));
      const poleCar = sim.cars.slice().sort((a, b) => a.rank - b.rank)[0];
      if (poleCar) director.focusCarId = poleCar.id;
    }
    } // end if (!scheduledShot)
    const car = sim.cars[director.focusCarId] || sim.cars[0];

    // Effective shot for this frame: custom override -> locked schedule -> manual mode -> dynamic auto
    let em;
    if (activeOverride) {
      if (activeOverride.cam === 'auto_car') {
        const gOv = neighbourGaps(car);
        const inDuelOv = Math.min(gOv.ahead, gOv.behind) < 15.0;
        const poolOv = inDuelOv ? ['closeup', 'tcam', 'side', 'trackside'] : ['tcam', 'trackside', 'closeup', 'broadcast'];
        const slotOv = Math.floor(Math.max(0, replayState.currentRt - activeOverride.startRt) / 4.2);
        const pickSeed = Math.round(activeOverride.startRt * 10) + (activeOverride.carId || 0) * 17 + slotOv * 31;
        const pickIdx = Math.floor(directorRand(pickSeed) * poolOv.length);
        em = poolOv[Math.max(0, Math.min(poolOv.length - 1, pickIdx))];
      } else {
        em = activeOverride.cam || 'tcam';
      }
    } else if (scheduledShot) {
      em = scheduledShot.cam || 'broadcast';
    } else if (director.rearMirrorHold) {
      em = 'rear';
    } else if (director.mode !== 'auto') {
      em = director.mode;
    } else if (isGpIntro) {
      em = `grid_intro_${introBeat}`;
    } else if (overviewAlertNow || (director.calmOverviewTimer || 0) > 0) {
      em = 'overview';
    } else if (director.autoJunctionTimer > 0 && racingNow) {
      em = 'junction';
    } else if (director.autoCloseUpTimer > 0 && racingNow) {
      em = 'closeup';
    } else {
      em = racingNow ? (director.autoKind || 'broadcast') : 'broadcast';
    }
    // Pit gantry view ONLY while entering/parked in pit box (never flip-flop during pit exit!)
    if ((car.pitState === 'entering' || car.pitState === 'waiting') &&
        !['overview', 'junction', 'closeup', 'onboard', 'tcam', 'rear', 'side'].includes(em)) {
      em = 'pit';
    }
    const isOverview = em === 'overview';
    const isJunction = em === 'junction';
    const isCloseUp = em === 'closeup';
    const isRig = isGpIntro || em === 'drive' || em === 'onboard' || em === 'rear' || em === 'tcam' || em === 'side' || em === 'front'; // zero-lag pose lock!

    // Maintain a stationary roadside junction anchor S when in 'junction' mode!
    if (isJunction) {
      const activeIt = sim.trackItems && sim.trackItems.find(it => it.active);
      const activeBm = sim.bombs && sim.bombs[0];
      if (director.mode === 'junction') {
        if (activeIt && Math.abs((director.junctionAnchorS ?? -999) - activeIt.s) > 1.0 && director.junctionHoldTimer < 6.0) {
          director.junctionAnchorS = activeIt.s;
          director.junctionHoldTimer = 8.5;
        } else if (activeBm && !activeIt && Math.abs((director.junctionAnchorS ?? -999) - activeBm.s) > 1.0 && director.junctionHoldTimer < 6.0) {
          director.junctionAnchorS = activeBm.s;
          director.junctionHoldTimer = 8.5;
        } else if (director.junctionAnchorS == null || director.junctionHoldTimer <= 0) {
          if (activeIt) director.junctionAnchorS = activeIt.s;
          else if (activeBm) director.junctionAnchorS = activeBm.s;
          else {
            const p1 = sim.cars.filter(c => !c.hiddenInTest).sort((a, b) => a.rank - b.rank)[0] || car;
            director.junctionAnchorS = (p1.s + 58.0) % track.totalLength;
          }
          director.junctionHoldTimer = 8.5;
        }
      } else if (director.junctionAnchorS == null) {
        director.junctionAnchorS = activeIt ? activeIt.s : (activeBm ? activeBm.s : (car.s + 52.0) % track.totalLength);
      }
    }

    // Trackside: pick the camera post just ahead of the car (keep locked pole when playing baked schedule!).
    if (em === 'trackside' && tracksidePosts.length > 0 && !(scheduledShot && scheduledShot.postIdx >= 0)) {
      const cur = tracksidePosts[director.tracksidePostIdx];
      const passed = !cur || signedTrackGap(car.s, cur.s) < -18 || signedTrackGap(car.s, cur.s) > 135;
      if (passed) {
        let best = -1, bestGap = 1e9;
        for (let i = 0; i < tracksidePosts.length; i++) {
          const g = signedTrackGap(car.s, tracksidePosts[i].s);
          if (g > 22 && g < bestGap) { bestGap = g; best = i; }
        }
        director.tracksidePostIdx = best >= 0 ? best : 0;
      }
    }

    // Sidepod / Door Action Rig: mount on open-track side (keep locked side when playing baked schedule!)
    if (em === 'side' && director.prevShotKind.indexOf('side') !== 0 && !(scheduledShot && scheduledShot.sideSign != null)) {
      const qSide = track.queryTrack(car.x, car.z);
      if (qSide.lateral > 1.8) director.sideSign = -1;
      else if (qSide.lateral < -1.8) director.sideSign = 1;
      else {
        const spAhead = track.sampleAtS((car.s + 40) % track.totalLength);
        director.sideSign = -(spAhead.turnSign || 1);
      }
    }

    const shotKind = isJunction ? `junction_${Math.round(director.junctionAnchorS || 0)}`
      : (em === 'trackside' ? `trackside_${director.tracksidePostIdx}` : em);

    // Detect Car Switch or Camera-Angle Mode Switch -> Perform a Clean Broadcast HARD CUT (zero dizzying cross-map fly-through!)
    const focusChanged = (director.focusCarId !== director.prevFocusCarId);
    const shotChanged = (shotKind !== director.prevShotKind);
    let hardCut = (director.prevFocusCarId === -1) || shotChanged ||
      (!isJunction && focusChanged && (isRig || em === 'side' || em === 'front' ||
        Math.hypot(car.x - director.target[0], car.z - director.target[2]) > 18.0));
    director.prevFocusCarId = director.focusCarId;
    director.prevShotKind = shotKind;

    const qCar = track.queryTrack(car.x, car.z);
    const roadTx = qCar.sample.tx, roadTz = qCar.sample.tz;
    const carDirX = Math.cos(car.heading), carDirZ = Math.sin(car.heading);
    const wantDirX = (director.mode === 'drive') ? (roadTx * 0.30 + carDirX * 0.70) : (roadTx * 0.85 + carDirX * 0.15);
    const wantDirZ = (director.mode === 'drive') ? (roadTz * 0.30 + carDirZ * 0.70) : (roadTz * 0.85 + carDirZ * 0.15);

    if (director.rearMirrorHold !== director._prevRearHold) {
      hardCut = true;
      director._prevRearHold = director.rearMirrorHold;
    }
    if (hardCut) {
      director.smoothDirX = wantDirX;
      director.smoothDirZ = wantDirZ;
      director.smoothElev = (car.pitState !== 'none') ? 0.04 : qCar.elev;
      director.rigHeading = car.heading;
    } else {
      const dirLerp = Math.min(1, dt * (director.mode === 'drive' ? 4.8 : 2.2));
      director.smoothDirX += (wantDirX - director.smoothDirX) * dirLerp;
      director.smoothDirZ += (wantDirZ - director.smoothDirZ) * dirLerp;
      const gndElev = (car.pitState !== 'none') ? 0.04 : qCar.elev;
      director.smoothElev += (gndElev - director.smoothElev) * Math.min(1, dt * 4.5);
      // Car-mounted rigs follow the chassis heading closely, with just enough damping to hide physics jitter
      const rigRate = em === 'drive' ? 5.2 : (em === 'tcam' ? 7.0 : 14.0);
      let dH = car.heading - (director.rigHeading ?? car.heading);
      while (dH > Math.PI) dH -= Math.PI * 2;
      while (dH < -Math.PI) dH += Math.PI * 2;
      director.rigHeading = (director.rigHeading ?? car.heading) + dH * Math.min(1, dt * rigRate);
    }
    const dLen = Math.hypot(director.smoothDirX, director.smoothDirZ) || 1;
    director.smoothDirX /= dLen;
    director.smoothDirZ /= dLen;

    const baseElev = director.smoothElev;
    let desiredEye, desiredTarget, desiredFov;
    let near = 1.5;
    let hideTagCarId = null;

    // Car-local frame for rigid rigs (right = (-sin, cos), same convention as the track's right vector)
    const rfx = Math.cos(director.rigHeading ?? car.heading), rfz = Math.sin(director.rigHeading ?? car.heading);
    const rrx = -rfz, rrz = rfx;
    // Road-aligned frame for tracking shots (does not swing when the car slides)
    const sfx = director.smoothDirX, sfz = director.smoothDirZ;
    const srx = -sfz, srz = sfx;
    const eyeH = car.team.camEyeY || 1.18; // per-team car models can override the cockpit height

    if (isGpIntro) {
      // 4-Shot F1 Broadcast Pre-Race Grid Intro -> Helicopter Crane Rise -> 5-Red-Lights Launch!
      const gridSorted = sim.cars.slice().sort((a, b) => a.rank - b.rank);
      const p1 = gridSorted[0] || car;
      const p12 = gridSorted[gridSorted.length - 1] || p1;
      const gfx = Math.cos(p1.heading), gfz = Math.sin(p1.heading);
      const grx = -gfz, grz = gfx;
      const cd = sim.state.countdown || 0;
      const gridMidZ = 0.5 * (p1.z + (gridSorted[1] ? gridSorted[1].z : p1.z));

      if (introBeat === 1) {
        // Beat 1 (11.2 -> 8.7s): Low Rear-of-Grid Forward Fly-Through (tighter 35° lens packing all 12 rear wings & ruby brake lights!)
        const u = clamp((11.2 - cd) / 2.5, 0, 1);
        const sweepDist = -11.5 + u * 42.0;
        const latDrift = 1.15 - u * 2.10;
        desiredEye = [
          p12.x + gfx * sweepDist + grx * latDrift,
          p12.y + 1.48 + u * 0.44,
          gridMidZ + grz * latDrift
        ];
        desiredTarget = [
          p1.x + gfx * 12.0 - grx * 0.4,
          p1.y + 1.12,
          gridMidZ - grz * 0.4
        ];
        desiredFov = 35.0 * Math.PI / 180;
        near = 0.45;
        hideTagCarId = -1;
      } else if (introBeat === 2) {
        // Beat 2 (8.7 -> 6.1s): Iconic F1 Turn-1 Telephoto Reverse Grid Stack (19.5° long lens through Start Gantry compressing all 12 cars + Grandstands!)
        const u = clamp((8.7 - cd) / 2.6, 0, 1);
        const fwdAhead = 38.0 - u * 4.5;
        const panLat = 3.4 - u * 5.8;
        desiredEye = [
          p1.x + gfx * fwdAhead + grx * panLat,
          p1.y + 3.05 - u * 0.32,
          gridMidZ + gfz * fwdAhead + grz * panLat
        ];
        desiredTarget = [
          p1.x - gfx * 28.0 - grx * 0.8,
          p1.y + 0.92,
          gridMidZ - gfz * 28.0 - grz * 0.8
        ];
        desiredFov = 19.5 * Math.PI / 180;
        near = 1.0;
      } else if (introBeat === 3) {
        // Beat 3 (6.1 -> 3.8s): Preserved Car-Side / Wheel-Arch Forward Shot looking along front fender & wiggling front tire at the Track & Start Gantry!
        const u = clamp((6.1 - cd) / 2.3, 0, 1);
        desiredEye = [
          p1.x - gfx * (1.05 - u * 0.72) + grx * 1.42,
          p1.y + 0.78,
          p1.z - gfz * (1.05 - u * 0.72) + grz * 1.42
        ];
        desiredTarget = [
          p1.x + gfx * 24.0 + grx * 0.35,
          p1.y + 1.45,
          p1.z + gfz * 24.0 + grz * 0.35
        ];
        desiredFov = 54.0 * Math.PI / 180;
        near = 0.20;
        hideTagCarId = p1.id;
      } else {
        // Beat 4 (3.8 -> 0.0s): Smooth Helicopter Crane Rise into 50° Broadcast View as 5 Red Lights Ignite Above!
        const rawU = clamp((3.8 - cd) / 1.60, 0, 1);
        const sU = rawU * rawU * (3.0 - 2.0 * rawU);
        const startEye = [p1.x - gfx * 16.5 + grx * 4.5, p1.y + 5.2, p1.z - gfz * 16.5 + grz * 4.5];
        const endEye   = [p1.x + 38.0, baseElev + 68.0, p1.z + 62.0];
        const startTgt = [p1.x + gfx * 6.0, p1.y + 1.4, p1.z + gfz * 6.0];
        const endTgt   = [p1.x + gfx * 5.5, baseElev + 2.2, p1.z + gfz * 5.5];
        desiredEye = [
          startEye[0] + (endEye[0] - startEye[0]) * sU,
          startEye[1] + (endEye[1] - startEye[1]) * sU,
          startEye[2] + (endEye[2] - startEye[2]) * sU
        ];
        desiredTarget = [
          startTgt[0] + (endTgt[0] - startTgt[0]) * sU,
          startTgt[1] + (endTgt[1] - startTgt[1]) * sU,
          startTgt[2] + (endTgt[2] - startTgt[2]) * sU
        ];
        desiredFov = (42.0 + (32.0 - 42.0) * sU) * Math.PI / 180;
      }
    } else if (isOverview) {
      desiredEye = [-32.0, 775.0, 24.0];
      desiredTarget = [-32.0, 0.0, 22.0];
      desiredFov = 50.0 * Math.PI / 180;
    } else if (isJunction) {
      // Stationary Reverse Oncoming Junction Camera ("从道具前方往后看迎面冲来的车群")!
      // Stands ~21.5m AHEAD of the Item Light-Pillars / Bomb and looks BACKWARD down the oncoming road
      // so oncoming cars charge straight toward the lens and viewers see clearly whether each car hits or dodges!
      const anchorS = director.junctionAnchorS ?? car.s;
      const spGate = track.sampleAtS(anchorS);
      const spCam = track.sampleAtS((anchorS + 21.5) % track.totalLength);
      const spApproach = track.sampleAtS((anchorS - 18.0 + track.totalLength) % track.totalLength);
      const outSide = -(spGate.turnSign || -1);
      const shoulderOffset = Math.min(spCam.width * 0.30, 2.8) * outSide;
      desiredEye = [
        spCam.x + spCam.rx * shoulderOffset,
        Math.max(spCam.y, spGate.y) + 4.45,
        spCam.z + spCam.rz * shoulderOffset
      ];
      desiredTarget = [
        spGate.x * 0.62 + spApproach.x * 0.38,
        spGate.y + 0.92,
        spGate.z * 0.62 + spApproach.z * 0.38
      ];
      desiredFov = 44.0 * Math.PI / 180;
    } else if (isCloseUp) {
      // Dynamic Hero 3/4 Low Battle Chase: frames BOTH car and its nearest enemy rival cleanly when fighting!
      const cGaps = director.mode === 'auto' ? neighbourGaps(car) : { ahead: 999, behind: 999 };
      const duelRival = (cGaps.ahead < 18 && cGaps.ahead <= cGaps.behind) ? cGaps.aheadCar
        : (cGaps.behind < 18 ? cGaps.behindCar : null);
      const sideBias = duelRival ? 2.4 * (director.sideSign || 1) : 1.5;
      desiredEye = [
        car.x - director.smoothDirX * 10.5 + srx * sideBias,
        baseElev + 3.4,
        car.z - director.smoothDirZ * 10.5 + srz * sideBias
      ];
      const qEye = track.queryTrack(desiredEye[0], desiredEye[2]);
      const maxCamLat = qEye.halfWidth + 5.6;
      if (Math.abs(qEye.lateral) > maxCamLat) {
        const pull = Math.abs(qEye.lateral) - maxCamLat;
        const sg = Math.sign(qEye.lateral);
        desiredEye[0] -= qEye.sample.rx * sg * pull;
        desiredEye[2] -= qEye.sample.rz * sg * pull;
      }
      desiredEye[1] = Math.max(desiredEye[1], qEye.elev + 2.8);
      if (duelRival) {
        desiredTarget = [
          car.x * 0.58 + duelRival.x * 0.42 + director.smoothDirX * 2.5,
          baseElev + 1.0,
          car.z * 0.58 + duelRival.z * 0.42 + director.smoothDirZ * 2.5
        ];
      } else {
        desiredTarget = [
          car.x + director.smoothDirX * 6.5,
          baseElev + 1.0,
          car.z + director.smoothDirZ * 6.5
        ];
      }
      desiredFov = (director.mode === 'drive' && car.nitroTimer > 0 ? 45 : 42) * Math.PI / 180;
    } else if (em === 'drive') {
      // Balanced Forza Horizon Chase Camera: composed subtle shift beat at high speed (NO rubber-band lurch!)
      const spdAbsCam = Math.abs(car.forwardSpeed || 0);
      const spdNorm = clamp(spdAbsCam / 55.0, 0, 1.15);
      const hiShiftScale = clamp((spdAbsCam - 22.0) / 18.0, 0, 1); // 0 below ~80 km/h -> subtle beat at high speed
      const boostPull = (car.nitroTimer > 0 || car.overdriveTimer > 0) ? 0.55 : (car.miniTurboTimer > 0 ? 0.35 : 0);
      const shiftTarget = hiShiftScale > 0.02
        ? (car.shiftCutTimer > 0
          ? -0.075 * hiShiftScale
          : ((car.shiftSurgeTimer > 0 && (car.throttle || 0) > 0.25) ? 0.045 * hiShiftScale : 0))
        : 0;
      director.shiftPull = (director.shiftPull == null || hardCut)
        ? shiftTarget
        : director.shiftPull + (shiftTarget - director.shiftPull) * Math.min(1, dt * 6.5);
      const targetPull = (car.throttle || 0) * 0.58 + boostPull - (car.brake || 0) * 0.62;
      director.drivePull = (director.drivePull == null || hardCut)
        ? targetPull
        : director.drivePull + (targetPull - director.drivePull) * Math.min(1, dt * 4.2);
      const chaseDist = 5.45 + spdNorm * 0.45 + director.drivePull + director.shiftPull;
      const targetSwing = clamp((car.slipAngle || 0) * 1.40 + (car.yawRate || 0) * 0.22, -1.30, 1.30);
      director.driveSwing = (director.driveSwing == null || hardCut)
        ? targetSwing
        : director.driveSwing + (targetSwing - director.driveSwing) * Math.min(1, dt * 5.5);
      // Subtle vertical-only suspension ripple on gravel/mud/curb (zero horizontal earthquake!)
      const roughSurf = (car.surface === 'gravel' || car.surface === 'mud' || car.surface === 'curb' || car.surface === 'grass');
      const suspRippleY = roughSurf ? Math.sin(sim.state.time * 42.0) * 0.014 * spdNorm : 0;
      const rightX = -rfz, rightZ = rfx;
      desiredEye = [
        car.x - rfx * chaseDist + rightX * director.driveSwing,
        car.y + 2.02 + director.drivePull * 0.06 + suspRippleY,
        car.z - rfz * chaseDist + rightZ * director.driveSwing
      ];
      desiredTarget = [
        car.x + rfx * 10.5 + rightX * (director.driveSwing * 0.28),
        car.y + 0.94,
        car.z + rfz * 10.5 + rightZ * (director.driveSwing * 0.28)
      ];
      const boostFov = (car.nitroTimer > 0 || car.overdriveTimer > 0) ? 6.5 : (car.miniTurboTimer > 0 ? 4.2 : 0);
      desiredFov = clamp(46 + spdNorm * 8.5 + boostFov, 45, 61) * Math.PI / 180;
      near = 0.35;
    } else if (em === 'onboard') {
      // 车载视角: driver's-eye view over the nose, looking down the road
      desiredEye = [car.x + rfx * 0.15, car.y + eyeH, car.z + rfz * 0.15];
      desiredTarget = [car.x + rfx * 26.0, car.y + eyeH - 0.55, car.z + rfz * 26.0];
      desiredFov = (car.nitroTimer > 0 || car.miniTurboTimer > 0 ? 78 : 70) * Math.PI / 180;
      near = 0.2;
      hideTagCarId = car.id;
    } else if (em === 'rear') {
      // 后视镜: looks backwards from the car at whoever is chasing (flip it horizontally in the editor for a mirror)
      // Mounted just behind the rear bumper/wing so the car's own bodywork doesn't block the view
      desiredEye = [car.x - rfx * 2.6, car.y + 1.05, car.z - rfz * 2.6];
      desiredTarget = [car.x - rfx * 28.0, car.y + 0.8, car.z - rfz * 28.0];
      desiredFov = 62 * Math.PI / 180;
      near = 0.2;
      hideTagCarId = car.id;
    } else if (em === 'tcam') {
      // 车尾追拍: tight low chase locked to the chassis, game-style
      desiredEye = [car.x - rfx * 5.4, car.y + 1.9, car.z - rfz * 5.4];
      desiredTarget = [car.x + rfx * 6.0, car.y + 0.95, car.z + rfz * 6.0];
      desiredFov = (car.nitroTimer > 0 ? 64 : 58) * Math.PI / 180;
      near = 0.5;
    } else if (em === 'front') {
      // ⚡ 迎面跟拍 (F1 Telephoto Elevated Pack Rig): rides spline-locked 22m ahead of frontmost car in pack with 26.5° telephoto compression!
      const L = track.totalLength;
      let maxLead = 0;
      for (const other of sim.cars) {
        if (other.id === car.id || other.hiddenInTest || other.isSpectatorCar || other.pitState !== 'none') continue;
        const ds = ((other.s - car.s + L * 1.5) % L) - L * 0.5;
        if (ds > 0 && ds < 17.5 && Math.abs(other.lateralOffset - car.lateralOffset) < 7.2) {
          if (ds > maxLead) maxLead = ds;
        }
      }
      director.frontLead = (director.frontLead == null || hardCut)
        ? maxLead
        : (director.frontLead + (maxLead - director.frontLead) * Math.min(1, dt * 5.5));
      const spCam = track.sampleAtS(car.s + 22.0 + director.frontLead);
      const camLat = clamp(qCar.lateral * 0.35 + 2.35, -spCam.width * 0.40, spCam.width * 0.40);
      desiredEye = [
        spCam.x + spCam.rx * camLat,
        spCam.y + 2.85,
        spCam.z + spCam.rz * camLat
      ];
      const spTgt = track.sampleAtS(car.s - 9.0);
      desiredTarget = [
        car.x * 0.42 + spTgt.x * 0.58,
        baseElev + 0.96,
        car.z * 0.42 + spTgt.z * 0.58
      ];
      desiredFov = 26.5 * Math.PI / 180;
      near = 0.8;
    } else if (em === 'side') {
      // 🚗 侧面跟拍 (Side-by-Side Battle Rig): wide enough to show FULL car body + rival alongside attacking!
      const sideS = director.sideSign || 1;
      desiredEye = [
        car.x - rfx * 3.8 + rrx * sideS * 4.4,
        car.y + 1.55,
        car.z - rfz * 3.8 + rrz * sideS * 4.4
      ];
      desiredTarget = [
        car.x + rfx * 8.5 - rrx * sideS * 0.4,
        car.y + 0.85,
        car.z + rfz * 8.5 - rrz * sideS * 0.4
      ];
      desiredFov = (car.nitroTimer > 0 ? 54 : 50) * Math.PI / 180;
      near = 0.25;
      hideTagCarId = null;
    } else if (em === 'trackside' && tracksidePosts[director.tracksidePostIdx]) {
      // 路边机位: low apex telephoto pole pan — tight zoom keeps cars large & dramatic!
      const post = tracksidePosts[director.tracksidePostIdx];
      desiredEye = [post.x, Math.max(post.y, car.y + 1.8), post.z];
      desiredTarget = [car.x + sfx * 2.2, car.y + 0.75, car.z + sfz * 2.2];
      const dist = Math.hypot(desiredEye[0] - car.x, desiredEye[2] - car.z);
      desiredFov = clamp(2 * Math.atan(6.2 / Math.max(1, dist)), 9 * Math.PI / 180, 46 * Math.PI / 180);
    } else if (em === 'pit') {
      desiredEye = [
        car.x - 12.0,
        baseElev + 20.5,
        car.z - 37.5
      ];
      desiredTarget = [
        car.x + 2.0,
        baseElev + 3.2,
        car.z + 11.0
      ];
      desiredFov = 33.0 * Math.PI / 180;
    } else {
      // Crisp Low TV Helicopter Cam (close enough that cars look huge & dramatic, still shows bends & pack gaps!)
      desiredEye = [
        car.x + 17.5,
        baseElev + 24.5,
        car.z + 26.0
      ];
      desiredTarget = [
        car.x + director.smoothDirX * 5.0,
        baseElev + 1.4,
        car.z + director.smoothDirZ * 5.0
      ];
      desiredFov = 34.0 * Math.PI / 180;
    }

    if (hardCut || isRig) {
      for (let k = 0; k < 3; k++) {
        director.eye[k] = desiredEye[k];
        director.target[k] = desiredTarget[k];
      }
      if (hardCut) director.fovRad = desiredFov;
      else director.fovRad += (desiredFov - director.fovRad) * Math.min(1, dt * 4.5);
    } else {
      const camSmooth = Math.min(1, dt * (isCloseUp ? 7.5 : (em === 'side' || em === 'front' ? 9.0 : 5.2)));
      for (let k = 0; k < 3; k++) {
        // Trackside cameras are bolted to a pole: only the aim moves
        if (!(em === 'trackside')) director.eye[k] += (desiredEye[k] - director.eye[k]) * camSmooth;
        else director.eye[k] = desiredEye[k];
        director.target[k] += (desiredTarget[k] - director.target[k]) * camSmooth;
      }
      director.fovRad += (desiredFov - director.fovRad) * Math.min(1, dt * 4.5);
    }
    // Universal post-interpolation terrain/hill anti-clip floor so lens NEVER dips into sloped tarmac!
    if (!isOverview) {
      const qFinal = track.queryTrack(director.eye[0], director.eye[2]);
      const minFloorY = qFinal.elev + ((em === 'side' || introBeat === 3) ? 0.62 : (em === 'rear' ? 0.92 : ((em === 'onboard' || introBeat === 2) ? 1.02 : 1.18)));
      if (director.eye[1] < minFloorY) director.eye[1] = minFloorY;
    }
    director.currentShot = em;

    return {
      eye: director.eye,
      target: director.target,
      fovRad: director.fovRad,
      near,
      hideTagCarId,
      focusCarId: car.id,
      shot: em,
      isCloseUp: isCloseUp || isJunction || isRig || em === 'side' || em === 'front' || em === 'trackside',
      isJunction,
      isOverview
    };
  }

  // Debug hooks (used by headless checks of the auto director)
  window.__kisaDebug.director = director;
  window.__kisaDebug.camStep = updateDirectorCamera;

  // Update DOM HUD at 15Hz for crisp readability & zero layout thrashing
  let hudAccum = 0;
  let lastRadioSignature = '';

  function formatDriverZhName(raw) {
    const s = String(raw || '').trim();
    const paren = s.match(/\(([^)]+)\)/);
    if (paren && /[\u4e00-\u9fa5]/.test(paren[1])) return paren[1].trim();
    const stripped = s.replace(/^[A-Za-z0-9._\-\s·・]+/, '').trim();
    return stripped || s;
  }

  function formatClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }

  function updateDOMHud(camState) {
    const activeCars = sim.cars.filter(c => !c.hiddenInTest);
    const sorted = (activeCars.length > 0 ? activeCars : sim.cars).slice().sort((a, b) => a.rank - b.rank);
    const leader = sorted[0] || sim.cars[0];
    // lap counter follows the car furthest round the track (after a red-flag restart the total-time leader can be behind)
    const roadLap = (activeCars.length > 0 ? activeCars : sim.cars).reduce((m, c) => Math.max(m, c.lap), 0);
    const dispLap = Math.min(sim.state.totalLaps, Math.max(1, roadLap));
    const rfStageHud = currentRedFlagStage();
    const totalTimeMode = rfStageHud === 'grid' || rfStageHud === 'done';
    if (elTowerTitle) {
      const tt = totalTimeMode ? '总时间排名 (含红旗差距)' : '实时排名 (点选跟拍)';
      if (elTowerTitle.textContent !== tt) elTowerTitle.textContent = tt;
      const gt = totalTimeMode ? '轮胎 / 耐久 / 总时差' : '轮胎 / 耐久 / 差距';
      if (elTowerGapTitle && elTowerGapTitle.textContent !== gt) elTowerGapTitle.textContent = gt;
    }

    if (isTestArena && sim.state.testExam) {
      const ex = sim.state.testExam;
      const finM = Math.round(ex.finishS || 720);
      const distM = Math.min(finM, Math.round(ex.progressM || 0));
      const attZh = (ex.attemptNum || 1) === 2 ? '二测' : '一测';
      if (sim.state.racePhase === 'countdown') {
        elLap.textContent = `🧪 测试赛道 · ${attZh}`;
      } else if (ex.result) {
        elLap.textContent = `🏁 测试赛道${attZh} · ${ex.result.grade}级 (${ex.result.totalScore}分)`;
      } else {
        elLap.textContent = `🧪 进度 ${distM} / ${finM}m`;
      }
    } else if (sim.state.racePhase === 'countdown' && rfStageHud === 'grid') {
      const rl = (sim.state.redFlag && sim.state.redFlag.restartLap) || dispLap;
      elLap.textContent = `🚩 红旗重启 · 第${rl}圈 (${sim.state.lightsLit}/5)`;
    } else if (sim.state.racePhase === 'countdown') {
      elLap.textContent = sim.state.lightsLit > 0
        ? `🔴 发车倒计时 (${sim.state.lightsLit}/5)`
        : '🏎️ 发车格集结准备';
    } else if (sim.state.racePhase === 'finished') {
      elLap.textContent = `🏁 比赛结束 · 冠军 ${leader.driver}`;
    } else {
      elLap.textContent = `LAP ${dispLap} / ${sim.state.totalLaps}`;
    }
    elClock.textContent = formatClock(sim.state.time);

    // Update Top Banner Live Weather Pill
    if (elWeatherTag) {
      const w = sim.state.weather;
      const wetPct = Math.round((sim.state.trackWetness || 0) * 100);
      const isRainy = w === 'rain' || w === 'rain_warn' || wetPct > 30;
      elWeatherTag.classList.toggle('is-rain', isRainy);
      if (w === 'rain_warn') {
        elWeatherTag.textContent = `🌧️ ${Math.ceil(sim.state.rainForecastSec)}s后降雨!`;
      } else if (w === 'rain') {
        elWeatherTag.textContent = `⛈️ 暴雨 · 湿滑 ${wetPct}%`;
      } else if (w === 'clearing' || wetPct > 8) {
        elWeatherTag.textContent = `🌤️ 放晴变干 · 湿 ${wetPct}%`;
      } else {
        elWeatherTag.textContent = '☀️ 晴朗干地';
      }
      btnWeatherTest.classList.toggle('active', w === 'rain' || w === 'rain_warn');
    }

    // Update Global Broadcast Alert Banner (for 3+3 Item Airdrop & Single P1 Leader Bomb!)
    if (elGlobalBanner) {
      const ga = sim.state.globalAlert;
      const hideTestOpening = ga && isTestArena && String(ga.title || '').includes('科目三魔鬼闯关');
      if (ga && ga.ttl > 0 && !hideTestOpening) {
        elGlobalTitle.textContent = ga.title;
        elGlobalSub.textContent = ga.sub;
        elGlobalBanner.className = `glass-panel visible kind-${ga.kind}`;
      } else {
        elGlobalBanner.className = 'glass-panel';
      }
    }

    if (elCutoffPill) {
      const ch = !isTestArena ? sim.state.cutoffHud : null;
      if (ch) {
        const isHero = ch.state === 'hero_finished';
        elCutoffPill.className = `glass-panel visible${isHero ? ' is-hero' : ''}`;
        const alertVis = elGlobalBanner && elGlobalBanner.classList.contains('visible');
        elCutoffPill.style.top = alertVis ? '118px' : '64px';
        elCutoffPill.innerHTML = isHero
          ? `🏁 ${ch.heroLabel} 压哨冲线！ <span class="cutoff-sec">+${ch.rem.toFixed(1)}s</span> 绝杀停表完赛！`
          : `🏁 第 1 名已冲线 · 完赛倒计时 <span class="cutoff-sec">${ch.secInt}</span> 秒${ch.heroLabel ? ` · ${ch.heroLabel}` : ''}`;
      } else {
        elCutoffPill.className = 'glass-panel';
      }
    }

    // Update Player BOX button, Mobile Touch Gamepad live state, Floating Pit-Assist Guidance Pill & Live Right-Side Servicing Progress
    const activePlayerCar = !isTestArena ? sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar) : null;
    const anyDrivingPlayer = sim.cars.find(c => c.isPlayerControlled && !c.hiddenInTest && !c.isSpectatorCar);
    if (elTouchLayer) {
      const anyOverlayOpen = !!(
        elMoreDrawer?.classList.contains('open') ||
        elMobileToolsPop?.classList.contains('open') ||
        elPitDrawer?.classList.contains('open') ||
        elPitBackdrop?.classList.contains('open') ||
        document.querySelector('.modal-backdrop.open')
      );
      document.body.classList.toggle('has-ui-overlay', anyOverlayOpen);
      const isDrivingTouch = !!(useTouchUI && anyDrivingPlayer && !replayState.active && !anyOverlayOpen);
      elTouchLayer.classList.toggle('is-driving', isDrivingTouch);
      document.body.classList.toggle('is-touch-driving', isDrivingTouch);
      if (anyDrivingPlayer && useTouchUI) {
        const inPitLane = anyDrivingPlayer.playerPitPhase === 'in_lane';
        const skMax = Math.max(0.01, anyDrivingPlayer.skillMaxCd || 1);
        const skPct = Math.min(100, Math.max(0, Math.round(((anyDrivingPlayer.skillCharge || 0) / skMax) * 100)));
        const skReady = skPct >= 100;
        if (btnTcSkill) {
          btnTcSkill.classList.toggle('is-pit-auto', inPitLane);
          btnTcSkill.classList.toggle('is-ready', !inPitLane && skReady);
          btnTcSkill.classList.toggle('is-zero', !inPitLane && skPct <= 1);
          btnTcSkill.style.setProperty('--skill-pct', `${skPct}%`);
        }
        if (elTcSkillLbl) elTcSkillLbl.textContent = inPitLane ? '🤖 接管' : `${(sim.SKILLS[anyDrivingPlayer.skillId]?.icon || '⚡')} 技能`;
        if (elTcSkillSub) elTcSkillSub.textContent = inPitLane ? '自动进站' : (skReady ? '已就绪!' : `${skPct}%`);

        // Live Drift Mini-Turbo Energy Gauge on Right-Side Drift Button (0% -> 100% Super Mini-Turbo!)
        const dCharge = anyDrivingPlayer.driftCharge || 0;
        const dPct = Math.min(100, Math.max(0, Math.round((dCharge / 1.00) * 100)));
        const dTurboFiring = (anyDrivingPlayer.miniTurboTimer || 0) > 0.05;
        const dTurboReady = dCharge >= 0.48;
        if (btnTcDrift) {
          btnTcDrift.style.setProperty('--drift-pct', `${dTurboFiring ? 100 : dPct}%`);
          btnTcDrift.classList.toggle('is-zero', !dTurboFiring && dPct <= 1);
          btnTcDrift.classList.toggle('is-turbo-ready', !dTurboFiring && dTurboReady);
          btnTcDrift.classList.toggle('is-turbo-firing', dTurboFiring);
        }
        if (elTcDriftLbl) {
          elTcDriftLbl.textContent = dTurboFiring ? '🔥 小喷中' : (dCharge >= 1.00 ? '🔥 超级小喷' : (dTurboReady ? '⚡ 小喷就绪' : '💨 漂移'));
        }
        if (elTcDriftSub) {
          elTcDriftSub.textContent = dTurboFiring ? '加速爆发!' : (dPct > 0 ? `充能 ${dPct}%` : '小喷 0%');
        }
        if (btnTcBox) {
          btnTcBox.style.display = isTestArena ? 'none' : '';
          btnTcBox.classList.toggle('is-box-on', !!(anyDrivingPlayer.wantsPit || inPitLane));
        }
        if (btnTcGearMode) {
          btnTcGearMode.textContent = anyDrivingPlayer.gearMode === 'manual' ? `手动 M${anyDrivingPlayer.gear === -1 ? 'R' : anyDrivingPlayer.gear}` : '自动 AT';
        }
      }
    }
    if (btnBoxToggle) {
      if (activePlayerCar && !replayState.active) {
        btnBoxToggle.style.display = '';
        const boxOn = activePlayerCar.wantsPit || activePlayerCar.playerPitPhase !== 'none' || activePlayerCar.pitState !== 'none';
        btnBoxToggle.classList.toggle('is-box-on', boxOn);
        btnBoxToggle.textContent = activePlayerCar.playerPitPhase === 'in_lane'
          ? '🤖 进站中 (E接管)'
          : (activePlayerCar.wantsPit ? '🟢 BOX 已开启 (Q取消)' : `🔧 BOX (${activePlayerCar.team.pitStopsLeft ?? 0})`);
      } else {
        btnBoxToggle.style.display = 'none';
      }
    }
    if (elPitAssistPill) {
      let assistHtml = '';
      let assistCls = 'glass-panel';
      if (activePlayerCar && !replayState.active) {
        const topAlertOpen = (elGlobalBanner?.classList.contains('visible') ? 1 : 0) + (elCutoffPill?.classList.contains('visible') ? 1 : 0);
        elPitAssistPill.style.top = topAlertOpen >= 2 ? '178px' : (topAlertOpen === 1 ? '126px' : '64px');
        if (activePlayerCar.playerPitPhase === 'in_lane') {
          const box = sim.pitBoxFor ? sim.pitBoxFor(activePlayerCar) : null;
          const distM = box ? Math.round(Math.hypot(activePlayerCar.x - box.x, activePlayerCar.z - box.z)) : 0;
          assistCls = 'glass-panel visible is-action';
          assistHtml = `🔧 已进入维修通道 · 按 <kbd>E</kbd> 开启自动接管进出站，或手动停入发光车位框（距本队车位 <b>${distM}m</b>）`;
        } else if (activePlayerCar.pitState === 'entering' && activePlayerCar.playerPitAuto) {
          assistCls = 'glass-panel visible is-auto';
          assistHtml = '🤖 自动接管中 · 正在精准停入本队维修框...';
        } else if (activePlayerCar.pitState === 'waiting') {
          assistCls = 'glass-panel visible is-service';
          assistHtml = `🔧 技师团队全力作业中 · 剩余 <b>${Math.max(0, activePlayerCar.pitWaitRemaining || 0).toFixed(1)}s</b>`;
        } else if (activePlayerCar.pitState === 'exiting' || activePlayerCar.playerPitPhase === 'leaving') {
          assistCls = 'glass-panel visible is-ready';
          assistHtml = activePlayerCar.playerPitAuto
            ? '🟢 作业完成 · 自动接管驶出维修区汇入主赛道！'
            : '🟢 作业完成 · 踩 <kbd>W</kbd> 加速驶出维修区汇入赛道！';
        } else if (activePlayerCar.wantsPit) {
          assistCls = 'glass-panel visible is-armed';
          assistHtml = '🟢 BOX 进站已开启 · 沿主直道右侧开进维修通道（入站前可按 <kbd>Q</kbd> 取消）';
        }
      }
      elPitAssistPill.className = assistCls;
      if (assistHtml) elPitAssistPill.innerHTML = assistHtml;
    }
    if (elPitDrawer && playerPitServicingCarId != null) {
      const sCar = sim.cars.find(c => c.id === playerPitServicingCarId);
      if (sCar && sCar.pitState === 'waiting' && sCar.pitWaitRemaining > 0) {
        const tot = Math.max(0.5, sCar.pitWaitTotal || 6.0);
        const pct = Math.min(100, Math.max(0, ((tot - sCar.pitWaitRemaining) / tot) * 100));
        if (elPrdProgFill) elPrdProgFill.style.width = `${pct.toFixed(1)}%`;
        if (elPrdProgRem) elPrdProgRem.textContent = `${sCar.pitWaitRemaining.toFixed(1)}s`;
      } else {
        playerPitServicingCarId = null;
        if (sim.state.racePhase !== 'paused_pit') {
          elPitDrawer.classList.remove('open');
          document.body.classList.remove('is-pit-drawer-open');
        }
      }
    } else if (elPitDrawer && elPitDrawer.classList.contains('open') && sim.state.racePhase !== 'paused_pit') {
      elPitDrawer.classList.remove('open');
      document.body.classList.remove('is-pit-drawer-open');
    }

    const modeNames = {
      auto: `🎥 智能导播 · ${CAM_LABELS[camState.shot] || CAM_LABELS.broadcast}`,
      broadcast: '🦅 50°长焦全局',
      overview: '🗺️ 90°全图完全俯视定位',
      closeup: '🎬 贴地漂移特写',
      junction: '📹 路口迎头视角',
      drive: '🏎️ 键盘手操模式',
      side: '🚗 侧面跟拍', onboard: '👁️ 车载视角', tcam: '🎯 车尾追拍',
      rear: '🪞 后视镜', front: '⚡ 迎面跟拍', trackside: '📡 路边机位'
    };
    elCamTag.textContent = director.rearMirrorHold ? '🪞 后视镜 (松开 V 恢复)' : (modeNames[director.mode] || '');

    // Update 12 Timing Rows (Grand Prix mode only)
    for (let i = 0; !isTestArena && i < sorted.length && i < rowEls.length; i++) {
      const c = sorted[i];
      const row = rowEls[i];
      row.dataset.carId = c.id;
      row.classList.toggle('active-focus', c.id === director.focusCarId);

      const posEl = row.children[0];
      posEl.textContent = `P${c.rank}`;
      posEl.className = `pos-num ${c.rank <= 3 ? 'pos-' + c.rank : ''}`;

      row.children[1].style.background = c.team.primary;
      const abbrEl = row.querySelector('.team-abbr');
      if (abbrEl) {
        const shortTxt = c.isPaceDrone ? '靶车' : String(c.team?.short || '').trim();
        if (shortTxt) {
          abbrEl.style.display = '';
          abbrEl.textContent = shortTxt;
          abbrEl.style.color = c.team?.accent || c.team?.primary || '#E2E8F0';
          abbrEl.style.borderColor = (c.team?.primary || '#94A3B8') + '66';
        } else {
          abbrEl.style.display = 'none';
        }
      }
      row.querySelector('.drv-name').textContent = c.isPaceDrone
        ? `领航靶车 #${c.paceDroneSlot || 1}`
        : formatDriverZhName(c.driver);
      row.querySelector('.skill-badge').textContent = c.onFire ? '🔥' : (c.smoking ? '💨' : c.skillMeta.icon);

      const tireEl = row.children[3];
      const th = Math.round(c.tireHealth);
      const tMeta = tireMetaOf(c.tireCompound);
      tireEl.textContent = `${tMeta.icon}${th}%`;
      tireEl.style.background = c.tireCompound === 'wet'
        ? 'rgba(14,165,233,0.28)'
        : (th > 45 ? 'rgba(16,185,129,0.22)' : (th > 25 ? 'rgba(245,158,11,0.25)' : 'rgba(239,68,68,0.34)'));
      tireEl.style.color = c.tireCompound === 'wet'
        ? '#7DD3FC'
        : (th > 45 ? '#6EE7B7' : (th > 25 ? '#FCD34D' : '#FCA5A5'));

      const hpEl = row.children[4];
      const hpv = Math.round(c.carHealth ?? 100);
      hpEl.textContent = `🛠${hpv}`;
      hpEl.style.background = hpv >= 70 ? 'rgba(16,185,129,0.18)' : (hpv >= 35 ? 'rgba(245,158,11,0.25)' : 'rgba(239,68,68,0.34)');
      hpEl.style.color = hpv >= 70 ? '#6EE7B7' : (hpv >= 35 ? '#FCD34D' : '#FCA5A5');

      const gapEl = row.children[5];
      if (c.pitState === 'waiting' && c.redFlagHold) {
        gapEl.innerHTML = `<span class="pit-badge" style="background:#EF4444;color:#fff;">🚩红旗</span>`;
      } else if (c.pitState !== 'none') {
        gapEl.innerHTML = `<span class="pit-badge">${c.redFlagRelease > 0 ? '🚦' : 'PIT'} ${c.pitState === 'waiting' ? c.pitWaitRemaining.toFixed(0) + 's' : ''}</span>`;
      } else if (c.rescuedByHeli) {
        gapEl.innerHTML = `<span class="pit-badge" style="background:#38BDF8;">🚁救援</span>`;
      } else if (c.finished) {
        gapEl.innerHTML = `<span class="pit-badge" style="background:rgba(100,116,139,0.45);color:#E2E8F0;">🏁完赛</span>`;
      } else {
        gapEl.textContent = i === 0 ? 'LEADER' : `+${c.gapToLeader.toFixed(1)}s`;
      }

      const callEl = row.children[6];
      if (callEl && c.id === director.focusCarId && c.team && c.team.name) {
        callEl.textContent = `◀ ${c.team.name}`;
        callEl.style.borderLeftColor = c.team.primary;
        callEl.style.color = c.team.accent || '#F8FAFC';
      }
    }

    // Update Focus Car Bottom-Right Telemetry Card
    const fc = sim.cars[director.focusCarId] || sim.cars[0];
    elTeleDriver.textContent = `#${fc.num} ${fc.driver}`;
    elTeleDriver.style.color = fc.team.primary;
    elTeleQuota.textContent = `${fc.team.name} · 进站:${fc.team.pitStopsLeft}/3`;
    if (elBarHp) {
      const hpPct = Math.round(fc.carHealth ?? 100);
      elBarHp.style.width = `${hpPct}%`;
      elBarHp.style.background = hpPct >= 70 ? '#10B981' : (hpPct >= 35 ? '#F59E0B' : '#EF4444');
      elValHp.textContent = hpPct < 35 ? `${hpPct}% 冒烟` : `${hpPct}%`;
    }
    elTeleSpeed.textContent = Math.round(fc.speed * 3.6);

    const surfLabels = {
      tarmac: [sim.state.trackWetness > 0.35 ? `湿滑柏油 (S${fc.sector})` : `柏油赛道 (S${fc.sector})`, '#38BDF8'],
      curb: ['红白路肩', '#F87171'],
      gravel: ['砂石拉力段 (S3)', '#FBBF24'],
      mud: ['湿滑泥地段 (S3)', '#D97706'],
      grass: ['草地缓冲区', '#4ADE80'],
      mud_deep: ['深泥区减速', '#B45309']
    };
    const [sTxt, sCol] = surfLabels[fc.surface] || ['赛道', '#CBD5E1'];
    if (fc.overdriveTimer > 0) {
      elTeleSurface.textContent = `🔥 超载狂暴涡轮 (${fc.overdriveTimer.toFixed(1)}s)`;
      elTeleSurface.style.color = '#F472B6';
    } else if (fc.obstacleSlowTimer > 0) {
      elTeleSurface.textContent = `🚧 撞飞路障减速 (${fc.obstacleSlowTimer.toFixed(1)}s)`;
      elTeleSurface.style.color = '#FB923C';
    } else if (fc.miniTurboTimer > 0) {
      elTeleSurface.textContent = `💜 漂移小喷爆发 · ${sTxt}`;
      elTeleSurface.style.color = '#C084FC';
    } else {
      elTeleSurface.textContent = fc.inSlipstream ? `💨 尾流追击 · ${sTxt}` : sTxt;
      elTeleSurface.style.color = fc.inSlipstream ? '#67E8F9' : sCol;
    }

    const fcTm = tireMetaOf(fc.tireCompound);
    if (elLblTire) {
      elLblTire.textContent = `${fcTm.icon} ${fcTm.name}`;
    }
    const tirePct = Math.round(fc.tireHealth);
    elBarTire.style.width = `${tirePct}%`;
    elBarTire.style.background = fc.tireCompound === 'wet'
      ? '#0EA5E9'
      : (tirePct > 45 ? fcTm.color : (tirePct > 25 ? '#F59E0B' : '#EF4444'));
    elValTire.textContent = tirePct <= 25 ? `${tirePct}% 悬崖!` : `${tirePct}%`;

    elLblSkill.textContent = `${fc.skillMeta.icon} ${fc.skillMeta.name}`;
    const skPct = Math.round((fc.skillCharge / fc.skillMaxCd) * 100);
    elBarSkill.style.width = `${skPct}%`;
    elBarSkill.style.background = skPct >= 100 ? '#FBBF24' : '#38BDF8';
    elValSkill.textContent = skPct >= 100 ? '按 E!' : `${skPct}%`;

    if (elBarDrift && elValDrift) {
      const drPct = Math.min(100, Math.round(((fc.driftCharge || 0) / 1.05) * 100));
      const isBoost = (fc.miniTurboTimer || 0) > 0;
      elBarDrift.style.width = `${isBoost ? 100 : drPct}%`;
      elBarDrift.style.background = isBoost ? '#EC4899' : (drPct >= 100 ? '#C084FC' : (drPct >= 53 ? '#38BDF8' : '#64748B'));
      elValDrift.textContent = isBoost ? '小喷!' : (drPct >= 100 ? '紫喷!' : (drPct >= 53 ? '蓝喷!' : `${drPct}%`));
    }
    if (elTeleGearMode && elGearCluster) {
      const g = fc.gear != null ? fc.gear : 1;
      const isManual = fc.isPlayerControlled && fc.gearMode === 'manual';
      const rpmNow = Math.round(fc.rpm || 1600);
      const isRedline = isManual && g >= 1 && g < 6 && rpmNow >= 8000;
      elTeleGearMode.textContent = isManual ? (isRedline ? '升档 SHIFT!' : '手动 MT') : '自动 AT';
      elGearCluster.classList.toggle('is-manual', isManual);
      elGearCluster.classList.toggle('is-redline', isRedline);
      for (const cell of gearCells) {
        const cg = Number(cell.dataset.gear);
        const isAct = cg === g;
        cell.classList.toggle('active', isAct);
        cell.classList.toggle('is-passed', !isAct && g > 1 && cg >= 1 && cg < g);
        cell.classList.toggle('is-manual', isAct && isManual);
        cell.classList.toggle('is-redline', isAct && isRedline);
      }
      if (elBarRpm && elValRpm) {
        const rpmPct = Math.min(100, Math.max(8, Math.round(((rpmNow - 1000) / 8000) * 100)));
        elBarRpm.style.width = `${rpmPct}%`;
        elValRpm.textContent = `${rpmNow} RPM`;
      }
    }

    elTeleStats.textContent = `极速:${fc.stats.speed} · 稳定:${fc.stats.stability} · 操控:${fc.stats.handling} · 充能:${fc.stats.charge}`;

    // Update Team Radio Stack (max 2 cards; minor incidents use compact .is-minor mini-pill!)
    const sig = sim.radioFeed.map(r => r.id).join(',');
    if (sig !== lastRadioSignature) {
      lastRadioSignature = sig;
      elRadioStack.innerHTML = sim.radioFeed.slice(0, 2).map(r => `
        <div class="radio-card glass-panel ${r.minor ? 'is-minor' : ''}" style="border-left-color:${r.color};">
          <div class="radio-top">
            <span style="color:${r.color};">${r.speaker}</span>
            <span>${r.tag}</span>
          </div>
          <div class="radio-msg">${r.text}</div>
        </div>
      `).join('');
    }

    // During Test Track replay preview, sync center scorecard visibility at finish
    if (isTestArena && replayState.active && !exportState.active) {
      const resNow = (sim.state.racePhase === 'finished' && sim.state.testExam?.result) || null;
      if (resNow && resNow !== displayedResultRef) {
        displayedResultRef = resNow;
        showExamScorecard(resNow);
      } else if (!resNow && displayedResultRef) {
        displayedResultRef = null;
        elScorecard?.classList.remove('open');
      }
    }

    // If simulation entered paused_pit automatically, open right-side drawer for player or modal for AI debug!
    if (!replayState.active && sim.state.racePhase === 'paused_pit' && sim.state.pendingPitCar) {
      if (sim.state.pendingPitCar.isPlayerControlled) {
        if (!elPitDrawer?.classList.contains('open')) openPlayerPitDrawer(sim.state.pendingPitCar);
      } else if (!elPitBackdrop.classList.contains('open')) {
        openPitModal(sim.state.pendingPitCar);
      }
    }
    updateRedFlagCard(sorted);
  }

  // =========================================================================
  // PRE-RACE 6 AI SETUP IMPORTER + REPLAY SCRUBBER + 1080P60 VIDEO EXPORTER
  // =========================================================================
  // 1. Pre-Race 6-Team AI Setup Importer UI
  const elSetupBackdrop = document.getElementById('setup-modal-backdrop');
  const elSetupTabs = document.getElementById('setup-team-tabs');
  const elSetupPaste = document.getElementById('setup-paste-box');
  const elSetupCode = document.getElementById('setup-code-box');
  const elSetupStatus = document.getElementById('setup-status-msg');
  let activeSetupTeamIdx = 0;
  const customizedTeamFlags = new Array(sim.teams.length).fill(false);

  function setSetupStatus(msg, cls = '') {
    elSetupStatus.textContent = msg;
    elSetupStatus.className = `setup-status ${cls}`;
  }

  function renderSetupTeamTabs() {
    elSetupTabs.innerHTML = '';
    sim.teams.forEach((tm, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `team-tab-btn ${idx === activeSetupTeamIdx ? 'active' : ''}`;
      btn.style.color = tm.primary;
      btn.textContent = `${tm.customScriptFn ? '✅ ' : '⚠️ '}${tm.name}`;
      btn.title = tm.customScriptFn ? '已导入 AI 代码' : '还没导入 AI 代码：这一队现在由游戏内置 AI 驾驶';
      btn.addEventListener('click', () => {
        activeSetupTeamIdx = idx;
        elSetupPaste.value = '';
        renderSetupTeamTabs();
        loadTeamIntoSetupForm(idx);
      });
      elSetupTabs.appendChild(btn);
    });
  }

  function renderCarConfigCard(slotIdx, car) {
    const container = document.getElementById(`car-cfg-${slotIdx}`);
    const skillOpts = Object.values(sim.SKILLS).map(sk =>
      `<option value="${sk.id}" ${sk.id === car.skillId ? 'selected' : ''}>${sk.icon} ${sk.name} (${sk.id})</option>`
    ).join('');

    container.innerHTML = `
      <div class="car-cfg-top">
        <span><strong>#${car.num} (${slotIdx + 1}号车)</strong> 车手名：
          <input type="text" class="cfg-inp-name" data-field="driver" value="${car.driver}" />
        </span>
        <span>锁定技能：
          <select class="studio-select" data-field="skill">${skillOpts}</select>
        </span>
      </div>
      <div class="car-cfg-stats">
        <label>极速 <input type="number" class="cfg-inp-num" data-stat="speed" min="0" max="4" value="${car.stats.speed}" /></label>
        <label>稳定性 <input type="number" class="cfg-inp-num" data-stat="stability" min="0" max="4" value="${car.stats.stability}" /></label>
        <label>操控 <input type="number" class="cfg-inp-num" data-stat="handling" min="0" max="4" value="${car.stats.handling}" /></label>
        <label>充能 <input type="number" class="cfg-inp-num" data-stat="charge" min="0" max="4" value="${car.stats.charge}" /></label>
        <span class="stat-sum-badge" style="font-weight:900;color:#6EE7B7;">合计: 10/10</span>
      </div>
    `;

    const updateSumBadge = () => {
      const nums = Array.from(container.querySelectorAll('[data-stat]')).map(el => Number(el.value) || 0);
      const s = nums.reduce((a, b) => a + b, 0);
      const badge = container.querySelector('.stat-sum-badge');
      badge.textContent = `合计: ${s}/10`;
      badge.style.color = s === 10 ? '#6EE7B7' : '#FCA5A5';
    };
    container.querySelectorAll('[data-stat]').forEach(el => el.addEventListener('input', updateSumBadge));
    updateSumBadge();
  }

  function loadTeamIntoSetupForm(teamIdx) {
    const tm = sim.teams[teamIdx];
    const tCars = sim.cars.filter(c => c.teamIdx === teamIdx).sort((a, b) => a.carIndexInTeam - b.carIndexInTeam);
    renderCarConfigCard(0, tCars[0]);
    renderCarConfigCard(1, tCars[1]);
    elSetupCode.value = tm.customScriptFn ? tm.customCodeStr : '';
    elSetupCode.placeholder = tm.customScriptFn ? '' : '这一队还没有导入 AI 代码。把 AI 的整段回复粘贴到上方，会自动填进这里。';
    document.getElementById('lbl-setup-prompt-step').textContent =
      `① 复制规则发给【${tm.name}】网页端，再把它的回复整段粘贴在下方：`;
  }

  function readSetupFormPayload() {
    const carsPayload = [0, 1].map(slotIdx => {
      const box = document.getElementById(`car-cfg-${slotIdx}`);
      return {
        driver: box.querySelector('[data-field="driver"]').value,
        skill: box.querySelector('[data-field="skill"]').value,
        stats: {
          speed: Number(box.querySelector('[data-stat="speed"]').value),
          stability: Number(box.querySelector('[data-stat="stability"]').value),
          handling: Number(box.querySelector('[data-stat="handling"]').value),
          charge: Number(box.querySelector('[data-stat="charge"]').value)
        }
      };
    });
    return {
      cars: carsPayload,
      script: elSetupCode.value
    };
  }

  document.getElementById('btn-open-setup').addEventListener('click', () => {
    renderSetupTeamTabs();
    loadTeamIntoSetupForm(activeSetupTeamIdx);
    setSetupStatus('💡 可一键复制参赛规则发给各家网页端 AI，粘贴回复即可自动填表并校验代码语法！', '');
    elSetupBackdrop.classList.add('open');
  });

  document.getElementById('btn-setup-close').addEventListener('click', () => {
    elSetupBackdrop.classList.remove('open');
  });

  document.getElementById('btn-copy-comp-prompt').addEventListener('click', () => {
    const tm = sim.teams[activeSetupTeamIdx];
    const promptTxt = window.KISAStudio.buildAiCompetitionPrompt(tm.name);
    navigator.clipboard?.writeText(promptTxt);
    const btn = document.getElementById('btn-copy-comp-prompt');
    btn.textContent = `✅ 已复制【${tm.name}】专属参赛规则！`;
    setSetupStatus(`✅ 已复制发给【${tm.name}】的完整规则 Prompt（同时保存在 E:\\KISA_racing\\AI参赛提示词模板.md）`, 'ok');
    setTimeout(() => { btn.textContent = '📋 一键复制发给该AI的参赛规则Prompt'; }, 2200);
  });

  document.getElementById('btn-parse-ai-reply').addEventListener('click', () => {
    const teamIdx = activeSetupTeamIdx;
    const before = teamSetupSignature(teamIdx);
    let parsed = null;
    try {
      parsed = window.KISAStudio.parseAiReplyText(elSetupPaste.value);
    } catch (err) {
      countSubmission(teamIdx, elSetupPaste.value);
      setSetupStatus(`❌ 解析或校验未通过：${err.message}`, 'err');
      return;
    }
    countSubmission(teamIdx, parsed.script || elSetupPaste.value);
    try {
      const tm = sim.teams[teamIdx];
      sim.applyTeamSetup(teamIdx, parsed);
      savePersistedTeams();
      customizedTeamFlags[teamIdx] = true;
      renderSetupTeamTabs();
      loadTeamIntoSetupForm(teamIdx);
      renderTestArenaPanel();
      setSetupStatus(`✅ 【${tm.name}】AI 回复解析成功！10点属性与 drive(obs) 脚本试运行全部通过！${afterTeamSaved(teamIdx, before)}`, 'ok');
    } catch (err) {
      setSetupStatus(`❌ 解析或校验未通过：${err.message}`, 'err');
    }
  });

  document.getElementById('btn-setup-save-team').addEventListener('click', () => {
    const teamIdx = activeSetupTeamIdx;
    const before = teamSetupSignature(teamIdx);
    try {
      const payload = readSetupFormPayload();
      countSubmission(teamIdx, payload.script);
      sim.applyTeamSetup(teamIdx, payload);
      savePersistedTeams();
      customizedTeamFlags[teamIdx] = true;
      renderSetupTeamTabs();
      renderTestArenaPanel();
      setSetupStatus(`✅ 【${sim.teams[teamIdx].name}】双车配置与脚本已验证并保存！${afterTeamSaved(teamIdx, before)}`, 'ok');
    } catch (err) {
      setSetupStatus(`❌ 保存失败：${err.message}`, 'err');
    }
  });

  document.getElementById('btn-setup-restart-race').addEventListener('click', () => {
    try {
      const before = teamSetupSignature(activeSetupTeamIdx);
      const payload = readSetupFormPayload();
      countSubmission(activeSetupTeamIdx, payload.script);
      sim.applyTeamSetup(activeSetupTeamIdx, payload);
      savePersistedTeams();
      customizedTeamFlags[activeSetupTeamIdx] = true;
      afterTeamSaved(activeSetupTeamIdx, before);
      exitReplayMode();
      if (isTestArena) {
        launchTeamTestExam(activeSetupTeamIdx);
      } else {
        sim.restartRace();
        replay.reset();
        replay.captureStep();
      }
      elSetupBackdrop.classList.remove('open');
    } catch (err) {
      setSetupStatus(`❌ 无法发车，请先修正：${err.message}`, 'err');
    }
  });

  // ⏱️ AI rewrite-time stopwatch (test arena only), one round per 科目三 report: copying a report starts it,
  // a successful save stops it. v2 round + v3 round decide the Grand Prix grid (fastest first).
  // Keeps counting across bug-fix rounds until the code imports successfully; survives page reloads.
  const v2Timers = makeTeamTimers(sim.teams.length, 'kisa_round_timers_v1');
  const elV2Bar = document.getElementById('v2-timer-bar');
  if (elV2Bar && isTestArena) {
    elV2Bar.style.display = 'flex';
    bindTimerUi(v2Timers, {
      display: 'v2-timer-display', input: 'v2-timer-input',
      start: 'btn-v2-timer-start', pause: 'btn-v2-timer-pause', reset: 'btn-v2-timer-reset'
    }, () => activeSetupTeamIdx);
  }

  // Called after a successful save. In the test arena, after test 1 the save is the team's v2 and after test 2 its
  // v3: mark the round (code version label) and record the round's stopwatch value. Returns a short status suffix.
  function afterTeamSaved(teamIdx, signatureBefore) {
    if (!isTestArena) return '';
    const rec = examRecords[teamIdx];
    const round = rec ? Math.min(2, rec.attemptsUsed || 0) : 0;
    if (round < 1) return '';
    if (teamSetupSignature(teamIdx) !== signatureBefore) rec.roundSaved[round - 1] = true;
    const vName = `v${round + 1}`;
    let msg;
    if (rec.timerRound !== round) {
      msg = `（⏱️ 还没复制第 ${round} 测成绩单，${vName} 这一轮没有开始计时，用时没记录）`;
    } else {
      v2Timers.pause(teamIdx);
      const secs = v2Timers.get(teamIdx);
      if (secs <= 0) {
        msg = `（⏱️ ${vName} 这一轮秒表是 0，用时没记录：请把秒数填进计时框后再点一次保存）`;
      } else {
        rec.roundSec[round - 1] = Math.round(secs * 10) / 10;
        msg = `（⏱️ ${vName} 这一轮用时 ${rec.roundSec[round - 1].toFixed(1)}s 已记录；目前合计 ${examTotalSec(rec).toFixed(1)}s，v2+v3 两轮合计决定正赛发车顺序）`;
      }
    }
    saveExamRecords(examRecords);
    syncCodeVersions();
    renderTestArenaPanel();
    return msg;
  }

  // =========================================================================
  // 720m PROVING GROUND ("🧪 科目三障碍+道具+S弯泥地测试场") CONTROLLER
  // =========================================================================
  const elTimingTower = document.getElementById('timing-tower');
  const elTestPanel = document.getElementById('test-arena-panel');
  const elTestRows = document.getElementById('test-team-rows');
  const elScorecard = document.getElementById('test-scorecard-card');
  const btnArenaSwitch = document.getElementById('btn-arena-switch');
  let displayedResultRef = null;

  if (btnArenaSwitch) {
    btnArenaSwitch.textContent = isTestArena ? '🏁 切回五圈正赛' : '🧪 科目三测试场';
    btnArenaSwitch.classList.toggle('active', isTestArena);
    btnArenaSwitch.addEventListener('click', () => {
      savePersistedTeams();
      const targetUrl = new URL(window.location.href);
      if (isTestArena) targetUrl.searchParams.delete('arena');
      else targetUrl.searchParams.set('arena', 'test');
      window.location.href = targetUrl.toString();
    });
  }

  // Not part of the broadcast canvas, so it never ends up in an exported video.
  const elBuiltinWarn = document.createElement('div');
  elBuiltinWarn.id = 'builtin-ai-warning';
  elBuiltinWarn.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;display:none;' +
    'background:#7F1D1D;color:#FEE2E2;border:1px solid #F87171;border-radius:8px;padding:6px 14px;font:700 13px "Microsoft YaHei",sans-serif;pointer-events:none;';
  document.body.appendChild(elBuiltinWarn);
  setInterval(() => {
    const builtin = sim.teams.filter(tm => !tm.customScriptFn);
    const show = !isTestArena && !replayState.active && builtin.length > 0 && builtin.length < sim.teams.length;
    elBuiltinWarn.style.display = show ? 'block' : 'none';
    if (show) elBuiltinWarn.textContent = `⚠️ 还没导入 AI 代码、正由内置 AI 代驾：${builtin.map(tm => tm.name).join('、')}`;
  }, 1000);

  function renderTestArenaPanel() {
    if (!elTestRows) return;
    const activeTeam = sim.state.testExam ? sim.state.testExam.teamIdx : -1;
    elTestRows.innerHTML = sim.teams.map((tm, idx) => {
      const rec = examRecords[idx] || freshExamRecord();
      const left = Math.max(0, 2 - rec.attemptsUsed);
      const rs = rec.roundSec;
      const versions = rec.submits.reduce((a, n) => a + n, 0);
      const scoreTxt = (rec.bestScore != null ? `${rec.bestGrade} · ${rec.bestScore}分` : '未测试') +
        (examRoundsTimed(rec) ? ` · ⏱${Math.round(examTotalSec(rec))}s` : '') +
        (versions ? ` · 交${versions}版` : '');
      const detail = `v2 轮用时 ${rs[0] != null ? rs[0].toFixed(1) + 's' : '—'} · v3 轮用时 ${rs[1] != null ? rs[1].toFixed(1) + 's' : '—'} · ` +
        `合计 ${examTotalSec(rec).toFixed(1)}s（决定正赛发车顺序）\n提交代码版本数（含报错的）：v1 ${rec.submits[0]} 版 · v2 轮 ${rec.submits[1]} 版 · v3 轮 ${rec.submits[2]} 版`;
      return `
        <div class="test-team-row ${idx === activeTeam ? 'active-exam' : ''}">
          <span class="test-team-name" style="color:${tm.primary};">${tm.short} ${tm.name.split(' ')[0]}</span>
          <span class="test-score-pill" title="${detail}">${scoreTxt} (${left}/2)</span>
          <span style="display:flex;gap:4px;">
            <button type="button" class="test-mini-btn" data-exam-run="${idx}" ${left <= 0 ? 'disabled' : ''}>${rec.attemptsUsed === 0 ? '▶️一测' : (left > 0 ? '▶️二测' : '完考')}</button>
            <button type="button" class="test-mini-btn edit" data-exam-edit="${idx}" title="修改该队加点与代码">✏️</button>
          </span>
        </div>
      `;
    }).join('');

    elTestRows.querySelectorAll('[data-exam-run]').forEach(btn => {
      btn.addEventListener('click', () => launchTeamTestExam(Number(btn.dataset.examRun)));
    });
    elTestRows.querySelectorAll('[data-exam-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSetupTeamIdx = Number(btn.dataset.examEdit);
        renderSetupTeamTabs();
        loadTeamIntoSetupForm(activeSetupTeamIdx);
        elSetupBackdrop.classList.add('open');
      });
    });
  }

  function launchTeamTestExam(teamIdx) {
    const examTeam = sim.teams[teamIdx];
    if (examTeam && !examTeam.customScriptFn &&
        !confirm(`⚠️ 【${examTeam.name}】还没导入 AI 代码，这次科目三会由游戏内置 AI 代驾，成绩不算 AI 的。

确定还要跑吗？`)) return;
    const rec = examRecords[teamIdx] || freshExamRecord();
    if ((rec.attemptsUsed || 0) === 1 && !rec.roundSaved[0] &&
        !confirm(`⚠️ 【${examTeam ? examTeam.name : ''}】还没保存 v2 代码，现在跑二测用的还是 v1。

正常流程：复制一测成绩单 → 发给 AI → 把 v2 粘回来保存 → 再跑二测。确定现在就跑二测吗？`)) return;
    const nextAttempt = Math.min(2, (rec.attemptsUsed || 0) + 1);
    const keepDrive = sim.cars.some(c => c.isPlayerControlled);
    elScorecard?.classList.remove('open');
    displayedResultRef = null;
    exitReplayMode();
    const testCar = sim.startTestTrackExam(teamIdx, nextAttempt, keepDrive);
    director.manualFocusId = testCar.id;
    director.focusCarId = testCar.id;
    director.mode = testCar.isPlayerControlled ? 'drive' : 'closeup';
    director.eye = [testCar.x - 16, testCar.y + 6.5, testCar.z + 8];
    director.target = [testCar.x + 12, testCar.y + 1.0, testCar.z];
    syncDriveBtnUI();
    syncModeButtons();
    replay.reset();
    replay.captureStep();
    renderTestArenaPanel();
  }

  function showExamScorecard(res) {
    if (!elScorecard || !res) return;
    const rec = examRecords[res.teamIdx];
    rec.attemptsUsed = Math.max(rec.attemptsUsed || 0, res.attemptNum);
    if (rec.bestScore == null || res.totalScore >= rec.bestScore) {
      rec.bestScore = res.totalScore;
      rec.bestGrade = res.grade;
    }
    rec.lastResult = res;
    rec.results[res.attemptNum - 1] = res;
    saveExamRecords(examRecords);
    renderTestArenaPanel();

    document.getElementById('sc-team-title').textContent =
      `${res.teamName} (#${sim.cars.find(c => c.teamIdx === res.teamIdx)?.num || ''} ${res.driver}) · 第 ${res.attemptNum}/2 次测试`;
    document.getElementById('sc-team-title').style.color = res.teamColor;
    document.getElementById('sc-badge-sub').textContent = `${res.badge} · 综合总分 ${res.totalScore} / 100`;

    const stamp = document.getElementById('sc-grade-stamp');
    stamp.textContent = res.grade;
    stamp.style.background = res.grade === 'S'
      ? 'linear-gradient(135deg,#FDE047,#F59E0B)'
      : (res.grade === 'A' ? 'linear-gradient(135deg,#34D399,#059669)'
        : (res.grade === 'B' ? 'linear-gradient(135deg,#38BDF8,#0284C7)' : 'linear-gradient(135deg,#F87171,#DC2626)'));

    document.getElementById('sc-metrics-grid').innerHTML = `
      <div class="sc-metric-box">
        <div class="sc-metric-lbl">⏱️ 720m 用时 / 连超双靶车</div>
        <div class="sc-metric-val">${res.finished ? res.timeSec + 's' : '未完赛'} · 超靶 ${res.dronesPassed ?? 0}/2 (${res.peakKmh}km/h)</div>
      </div>
      <div class="sc-metric-box">
        <div class="sc-metric-lbl">💣 躲炸弹 / 🚧 路障 / 🎁 道具</div>
        <div class="sc-metric-val">避弹 ${res.bombsDodged}/3 · 撞桶 ${res.obstacleHits || 0} · 道具 ${res.itemsPicked}/3</div>
      </div>
      <div class="sc-metric-box">
        <div class="sc-metric-lbl">🛞 急弯小喷 / 泥地失误</div>
        <div class="sc-metric-val">小喷 ${res.miniTurbos}次 · 擦墙 ${res.wallHits}次</div>
      </div>
    `;
    document.getElementById('sc-roast-text').textContent = `⚖️ 裁判长千问判词：${res.roast}`;

    // Test 2 is only meant for the v2 code: right after test 1 the AI has not written v2 yet.
    const btnRetry = document.getElementById('btn-sc-retry');
    const canRetry = rec.attemptsUsed < 2 && rec.roundSaved[0];
    btnRetry.style.display = canRetry ? 'inline-flex' : 'none';
    btnRetry.onclick = () => launchTeamTestExam(res.teamIdx);

    // Both tests get a report for the AI: test 1 -> v2, test 2 -> v3 (final pre-race code).
    // Copying a report starts that round's stopwatch (once per round, so copying again does not restart it).
    const btnFeedback = document.getElementById('btn-sc-feedback');
    const isLast = res.attemptNum >= 2;
    btnFeedback.textContent = isLast ? '📋 复制二测报告并打开改v3代码' : '📋 复制一测报告并打开改v2代码';
    btnFeedback.style.display = 'inline-flex';
    btnFeedback.onclick = () => {
      const prev = isLast ? (rec.results[0] || null) : null;
      const fbPrompt = sim.buildTestFeedbackPrompt(res, prev);
      navigator.clipboard?.writeText(fbPrompt);
      let timerNote = '本轮秒表之前已开始，继续计时';
      if (rec.timerRound !== res.attemptNum) {
        rec.timerRound = res.attemptNum;
        rec.lastSubmitHash = '';
        saveExamRecords(examRecords);
        v2Timers.reset(res.teamIdx);
        v2Timers.start(res.teamIdx);
        timerNote = `${isLast ? 'v3' : 'v2'} 轮秒表已自动开始`;
      }
      elScorecard.classList.remove('open');
      activeSetupTeamIdx = res.teamIdx;
      renderSetupTeamTabs();
      loadTeamIntoSetupForm(activeSetupTeamIdx);
      elSetupPaste.value = '';
      setSetupStatus(isLast
        ? `✅ 已复制【${res.teamName}】二测成绩单（${timerNote}）。发给它，把 v3 粘回来保存，秒表自动停；它说"保持原代码"就直接点保存。v3 就是正赛代码。`
        : `✅ 已复制【${res.teamName}】一测成绩单（${timerNote}）。发给它，把 v2 粘回来保存，秒表自动停，然后跑二测。`, 'ok');
      elSetupBackdrop.classList.add('open');
    };

    elScorecard.classList.add('open');
  }

  document.getElementById('btn-sc-close')?.addEventListener('click', () => elScorecard.classList.remove('open'));
  document.getElementById('btn-reset-test-quotas')?.addEventListener('click', () => {
    examRecords = sim.teams.map(() => freshExamRecord());
    saveExamRecords(examRecords);
    sim.teams.forEach((_, i) => v2Timers.reset(i));
    syncCodeVersions();
    elScorecard?.classList.remove('open');
    renderTestArenaPanel();
  });
  document.getElementById('btn-go-gp-finals')?.addEventListener('click', () => {
    savePersistedTeams();
    const targetUrl = new URL(window.location.href);
    targetUrl.searchParams.delete('arena');
    window.location.href = targetUrl.toString();
  });

  if (isTestArena) {
    if (elTimingTower) elTimingTower.style.display = 'none';
    if (elTestPanel) elTestPanel.style.display = 'block';
    document.getElementById('btn-setup-restart-race').textContent = '🧪 保存并立即上场跑科目三测试！';
    renderTestArenaPanel();
    // Auto-stage Team 0 (Claude) on the starting line ready to roll!
    const initCar = sim.startTestTrackExam(0, Math.min(2, (examRecords[0]?.attemptsUsed || 0) + 1));
    director.manualFocusId = initCar.id;
    director.focusCarId = initCar.id;
    director.mode = 'closeup';
    director.eye = [initCar.x - 16, initCar.y + 6.5, initCar.z + 8];
    director.target = [initCar.x + 12, initCar.y + 1.0, initCar.z];
    syncModeButtons();
    renderTestArenaPanel();
  }

  // 2. Instant Fast-Forward Simulation ("只需要让脚本跑，跑完出回放再渲染成画面！")
  const btnFastSim = document.getElementById('btn-fast-sim');
  btnFastSim.addEventListener('click', () => {
    if (replayState.active) exitReplayMode();
    if (replayState.fastSimRunning) {
      replayState.fastSimRunning = false;
      btnFastSim.textContent = '⏩ 快进跑完出回放';
      return;
    }
    replayState.fastSimRunning = true;
    btnFastSim.classList.add('active');

    function stepFastBatch() {
      if (!replayState.fastSimRunning) {
        btnFastSim.classList.remove('active');
        btnFastSim.textContent = '⏩ 快进跑完出回放';
        return;
      }
      // Run 360 physics ticks (~6 race seconds) per animation frame -> finishes 5 laps in ~1.2s!
      audio?.silenceContinuous();
      for (let k = 0; k < 360; k++) {
        sim.step(FIXED_DT);
        replay.captureStep(true);

        if (sim.state.racePhase === 'paused_pit' && sim.state.pendingPitCar) {
          replayState.fastSimRunning = false;
          btnFastSim.classList.remove('active');
          btnFastSim.textContent = '⏩ 继续快进跑完';
          if (sim.state.pendingPitCar.isPlayerControlled) openPlayerPitDrawer(sim.state.pendingPitCar);
          else openPitModal(sim.state.pendingPitCar);
          return;
        }
        if (sim.state.racePhase === 'finished' || sim.state.time > 900) {
          captureBroadcastRecord(); // race #1 of the 100-race statistics — before the replay rewrites car states
          replayState.fastSimRunning = false;
          btnFastSim.classList.remove('active');
          btnFastSim.textContent = '⏩ 快进跑完出回放';
          if (!isTestArena) {
            resultsShownSerial = sim.state.raceSerial;
            showFinalResultsModal();
          } else {
            enterReplayMode(replay.getDurationRange().minRt);
          }
          return;
        }
      }
      const leader = sim.cars.find(c => c.rank === 1) || sim.cars[0];
      btnFastSim.textContent = `⏩ 演算中 L${Math.max(1, leader.lap)}/${sim.state.totalLaps} (点此停)`;
      requestAnimationFrame(stepFastBatch);
    }
    requestAnimationFrame(stepFastBatch);
  });

  // 3. Replay Scrubber & Predictive Highlights Bar
  const elReplayBar = document.getElementById('replay-studio-bar');
  const elHighlightsRow = document.getElementById('rep-highlights-row');
  const btnRepPlay = document.getElementById('btn-rep-play');
  const selRepSpeed = document.getElementById('sel-rep-speed');
  const elRepScrubber = document.getElementById('rep-scrubber');
  const elRepTimeLbl = document.getElementById('rep-time-lbl');

  function refreshReplayHighlightsUI() {
    const evts = replay.getTimelineEvents();
    if (!evts || evts.length === 0) {
      elHighlightsRow.innerHTML = `<span class="rep-hint">🔮 预判高光标签（跑出超车/躲炸弹/起火/进站后自动生成点击跳转）：暂无</span>`;
      return;
    }
    elHighlightsRow.innerHTML = `<span class="rep-hint">🔮 点选高光：</span>`;
    evts.forEach(ev => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'hl-chip';
      chip.style.borderColor = ev.color || '#38BDF8';
      chip.textContent = `${window.KISAStudio.formatClock(Math.max(0, ev.t))} ${ev.label}`;
      chip.addEventListener('click', () => {
        // Jump 1.8 seconds BEFORE the highlight so user watches the buildup & action!
        const range = replay.getDurationRange();
        replayState.currentRt = Math.max(range.minRt, ev.t - 1.8);
        director.lastClearedGateS = null;
        director.autoJunctionTimer = 0;
        director.autoSwitchCooldown = 0;
        director.prevFocusCarId = -1;
        if (ev.carId != null) {
          director.focusCarId = ev.carId;
          director.manualFocusId = null;
          director.mode = 'auto';
          syncModeButtons();
        }
        replay.restoreAtReplayTime(replayState.currentRt, 0);
        syncReplayScrubberUI();
      });
      elHighlightsRow.appendChild(chip);
    });
  }

  function syncReplayScrubberUI() {
    const range = replay.getDurationRange();
    elRepScrubber.min = String(range.minRt);
    elRepScrubber.max = String(Math.max(range.minRt + 0.1, range.maxRt));
    elRepScrubber.value = String(replayState.currentRt);
    const curDisp = replayState.currentRt < 0
      ? `倒计时 ${replayState.currentRt.toFixed(1)}s`
      : window.KISAStudio.formatClock(replayState.currentRt);
    elRepTimeLbl.textContent = `${curDisp} / ${window.KISAStudio.formatClock(Math.max(0, range.maxRt))}`;
    btnRepPlay.textContent = replayState.playing ? '⏸️ 暂停' : '▶️ 播放';
    if (elCurSegLbl) {
      const ov = findActiveDirectorOverride(replayState.currentRt);
      const pin = ov ? null : findLockedSegmentAt(replayState.currentRt);
      const iss = (ov || pin) ? null : (replay.getIssueMarkers ? replay.getIssueMarkers().find(m => m && replayState.currentRt >= m.startRt - 0.001 && replayState.currentRt <= m.endRt + 0.001) : null);
      const seg = ov ? null : findScheduledShot(replayState.currentRt);
      const seed = replay.getDirectorVariantSeed ? replay.getDirectorVariantSeed() : 0;
      if (director.manualFocusId != null && sim.cars[director.manualFocusId]) {
        const mc = sim.cars[director.manualFocusId];
        elCurSegLbl.textContent = `👀 临时看 #${mc.num} ${mc.driver.split(' ')[0]}（点【🎯 标问题/改时段】或按 1 恢复）`;
      } else if (ov) {
        const oc = sim.cars[ov.carId];
        const tag = ov.isFromIssue ? '🎯 已切车' : '📌 手动覆盖';
        elCurSegLbl.textContent = `${tag} ${fmtRt(ov.startRt)}~${fmtRt(ov.endRt)} · #${oc ? oc.num : ov.carId} ${CAM_LABELS[ov.cam] || ov.cam}`;
      } else if (iss) {
        const sc = seg && seg.carId >= 0 ? sim.cars[seg.carId] : null;
        elCurSegLbl.textContent = `🚩 已冻住 ${fmtRt(iss.startRt)}~${fmtRt(iss.endRt)} · 原镜 ${sc ? '#' + sc.num + ' ' : ''}${seg ? (CAM_LABELS[seg.cam] || seg.cam) : ''}`;
      } else if (seg) {
        const sc = seg.carId >= 0 ? sim.cars[seg.carId] : null;
        const prefix = pin ? '✅ 已固定' : (seed > 0 ? `🎲 抽卡第${seed}版` : '🔒 锁定');
        elCurSegLbl.textContent = `${prefix} ${fmtRt(seg.startRt)}~${fmtRt(seg.endRt)} · ${sc ? '#' + sc.num + ' ' : ''}${CAM_LABELS[seg.cam] || seg.cam}`;
      } else {
        elCurSegLbl.textContent = '🔒 全片导播已锁定';
      }
      if (btnRepRebake) {
        btnRepRebake.textContent = seed > 0 ? `🎲 抽卡重算 (第${seed}版)` : '🎲 抽卡重算';
      }
    }
  }

  function enterReplayMode(startRt) {
    if (replay.getFrameCount() < 2) {
      replay.captureStep();
    }
    const range = replay.getDurationRange();
    replayState.active = true;
    replayState.playing = true;
    replayState.currentRt = startRt != null ? Math.max(range.minRt, Math.min(range.maxRt, startRt)) : range.minRt;
    const testCarId = (isTestArena && sim.state.testExam && sim.state.testExam.carId != null) ? sim.state.testExam.carId : null;
    if (isTestArena) {
      director.mode = (director.mode && director.mode !== 'auto' && director.mode !== 'drive') ? director.mode : 'closeup';
      director.manualFocusId = testCarId;
      if (testCarId != null) director.focusCarId = testCarId;
    } else {
      director.mode = 'auto';
      director.manualFocusId = null;
      const sched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : [];
      if (!sched.length || Math.abs(range.maxRt - sched[sched.length - 1].endRt) > 0.5) {
        bakeReplayDirectorSchedule();
      }
    }
    syncModeButtons();
    refreshReplayHighlightsUI();
    refreshOverridesUI();
    pinMarkInRt = null;
    syncPinMarkBtn();
    issueMarkInRt = null;
    pendingIssueCarId = null;
    syncIssueMarkBtn();
    refreshIssueMarkersUI();
    replay.restoreAtReplayTime(replayState.currentRt, 0);
    syncReplayScrubberUI();
    document.body.classList.add('is-replay');
    elReplayBar.classList.add('open', 'is-compact');
    elReplayBar.classList.remove('minimized');
    if (btnRepMinimize) btnRepMinimize.textContent = '🎬 剪辑/导出 ▾';
  }

  function exitReplayMode() {
    if (!replayState.active) return;
    const range = replay.getDurationRange();
    replay.restoreAtReplayTime(range.maxRt, 0);
    replayState.active = false;
    document.body.classList.remove('is-replay');
    issueMarkInRt = null;
    pendingIssueCarId = null;
    pinMarkInRt = null;
    elTimingTower?.classList.remove('is-pick-ready');
    elReplayBar.classList.remove('open');
  }

  document.getElementById('btn-open-replay').addEventListener('click', () => {
    if (replayState.active) {
      exitReplayMode();
    } else {
      const range = replay.getDurationRange();
      const startAt = sim.state.racePhase === 'finished' ? range.minRt : Math.max(range.minRt, range.maxRt - 15.0);
      enterReplayMode(startAt);
    }
  });

  document.getElementById('btn-rep-exit').addEventListener('click', exitReplayMode);

  const btnRepMinimize = document.getElementById('btn-rep-minimize');
  btnRepMinimize?.addEventListener('click', () => {
    const compactNow = elReplayBar.classList.toggle('is-compact');
    btnRepMinimize.textContent = compactNow ? '🎬 剪辑/导出 ▾' : '🔼 收起剪辑工具';
  });

  btnRepPlay.addEventListener('click', () => {
    const range = replay.getDurationRange();
    if (!replayState.playing && replayState.currentRt >= range.maxRt - 0.1) {
      replayState.currentRt = range.minRt;
    }
    replayState.playing = !replayState.playing;
    syncReplayScrubberUI();
  });

  selRepSpeed.addEventListener('change', () => {
    replayState.speed = Number(selRepSpeed.value) || 1.0;
  });

  elRepScrubber.addEventListener('input', () => {
    replayState.currentRt = Number(elRepScrubber.value);
    director.lastClearedGateS = null;
    director.autoJunctionTimer = 0;
    director.calmOverviewTimer = 0;
    director.lastCalmOverviewSimT = -99;
    director.autoSwitchCooldown = 0;
    director.prevFocusCarId = -1;
    replay.restoreAtReplayTime(replayState.currentRt, 0);
    syncReplayScrubberUI();
  });

  // ---- Pinned Good Segments (freeze multi-cut runs) + Manual Overrides + Gacha Reroll ----
  let pinMarkInRt = null;
  const elOvList = document.getElementById('rep-override-list');
  const elCurSegLbl = document.getElementById('rep-cur-seg-lbl');
  const btnPinMark = document.getElementById('btn-pin-mark');
  const btnRepRebake = document.getElementById('btn-rep-rebake');
  const OV_CAM_KEYS = ['auto_car', 'tcam', 'closeup', 'trackside', 'broadcast', 'side', 'onboard', 'rear', 'front', 'junction', 'overview'];

  function syncPinMarkBtn() {
    if (!btnPinMark) return;
    if (pinMarkInRt == null) {
      btnPinMark.classList.remove('is-recording');
      btnPinMark.textContent = '✅ 固定片段 (P)';
    } else {
      btnPinMark.classList.add('is-recording');
      btnPinMark.textContent = `⏹️ 固定终点 ${fmtRt(pinMarkInRt)} (P)`;
    }
  }

  function extractShotsForRange(sched, a, b) {
    const out = [];
    for (let i = 0; i < sched.length; i++) {
      const s = sched[i];
      if (!s || s.endRt <= a + 0.001 || s.startRt >= b - 0.001) continue;
      const cs = +Math.max(a, s.startRt).toFixed(2);
      const ce = +Math.min(b, s.endRt).toFixed(2);
      if (ce - cs >= 0.02) {
        out.push({ ...s, startRt: cs, endRt: ce });
      }
    }
    if (!out.length) {
      const mid = findScheduledShot((a + b) * 0.5);
      if (mid) out.push({ ...mid, startRt: +a.toFixed(2), endRt: +b.toFixed(2) });
    }
    return out;
  }

  function addLockedSegmentRange(a, b) {
    if (!replay.getLockedSegments || !replay.setLockedSegments) return;
    let sched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : [];
    const rng = replay.getDurationRange();
    if (!sched.length || Math.abs(rng.maxRt - sched[sched.length - 1].endRt) > 0.5) {
      sched = bakeReplayDirectorSchedule();
    }
    const shots = extractShotsForRange(sched, a, b);
    if (!shots.length) return;

    // Trim any overlapping prior pinned zones cleanly around [a, b]
    const prevZones = replay.getLockedSegments();
    const nextZones = [];
    for (const z of prevZones) {
      if (!z) continue;
      if (z.endRt <= a + 0.02 || z.startRt >= b - 0.02) {
        nextZones.push(z);
      } else {
        if (z.startRt < a - 0.1) {
          const leftEnd = +a.toFixed(1);
          const leftShots = extractShotsForRange(z.shots || [], z.startRt, leftEnd);
          if (leftShots.length) nextZones.push({ startRt: z.startRt, endRt: leftEnd, shots: leftShots });
        }
        if (z.endRt > b + 0.1) {
          const rightStart = +b.toFixed(1);
          const rightShots = extractShotsForRange(z.shots || [], rightStart, z.endRt);
          if (rightShots.length) nextZones.push({ startRt: rightStart, endRt: z.endRt, shots: rightShots });
        }
      }
    }
    nextZones.push({ startRt: +a.toFixed(1), endRt: +b.toFixed(1), shots });
    nextZones.sort((x, y) => x.startRt - y.startRt);
    replay.setLockedSegments(nextZones);
    replay.setDirectorSchedule(mergeLockedIntoSchedule(sched, nextZones));
  }

  function togglePinMark() {
    if (!replay.getLockedSegments || replay.getFrameCount() < 2) return;
    const rng = replay.getDurationRange();
    const rt = clamp(replayState.currentRt, rng.minRt, rng.maxRt);
    if (pinMarkInRt == null) {
      pinMarkInRt = +rt.toFixed(1);
      syncPinMarkBtn();
      return;
    }
    const a = Math.min(pinMarkInRt, rt);
    const b = Math.min(rng.maxRt, Math.max(a + 0.5, Math.max(pinMarkInRt, rt)));
    addLockedSegmentRange(+a.toFixed(1), +b.toFixed(1));
    pinMarkInRt = null;
    syncPinMarkBtn();
    refreshOverridesUI();
    syncReplayScrubberUI();
  }

  btnPinMark?.addEventListener('click', togglePinMark);

  function refreshOverridesUI() {
    if (!elOvList || !replay.getDirectorOverrides) return;
    const lockedList = replay.getLockedSegments ? replay.getLockedSegments() : [];
    const list = replay.getDirectorOverrides();
    elOvList.innerHTML = '';
    if (!lockedList.length && !list.length) {
      const hint = document.createElement('span');
      hint.className = 'rep-hint';
      hint.style.opacity = '0.72';
      hint.textContent = '暂无固定或覆盖（可点【✅ 固定好片段】钉死某段，或抽卡重算）';
      elOvList.appendChild(hint);
      return;
    }

    lockedList.forEach((zone, zIdx) => {
      const chip = document.createElement('div');
      chip.className = 'ov-chip pin-chip';

      const badge = document.createElement('span');
      badge.className = 'pin-badge';
      const cutCount = Array.isArray(zone.shots) ? zone.shots.length : 1;
      badge.textContent = `✅ 固定 ${fmtRt(zone.startRt)}~${fmtRt(zone.endRt)} (${cutCount}刀)`;
      badge.title = '这一整段分镜已永久固定，点【🎲 抽卡重算未固定段】或导出视频时都不会改变';

      const btnPlay = document.createElement('button');
      btnPlay.type = 'button';
      btnPlay.className = 'ov-btn';
      btnPlay.textContent = '▶';
      btnPlay.title = '跳到这段已固定片段预览';
      btnPlay.addEventListener('click', () => {
        const rng = replay.getDurationRange();
        replayState.currentRt = clamp(zone.startRt, rng.minRt, rng.maxRt);
        replayState.playing = true;
        director.mode = 'auto';
        director.manualFocusId = null;
        syncModeButtons();
        replay.restoreAtReplayTime(replayState.currentRt, 0);
        syncReplayScrubberUI();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'ov-btn del';
      btnDel.textContent = '✕';
      btnDel.title = '解除这段固定（恢复参与后续抽卡重算）';
      btnDel.addEventListener('click', () => {
        lockedList.splice(zIdx, 1);
        bakeReplayDirectorSchedule();
        director.prevShotKind = '';
        director.prevFocusCarId = -1;
        replay.restoreAtReplayTime(replayState.currentRt, 0);
        refreshOverridesUI();
        syncReplayScrubberUI();
      });

      chip.append(badge, btnPlay, btnDel);
      elOvList.appendChild(chip);
    });
    list.forEach((ov, idx) => {
      const chip = document.createElement('div');
      chip.className = 'ov-chip';

      const inpS = document.createElement('input');
      inpS.className = 'ov-time';
      inpS.value = fmtRt(ov.startRt);
      inpS.title = '开始时间 (分:秒)';
      inpS.addEventListener('change', () => {
        const v = parseRt(inpS.value);
        if (v != null) ov.startRt = v;
        inpS.value = fmtRt(ov.startRt);
      });

      const dash = document.createElement('span');
      dash.textContent = '~';

      const inpE = document.createElement('input');
      inpE.className = 'ov-time';
      inpE.value = fmtRt(ov.endRt);
      inpE.title = '结束时间 (分:秒)';
      inpE.addEventListener('change', () => {
        const v = parseRt(inpE.value);
        if (v != null) ov.endRt = Math.max(ov.startRt + 0.5, v);
        inpE.value = fmtRt(ov.endRt);
      });

      const selC = document.createElement('select');
      selC.className = 'ov-sel';
      sim.cars.filter(c => !c.hiddenInTest).forEach(c => {
        const opt = document.createElement('option');
        opt.value = String(c.id);
        opt.textContent = `#${c.num} ${c.driver.split(' ')[0]}`;
        selC.appendChild(opt);
      });
      selC.value = String(ov.carId ?? 0);
      selC.addEventListener('change', () => { ov.carId = Number(selC.value); });

      const selK = document.createElement('select');
      selK.className = 'ov-sel';
      OV_CAM_KEYS.forEach(k => {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = CAM_LABELS[k] || k;
        selK.appendChild(opt);
      });
      selK.value = OV_CAM_KEYS.includes(ov.cam) ? ov.cam : 'tcam';
      selK.addEventListener('change', () => { ov.cam = selK.value; syncReplayScrubberUI(); });

      const btnPlay = document.createElement('button');
      btnPlay.type = 'button';
      btnPlay.className = 'ov-btn';
      btnPlay.textContent = '▶';
      btnPlay.title = '跳到该片段预览';
      btnPlay.addEventListener('click', () => {
        const rng = replay.getDurationRange();
        replayState.currentRt = clamp(ov.startRt, rng.minRt, rng.maxRt);
        replayState.playing = true;
        director.mode = 'auto';
        director.manualFocusId = null;
        syncModeButtons();
        replay.restoreAtReplayTime(replayState.currentRt, 0);
        syncReplayScrubberUI();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'ov-btn del';
      btnDel.textContent = '✕';
      btnDel.title = '删除这条镜头覆盖';
      btnDel.addEventListener('click', () => {
        list.splice(idx, 1);
        refreshOverridesUI();
        syncReplayScrubberUI();
      });

      chip.append(inpS, dash, inpE, selC, selK, btnPlay, btnDel);
      elOvList.appendChild(chip);
    });
  }

  btnRepRebake?.addEventListener('click', () => {
    if (replay.getFrameCount() < 2) return;
    const curSeed = replay.getDirectorVariantSeed ? replay.getDirectorVariantSeed() : 0;
    bakeReplayDirectorSchedule(curSeed + 1);
    director.mode = 'auto';
    director.manualFocusId = null;
    director.prevShotKind = '';
    director.prevFocusCarId = -1;
    syncModeButtons();
    replay.restoreAtReplayTime(replayState.currentRt, 0);
    syncReplayScrubberUI();
    refreshOverridesUI();
  });
  syncPinMarkBtn();
  refreshOverridesUI();

  // ---- Unified Issue Marker & Leaderboard Car-Switch Range (3-button workflow, frozen across rerolls!) ----
  let issueMarkInRt = null;
  let pendingIssueCarId = null;
  const elIssueList = document.getElementById('rep-issue-list');
  const elIssuePendingLbl = document.getElementById('rep-issue-pending-lbl');
  const btnIssueMark = document.getElementById('btn-issue-mark');
  const btnIssueReport = document.getElementById('btn-issue-report');
  const elIssueModalBackdrop = document.getElementById('issue-report-modal-backdrop');
  const elIssueReportText = document.getElementById('issue-report-text');
  const btnIssueCopy = document.getElementById('btn-issue-copy');
  const btnIssuePrint = document.getElementById('btn-issue-print');
  const btnIssueTxt = document.getElementById('btn-issue-txt');
  const btnIssueClear = document.getElementById('btn-issue-clear');
  const btnIssueClose = document.getElementById('btn-issue-close');

  function syncIssueMarkBtn() {
    if (!btnIssueMark) return;
    if (issueMarkInRt == null) {
      btnIssueMark.classList.remove('is-recording');
      btnIssueMark.textContent = '🎯 标问题/改时段 (K)';
      elTimingTower?.classList.remove('is-pick-ready');
      if (elIssuePendingLbl) elIssuePendingLbl.style.display = 'none';
    } else {
      btnIssueMark.classList.add('is-recording');
      btnIssueMark.textContent = '⏹️ 标终点 (K)';
      elTimingTower?.classList.add('is-pick-ready');
      if (elIssuePendingLbl) {
        elIssuePendingLbl.style.display = '';
        const pc = pendingIssueCarId != null ? sim.cars[pendingIssueCarId] : null;
        elIssuePendingLbl.textContent = pc
          ? `● 起点 ${fmtRt(issueMarkInRt)} · 已选 #${pc.num} ${pc.driver.split(' ')[0]}（点【⏹️ 标终点】即把这段切给它）`
          : `● 起点 ${fmtRt(issueMarkInRt)}（可点左排排名切车，或播到结尾点终点）`;
      }
    }
  }

  function handleReplayTowerCarClick(cid) {
    if (!sim.cars[cid]) return;
    if (issueMarkInRt != null) {
      pendingIssueCarId = cid;
      director.mode = 'auto';
      director.manualFocusId = cid;
      director.focusCarId = cid;
      director.prevFocusCarId = -1;
      syncModeButtons();
      syncIssueMarkBtn();
      syncReplayScrubberUI();
      return;
    }
    const list = replay.getIssueMarkers ? replay.getIssueMarkers() : [];
    const activeMk = list.find(m => m && replayState.currentRt >= m.startRt - 0.001 && replayState.currentRt <= m.endRt + 0.001);
    if (activeMk) {
      activeMk.carId = cid;
      if (!activeMk.cam || !OV_CAM_KEYS.includes(activeMk.cam)) activeMk.cam = 'auto_car';
      director.mode = 'auto';
      director.manualFocusId = null;
      director.prevFocusCarId = -1;
      director.prevShotKind = '';
      syncModeButtons();
      refreshIssueMarkersUI();
      syncReplayScrubberUI();
      return;
    }
    director.manualFocusId = cid;
    director.focusCarId = cid;
    director.prevFocusCarId = -1;
    syncReplayScrubberUI();
  }

  function refreshIssueMarkersUI() {
    if (!elIssueList || !replay.getIssueMarkers) return;
    const list = replay.getIssueMarkers();
    elIssueList.innerHTML = '';
    if (!list.length) {
      const hint = document.createElement('span');
      hint.className = 'rep-hint';
      hint.style.opacity = '0.72';
      hint.textContent = '点【🎯 标问题/改时段】记起止后：可点左侧排名直接把这段切给后排车，或导出问题单发给AI';
      elIssueList.appendChild(hint);
      return;
    }
    list.forEach((mk, idx) => {
      const chip = document.createElement('div');
      const isCut = mk.carId != null && mk.carId >= 0;
      chip.className = `ov-chip issue-chip${isCut ? ' is-cut' : ''}`;

      const inpS = document.createElement('input');
      inpS.className = 'ov-time';
      inpS.value = fmtRt(mk.startRt);
      inpS.title = '开始时间 (分:秒)';
      inpS.addEventListener('change', () => {
        const v = parseRt(inpS.value);
        if (v != null) mk.startRt = +v.toFixed(1);
        inpS.value = fmtRt(mk.startRt);
        syncReplayScrubberUI();
      });

      const dash = document.createElement('span');
      dash.textContent = '~';

      const inpE = document.createElement('input');
      inpE.className = 'ov-time';
      inpE.value = fmtRt(mk.endRt);
      inpE.title = '结束时间 (分:秒)';
      inpE.addEventListener('change', () => {
        const v = parseRt(inpE.value);
        if (v != null) mk.endRt = +Math.max(mk.startRt + 0.5, v).toFixed(1);
        inpE.value = fmtRt(mk.endRt);
        syncReplayScrubberUI();
      });

      const selC = document.createElement('select');
      selC.className = 'ov-sel';
      selC.title = '保持原导播作为问题工单，或直接指定切给哪辆车';
      const optOrig = document.createElement('option');
      optOrig.value = 'orig';
      optOrig.textContent = '🚩 原镜待改(问题单)';
      selC.appendChild(optOrig);
      sim.cars.filter(c => !c.hiddenInTest).forEach(c => {
        const opt = document.createElement('option');
        opt.value = String(c.id);
        opt.textContent = `#${c.num} ${c.driver.split(' ')[0]}`;
        selC.appendChild(opt);
      });
      selC.value = isCut ? String(mk.carId) : 'orig';

      const selK = document.createElement('select');
      selK.className = 'ov-sel';
      selK.style.display = isCut ? '' : 'none';
      OV_CAM_KEYS.forEach(k => {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = CAM_LABELS[k] || k;
        selK.appendChild(opt);
      });
      selK.value = OV_CAM_KEYS.includes(mk.cam) ? mk.cam : 'auto_car';
      selK.addEventListener('change', () => {
        mk.cam = selK.value;
        director.prevShotKind = '';
        syncReplayScrubberUI();
      });

      selC.addEventListener('change', () => {
        if (selC.value === 'orig') {
          mk.carId = null;
        } else {
          mk.carId = Number(selC.value);
          if (!mk.cam || !OV_CAM_KEYS.includes(mk.cam)) mk.cam = 'auto_car';
        }
        director.manualFocusId = null;
        director.prevFocusCarId = -1;
        director.prevShotKind = '';
        refreshIssueMarkersUI();
        syncReplayScrubberUI();
      });

      const inpNote = document.createElement('input');
      inpNote.className = 'issue-note';
      inpNote.placeholder = isCut ? '备注(可选)' : `问题${idx + 1}备注(可选)`;
      inpNote.value = mk.note || '';
      inpNote.addEventListener('input', () => { mk.note = inpNote.value; });

      const btnPlay = document.createElement('button');
      btnPlay.type = 'button';
      btnPlay.className = 'ov-btn';
      btnPlay.textContent = '▶';
      btnPlay.title = '跳到这段开头播放';
      btnPlay.addEventListener('click', () => {
        const rng = replay.getDurationRange();
        replayState.currentRt = clamp(mk.startRt, rng.minRt, rng.maxRt);
        replayState.playing = true;
        director.mode = 'auto';
        director.manualFocusId = null;
        syncModeButtons();
        replay.restoreAtReplayTime(replayState.currentRt, 0);
        syncReplayScrubberUI();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'ov-btn del';
      btnDel.textContent = '✕';
      btnDel.title = '删除（并解除该段抽卡冻结）';
      btnDel.addEventListener('click', () => {
        list.splice(idx, 1);
        bakeReplayDirectorSchedule();
        director.prevShotKind = '';
        director.prevFocusCarId = -1;
        replay.restoreAtReplayTime(replayState.currentRt, 0);
        refreshIssueMarkersUI();
        syncReplayScrubberUI();
      });

      chip.append(inpS, dash, inpE, selC, selK, inpNote, btnPlay, btnDel);
      elIssueList.appendChild(chip);
    });
  }

  function toggleIssueMark() {
    if (!replay.getIssueMarkers || replay.getFrameCount() < 2) return;
    const rng = replay.getDurationRange();
    const rt = clamp(replayState.currentRt, rng.minRt, rng.maxRt);
    if (issueMarkInRt == null) {
      issueMarkInRt = +rt.toFixed(1);
      pendingIssueCarId = director.manualFocusId != null ? director.manualFocusId : null;
      syncIssueMarkBtn();
      return;
    }
    const a = Math.min(issueMarkInRt, rt);
    const b = Math.min(rng.maxRt, Math.max(a + 0.5, Math.max(issueMarkInRt, rt)));
    let curSched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : [];
    if (!curSched.length || Math.abs(rng.maxRt - curSched[curSched.length - 1].endRt) > 0.5) {
      curSched = bakeReplayDirectorSchedule();
    }
    const frozenShots = extractShotsForRange(curSched, a, b);
    const list = replay.getIssueMarkers();
    list.push({
      startRt: +a.toFixed(1),
      endRt: +b.toFixed(1),
      carId: pendingIssueCarId != null ? pendingIssueCarId : null,
      cam: pendingIssueCarId != null ? 'auto_car' : null,
      frozenShots,
      note: ''
    });
    list.sort((x, y) => x.startRt - y.startRt);
    const locked = replay.getLockedSegments ? replay.getLockedSegments() : [];
    const issueFrozen = list.filter(m => m && Array.isArray(m.frozenShots) && m.frozenShots.length);
    replay.setDirectorSchedule(mergeLockedIntoSchedule(curSched, [...issueFrozen, ...locked]));

    issueMarkInRt = null;
    pendingIssueCarId = null;
    director.mode = 'auto';
    director.manualFocusId = null;
    director.prevFocusCarId = -1;
    director.prevShotKind = '';
    syncModeButtons();
    syncIssueMarkBtn();
    refreshIssueMarkersUI();
    syncReplayScrubberUI();
  }

  function snapshotRaceBriefAt(rt) {
    replay.restoreAtReplayTime(rt, 0);
    const active = sim.cars
      .filter(c => !c.hiddenInTest && !c.isPaceDrone && !c.isSpectatorCar)
      .sort((a, b) => a.rank - b.rank);
    const top4 = active.slice(0, 4)
      .map(c => `P${c.rank}#${c.num}(${c.team?.short || ''},${c.finished ? '🏁完赛' : 'L' + c.lap},+${(c.gapToLeader || 0).toFixed(1)}s)`)
      .join(' ');
    const moving = active.filter(c => !c.finished && c.pitState === 'none');
    let tightest = null;
    for (let i = 0; i < moving.length - 1; i++) {
      const g = (moving[i + 1].gapToLeader || 0) - (moving[i].gapToLeader || 0);
      if (g >= 0 && (!tightest || g < tightest.g)) {
        tightest = { g, a: moving[i], b: moving[i + 1] };
      }
    }
    const slowNums = active
      .filter(c => !c.finished && c.pitState === 'none' && (c.speed * 3.6) < 35)
      .map(c => `#${c.num}(${Math.round(c.speed * 3.6)}km/h)`);
    const duelStr = tightest
      ? `最近缠斗:P${tightest.a.rank}#${tightest.a.num}vsP${tightest.b.rank}#${tightest.b.num}(${tightest.g.toFixed(2)}s)`
      : '无缠斗';
    const slowStr = slowNums.length ? ` | 低速/卡住:${slowNums.join(',')}` : '';
    const hazStr = ` | 炸弹:${(sim.hazards || []).length} 道具:${(sim.items || []).length}`;
    return `${top4} | ${duelStr}${slowStr}${hazStr}`;
  }

  function buildIssueReportText() {
    const rng = replay.getDurationRange();
    const savedRt = replayState.currentRt;
    const savedPlaying = replayState.playing;
    const sched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : [];
    if (!sched.length || Math.abs(rng.maxRt - sched[sched.length - 1].endRt) > 0.5) {
      bakeReplayDirectorSchedule();
    }
    const markers = replay.getIssueMarkers ? replay.getIssueMarkers() : [];
    const hls = replay.getTimelineEvents ? replay.getTimelineEvents() : [];

    const lines = [
      '================ AI 无限竞技场 · 回放问题时段反馈单 ================',
      `生成时间: ${new Date().toLocaleString()} | 回放总范围: ${fmtRt(rng.minRt)} ~ ${fmtRt(rng.maxRt)} | 共 ${markers.length} 段问题`,
      ''
    ];

    markers.forEach((mk, idx) => {
      const sRt = clamp(mk.startRt, rng.minRt, rng.maxRt);
      const eRt = clamp(Math.max(sRt + 0.5, mk.endRt), rng.minRt, rng.maxRt);
      const mc = (mk.carId != null && mk.carId >= 0) ? sim.cars[mk.carId] : null;
      const cutTag = mc ? ` [已手切给 #${mc.num} ${mc.driver.split(' ')[0]} · ${CAM_LABELS[mk.cam || 'auto_car'] || mk.cam}]` : '';
      lines.push(`【问题 #${idx + 1}】 ${fmtRt(sRt)} ~ ${fmtRt(eRt)}  (时长 ${(eRt - sRt).toFixed(1)}s | rt=${sRt.toFixed(1)}s~${eRt.toFixed(1)}s)${cutTag}`);
      lines.push(`  用户说明: ${mk.note && mk.note.trim() ? mk.note.trim() : '（未填写备注，请结合下面镜头与战况定位问题）'}`);

      // Collect original frozen auto-director shots (unaffected by rerolls) + active cut
      const runs = [];
      const frozenSrc = Array.isArray(mk.frozenShots) && mk.frozenShots.length ? mk.frozenShots : null;
      for (let t = sRt; t <= eRt + 0.001; t += 0.4) {
        const ct = Math.min(eRt, t);
        const fs = frozenSrc ? (frozenSrc.find(s => ct >= s.startRt - 0.01 && ct <= s.endRt + 0.01) || frozenSrc[0]) : null;
        const sg = fs || findScheduledShot(ct);
        const cam = sg ? sg.cam : (director.currentShot || 'broadcast');
        const carId = sg ? sg.carId : (director.focusCarId ?? 0);
        const src = frozenSrc ? '已冻原导播' : '锁定导播';
        const prev = runs[runs.length - 1];
        if (prev && prev.cam === cam && prev.carId === carId && prev.src === src) {
          prev.end = ct;
        } else {
          runs.push({ start: ct, end: ct, cam, carId, src });
        }
      }
      lines.push('  这段时间导播实际镜头:');
      runs.forEach((r, rIdx) => {
        const mid = (r.start + r.end) * 0.5;
        replay.restoreAtReplayTime(mid, 0);
        const fc = r.carId >= 0 ? sim.cars[r.carId] : null;
        const carInfo = fc
          ? `#${fc.num} ${fc.driver} [${fc.team?.short || ''}, P${fc.rank}/${fc.finished ? '🏁完赛' : 'L' + fc.lap}, +${(fc.gapToLeader || 0).toFixed(1)}s, ${Math.round((fc.speed || 0) * 3.6)}km/h]`
          : '全局视角';
        const dur = Math.max(0.4, r.end - r.start).toFixed(1);
        lines.push(`    ${rIdx + 1}. ${fmtRt(r.start)}~${fmtRt(r.end)} (${dur}s) | ${CAM_LABELS[r.cam] || r.cam} (${r.cam}) | ${carInfo} [${r.src}]`);
      });

      const nearHls = hls.filter(ev => ev.t >= sRt - 1.5 && ev.t <= eRt + 1.5);
      if (nearHls.length) {
        lines.push('  时段内系统高光事件: ' + nearHls.map(ev => `${fmtRt(ev.t)} ${ev.label}`).join('；'));
      }

      lines.push(`  起点车况 (${fmtRt(sRt)}): ${snapshotRaceBriefAt(sRt)}`);
      if (eRt - sRt >= 4.0) {
        const midRt = (sRt + eRt) * 0.5;
        lines.push(`  中段车况 (${fmtRt(midRt)}): ${snapshotRaceBriefAt(midRt)}`);
      }
      lines.push(`  终点车况 (${fmtRt(eRt)}): ${snapshotRaceBriefAt(eRt)}`);
      lines.push('');
    });

    lines.push('请把以上反馈单直接粘贴发给 AI，并补充一句你希望这些段落怎么调整。');
    lines.push('====================================================================');

    replayState.currentRt = savedRt;
    replayState.playing = savedPlaying;
    replay.restoreAtReplayTime(savedRt, 0);
    return lines.join('\n');
  }

  btnIssueMark?.addEventListener('click', toggleIssueMark);

  btnIssueReport?.addEventListener('click', () => {
    if (issueMarkInRt != null) toggleIssueMark();
    const list = replay.getIssueMarkers ? replay.getIssueMarkers() : [];
    if (!list.length) {
      alert('还没有标出问题时段：\n先在有问题的画面点一次【🚩 标问题起点 (K)】，走到正常画面后再点一次【⏹️ 标问题终点 (K)】，然后再点生成问题单！');
      return;
    }
    replayState.playing = false;
    syncReplayScrubberUI();
    if (elIssueReportText) elIssueReportText.value = buildIssueReportText();
    elIssueModalBackdrop?.classList.add('open');
  });

  btnIssueCopy?.addEventListener('click', async () => {
    const txt = elIssueReportText?.value || '';
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
    } catch (e) {
      elIssueReportText?.focus();
      elIssueReportText?.select();
      try { document.execCommand('copy'); } catch (_) {}
    }
    const orig = btnIssueCopy.textContent;
    btnIssueCopy.textContent = '✅ 已复制，去聊天框 Ctrl+V 发给 AI！';
    setTimeout(() => { btnIssueCopy.textContent = orig; }, 2200);
  });

  btnIssuePrint?.addEventListener('click', () => window.print());

  btnIssueTxt?.addEventListener('click', () => {
    const txt = elIssueReportText?.value || '';
    if (!txt) return;
    const tsTag = new Date().toISOString().slice(11, 19).replace(/:/g, '');
    downloadText(`AI无限竞技场_问题时段反馈单_${tsTag}.txt`, txt, 'text/plain;charset=utf-8');
  });

  btnIssueClear?.addEventListener('click', () => {
    if (replay.setIssueMarkers) replay.setIssueMarkers([]);
    issueMarkInRt = null;
    pendingIssueCarId = null;
    bakeReplayDirectorSchedule();
    director.prevShotKind = '';
    director.prevFocusCarId = -1;
    replay.restoreAtReplayTime(replayState.currentRt, 0);
    syncIssueMarkBtn();
    refreshIssueMarkersUI();
    syncReplayScrubberUI();
    elIssueModalBackdrop?.classList.remove('open');
  });

  btnIssueClose?.addEventListener('click', () => elIssueModalBackdrop?.classList.remove('open'));
  elIssueModalBackdrop?.addEventListener('click', e => {
    if (e.target === elIssueModalBackdrop) elIssueModalBackdrop.classList.remove('open');
  });

  syncIssueMarkBtn();
  refreshIssueMarkersUI();

  // Save / Load Replay .json File!
  document.getElementById('btn-rep-save').addEventListener('click', () => {
    const jsonStr = replay.exportJsonString();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const ex = isTestArena && sim.state.testExam ? sim.state.testExam : null;
    const tag = ex
      ? `科目三_${(sim.teams[ex.teamIdx]?.name || '').replace(/\s+/g, '')}_第${ex.attemptNum || 1}测${ex.result ? `_${ex.result.grade}级${ex.result.totalScore}分` : ''}`
      : '五圈正赛_完整回放数据';
    a.download = `AI无限竞技场_${tag}_${ts}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  });

  const batchExportState = { active: false, aborted: false, items: [], idx: 0, total: 0, label: '' };

  function loadReplayTextIntoStudio(rawText) {
    displayedResultRef = null;
    elScorecard?.classList.remove('open');
    const range = replay.importJsonString(String(rawText));
    enterReplayMode(range.minRt);
    if (range.focusCarId != null) {
      director.focusCarId = range.focusCarId;
      director.manualFocusId = range.focusCarId;
    }
    return range;
  }

  const inpRepFile = document.getElementById('inp-rep-file');
  document.getElementById('btn-rep-load').addEventListener('click', () => inpRepFile.click());
  inpRepFile.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        loadReplayTextIntoStudio(reader.result);
      } catch (err) {
        alert('读取回放文件失败：' + err.message);
      }
    };
    reader.readAsText(file);
    inpRepFile.value = '';
  });

  const inpRepBatch = document.getElementById('inp-rep-batch');
  document.getElementById('btn-rep-batch-export')?.addEventListener('click', () => {
    if (exportState.active || batchExportState.active) return;
    inpRepBatch?.click();
  });

  function runNextBatchExportItem() {
    if (!batchExportState.active || batchExportState.aborted) return;
    const item = batchExportState.items[batchExportState.idx];
    if (!item) {
      batchExportState.active = false;
      return;
    }
    batchExportState.label = item.label;
    try {
      loadReplayTextIntoStudio(item.text);
      if (elExportScope) {
        elExportScope.value = 'full';
        syncExportRangeUI();
      }
      if (isTestArena) {
        if (elExportCam && elExportCam.value === 'auto') elExportCam.value = 'closeup';
        refreshExportCarOptions();
        const testCid = (sim.state.testExam && sim.state.testExam.carId != null) ? sim.state.testExam.carId : null;
        if (elExportCar && testCid != null) elExportCar.value = String(testCid);
      } else {
        if (elExportCam) elExportCam.value = 'auto';
        if (elExportCar) elExportCar.value = 'auto';
      }
      startVideoExport({ isBatch: true, filePrefix: `${item.prefix}_` });
    } catch (err) {
      batchExportState.active = false;
      alert(`批量导出第 ${batchExportState.idx + 1}/${batchExportState.total} 场（${item.name}）失败：${err.message}`);
    }
  }

  inpRepBatch?.addEventListener('change', async e => {
    const files = [...(e.target.files || [])].sort((a, b) =>
      a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' })
    );
    inpRepBatch.value = '';
    if (!files.length) return;

    const parsed = [];
    for (const f of files) {
      try {
        const text = await f.text();
        const meta = JSON.parse(text);
        if (!meta || !Array.isArray(meta.frames) || !meta.frames.length) continue;
        const rawArena = meta.arena || 'gp';
        if (rawArena !== (isTestArena ? 'test' : 'gp')) {
          const needTest = rawArena === 'test';
          const goSwitch = confirm(
            needTest
              ? `文件「${f.name}」是【科目三测试场】回放，需要先切换到测试赛道页面再批量导出。\n是否现在一键切过去？（切过去后直接点下方『📦 批量导MP4』全选文件即可）`
              : `文件「${f.name}」是【五圈正赛】回放，需要先切回正赛页面再批量导出。\n是否现在一键切回去？`
          );
          if (goSwitch) {
            savePersistedTeams();
            const targetUrl = new URL(window.location.href);
            if (needTest) targetUrl.searchParams.set('arena', 'test');
            else targetUrl.searchParams.delete('arena');
            targetUrl.searchParams.set('openReplay', '1');
            window.location.href = targetUrl.toString();
          }
          return;
        }
        const tmObj = meta.testMeta && (meta.testMeta.teamIdx != null ? meta.testMeta : meta.testMeta.testExam);
        const tmName = tmObj && sim.teams[tmObj.teamIdx] ? sim.teams[tmObj.teamIdx].name.replace(/\s+/g, '') : '';
        const prefix = tmObj
          ? `科目三_${tmName}_第${tmObj.attemptNum || 1}测${tmObj.result ? `_${tmObj.result.grade}级${tmObj.result.totalScore}分` : ''}`
          : f.name.replace(/\.json$/i, '').replace(/[^\u4e00-\u9fa5A-Za-z0-9_-]+/g, '_').slice(0, 42);
        parsed.push({ name: f.name, text, prefix, label: tmName ? `${tmName} 第${tmObj.attemptNum || 1}测` : f.name });
      } catch (err) {
        alert(`读取「${f.name}」失败：${err.message}`);
        return;
      }
    }
    if (!parsed.length) {
      alert('没有找到有效的回放 .json 文件！');
      return;
    }
    batchExportState.active = true;
    batchExportState.aborted = false;
    batchExportState.items = parsed;
    batchExportState.idx = 0;
    batchExportState.total = parsed.length;
    runNextBatchExportItem();
  });

  // 4. Native 1920x1080 60FPS Video Renderer & Exporter (Broadcast HUD without buttons OR Pure Clean Feed!)
  const elExportPill = document.getElementById('export-progress-pill');
  const elExportText = document.getElementById('export-progress-text');

  // ---- Multi-camera export options: time range, locked camera, followed car ----
  const elExportScope = document.getElementById('sel-export-scope');
  const elExportRangeBox = document.getElementById('export-range-box');
  const elExportStart = document.getElementById('inp-export-start');
  const elExportEnd = document.getElementById('inp-export-end');
  const elExportCam = document.getElementById('sel-export-cam');
  const elExportCar = document.getElementById('sel-export-car');
  const elExportRes = document.getElementById('sel-export-res');
  const elExportDir = document.getElementById('sel-export-dir');
  if (elExportDir) {
    if (!isTestArena) elExportDir.value = 'd';
    elExportRes?.addEventListener('change', () => {
      if (elExportRes.value === '1440p' || elExportRes.value === '2160p') {
        elExportDir.value = 'd';
      }
    });
  }

  function fmtRt(sec) {
    const neg = sec < 0;
    const a = Math.abs(sec);
    const m = Math.floor(a / 60);
    const s = a - m * 60;
    return `${neg ? '-' : ''}${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }
  // "mm:ss.s", "ss.s" or "-3.6" -> seconds (null when unreadable)
  function parseRt(txt) {
    const t = String(txt || '').trim().replace('：', ':');
    if (!t) return null;
    const neg = t.startsWith('-');
    const parts = t.replace('-', '').split(':').map(Number);
    if (parts.some(n => Number.isNaN(n))) return null;
    const v = parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
    return neg ? -v : v;
  }
  function refreshExportCarOptions() {
    if (!elExportCar) return;
    const keep = elExportCar.value;
    elExportCar.innerHTML = '<option value="auto">🏎️ 跟拍：导播自动选</option>' +
      sim.cars.map(c => `<option value="${c.id}">🏎️ 跟拍：#${c.num} ${c.driver.split(' ')[0]}（${c.team.name.replace(' 车队', '')}）</option>`).join('');
    elExportCar.value = [...elExportCar.options].some(o => o.value === keep) ? keep : 'auto';
  }
  function syncExportRangeUI() {
    if (!elExportScope || !elExportRangeBox) return;
    const isRange = elExportScope.value === 'range';
    elExportRangeBox.style.display = isRange ? 'inline' : 'none';
    if (isRange && elExportStart && !elExportStart.dataset.touched) {
      elExportStart.value = fmtRt(replayState.currentRt || 0);
      elExportEnd.value = fmtRt((replayState.currentRt || 0) + 30);
    }
  }
  elExportScope?.addEventListener('change', syncExportRangeUI);
  elExportStart?.addEventListener('input', () => { elExportStart.dataset.touched = '1'; });
  elExportEnd?.addEventListener('input', () => { elExportStart.dataset.touched = '1'; });
  elExportCar?.addEventListener('focus', refreshExportCarOptions);
  if (isTestArena && elExportCam) elExportCam.value = 'closeup';
  refreshExportCarOptions();

  function stopAndSaveVideoExport(manualAbort = false) {
    if (manualAbort && batchExportState.active) {
      batchExportState.aborted = true;
      batchExportState.active = false;
    }
    if (!exportState.active) return;
    if (exportState.offline) {
      exportState.finishEarly = true;
      exportState.active = false;
      return;
    }
    exportState.active = false;
    director._overrideDisabledInExport = false;
    if (exportState.savedDirector) {
      director.mode = exportState.savedDirector.mode;
      director.manualFocusId = exportState.savedDirector.manualFocusId;
      exportState.savedDirector = null;
      syncModeButtons();
    }
    document.body.classList.remove('is-exporting');
    elExportPill.classList.remove('open');
    if (exportState.recorder && exportState.recorder.state !== 'inactive') {
      exportState.recorder.stop();
    }
  }

  function buildShotLogEntry(vidSec, raceRt, camState) {
    const fc = sim.cars[camState.focusCarId] || sim.cars[0];
    const active = sim.cars.filter(c => !c.hiddenInTest).sort((a, b) => a.rank - b.rank);
    const p1 = active[0], p2 = active[1];
    const p1Gap = (p1 && p2) ? +Math.max(0, (p2.gapToLeader || 0) - (p1.gapToLeader || 0)).toFixed(2) : null;
    return {
      vidSec: +vidSec.toFixed(2),
      vidTime: fmtRt(vidSec),
      raceRt: +raceRt.toFixed(2),
      shot: camState.shot,
      camLabel: CAM_LABELS[camState.shot] || camState.shot,
      focusCar: fc ? {
        num: fc.num,
        driver: fc.driver,
        team: fc.team?.short || '',
        rank: fc.rank,
        lap: fc.lap,
        kmh: Math.round((fc.speed || 0) * 3.6),
        tire: fc.tireCompound,
        tirePct: Math.round(fc.tireHealth ?? 100),
        hpPct: Math.round(fc.carHealth ?? 100),
        pit: fc.pitState,
        onFire: !!fc.onFire,
        nitro: (fc.nitroTimer || 0) > 0
      } : null,
      weather: sim.state.weather,
      p1Gap,
      top4: active.slice(0, 4).map(c => ({
        pos: c.rank, num: c.num, team: c.team?.short || '', gap: +(c.gapToLeader || 0).toFixed(1),
        pit: c.pitState !== 'none' ? c.pitState : null, fin: !!c.finished
      }))
    };
  }

  document.getElementById('btn-export-shotlog')?.addEventListener('click', () => {
    if (replay.getFrameCount() < 5) {
      alert('当前回放帧数太少，请先跑完一场或读取回放文件后再导出镜头单！');
      return;
    }
    const rng = replay.getDurationRange();
    const savedRt = replayState.currentRt;
    const savedPlaying = replayState.playing;
    const savedMode = director.mode;
    const savedManual = director.manualFocusId;

    const sched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : [];
    if (!sched.length || Math.abs(rng.maxRt - sched[sched.length - 1].endRt) > 0.5) {
      bakeReplayDirectorSchedule();
    }

    replayState.playing = false;
    if (isTestArena) {
      const testCid = (sim.state.testExam && sim.state.testExam.carId != null) ? sim.state.testExam.carId : 0;
      const rawC = elExportCam ? elExportCam.value : 'closeup';
      director.mode = rawC === 'auto' ? 'closeup' : rawC;
      director.manualFocusId = (elExportCar && elExportCar.value !== 'auto') ? Number(elExportCar.value) : testCid;
      director.focusCarId = director.manualFocusId;
    } else {
      director.mode = 'auto';
      director.manualFocusId = null;
    }
    director.prevFocusCarId = -1;
    director.lastClearedGateS = null;
    director.autoJunctionTimer = 0;
    director.calmOverviewTimer = 0;
    director.lastCalmOverviewSimT = -99;
    director.autoSwitchCooldown = 0;

    const shotLog = [];
    let lastSig = '', lastRt = -999;
    const step = 0.2;
    for (let rt = rng.minRt; rt <= rng.maxRt + 0.001; rt += step) {
      const clampedRt = Math.min(rng.maxRt, rt);
      replayState.currentRt = clampedRt;
      replay.restoreAtReplayTime(clampedRt, step);
      const cs = updateDirectorCamera(step);
      const sig = `${cs.shot}|${cs.focusCarId}`;
      if (sig !== lastSig || (clampedRt - lastRt) >= 5.0) {
        shotLog.push(buildShotLogEntry(clampedRt - rng.minRt, clampedRt, cs));
        lastSig = sig;
        lastRt = clampedRt;
      }
    }

    replayState.currentRt = savedRt;
    replayState.playing = savedPlaying;
    director.mode = savedMode;
    director.manualFocusId = savedManual;
    director.prevFocusCarId = -1;
    replay.restoreAtReplayTime(savedRt, 0);

    const payload = {
      generatedAt: new Date().toISOString(),
      durationSec: +(rng.maxRt - rng.minRt).toFixed(2),
      highlights: replay.getTimelineEvents(),
      overrides: replay.getDirectorOverrides ? replay.getDirectorOverrides() : [],
      shots: shotLog
    };
    downloadText(`AI无限竞技场_导播镜头与战况单_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.json`, JSON.stringify(payload, null, 1), 'application/json');
  });

  document.getElementById('btn-export-stop').addEventListener('click', () => stopAndSaveVideoExport(true));

  async function pickWebCodecsH264Config(w, h, fps, bitrate) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
    const codecs = h > 1080
      ? ['avc1.640034', 'avc1.640033', 'avc1.4D4033', 'avc1.42E033']
      : ['avc1.64002A', 'avc1.4D402A', 'avc1.42E02A', 'avc1.640028'];
    for (const hw of ['prefer-hardware', 'no-preference']) {
      for (const codec of codecs) {
        const cfg = {
          codec,
          width: w,
          height: h,
          bitrate,
          framerate: fps,
          bitrateMode: 'variable',
          latencyMode: 'quality',
          hardwareAcceleration: hw,
          avc: { format: 'annexb' }
        };
        try {
          const sup = await VideoEncoder.isConfigSupported(cfg);
          if (sup && sup.supported) return sup.config || cfg;
        } catch (e) {}
      }
    }
    return null;
  }

  function showExportToast(msg, durationMs = 10000) {
    let el = document.getElementById('kisa-export-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kisa-export-toast';
      el.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:9999;max-width:520px;padding:10px 14px;border-radius:10px;background:rgba(15,23,42,0.94);border:1px solid rgba(56,189,248,0.45);color:#E2E8F0;font:600 13px/1.45 "Microsoft YaHei",system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,0.45);pointer-events:auto;word-break:break-all;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => { el.style.display = 'none'; }, durationMs);
  }

  async function runOfflineExportSession({ resCfg, includeHud, startRt, endRt, fps, modeTag, fileTag }) {
    const expW = resCfg.w, expH = resCfg.h;
    const stepRt = (1 / fps) * (replayState.speed || 1);
    const totalFrames = Math.max(1, Math.ceil((endRt - startRt) / stepRt) + 1);
    const ectx = exportState.ctx;
    const uiScale = expW / 1920;

    const tsTag = new Date().toISOString().slice(11, 19).replace(/:/g, '');
    const mp4Name = `AI无限竞技场_${modeTag}_${fileTag}_${fps}FPS_${tsTag}.mp4`;
    const logName = `AI无限竞技场_${modeTag}_${fileTag}_${fps}FPS_${tsTag}_镜头战况日志.json`;
    const exportDirVal = (document.getElementById('sel-export-dir')?.value === 'd') ? 'd' : 'e';
    const dirQs = `&dir=${encodeURIComponent(exportDirVal)}`;
    const targetFolderLabel = exportDirVal === 'd' ? 'D:\\KISA_exports\\' : 'E:\\KISA_racing\\exports\\';
    const canvasToFrame = cv => new Promise(resolve => cv.toBlob(resolve, 'image/jpeg', 0.97));
    async function postWithRetry(url, init, attempts = 3) {
      let lastErr = null;
      for (let att = 0; att < attempts; att++) {
        try {
          const res = await fetch(url, init);
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || `HTTP ${res.status}`);
          }
          return res;
        } catch (err) {
          lastErr = err;
          if (att + 1 < attempts) await new Promise(r => setTimeout(r, 150 * (att + 1)));
        }
      }
      throw lastErr || new Error('请求失败');
    }
    async function saveShotLog() {
      if (!Array.isArray(exportState.shotLog) || exportState.shotLog.length === 0) return;
      const jsonStr = JSON.stringify({
        generatedAt: new Date().toISOString(),
        startRt: +startRt.toFixed(2),
        endRt: +endRt.toFixed(2),
        fps,
        width: expW,
        height: expH,
        highlights: replay.getTimelineEvents(),
        shots: exportState.shotLog
      }, null, 1);
      try {
        await fetch(`/api/export/save_json?name=${encodeURIComponent(logName)}${dirQs}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: jsonStr
        });
      } catch (_) {
        downloadText(logName, jsonStr, 'application/json');
      }
    }

    let sid = null;
    try {
      // Fast Path 1: GPU-native WebCodecs VideoEncoder -> streaming Annex-B chunks -> 1-shot FFmpeg MP4 remux
      const wcCfg = await pickWebCodecsH264Config(expW, expH, fps, resCfg.bps || 36000000);
      if (wcCfg) {
        let encoder = null;
        let muxSid = null;
        let muxDone = false;
        try {
          const startMuxRes = await fetch(`/api/export/mux_h264_start?fps=${fps}&name=${encodeURIComponent(mp4Name)}${dirQs}`, { method: 'POST' });
          const startMuxData = await startMuxRes.json();
          if (!startMuxRes.ok || !startMuxData.ok) throw new Error(startMuxData.error || '初始化封装会话失败');
          muxSid = startMuxData.id;
          sid = muxSid;

          let pendingChunks = [];
          let pendingBytes = 0;
          let encError = null;
          let uploadError = null;
          let uploadChain = Promise.resolve();
          const flushChunkBuffer = (minBytes = 4 * 1024 * 1024) => {
            if (!pendingChunks.length || pendingBytes < minBytes) return;
            const batch = pendingChunks;
            pendingChunks = [];
            pendingBytes = 0;
            const blob = new Blob(batch, { type: 'application/octet-stream' });
            uploadChain = uploadChain.then(() =>
              postWithRetry(`/api/export/mux_h264_chunk?id=${encodeURIComponent(muxSid)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: blob
              })
            ).catch(err => {
              if (!uploadError) uploadError = err;
            });
          };

          encoder = new VideoEncoder({
            output: chunk => {
              const buf = new Uint8Array(chunk.byteLength);
              chunk.copyTo(buf);
              pendingChunks.push(buf);
              pendingBytes += buf.byteLength;
              if (pendingBytes >= 4 * 1024 * 1024) flushChunkBuffer(4 * 1024 * 1024);
            },
            error: err => { encError = err; }
          });
          encoder.configure(wcCfg);

          const t0 = performance.now();
          const durUs = Math.round(1_000_000 / fps);
          for (let fi = 0; fi < totalFrames; fi++) {
            if (!exportState.active || encError || uploadError) break;
            const crt = Math.min(endRt, startRt + fi * stepRt);
            exportState.currentRt = crt;
            replayState.currentRt = crt;
            replay.restoreAtReplayTime(crt, stepRt);

            const camState = updateDirectorCamera(stepRt);
            const shotSig = `${camState.shot}|${camState.focusCarId}`;
            if (shotSig !== exportState.lastLogSig || (crt - exportState.lastLogRt) >= 4.0) {
              exportState.shotLog.push(buildShotLogEntry(crt - startRt, crt, camState));
              exportState.lastLogSig = shotSig;
              exportState.lastLogRt = crt;
            }
            camState.cleanFeed = !includeHud;
            renderer.render(camState, director.pixelMode, director.focusCarId, { w: expW, h: expH });

            ectx.imageSmoothingEnabled = false;
            ectx.drawImage(canvas3d, 0, 0, expW, expH);
            if (includeHud) {
              ectx.drawImage(hudCanvas, 0, 0, expW, expH);
              ectx.save();
              ectx.scale(uiScale, uiScale);
              window.KISAStudio.drawBroadcastHudToCanvas(ectx, 1920, 1080, sim, camState, director.focusCarId);
              ectx.restore();
            }

            const vf = new VideoFrame(exportState.canvas, { timestamp: fi * durUs, duration: durUs });
            encoder.encode(vf, { keyFrame: fi % (fps * 2) === 0 });
            vf.close();

            while ((encoder.encodeQueueSize > 8 || pendingBytes >= 16 * 1024 * 1024) && !encError && !uploadError) {
              await new Promise(r => setTimeout(r, 4));
            }
            if ((fi & 7) === 0 || fi === totalFrames - 1) {
              const done = fi + 1;
              const elapsedSec = Math.max(0.05, (performance.now() - t0) / 1000);
              const etaSec = Math.max(0, Math.round((elapsedSec / done) * (totalFrames - done)));
              const pct = Math.min(100, Math.round((done / totalFrames) * 100));
              const batchTag = batchExportState.active ? `📦 批量 [${batchExportState.idx + 1}/${batchExportState.total}] ${batchExportState.label} · ` : '';
              elExportText.textContent = `${batchTag}⚡ GPU极速渲染 ${resCfg.tag} ${fps}FPS [${done}/${totalFrames}帧 · ${pct}%] 剩~${etaSec}s`;
              syncReplayScrubberUI();
              await new Promise(r => setTimeout(r, 0));
            }
          }
          if (encError) throw encError;
          if (uploadError) throw uploadError;
          await encoder.flush();
          encoder.close();
          encoder = null;

          elExportText.textContent = `⏳ 正在秒速封装 ${mp4Name} ...`;
          flushChunkBuffer(1);
          await uploadChain;
          if (uploadError) throw uploadError;

          const muxRes = await fetch(`/api/export/mux_h264_finish?id=${encodeURIComponent(muxSid)}`, { method: 'POST' });
          const muxData = await muxRes.json();
          if (!muxRes.ok || !muxData.ok) throw new Error(muxData.error || '封装 MP4 失败');
          muxDone = true;
          sid = null;

          await saveShotLog();
          const elapsedSec = +((performance.now() - t0) / 1000).toFixed(2);
          const sizeMB = ((muxData.size || 0) / 1048576).toFixed(1);
          window.__kisaLastExport = {
            mp4Name,
            savedPath: muxData.savedPath || '',
            size: muxData.size || 0,
            elapsedSec,
            totalFrames,
            fps,
            resTag: resCfg.tag,
            engine: 'webcodecs',
            at: Date.now()
          };
          showExportToast(`✅ 已极速导出 (${elapsedSec}s · ${sizeMB}MB) → ${muxData.savedPath || mp4Name}`);
          return;
        } catch (wcErr) {
          if (encoder) { try { encoder.close(); } catch (_) {} }
          if (muxDone) return;
          if (muxSid) {
            fetch(`/api/export/cancel?id=${encodeURIComponent(muxSid)}`, { method: 'POST' }).catch(() => {});
            if (sid === muxSid) sid = null;
          }
          console.warn('WebCodecs export failed, falling back to MJPEG pipe:', wcErr);
          if (!exportState.active && exportState.finishEarly) throw wcErr;
        }
      }

      const startRes = await fetch(`/api/export/start?${dirQs.slice(1)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ w: expW, h: expH, fps, crf: 14, preset: 'fast', codec: 'mjpeg' })
      });
      const startData = await startRes.json();
      if (!startRes.ok || !startData.ok) {
        throw new Error(startData.error || '离线编码器启动失败');
      }
      sid = startData.id;

      const t0 = performance.now();
      for (let fi = 0; fi < totalFrames; fi++) {
        if (!exportState.active) break;
        const crt = Math.min(endRt, startRt + fi * stepRt);
        exportState.currentRt = crt;
        replayState.currentRt = crt;
        replay.restoreAtReplayTime(crt, stepRt);

        const camState = updateDirectorCamera(stepRt);
        const shotSig = `${camState.shot}|${camState.focusCarId}`;
        if (shotSig !== exportState.lastLogSig || (crt - exportState.lastLogRt) >= 4.0) {
          exportState.shotLog.push(buildShotLogEntry(crt - startRt, crt, camState));
          exportState.lastLogSig = shotSig;
          exportState.lastLogRt = crt;
        }
        camState.cleanFeed = !includeHud;
        renderer.render(camState, director.pixelMode, director.focusCarId, { w: expW, h: expH });

        ectx.imageSmoothingEnabled = false;
        ectx.drawImage(canvas3d, 0, 0, expW, expH);
        if (includeHud) {
          ectx.drawImage(hudCanvas, 0, 0, expW, expH);
          ectx.save();
          ectx.scale(uiScale, uiScale);
          window.KISAStudio.drawBroadcastHudToCanvas(ectx, 1920, 1080, sim, camState, director.focusCarId);
          ectx.restore();
        }

        const frameBlob = await canvasToFrame(exportState.canvas);
        await postWithRetry(`/api/export/frame?id=${encodeURIComponent(sid)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/jpeg' },
          body: frameBlob
        });

        const done = fi + 1;
        const elapsedSec = Math.max(0.05, (performance.now() - t0) / 1000);
        const etaSec = Math.max(0, Math.round((elapsedSec / done) * (totalFrames - done)));
        const pct = Math.min(100, Math.round((done / totalFrames) * 100));
        const batchTag = batchExportState.active ? `📦 批量 [${batchExportState.idx + 1}/${batchExportState.total}] ${batchExportState.label} · ` : '';
        elExportText.textContent = `${batchTag}✨ 离线无损渲染 ${resCfg.tag} ${fps}FPS [${done}/${totalFrames}帧 · ${pct}%] 剩~${etaSec}s`;
        syncReplayScrubberUI();
      }

      elExportText.textContent = `⏳ 正在封装 ${resCfg.tag} ${fps}FPS CRF14 MP4 (faststart)...`;
      const finRes = await fetch(`/api/export/finish?id=${encodeURIComponent(sid)}&name=${encodeURIComponent(mp4Name)}${dirQs}`, { method: 'POST' });
      const finData = await finRes.json();
      if (!finRes.ok || !finData.ok) {
        throw new Error(finData.error || '封装 MP4 失败');
      }
      sid = null;

      await saveShotLog();
      const elapsedSec = +((performance.now() - t0) / 1000).toFixed(2);
      const sizeMB = ((finData.size || 0) / 1048576).toFixed(1);
      window.__kisaLastExport = {
        mp4Name,
        savedPath: finData.savedPath || '',
        size: finData.size || 0,
        elapsedSec,
        totalFrames,
        fps,
        resTag: resCfg.tag,
        engine: 'mjpeg',
        at: Date.now()
      };
      showExportToast(`✅ 已导出 (${elapsedSec}s · ${sizeMB}MB) → ${finData.savedPath || mp4Name}`);
    } catch (err) {
      if (sid) fetch(`/api/export/cancel?id=${encodeURIComponent(sid)}`, { method: 'POST' }).catch(() => {});
      batchExportState.active = false;
      alert('离线无损渲染失败：' + err.message);
    } finally {
      exportState.active = false;
      exportState.offline = false;
      exportState.finishEarly = false;
      director._overrideDisabledInExport = false;
      if (exportState.savedDirector) {
        director.mode = exportState.savedDirector.mode;
        director.manualFocusId = exportState.savedDirector.manualFocusId;
        exportState.savedDirector = null;
        syncModeButtons();
      }
      document.body.classList.remove('is-exporting');
      elExportPill.classList.remove('open');
      replayState.playing = false;
      syncReplayScrubberUI();

      if (batchExportState.active && !batchExportState.aborted) {
        if (batchExportState.idx + 1 < batchExportState.total) {
          batchExportState.idx += 1;
          setTimeout(runNextBatchExportItem, 400);
        } else {
          const doneCount = batchExportState.total;
          batchExportState.active = false;
          window.__kisaBatchLastDone = { total: doneCount, at: Date.now() };
          showExportToast(`🎉 批量导出全部 ${doneCount} 条完成，已保存至 ${targetFolderLabel}`, 14000);
        }
      }
    }
  }

  async function startVideoExport(opts = {}) {
    if (exportState.active) return;
    if (replay.getFrameCount() < 5) {
      alert('当前回放帧数太少，请先跑几秒或点【⏩ 快进跑完出回放】后再导出视频！');
      return;
    }

    const range = replay.getDurationRange();
    const scope = opts.isBatch ? 'full' : document.getElementById('sel-export-scope').value;
    const includeHud = document.getElementById('sel-export-hud').value === 'hud';

    let startRt = scope === 'full' ? range.minRt : replayState.currentRt;
    let endRt = scope === 'full' ? range.maxRt : Math.min(range.maxRt, startRt + 12.0);
    if (scope === 'range') {
      const a = parseRt(elExportStart?.value);
      const b = parseRt(elExportEnd?.value);
      if (a == null || b == null || b - a < 0.8) {
        alert('时间段格式不对：请填 分:秒，例如 01:20.0 到 01:50.0（结束要比开始晚）');
        return;
      }
      startRt = clamp(a, range.minRt, range.maxRt);
      endRt = clamp(b, range.minRt, range.maxRt);
    }
    if (endRt - startRt < 0.8) {
      startRt = range.minRt;
      endRt = range.maxRt;
    }

    // Lock camera + followed car for the whole export (restored afterwards)
    const rawCamChoice = elExportCam ? elExportCam.value : (isTestArena ? 'closeup' : 'auto');
    const camChoice = (isTestArena && rawCamChoice === 'auto') ? 'closeup' : rawCamChoice;
    let carChoice = elExportCar ? elExportCar.value : 'auto';
    if (isTestArena && carChoice === 'auto' && sim.state.testExam && sim.state.testExam.carId != null) {
      carChoice = String(sim.state.testExam.carId);
    }
    if (camChoice === 'auto' && carChoice === 'auto') {
      const sched = replay.getDirectorSchedule ? replay.getDirectorSchedule() : [];
      if (!sched.length || Math.abs(range.maxRt - sched[sched.length - 1].endRt) > 0.5) {
        bakeReplayDirectorSchedule();
      }
    }
    director._overrideDisabledInExport = (camChoice !== 'auto' || carChoice !== 'auto');
    exportState.savedDirector = { mode: director.mode, manualFocusId: director.manualFocusId };
    sim.cars.forEach(c => { c.isPlayerControlled = false; });
    director.mode = camChoice;
    director.manualFocusId = carChoice === 'auto' ? null : Number(carChoice);
    if (director.manualFocusId != null) director.focusCarId = director.manualFocusId;
    director.prevShotKind = '';   // force a clean cut on the first exported frame
    director.prevFocusCarId = -1;
    director.lastClearedGateS = null;
    director.tracksidePostIdx = -1;
    const camTag = (CAM_LABELS[camChoice] || '智能导播').replace(/^\S+\s*/, '') || '智能导播';
    const carCar = director.manualFocusId != null ? sim.cars[director.manualFocusId] : null;
    const carTag = carCar ? `${carCar.team.short}${carCar.num}` : '导播选车';
    const exResKey = document.getElementById('sel-export-res')?.value || '1080p';
    const RES_PRESETS = {
      '1080p': { w: 1920, h: 1080, bps: 36000000, tag: '1080P' },
      '1440p': { w: 2560, h: 1440, bps: 52000000, tag: '2K' },
      '2160p': { w: 3840, h: 2160, bps: 80000000, tag: '4K' }
    };
    const resCfg = RES_PRESETS[exResKey] || RES_PRESETS['1080p'];
    const exAutoPrefix = isTestArena && sim.state.testExam
      ? `科目三_${(sim.teams[sim.state.testExam.teamIdx]?.name || '').replace(/\s+/g, '')}_第${sim.state.testExam.attemptNum || 1}测_`
      : '';
    exportState.fileTag = `${opts.filePrefix || exAutoPrefix}${resCfg.tag}_${camChoice === 'auto' ? '智能导播' : camTag}_${carTag}_${fmtRt(startRt).replace(/[:.]/g, '')}-${fmtRt(endRt).replace(/[:.]/g, '')}`;

    if (!exportState.canvas) {
      exportState.canvas = document.createElement('canvas');
      exportState.ctx = exportState.canvas.getContext('2d');
    }
    exportState.w = resCfg.w;
    exportState.h = resCfg.h;
    exportState.resTag = resCfg.tag;
    exportState.fpsAvg = 0;
    exportState.canvas.width = resCfg.w;
    exportState.canvas.height = resCfg.h;

    const engChoice = document.getElementById('sel-export-engine')?.value || 'offline60';
    let useOffline = engChoice === 'offline60' || engChoice === 'offline30';
    if (useOffline) {
      try {
        const ping = await fetch('/api/export/ping').then(r => r.json());
        if (!ping || !ping.ok) useOffline = false;
      } catch (e) {
        useOffline = false;
      }
      if (!useOffline && !exportState._warnedNoServer) {
        exportState._warnedNoServer = true;
        alert('当前未通过「启动预览.bat」启动离线 FFmpeg 编码服务，将自动退回浏览器实时录屏模式。');
      }
    }

    if (useOffline) {
      sim.particles.length = 0;
      exportState.offline = true;
      exportState.finishEarly = false;
      exportState.active = true;
      exportState.includeHud = includeHud;
      exportState.startRt = startRt;
      exportState.currentRt = startRt;
      exportState.endRt = endRt;
      exportState.shotLog = [];
      exportState.lastLogSig = '';
      exportState.lastLogRt = -999;
      document.body.classList.add('is-exporting');
      elExportPill.classList.add('open');
      const fps = engChoice === 'offline30' ? 30 : 60;
      const modeTag = includeHud ? '转播UI版' : '纯净无UI版';
      runOfflineExportSession({ resCfg, includeHud, startRt, endRt, fps, modeTag, fileTag: exportState.fileTag });
      return;
    }

    exportState.offline = false;

    audio?.unlock();
    const audioTrack = audio ? audio.getExportAudioTrack() : null;
    const stream = exportState.canvas.captureStream(60);
    const videoTrack = stream.getVideoTracks()[0];

    let rec = null;
    let mimeInfo = null;
    if (audioTrack) {
      const tryMime = window.KISAStudio.pickSupportedVideoMime(true, resCfg.h);
      try {
        const muxStream = new MediaStream([videoTrack, audioTrack]);
        rec = new MediaRecorder(muxStream, {
          mimeType: tryMime.mime,
          videoBitsPerSecond: resCfg.bps,
          audioBitsPerSecond: 192000
        });
        mimeInfo = tryMime;
      } catch (e) {
        rec = null;
      }
    }
    if (!rec) {
      mimeInfo = window.KISAStudio.pickSupportedVideoMime(false, resCfg.h);
      rec = new MediaRecorder(stream, {
        mimeType: mimeInfo.mime,
        videoBitsPerSecond: resCfg.bps
      });
    }
    const chunks = [];

    rec.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mimeInfo.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const modeTag = includeHud ? '转播UI版' : '纯净无UI版';
      const tsTag = new Date().toISOString().slice(11, 19).replace(/:/g, '');
      a.href = url;
      a.download = `AI无限竞技场_${modeTag}_${exportState.fileTag || ''}_${tsTag}.${mimeInfo.ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (Array.isArray(exportState.shotLog) && exportState.shotLog.length > 0) {
        downloadText(`AI无限竞技场_${modeTag}_${exportState.fileTag || ''}_${tsTag}_镜头战况日志.json`, JSON.stringify({
          generatedAt: new Date().toISOString(),
          startRt: +exportState.startRt.toFixed(2),
          endRt: +exportState.endRt.toFixed(2),
          highlights: replay.getTimelineEvents(),
          shots: exportState.shotLog
        }, null, 1), 'application/json');
      }
      replayState.playing = false;
      syncReplayScrubberUI();

      if (batchExportState.active && !batchExportState.aborted) {
        if (batchExportState.idx + 1 < batchExportState.total) {
          batchExportState.idx += 1;
          setTimeout(runNextBatchExportItem, 450);
        } else {
          const doneCount = batchExportState.total;
          batchExportState.active = false;
          window.__kisaBatchLastDone = { total: doneCount, at: Date.now() };
        }
      }
    };

    sim.particles.length = 0;
    exportState.firstFrame = true;
    exportState.active = true;
    exportState.includeHud = includeHud;
    exportState.startRt = startRt;
    exportState.currentRt = startRt;
    exportState.endRt = endRt;
    exportState.shotLog = [];
    exportState.lastLogSig = '';
    exportState.lastLogRt = -999;
    exportState.recorder = rec;
    exportState.chunks = chunks;
    exportState.videoTrack = videoTrack;
    exportState.mimeInfo = mimeInfo;

    document.body.classList.add('is-exporting');
    elExportPill.classList.add('open');
    rec.start(250);
  }

  document.getElementById('btn-export-video').addEventListener('click', () => startVideoExport({}));

  // Fixed-Timestep 60Hz Physics / Replay / 1080p60 Export Loop
  let lastTs = performance.now();
  let physAccum = 0;
  let postFinishCoastSec = 0;
  const FIXED_DT = 1 / 60;
  replay.reset();
  replay.captureStep(); // Initial grid snapshot

  function frame(now) {
    const wallDt = Math.max(0, (now - lastTs) / 1000);
    const rawDt = Math.min(0.05, wallDt);
    lastTs = now;

    if (exportState.active) {
      if (exportState.offline) {
        requestAnimationFrame(frame);
        return;
      }
      // MediaRecorder stamps frames with wall-clock time, so race time must advance by REAL elapsed time.
      // If the PC drops below 60 FPS the video just shows fewer frames, but 00:10 in the file is still 00:10 of the race,
      // so every camera angle exported separately lines up exactly in the editor (and with the voice-over track).
      const stepRt = (exportState.firstFrame ? 0 : Math.min(0.25, wallDt)) * replayState.speed;
      exportState.firstFrame = false;
      exportState.currentRt += stepRt;
      replayState.currentRt = exportState.currentRt;
      const fcNow = sim.cars[director.focusCarId] || sim.cars[0];
      replay.restoreAtReplayTime(exportState.currentRt, stepRt, ev => audio?.playEvent(ev, fcNow));

      const camState = updateDirectorCamera(Math.max(FIXED_DT, stepRt));
      const shotSig = `${camState.shot}|${camState.focusCarId}`;
      if (shotSig !== exportState.lastLogSig || (exportState.currentRt - exportState.lastLogRt) >= 4.0) {
        exportState.shotLog.push(buildShotLogEntry(exportState.currentRt - exportState.startRt, exportState.currentRt, camState));
        exportState.lastLogSig = shotSig;
        exportState.lastLogRt = exportState.currentRt;
      }
      audio?.updateContinuous(sim, director.focusCarId, false);
      camState.cleanFeed = !exportState.includeHud;
      const expW = exportState.w || 1920;
      const expH = exportState.h || 1080;
      renderer.render(camState, director.pixelMode, director.focusCarId, { w: expW, h: expH });

      const ectx = exportState.ctx;
      ectx.imageSmoothingEnabled = false;
      ectx.drawImage(canvas3d, 0, 0, expW, expH);
      if (exportState.includeHud) {
        ectx.drawImage(hudCanvas, 0, 0, expW, expH);
        const uiScale = expW / 1920;
        ectx.save();
        ectx.scale(uiScale, uiScale);
        window.KISAStudio.drawBroadcastHudToCanvas(ectx, 1920, 1080, sim, camState, director.focusCarId);
        ectx.restore();
      }
      exportState.videoTrack?.requestFrame?.();

      const instFps = wallDt > 0.001 ? Math.min(60, 1 / wallDt) : 60;
      exportState.fpsAvg = exportState.fpsAvg ? exportState.fpsAvg * 0.85 + instFps * 0.15 : instFps;
      const pct = Math.min(100, Math.round(((exportState.currentRt - exportState.startRt) / Math.max(0.1, exportState.endRt - exportState.startRt)) * 100));
      const batchTag = batchExportState.active ? `📦 批量 [${batchExportState.idx + 1}/${batchExportState.total}] ${batchExportState.label} · ` : '';
      elExportText.textContent = `${batchTag}🔴 渲染导出 ${exportState.resTag || '1080P'} (${expW}×${expH} · ${Math.round(exportState.fpsAvg)}FPS ${exportState.mimeInfo.ext.toUpperCase()})：${pct}%`;
      syncReplayScrubberUI();

      if (exportState.currentRt >= exportState.endRt) {
        stopAndSaveVideoExport(false);
      }
      requestAnimationFrame(frame);
      return;
    }

    if (replayState.active) {
      if (replayState.playing) {
        const range = replay.getDurationRange();
        const adv = rawDt * replayState.speed;
        replayState.currentRt += adv;
        if (replayState.currentRt >= range.maxRt) {
          replayState.currentRt = range.maxRt;
          replayState.playing = false;
        }
        const fcNow = sim.cars[director.focusCarId] || sim.cars[0];
        replay.restoreAtReplayTime(replayState.currentRt, Math.min(0.04, adv), ev => audio?.playEvent(ev, fcNow));
        syncReplayScrubberUI();
      }
      const camState = updateDirectorCamera(rawDt);
      audio?.updateContinuous(sim, director.focusCarId, !replayState.playing);
      renderer.render(camState, director.pixelMode, director.focusCarId);
      hudAccum += rawDt;
      if (hudAccum >= 0.065) {
        hudAccum = 0;
        updateDOMHud(camState);
      }
      requestAnimationFrame(frame);
      return;
    }

    if (!replayState.fastSimRunning) {
      const setupOpen = elSetupBackdrop && elSetupBackdrop.classList.contains('open');
      const tourActiveNow = !!(window.KISATutorial && window.KISATutorial.isActive());
      const finishCapSec = isTestArena ? 3.6 : 4.2;
      if (sim.state.racePhase !== 'finished') postFinishCoastSec = 0;
      const postFinishDone = sim.state.racePhase === 'finished' && postFinishCoastSec >= finishCapSec;

      if (setupOpen || postFinishDone || racePaused || tourPaused || tourActiveNow) {
        physAccum = 0;
        audio?.updateContinuous(sim, director.focusCarId, true);
      } else {
        physAccum += rawDt;
        while (physAccum >= FIXED_DT) {
          // Remember each car's pose before the step, so frames can be drawn BETWEEN the last two physics states
          for (const c of sim.cars) { c._px = c.x; c._py = c.y; c._pz = c.z; c._ph = c.heading; }
          sim.step(FIXED_DT);
          replay.captureStep(false);
          audio?.drainSimEvents(sim, director.focusCarId);
          if (sim.state.racePhase === 'finished') postFinishCoastSec += FIXED_DT;
          physAccum -= FIXED_DT;
        }
        audio?.updateContinuous(sim, director.focusCarId, sim.state.racePhase === 'paused_pit' || sim.state.racePhase === 'red_flag_paused');
        // Final Lap BGM Crossfade: smoothly transition from Rising Tide -> Vanguard when leader enters final lap!
        if (!isTestArena && sim.state.racePhase === 'racing' && currentBgmStage === 'race') {
          const leadNow = sim.cars.find(c => !c.hiddenInTest && !c.isSpectatorCar && c.rank === 1);
          if (leadNow && leadNow.lap >= sim.state.totalLaps) {
            currentBgmStage = 'final_lap';
            window.KISABgm?.play('final_lap', 1.3);
            sim.state.globalAlert = {
              kind: 'bomb',
              title: '🔥 FINAL LAP · 最后一圈决胜冲刺！',
              sub: '决胜战歌已响起，全员冲向终点方格旗！',
              ttl: 3.0,
              maxTtl: 3.0,
              locators: []
            };
          }
        }
        if (!isTestArena && sim.state.racePhase === 'finished') {
          captureBroadcastRecord();
          if (postFinishCoastSec >= 2.2 && resultsShownSerial !== sim.state.raceSerial) {
            resultsShownSerial = sim.state.raceSerial;
            showFinalResultsModal();
          }
        }
        if (isTestArena && sim.state.testExam?.result && sim.state.testExam.result !== displayedResultRef) {
          displayedResultRef = sim.state.testExam.result;
          showExamScorecard(displayedResultRef);
        }
      }
    }

    // Render interpolation: physics runs at a fixed 60 Hz, but screens refresh at 60/120/144 Hz with uneven frame
    // times. Without this, a car moves on some frames and not on others while the camera glides smoothly — the
    // "shaking car" most visible at low speed close to the camera (pit lane). Draw every car between its last two
    // physics poses, then put the true pose back so the simulation itself is untouched.
    let livePoses = null;
    if (!replayState.fastSimRunning) {
      const alpha = clamp(physAccum / FIXED_DT, 0, 1);
      livePoses = [];
      for (const c of sim.cars) {
        if (c._px == null) continue;
        const dx = c.x - c._px, dz = c.z - c._pz;
        if (dx * dx + dz * dz > 100) continue; // teleport (helicopter drop, pit placement): no blending
        livePoses.push([c, c.x, c.y, c.z, c.heading]);
        let dh = c.heading - c._ph;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        c.x = c._px + dx * alpha;
        c.y = c._py + (c.y - c._py) * alpha;
        c.z = c._pz + dz * alpha;
        c.heading = c._ph + dh * alpha;
      }
    }

    const isFrozenFrame = racePaused || tourPaused || !!(window.KISATutorial && window.KISATutorial.isActive());
    const camState = updateDirectorCamera(isFrozenFrame ? 0 : rawDt);
    renderer.render(camState, director.pixelMode, director.focusCarId);

    if (livePoses) {
      for (const [c, x, y, z, h] of livePoses) { c.x = x; c.y = y; c.z = z; c.heading = h; }
    }

    hudAccum += rawDt;
    if (hudAccum >= 0.065) {
      hudAccum = 0;
      updateDOMHud(camState);
    }

    requestAnimationFrame(frame);
  }

  if (urlParams.get('openReplay') === '1') {
    enterReplayMode(replay.getDurationRange().minRt);
  }

  requestAnimationFrame(frame);
})();
