// KISA Racing — Start Screen, 3-Slot Save System & 3D Garage Team Configurator
// Plain browser JS (zero dependencies). Works cleanly on GitHub Pages, Bilibili Toy, and localhost.
(function () {
  'use strict';

  const LS_LANG = 'kisa_lang';
  const LS_RULES = 'kisa_rules';
  const LS_LAPS = 'kisa_laps';
  const LS_VOLUME = 'kisa_volume';
  const LS_BGM_VOL = 'kisa_bgm_vol';
  const LS_STEER_SENS = 'kisa_steer_sens';
  const LS_VIB = 'kisa_vibration';
  const LS_GFX = 'kisa_gfx';
  const LS_TOUCH = 'kisa_touch_controls';
  const LS_SAVES = 'kisa_saves_v2';
  const LS_ACTIVE_SLOT = 'kisa_active_slot';
  const LS_CUSTOM = 'kisa_custom_season_v1';

  const MODELS = [
    { id: 'claude',   label: 'GT500',      full: 'Claude · Shelby GT500' },
    { id: 'deepseek', label: 'Camaro',     full: 'DeepSeek · Camaro ZL1' },
    { id: 'gpt',      label: 'F1 W13',     full: 'GPT · F1 W13' },
    { id: 'gemini',   label: 'Hellcat',    full: 'Gemini · Hellcat' },
    { id: 'grok',     label: 'Cybertruck', full: 'Grok · Cybertruck' },
    { id: 'doubao',   label: 'GR Yaris',   full: '豆包 · GR Yaris WRC' }
  ];
  const SKILLS = [
    { id: 'nitro',   ico: '⚡', zh: '氮气', en: 'Nitro' },
    { id: 'emp',     ico: '🌐', zh: '电磁', en: 'EMP' },
    { id: 'missile', ico: '🚀', zh: '导弹', en: 'Missile' },
    { id: 'shield',  ico: '🛡️', zh: '护盾', en: 'Shield' },
    { id: 'banana',  ico: '🍌', zh: '香蕉', en: 'Banana' }
  ];
  const STATS = ['speed', 'stability', 'handling', 'charge'];
  const SWATCHES = ['#F27D42', '#2563EB', '#10B981', '#8B5CF6', '#EF4444', '#06B6D4', '#F59E0B', '#EC4899', '#84CC16', '#E10600'];

  const DEFAULT_TEAMS = [
    { id: 'claude',   model: 'claude',   name: 'Claude 车队',   short: 'CLD', principal: 'Claude 小姐', primary: '#F27D42', secondary: '#FFF5EB', accent: '#FFB347',
      cars: [{ num: '01', driver: 'Claude-1', stats: { speed: 3, stability: 2, handling: 4, charge: 1 }, skill: 'shield', control: 'ai' },
             { num: '02', driver: 'Claude-2', stats: { speed: 2, stability: 2, handling: 3, charge: 3 }, skill: 'emp', control: 'ai' }] },
    { id: 'deepseek', model: 'deepseek', name: 'DeepSeek 车队', short: 'DSK', principal: '大肥鱼',      primary: '#2563EB', secondary: '#E0F2FE', accent: '#38BDF8',
      cars: [{ num: '11', driver: 'DeepSeek-1', stats: { speed: 3, stability: 1, handling: 4, charge: 2 }, skill: 'nitro', control: 'ai' },
             { num: '12', driver: 'DeepSeek-2', stats: { speed: 2, stability: 2, handling: 2, charge: 4 }, skill: 'banana', control: 'ai' }] },
    { id: 'gpt',      model: 'gpt',      name: 'GPT 车队',      short: 'GPT', principal: 'GPT 白龙',    primary: '#10B981', secondary: '#ECFDF5', accent: '#34D399',
      cars: [{ num: '04', driver: 'GPT-1', stats: { speed: 3, stability: 3, handling: 3, charge: 1 }, skill: 'shield', control: 'ai' },
             { num: '05', driver: 'GPT-2', stats: { speed: 3, stability: 2, handling: 2, charge: 3 }, skill: 'missile', control: 'ai' }] },
    { id: 'gemini',   model: 'gemini',   name: 'Gemini 车队',   short: 'GEM', principal: '哈基米',      primary: '#8B5CF6', secondary: '#F3E8FF', accent: '#C084FC',
      cars: [{ num: '07', driver: 'Gemini-1', stats: { speed: 3, stability: 1, handling: 3, charge: 3 }, skill: 'nitro', control: 'ai' },
             { num: '08', driver: 'Gemini-2', stats: { speed: 2, stability: 3, handling: 2, charge: 3 }, skill: 'emp', control: 'ai' }] },
    { id: 'grok',     model: 'grok',     name: 'Grok 车队',     short: 'GRK', principal: 'Grok 大小姐', primary: '#EF4444', secondary: '#1F2937', accent: '#F59E0B',
      cars: [{ num: '09', driver: 'Grok-1', stats: { speed: 4, stability: 0, handling: 2, charge: 4 }, skill: 'missile', control: 'ai' },
             { num: '10', driver: 'Grok-2', stats: { speed: 4, stability: 0, handling: 3, charge: 3 }, skill: 'nitro', control: 'ai' }] },
    { id: 'doubao',   model: 'doubao',   name: '豆包 车队',     short: 'DB',  principal: '豆包',        primary: '#06B6D4', secondary: '#ECFEFF', accent: '#22D3EE',
      cars: [{ num: '15', driver: '豆包-1', stats: { speed: 3, stability: 2, handling: 2, charge: 3 }, skill: 'banana', control: 'ai' },
             { num: '16', driver: '豆包-2', stats: { speed: 2, stability: 3, handling: 3, charge: 2 }, skill: 'missile', control: 'ai' }] }
  ];

  // =========================================================================
  // i18n
  // =========================================================================
  const I18N = {
    zh: {
      langBtn: 'EN',
      kicker: 'OPEN-SOURCE AI MOTORSPORT · 3D',
      title: 'AI 竞速之王',
      subtitle: '让不同 AI 亲手写驾驶代码、配车加点，在 3D 赛道上真刀真枪同台竞速——你也可以锁定一台赛车亲自下场对决。',
      btnNewGame: '开始游戏',
      btnNewGameSub: '选择存档槽位，进入 3D 车库组建你的 AI 车队阵容',
      btnLoadGame: '读取存档',
      btnLoadGameSub: '读取上次保存的车队配置、AI 代码与比赛模式',
      btnQuickS1: '第一届 6 大 AI 快速开赛',
      btnQuickS1Sub: 'Claude / DeepSeek / GPT / Gemini / Grok / 豆包 · 决赛代码即开即玩',
      btnTest: '科目三测试场',
      btnTestSub: '720 米三关魔鬼考场 · 赛前检验 AI 代码是否撞墙报错',
      btnSettings: '游戏设置',
      btnHelp: 'AI 写法',
      btnQuit: '退出游戏',
      footer: 'KISA Racing 开源版 · 3D 车模与场景素材遵循对应开源协议',
      credits: '素材署名 CREDITS',
      backTitle: '主菜单',
      mode1Car: '每队 1 台车',
      mode2Car: '每队 2 台车',
      btnImportS1: '导入第一届6队',
      btnImportJson: '导入 JSON',
      btnExportJson: '导出 JSON',
      btnSave: '保存存档',
      btnLaunchRace: '发车开赛',
      rosterTitle: '参赛车队 (1~12)',
      btnAddTeam: '添加新车队',
      dragHint: '🖱️ 拖动旋转 3D 赛车',
      fTeamName: '车队名称',
      fShort: '简称',
      fShortOpt: '简称 (可选)',
      fPrincipal: '领队 / AI',
      fCarNum: '车号',
      fDriverName: '车手名称',
      fControl: '谁来开这台车',
      ctrlAI: 'AI 自动开',
      ctrlHuman: '我自己开 (锁定)',
      fStats: '赛车属性加点 (单项 0~4，总和 = 10)',
      fSkill: '专属技能',
      fAiSource: 'AI 驾驶方式',
      srcCustom: '粘贴 AI 代码',
      srcS1: '选官方高手 AI',
      srcBuiltin: '内置 AI (省心)',
      btnSyncS1Cars: '同步加点/技能',
      btnImportFile: '导入文件',
      btnClear: '清空',
      builtinDesc: '🧠 使用游戏内置的通用赛车 AI 驾驶本队车辆（遵循你在上方配置的 10 点属性与专属技能，无需编写任何代码）。',
      statNames: { speed: '极速', stability: '稳定', handling: '操控', charge: '充能' },
      codePh: '把 AI 的整段回复（含 JSON 代码块）或纯 JS function drive(obs){...} 直接粘到这里，会自动识别代码、车手加点与技能！',
      ctrlHintAI: '由 AI 自动驾驶。如果全场都是 AI，进比赛后按 T 可随时接管任意一台车试驾！',
      ctrlHintHuman: '🔒 已锁定由你亲自驾驶！W油门 · S刹车/倒车 · A/D转向 · 空格手刹 · E技能 · Shift/Ctrl升降档 · R切自动/手动。'
    },
    en: {
      langBtn: '中文',
      kicker: 'OPEN-SOURCE AI MOTORSPORT · 3D',
      title: 'AI Racing Kings',
      subtitle: 'Let LLMs write live driving code and tune car setups to battle on a 3D circuit — or lock in your own seat and race them yourself.',
      btnNewGame: 'New Game',
      btnNewGameSub: 'Pick a save slot and enter the 3D Garage to build your grid',
      btnLoadGame: 'Load Game',
      btnLoadGameSub: 'Resume a saved grid, AI scripts, and car tunings',
      btnQuickS1: 'Quick Race · Season 1 Finals',
      btnQuickS1Sub: 'Claude / DeepSeek / GPT / Gemini / Grok / Doubao · 12 cars ready to race',
      btnTest: 'Proving Ground (Exam)',
      btnTestSub: '720m 3-stage obstacle exam to verify AI scripts before racing',
      btnSettings: 'Settings',
      btnHelp: 'AI Guide',
      btnQuit: 'Quit',
      footer: 'KISA Racing Open Edition · Models & assets follow their respective licenses',
      credits: 'CREDITS',
      backTitle: 'Title',
      mode1Car: '1 Car / Team',
      mode2Car: '2 Cars / Team',
      btnImportS1: 'Load S1 Grid',
      btnImportJson: 'Import JSON',
      btnExportJson: 'Export JSON',
      btnSave: 'Save Slot',
      btnLaunchRace: 'Start Race',
      rosterTitle: 'TEAMS (1–12)',
      btnAddTeam: 'Add Team',
      dragHint: '🖱️ Drag to Orbit 3D Car',
      fTeamName: 'Team Name',
      fShort: 'Tag',
      fShortOpt: 'Tag (Opt.)',
      fPrincipal: 'Principal / AI',
      fCarNum: 'No.',
      fDriverName: 'Driver Name',
      fControl: 'Control Mode',
      ctrlAI: 'AI Driver',
      ctrlHuman: 'Human Locked',
      fStats: 'Car Stats (0–4 each, sum = 10)',
      fSkill: 'Active Skill',
      fAiSource: 'Team AI Script Source',
      srcCustom: 'Paste AI Code',
      srcS1: 'Season 1 Preset',
      srcBuiltin: 'Built-in AI',
      btnSyncS1Cars: 'Sync Stats/Skill',
      btnImportFile: 'Load File',
      btnClear: 'Clear',
      builtinDesc: '🧠 Uses the built-in racing AI with the 10-point stats and active skill configured above — no coding required.',
      statNames: { speed: 'Speed', stability: 'Stab', handling: 'Hand', charge: 'Chrg' },
      codePh: 'Paste a full AI reply (with JSON block) or plain JS function drive(obs){...} here — script, stats, and skills auto-fill!',
      ctrlHintAI: 'Driven by AI. If all cars are AI, press E in-race to freely test-drive & switch between any car.',
      ctrlHintHuman: '🔒 Locked to Human control for the entire race (WASD/Arrows + Shift drift + Space skill). All other cars run AI.'
    }
  };

  // =========================================================================
  // State & Storage Helpers
  // =========================================================================
  let lang = readLS(LS_LANG, 'zh') === 'en' ? 'en' : 'zh';
  const isCoarseTouch = (() => {
    try {
      return (navigator.maxTouchPoints > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        ('ontouchstart' in window && window.innerWidth <= 1024);
    } catch (_) { return false; }
  })();
  const savedGfxRaw = readLS(LS_GFX, '');
  const defaultGfx = savedGfxRaw ? (savedGfxRaw === 'low' ? 'low' : 'high') : (isCoarseTouch ? 'low' : 'high');
  if (!savedGfxRaw && isCoarseTouch) writeLS(LS_GFX, 'low');

  let settings = {
    rules: 'S2_BALANCED',
    laps: [3, 5, 8].includes(Number(readLS(LS_LAPS, '5'))) ? Number(readLS(LS_LAPS, '5')) : 5,
    volume: clampNum(Number(readLS(LS_VOLUME, '70')), 0, 100, 70),
    bgmVol: clampNum(Number(readLS(LS_BGM_VOL, '45')), 0, 100, 45),
    steerSens: Math.max(0.5, Math.min(1.6, Number(readLS(LS_STEER_SENS, '1.0')) || 1.0)),
    vibration: readLS(LS_VIB, 'on') !== 'off' ? 'on' : 'off',
    gfx: defaultGfx,
    touch: ['auto', 'on', 'off'].includes(readLS(LS_TOUCH, 'auto')) ? readLS(LS_TOUCH, 'auto') : 'auto'
  };

  let activeSlot = clampNum(Number(readLS(LS_ACTIVE_SLOT, '0')), 0, 2, 0);
  let season = null;
  let selTeamIdx = 0;
  let selCarIdx = 0;

  function readLS(k, def) {
    try { const v = localStorage.getItem(k); return v == null ? def : v; } catch (_) { return def; }
  }
  function writeLS(k, v) {
    try { localStorage.setItem(k, String(v)); } catch (_) {}
  }
  function clampNum(v, lo, hi, def) {
    return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def;
  }
  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }
  function t(key) {
    return (I18N[lang] && I18N[lang][key]) || I18N.zh[key] || key;
  }
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function loadSaves() {
    try {
      const raw = localStorage.getItem(LS_SAVES);
      const arr = raw ? JSON.parse(raw) : null;
      if (Array.isArray(arr) && arr.length === 3) return arr;
    } catch (_) {}
    // Fresh install default: ONLY Slot 1 pre-filled with official "视频中比赛参数", leaving Slots 2 & 3 empty for players!
    const seeded = [
      { savedAt: new Date().toISOString(), preset: true, season: buildSeason1Lineup('视频中比赛参数') },
      null,
      null
    ];
    writeSaves(seeded);
    return seeded;
  }
  function writeSaves(arr) {
    try { localStorage.setItem(LS_SAVES, JSON.stringify(arr)); } catch (_) {}
  }

  function getS1Latest(teamKey) {
    const s1 = window.KISA_SEASON1 && window.KISA_SEASON1.teams && window.KISA_SEASON1.teams[teamKey];
    if (!s1 || !Array.isArray(s1.versions) || !s1.versions.length) return null;
    const latest = s1.versions[s1.versions.length - 1];
    const quotes = s1.versions.map(v => v.principalQuote).filter(Boolean).reverse();
    return { modelLabel: s1.model || teamKey, latest, quotes };
  }

  function buildSeason1Lineup(nameOverride) {
    const teams = DEFAULT_TEAMS.map(dt => {
      const s1 = getS1Latest(dt.id);
      const cars = dt.cars.map((c, idx) => {
        const sc = s1 && s1.latest && Array.isArray(s1.latest.cars) ? s1.latest.cars[idx] : null;
        return {
          num: c.num,
          driver: (sc && sc.driver) || c.driver,
          stats: deepClone((sc && sc.stats) || c.stats),
          skill: (sc && sc.skill) || c.skill,
          control: 'ai'
        };
      });
      return {
        id: dt.id,
        model: dt.model,
        name: dt.name,
        short: dt.short,
        principal: dt.principal,
        primary: dt.primary,
        secondary: dt.secondary,
        accent: dt.accent,
        driverSource: s1 ? 'season1' : 'builtin',
        season1Team: dt.id,
        script: s1 ? s1.latest.script : '',
        scriptVersion: s1 ? (s1.latest.version || 3) : 1,
        scriptNotes: s1 ? (s1.latest.scriptNotes || '') : '',
        pitQuotes: s1 && s1.quotes.length ? s1.quotes : ['BOX BOX！进站换胎！'],
        cars
      };
    });
    return {
      version: 1,
      name: nameOverride || (lang === 'en' ? 'Season 1 Grid' : '第一届 6 队锦标赛'),
      mode: 2,
      rules: settings.rules,
      laps: settings.laps,
      teams
    };
  }

  function buildStarterLineup(nameOverride) {
    const t1 = deepClone(DEFAULT_TEAMS[0]);
    const t2 = deepClone(DEFAULT_TEAMS[2]);
    t1.driverSource = 'builtin'; t1.season1Team = 'claude'; t1.script = ''; t1.scriptVersion = 1; t1.scriptNotes = ''; t1.pitQuotes = ['BOX BOX！进站换胎！'];
    t2.driverSource = 'builtin'; t2.season1Team = 'gpt'; t2.script = ''; t2.scriptVersion = 1; t2.scriptNotes = ''; t2.pitQuotes = ['BOX BOX！进站换胎！'];
    t1.name = lang === 'en' ? 'My Racing Team' : '我的自定义车队';
    t1.short = 'MYT';
    t1.principal = lang === 'en' ? 'Player' : '玩家领队';
    t1.cars[0].control = 'human';
    return {
      version: 1,
      name: nameOverride || (lang === 'en' ? 'My Custom Career' : '我的自定义赛季'),
      mode: 2,
      rules: settings.rules,
      laps: settings.laps,
      teams: [t1, t2]
    };
  }

  function normalizeSeason(raw) {
    if (!raw || !Array.isArray(raw.teams) || raw.teams.length === 0) return buildSeason1Lineup();
    const s = deepClone(raw);
    s.version = 1;
    s.name = String(s.name || '自定义赛事').slice(0, 28);
    s.mode = Number(s.mode) === 1 ? 1 : 2;
    s.rules = 'S2_BALANCED';
    s.laps = [3, 5, 8].includes(Number(s.laps)) ? Number(s.laps) : 5;
    let foundHuman = false;
    s.teams = s.teams.slice(0, 12).map((tm, ti) => {
      const def = DEFAULT_TEAMS[ti % DEFAULT_TEAMS.length];
      const cars = Array.isArray(tm.cars) ? tm.cars.slice(0, 2) : [];
      while (cars.length < 2) {
        cars.push({
          num: String(ti * 2 + cars.length + 1).padStart(2, '0'),
          driver: `${tm.short || def.short}-${cars.length + 1}`,
          stats: { speed: 3, stability: 2, handling: 3, charge: 2 },
          skill: SKILLS[(ti + cars.length) % SKILLS.length].id,
          control: 'ai'
        });
      }
      cars.forEach((c, ci) => {
        c.num = String(c.num || String(ti * 2 + ci + 1).padStart(2, '0')).replace(/\D/g, '').slice(0, 2).padStart(2, '0');
        c.driver = String(c.driver || `${tm.short || def.short}-${ci + 1}`).slice(0, 22);
        c.stats = Object.assign({ speed: 3, stability: 2, handling: 3, charge: 2 }, c.stats || {});
        if (!SKILLS.some(sk => sk.id === c.skill)) c.skill = 'nitro';
        if (c.control === 'human' && !foundHuman && (s.mode === 2 || ci === 0)) {
          foundHuman = true;
        } else {
          c.control = 'ai';
        }
      });
      const src = ['custom', 'season1', 'builtin'].includes(tm.driverSource)
        ? tm.driverSource
        : (tm.script && String(tm.script).trim().length > 15 ? 'custom' : 'builtin');
      return {
        id: String(tm.id || `team_${ti + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_') || `team_${ti + 1}`,
        model: MODELS.some(m => m.id === tm.model) ? tm.model : (MODELS.some(m => m.id === tm.id) ? tm.id : MODELS[ti % MODELS.length].id),
        name: String(tm.name || def.name).slice(0, 20),
        short: tm.short != null ? String(tm.short).trim().slice(0, 4) : '',
        principal: String(tm.principal || def.principal).slice(0, 20),
        primary: /^#[0-9A-Fa-f]{6}$/.test(tm.primary || '') ? tm.primary : def.primary,
        secondary: /^#[0-9A-Fa-f]{6}$/.test(tm.secondary || '') ? tm.secondary : def.secondary,
        accent: /^#[0-9A-Fa-f]{6}$/.test(tm.accent || '') ? tm.accent : def.accent,
        driverSource: src,
        season1Team: MODELS.some(m => m.id === tm.season1Team) ? tm.season1Team : (MODELS.some(m => m.id === tm.id) ? tm.id : 'claude'),
        script: typeof tm.script === 'string' ? tm.script : '',
        scriptVersion: Number(tm.scriptVersion) || 1,
        scriptNotes: String(tm.scriptNotes || ''),
        pitQuotes: Array.isArray(tm.pitQuotes) && tm.pitQuotes.length ? tm.pitQuotes : ['BOX BOX！进站换胎！'],
        cars
      };
    });
    return s;
  }

  // =========================================================================
  // Smart AI Reply / JSON / JS Code Auto-Parser
  // =========================================================================
  function parsePastedAiPack(rawText) {
    const txt = String(rawText || '').trim();
    if (!txt) return null;
    const fences = [...txt.matchAll(/```(?:json|javascript|js)?[ \t]*\r?\n?([\s\S]*?)```/gi)].map(m => m[1].trim());
    const candidates = fences.length ? fences : [txt];

    // 1. Try JSON object with { script, cars, principalQuote, scriptNotes }
    for (const c of candidates) {
      let jsonStr = c;
      if (!jsonStr.startsWith('{')) {
        const first = jsonStr.indexOf('{');
        const last = jsonStr.lastIndexOf('}');
        if (first >= 0 && last > first) jsonStr = jsonStr.slice(first, last + 1);
      }
      if (jsonStr.startsWith('{') && (jsonStr.includes('"script"') || jsonStr.includes('"cars"'))) {
        try {
          const obj = JSON.parse(jsonStr);
          if (obj && typeof obj === 'object') {
            return {
              kind: 'json',
              script: typeof obj.script === 'string' ? obj.script.trim() : null,
              cars: Array.isArray(obj.cars) ? obj.cars : null,
              principalQuote: typeof obj.principalQuote === 'string' ? obj.principalQuote.trim() : null,
              scriptNotes: typeof obj.scriptNotes === 'string' ? obj.scriptNotes.trim() : null
            };
          }
        } catch (_) {}
      }
    }

    // 2. Fallback: raw JS containing drive()
    const jsBlock = candidates.find(c => /\bfunction\s+drive\s*\(|\bdrive\s*=\s*/.test(c));
    if (jsBlock) return { kind: 'js', script: jsBlock };
    return null;
  }

  // =========================================================================
  // Validation
  // =========================================================================
  function validateSeason(s) {
    const errs = [];
    const teamErrors = new Set();
    if (!s || !Array.isArray(s.teams) || s.teams.length < 1 || s.teams.length > 12) {
      errs.push(lang === 'en' ? 'Teams must be 1–12' : '车队数量需为 1~12 支');
    }
    const mode = s.mode === 1 ? 1 : 2;
    let totalCars = 0;
    const nums = new Set();
    (s.teams || []).forEach((tm, ti) => {
      const activeCars = tm.cars.slice(0, mode);
      totalCars += activeCars.length;
      if (!tm.name.trim()) { errs.push(`车队 ${ti + 1} 名称为空`); teamErrors.add(ti); }
      activeCars.forEach((c, ci) => {
        if (!/^\d{2}$/.test(c.num)) { errs.push(`${tm.short} #${ci + 1} 车号需为 2 位数字`); teamErrors.add(ti); }
        else if (nums.has(c.num)) { errs.push(`车号 #${c.num} 重复`); teamErrors.add(ti); }
        else nums.add(c.num);
        const sum = STATS.reduce((acc, k) => acc + (Number(c.stats[k]) || 0), 0);
        if (sum !== 10) { errs.push(`${tm.short} ${ci + 1}号车属性和=${sum}（需=10）`); teamErrors.add(ti); }
        if (STATS.some(k => c.stats[k] < 0 || c.stats[k] > 4)) { errs.push(`${tm.short} ${ci + 1}号车单项属性越界`); teamErrors.add(ti); }
      });
      if (tm.driverSource === 'custom' && tm.script.trim().length > 0 && !/\bdrive\s*\(/.test(tm.script)) {
        errs.push(`${tm.short} 脚本缺少 drive(obs)`);
        teamErrors.add(ti);
      }
    });
    if (totalCars < 2 || totalCars > 24) {
      errs.push(lang === 'en' ? `Total cars must be 2–24 (now ${totalCars})` : `全场总车数需在 2~24 台之间（当前 ${totalCars} 台）`);
    }
    return { ok: errs.length === 0, errs, teamErrors, totalCars };
  }

  // =========================================================================
  // AAA Pre-Title Boot Splash & Real 3D Asset Preloader (waits for real 3D car load!)
  // =========================================================================
  const bootScreenEl = document.getElementById('boot-screen');
  const bootStatusEl = document.getElementById('boot-status');
  const bootPctEl = document.getElementById('boot-pct');
  const bootFillEl = document.getElementById('boot-bar-fill');
  const bootSpinnerEl = document.getElementById('boot-spinner');
  const bootErrorActionsEl = document.getElementById('boot-error-actions');
  const btnBootRetry = document.getElementById('btn-boot-retry');
  const btnBootSkip = document.getElementById('btn-boot-skip');
  const bootTipTextEl = document.getElementById('boot-tip-text');
  const stageLoadPillEl = document.getElementById('stage-load-pill');
  const BOOT_TIPS = [
    '驾驶中按 Q 可随时预约 BOX 进站，进入维修通道后按 E 可开启自动接管进出站',
    '按 Shift / Ctrl 随时拨片切入 6 速手动挡，5 档 140 km/h 升 6 档拉出最高尾速',
    '按住 V 键可随时查看后视镜观察后车逼近，松手瞬间切回当前驾驶视角',
    '随机天气赛制下，轮胎磨损低于 30% 会触发性能悬崖，把握进站窗口能直接反超',
    '在 3D 车库中可自由增减 1~12 支车队，并直接粘贴任意 AI 大模型的驾驶代码参战'
  ];
  let showroomAssetsReady = false;
  let showroomLoadFailed = false;
  let showroomLoadPct = 4;
  let showroomLoadMsg = '正在初始化 WebGL2 3D 展厅渲染管线...';
  let bootDismissed = false;
  const skipBootSplash = (window.location.hash === '#garage') ||
    !!(window.KISATransition && window.KISATransition.hasIncomingPagePayload);

  function updateStageLoadPill() {
    if (!stageLoadPillEl) return;
    if (showroomAssetsReady) {
      stageLoadPillEl.classList.add('hidden');
      stageLoadPillEl.classList.remove('is-error');
      return;
    }
    stageLoadPillEl.classList.remove('hidden');
    if (showroomLoadFailed) {
      stageLoadPillEl.classList.add('is-error');
      stageLoadPillEl.textContent = '⚠️ 3D 车模加载失败 · 点击此处重试';
    } else {
      stageLoadPillEl.classList.remove('is-error');
      stageLoadPillEl.textContent = `⏳ ${showroomLoadMsg}`;
    }
  }

  function finishBootSplashNow() {
    if (bootDismissed || !bootScreenEl) return;
    bootDismissed = true;
    bootScreenEl.classList.add('is-done');
    triggerViewEnterAnim(titleView);
    setTimeout(() => bootScreenEl.classList.add('is-hidden'), 480);
  }

  if (bootScreenEl) {
    if (skipBootSplash) {
      bootDismissed = true;
      bootScreenEl.classList.add('is-hidden');
    } else {
      if (bootTipTextEl) {
        bootTipTextEl.textContent = BOOT_TIPS[Math.floor(Math.random() * BOOT_TIPS.length)];
      }
      const bootStartTs = performance.now();
      const MIN_BOOT_MS = 1050;
      let bootPct = 0;

      function tickBootLoader() {
        if (bootDismissed) return;
        const elapsed = performance.now() - bootStartTs;

        if (showroomLoadFailed) {
          if (bootStatusEl) bootStatusEl.textContent = showroomLoadMsg;
          if (bootSpinnerEl) bootSpinnerEl.style.visibility = 'hidden';
          if (bootErrorActionsEl) bootErrorActionsEl.classList.remove('hidden');
          requestAnimationFrame(tickBootLoader);
          return;
        }

        if (bootSpinnerEl) bootSpinnerEl.style.visibility = 'visible';
        if (bootErrorActionsEl) bootErrorActionsEl.classList.add('hidden');

        // Wait for REAL 3D car pack readiness before opening the curtain!
        const canFinish = showroomAssetsReady && elapsed >= MIN_BOOT_MS;
        const targetPct = canFinish ? 100 : (showroomAssetsReady ? 96 : Math.min(95, showroomLoadPct));
        bootPct += (targetPct - bootPct) * (canFinish ? 0.34 : 0.22);
        if (canFinish && bootPct > 98.8) bootPct = 100;
        const shown = Math.min(100, Math.max(0, Math.round(bootPct)));
        if (bootFillEl) bootFillEl.style.width = `${shown}%`;
        if (bootPctEl) bootPctEl.textContent = `${shown}%`;
        if (bootStatusEl) {
          bootStatusEl.textContent = (shown >= 99 && showroomAssetsReady)
            ? '3D 车模已装配完成 · 即将进入主界面'
            : showroomLoadMsg;
        }
        if (shown >= 100 && showroomAssetsReady) {
          setTimeout(finishBootSplashNow, 180);
          return;
        }
        requestAnimationFrame(tickBootLoader);
      }
      requestAnimationFrame(tickBootLoader);
    }
  }

  // =========================================================================
  // WebGL2 3D Showroom Setup
  // =========================================================================
  const showroomCanvas = document.getElementById('showroom-canvas');
  const titleCarPill = document.getElementById('title-car-pill');
  const showroom = window.KISAGarage3D ? window.KISAGarage3D.createShowroom(showroomCanvas, {
    onProgress(info) {
      if (!info) return;
      showroomLoadFailed = false;
      if (typeof info.pct === 'number') showroomLoadPct = Math.max(4, Math.min(96, info.pct));
      if (info.message) showroomLoadMsg = info.message;
      updateStageLoadPill();
    },
    onReady() {
      showroomAssetsReady = true;
      showroomLoadFailed = false;
      showroomLoadPct = 100;
      showroomLoadMsg = '3D 车模已就绪';
      updateStageLoadPill();
    },
    onError(errMsg) {
      showroomLoadFailed = true;
      showroomLoadMsg = `3D 车模下载受阻 (${errMsg || '网络波动'})，请点下方重试`;
      updateStageLoadPill();
    },
    onTitleCarCycle(modelKey) {
      const m = MODELS.find(x => x.id === modelKey);
      if (titleCarPill && m) titleCarPill.textContent = `🏎️ ${m.full}`;
    }
  }) : { bindDragElement: () => {}, setMode: () => {}, setCar: () => {}, retryLoad: () => {} };
  if (!window.KISAGarage3D) {
    showroomAssetsReady = true;
  }
  updateStageLoadPill();
  showroom.bindDragElement(document.getElementById('stage-drag-zone'));

  btnBootRetry?.addEventListener('click', () => {
    showroomLoadFailed = false;
    showroomLoadPct = 5;
    showroomLoadMsg = '正在重新连接下载 3D 车模包...';
    updateStageLoadPill();
    if (typeof showroom.retryLoad === 'function') showroom.retryLoad();
  });
  btnBootSkip?.addEventListener('click', () => {
    finishBootSplashNow();
  });
  stageLoadPillEl?.addEventListener('click', () => {
    if (!showroomLoadFailed) return;
    showroomLoadFailed = false;
    showroomLoadMsg = '正在重新下载 3D 车模包...';
    updateStageLoadPill();
    if (typeof showroom.retryLoad === 'function') showroom.retryLoad();
  });

  // =========================================================================
  // View Switching & i18n Application
  // =========================================================================
  const titleView = document.getElementById('title-view');
  const garageView = document.getElementById('garage-view');

  function applyI18n() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.getAttribute('data-i18n');
      if (k && t(k)) el.textContent = t(k);
    });
    const btnLang = document.getElementById('btn-lang');
    if (btnLang) btnLang.textContent = t('langBtn');
    const txtScript = document.getElementById('txt-ai-script');
    if (txtScript) txtScript.placeholder = t('codePh');
    renderTitleStatusBar();
    if (garageView.classList.contains('active')) renderGarageAll();
  }

  function renderTitleStatusBar() {
    const bar = document.getElementById('title-status-bar');
    const loadSub = document.getElementById('load-game-sub');
    const saves = loadSaves();
    const count = saves.filter(Boolean).length;
    if (loadSub) {
      loadSub.textContent = count > 0
        ? (lang === 'en' ? `${count}/3 save slots available` : `已有 ${count}/3 个存档可读取`)
        : t('btnLoadGameSub');
    }
    if (!bar) return;
    const gfxTxt = settings.gfx === 'low' ? (lang === 'en' ? 'Low GFX' : '流畅画质') : (lang === 'en' ? 'High GFX' : '高画质');
    bar.innerHTML = `<span>🏁 ${settings.laps} ${lang === 'en' ? 'Laps · Balanced Rules' : '圈正赛 · 随机天气平衡赛制'}</span><span>🔊 ${settings.volume}% · ${gfxTxt}</span>`;
  }

  function buildKineticHeroTitle() {
    const h1 = document.querySelector('#title-view .game-title');
    if (!h1) return;
    const raw = (h1.dataset.rawTitle || h1.textContent || '').trim();
    if (!raw) return;
    h1.dataset.rawTitle = raw;
    const dirs = [
      { x: '-64px', y: '-34px', r: '-14deg' },
      { x: '52px',  y: '-40px', r: '12deg'  },
      { x: '-58px', y: '34px',  r: '-10deg' },
      { x: '68px',  y: '28px',  r: '14deg'  },
      { x: '-44px', y: '-42px', r: '-12deg' },
      { x: '62px',  y: '-24px', r: '11deg'  }
    ];
    let ci = 0;
    h1.innerHTML = Array.from(raw).map(ch => {
      if (ch === ' ') return '<span class="ht-space"></span>';
      const d = dirs[ci % dirs.length];
      const delay = (0.06 + ci * 0.055).toFixed(3);
      ci++;
      return `<span class="ht-char" style="--cx:${d.x};--cy:${d.y};--cr:${d.r};--cd:${delay}s;">${ch}</span>`;
    }).join('');
  }

  function triggerViewEnterAnim(el) {
    if (!el) return;
    if (el === titleView) buildKineticHeroTitle();
    el.classList.remove('anim-enter');
    void el.offsetWidth;
    el.classList.add('anim-enter');
  }

  function openTitleView(instant) {
    const apply = () => {
      document.body.classList.remove('in-garage');
      garageView.classList.remove('active', 'anim-enter');
      titleView.classList.add('active');
      showroom.setMode('title');
      if (window.location.hash === '#garage') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      renderTitleStatusBar();
      triggerViewEnterAnim(titleView);
    };
    if (!instant && window.KISATransition && garageView.classList.contains('active')) {
      window.KISATransition.run({ kicker: 'MAIN MENU', title: '返回主界面', accent: '#38BDF8', onMid: apply });
    } else {
      apply();
    }
  }

  function openGarageView(loadedSeason, slotIdx, instant) {
    const apply = () => {
      activeSlot = clampNum(slotIdx, 0, 2, 0);
      writeLS(LS_ACTIVE_SLOT, activeSlot);
      season = normalizeSeason(loadedSeason);
      selTeamIdx = Math.min(selTeamIdx, season.teams.length - 1);
      selCarIdx = season.mode === 1 ? 0 : Math.min(selCarIdx, 1);

      document.body.classList.add('in-garage');
      titleView.classList.remove('active', 'anim-enter');
      garageView.classList.add('active');
      showroom.setMode('garage');
      renderGarageAll();
      triggerViewEnterAnim(garageView);
      setTimeout(runGarageTour, 540);
    };
    if (!instant && window.KISATransition && !garageView.classList.contains('active')) {
      window.KISATransition.run({ kicker: '3D GARAGE · SHOWROOM', title: '进入 3D 车库', accent: '#E11D48', onMid: apply });
    } else {
      apply();
    }
  }

  // =========================================================================
  // Garage Rendering
  // =========================================================================
  function getActiveTeam() {
    return season.teams[selTeamIdx] || season.teams[0];
  }
  function getActiveCar() {
    const tm = getActiveTeam();
    const idx = season.mode === 1 ? 0 : selCarIdx;
    return tm.cars[idx] || tm.cars[0];
  }
  function findHumanCar() {
    const mode = season.mode === 1 ? 1 : 2;
    for (let ti = 0; ti < season.teams.length; ti++) {
      const tm = season.teams[ti];
      for (let ci = 0; ci < mode; ci++) {
        if (tm.cars[ci] && tm.cars[ci].control === 'human') return { teamIdx: ti, carIdx: ci, team: tm, car: tm.cars[ci] };
      }
    }
    return null;
  }

  function syncShowroomToTeam() {
    const tm = getActiveTeam();
    if (!tm) return;
    showroom.setCar(tm.model, tm.primary, tm.accent);
    document.getElementById('stage-color-dot').style.background = tm.primary;
    document.getElementById('stage-team-name').textContent = tm.name;
    const stShort = document.getElementById('stage-team-short');
    if (stShort) {
      stShort.textContent = tm.short || '';
      stShort.style.display = tm.short ? '' : 'none';
    }
  }

  function renderGarageAll() {
    if (!season) return;
    const val = validateSeason(season);

    // Top bar
    document.getElementById('garage-slot-badge').textContent = lang === 'en' ? `SLOT ${activeSlot + 1}` : `存档 ${activeSlot + 1}`;
    const inpName = document.getElementById('inp-season-name');
    if (document.activeElement !== inpName) inpName.value = season.name;
    document.getElementById('btn-mode-1').classList.toggle('active', season.mode === 1);
    document.getElementById('btn-mode-2').classList.toggle('active', season.mode === 2);
    document.getElementById('sel-garage-laps').value = String(season.laps);
    document.getElementById('garage-count-lbl').textContent = lang === 'en'
      ? `${season.teams.length} Teams · ${val.totalCars} Cars`
      : `${season.teams.length} 队 · ${val.totalCars} 车`;

    const valPill = document.getElementById('garage-validation-pill');
    valPill.className = `validation-pill ${val.ok ? 'ok' : 'err'}`;
    valPill.textContent = val.ok
      ? (lang === 'en' ? '✓ Lineup Ready to Race' : '✓ 阵容校验通过，随时可以发车')
      : `⚠ ${val.errs[0]}${val.errs.length > 1 ? ` (+${val.errs.length - 1})` : ''}`;
    document.getElementById('btn-launch-race').disabled = !val.ok;

    // Left Roster
    const teamListEl = document.getElementById('team-list');
    teamListEl.innerHTML = '';
    const mode = season.mode === 1 ? 1 : 2;
    season.teams.forEach((tm, idx) => {
      const hasHuman = tm.cars.slice(0, mode).some(c => c.control === 'human');
      const card = document.createElement('div');
      card.className = `team-card${idx === selTeamIdx ? ' active' : ''}${val.teamErrors.has(idx) ? ' has-error' : ''}`;
      const srcTag = tm.driverSource === 'custom'
        ? `<span class="tc-tag is-custom">${lang === 'en' ? 'Custom AI' : '自定义代码'}</span>`
        : (tm.driverSource === 'season1'
          ? `<span class="tc-tag is-s1">S1:${tm.season1Team.toUpperCase()}</span>`
          : `<span class="tc-tag">${lang === 'en' ? 'Built-in' : '内置AI'}</span>`);
      const humanTag = hasHuman ? `<span class="tc-tag is-human">👤 ${lang === 'en' ? 'HUMAN' : '人类'}</span>` : '';
      card.innerHTML = `
        <span class="tc-bar" style="background:${tm.primary}"></span>
        <div class="tc-body">
          <div class="tc-name-row">
            <span class="tc-name">${escapeHtml(tm.name)}</span>
            <span class="tc-short">${escapeHtml(tm.short)}</span>
          </div>
          <div class="tc-tags">${srcTag}${humanTag}</div>
        </div>
      `;
      card.addEventListener('click', () => {
        selTeamIdx = idx;
        if (season.mode === 1) selCarIdx = 0;
        renderGarageAll();
      });
      teamListEl.appendChild(card);
    });
    document.getElementById('btn-add-team').disabled = season.teams.length >= 12;

    // Control mode summary banner
    const hInfo = findHumanCar();
    const sumEl = document.getElementById('control-mode-summary');
    if (hInfo) {
      sumEl.className = 'control-summary is-locked';
      sumEl.textContent = lang === 'en'
        ? `🔒 Human Locked: #${hInfo.car.num} ${hInfo.car.driver} (${hInfo.team.short}). All other ${val.totalCars - 1} cars run AI.`
        : `🔒 人类锁定模式：全局仅驾驶 #${hInfo.car.num} ${hInfo.car.driver}（${hInfo.team.short}），其余 ${val.totalCars - 1} 台全为 AI`;
    } else {
      sumEl.className = 'control-summary';
      sumEl.textContent = lang === 'en'
        ? '🤖 All-AI Mode: Press E in-race to freely test-drive & switch between any car.'
        : '🤖 全 AI 模式：进游戏后按 E 可随时点击任意赛车自由试驾，退出试驾自动交回 AI';
    }

    // Center Stage Team Controls
    const tm = getActiveTeam();
    syncShowroomToTeam();
    const inpTName = document.getElementById('inp-team-name');
    const inpTShort = document.getElementById('inp-team-short');
    const inpTPrin = document.getElementById('inp-team-principal');
    if (document.activeElement !== inpTName) inpTName.value = tm.name;
    if (document.activeElement !== inpTShort) inpTShort.value = tm.short;
    if (document.activeElement !== inpTPrin) inpTPrin.value = tm.principal;
    document.getElementById('btn-del-team').disabled = season.teams.length <= 1;

    // 6 Chassis switcher
    const chStrip = document.getElementById('chassis-strip');
    chStrip.innerHTML = '';
    MODELS.forEach(m => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `chassis-btn${tm.model === m.id ? ' active' : ''}`;
      b.textContent = m.label;
      b.addEventListener('click', () => {
        tm.model = m.id;
        syncShowroomToTeam();
        renderGarageAll();
      });
      chStrip.appendChild(b);
    });

    // Color swatches + color input
    const colStrip = document.getElementById('color-strip');
    colStrip.innerHTML = '';
    SWATCHES.forEach(hex => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `color-swatch${tm.primary.toUpperCase() === hex ? ' active' : ''}`;
      sw.style.background = hex;
      sw.title = hex;
      sw.addEventListener('click', () => {
        tm.primary = hex;
        tm.accent = hex;
        renderGarageAll();
      });
      colStrip.appendChild(sw);
    });
    const colInp = document.createElement('input');
    colInp.type = 'color';
    colInp.className = 'color-picker-inp';
    colInp.value = tm.primary;
    colInp.title = '自定义颜色';
    colInp.addEventListener('input', () => {
      tm.primary = colInp.value.toUpperCase();
      tm.accent = tm.primary;
      syncShowroomToTeam();
      renderGarageAll();
    });
    colStrip.appendChild(colInp);

    // Right Panel: Car #1 / Car #2 Tabs
    const tabsEl = document.getElementById('car-tabs-row');
    tabsEl.innerHTML = '';
    for (let ci = 0; ci < mode; ci++) {
      const c = tm.cars[ci];
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `car-tab-btn${ci === selCarIdx ? ' active' : ''}`;
      tb.innerHTML = `<span>${ci === 0 ? (lang === 'en' ? 'Car #1' : '1 号车') : (lang === 'en' ? 'Car #2' : '2 号车')} · #${escapeHtml(c.num)}</span>${c.control === 'human' ? '<span>👤</span>' : ''}`;
      tb.addEventListener('click', () => {
        selCarIdx = ci;
        renderGarageAll();
      });
      tabsEl.appendChild(tb);
    }

    // Active Car Editor
    const car = getActiveCar();
    const inpNum = document.getElementById('inp-car-num');
    const inpDrv = document.getElementById('inp-car-driver');
    if (document.activeElement !== inpNum) inpNum.value = car.num;
    if (document.activeElement !== inpDrv) inpDrv.value = car.driver;

    document.getElementById('btn-ctrl-ai').classList.toggle('active', car.control !== 'human');
    document.getElementById('btn-ctrl-human').classList.toggle('active', car.control === 'human');
    document.getElementById('ctrl-hint').textContent = car.control === 'human' ? t('ctrlHintHuman') : t('ctrlHintAI');

    // Stats allocator (0..4, sum = 10)
    const sum = STATS.reduce((acc, k) => acc + (Number(car.stats[k]) || 0), 0);
    const sumBadge = document.getElementById('stat-sum-badge');
    sumBadge.textContent = `${sum} / 10`;
    sumBadge.className = `sum-badge ${sum === 10 ? 'ok' : 'err'}`;

    const statsRows = document.getElementById('stats-rows');
    statsRows.innerHTML = '';
    const statLabels = t('statNames');
    STATS.forEach(k => {
      const v = Number(car.stats[k]) || 0;
      const row = document.createElement('div');
      row.className = 'stat-row';
      let pips = '';
      for (let p = 1; p <= 4; p++) pips += `<span class="stat-pip${p <= v ? ' on' : ''}"></span>`;
      row.innerHTML = `
        <span class="stat-lbl">${statLabels[k]}</span>
        <button type="button" class="stat-step" data-d="-1" ${v <= 0 ? 'disabled' : ''}>−</button>
        <div class="stat-pips">${pips}</div>
        <button type="button" class="stat-step" data-d="1" ${v >= 4 ? 'disabled' : ''}>+</button>
        <span class="stat-val">${v}</span>
      `;
      row.querySelectorAll('.stat-step').forEach(btn => {
        btn.addEventListener('click', () => {
          const d = Number(btn.dataset.d);
          car.stats[k] = clampNum(v + d, 0, 4, v);
          renderGarageAll();
        });
      });
      statsRows.appendChild(row);
    });

    // Skills
    const skillGrid = document.getElementById('skill-grid');
    skillGrid.innerHTML = '';
    SKILLS.forEach(sk => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `skill-btn${car.skill === sk.id ? ' active' : ''}`;
      b.innerHTML = `<span class="sk-ico">${sk.ico}</span><span>${lang === 'en' ? sk.en : sk.zh}</span>`;
      b.addEventListener('click', () => {
        car.skill = sk.id;
        renderGarageAll();
      });
      skillGrid.appendChild(b);
    });

    // F1 Starting Tire Strategy (Red Soft / Yellow Medium / White Hard)
    const startTireGrid = document.getElementById('start-tire-grid');
    if (startTireGrid) {
      startTireGrid.innerHTML = '';
      const defTire = selCarIdx === 0 ? 'soft' : 'hard';
      const curTire = (car.startTire === 'soft' || car.startTire === 'medium' || car.startTire === 'hard') ? car.startTire : defTire;
      [
        { id: 'soft',   lbl: '🔴 软胎 · 快(2圈)' },
        { id: 'medium', lbl: '🟡 中性 · 稳(3圈)' },
        { id: 'hard',   lbl: '⚪ 硬胎 · 久(4圈)' }
      ].forEach(tp => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `seg-btn${curTire === tp.id ? ' active' : ''}`;
        b.textContent = tp.lbl;
        b.addEventListener('click', () => {
          car.startTire = tp.id;
          renderGarageAll();
        });
        startTireGrid.appendChild(b);
      });
    }

    // AI Source section
    document.getElementById('btn-src-custom').classList.toggle('active', tm.driverSource === 'custom');
    document.getElementById('btn-src-s1').classList.toggle('active', tm.driverSource === 'season1');
    document.getElementById('btn-src-builtin').classList.toggle('active', tm.driverSource === 'builtin');
    document.getElementById('src-custom-pane').classList.toggle('hidden', tm.driverSource !== 'custom');
    document.getElementById('src-s1-pane').classList.toggle('hidden', tm.driverSource !== 'season1');
    document.getElementById('src-builtin-pane').classList.toggle('hidden', tm.driverSource !== 'builtin');

    // Season 1 preset dropdown
    const selS1 = document.getElementById('sel-s1-preset');
    if (selS1.options.length === 0) {
      DEFAULT_TEAMS.forEach(dt => {
        const s1 = getS1Latest(dt.id);
        const opt = document.createElement('option');
        opt.value = dt.id;
        opt.textContent = `${dt.name} (${s1 ? `v${s1.latest.version} · ${s1.modelLabel}` : '默认'})`;
        selS1.appendChild(opt);
      });
    }
    selS1.value = tm.season1Team || 'claude';
    const s1Info = getS1Latest(selS1.value);
    document.getElementById('s1-preset-info').textContent = s1Info
      ? `✅ 已绑定 ${s1Info.modelLabel} 决赛代码（v${s1Info.latest.version} · ${s1Info.latest.script.length} 字符）`
      : '';

    // Custom code textarea & status
    const txtScript = document.getElementById('txt-ai-script');
    if (document.activeElement !== txtScript) txtScript.value = tm.script || '';
    const stLbl = document.getElementById('script-status-lbl');
    const codeLen = (tm.script || '').trim().length;
    if (codeLen === 0) {
      stLbl.className = 'script-status';
      stLbl.textContent = lang === 'en' ? 'Empty (uses built-in AI)' : '未粘贴（将暂用内置 AI）';
    } else if (/\bdrive\s*\(/.test(tm.script)) {
      stLbl.className = 'script-status ok';
      stLbl.textContent = lang === 'en' ? `✓ drive() detected (${codeLen} chars)` : `✓ 已识别 drive() · ${codeLen} 字符`;
    } else {
      stLbl.className = 'script-status warn';
      stLbl.textContent = lang === 'en' ? `⚠ No drive() found (${codeLen} chars)` : `⚠ 未检测到 drive() (${codeLen} 字符)`;
    }
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  // =========================================================================
  // Garage Event Wiring
  // =========================================================================
  document.getElementById('btn-garage-back').addEventListener('click', openTitleView);
  document.getElementById('inp-season-name').addEventListener('input', e => { season.name = e.target.value; });
  document.getElementById('btn-mode-1').addEventListener('click', () => {
    season.mode = 1;
    selCarIdx = 0;
    // If human car was on car #2, clear it so hidden car isn't locked
    season.teams.forEach(tm => { if (tm.cars[1]) tm.cars[1].control = 'ai'; });
    renderGarageAll();
  });
  document.getElementById('btn-mode-2').addEventListener('click', () => {
    season.mode = 2;
    renderGarageAll();
  });
  document.getElementById('sel-garage-laps').addEventListener('change', e => {
    season.laps = Number(e.target.value) || 5;
    settings.laps = season.laps;
    writeLS(LS_LAPS, settings.laps);
  });

  document.getElementById('inp-team-name').addEventListener('input', e => {
    getActiveTeam().name = e.target.value;
    syncShowroomToTeam();
    renderGarageAll();
  });
  document.getElementById('inp-team-short').addEventListener('input', e => {
    getActiveTeam().short = e.target.value.trim().slice(0, 4);
    syncShowroomToTeam();
    renderGarageAll();
  });
  document.getElementById('inp-team-principal').addEventListener('input', e => {
    getActiveTeam().principal = e.target.value;
  });

  document.getElementById('btn-add-team').addEventListener('click', () => {
    if (season.teams.length >= 12) return;
    const idx = season.teams.length;
    const usedNums = new Set();
    season.teams.forEach(tm => tm.cars.forEach(c => usedNums.add(c.num)));
    const nextNum = () => {
      for (let n = 1; n <= 99; n++) {
        const s = String(n).padStart(2, '0');
        if (!usedNums.has(s)) { usedNums.add(s); return s; }
      }
      return '99';
    };
    const pal = SWATCHES[idx % SWATCHES.length];
    const mod = MODELS[idx % MODELS.length].id;
    season.teams.push({
      id: `team_${idx + 1}`,
      model: mod,
      name: lang === 'en' ? `Team ${idx + 1}` : `车队 ${idx + 1}`,
      short: `T${String(idx + 1).padStart(2, '0')}`,
      principal: lang === 'en' ? `Principal ${idx + 1}` : `领队 ${idx + 1}`,
      primary: pal,
      secondary: '#0F172A',
      accent: pal,
      driverSource: 'builtin',
      season1Team: mod,
      script: '',
      scriptVersion: 1,
      scriptNotes: '',
      pitQuotes: ['BOX BOX！进站换胎！'],
      cars: [
        { num: nextNum(), driver: `车手 ${idx * 2 + 1}`, stats: { speed: 3, stability: 2, handling: 3, charge: 2 }, skill: 'nitro', control: 'ai' },
        { num: nextNum(), driver: `车手 ${idx * 2 + 2}`, stats: { speed: 2, stability: 3, handling: 3, charge: 2 }, skill: 'shield', control: 'ai' }
      ]
    });
    selTeamIdx = season.teams.length - 1;
    selCarIdx = 0;
    renderGarageAll();
    showToast(lang === 'en' ? 'Added new team' : '已添加新车队');
  });

  document.getElementById('btn-del-team').addEventListener('click', () => {
    if (season.teams.length <= 1) return;
    season.teams.splice(selTeamIdx, 1);
    selTeamIdx = Math.max(0, selTeamIdx - 1);
    selCarIdx = 0;
    renderGarageAll();
    showToast(lang === 'en' ? 'Team removed' : '已删除该车队');
  });

  document.getElementById('inp-car-num').addEventListener('input', e => {
    getActiveCar().num = e.target.value.replace(/\D/g, '').slice(0, 2);
    renderGarageAll();
  });
  document.getElementById('inp-car-driver').addEventListener('input', e => {
    getActiveCar().driver = e.target.value;
    renderGarageAll();
  });

  document.getElementById('btn-ctrl-ai').addEventListener('click', () => {
    getActiveCar().control = 'ai';
    renderGarageAll();
  });
  document.getElementById('btn-ctrl-human').addEventListener('click', () => {
    // Enforce strictly ONE human-locked car across the entire grid
    season.teams.forEach(tm => tm.cars.forEach(c => { c.control = 'ai'; }));
    const car = getActiveCar();
    car.control = 'human';
    renderGarageAll();
    showToast(lang === 'en'
      ? `Locked #${car.num} ${car.driver} to Human control`
      : `已锁定 #${car.num} ${car.driver} 由人类全程驾驶（其余全为 AI）`);
  });

  // AI Source tabs
  document.getElementById('btn-src-custom').addEventListener('click', () => {
    getActiveTeam().driverSource = 'custom';
    renderGarageAll();
  });
  document.getElementById('btn-src-s1').addEventListener('click', () => {
    const tm = getActiveTeam();
    tm.driverSource = 'season1';
    const s1 = getS1Latest(tm.season1Team || 'claude');
    if (s1) {
      tm.script = s1.latest.script;
      tm.scriptVersion = s1.latest.version || 3;
      tm.scriptNotes = s1.latest.scriptNotes || '';
      tm.pitQuotes = s1.quotes;
    }
    renderGarageAll();
  });
  document.getElementById('btn-src-builtin').addEventListener('click', () => {
    getActiveTeam().driverSource = 'builtin';
    renderGarageAll();
  });

  document.getElementById('sel-s1-preset').addEventListener('change', e => {
    const tm = getActiveTeam();
    tm.season1Team = e.target.value;
    const s1 = getS1Latest(tm.season1Team);
    if (s1) {
      tm.script = s1.latest.script;
      tm.scriptVersion = s1.latest.version || 3;
      tm.scriptNotes = s1.latest.scriptNotes || '';
      tm.pitQuotes = s1.quotes;
    }
    renderGarageAll();
  });

  document.getElementById('btn-apply-s1-cars').addEventListener('click', () => {
    const tm = getActiveTeam();
    const s1 = getS1Latest(tm.season1Team || 'claude');
    if (!s1 || !Array.isArray(s1.latest.cars)) return;
    s1.latest.cars.forEach((sc, ci) => {
      if (!tm.cars[ci]) return;
      if (sc.driver) tm.cars[ci].driver = sc.driver;
      if (sc.stats) tm.cars[ci].stats = deepClone(sc.stats);
      if (sc.skill && SKILLS.some(sk => sk.id === sc.skill)) tm.cars[ci].skill = sc.skill;
    });
    renderGarageAll();
    showToast(lang === 'en' ? 'Synced Season 1 stats & skills' : '已同步该 AI 车队的加点、车手名与技能！');
  });

  // Smart Paste AI Code -> Auto-fills script, car stats, skills, driver names & quotes!
  function applyAiCodeInput(rawVal, showFeedback) {
    const tm = getActiveTeam();
    const parsed = parsePastedAiPack(rawVal);
    if (parsed && parsed.kind === 'json') {
      if (parsed.script) tm.script = parsed.script;
      if (parsed.principalQuote) tm.pitQuotes = [parsed.principalQuote, ...(tm.pitQuotes || []).filter(q => q !== parsed.principalQuote)].slice(0, 3);
      if (parsed.scriptNotes) tm.scriptNotes = parsed.scriptNotes;
      let appliedCars = 0;
      if (Array.isArray(parsed.cars)) {
        parsed.cars.forEach((sc, ci) => {
          if (!tm.cars[ci] || !sc) return;
          if (sc.driver) tm.cars[ci].driver = String(sc.driver).slice(0, 22);
          if (sc.stats) {
            const st = {};
            STATS.forEach(k => { st[k] = clampNum(Number(sc.stats[k]), 0, 4, tm.cars[ci].stats[k]); });
            tm.cars[ci].stats = st;
          }
          if (sc.skill && SKILLS.some(sk => sk.id === sc.skill)) tm.cars[ci].skill = sc.skill;
          appliedCars++;
        });
      }
      renderGarageAll();
      if (showFeedback) {
        showToast(lang === 'en'
          ? `Auto-imported AI JSON (${appliedCars} cars updated!)`
          : `✨ 自动识别 AI 数据包：代码 + ${appliedCars} 台车加点/技能已自动填入！`);
      }
    } else if (parsed && parsed.kind === 'js') {
      tm.script = parsed.script;
      renderGarageAll();
      if (showFeedback) showToast(lang === 'en' ? 'Detected drive() script!' : '✓ 已识别 drive(obs) 驾驶代码！');
    } else {
      tm.script = rawVal;
      renderGarageAll();
    }
  }

  const txtScriptEl = document.getElementById('txt-ai-script');
  txtScriptEl.addEventListener('paste', () => {
    setTimeout(() => applyAiCodeInput(txtScriptEl.value, true), 20);
  });
  txtScriptEl.addEventListener('change', () => applyAiCodeInput(txtScriptEl.value, true));
  txtScriptEl.addEventListener('input', () => {
    getActiveTeam().script = txtScriptEl.value;
    const stLbl = document.getElementById('script-status-lbl');
    const codeLen = txtScriptEl.value.trim().length;
    if (codeLen === 0) { stLbl.className = 'script-status'; stLbl.textContent = '未粘贴（将暂用内置 AI）'; }
    else if (/\bdrive\s*\(/.test(txtScriptEl.value)) { stLbl.className = 'script-status ok'; stLbl.textContent = `✓ 已识别 drive() · ${codeLen} 字符`; }
    else { stLbl.className = 'script-status warn'; stLbl.textContent = `⚠ 未检测到 drive() (${codeLen} 字符)`; }
  });

  document.getElementById('btn-import-script-file').addEventListener('click', () => {
    document.getElementById('inp-script-file').click();
  });
  document.getElementById('inp-script-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyAiCodeInput(String(reader.result || ''), true);
      e.target.value = '';
    };
    reader.readAsText(f);
  });
  document.getElementById('btn-clear-script').addEventListener('click', () => {
    getActiveTeam().script = '';
    renderGarageAll();
  });

  // Garage top-right "··· 更多" dropdown toggle
  const btnGarageMore = document.getElementById('btn-garage-more');
  const garageMoreMenu = document.getElementById('garage-more-menu');
  btnGarageMore?.addEventListener('click', e => {
    e.stopPropagation();
    garageMoreMenu?.classList.toggle('hidden');
  });
  document.addEventListener('click', () => garageMoreMenu?.classList.add('hidden'));

  // Import S1 / Import JSON / Export JSON / Save / Launch
  document.getElementById('btn-import-s1').addEventListener('click', () => {
    season = buildSeason1Lineup(season.name);
    selTeamIdx = 0; selCarIdx = 0;
    renderGarageAll();
    showToast(lang === 'en' ? 'Loaded Season 1 6-team grid' : '已载入第一届 6 大 AI 车队完整阵容！');
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(season, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kisa_season_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(lang === 'en' ? 'Exported lineup JSON' : '已导出阵容 JSON 文件');
  });

  document.getElementById('btn-import-json').addEventListener('click', () => {
    document.getElementById('inp-json-file').click();
  });
  document.getElementById('inp-json-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        season = normalizeSeason(parsed);
        selTeamIdx = 0; selCarIdx = 0;
        renderGarageAll();
        showToast(lang === 'en' ? 'Imported lineup JSON!' : '✅ 阵容 JSON 导入成功！');
      } catch (err) {
        showToast('❌ JSON 解析失败：' + err.message);
      }
      e.target.value = '';
    };
    reader.readAsText(f);
  });

  function persistCurrentSlot(silent) {
    const saves = loadSaves();
    saves[activeSlot] = {
      slot: activeSlot,
      name: season.name,
      savedAt: new Date().toISOString(),
      season: deepClone(season)
    };
    writeSaves(saves);
    writeLS(LS_ACTIVE_SLOT, activeSlot);
    writeLS(LS_CUSTOM, JSON.stringify(season));
    writeLS(LS_RULES, season.rules);
    writeLS(LS_LAPS, season.laps);
    if (!silent) {
      showToast(lang === 'en' ? `Saved to Slot ${activeSlot + 1}` : `💾 已保存到存档 ${activeSlot + 1}！`);
    }
  }

  document.getElementById('btn-save-slot').addEventListener('click', () => persistCurrentSlot(false));
  document.getElementById('btn-launch-race').addEventListener('click', () => {
    const val = validateSeason(season);
    if (!val.ok) {
      showToast('⚠ ' + val.errs[0]);
      return;
    }
    persistCurrentSlot(true);
    try { showroom.destroy(); } catch (_) {}
    const raceUrl = `game.html?season=custom&rules=S2_BALANCED&laps=${season.laps}&mode=${season.mode}`;
    if (window.KISATransition) {
      window.KISATransition.navigate(raceUrl, { kicker: 'STARTING GRID', title: '发车格集结 · 即将开赛', accent: '#E11D48' });
    } else {
      window.location.href = raceUrl;
    }
  });

  function runSlotsTour() {
    if (!window.KISATutorial || window.KISATutorial.isDone('slots')) return;
    window.KISATutorial.start('slots', [
      {
        selector: '#slots-modal .slot-card:nth-child(1)',
        title: '📂 官方体验存档：视频中比赛参数',
        desc: '1 号槽位已为你预置好视频同款 6 大 AI 车队决赛参数，想直接体验一把点右侧「读取」即可进车库开跑！'
      },
      {
        selector: '#slots-modal .slot-card:nth-child(2)',
        title: '✨ 自由空存档位（2 / 3 号槽）',
        desc: '其余两个空槽位专门留给你自由折腾，随时可以新建自己的车队、自定义 AI 代码或亲自上场手操。'
      },
      {
        selector: '#slots-modal .slot-card:nth-child(1) .slot-btns',
        title: '🏁 选择存档进入 3D 车库',
        desc: '点击任意槽位右侧的「读取」或「新建」就会进入 3D 车库。说明看完啦，点完成开始选档吧！',
        doneText: '✅ 知道了，去选存档'
      }
    ]);
  }

  function runGarageTour() {
    if (!window.KISATutorial || window.KISATutorial.isDone('garage')) return;
    if (!garageView.classList.contains('active')) return;
    window.KISATutorial.start('garage', [
      {
        selector: '.garage-left',
        title: '🏎️ 左侧 · 参赛车队列表',
        desc: '这里管理全部参赛车队（支持 1~12 支自由增删），点选任意车队就能在中央 3D 展台查看并编辑它的赛车。'
      },
      {
        selector: '.stage-bottom-bar',
        title: '🎨 中央 · 3D 展台与涂装车漆',
        desc: '鼠标拖拽展台上的赛车可 360° 欣赏；下方可改车队名称、可选简称、金属车漆和 6 款赛车造型。'
      },
      {
        selector: '.car-editor-section',
        title: '⚙️ 右侧 · 人类/AI 切换与 10 点加点',
        desc: '可切换 1/2 号车，设为「AI 驾驶」或「人类锁定亲自开」；自由分配极速/稳定/操控/充能共 10 点并选专属技能。'
      },
      {
        selector: '.ai-source-section',
        title: '🤖 AI 驾驶代码导入区',
        desc: '支持直接粘贴 GPT / Claude / DeepSeek 等大模型写的驾驶代码，也可以一键切换第一届决赛代码或游戏内置 AI。'
      },
      {
        selector: '.garage-topbar',
        title: '🚦 顶栏 · 赛制切换与发车开赛',
        desc: '顶部可切换每队 1 车 / 2 车模式与比赛圈数；调好后点「保存」，再点红色「发车开赛」即可进入 3D 赛道！',
        doneText: '✅ 明白，开始配车！'
      }
    ]);
  }

  // =========================================================================
  // Modals: Save/Load Slots, Settings, Help, Quit
  // =========================================================================
  function closeAllModals() {
    ['slots-modal', 'settings-modal', 'help-modal', 'quit-modal'].forEach(id => {
      document.getElementById(id).classList.add('hidden');
    });
  }

  function openSlotsModal(mode) {
    // mode: 'new' | 'load'
    closeAllModals();
    const el = document.getElementById('slots-modal');
    const saves = loadSaves();
    const isNew = mode === 'new';
    const title = isNew
      ? (lang === 'en' ? '▶ New Game — Choose Save Slot' : '▶ 开始新游戏 · 选择存档槽位')
      : (lang === 'en' ? '📂 Load Saved Game' : '📂 读取存档');
    const sub = isNew
      ? (lang === 'en' ? 'Pick an empty slot or overwrite an existing slot to enter the 3D Garage.' : '选择一个空槽位，或覆盖已有存档后进入 3D 车库配车。')
      : (lang === 'en' ? 'Select a saved slot to restore your teams and AI scripts.' : '选择要读取的存档，恢复上次保存的各车队配置与 AI 代码。');

    let cardsHtml = '';
    for (let i = 0; i < 3; i++) {
      const sv = saves[i];
      if (sv && sv.season) {
        const s = sv.season;
        const m = s.mode === 1 ? 1 : 2;
        const totalC = (s.teams || []).length * m;
        const whenRaw = typeof sv.savedAt === 'number' ? new Date(sv.savedAt).toISOString() : String(sv.savedAt || '');
        const when = whenRaw.replace('T', ' ').slice(0, 16);
        const ruleLbl = '随机天气';
        cardsHtml += `
          <div class="slot-card">
            <div class="slot-info">
              <div class="slot-title">${lang === 'en' ? `Slot ${i + 1}` : `存档 ${i + 1}`} · ${escapeHtml(sv.name || s.name)}</div>
              <div class="slot-meta">${(s.teams || []).length} 队 / ${totalC} 车 · 每队${m}车 · ${ruleLbl} ${s.laps || 5}圈 · ${when}</div>
            </div>
            <div class="slot-btns">
              ${isNew
                ? `<button class="g-btn is-launch" data-act="new-s1" data-slot="${i}">覆盖(6队预设)</button>
                   <button class="g-btn" data-act="new-blank" data-slot="${i}">覆盖(双队开局)</button>`
                : `<button class="g-btn is-launch" data-act="load" data-slot="${i}">读取进入车库</button>
                   <button class="g-btn is-danger-ghost" data-act="del" data-slot="${i}">🗑️</button>`}
            </div>
          </div>`;
      } else {
        cardsHtml += `
          <div class="slot-card">
            <div class="slot-info">
              <div class="slot-title">${lang === 'en' ? `Slot ${i + 1} · Empty` : `存档 ${i + 1} · 空槽位`}</div>
              <div class="slot-meta">${lang === 'en' ? 'No saved data yet' : '尚未保存任何车队阵容'}</div>
            </div>
            <div class="slot-btns">
              ${isNew
                ? `<button class="g-btn is-launch" data-act="new-s1" data-slot="${i}">第一届6队开局</button>
                   <button class="g-btn" data-act="new-blank" data-slot="${i}">玩家+AI双队开局</button>`
                : `<button class="g-btn" disabled>空</button>`}
            </div>
          </div>`;
      }
    }

    el.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <div class="modal-title">${title}</div>
            <div class="modal-sub">${sub}</div>
          </div>
          <button class="g-btn" id="btn-slots-x" type="button">✖</button>
        </div>
        <div class="slots-list">${cardsHtml}</div>
      </div>`;
    el.classList.remove('hidden');

    el.querySelector('#btn-slots-x').addEventListener('click', closeAllModals);
    setTimeout(runSlotsTour, 260);
    el.querySelectorAll('[data-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.slot);
        const act = btn.dataset.act;
        if (act === 'new-s1') {
          const s = buildSeason1Lineup();
          closeAllModals();
          openGarageView(s, slot);
          persistCurrentSlot(true);
        } else if (act === 'new-blank') {
          const s = buildStarterLineup();
          closeAllModals();
          openGarageView(s, slot);
          persistCurrentSlot(true);
        } else if (act === 'load') {
          const sv = loadSaves()[slot];
          if (sv && sv.season) {
            closeAllModals();
            openGarageView(sv.season, slot);
            showToast(`已读取存档 ${slot + 1}`);
          }
        } else if (act === 'del') {
          const arr = loadSaves();
          arr[slot] = null;
          writeSaves(arr);
          openSlotsModal('load');
          renderTitleStatusBar();
          showToast(`已删除存档 ${slot + 1}`);
        }
      });
    });
  }

  function openSettingsModal() {
    closeAllModals();
    const el = document.getElementById('settings-modal');
    el.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <div class="modal-title">⚙️ ${lang === 'en' ? 'Game Settings' : '游戏设置'}</div>
          <button class="g-btn" id="btn-set-x" type="button">✖</button>
        </div>
        <div class="set-row">
          <span class="set-lbl">${lang === 'en' ? 'Default Race Laps' : '默认比赛圈数'}</span>
          <div class="seg-group">
            ${[3, 5, 8].map(n => `<button type="button" class="seg-btn${settings.laps === n ? ' active' : ''}" data-set-laps="${n}">${n} 圈</button>`).join('')}
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">🎵 ${lang === 'en' ? 'Background Music' : '背景音乐音量'}</span>
          <div class="set-vol-wrap">
            <input type="range" id="inp-set-bgm" min="0" max="100" value="${settings.bgmVol}" />
            <span id="lbl-set-bgm" style="min-width:38px;font-weight:900;color:#38bdf8;">${settings.bgmVol}%</span>
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">🔊 ${lang === 'en' ? 'Engine & SFX Volume' : '引擎与赛事音效'}</span>
          <div class="set-vol-wrap">
            <input type="range" id="inp-set-vol" min="0" max="100" value="${settings.volume}" />
            <span id="lbl-set-vol" style="min-width:38px;font-weight:900;color:#fde047;">${settings.volume}%</span>
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">🎮 ${lang === 'en' ? 'Steering Sensitivity' : '转向灵敏度'}</span>
          <div class="set-vol-wrap">
            <input type="range" id="inp-set-sens" min="50" max="160" step="5" value="${Math.round(settings.steerSens * 100)}" />
            <span id="lbl-set-sens" style="min-width:42px;font-weight:900;color:#6ee7b7;">${settings.steerSens.toFixed(2)}x</span>
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">📳 ${lang === 'en' ? 'Vibration Feedback' : '震动反馈 (手机)'}</span>
          <div class="seg-group">
            <button type="button" class="seg-btn${settings.vibration === 'on' ? ' active' : ''}" data-set-vib="on">开启</button>
            <button type="button" class="seg-btn${settings.vibration === 'off' ? ' active' : ''}" data-set-vib="off">关闭</button>
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">${lang === 'en' ? '3D Graphics Quality' : '3D 画质档位'}</span>
          <div class="seg-group">
            <button type="button" class="seg-btn${settings.gfx === 'high' ? ' active' : ''}" data-set-gfx="high">高画质 (阴影2K · MSAA 4x)</button>
            <button type="button" class="seg-btn${settings.gfx === 'low' ? ' active' : ''}" data-set-gfx="low">流畅省电 (阴影1K · 1x DPR)</button>
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">${lang === 'en' ? 'Touch Gamepad (Mobile)' : '手机触屏手柄'}</span>
          <div class="seg-group">
            <button type="button" class="seg-btn${settings.touch === 'auto' ? ' active' : ''}" data-set-touch="auto">自动识别</button>
            <button type="button" class="seg-btn${settings.touch === 'on' ? ' active' : ''}" data-set-touch="on">始终开启 (预览)</button>
            <button type="button" class="seg-btn${settings.touch === 'off' ? ' active' : ''}" data-set-touch="off">关闭</button>
          </div>
        </div>
        <div class="set-row">
          <span class="set-lbl">${lang === 'en' ? 'Language' : '界面语言'}</span>
          <div class="seg-group">
            <button type="button" class="seg-btn${lang === 'zh' ? ' active' : ''}" data-set-lang="zh">简体中文</button>
            <button type="button" class="seg-btn${lang === 'en' ? ' active' : ''}" data-set-lang="en">English</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="g-btn" id="btn-set-reset-tour" type="button">🎓 重置新手引导</button>
          <button class="g-btn is-launch" id="btn-set-done" type="button">${lang === 'en' ? 'Done' : '完成保存'}</button>
        </div>
      </div>`;
    el.classList.remove('hidden');

    const closeAndSync = () => { closeAllModals(); renderTitleStatusBar(); };
    el.querySelector('#btn-set-x').addEventListener('click', closeAndSync);
    el.querySelector('#btn-set-done').addEventListener('click', closeAndSync);
    el.querySelector('#btn-set-reset-tour')?.addEventListener('click', () => {
      window.KISATutorial?.resetAll();
      showToast('🎓 已重置新手引导，下次进入存档/车库/正赛将重新演示！');
    });
    el.querySelectorAll('[data-set-rule]').forEach(b => b.addEventListener('click', () => {
      settings.rules = b.dataset.setRule; writeLS(LS_RULES, settings.rules); openSettingsModal();
    }));
    el.querySelectorAll('[data-set-laps]').forEach(b => b.addEventListener('click', () => {
      settings.laps = Number(b.dataset.setLaps); writeLS(LS_LAPS, settings.laps); openSettingsModal();
    }));
    el.querySelectorAll('[data-set-gfx]').forEach(b => b.addEventListener('click', () => {
      settings.gfx = b.dataset.setGfx; writeLS(LS_GFX, settings.gfx); openSettingsModal();
    }));
    el.querySelectorAll('[data-set-touch]').forEach(b => b.addEventListener('click', () => {
      settings.touch = b.dataset.setTouch; writeLS(LS_TOUCH, settings.touch); openSettingsModal();
    }));
    el.querySelectorAll('[data-set-vib]').forEach(b => b.addEventListener('click', () => {
      settings.vibration = b.dataset.setVib; writeLS(LS_VIB, settings.vibration);
      if (settings.vibration === 'on') window.KISABgm?.vibrate(25);
      openSettingsModal();
    }));
    el.querySelectorAll('[data-set-lang]').forEach(b => b.addEventListener('click', () => {
      lang = b.dataset.setLang; writeLS(LS_LANG, lang);
      const h1 = document.querySelector('#title-view .game-title');
      if (h1) delete h1.dataset.rawTitle;
      applyI18n(); openSettingsModal();
    }));
    const bgmInp = el.querySelector('#inp-set-bgm');
    bgmInp?.addEventListener('input', () => {
      settings.bgmVol = Number(bgmInp.value);
      writeLS(LS_BGM_VOL, settings.bgmVol);
      window.KISABgm?.setVolume(settings.bgmVol);
      el.querySelector('#lbl-set-bgm').textContent = `${settings.bgmVol}%`;
    });
    const sensInp = el.querySelector('#inp-set-sens');
    sensInp?.addEventListener('input', () => {
      settings.steerSens = Math.round(Number(sensInp.value)) / 100;
      writeLS(LS_STEER_SENS, settings.steerSens.toFixed(2));
      el.querySelector('#lbl-set-sens').textContent = `${settings.steerSens.toFixed(2)}x`;
    });
    const volInp = el.querySelector('#inp-set-vol');
    volInp.addEventListener('input', () => {
      settings.volume = Number(volInp.value);
      writeLS(LS_VOLUME, settings.volume);
      el.querySelector('#lbl-set-vol').textContent = `${settings.volume}%`;
      renderTitleStatusBar();
    });
  }

  function openHelpModal() {
    closeAllModals();
    const el = document.getElementById('help-modal');
    el.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <div class="modal-title">📖 怎么玩 / 怎么让 AI 写赛车代码</div>
          <button class="g-btn" id="btn-help-x" type="button">✖</button>
        </div>
        <div class="help-list">
          <div><b>① 获取赛题提示词：</b>点击下方按钮复制或打开 <code>ai_codes/AI参赛提示词模板.md</code>，直接发给任意大模型（Claude、GPT、Gemini、DeepSeek、Grok、豆包、Qwen 等）。</div>
          <div><b>② 粘贴回 3D 车库：</b>进入「开始游戏」→ 选择车队 → 切换到「粘贴 AI 代码」，把 AI 的整段回复直接粘贴进代码框，系统会自动提取 <code>drive(obs)</code> 脚本、1/2 号车 10 点属性加点、技能与进站台词。</div>
          <div><b>③ 人类驾驶 vs 全 AI 自由试驾：</b>在车库里可将任意 1 台车设为「👤 人类锁定驾驶」（全局锁定只开这台车，其余全为 AI）；若全场均为 AI，进游戏后可按 <b>E 键</b> 或点左侧排名随时接管/切换任意赛车试驾，退出试驾立即交回 AI 接管。</div>
          <div><b>④ S2 平衡版核心机制：</b>随机天气（55% 降雨概率，分小/中/暴雨）、仅暴雨小概率触发红旗、轮胎低于 30% 会出现明显性能悬崖，1 套胎跑不完 5 圈，进站换胎时机非常关键！</div>
          <div><b>⑤ 驾驶键位（地平线式手操 + 6速手自一体变速箱）：</b><code>W/↑</code> 油门 · <code>S/↓</code> 行进中刹车、停稳自动倒车 · <code>A/D</code> 或方向键转向 · <code>Space 空格</code> 手刹漂移（集满漂移条松手刹出弯小喷）· <code>E</code> 释放技能 · <code>Shift</code> 升档 / <code>Ctrl</code> 降档（按一下自动切手动挡 MT）· <code>R</code> 切换回自动挡 AT · <code>B</code> 进站 · <code>C</code> 切视角 · <code>T</code> 全AI模式接管/退出试驾。</div>
        </div>
        <div class="modal-actions">
          <button class="g-btn is-save" id="btn-copy-prompt" type="button">📋 一键复制 AI 参赛提示词</button>
          <a class="g-btn" href="ai_codes/AI参赛提示词模板.md" target="_blank" rel="noopener" style="text-decoration:none;">🔗 打开提示词文件</a>
          <button class="g-btn is-launch" id="btn-help-close" type="button">我知道了</button>
        </div>
      </div>`;
    el.classList.remove('hidden');

    el.querySelector('#btn-help-x').addEventListener('click', closeAllModals);
    el.querySelector('#btn-help-close').addEventListener('click', closeAllModals);
    el.querySelector('#btn-copy-prompt').addEventListener('click', async () => {
      try {
        const text = await fetch('ai_codes/AI参赛提示词模板.md').then(r => r.text());
        await navigator.clipboard.writeText(text);
        showToast('✅ 已复制完整 AI 参赛提示词，直接发给 AI 即可！');
      } catch (_) {
        showToast('请点击「打开提示词文件」手动复制');
      }
    });
  }

  function openQuitModal() {
    closeAllModals();
    const el = document.getElementById('quit-modal');
    el.innerHTML = `
      <div class="modal-card" style="width:min(440px,92vw);text-align:center;">
        <div class="modal-title">🚪 ${lang === 'en' ? 'Quit KISA Racing?' : '确定要退出游戏吗？'}</div>
        <div class="modal-sub">${lang === 'en' ? 'Your saved slots in browser storage remain safe.' : '已保存的存档会安全保留在浏览器本地，下次打开可继续读取。'}</div>
        <div class="modal-actions" style="justify-content:center;margin-top:8px;">
          <button class="g-btn" id="btn-quit-cancel" type="button">${lang === 'en' ? 'Cancel' : '取消'}</button>
          <button class="g-btn is-danger-ghost" id="btn-quit-confirm" type="button">${lang === 'en' ? 'Quit Game' : '确认退出'}</button>
        </div>
      </div>`;
    el.classList.remove('hidden');
    el.querySelector('#btn-quit-cancel').addEventListener('click', closeAllModals);
    el.querySelector('#btn-quit-confirm').addEventListener('click', () => {
      window.close();
      el.innerHTML = `
        <div class="modal-card" style="width:min(440px,92vw);text-align:center;">
          <div class="modal-title">🏁 感谢游玩 KISA Racing！</div>
          <div class="modal-sub">游戏已安全退出，现在可以关闭当前浏览器标签页。</div>
          <div class="modal-actions" style="justify-content:center;margin-top:8px;">
            <button class="g-btn is-launch" id="btn-quit-return" type="button">返回主菜单</button>
          </div>
        </div>`;
      el.querySelector('#btn-quit-return').addEventListener('click', closeAllModals);
    });
  }

  // Click backdrop to close modals
  ['slots-modal', 'settings-modal', 'help-modal', 'quit-modal'].forEach(id => {
    document.getElementById(id).addEventListener('click', e => {
      if (e.target.id === id) closeAllModals();
    });
  });

  // =========================================================================
  // Title Screen Button Wiring
  // =========================================================================
  document.getElementById('btn-lang').addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    writeLS(LS_LANG, lang);
    applyI18n();
  });
  document.getElementById('btn-new-game').addEventListener('click', () => openSlotsModal('new'));
  document.getElementById('btn-load-game').addEventListener('click', () => openSlotsModal('load'));
  document.getElementById('btn-quick-s1').addEventListener('click', () => {
    try { showroom.destroy(); } catch (_) {}
    const url = `game.html?season=s1&rules=S2_BALANCED&laps=${settings.laps}`;
    if (window.KISATransition) {
      window.KISATransition.navigate(url, { kicker: 'QUICK GRAND PRIX', title: 'AI 竞速大战 · 正在进场', accent: '#E11D48' });
    } else {
      window.location.href = url;
    }
  });
  document.getElementById('btn-test-arena').addEventListener('click', () => {
    try { showroom.destroy(); } catch (_) {}
    const hasCustom = !!readLS(LS_CUSTOM, '');
    const sParam = hasCustom ? 'custom' : 's1';
    const url = `game.html?arena=test&season=${sParam}&rules=S2_BALANCED`;
    if (window.KISATransition) {
      window.KISATransition.navigate(url, { kicker: 'PROVING GROUND', title: '科目三试车场', accent: '#F59E0B' });
    } else {
      window.location.href = url;
    }
  });
  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-help').addEventListener('click', openHelpModal);
  document.getElementById('btn-quit').addEventListener('click', openQuitModal);

  document.getElementById('btn-rotate-dismiss')?.addEventListener('click', () => {
    document.body.classList.add('rotate-dismissed');
  });

  // Initialize!
  applyI18n();
  window.KISABgm?.play('menu', 0.9);
  if (window.location.hash === '#garage') {
    const saves = loadSaves();
    const curSave = saves[activeSlot] && saves[activeSlot].season;
    let fallback = null;
    try { const raw = localStorage.getItem(LS_CUSTOM); if (raw) fallback = JSON.parse(raw); } catch (_) {}
    openGarageView(curSave || fallback || buildSeason1Lineup(), activeSlot, true);
  } else if (skipBootSplash) {
    triggerViewEnterAnim(titleView);
  }
})();
