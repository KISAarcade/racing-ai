// E:\KISA_racing\js\sim.js
// Deterministic 60Hz Racing Simulation:
// - 6 AI Teams x 2 Cars = 12 Racers (Claude, DeepSeek, GPT, Gemini, Grok, Doubao)
// - 0~4 Stat Allocation (Sum = 10: Speed, Stability, Handling, SkillCharge)
// - 1 Immutable Skill per Car (Nitro, EMP 1s, Homing Missile, Shield 5s, Triple Banana 1.5s)
// - Pure Probability Smoke & Fire (No HP bars! Scaled by Stability 0~4)
// - F1 Tire Wear Curve (worn tires slide + up to -30% forced top speed penalty)
// - Team Shared 3 Pit-Stop Script Upgrade Quotas + Time-Converted Pit Wait Progress Bar
// - Rescue Helicopter Airlift for Fire/Stuck Cars

window.KISASim = (function () {
  'use strict';

  const SKILLS = {
    // Balance pass 2026-12: nitro nerfed, missile/emp/shield buffed (verified with headless sims)
    nitro:   { id: 'nitro',   name: '氮气加速', icon: '⚡', baseCd: 19.5, color: '#38BDF8' },
    emp:     { id: 'emp',     name: '电磁干扰', icon: '🌐', baseCd: 12.8, color: '#22D3EE' },
    missile: { id: 'missile', name: '追踪导弹', icon: '🚀', baseCd: 7.3, color: '#FB7185' },
    shield:  { id: 'shield',  name: '霸体护盾', icon: '🛡️', baseCd: 20.3, color: '#FBBF24' },
    banana:  { id: 'banana',  name: '香蕉三连', icon: '🍌', baseCd: 32.0, color: '#FACC15' }
  };

  // Neutral Race Control / Track Broadcast metadata (no hardcoded AI persona names)
  const REFEREE_META = {
    id: 'race_control',
    name: '赛事广播',
    short: '赛事广播',
    principal: '赛事广播',
    primary: '#38BDF8',
    secondary: '#0F172A',
    accent: '#BAE6FD'
  };

  // 6 Official Racing AI Teams (2 cars each = 12 cars, exact 10-point stat sum with 0~4 range)
  const TEAMS_CONFIG = [
    {
      id: 'claude',
      name: 'Claude 车队',
      short: 'CLD',
      principal: 'Claude 小姐',
      primary: '#F27D42',
      secondary: '#FFF5EB',
      accent: '#FFB347',
      pitQuotes: [
        'BOX BOX！走线数据本小姐算清楚了，进来换胎改脚本！',
        '轮胎抓地力掉下临界线了，进站微调 Apex 前瞻参数！'
      ],
      scriptVersion: 1,
      scriptNotes: 'v1 循迹刹车 + 弯心切线 + 导弹贴脸<16m秒开盾弹反',
      cars: [
        { num: '01', driver: 'Claude-1 (小克)', stats: { speed: 3, stability: 2, handling: 4, charge: 1 }, skill: 'shield', style: { apexBias: 1.0, brakeMargin: 0.98, aggro: 0.65 } },
        { num: '02', driver: 'Claude-2 (护卫)', stats: { speed: 2, stability: 2, handling: 3, charge: 3 }, skill: 'emp',    style: { apexBias: 0.85, brakeMargin: 1.0, aggro: 0.80 } }
      ]
    },
    {
      id: 'deepseek',
      name: 'DeepSeek 车队',
      short: 'DSK',
      principal: '大肥鱼',
      primary: '#2563EB',
      secondary: '#E0F2FE',
      accent: '#38BDF8',
      pitQuotes: [
        'BOX BOX 呀～泥地弯反打方向盘的公式我想通啦！',
        '小肥鱼快进站换新胎！顺便把香蕉皮布雷角度改准一点！'
      ],
      scriptVersion: 1,
      scriptNotes: 'v1 泥地滑移角补偿 + 出弯顶点氮气爆发 + 弯心封路布雷',
      cars: [
        { num: '11', driver: 'DeepSeek-1 (大肥鱼)', stats: { speed: 3, stability: 1, handling: 4, charge: 2 }, skill: 'nitro',  style: { apexBias: 1.05, brakeMargin: 0.96, aggro: 0.82 } },
        { num: '12', driver: 'DeepSeek-2 (小肥鱼)', stats: { speed: 2, stability: 2, handling: 2, charge: 4 }, skill: 'banana', style: { apexBias: 0.92, brakeMargin: 1.02, aggro: 0.75 } }
      ]
    },
    {
      id: 'gpt',
      name: 'GPT 车队',
      short: 'GPT',
      principal: 'GPT 白龙',
      primary: '#10B981',
      secondary: '#ECFDF5',
      accent: '#34D399',
      pitQuotes: [
        '经综合评估磨损斜率与期望收益，执行进站策略（注：稳健优先）。',
        'BOX BOX。正在重构二号车导弹提前量预测模型。'
      ],
      scriptVersion: 1,
      scriptNotes: 'v1 六边形稳健控制律 + 碰撞规避叠甲 + 直线锁定点射',
      cars: [
        { num: '04', driver: 'GPT-1 (白龙)', stats: { speed: 3, stability: 3, handling: 3, charge: 1 }, skill: 'shield',  style: { apexBias: 0.90, brakeMargin: 1.03, aggro: 0.55 } },
        { num: '05', driver: 'GPT-2 (智算)', stats: { speed: 3, stability: 2, handling: 2, charge: 3 }, skill: 'missile', style: { apexBias: 0.88, brakeMargin: 1.01, aggro: 0.72 } }
      ]
    },
    {
      id: 'gemini',
      name: 'Gemini 车队',
      short: 'GEM',
      principal: '哈基米',
      primary: '#8B5CF6',
      secondary: '#F3E8FF',
      accent: '#C084FC',
      pitQuotes: [
        '太震撼了喵！快进维修区换软胎，下一圈绝对全场紫圈喵！',
        'BOX BOX 喵！电磁脉冲充能逻辑已升级完毕！'
      ],
      scriptVersion: 1,
      scriptNotes: 'v1 多模态扇区自适应前瞻 + 混战人群中心 EMP 控场',
      cars: [
        { num: '07', driver: 'Gemini-1 (哈基米)', stats: { speed: 3, stability: 1, handling: 3, charge: 3 }, skill: 'nitro', style: { apexBias: 0.96, brakeMargin: 0.97, aggro: 0.78 } },
        { num: '08', driver: 'Gemini-2 (双子)',   stats: { speed: 2, stability: 3, handling: 2, charge: 3 }, skill: 'emp',   style: { apexBias: 0.86, brakeMargin: 1.00, aggro: 0.76 } }
      ]
    },
    {
      id: 'grok',
      name: 'Grok 车队',
      short: 'GRK',
      principal: 'Grok 大小姐',
      primary: '#EF4444',
      secondary: '#1F2937',
      accent: '#F59E0B',
      pitQuotes: [
        '刹车是什么垃圾代码？！进站把极速阈值拉满！Grok 全油门！',
        'BOX BOX！0稳定又怎样？只要导弹轰得够快就没人能超本小姐！'
      ],
      scriptVersion: 1,
      scriptNotes: 'v1 0稳定亡命徒满油门狂飙 + 见人就轰导弹（高起火风险！）',
      cars: [
        { num: '09', driver: 'Grok-1 (火星狂飙)', stats: { speed: 4, stability: 0, handling: 2, charge: 4 }, skill: 'missile', style: { apexBias: 0.82, brakeMargin: 0.90, aggro: 0.98 } },
        { num: '10', driver: 'Grok-2 (星舰尾流)', stats: { speed: 4, stability: 0, handling: 3, charge: 3 }, skill: 'nitro',   style: { apexBias: 0.88, brakeMargin: 0.92, aggro: 0.95 } }
      ]
    },
    {
      id: 'doubao',
      name: '豆包 车队',
      short: 'DB',
      principal: '豆包',
      primary: '#06B6D4',
      secondary: '#ECFEFF',
      accent: '#22D3EE',
      pitQuotes: [
        '进站咯进站咯！换上崭新轮胎，发卡弯继续请大家吃香蕉！',
        'BOX BOX！刚学了一招晚刹车超车脚本，马上试试看！'
      ],
      scriptVersion: 1,
      scriptNotes: 'v1 防守反击卡内线 + 发卡弯精准三连香蕉阵',
      cars: [
        { num: '15', driver: '豆包-1', stats: { speed: 3, stability: 2, handling: 2, charge: 3 }, skill: 'banana',  style: { apexBias: 0.90, brakeMargin: 1.00, aggro: 0.74 } },
        { num: '16', driver: '豆包-2', stats: { speed: 2, stability: 3, handling: 3, charge: 2 }, skill: 'missile', style: { apexBias: 0.94, brakeMargin: 1.01, aggro: 0.70 } }
      ]
    }
  ];

  // ===== Balance constants (tuned with headless sims, see backup folder for the old values) =====
  const SPEED_TOP_PER_PT = 1.3;                       // m/s top speed per speed point (old 1.95)
  const SPEED_TOP_BASE = 46.8 + 2.5 * (1.95 - SPEED_TOP_PER_PT);
  const SPEED_ACC_PER_PT = 0.9;                       // accel per speed point (old 1.35)
  const SPEED_ACC_BASE = 24.8 + 2.5 * (1.35 - SPEED_ACC_PER_PT);
  const HANDLING_GRIP_PER_PT = 0.055;                 // grip per handling point (average car keeps 1.0725 grip)
  const HANDLING_GRIP_BASE = 1.0725 - 2.5 * HANDLING_GRIP_PER_PT;
  const BANANA_SPEED_KEEP = 0.78;                     // fraction of speed kept when sliding on a banana (before stability)
  const CHARGE_PER_PT = 0.15;                         // each charge point: -15% skill cooldown (was 13%, raised with the x1.5 cooldowns)
  const STAB_RESIST_PER_PT = 0.06;                     // each stability point: -6% debuff time & speed loss when hit
  const STAB_LAUNCH_PER_PT = 1.0;                      // each stability point: +1.0 m/s speed difference needed to launch this car
  const NITRO_TIME = 2.2, NITRO_TOP = 1.18, NITRO_ACC = 1.55, NITRO_KICK = 3.5; // old 2.8s / +28% / +85% / 4.2
  const EMP_RADIUS = 24.0, EMP_SLOW = 2.2, EMP_SURGE_TIME = 3.5, EMP_SURGE_TOP = 1.15; // old 22m / 1.15s / 1.1s / +7%
  const MISSILE_SPIN = 1.8, MISSILE_SPEED_KEEP = 0.42; // old 0.85s / 0.54
  const MISSILE_HIT_BOOST = 2.5, MISSILE_HIT_REFUND = 0.50; // shooter: 2.5s mini-turbo + 50% cooldown back on a hit
  const MISSILE_TERMINAL_LOCK = 11.0;                  // m: missile stops steering inside this range (old 16.5)
  const BANANA_SPIN = 0.55, BANANA_TTL = 12;         // old 1.40s / 42s (balance pass 2: banana was the strongest skill)

  const TIRE_COMPOUNDS = {
    soft:   { id: 'soft',   name: '软胎',   short: '软', icon: '🔴', color: '#F43F5E', speed: 1.045, accel: 1.07, grip: 1.13, wearMult: 1.62, estLaps: '约2圈 · 极速两停' },
    medium: { id: 'medium', name: '中性胎', short: '中', icon: '🟡', color: '#FACC15', speed: 1.000, accel: 1.00, grip: 1.00, wearMult: 1.00, estLaps: '约3圈 · 攻守均衡' },
    hard:   { id: 'hard',   name: '硬胎',   short: '硬', icon: '⚪', color: '#E2E8F0', speed: 0.968, accel: 0.95, grip: 0.91, wearMult: 0.64, estLaps: '约4圈 · 一停稳跑' },
    wet:    { id: 'wet',    name: '全雨胎', short: '雨', icon: '🔵', color: '#38BDF8', speed: 0.990, accel: 0.98, grip: 1.00, wearMult: 1.00, estLaps: '雨天/泥地专用' }
  };

  function normalizeTire(t, fallback) {
    if (t === 'soft' || t === 'medium' || t === 'hard' || t === 'wet') return t;
    if (t === 'slick') return 'medium';
    return fallback || 'medium';
  }

  function isDryTire(t) {
    return t !== 'wet';
  }

  function getTireMeta(t) {
    return TIRE_COMPOUNDS[normalizeTire(t)] || TIRE_COMPOUNDS.medium;
  }

  function chooseSmartDryTire(lapsRemaining, carIdx, aggressive) {
    if (lapsRemaining <= 2) return 'soft';
    if (lapsRemaining === 3) return (aggressive || carIdx === 0) ? 'soft' : 'medium';
    return (carIdx === 0) ? 'medium' : 'hard';
  }

  // ===== Steering (Forza Horizon Semi-Sim Grip: full-throttle pushes wide on hairpins, lift/trail-brake bites cleanly into Apex!) =====
  const PLAYER_STEER_LAT_ACCEL = 25.0; // Base full-throttle limit (~2.55G); rises +16% (~29.0) on lift/trail-brake weight transfer!
  const STEER_LAT_ACCEL_MAX = 32.0;    // Keep AI at verified 32.0 ceiling so Season 1 & built-in AI scripts never scrape walls

  // ===== Car durability (replaces the old random smoke/fire dice) =====
  const DMG_PER_SEVERITY = 12.0;   // health lost per 1.0 hazard severity (before stability reduction)
  const DMG_STAB_PER_PT = 0.08;    // each stability point: -8% damage taken
  const HEALTH_OK = 70;            // >= 70: full performance
  const HEALTH_SMOKE = 35;         // < 35: black smoke, boosts weakened
  const SMOKE_BOOST_EFF = 0.70;    // < 35: nitro / mini-turbo / overdrive / EMP surge bonus x0.7
  const REPAIR_SEC_PER_10 = 1.0;   // pit stop: +1s per 10% health repaired (on top of the 6s tyre change)
  const FIRE_EXTRA_HOLD = 6.0;     // extra seconds in the pit after a fire airlift
  const ITEM_REPAIR_HEALTH = 30;   // "repair" pickup heals +30

  // ===== Rain red flag =====
  const RF_DELAY_AFTER_RAIN = 20.0; // seconds of rain before race control shows the red flag
  const RF_PROCESSION_SPEED = 32.0; // m/s speed limit while driving into the pit lane (was 24: up to 2 min of crawling)
  const RF_PROCESSION_MAX = 25.0;   // s: after this, cars still out on track are placed into their pit boxes
  const RF_EXIT_SPACING = 1.2;      // s: minimum gap between two cars leaving the pit lane after the red flag
  const RF_GAP_SPEED = 36.0;        // m/s used to turn the distance gap at the red flag into seconds
  const RF_RELEASE_BASE = 2.0;      // every car waits at least this long before release

  // ===== Rule sets =====
  // S1_CLASSIC  = exactly the rules of the Season 1 video (scripted storm on lap 2 + red flag every race).
  // S2_BALANCED = open-source default: random weather, milder rain, tyres that really wear out, rare red flags.
  const RULESETS = {
    S2_BALANCED: {
      id: 'S2_BALANCED',
      label: '随机天气 · 平衡赛制',
      weatherMode: 'random',
      rainChance: 0.58,              // ~42% sunny, ~14% wet-start clearing, ~44% dry-to-wet dynamic rain!
      startWetChance: 0.24,          // share of rainy races that start wet from Lap 1 and dry out mid-race
      rainStartLap: [0.75, 3.85],    // leader's lap (fraction) when random shower warning triggers
      rainWarnSec: [12, 24],         // warning before rain arrives
      rainDurationSec: [50, 140],
      rainLevels: [                  // [max track wetness, weight]
        { wet: 0.55, w: 0.38, label: '小雨' },
        { wet: 0.80, w: 0.38, label: '中雨' },
        { wet: 1.00, w: 0.24, label: '暴雨' }
      ],
      forecastHorizonSec: 90,
      wetRisePerSec: 0.04, dryPerSec: 0.032,
      slickWet: { grip: 0.30, speed: 0.10, accel: 0.16, slip: 1.00, dirtScale: 0.6 },
      wetTireRainSpeed: 0.04,
      redFlag: 'heavy',              // only rare random heavy storms can bring a red flag (never fixed!)
      redFlagChance: 0.35,
      tireWearPerSec: 0.56,
      tireCurve: 'cliff',
      cutoffSec: 60.0
    }
  };
  RULESETS.S1_CLASSIC = RULESETS.S2_BALANCED; // Unified random-weather balanced ruleset (no fixed/scripted weather!)
  function resolveRules(r) {
    if (r && typeof r === 'object') {
      const merged = Object.assign({}, RULESETS.S2_BALANCED, r);
      merged.weatherMode = 'random';
      return merged;
    }
    return RULESETS.S2_BALANCED;
  }
  // Deterministic PRNG for the weather plan (same seed -> same weather).
  function mulberry32(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Tyre performance from tyre health (0..100). Noticeable progressive wear below 45% + genuine F1 cliff below 25%!
  function tireCurve(kind, health) {
    const r = clamp(health / 100.0, 0, 1);
    if (kind === 'cliff') {
      if (r >= 0.45) {
        const k = (1.0 - r) / 0.55;
        return { speed: 1.0 - 0.04 * k, grip: 1.0 - 0.11 * k };
      }
      if (r >= 0.25) {
        const k = (0.45 - r) / 0.20;
        return { speed: 0.96 - 0.07 * k, grip: 0.89 - 0.19 * k };
      }
      const k = (0.25 - r) / 0.25;
      return { speed: 0.89 - 0.17 * k, grip: 0.70 - 0.28 * k };
    }
    return { speed: 0.70 + 0.30 * Math.pow(r, 0.55), grip: 0.48 + 0.52 * Math.pow(r, 0.65) };
  }

  // Performance multipliers from durability
  function healthPerf(car) {
    const h = car.carHealth;
    if (h >= HEALTH_OK) return { speed: 1.0, grip: 1.0, boost: 1.0 };
    if (h >= HEALTH_SMOKE) {
      const t = (HEALTH_OK - h) / (HEALTH_OK - HEALTH_SMOKE);
      return { speed: 1.0 - 0.06 * t, grip: 1.0 - 0.08 * t, boost: 1.0 };
    }
    const t = (HEALTH_SMOKE - h) / HEALTH_SMOKE;
    return { speed: 0.94 - 0.06 * t, grip: 0.92 - 0.07 * t, boost: SMOKE_BOOST_EFF };
  }

  // Stability resilience: 0pt = 1.0 (full effect), 4pt = 0.68 (debuffs 32% shorter, 32% less speed lost)
  function stabResilience(car) {
    return 1.0 - car.stats.stability * STAB_RESIST_PER_PT;
  }
  // Scale a "keep this fraction of speed" factor by stability: stable cars lose less speed.
  function stabKeep(car, keep) {
    return 1.0 - (1.0 - keep) * stabResilience(car);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // opts (all optional):
  //   teams: array shaped like TEAMS_CONFIG (1..12 teams, 1..3 cars each, optional `model` = built-in car body id)
  //   rules: 'S2_BALANCED' (default) | 'S1_CLASSIC' | rules object
  //   laps:  race length (default 5)
  //   seed:  weather seed (default: drawn from Math.random, so a seeded batch run stays reproducible)
  function createSimulation(track, opts) {
    opts = opts || {};
    const RULES = resolveRules(opts.rules);
    const TEAM_CFG = (Array.isArray(opts.teams) && opts.teams.length > 0) ? opts.teams : TEAMS_CONFIG;
    const TOTAL_LAPS = clamp(Math.round(Number(opts.laps) || 5), 2, 20);
    let weatherSeed = (opts.seed != null) ? (Number(opts.seed) >>> 0) : ((Math.random() * 4294967296) >>> 0);

    // Pit boxes follow the number of teams (the pit straight is ~240 m long).
    if (!track.isTestTrack && Array.isArray(track.pitBoxes)) {
      const n = TEAM_CFG.length;
      const spacing = Math.min(36, 216 / Math.max(1, n));
      const x0 = -145 + (6 - Math.min(6, n)) * 0; // keep the Season 1 layout for <= 6 teams
      track.pitBoxes.length = 0;
      for (let t = 0; t < n; t++) {
        track.pitBoxes.push({ teamIdx: t, x: x0 + t * spacing, z: -183.6, laneZ: -187.0, y: 0.05, garageZ: -174.5 });
      }
      track.pitBoxSpacing = spacing;
    }

    const PIT_STOPS_PER_TEAM = Math.max(2, Math.round(TOTAL_LAPS * 0.6));
    const teams = TEAM_CFG.map((tc, idx) => ({
      idx,
      id: tc.id,
      model: tc.model || tc.id,
      name: tc.name,
      short: tc.short,
      principal: tc.principal,
      primary: tc.primary,
      secondary: tc.secondary,
      accent: tc.accent,
      pitQuotes: tc.pitQuotes || [],
      pitStopsLeft: PIT_STOPS_PER_TEAM, // Shared pit stops per team (3 for 5-lap GP)
      pitQuotaLeft: 0, // Code is no longer changed at normal pit stops (only once for every team under the rain red flag)
      scriptVersion: 1,
      scriptNotes: tc.scriptNotes,
      customScriptFn: null,
      customCodeStr: getDefaultTeamScriptSource(tc),
      defaultCodeStr: getDefaultTeamScriptSource(tc) // the game's sample script: never accepted as an AI's code
    }));

    const cars = [];
    let gridSlot = 0;
    const maxCarsPerTeam = TEAM_CFG.reduce((m, tc) => Math.max(m, (tc.cars || []).length), 0);
    // Mix starting grid fairly: Car #1 of each team first, then every Car #2, then every Car #3
    for (let tier = 0; tier < maxCarsPerTeam; tier++) {
      for (let t = 0; t < teams.length; t++) {
        const tc = TEAM_CFG[t];
        const cc = tc.cars[tier];
        if (!cc) continue;
        const sGrid = (track.totalLength - 18 - gridSlot * 10.5) % track.totalLength;
        const sp = track.sampleAtS(sGrid);
        const sideOffset = (gridSlot % 2 === 0 ? -3.6 : 3.6);
        const x = sp.x + sp.rx * sideOffset;
        const z = sp.z + sp.rz * sideOffset;
        const heading = Math.atan2(sp.tz, sp.tx);

        const skillMeta = SKILLS[cc.skill] || SKILLS.nitro;
        const stats = Object.assign({ speed: 3, stability: 2, handling: 3, charge: 2 }, cc.stats || {});
        const style = Object.assign({ apexBias: 0.92, brakeMargin: 0.99, aggro: 0.72 }, cc.style || {});
        // Cooldown modified by charge stat (0..4): 0pt = 1.0x, 4pt = 0.66x cooldown (balanced!)
        const skillCd = skillMeta.baseCd * (1.0 - stats.charge * CHARGE_PER_PT);

        cars.push({
          id: cars.length,
          teamIdx: t,
          team: teams[t],
          carIndexInTeam: tier,
          num: cc.num || String(cars.length + 1).padStart(2, '0'),
          driver: cc.driver || `${teams[t].short}-${tier + 1}`,
          control: cc.control === 'human' ? 'human' : 'ai',
          stats,
          skillId: skillMeta.id,
          skillMeta,
          skillMaxCd: skillCd,
          skillCharge: skillCd * 0.5, // Same initial charge for every car (fairness)
          scriptRuntime: null, // Per-car instance of the team's drive() script (keeps its own top-level state)
          style,

          // Pose & kinematics (including vertical 3D airborne launch physics!)
          x,
          y: sp.y,
          z,
          heading,
          vx: 0,
          vy: 0,
          vz: 0,
          airborne: false,
          airPitchVel: 0,
          airRollVel: 0,
          knockupCooldown: 0,
          speed: 0,
          forwardSpeed: 0,
          lateralSpeed: 0,
          yawRate: 0,
          steerAngle: 0,
          wheelSpin: 0,
          roll: 0,
          pitch: 0,
          throttle: 0,
          brake: 0,

          // Track progress
          s: sGrid,
          prevS: sGrid,
          lap: 0, // Becomes 1 as soon as crossing S/F line at start!
          totalProgress: - (gridSlot * 10.5),
          rank: gridSlot + 1,
          gapToLeader: 0,
          sector: 1,
          surface: 'tarmac',
          lateralOffset: sideOffset,
          slipAngle: 0,
          bestLapTime: null,
          lastLapTime: null,
          currentLapTime: 0,
          finished: false,
          finishTime: null,

          // Tire Wear, Tire Compound & Damage States (NO HP bar! Pure probability smoke & fire!)
          tireHealth: 100.0, // 100% -> 0% (at 0%, forced -30% top speed + heavy slip)
          carHealth: 100.0,  // durability 100 -> 0 (see healthPerf); 0 = engine fire -> airlift to pit
          redFlagHold: false, // waiting in the pit lane under the red flag
          redFlagGap: 0,      // seconds behind the leader when the red flag came out
          redFlagRank: 0,
          rfTimeOffset: 0,    // seconds carried into the total time at the red-flag grid restart (gap at the red flag)
          skipLapTime: false,
          lineBackCross: 0,   // backward start-line crossings still to be undone
          // Default starting F1 compound (team split if unspecified: Car #1 Medium/Soft attack, Car #2 Hard/Medium endurance)
          startTire: normalizeTire(cc.startTire, tier === 0 ? 'soft' : 'hard'),
          tireCompound: normalizeTire(cc.startTire, tier === 0 ? 'soft' : 'hard'), // 'soft' | 'medium' | 'hard' | 'wet'
          inSlipstream: false,
          smoking: false,
          smokeTimer: 0,
          onFire: false,
          fireTimer: 0,
          stuckTimer: 0,
          impactCooldown: 0,

          // Collision Knockback / Shove Impulse Physics
          shoveVx: 0,
          shoveVz: 0,
          bumpSlipTimer: 0,

          // Active buffs / debuffs & Drift Mini-Turbo states
          nitroTimer: 0,
          overdriveTimer: 0,
          miniTurboTimer: 0,
          empSurgeTimer: 0,
          driftCharge: 0,
          isHandbraking: false,
          playerSteerAxis: 0,
          shieldTimer: 0,
          empSlowTimer: 0,
          obstacleSlowTimer: 0,
          bananaSpinTimer: 0,
          bananaDropQueue: 0,
          bananaDropTick: 0,
          bananaSpinPhase: 0,

          // Pit Stop state machine
          wantsPit: false,
          desiredPitTire: 'medium',
          desiredPitMode: 'upgrade', // 'upgrade' (uses 1/3 script quota) | 'tire_only' (fast 6s tire swap, 0 script quota)
          pitDecisionMadeThisLap: false,
          pitState: 'none', // 'none' | 'entering' | 'waiting' | 'exiting'
          pitPath: null,
          pitPathIdx: 0,
          pitWaitTotal: 0,
          pitWaitRemaining: 0,
          pitRealMinutesUsed: 0,
          pitCount: 0,
          lastPitTime: -999,
          lastItemWavePicked: 0,

          // Rescue Helicopter state
          rescuedByHeli: false,

          // Telemetry log for AI Pit-Stop Prompt generation!
          telemetry: {
            wallHits: 0,
            carCollisions: 0,
            missileHitsTaken: 0,
            bananaHitsTaken: 0,
            bombHitsTaken: 0,
            obstacleHits: 0,
            ramLaunchesDealt: 0,
            ramLaunchesTaken: 0,
            empHitsTaken: 0,
            itemsPicked: 0,
            skillsUsed: 0,
            offTrackSeconds: 0,
            scriptErrors: 0,
            damageTaken: 0,
            fires: 0,
            helis: 0,
            healthSum: 0,
            healthTime: 0,
            sectorTimes: [0, 0, 0]
          },
          wallContactTimer: 0, // >0 while still scraping the same wall (so one scrape counts as ONE wall hit)

          isPlayerControlled: false,
          reverseHoldTimer: 0,
          gear: 1,
          gearMode: 'auto', // 'auto' (AT) | 'manual' (MT)
          rpm: 1600,
          shiftCutTimer: 0,
          shiftSurgeTimer: 0,
          engineBrakeTimer: 0,
          lastAutoShiftTime: -9,
          playerPitPhase: 'none', // 'none' | 'in_lane' | 'servicing' | 'leaving'
          playerPitAuto: false    // true when player pressed E for auto pit entry/service/exit
        });
        gridSlot++;
      }
    }

    // World entities & FX queues
    const missiles = [];
    const bananas = [];
    const bombs = [];      // Anti-runaway P1 Leader Hazard Bombs (requires AI script evasion!)
    const obstacles = [];  // Knockable & respawning roadblock barrels (GP mid-late lap + Test Stage 1!)
    const empWaves = [];
    const helicopters = [];
    const particles = [];
    const skidSegments = []; // Persistent tire marks on road
    const radioFeed = [];    // Broadcast Team Radio & Race Control messages
    const highlightEvents = []; // Triggers for Auto-Director camera!
    const sfxEvents = [];    // Discrete Audio & Replay Burst Events ({ t, kind, x, y, z, carId })

    // Dynamic 2-Batch (3 + 3 Full-Width Identical) Supply Pickups (4 high-impact rotating types!)
    const trackItems = [];

    function initTrackObstacles() {
      obstacles.length = 0;
      const specs = track.isTestTrack
        ? [
            // Stage 1 (0..285m): Airy ~68m spacing between hazards (82m Bomb1 -> 152m Sled1 -> 218m Bomb2 -> 282m Sled2)
            { s: 152, lat:  0.0, movingSled: true, sledAmp: 4.6, sledOmega: 1.72, sledPhase: 0.3 },
            { s: 282, lat:  0.0, movingSled: true, sledAmp: 4.7, sledOmega: 1.82, sledPhase: 2.3 }
          ]
        : [
            // Mid-to-late lap of Grand Prix circuit (~46%..85.5% of lap, well clear of Pit Entry!)
            { s: track.totalLength * 0.46,  lat: -2.6 },
            { s: track.totalLength * 0.505, lat:  2.7 },
            { s: track.totalLength * 0.55,  lat: -0.9 },
            { s: track.totalLength * 0.595, lat:  3.0 },
            { s: track.totalLength * 0.64,  lat: -2.9 },
            { s: track.totalLength * 0.685, lat:  1.5 },
            { s: track.totalLength * 0.73,  lat: -2.5 },
            { s: track.totalLength * 0.775, lat:  2.6 },
            { s: track.totalLength * 0.815, lat: -1.6 },
            { s: track.totalLength * 0.855, lat:  2.2 }
          ];

      const respawnDelay = track.isTestTrack ? 7.5 : 13.5;
      specs.forEach((spCfg, idx) => {
        const sp = track.sampleAtS(spCfg.s);
        const bx = sp.x + sp.rx * spCfg.lat;
        const bz = sp.z + sp.rz * spCfg.lat;
        obstacles.push({
          id: idx,
          s: spCfg.s,
          latOffset: spCfg.lat,
          baseX: bx,
          baseY: sp.y,
          baseZ: bz,
          x: bx,
          y: sp.y,
          z: bz,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: idx * 0.9,
          pitch: 0,
          roll: 0,
          vPitch: 0,
          vRoll: 0,
          state: 'active', // 'active' | 'flying' | 'cooldown'
          timer: 0,
          respawnDelay,
          popScale: 1.0,
          isMovingSled: !!spCfg.movingSled,
          sledAmp: spCfg.sledAmp || 0,
          sledOmega: spCfg.sledOmega || 0,
          sledPhase: spCfg.sledPhase || 0,
          spRef: sp
        });
      });
    }
    initTrackObstacles();

    function makeWeatherPlan(seed, rules, totalLaps) {
      const rng = mulberry32(seed);
      const willRain = rng() < (rules && rules.rainChance != null ? rules.rainChance : 0.58);
      if (!willRain) {
        return { willRain: false, startWet: false, startLap: 999, warnSec: 20, durationSec: 0, maxWet: 0, label: '全程晴朗', willRedFlag: false };
      }
      const lapScale = totalLaps / 5.0;
      const startWet = rng() < (rules && rules.startWetChance != null ? rules.startWetChance : 0.24);
      const rawLo = (rules && rules.rainStartLap && rules.rainStartLap[0] != null) ? rules.rainStartLap[0] : 0.75;
      const rawHi = (rules && rules.rainStartLap && rules.rainStartLap[1] != null) ? rules.rainStartLap[1] : 3.85;
      const lo = clamp(rawLo * lapScale, 0.55, Math.max(0.7, totalLaps - 0.8));
      const hi = clamp(rawHi * lapScale, lo + 0.15, Math.max(lo + 0.2, totalLaps - 0.35));
      const startLap = startWet ? 0 : (lo + rng() * (hi - lo));
      const wLo = (rules && rules.rainWarnSec && rules.rainWarnSec[0] != null) ? rules.rainWarnSec[0] : 12;
      const wHi = (rules && rules.rainWarnSec && rules.rainWarnSec[1] != null) ? rules.rainWarnSec[1] : 24;
      const warnSec = wLo + rng() * Math.max(0, wHi - wLo);
      const dLo = (rules && rules.rainDurationSec && rules.rainDurationSec[0] != null) ? rules.rainDurationSec[0] : 50;
      const dHi = (rules && rules.rainDurationSec && rules.rainDurationSec[1] != null) ? rules.rainDurationSec[1] : 140;
      const durationSec = (startWet ? (48 + rng() * 62) : (dLo + rng() * Math.max(0, dHi - dLo))) * clamp(lapScale, 0.6, 1.6);
      const levels = (rules && Array.isArray(rules.rainLevels) && rules.rainLevels.length > 0)
        ? rules.rainLevels
        : [{ wet: 0.55, w: 0.38, label: '小雨' }, { wet: 0.80, w: 0.38, label: '中雨' }, { wet: 1.00, w: 0.24, label: '暴雨' }];
      const totalW = levels.reduce((s, lv) => s + (lv.w || 1), 0);
      let roll = rng() * totalW;
      let picked = levels[levels.length - 1];
      for (const lv of levels) {
        roll -= (lv.w || 1);
        if (roll <= 0) { picked = lv; break; }
      }
      // Wet-start races use light/moderate rain so Lap 1 isn't immediately red-flagged
      if (startWet && picked.wet >= 0.99) {
        picked = { wet: 0.78, label: '中雨' };
      }
      const willRedFlag = !startWet && (rules && rules.redFlag === 'heavy' && picked.wet >= 0.99 && rng() < (rules.redFlagChance != null ? rules.redFlagChance : 0.35));
      return {
        willRain: true,
        startWet,
        startLap,
        warnSec,
        durationSec,
        maxWet: picked.wet,
        label: startWet ? `发车${picked.label}转晴` : (picked.label || '降雨'),
        willRedFlag
      };
    }

    function applyInitialWeatherToState(st, carsList) {
      const wp = st.weatherPlan;
      if (!track.isTestTrack && wp && wp.willRain && wp.startWet) {
        st.weather = 'rain';
        st.weatherStage = 2;
        st.rainIntensity = wp.maxWet;
        st.trackWetness = Math.min(wp.maxWet, 0.68);
        st.rainForecastSec = wp.durationSec;
        st.rainStartTime = 0;
        if (Array.isArray(carsList)) {
          carsList.forEach(c => { c.tireCompound = 'wet'; c.desiredPitTire = 'wet'; });
        }
      } else {
        st.weather = 'sunny';
        st.weatherStage = 0;
        st.rainIntensity = 0.0;
        st.trackWetness = 0.0;
        st.rainForecastSec = 999.0;
        st.rainStartTime = null;
      }
    }

    const state = {
      time: 0,
      racePhase: 'countdown', // 'countdown' | 'racing' | 'paused_pit' | 'finished'
      countdown: track.isTestTrack ? 1.4 : 11.2, // 7.6s F1 3-shot Grid Intro + 3.6s 5-Red-Lights Start!
      lightsLit: 0,
      totalLaps: TOTAL_LAPS,
      redFlag: null,      // { stage: 'procession'|'paused'|'releasing'|'done', ... } — see triggerRedFlag()
      rainStartTime: null,
      pendingPitCar: null,
      // Starting order of TEAMS (teamIdx list, P1 first). #1 cars fill rows 1-N in this order, #2 cars next.
      gridOrder: TEAM_CFG.map((_, i) => i),
      rules: RULES,
      weatherSeed,
      weatherPlan: makeWeatherPlan(weatherSeed, RULES, TOTAL_LAPS),
      // Weather state
      weather: 'sunny',
      rainIntensity: 0.0,      // 0..1 active rainfall intensity
      trackWetness: 0.0,       // 0..1 surface water film (dries gradually after rain stops!)
      rainForecastSec: RULES.weatherMode === 'scripted' ? 128.0 : 999.0,
      weatherStage: 0,
      weatherCycleFinished: false, // Prevents repeated rain/dry flip-flopping!
      // Event Spawners, Pit Gate & Full-Map Satellite Locator Camera
      bombCooldown: 42.0,      // Single P1 Leader Bomb cooldown (starts mid-race)
      itemWaveCooldown: 82.0,  // First item drop waits until mid-race (~Lap 2) or quiet lull!
      itemWaveId: 0,
      lastMinorRadioTime: -99,
      pitGateOpen: 0.0,        // 0.0 (closed) .. 1.0 (open boom arm + green LED when car pits!)
      overviewCamTimer: 0.0,   // > 0 triggers 90° Full-Track Top-Down Locator Camera!
      globalAlert: null,       // { kind, title, sub, ttl, maxTtl, locators: [...] }
      cutoffStartTime: null,
      cutoffHud: null,
      testExam: null,          // Active 720m Proving Ground Exam state & automatic scorecard
      steerSensitivity: 1.0,   // Player steering sensitivity (0.5 .. 1.6, configurable live in Settings/Pause!)
      playerInput: { up: false, down: false, left: false, right: false, drift: false, skill: false, pitToggle: false, shiftUp: false, shiftDown: false, toggleGearMode: false, mouseSteer: null, touchSteer: null }
    };
    applyInitialWeatherToState(state, cars);

    function emitSfx(kind, x = 0, y = 0, z = 0, carId = -1) {
      if (sfxEvents.length > 64) sfxEvents.shift();
      sfxEvents.push({
        t: state.racePhase === 'countdown' && !state.rfRestart ? -state.countdown : state.time,
        kind,
        x: +x.toFixed(2),
        y: +y.toFixed(2),
        z: +z.toFixed(2),
        carId
      });
    }

    // Tiered Radio Feed:
    //   tier === 'major' (default): Important AI Pit Quotes, Weather Shifts, Start & Checkered Flag (prominent card, 5.5s)
    //   tier === 'minor': Rare major crash/heli/ram notice (compact small pill, strictly throttled >=11s so right side stays clean!)
    function pushRadio(team, speaker, text, tag, priority = 1, tier = 'major') {
      if (tier === 'minor') {
        if (state.time - state.lastMinorRadioTime < 11.0) return;
        state.lastMinorRadioTime = state.time;
      }
      radioFeed.unshift({
        id: Math.random().toString(36).slice(2),
        time: state.time,
        color: team ? team.primary : '#FBBF24',
        short: team ? team.short : 'RACE',
        speaker,
        text,
        tag: tag || 'RADIO',
        minor: tier === 'minor',
        ttl: tier === 'minor' ? 3.4 : 5.5
      });
      if (radioFeed.length > 3) radioFeed.pop();
      if (priority >= 2) {
        const hlCarId = (team && team.idx != null) ? (cars.find(c => c.teamIdx === team.idx)?.id ?? 0) : 0;
        highlightEvents.push({ time: state.time, carId: hlCarId, type: tag, duration: 3.4 });
      }
    }

    function emitParticle(p) {
      if (particles.length > 1400) return;
      particles.push(p);
    }

    function addSkid(x1, y1, z1, x2, y2, z2, color, alpha) {
      if (skidSegments.length > 1800) skidSegments.shift();
      skidSegments.push({ x1, y1, z1, x2, y2, z2, color, alpha });
    }

    // Durability damage (deterministic, NO dice): severity 0..~1 -> health loss, reduced by stability.
    // (Name kept from the old probability system so every hazard call site stays the same.)
    function rollStabilityHazard(car, severity, reasonText) {
      if (car.shieldTimer > 0 || car.pitState !== 'none' || car.rescuedByHeli || car.onFire) return;
      if (state.racePhase !== 'racing') return; // no damage under the red flag / countdown
      // 6.5s Race-Start Launch Jostle Grace Window in Grand Prix (exempts Test Track bomb crashes so hitting Bomb #1 hurts!)
      if (!track.isTestTrack && state.time < 6.5) return;
      if (car.impactCooldown > 0 && severity < 0.8) return;
      car.impactCooldown = 0.9;

      const dmg = severity * DMG_PER_SEVERITY * Math.max(0.2, 1.0 - car.stats.stability * DMG_STAB_PER_PT);
      const before = car.carHealth;
      car.carHealth = Math.max(0, car.carHealth - dmg);
      car.telemetry.damageTaken = (car.telemetry.damageTaken || 0) + (before - car.carHealth);
      const by = car.telemetry.damageBy || (car.telemetry.damageBy = {});
      by[reasonText] = (by[reasonText] || 0) + (before - car.carHealth);
      car.smoking = car.carHealth < HEALTH_SMOKE;

      if (car.carHealth <= 0 && !car.onFire) {
        car.onFire = true;
        car.fireTimer = 99;
        car.telemetry.fires = (car.telemetry.fires || 0) + 1;
        pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, `${reasonText}，耐久归零引擎起火！`, 'FIRE 🔥', 3, 'minor');
        highlightEvents.push({ time: state.time, carId: car.id, type: 'fire', duration: 3.8 });
        summonHelicopter(car, '引擎起火救援', 'fire');
      }
    }

    // Standings use the PROJECTED position of a car waiting in the pit (its progress minus the time it still has to
    // wait, at race pace), so a stop shows up in the standings right away instead of cars "leading" from the pit
    // box. A fire airlift / forced repair still owed is charged the same way.
    const FIRE_DEBT_SEC = 6.0 + 10.0 * REPAIR_SEC_PER_10 + FIRE_EXTRA_HOLD;
    function rankProgress(c) {
      let p = c.totalProgress;
      if (c.pitState === 'waiting') p -= Math.max(0, c.pitWaitRemaining) * RF_GAP_SPEED;
      if (c.rescuedByHeli || c.onFire) {
        const h = helicopters.find(x => x.car === c);
        if (c.onFire || (h && h.kind === 'fire')) p -= FIRE_DEBT_SEC * RF_GAP_SPEED;
      }
      return p;
    }

    // Standings = projected TOTAL time: a finished car's finish time, a running car's time now + the distance it
    // still has to cover at race pace, plus the time it carries from the red flag (gap + code penalty). Without a
    // red flag the carried time is 0 and this is the usual "who is furthest ahead" order.
    function updateStandings() {
      const sorted = cars.filter(c => !c.hiddenInTest && !c.isSpectatorCar)
        .map(c => ({ c, key: standingTime(c) }))
        .sort((a, b) => a.key - b.key);
      if (sorted.length === 0) return;
      const leadKey = sorted[0].key;
      for (let r = 0; r < sorted.length; r++) {
        sorted[r].c.rank = r + 1;
        sorted[r].c.gapToLeader = Math.max(0, sorted[r].key - leadKey);
      }
    }

    // Projected total race time used for the standings.
    function standingTime(c) {
      const carried = c.rfTimeOffset || 0;
      if (c.finished && c.finishTime != null) return c.finishTime + carried;
      const toGo = Math.max(0, TOTAL_LAPS * track.totalLength - rankProgress(c));
      return state.time + toGo / RF_GAP_SPEED + carried;
    }

    // Each car's own spot in its team's pit box (car #2 parks behind car #1, scaled to pit box spacing).
    function pitBoxFor(car) {
      const box = track.pitBoxes[car.teamIdx];
      if (!box) return box;
      const offset = Math.min(8, (track.pitBoxSpacing || 36) * 0.38);
      return Object.assign({}, box, { x: box.x - offset * car.carIndexInTeam });
    }

    // kind: 'stuck' -> put back on the track at the SAME spot (no free distance);
    //       'fire'  -> carry into the team's pit box for a forced full repair (final lap / test track: hover repair instead).
    function summonHelicopter(car, reason, kind = 'stuck') {
      if (car.rescuedByHeli || car.pitState !== 'none') return;
      car.rescuedByHeli = true;
      car.telemetry.helis = (car.telemetry.helis || 0) + 1;
      car.vx = 0;
      car.vz = 0;
      car.speed = 0;

      const canUsePit = kind === 'fire' && !track.isTestTrack && track.pitBoxes.length > 0 && car.lap >= 1 && car.lap < TOTAL_LAPS;
      const toPit = canUsePit;
      let dropX, dropY, dropZ, dropHeading, targetS;
      if (toPit) {
        const box = pitBoxFor(car);
        dropX = box.x; dropY = 0.04; dropZ = box.z; dropHeading = 0;
        targetS = track.queryTrack(box.x, box.z).s;
      } else {
        targetS = car.s;
        const dropSample = track.sampleAtS(targetS);
        dropX = dropSample.x; dropY = dropSample.y; dropZ = dropSample.z;
        dropHeading = Math.atan2(dropSample.tz, dropSample.tx);
      }

      helicopters.push({
        car,
        phase: 'inbound', // 'inbound' | 'lifting' | 'repairing' | 'carrying' | 'dropping' | 'outbound'
        timer: 0,
        x: car.x - 35,
        y: car.y + 32,
        z: car.z - 25,
        heading: car.heading,
        rotorAngle: 0,
        cableLen: 0,
        dropX,
        dropY,
        dropZ,
        dropHeading,
        dropS: targetS,
        toPit,
        kind,
        // fire without a pit (final lap / test track): hang under the helicopter for an "air repair" first
        hoverRepair: kind === 'fire' && !toPit ? (6.0 + 10.0 * REPAIR_SEC_PER_10 + FIRE_EXTRA_HOLD) : 0,
        crashProgress: car.totalProgress
      });

      pushRadio(car.team, '赛道广播', `🚁 救援直升机吊装第 ${car.teamIdx + 1} 号车队 #${car.num}`, 'HELI 🚁', 3, 'minor');
      highlightEvents.push({ time: state.time, carId: car.id, type: 'heli', duration: 4.2 });
    }

    function triggerCarSkill(car) {
      if (car.skillCharge < car.skillMaxCd || car.pitState !== 'none' || car.rescuedByHeli || car.onFire) return false;
      car.skillCharge = 0;
      car.telemetry.skillsUsed++;

      const sk = car.skillId;
      if (sk === 'nitro') {
        car.nitroTimer = NITRO_TIME;
        // Immediate neck-snapping forward surge kick so Nitro acceleration & rear-end launches feel explosive!
        const cH = Math.cos(car.heading), sH = Math.sin(car.heading);
        car.vx += cH * NITRO_KICK;
        car.vz += sH * NITRO_KICK;
        emitSfx('nitro', car.x, car.y, car.z, car.id);
        highlightEvents.push({ time: state.time, carId: car.id, type: 'nitro', duration: 2.4 });
        if (car.tireHealth < 26 && car.stats.stability <= 1) {
          rollStabilityHazard(car, 0.25, '极限氮气过载');
        }
      } else if (sk === 'shield') {
        car.shieldTimer = 4.5; // Balanced 4.5s unstoppable + cleanse + immune to airborne ramming!
        car.empSlowTimer = 0;
        car.obstacleSlowTimer = 0;
        car.bananaSpinTimer = 0;
        car.smoking = false;
        car.smokeTimer = 0;
        emitSfx('shield', car.x, car.y, car.z, car.id);
      } else if (sk === 'emp') {
        emitSfx('emp', car.x, car.y, car.z, car.id);
        car.empSurgeTimer = EMP_SURGE_TIME; // Energy siphon boost for caster
        empWaves.push({
          x: car.x,
          y: car.y + 0.7,
          z: car.z,
          ownerId: car.id,
          teamIdx: car.teamIdx,
          radius: 1.5,
          maxRadius: EMP_RADIUS,
          ttl: 0.55
        });
        let hitCount = 0;
        for (const other of cars) {
          if (other.id === car.id || other.teamIdx === car.teamIdx || other.pitState !== 'none' || other.rescuedByHeli) continue;
          const d = Math.hypot(other.x - car.x, other.z - car.z);
          if (d <= EMP_RADIUS) {
            hitCount++;
            if (other.shieldTimer > 0) continue; // Shield blocks EMP!
            // Interrupt active nitro/mini-turbo & slow for 1.15s!
            other.nitroTimer = 0;
            other.miniTurboTimer = 0;
            other.empSlowTimer = EMP_SLOW * stabResilience(other);
            other.telemetry.empHitsTaken++;
            rollStabilityHazard(other, 0.15, '遭受电磁脉冲干扰');
          }
        }
        // EMP visual wave speaks for itself — no right-side radio spam!
      } else if (sk === 'missile') {
        emitSfx('missile_fire', car.x, car.y, car.z, car.id);
        const dirX = Math.cos(car.heading);
        const dirZ = Math.sin(car.heading);
        missiles.push({
          ownerId: car.id,
          teamIdx: car.teamIdx,
          x: car.x + dirX * 2.8,
          y: car.y + 0.65,
          z: car.z + dirZ * 2.8,
          heading: car.heading,
          speed: Math.max(70, car.speed + 32),
          ttl: 3.1,
          age: 0,
          homingDelay: 0.35, // Delayed tracking: straight unguided launch for 0.35s (~25m)
          terminalLocked: false, // Freezes turn rate inside MISSILE_TERMINAL_LOCK (11m) so last-second swerve dodges!
          nearMissedIds: []
        });
        highlightEvents.push({ time: state.time, carId: car.id, type: 'missile', duration: 2.5 });
      } else if (sk === 'banana') {
        emitSfx('banana_drop', car.x, car.y, car.z, car.id);
        car.bananaDropQueue = 3; // Drop 3 in a row!
        car.bananaDropTick = 0;
      }
      return true;
    }

    function dropSingleBanana(car) {
      // Enforce max 6 active bananas per car so 5-lap big map stays clean
      const mine = bananas.filter(b => b.ownerId === car.id);
      if (mine.length >= 6) {
        const idx = bananas.indexOf(mine[0]);
        if (idx >= 0) bananas.splice(idx, 1);
      }
      const backX = car.x - Math.cos(car.heading) * 2.7 + (Math.random() - 0.5) * 0.8;
      const backZ = car.z - Math.sin(car.heading) * 2.7 + (Math.random() - 0.5) * 0.8;
      const qb = track.queryTrack(backX, backZ);
      bananas.push({
        ownerId: car.id,
        teamIdx: car.teamIdx,
        x: backX,
        y: qb.elev + 0.02,
        z: backZ,
        rot: Math.random() * Math.PI * 2,
        ttl: BANANA_TTL
      });
    }

    function describeTrackSection(sPos) {
      if (track.isTestTrack) return '科目三测试路段';
      const frac = ((sPos % track.totalLength) + track.totalLength) % track.totalLength / track.totalLength;
      if (frac < 0.12 || frac > 0.93) return 'S1 主看台大直道';
      if (frac < 0.24) return 'S1 一号重刹弯';
      if (frac < 0.42) return 'S1 连续高速S弯';
      if (frac < 0.60) return 'S2 峡谷发卡弯';
      if (frac < 0.74) return 'S2 翡翠湖畔弯';
      return 'S3 泥泞砂石拉力段';
    }

    // Spawn ONLY 1 Anti-Runaway Hazard Bomb ~160m ahead of P1 Leader + Trigger 90° Full-Map Alert -> Oncoming Bomb Cam!
    function spawnLeaderBomb(forceDemo = false) {
      const activeRacers = cars
        .filter(c => !c.finished && c.pitState === 'none' && !c.rescuedByHeli)
        .sort((a, b) => b.totalProgress - a.totalProgress);
      if (activeRacers.length < 2) return null;
      const leader = activeRacers[0];
      const p2 = activeRacers[1];
      const leadGapMeters = leader.totalProgress - p2.totalProgress;
      if (!forceDemo && leadGapMeters < 10.0) return null;

      const sBomb = (leader.s + 160) % track.totalLength;
      const secName = describeTrackSection(sBomb);
      const sp = track.sampleAtS(sBomb);
      const lat = clamp(sp.idealOffset * 0.85 + (Math.random() - 0.5) * 1.2, -sp.width * 0.32, sp.width * 0.32);
      const bx = sp.x + sp.rx * lat;
      const bz = sp.z + sp.rz * lat;

      // Strictly ONLY 1 bomb for the P1 leader!
      bombs.length = 0;
      const bObj = {
        s: sBomb,
        latOffset: lat,
        x: bx,
        y: sp.y + 0.55,
        z: bz,
        ttl: 24.0,
        armTimer: 0.45,
        targetCarId: leader.id
      };
      bombs.push(bObj);
      state.bombCooldown = 44.0;
      emitSfx('alert_bomb', bx, sp.y, bz, leader.id);

      state.overviewCamTimer = 2.25;
      state.globalAlert = {
        kind: 'bomb',
        title: `🚨 赛道广播 ·【${secName}】出现💣高爆路障`,
        sub: `头名 #${leader.num} 所在路段前方刷新高爆路障，请注意避让！`,
        ttl: 3.4,
        maxTtl: 3.4,
        locators: [
          { x: bx, y: sp.y + 1.0, z: bz, label: `💣 高爆路障 · ${secName}`, color: '#EF4444' }
        ]
      };
      pushRadio(REFEREE_META, '赛道广播', `💣 【${secName}】刷新高爆路障，请前方车手注意闪避！`, 'HAZARD 💣', 2);
      return bObj;
    }

    // 4 Rotating High-Feedback Supply Item Waves (2-Batch 3+3 Full-Width Identical Pickups!)
    const ITEM_WAVE_CATALOG = [
      { type: 'overdrive',   name: '🔥 超载狂暴涡轮 (3秒紫焰无视减速)', color: '#EC4899' },
      { type: 'pulse_armor', name: '🛡️ 脉冲震荡电甲 (震开周围+4.5s霸体)', color: '#FACC15' },
      { type: 'charge',      name: '⚡ 极速满充能晶核 (技能秒满+冲刺)',   color: '#38BDF8' },
      { type: 'repair',      name: '🔧 纳米满血护胎核 (+40%胎寿+灭火)',  color: '#34D399' }
    ];

    function spawnItemWave(forceDemo = false) {
      const activeRacers = cars
        .filter(c => !c.finished && c.pitState === 'none' && !c.rescuedByHeli)
        .sort((a, b) => b.totalProgress - a.totalProgress);
      if (activeRacers.length < 2) return null;

      state.itemWaveId++;
      const waveId = state.itemWaveId;
      const spec = ITEM_WAVE_CATALOG[(waveId - 1) % ITEM_WAVE_CATALOG.length];
      const waveType = spec.type;
      const itemName = spec.name;
      const itemColor = spec.color;

      const leader = activeRacers[0];
      const secondPackLeader = activeRacers[Math.min(6, Math.floor(activeRacers.length / 2))];
      const packSpread = leader.totalProgress - secondPackLeader.totalProgress;

      // Batch 1 (~162m ahead of Front Pack so 2.25s Full-Map Overview transitions cleanly into Oncoming Gate Cam!);
      // Batch 2 (Rear 3 identical items spanning full track width ahead of Rear Pack or 46m behind Batch 1)
      const sBatch1 = (leader.s + 162) % track.totalLength;
      const sBatch2 = packSpread > 95
        ? (secondPackLeader.s + 148) % track.totalLength
        : (sBatch1 - 46 + track.totalLength) % track.totalLength;
      const sec1 = describeTrackSection(sBatch1);
      const sec2 = describeTrackSection(sBatch2);

      trackItems.length = 0;
      const batches = [
        { batchNum: 1, sPos: sBatch1, tag: `第一批×3 · ${sec1}` },
        { batchNum: 2, sPos: sBatch2, tag: `第二批×3 · ${sec2}` }
      ];
      const locators = [];

      for (const b of batches) {
        const sp = track.sampleAtS(b.sPos);
        const hw = sp.width * 0.5;
        // 3 items spanning Left / Center / Right to fill the full track width!
        const laneOffsets = [-hw * 0.62, 0.0, hw * 0.62];
        laneOffsets.forEach((lat, laneIdx) => {
          trackItems.push({
            id: b.batchNum * 10 + laneIdx,
            waveId,
            batch: b.batchNum,
            s: b.sPos,
            latOffset: lat,
            x: sp.x + sp.rx * lat,
            y: sp.y + 0.78,
            z: sp.z + sp.rz * lat,
            type: waveType,
            active: true,
            ttl: 36.0
          });
        });
        locators.push({
          x: sp.x,
          y: sp.y + 1.0,
          z: sp.z,
          label: `🎁 ${b.tag}`,
          color: itemColor
        });
      }

      emitSfx('alert_items', locators[0].x, locators[0].y, locators[0].z, -1);
      state.itemWaveCooldown = 68.0; // Spaced out cleanly; accelerated automatically during quiet lulls!
      state.overviewCamTimer = 2.25;
      state.globalAlert = {
        kind: 'items',
        title: `🎁 赛道广播 ·【${sec1}】空投补给 ${itemName}`,
        sub: `赛道全宽刷新补给道具，经过即可拾取！`,
        ttl: 3.4,
        maxTtl: 3.4,
        locators
      };
      pushRadio(REFEREE_META, '赛道广播', `🎁 【${sec1}】空投赛道补给：${itemName}`, 'SUPPLY 🎁', 2);

      // Sky-drop burst particles around every spawned item so the drop moment pops on camera!
      for (const it of trackItems) {
        for (let k = 0; k < 10; k++) {
          emitParticle({
            type: 'spark',
            x: it.x + (Math.random() - 0.5) * 1.6,
            y: it.y + 0.4 + Math.random() * 3.5,
            z: it.z + (Math.random() - 0.5) * 1.6,
            vx: (Math.random() - 0.5) * 6.5,
            vy: 2.5 + Math.random() * 6.0,
            vz: (Math.random() - 0.5) * 6.5,
            size: 0.42,
            ttl: 0.65,
            maxTtl: 0.65,
            color: itemColor
          });
        }
      }
      return trackItems;
    }

    // One-click Weather Toggle Demo for User / Broadcast Director!
    function toggleWeatherDemo() {
      if (state.weather === 'sunny' || state.weather === 'clearing') {
        state.weather = 'rain';
        state.weatherStage = 2;
        state.rainForecastSec = 125.0;
        state.rainIntensity = Math.max(state.rainIntensity, 0.45);
        state.trackWetness = Math.max(state.trackWetness, 0.55);
        emitSfx('thunder', 0, 20, 0, -1);
        pushRadio(null, '气象中心', '⛈️ 暴雨突袭赛道！干地胎抓地力骤降，各车队请决策是否进站换雨胎！', 'RAIN ⛈️', 3);
      } else {
        state.weather = 'clearing';
        state.weatherStage = 3;
        state.weatherCycleFinished = true;
        state.rainForecastSec = 999.0;
        state.rainIntensity = 0.0;
        pushRadio(null, '气象中心', '🌤️ 雨停放晴！赛道正快速变干，湿地雨胎即将过热磨损！', 'SUN 🌤️', 3);
      }
    }

    // Default readable & editable AI script source per team (shown in Pit-Stop Modal!)
    function getDefaultTeamScriptSource(tc) {
      const c1 = (tc.cars && tc.cars[0]) || {};
      const st = Object.assign({ apexBias: 0.92, brakeMargin: 0.99, aggro: 0.72 }, c1.style || {});
      return `// ${tc.name} 实时控制脚本 (可在维修区修改热更新!)
// 传感器 obs: speed, curvature, curvAheadNear, curvAheadFar, halfWidth, lateralOffset, headingError,
//   surface, tireHealth, tireCompound('slick'|'wet'), weather('sunny'|'rain_warn'|'rain'|'clearing'),
//   trackWetness(0..1), bombAheadDist, bombLatOffset, carAheadDist, incomingMissileDist, skillReady
function drive(obs) {
  // 1. 按前方曲率切向弯心 + 贴身抽头超车 + 💣前方头名炸弹紧急避障!
  let targetLat = clamp(obs.curvAheadNear * 260, -0.55, 0.55) * obs.halfWidth * ${st.apexBias.toFixed(2)};
  if (obs.carAheadDist < 13 && obs.carAheadLatDiff < 2.3) {
    targetLat += (obs.lateralOffset > 0 ? -3.1 : 3.1); // 贴身抽头超车!
  }
  if (obs.bombAheadDist < 48 && Math.abs(obs.lateralOffset - obs.bombLatOffset) < 3.5) {
    targetLat = obs.bombLatOffset > 0 ? obs.bombLatOffset - 4.8 : obs.bombLatOffset + 4.8;
  }
  // 预瞄追踪转向：瞄准前方一段距离外的目标线，而不是直接按横向误差猛打方向（否则高速直道会左右画龙）
  const aimHeading = Math.atan2(targetLat - obs.lateralOffset, 12 + obs.speed * 0.55);
  const steerCmd = clamp((aimHeading - obs.headingError) * 2.0 + obs.curvAheadNear * 10, -1, 1);

  // 2. 自己估算弯速：v ≈ √(侧向抓地 / |曲率|)，取前方最急的那段 (湿地干胎自动降速防冲出赛道)
  let grip = obs.surface === 'mud' ? 0.62 : (obs.surface === 'gravel' ? 0.78 : 1.0);
  if (obs.trackWetness > 0.35 && obs.tireCompound === 'slick') grip *= 0.6;
  const curv = Math.max(Math.abs(obs.curvature), Math.abs(obs.curvAheadNear), Math.abs(obs.curvAheadFar), 0.0006);
  const targetSpd = Math.min(60, Math.sqrt(32 * grip / curv)) * ${st.brakeMargin.toFixed(2)};
  const throttle = obs.speed < targetSpd ? 1.0 : 0.15;
  const brake = obs.speed > targetSpd + 4.0 ? clamp((obs.speed - targetSpd) * 0.15, 0, 1) : 0;

  // 3. 技能释放 + 晴雨轮胎进站博弈 (pitTire: 'slick' | 'wet')
  let useSkill = false;
  if (obs.skillReady) {
    if (obs.skill === 'shield')  useSkill = obs.incomingMissileDist < 18 || obs.bombAheadDist < 14 || obs.nearbyEnemies >= 2;
    if (obs.skill === 'nitro')   useSkill = Math.abs(obs.curvature) < 0.007 && obs.surface === 'tarmac' && obs.bombAheadDist > 55;
    if (obs.skill === 'missile') useSkill = obs.enemyInFrontCone;
    if (obs.skill === 'emp')     useSkill = obs.nearbyEnemies >= 1 && obs.minEnemyDist < 19;
    if (obs.skill === 'banana')  useSkill = Math.abs(obs.curvature) > 0.011 || obs.enemyBehindDist < 22;
  }
  const needWet = (obs.weather === 'rain' || obs.trackWetness > 0.45) && obs.tireCompound !== 'wet';
  const needDry = obs.weather === 'sunny' && obs.trackWetness < 0.20 && obs.tireCompound === 'wet';
  const pitTire = (obs.weather === 'rain' || obs.weather === 'rain_warn' || obs.trackWetness > 0.40) ? 'wet' : 'slick';
  const boxBox = obs.lapsRemaining >= 1 && (needWet || needDry || obs.tireHealth < 38 || obs.smoking);
  return { steer: steerCmd, throttle, brake, useSkill, boxBox, pitTire };
}`;
    }

    // ===== AI script runtime =====
    // The script is compiled ONCE into a factory; every car gets its own instance, so variables declared
    // outside drive() persist across frames (per car) instead of being reset 60 times a second.
    function compileDriveFactory(codeStr) {
      return new Function('clamp', `${codeStr}\n;return (typeof drive === 'function') ? drive : null;`);
    }

    function instantiateDrive(factory) {
      const fn = factory(clamp);
      if (typeof fn !== 'function') throw new Error('脚本里没有找到 function drive(obs)');
      return fn;
    }

    function makeMockObs(over) {
      return Object.assign({
        carIndex: 0, rank: 4, gapToLeader: 1.8, lapsRemaining: 4, teamPitStopsLeft: 3, teamPitQuota: 1,
        speed: 35, lateralOffset: 0.5, halfWidth: 8.5, headingError: 0.02,
        curvature: 0.005, curvAheadNear: 0.006, curvAheadFar: 0.012, surface: 'tarmac', surfaceAhead: 'tarmac', driftCharge: 0,
        tireHealth: 95, tireCompound: 'slick', weather: 'sunny', rainIntensity: 0, trackWetness: 0, rainForecastSec: 120,
        pitEntryDist: 420, smoking: false, carHealth: 92,
        carAheadDist: 999, carAheadLatDiff: 999, carAheadLatOffset: 0, carAheadSpeed: 999, isTeammateAhead: false,
        enemyBehindDist: 999, nearbyEnemies: 0, minEnemyDist: 999, enemyInFrontCone: false,
        incomingMissileDist: 999, incomingMissileLatDiff: 0,
        obstacleAheadDist: 999, obstacleLatOffset: 0, bombAheadDist: 999, bombLatOffset: 0,
        itemAheadDist: 999, itemLatOffset: 0, itemType: null,
        skill: 'nitro', skillReady: true
      }, over || {});
    }

    // Many race situations, so code that only crashes in rain / on the last lap / near a missile is caught at import time.
    const DRY_RUN_SCENARIOS = [
      ['晴天直道', {}],
      ['2号车', { carIndex: 1, rank: 9, gapToLeader: 12 }],
      ['降雨预警', { weather: 'rain_warn', rainForecastSec: 8, rainIntensity: 0.1 }],
      ['暴雨+干胎', { weather: 'rain', trackWetness: 0.9, rainIntensity: 1, rainForecastSec: 140, curvature: -0.02, curvAheadNear: -0.022 }],
      ['暴雨+雨胎', { weather: 'rain', trackWetness: 1, rainIntensity: 1, tireCompound: 'wet', teamPitStopsLeft: 2 }],
      ['雨停变干', { weather: 'clearing', trackWetness: 0.4, tireCompound: 'wet', lapsRemaining: 1, teamPitStopsLeft: 1, teamPitQuota: 0, rainForecastSec: 999 }],
      ['贴身混战', { carAheadDist: 8, carAheadLatDiff: 1.2, carAheadLatOffset: 0.8, carAheadSpeed: 30, enemyBehindDist: 6, nearbyEnemies: 3, minEnemyDist: 5, enemyInFrontCone: true }],
      ['队友在前', { carAheadDist: 10, carAheadLatDiff: 0.5, carAheadLatOffset: 0.3, carAheadSpeed: 33, isTeammateAhead: true }],
      ['导弹+炸弹+路障+补给', { incomingMissileDist: 14, incomingMissileLatDiff: 0.6, bombAheadDist: 30, bombLatOffset: 0.4, obstacleAheadDist: 25, obstacleLatOffset: -1.5, itemAheadDist: 40, itemLatOffset: 4, itemType: 'overdrive' }],
      ['泥地急弯漂移', { surface: 'mud', surfaceAhead: 'gravel', curvature: 0.03, curvAheadNear: 0.032, curvAheadFar: 0.02, driftCharge: 0.9, speed: 22 }],
      ['车损严重', { carHealth: 28, smoking: true, tireHealth: 55, rank: 7, pitEntryDist: 90 }],
      ['冒烟+烂胎+最后一圈', { smoking: true, carHealth: 6, tireHealth: 8, lapsRemaining: 1, teamPitStopsLeft: 0, teamPitQuota: 0, rank: 12, gapToLeader: 30, pitEntryDist: 60 }],
      ['停在草地', { speed: 0, surface: 'grass', lateralOffset: 9.5, headingError: 1.2, skillReady: false }]
    ];

    // Blind test: these two sensors were removed. Old code that still reads them would silently get undefined
    // (NaN target speed -> crawling car), so the dry run reports it instead.
    const REMOVED_SENSORS = { refSpeed: '参考车速', idealOffset: '推荐走线' };
    function guardRemovedSensors(o) {
      return new Proxy(o, {
        get(t, k, r) {
          if (typeof k === 'string' && REMOVED_SENSORS[k] && !(k in t)) {
            throw new Error(`读取了已取消的传感器 obs.${k}（${REMOVED_SENSORS[k]}）。盲测版不提供参考车速和推荐走线，请用 curvature / curvAheadNear / curvAheadFar 自己估算`);
          }
          return Reflect.get(t, k, r);
        }
      });
    }

    function validateDriveScript(codeStr, skills) {
      const factory = compileDriveFactory(codeStr);
      const skillList = (skills && skills.length) ? skills : ['nitro'];
      for (const sk of skillList) {
        const fn = instantiateDrive(factory);
        for (const [label, over] of DRY_RUN_SCENARIOS) {
          for (let rep = 0; rep < 3; rep++) {
            let out;
            try {
              out = fn(guardRemovedSensors(makeMockObs(Object.assign({ skill: sk }, over))));
            } catch (err) {
              throw new Error(`场景【${label}】(技能 ${sk}) 运行报错：${err && err.message ? err.message : err}`);
            }
            if (!out || typeof out.steer !== 'number' || !Number.isFinite(out.steer)) {
              throw new Error(`场景【${label}】(技能 ${sk}) drive(obs) 必须返回包含有效数字 steer (-1~1) 的对象`);
            }
          }
        }
      }
      return factory;
    }

    function getCarScriptRuntime(car) {
      const factory = car.team.customScriptFn;
      if (!car.scriptRuntime || car.scriptRuntime.factory !== factory) {
        let fn = null;
        let initError = null;
        try { fn = instantiateDrive(factory); } catch (e) { initError = e; }
        car.scriptRuntime = { factory, fn, initError };
      }
      return car.scriptRuntime;
    }

    function finiteOr(v, fallback) {
      return (typeof v === 'number' && Number.isFinite(v)) ? v : fallback;
    }

    // A crashing script is NOT silently replaced by the built-in AI: the car crawls in a slow "limp mode"
    // and the error is counted, announced and written into the pit / exam reports.
    function recordScriptError(car, message) {
      const msg = String(message || '未知错误').slice(0, 160);
      car.telemetry.scriptErrors = (car.telemetry.scriptErrors || 0) + 1;
      const tm = car.team;
      tm.scriptErrorCount = (tm.scriptErrorCount || 0) + 1;
      tm.lastScriptError = msg;
      if (state.time - (tm.lastScriptErrorRadioTime ?? -999) > 15.0) {
        tm.lastScriptErrorRadioTime = state.time;
        pushRadio(tm, '赛事系统', `⚠️ #${car.num} 脚本运行报错，进入安全慢行：${msg.slice(0, 36)}`, 'SCRIPT ⚠️', 2);
      }
    }

    function scriptErrorSummary(tm) {
      const n = tm.scriptErrorCount || 0;
      if (!n) return '脚本运行报错：0 次';
      return `⚠️ 脚本运行报错：${n} 帧（报错期间赛车被强制安全慢行），最近一次错误：${tm.lastScriptError}`;
    }

    // Wetness under this car: the race weather, or the sprinkler zone on the 科目三 test track (s 295..548m).
    // Used by both the tyre physics and obs.trackWetness, so the sensor always reports what the tyres feel.
    function wetnessAt(car) {
      const testSprinkler = (track.isTestTrack && car.s >= 295 && car.s <= 548) ? 0.56 : 0.0;
      return Math.max(state.trackWetness, testSprinkler);
    }

    // Core AI Controller execution (uses custom hot-reloaded function if modified in pit, else fast built-in logic)
    function computeAiControls(car) {
      const lookDist = clamp(12 + car.speed * 0.42, 14, 34);
      const aheadSample = track.sampleAtS(car.s + lookDist);
      const nearSample = track.sampleAtS(car.s + 8);
      const midSample = track.sampleAtS(car.s + 24);
      const farSample = track.sampleAtS(car.s + 42);
      const effectiveRefSpeed = Math.min(nearSample.refSpeed, midSample.refSpeed * 1.03, farSample.refSpeed * 1.08);

      // Detect cars ahead/behind & incoming missiles for tactical AI decisions
      let carAheadDist = 999;
      let carAheadLatDiff = 999;
      let carAheadLat = 0;
      let carAheadSpeed = 999;
      let isTeammateAhead = false;
      let enemyBehindDist = 999;
      let nearbyEnemies = 0;
      let minEnemyDist = 999;
      let enemyInFrontCone = false;

      const cosH = Math.cos(car.heading);
      const sinH = Math.sin(car.heading);

      for (const other of cars) {
        if (other.id === car.id || other.hiddenInTest || other.isSpectatorCar || other.pitState !== 'none' || other.rescuedByHeli) continue;
        const dx = other.x - car.x;
        const dz = other.z - car.z;
        const d = Math.hypot(dx, dz);
        if (d < 42) {
          let ds = other.s - car.s;
          if (ds < -track.totalLength * 0.5) ds += track.totalLength;
          if (ds > track.totalLength * 0.5) ds -= track.totalLength;
          if (ds > 1.2 && ds < carAheadDist) {
            carAheadDist = ds;
            carAheadLatDiff = Math.abs(other.lateralOffset - car.lateralOffset);
            carAheadLat = other.lateralOffset;
            carAheadSpeed = other.speed;
            isTeammateAhead = (other.teamIdx === car.teamIdx);
          }
          if (other.teamIdx !== car.teamIdx) {
            if (d < 21) nearbyEnemies++;
            if (d < minEnemyDist) minEnemyDist = d;
            if (ds < -2 && -ds < enemyBehindDist) enemyBehindDist = -ds;
            if (d > 6 && d < 85) {
              const dot = (dx * cosH + dz * sinH) / d;
              if (dot > 0.87) enemyInFrontCone = true;
            }
          }
        }
      }

      let incomingMissileDist = 999;
      let incomingMissileLatDiff = 0;
      for (const m of missiles) {
        if (m.teamIdx === car.teamIdx) continue;
        const toCarX = car.x - m.x, toCarZ = car.z - m.z;
        const d = Math.hypot(toCarX, toCarZ);
        if (d < 55 && d > 0.2) {
          const mDot = (toCarX * Math.cos(m.heading) + toCarZ * Math.sin(m.heading)) / d;
          if (mDot > 0.35 && d < incomingMissileDist) {
            incomingMissileDist = d;
            const qm = track.queryTrack(m.x, m.z);
            incomingMissileLatDiff = qm.lateral - car.lateralOffset;
          }
        }
      }

      // Detect active knockable Road Obstacles ahead on track!
      let obstacleAheadDist = 999;
      let obstacleLatOffset = 0;
      for (const ob of obstacles) {
        if (ob.state !== 'active') continue;
        let ds = ob.s - car.s;
        if (ds < -track.totalLength * 0.5) ds += track.totalLength;
        if (ds > track.totalLength * 0.5) ds -= track.totalLength;
        if (ds > -1.0 && ds < 78 && ds < obstacleAheadDist) {
          obstacleAheadDist = Math.max(0, ds);
          obstacleLatOffset = ob.latOffset;
        }
      }

      // Detect active Leader Bomb ahead on track!
      let bombAheadDist = 999;
      let bombLatOffset = 0;
      for (const b of bombs) {
        let ds = b.s - car.s;
        if (ds < -track.totalLength * 0.5) ds += track.totalLength;
        if (ds > track.totalLength * 0.5) ds -= track.totalLength;
        if (ds > -2.0 && ds < 130 && ds < bombAheadDist) {
          bombAheadDist = Math.max(0, ds);
          bombLatOffset = b.latOffset;
        }
      }

      // Detect active supply item ahead on track (skip if car already picked 1 item from this wave!)
      let itemAheadDist = 999;
      let itemLatOffset = 0;
      let itemType = null;
      for (const it of trackItems) {
        if (!it.active || car.lastItemWavePicked === it.waveId) continue;
        let ds = it.s - car.s;
        if (ds < -track.totalLength * 0.5) ds += track.totalLength;
        if (ds > track.totalLength * 0.5) ds -= track.totalLength;
        if (ds > 2.0 && ds < 68 && ds < itemAheadDist) {
          itemAheadDist = ds;
          itemLatOffset = it.latOffset;
          itemType = it.type;
        }
      }

      const curvNearSample = track.sampleAtS(car.s + 18);
      const trackHeading = Math.atan2(aheadSample.tz, aheadSample.tx);
      const headingError = wrapAngle(car.heading - trackHeading);
      const lapsRemaining = TOTAL_LAPS - car.lap;
      let pitEntryDist = track.pitEntryS - car.s;
      if (pitEntryDist < 0) pitEntryDist += track.totalLength;

      const obs = {
        carIndex: car.carIndexInTeam, // 0 = 1号主将, 1 = 2号僚机
        rank: car.rank,               // 1..12 实时名次
        gapToLeader: car.gapToLeader, // 与头名秒差
        speed: car.speed,
        tireHealth: car.tireHealth,
        tireCompound: (/['"](soft|medium|hard)['"]/.test(car.team.customCodeStr || '') || !car.team.customScriptFn)
          ? car.tireCompound
          : (car.tireCompound === 'wet' ? 'wet' : 'slick'),
        tireSpec: car.tireCompound,
        weather: state.weather,
        rainIntensity: state.rainIntensity,
        trackWetness: wetnessAt(car),
        rainForecastSec: state.rainForecastSec,
        obstacleAheadDist,
        obstacleLatOffset,
        bombAheadDist,
        bombLatOffset,
        itemAheadDist,
        itemLatOffset,
        itemType,
        pitEntryDist,
        driftCharge: car.driftCharge,
        lateralOffset: car.lateralOffset,
        halfWidth: nearSample.width * 0.5,
        curvature: nearSample.smoothCurv,
        curvAheadNear: curvNearSample.smoothCurv,
        curvAheadFar: farSample.smoothCurv,
        surface: car.surface,
        surfaceAhead: midSample.surface,
        headingError,
        carAheadDist,
        carAheadLatDiff,
        carAheadLatOffset: carAheadLat,
        carAheadSpeed,
        isTeammateAhead,
        enemyBehindDist,
        nearbyEnemies,
        minEnemyDist,
        enemyInFrontCone,
        incomingMissileDist,
        incomingMissileLatDiff,
        skill: car.skillId,
        skillReady: car.skillCharge >= car.skillMaxCd,
        smoking: car.smoking,
        carHealth: car.carHealth,
        lapsRemaining,
        teamPitStopsLeft: car.team.pitStopsLeft,
        teamPitQuota: 0, // kept for old scripts: code can no longer be changed at a normal pit stop
      };

      // Smooth right-apron Pit Entry Assist so BOTH external custom LLM scripts & built-in AI merge onto the paved pit ramp cleanly!
      const applyPitEntryMergeAssist = ctrlOut => {
        if ((car.wantsPit || ctrlOut.boxBox) && car.lap >= 1 && car.lap < TOTAL_LAPS && pitEntryDist < 110) {
          const apronLat = obs.halfWidth * 0.72;
          const ptX = aheadSample.x + aheadSample.rx * apronLat;
          const ptZ = aheadSample.z + aheadSample.rz * apronLat;
          const desH = Math.atan2(ptZ - car.z, ptX - car.x);
          const pitSteer = clamp(wrapAngle(desH - car.heading) * 2.6 - car.yawRate * 0.12, -1, 1);
          const blend = clamp((110 - pitEntryDist) / 55.0, 0.35, 1.0);
          ctrlOut.steer = ctrlOut.steer * (1 - blend) + pitSteer * blend;
          ctrlOut.drift = false;
        }
        return ctrlOut;
      };

      // If user hot-reloaded or imported custom AI script, run it safely with fallback!
      if (car.team.customScriptFn) {
        const rt = getCarScriptRuntime(car);
        let out = null;
        let errMsg = null;
        if (rt.fn) {
          try {
            out = rt.fn(obs);
          } catch (err) {
            errMsg = (err && err.message) ? err.message : String(err);
          }
          if (!errMsg && !(out && typeof out.steer === 'number' && Number.isFinite(out.steer))) {
            errMsg = 'drive(obs) 返回值无效（steer 不是有效数字）';
          }
        } else {
          errMsg = rt.initError ? rt.initError.message : '脚本初始化失败';
        }

        if (errMsg) {
          recordScriptError(car, errMsg);
          // Limp mode: follow the centre line at 60% of the reference speed, no skills, no pit calls.
          const limpHeading = Math.atan2(aheadSample.z - car.z, aheadSample.x - car.x);
          const limpErr = wrapAngle(limpHeading - car.heading);
          const limpTarget = effectiveRefSpeed * 0.6;
          return applyPitEntryMergeAssist({
            steer: clamp(limpErr * 2.55 - car.yawRate * 0.12, -1, 1),
            throttle: car.speed > limpTarget ? 0 : 0.6,
            brake: car.speed > limpTarget + 3 ? 0.4 : 0,
            drift: false,
            useSkill: false,
            boxBox: false,
            pitTire: null,
            pitMode: 'tire_only'
          });
        }

        let customPitMode = 'tire_only';
        if (car.team.pitQuotaLeft > 0) {
          if (typeof out.upgradeCode === 'boolean') {
            customPitMode = out.upgradeCode ? 'upgrade' : 'tire_only';
          } else {
            const needsEmergencyFix = car.smoking || car.rank >= 5 || (car.telemetry.wallHits + (car.telemetry.obstacleHits || 0) + car.telemetry.bombHitsTaken) >= 2 || car.lap >= 2;
            customPitMode = needsEmergencyFix ? 'upgrade' : 'tire_only';
          }
        }
        return applyPitEntryMergeAssist({
          steer: clamp(out.steer, -1, 1),
          throttle: clamp(finiteOr(out.throttle, 1), 0, 1),
          brake: clamp(finiteOr(out.brake, 0), 0, 1),
          drift: !!out.drift,
          useSkill: !!out.useSkill,
          boxBox: !!out.boxBox,
          pitTire: (out.pitTire === 'wet' || out.pitTire === 'soft' || out.pitTire === 'medium' || out.pitTire === 'hard')
            ? out.pitTire
            : (out.pitTire === 'slick' ? chooseSmartDryTire(Math.max(1, TOTAL_LAPS - car.lap), car.carIndexInTeam, car.style.aggro > 0.78) : null),
          pitMode: customPitMode
        });
      }

      // Upgraded teams (scriptVersion >= 2 after pit stop) get sharper apex, trail-braking & full bomb-dodge reflexes!
      const upgradeBoost = (car.team.scriptVersion - 1) * 0.055;
      let targetLat = aheadSample.idealOffset * (car.style.apexBias + upgradeBoost);

      // Slipstream Tuck-In (13..28m) & Aggressive Door-to-Door Overtaking (< 12.5m)!
      if (carAheadDist >= 12.8 && carAheadDist < 28 && Math.abs(obs.curvature) < 0.012 && Math.abs(carAheadLat - obs.lateralOffset) < 3.4) {
        // Tuck right behind rival on straights to suck slipstream tow!
        targetLat = carAheadLat;
      } else if (carAheadDist < 12.8 && carAheadLatDiff < 2.35) {
        // Aggressive wheel-to-wheel jink (tighter gap for high-aggro drivers -> door banging & shoving!)
        const passGap = 2.45 + (1.0 - car.style.aggro) * 1.35;
        const sideSign = carAheadLat > 0.6 ? -1 : (carAheadLat < -0.6 ? 1 : (car.id % 2 === 0 ? -1 : 1));
        targetLat = clamp(carAheadLat + sideSign * passGap, -obs.halfWidth * 0.80, obs.halfWidth * 0.80);
      }

      // Opportunistic Item Pickup (only if car hasn't already picked an item from the current wave!)
      if (itemAheadDist < 46 && Math.abs(itemLatOffset - targetLat) < 4.6 && bombAheadDist > 55 && obstacleAheadDist > 26) {
        targetLat = itemLatOffset;
      }

      // 🚧 Roadblock Barrel & Moving-Sled Weaving Reflex (high-handling cars weave cleanly; reckless cars clip obstacles!)
      const obsSight = 22 + car.stats.handling * 8.5 - car.style.aggro * 6.5;
      if (obstacleAheadDist < obsSight && (Math.abs(car.lateralOffset - obstacleLatOffset) < 2.9 || Math.abs(targetLat - obstacleLatOffset) < 2.9) && car.shieldTimer <= 0 && car.overdriveTimer <= 0) {
        const obsSide = obstacleLatOffset > 0 ? -3.8 : 3.8;
        targetLat = clamp(obstacleLatOffset + obsSide, -obs.halfWidth * 0.80, obs.halfWidth * 0.80);
      }

      // 🚀 Last-Second Delayed-Homing Missile Jink Dodge!
      if (incomingMissileDist < 17.5 && Math.abs(incomingMissileLatDiff) < 2.6 && car.shieldTimer <= 0 && (car.stats.handling >= 2 || car.team.scriptVersion >= 2)) {
        const jinkDir = incomingMissileLatDiff >= 0 ? -3.6 : 3.6;
        targetLat = clamp(car.lateralOffset + jinkDir, -obs.halfWidth * 0.82, obs.halfWidth * 0.82);
      }

      // 💣 Leader Bomb Evasion Reflex:
      const dodgeSightDist = car.team.scriptVersion >= 2 ? 58 : (24 + car.stats.handling * 8.5 - car.style.aggro * 8.0);
      if (bombAheadDist < dodgeSightDist && (Math.abs(car.lateralOffset - bombLatOffset) < 3.8 || Math.abs(targetLat - bombLatOffset) < 3.8)) {
        const safeSide = bombLatOffset > 0 ? -4.8 : 4.8;
        targetLat = clamp(bombLatOffset + safeSide, -obs.halfWidth * 0.82, obs.halfWidth * 0.82);
      }

      // Smoothly pull onto the right-hand Pit Entry Apron when approaching pitEntryS with wantsPit!
      if (car.wantsPit && car.lap < TOTAL_LAPS && pitEntryDist < 115) {
        targetLat = obs.halfWidth * 0.72; // Hug right/inside edge cleanly into pitWaypoints[0]!
      }

      const targetPointX = aheadSample.x + aheadSample.rx * targetLat;
      const targetPointZ = aheadSample.z + aheadSample.rz * targetLat;
      const desiredHeading = Math.atan2(targetPointZ - car.z, targetPointX - car.x);
      const angErr = wrapAngle(desiredHeading - car.heading);
      const steer = clamp(angErr * 2.55 - car.yawRate * 0.12, -1, 1);

      const tireFactor = 0.78 + 0.22 * (car.tireHealth / 100);
      // Cautious drivers slow down on wet tarmac if stuck on dry slicks; Grok refuses to lift and slides wildly!
      const wetCaution = (state.trackWetness > 0.30 && isDryTire(car.tireCompound))
        ? (1.0 - state.trackWetness * (0.22 - car.style.aggro * 0.11))
        : 1.0;
      const targetSpd = effectiveRefSpeed * (car.style.brakeMargin + upgradeBoost) * tireFactor * wetCaution;

      // Stylish Handbrake Drift vs Clean F1 Grip Style!
      // Aggressive / high-handling drivers kick out a power-slide into sharp hairpins & S3 gravel/mud turns to build Mini-Turbo!
      const absCurv = Math.abs(obs.curvature);
      const onLooseDirt = obs.surface === 'gravel' || obs.surface === 'mud';
      const driftStylist = car.style.aggro > 0.42 || car.stats.handling >= 3 || onLooseDirt;
      const sharpHairpin = absCurv > (car.style.aggro > 0.65 ? 0.0145 : 0.0175);
      const rallyBend = onLooseDirt && absCurv > 0.0105;
      const releaseForBoost = car.driftCharge >= 0.82 && absCurv < 0.0135;
      const drift = !releaseForBoost && driftStylist && (sharpHairpin || rallyBend) &&
        car.speed > 17.5 && car.tireHealth > 26 && Math.abs(angErr) > 0.08 && bombAheadDist > 42;

      let throttle = 1.0;
      let brake = 0.0;
      if (drift) {
        // Modulate power through the drift instead of slamming full stop brakes!
        throttle = 0.88;
        brake = car.speed > targetSpd + 5.5 ? 0.28 : 0.0;
      } else if (car.speed > targetSpd + 2.2) {
        throttle = 0.02;
        brake = clamp((car.speed - targetSpd) * 0.18, 0, 1.0);
      } else if (car.speed > targetSpd) {
        throttle = 0.35;
      }

      // Tactical Skill Usage
      let useSkill = false;
      if (obs.skillReady) {
        if (car.skillId === 'shield') {
          useSkill = incomingMissileDist < 19 || bombAheadDist < 13 || (nearbyEnemies >= 2 && minEnemyDist < 10) || car.smoking;
        } else if (car.skillId === 'nitro') {
          useSkill = Math.abs(obs.curvature) < 0.0085 && car.speed > 22 && Math.abs(angErr) < 0.22 && bombAheadDist > 52;
        } else if (car.skillId === 'missile') {
          // Fire from range: hitting the car right in front just puts a spinning wreck in your own path.
          useSkill = enemyInFrontCone && carAheadDist > 20;
        } else if (car.skillId === 'emp') {
          useSkill = nearbyEnemies >= 1 && minEnemyDist < 19.5;
        } else if (car.skillId === 'banana') {
          useSkill = (Math.abs(obs.curvature) > 0.010 && enemyBehindDist < 45) || enemyBehindDist < 20;
        }
      }

      // Autonomous F1 Team Principal Pit & Tire Compound Strategy (including Final-Lap Rain Clearing Dilemma!)
      const teammatePitting = cars.some(c => c.teamIdx === car.teamIdx && c.id !== car.id && (c.wantsPit || c.pitState !== 'none'));
      const pitCooldownReady = (state.time - car.lastPitTime) > 58.0;
      const isGrokGamble = car.team.id === 'grok';
      const rainConfirmed = state.weather === 'rain' && state.trackWetness > 0.50;

      // Final-Lap Rain Clearing Dilemma: some cars pit for fresh dry slicks to attack Lap 5, others tough it out on wets!
      const dryingFinalWindow = (state.weather === 'clearing' || (state.weather === 'sunny' && state.trackWetness < 0.28)) && car.tireCompound === 'wet';
      const wantsSlickAttack = dryingFinalWindow && (lapsRemaining >= 2 || (lapsRemaining === 1 && (car.carIndexInTeam === 0 || car.tireHealth < 58) && !isGrokGamble));

      const wrongTireForRain = rainConfirmed && isDryTire(car.tireCompound) && !isGrokGamble;
      const wearPitThresh = car.tireCompound === 'soft' ? 28 : (car.tireCompound === 'medium' ? 26 : 24);
      const wornOrDamaged = car.tireHealth < (wearPitThresh + car.carIndexInTeam * 3) || car.carHealth < 38 || (car.carHealth < 55 && car.tireHealth < 46);

      const pitTire = (state.weather === 'rain' || state.weather === 'rain_warn' || (state.trackWetness > 0.45 && state.weather !== 'clearing'))
        ? 'wet'
        : chooseSmartDryTire(Math.max(1, lapsRemaining), car.carIndexInTeam, car.style.aggro > 0.78);
      const canStillBenefit = car.lap >= 1 && car.lap < TOTAL_LAPS && pitCooldownReady && car.team.pitStopsLeft > 0;
      const shouldPit = !teammatePitting && canStillBenefit && (wrongTireForRain || wantsSlickAttack || wornOrDamaged);

      // Each team has 3 total pit stops: ONLY 1 can modify code ('upgrade'), the other 2 are fast 6.0s tire/repair stops ('tire_only')!
      const wantCodeFix = car.smoking || car.rank >= 6 || (car.telemetry.wallHits + (car.telemetry.obstacleHits || 0)) >= 2 || car.lap >= 2;
      const pitMode = (car.team.pitQuotaLeft > 0 && wantCodeFix) ? 'upgrade' : 'tire_only';

      return { steer, throttle, brake, drift, useSkill, boxBox: shouldPit, pitTire, pitMode };
    }

    // Strip ``` fences / a pasted JSON pack down to the drive() source. Anything declared ABOVE drive()
    // (state variables, helpers) is kept; only chat prose in front of an un-fenced paste is dropped.
    function cleanPastedCode(newCodeStr) {
      let cleaned = String(newCodeStr || '').trim();
      const fences = [...cleaned.matchAll(/```(?:javascript|json|js)?[ \t]*\r?\n?([\s\S]*?)```/gi)].map(m => m[1].trim());
      if (fences.length > 0) {
        cleaned = fences.find(f => f.includes('drive')) || fences[0];
      }
      if (cleaned.startsWith('{') && cleaned.includes('"script"')) {
        try {
          const parsed = JSON.parse(cleaned);
          if (parsed && parsed.script) return String(parsed.script).trim();
        } catch (e) {}
      }
      if (fences.length === 0) {
        const m = cleaned.match(/^[ 	]*(?:let |const |var |function |\/\/|\/\*|['"]use strict['"])/m);
        if (m && m.index > 0) cleaned = cleaned.slice(m.index);
      }
      return cleaned;
    }

    // Validate (multi-scenario dry run) and install new code for a team. Broken code never replaces working code.
    function installTeamCode(tm, newCodeStr) {
      if (!newCodeStr || String(newCodeStr).trim().length <= 20) return { applied: false, error: null };
      const cleaned = cleanPastedCode(newCodeStr);
      if (cleaned === String(tm.customCodeStr || '').trim() && tm.customScriptFn) return { applied: false, error: null, unchanged: true };
      const teamSkills = cars.filter(c => c.teamIdx === tm.idx).map(c => c.skillId);
      try {
        const factory = validateDriveScript(cleaned, teamSkills);
        tm.customCodeStr = cleaned;
        tm.customScriptFn = factory;
        tm.scriptErrorCount = 0;
        tm.lastScriptError = null;
        return { applied: true, error: null };
      } catch (e) {
        return { applied: false, error: e.message };
      }
    }

    // Player right-side pit strategy service: lets player choose slick/wet/keep + repair on/off!
    function applyPlayerPitService(car, opts) {
      opts = opts || {};
      const tireAction = (opts.tireAction === 'wet' || opts.tireAction === 'soft' || opts.tireAction === 'medium' || opts.tireAction === 'hard' || opts.tireAction === 'keep')
        ? opts.tireAction
        : (opts.tireAction === 'slick' ? 'medium' : 'medium');
      const doRepair = opts.repair !== false;
      const tireSec = tireAction === 'keep' ? 0.0 : 6.0;
      const repairSec = doRepair ? pitRepairSeconds(car) : 0.0;
      const waitSeconds = Math.max(2.5, tireSec + repairSec);

      car.pitRealMinutesUsed = 0;
      car.pitWaitTotal = waitSeconds;
      car.pitWaitRemaining = waitSeconds;
      car.team.pitStopsLeft = Math.max(0, (car.team.pitStopsLeft ?? 3) - 1);

      if (tireAction !== 'keep') {
        car.tireCompound = normalizeTire(tireAction);
        car.tireHealth = 100.0;
      }
      if (doRepair) {
        car.carHealth = 100.0;
        car.smoking = false;
        car.smokeTimer = 0;
        car.onFire = false;
        car.fireTimer = 0;
      }
      car.pitCount++;
      car.lastPitTime = state.time;

      const tMeta = getTireMeta(tireAction);
      const tireLbl = tireAction === 'keep' ? '不换胎' : `${tMeta.icon}${tMeta.name}`;
      const repLbl = doRepair && repairSec >= 0.5 ? ` + 修车 ${repairSec.toFixed(1)}s` : '';
      pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, `🔧 维修作业：${tireLbl}${repLbl}（停站 ${waitSeconds.toFixed(1)}s）`, 'PIT 🔧', 2);
      return { waitSeconds, tireAction, doRepair };
    }

    // Player Q-key BOX toggle (can cancel or re-enable before entering pit lane!)
    function togglePlayerBox(car) {
      if (!car || track.isTestTrack) return { ok: false, reason: '测试场无维修区' };
      if (car.pitState !== 'none' || car.playerPitPhase !== 'none') {
        return { ok: false, reason: '已在维修区通道内' };
      }
      if (!car.wantsPit) {
        if (car.lap >= TOTAL_LAPS) return { ok: false, reason: '最后一圈无需进站' };
        if ((car.team.pitStopsLeft ?? 0) <= 0) return { ok: false, reason: '本队进站额度已用完' };
        car.wantsPit = true;
        car.desiredPitTire = (state.weather === 'rain' || state.trackWetness > 0.36)
          ? 'wet'
          : chooseSmartDryTire(Math.max(1, TOTAL_LAPS - car.lap), car.carIndexInTeam, false);
        pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, '🟢 BOX 进站已预约（进站前可按 Q 取消），请从主直道右侧驶入维修区！', 'BOX ON', 2);
        return { ok: true, wantsPit: true };
      } else {
        car.wantsPit = false;
        pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, '⚪ 已取消本圈 BOX 进站申请', 'BOX OFF', 1, 'minor');
        return { ok: true, wantsPit: false };
      }
    }

    // Player presses E inside pit entry/lane -> smooth autopilot into team pit box, service, and auto-exit!
    function engagePlayerPitAutopilot(car) {
      if (!car || track.isTestTrack) return false;
      if (car.pitState !== 'none') return false;
      const box = pitBoxFor(car);
      if (!box) return false;
      car.playerPitAuto = true;
      car.playerPitPhase = 'none';
      car.wantsPit = true;
      car.pitPath = buildPitEntryWaypoints(car, box);
      car.pitPathIdx = 0;
      car.pitState = 'entering';
      return true;
    }

    // Helper: Pit-lane corridor geometry so manual human players can drive smoothly in, park, and drive out!
    function isInsidePitCorridor(x, z, wantsEntryOrInPit) {
      if (track.isTestTrack || !track.pitWaypoints || track.pitWaypoints.length < 6) return false;
      // Main parallel pit lane straight & garage apron
      if (x >= -174 && x <= 74 && z >= -196.2 && z <= -176.2) return true;
      // Pit entry ramp (open when player toggled BOX ON or already in pit)
      if (wantsEntryOrInPit && x >= -254 && x <= -168 && z >= -207.5 && z <= -177.0) return true;
      // Pit exit ramp (always open when leaving pit lane)
      if (wantsEntryOrInPit && x >= 66 && x <= 156 && z >= -207.5 && z <= -177.0) return true;
      return false;
    }

    function pitRepairSeconds(car) {
      return Math.max(0, 100 - car.carHealth) / 10 * REPAIR_SEC_PER_10;
    }

    // Regular pit stop: 6 s tyre change + 1 s per 10% durability repaired. Code can NOT be changed here any more
    // (code changes only happen once, for every team, under the rain red flag).
    // The 'upgrade' path is kept only for the manual player-drive debug modal.
    function applyPitModification(car, realMinutes, newCodeStr, noteSummary, newTireCompound, pitModeOverride) {
      const fallbackDry = chooseSmartDryTire(Math.max(1, TOTAL_LAPS - car.lap), car.carIndexInTeam, car.style.aggro > 0.78);
      const targetTire = (newTireCompound === 'wet' || newTireCompound === 'soft' || newTireCompound === 'medium' || newTireCompound === 'hard')
        ? newTireCompound
        : (newTireCompound === 'slick'
          ? fallbackDry
          : normalizeTire(car.desiredPitTire, (state.weather === 'rain' || state.trackWetness > 0.38) ? 'wet' : fallbackDry));
      const mode = pitModeOverride || (newCodeStr ? 'upgrade' : car.desiredPitMode) || 'tire_only';
      const doScriptUpgrade = (mode === 'upgrade' && car.team.pitQuotaLeft > 0);
      let codeResult = { applied: false, error: null };

      const mins = doScriptUpgrade ? clamp(Number(realMinutes) || 25, 5, 90) : 0;
      const repairSec = pitRepairSeconds(car);
      const waitSeconds = (doScriptUpgrade ? (6.0 + (mins / 10.0) * 3.0) : 6.0) + repairSec;
      car.pitRealMinutesUsed = mins;
      car.pitWaitTotal = waitSeconds;
      car.pitWaitRemaining = waitSeconds;

      // Consume 1 of the team's 3 total Grand Prix pit stops + repair + mount the selected tyre
      car.team.pitStopsLeft = Math.max(0, (car.team.pitStopsLeft ?? 3) - 1);
      car.tireCompound = targetTire;
      car.tireHealth = 100.0;
      car.carHealth = 100.0;
      car.smoking = false;
      car.smokeTimer = 0;
      car.onFire = false;
      car.fireTimer = 0;
      car.pitCount++;
      car.lastPitTime = state.time;

      const tMeta = getTireMeta(targetTire);
      const tireLabel = `${tMeta.icon}${tMeta.name}`;

      if (doScriptUpgrade) {
        car.team.pitQuotaLeft--;
        car.team.scriptVersion++;
        car.team.scriptNotes = noteSummary || `v${car.team.scriptVersion} 调优+${tireLabel}`;
        codeResult = installTeamCode(car.team, newCodeStr);
        if (codeResult.error) {
          pushRadio(car.team, '赛事系统', `⚠️ v${car.team.scriptVersion} 新代码未通过试运行，继续使用旧代码`, 'SCRIPT ⚠️', 2);
        }
      } else if (repairSec >= 2.0) {
        pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, `🔧 换${tireLabel} + 修车 ${repairSec.toFixed(0)}s（停站 ${waitSeconds.toFixed(1)}s）`, 'PIT 🔧', 1, 'minor');
      }
      return codeResult;
    }

    // Fire airlift landed in the pit box: forced full repair. The car is credited with exactly the distance it
    // "jumped" by being flown to the box, and pays that back as extra waiting time, so where the fire happened
    // on the lap never matters. Does not use one of the team's 3 pit stops.
    function dropCarIntoPitAfterFire(c, h) {
      const box = pitBoxFor(c);
      const L = track.totalLength;
      c.x = box.x; c.z = box.z; c.y = 0.04;
      c.heading = 0;
      c.speed = 0; c.forwardSpeed = 0; c.vx = 0; c.vz = 0; c.yawRate = 0;
      const sBox = track.queryTrack(box.x, box.z).s;
      const crashProg = h.crashProgress;
      const lap = Math.ceil((crashProg - sBox) / L - 1e-6) + 1;
      const newProg = (lap - 1) * L + sBox;
      const gainMeters = Math.max(0, newProg - crashProg);
      c.lap = lap;
      c.s = sBox; c.prevS = sBox;
      c.totalProgress = newProg;

      c.carHealth = 100; c.smoking = false;
      c.tireHealth = 100;
      c.tireCompound = (state.weather === 'rain' || state.trackWetness > 0.4)
        ? 'wet'
        : chooseSmartDryTire(Math.max(1, state.totalLaps - c.lap + 1), c.carIndexInTeam, false);
      c.pitPath = null;
      c.wantsPit = false;
      c.pitState = 'waiting';
      const hold = 6.0 + 10.0 * REPAIR_SEC_PER_10 + FIRE_EXTRA_HOLD + gainMeters / RF_GAP_SPEED;
      c.pitWaitTotal = hold;
      c.pitWaitRemaining = hold;
      c.lastPitTime = state.time;
      if (state.redFlag && (state.redFlag.stage === 'procession' || state.redFlag.stage === 'paused')) {
        c.redFlagHold = true;
      }
      pushRadio(c.team, '救援直升机', `🚁 #${c.num} 吊进维修区强制大修（停站 ${hold.toFixed(0)}s）`, 'HELI 🚁', 2, 'minor');
    }

    // ===== Rain red flag =====
    // 1) triggerRedFlag: snapshot every car's progress, clear weapons, everyone must drive into the pit lane in order.
    // 2) procession (racePhase 'red_flag'): speed-limited, no overtaking, no damage, no collisions.
    // 3) all cars parked -> applyRedFlagDecisions straight away (no pause: the code is NOT changed under the red flag,
    //    every team races its v3 from start to finish).
    // 4) applyRedFlagDecisions: free repair + fresh tyres, then a grid restart in red-flag order; each car's gap to the
    //    leader at the red flag is carried as time and the race is classified on total time. No penalties.
    function triggerRedFlag() {
      const L = track.totalLength;
      const active = cars.filter(c => !c.hiddenInTest && !c.finished);
      if (active.length === 0) return;
      const progOf = new Map(active.map(c => [c.id, rankProgress(c)]));
      const leaderProg = Math.max(...progOf.values());
      const leader = active.find(c => progOf.get(c.id) === leaderProg);
      const snapshot = {};
      for (const c of active) {
        const gapMeters = Math.max(0, leaderProg - progOf.get(c.id));
        const lapsDown = Math.floor(gapMeters / L + 1e-9);
        const gapSec = (gapMeters - lapsDown * L) / RF_GAP_SPEED;
        // pit time / fire repair still owed is already inside the projected progress (rankProgress)
        snapshot[c.id] = { prog: progOf.get(c.id), lapsDown, gapSec, rank: c.rank, carry: 0 };
        c.redFlagRank = c.rank;
        c.redFlagGap = lapsDown > 0 ? gapSec + lapsDown * (L / RF_GAP_SPEED) : gapSec;
        c.redFlagPit = true;
        c.nitroTimer = 0; c.overdriveTimer = 0; c.miniTurboTimer = 0; c.empSurgeTimer = 0;
        c.empSlowTimer = 0; c.obstacleSlowTimer = 0; c.bananaSpinTimer = 0; c.bananaDropQueue = 0;
        if (c.pitState === 'none') {
          c.wantsPit = true;
        } else if (c.pitState === 'waiting') {
          c.redFlagHold = true;
        } else if (c.pitState === 'exiting') {
          // Already leaving the pit lane: roll it back into its box instead of sending it round a whole lap.
          const box = pitBoxFor(c);
          c.x = box.x; c.z = box.z; c.heading = 0; c.speed = 0; c.vx = 0; c.vz = 0;
          c.pitPath = null; c.pitState = 'waiting'; c.redFlagHold = true;
          const q = track.queryTrack(c.x, c.z);
          c.s = q.s; c.prevS = q.s;
        }
      }
      missiles.length = 0;
      bananas.length = 0;
      bombs.length = 0;
      trackItems.forEach(it => { it.active = false; });
      state.bombCooldown = Math.max(state.bombCooldown, 50.0);
      state.itemWaveCooldown = Math.max(state.itemWaveCooldown, 40.0);

      state.redFlag = {
        stage: 'procession',
        triggerTime: state.time,
        leaderId: leader ? leader.id : 0,
        leaderProg,
        snapshot,
        results: null
      };
      state.racePhase = 'red_flag';
      state.globalAlert = {
        kind: 'redflag',
        title: '🚩 赛事红旗 · 暴雨暂停比赛',
        sub: '全场限速驶入维修区，免费修满耐久并换上新雨胎，随后按红旗前名次重新发车',
        ttl: 6.0,
        maxTtl: 6.0,
        locators: []
      };
      emitSfx('alert_bomb', 0, 7, -196, -1);
      pushRadio(REFEREE_META, '赛事广播', '🚩 红旗！暴雨过大，全场限速进站免费修车换胎，按当前名次保留差距重新发车。', 'RED FLAG 🚩', 3);
      highlightEvents.push({ time: state.time, carId: leader ? leader.id : 0, type: 'red_flag', duration: 4.0 });
    }

    // Speed-limited, no-overtaking drive into the pit lane under the red flag.
    function redFlagProcessionControls(car) {
      const L = track.totalLength;
      const lookDist = clamp(12 + car.speed * 0.42, 14, 30);
      const aheadSample = track.sampleAtS(car.s + lookDist);
      let pitEntryDist = track.pitEntryS - car.s;
      if (pitEntryDist < 0) pitEntryDist += L;
      const nearPit = car.wantsPit && car.lap < TOTAL_LAPS && pitEntryDist < 115;
      const targetLat = nearPit ? aheadSample.width * 0.5 * 0.72 : 0;
      const ptX = aheadSample.x + aheadSample.rx * targetLat;
      const ptZ = aheadSample.z + aheadSample.rz * targetLat;
      const angErr = wrapAngle(Math.atan2(ptZ - car.z, ptX - car.x) - car.heading);
      let target = Math.min(RF_PROCESSION_SPEED, track.sampleAtS(car.s + 20).refSpeed * 0.85);
      // keep a safe gap to whoever is ahead -> nobody overtakes under the red flag
      for (const o of cars) {
        if (o.id === car.id || o.hiddenInTest || o.pitState !== 'none' || o.rescuedByHeli) continue;
        let ds = o.s - car.s;
        if (ds < -L * 0.5) ds += L;
        if (ds > L * 0.5) ds -= L;
        if (ds > 0 && ds < 18) target = Math.min(target, Math.max(0, o.speed - 2 + (ds - 10) * 0.6));
      }
      return {
        steer: clamp(angErr * 2.55 - car.yawRate * 0.12, -1, 1),
        throttle: car.speed < target ? 0.7 : 0,
        brake: car.speed > target + 1.5 ? clamp((car.speed - target) * 0.2, 0, 1) : 0,
        drift: false,
        useSkill: false,
        boxBox: false
      };
    }

    // All cars are parked: give every car the lap count that matches its position at the red flag
    // (cars that had to drive round an extra lap to reach the pit entry must not lose or gain a lap).
    function normalizeRedFlagLaps() {
      const rf = state.redFlag;
      const L = track.totalLength;
      const leader = cars[rf.leaderId];
      const sL = leader.s;
      const leaderBoxProg = leader.totalProgress;
      for (const c of cars) {
        const snap = rf.snapshot[c.id];
        if (!snap || c.hiddenInTest) continue;
        let dS = c.s - sL;
        if (dS > L * 0.5) dS -= L;
        if (dS < -L * 0.5) dS += L;
        const desired = leaderBoxProg - snap.lapsDown * L + dS;
        c.lap = Math.round((desired - c.s) / L) + 1;
        c.totalProgress = (c.lap - 1) * L + c.s;
      }
    }

    function redFlagReadyToPause() {
      const rf = state.redFlag;
      if (!rf || rf.stage !== 'procession') return false;
      const active = cars.filter(c => !c.hiddenInTest && !c.finished && rf.snapshot[c.id]);
      return active.every(c => c.pitState === 'waiting' && c.redFlagHold);
    }

    function enterRedFlagPause() {
      const rf = state.redFlag;
      normalizeRedFlagLaps();
      rf.stage = 'paused';
      applyRedFlagDecisions(); // repair + tyres only: the race goes straight on to the grid restart
    }

    // Red flag = free repair + fresh tyres for every car, nothing else: no code change (every team keeps the v3 it
    // brought to the race) and no penalty. Every car gets the same tyre: wets while it is still raining.
    function applyRedFlagDecisions() {
      const rf = state.redFlag;
      if (!rf || rf.stage !== 'paused') return null;
      const rfTire = (state.weather === 'clearing' || state.trackWetness < 0.35) ? 'slick' : 'wet';
      for (const tm of teams) {
        tm.pitStopsLeft = Math.max(tm.pitStopsLeft ?? 3, 0); // the red flag stop is free
      }
      // 🚩 Restart format: every car lines up on the starting grid in red-flag order and the race restarts from the
      // leader's current lap with a full start-light sequence. Nobody loses anything: each car carries its gap at the
      // red flag as TIME, and the final classification is by total time.
      const L = track.totalLength;
      const leaderSnap = rf.snapshot[rf.leaderId];
      // restart lap = laps the leader had covered, rounded to the nearest whole lap, + 1 (keeps the race ~5 laps long)
      const lapAtFlag = clamp(Math.round((leaderSnap ? leaderSnap.prog : 0) / L) + 1, 2, TOTAL_LAPS);
      const gridLap = lapAtFlag - 1; // crossing the line from the grid starts lap `lapAtFlag`
      rf.restartLap = lapAtFlag;
      const gridCars = cars.filter(c => !c.hiddenInTest && rf.snapshot[c.id])
        .sort((a, b) => (a.redFlagRank || 99) - (b.redFlagRank || 99));
      gridCars.forEach((c, slot) => {
        c.rfTimeOffset = c.redFlagGap || 0;

        const sGrid = (L - 18 - slot * 10.5) % L;
        const sp = track.sampleAtS(sGrid);
        const side = (slot % 2 === 0 ? -3.6 : 3.6);
        c.x = sp.x + sp.rx * side; c.y = sp.y; c.z = sp.z + sp.rz * side;
        c.heading = Math.atan2(sp.tz, sp.tx);
        c.vx = 0; c.vy = 0; c.vz = 0; c.speed = 0;
        c.airborne = false; c.airPitchVel = 0; c.airRollVel = 0; c.knockupCooldown = 0;
        c.forwardSpeed = 0; c.lateralSpeed = 0; c.yawRate = 0; c.steerAngle = 0; c.wheelSpin = 0;
        c.roll = 0; c.pitch = 0; c.throttle = 0; c.brake = 0; c.slipAngle = 0;
        c.s = sGrid; c.prevS = sGrid; c.lateralOffset = side; c.surface = 'tarmac';
        c.lap = gridLap;
        c.totalProgress = (gridLap - 1) * L + sGrid;
        c.skipLapTime = true;
        c.lineBackCross = 0;
        c.currentLapTime = 0;
        c.sector = 3;

        c.tireCompound = rfTire;
        c.tireHealth = 100;
        c.carHealth = 100;
        c.smoking = false; c.smokeTimer = 0;
        c.onFire = false; c.fireTimer = 0;
        c.rescuedByHeli = false;
        c.redFlagHold = false;
        c.redFlagPit = false;
        c.redFlagRelease = 0;
        c.scriptRuntime = null; // the same code starts with fresh state for the restart
        c.pitState = 'none'; c.pitPath = null; c.pitPathIdx = 0;
        c.pitWaitTotal = 0; c.pitWaitRemaining = 0;
        c.wantsPit = false; c.pitDecisionMadeThisLap = false;
        c.lastPitTime = state.time;
        c.stuckTimer = 0; c.impactCooldown = 0; c.wallContactTimer = 0;
        c.shoveVx = 0; c.shoveVz = 0; c.bumpSlipTimer = 0;
        c.nitroTimer = 0; c.overdriveTimer = 0; c.miniTurboTimer = 0; c.empSurgeTimer = 0;
        c.shieldTimer = 0; c.empSlowTimer = 0; c.obstacleSlowTimer = 0;
        c.bananaSpinTimer = 0; c.bananaDropQueue = 0; c.bananaDropTick = 0; c.bananaSpinPhase = 0;
        c.driftCharge = 0; c.isHandbraking = false;
        c.skillCharge = Math.max(c.skillCharge || 0, c.skillMaxCd * 0.5);
        c.inSlipstream = false;
      });
      helicopters.length = 0;
      missiles.length = 0;
      bananas.length = 0;
      bombs.length = 0;
      empWaves.length = 0;
      trackItems.length = 0;
      updateStandings(); // the timing tower shows the total-time order on the grid already, not the procession order
      rf.results = { tire: rfTire };
      rf.stage = 'grid';
      rf.resumeTime = state.time;
      state.rfRestart = true;            // start lights again; the clock keeps running (same for every car)
      state.racePhase = 'countdown';
      state.countdown = 3.6;
      state.lightsLit = 0;
      state.bombCooldown = Math.max(state.bombCooldown, 30.0);
      state.itemWaveCooldown = Math.max(state.itemWaveCooldown, 40.0);
      state.rainForecastSec = Math.max(state.rainForecastSec, 120.0);
      state.globalAlert = {
        kind: 'redflag_end',
        title: `🚩 红旗重启 · 第 ${lapAtFlag} 圈 · 全员同一起跑线`,
        sub: '已修满耐久、换上新胎；红旗前的差距计入总时间，最终按总时间排名',
        ttl: 6.0,
        maxTtl: 6.0,
        locators: []
      };
      pushRadio(REFEREE_META, '赛事广播', `🚩 全员回到发车格，第 ${lapAtFlag} 圈同一起跑线重新发车！红旗前的差距计入总时间。`, 'RESTART 🚦', 3);
      return rf.results;
    }


    function syncPitTrackProgress(car, dt) {
      const q = track.queryTrack(car.x, car.z);
      car.prevS = car.s;
      car.s = q.s;
      let ds = car.s - car.prevS;
      if (ds < -track.totalLength * 0.5 && car.lineBackCross > 0) {
        car.lineBackCross--; // forward again after a backward crossing: not a new lap
        car.lap++;
      } else if (ds < -track.totalLength * 0.5) {
        // Crossed Start/Finish timing beam inside the Pit Lane (just like real FIA F1!)
        if (car.lap >= 1) {
          if (!car.skipLapTime) {
            car.lastLapTime = car.currentLapTime;
            if (!car.bestLapTime || car.lastLapTime < car.bestLapTime) {
              car.bestLapTime = car.lastLapTime;
            }
          }
          if (car.lap >= TOTAL_LAPS && !car.finished) {
            car.finished = true;
            car.finishTime = state.time;
          }
        }
        car.lap++;
        car.skipLapTime = false;
        car.currentLapTime = 0;
        car.pitDecisionMadeThisLap = false;
      } else if (ds > track.totalLength * 0.5) {
        car.lap--;
        car.lineBackCross = (car.lineBackCross || 0) + 1;
      }
      car.currentLapTime += dt;
      car.totalProgress = (car.lap - 1) * track.totalLength + car.s;
    }

    function buildPitEntryWaypoints(car, box) {
      const wps = track.pitWaypoints;
      const pts = [];
      // Follow exact paved entry ramp wp[0] -> wp[1] -> wp[2] -> pit fast-lane -> team pit box!
      if (car.x < wps[0].x + 6) pts.push({ x: wps[0].x, z: wps[0].z, spd: 22.0, tol: 5.5 });
      if (car.x < wps[1].x + 6) pts.push({ x: wps[1].x, z: wps[1].z, spd: 19.5, tol: 4.5 });
      if (car.x < wps[2].x + 4) pts.push({ x: wps[2].x, z: box.laneZ, spd: 19.0, tol: 4.0 });
      if (box.x - 13 > wps[2].x + 2 && car.x < box.x - 10) {
        pts.push({ x: box.x - 13, z: box.laneZ, spd: 18.5, tol: 3.5 });
      }
      pts.push({ x: box.x, z: box.z, spd: 11.0, tol: 1.4 });
      return pts;
    }

    function buildPitExitWaypoints(box) {
      const wps = track.pitWaypoints;
      const pts = [];
      // Pull out from painted Pit Box onto paved Pit Fast-Lane, then follow wp[3] -> wp[4] -> wp[5] merge!
      if (box.x + 14 < wps[3].x - 3) {
        pts.push({ x: box.x + 14, z: box.laneZ, spd: 19.0, tol: 3.8 });
      }
      pts.push({ x: wps[3].x, z: wps[3].z, spd: 21.5, tol: 4.5 });
      pts.push({ x: wps[4].x, z: wps[4].z, spd: 24.5, tol: 4.8 });
      pts.push({ x: wps[5].x, z: wps[5].z, spd: 28.5, tol: 4.8 });
      return pts;
    }

    function updatePitVehicle(car, dt) {
      const box = pitBoxFor(car);
      if (car.pitState === 'entering') {
        if (!car.pitPath || car.pitPath.length === 0) {
          car.pitPath = buildPitEntryWaypoints(car, box);
          car.pitPathIdx = 0;
        }
        const wp = car.pitPath[Math.min(car.pitPathIdx, car.pitPath.length - 1)];
        const isFinalBox = car.pitPathIdx >= car.pitPath.length - 1;
        const dx = wp.x - car.x;
        const dz = wp.z - car.z;
        const dist = Math.hypot(dx, dz);
        const desiredH = Math.atan2(dz, dx);
        car.heading = car.heading + wrapAngle(desiredH - car.heading) * Math.min(1, dt * 8.5);
        const spd = isFinalBox && dist < 14 ? clamp(dist * 1.15, 4.2, wp.spd) : wp.spd;
        car.speed = spd;
        car.forwardSpeed = spd;
        car.vx = Math.cos(car.heading) * spd;
        car.vz = Math.sin(car.heading) * spd;
        car.x += car.vx * dt;
        car.z += car.vz * dt;
        car.y = 0.04;
        car.wheelSpin += spd * dt * 2.2;
        car.roll *= 0.85;
        car.pitch *= 0.85;

        if (dist < wp.tol) {
          if (!isFinalBox) {
            car.pitPathIdx++;
          } else {
            car.x = box.x;
            car.z = box.z;
            car.heading = 0; // Aligned cleanly with pit lane (+X)
            car.speed = 0;
            car.pitPath = null;
            car.pitState = 'waiting';
            car.wantsPit = false;

            if (state.redFlag && (state.redFlag.stage === 'procession' || state.redFlag.stage === 'paused') && car.redFlagPit) {
              // Red flag: park and wait (free stop, repair/tyres/code are applied when the race restarts)
              car.redFlagHold = true;
              car.pitWaitRemaining = 0;
              car.pitWaitTotal = 0;
            } else if (car.isPlayerControlled) {
              state.racePhase = 'paused_pit';
              state.pendingPitCar = car;
            } else {
              const simRealMins = 15 + Math.floor(Math.random() * 25);
              applyPitModification(car, simRealMins, null, null, car.desiredPitTire, car.desiredPitMode);
            }
          }
        }
      } else if (car.pitState === 'waiting') {
        car.speed = 0;
        car.vx = 0;
        car.vz = 0;
        if (car.redFlagHold) { syncPitTrackProgress(car, 0); return; } // parked under the red flag
        car.pitWaitRemaining -= dt;
        if (car.pitWaitRemaining <= 0) {
          car.pitWaitRemaining = 0;
          car.redFlagRelease = 0;
          if (car.isPlayerControlled && !car.playerPitAuto && !state.redFlag) {
            // Pure Manual Pit Exit: hand control back immediately so player drives out themselves!
            car.pitState = 'none';
            car.pitPath = null;
            car.playerPitPhase = 'leaving';
            state.globalAlert = {
              kind: 'items',
              title: '🟢 维修完成！请踩油门沿维修道出口驶回主赛道',
              sub: '前方直行即可汇入主直道，全速追击对手！',
              ttl: 3.2,
              maxTtl: 3.2,
              locators: []
            };
          } else {
            car.pitPath = buildPitExitWaypoints(box);
            car.pitPathIdx = 0;
            car.pitState = 'exiting';
          }
        }
      } else if (car.pitState === 'exiting') {
        if (!car.pitPath || car.pitPath.length === 0) {
          car.pitPath = buildPitExitWaypoints(box);
          car.pitPathIdx = 0;
        }
        const wp = car.pitPath[Math.min(car.pitPathIdx, car.pitPath.length - 1)];
        const isLast = car.pitPathIdx >= car.pitPath.length - 1;
        const dx = wp.x - car.x;
        const dz = wp.z - car.z;
        const dist = Math.hypot(dx, dz);
        const desiredH = Math.atan2(dz, dx);
        car.heading = car.heading + wrapAngle(desiredH - car.heading) * Math.min(1, dt * 7.5);
        car.speed = Math.min(wp.spd, car.speed + 22 * dt);
        car.forwardSpeed = car.speed;
        car.vx = Math.cos(car.heading) * car.speed;
        car.vz = Math.sin(car.heading) * car.speed;
        car.x += car.vx * dt;
        car.z += car.vz * dt;
        car.y = 0.05;
        car.wheelSpin += car.speed * dt * 2.2;

        if (dist < wp.tol || (isLast && car.x >= track.pitWaypoints[5].x - 2)) {
          if (!isLast) {
            car.pitPathIdx++;
          } else {
            car.pitPath = null;
            car.pitState = 'none';
            car.playerPitAuto = false;
            car.playerPitPhase = 'none';
          }
        }
      }
      syncPitTrackProgress(car, dt);
    }

    function step(dt) {
      if (state.racePhase === 'paused_pit' || state.racePhase === 'red_flag_paused') return;

      // Update radio TTLs
      for (let i = radioFeed.length - 1; i >= 0; i--) {
        radioFeed[i].ttl -= dt;
        if (radioFeed[i].ttl <= 0) radioFeed.splice(i, 1);
      }

      // Countdown: F1 Multi-Angle Pre-Race Grid Intro (11.2s -> 3.6s) + Official 5-Red-Lights Gantry Start (3.6s -> 0.0s)!
      if (state.racePhase === 'countdown') {
        const prevLights = state.lightsLit;
        if (state.rfRestart) state.time += dt; // restart lights: the race clock keeps running for every car alike
        const prevCd = state.countdown;
        state.countdown -= dt;

        if (!track.isTestTrack && !state.rfRestart && prevCd >= 10.9 && state.countdown < 10.9) {
          pushRadio(REFEREE_META, '赛事广播', `🏎️ ${teams.length} 支车队共 ${cars.length} 台赛车已就位发车格，准备五灯起跑！`, 'GRID 🏎️', 2);
        }

        const lightsWindow = track.isTestTrack ? 1.4 : 3.6;
        if (state.countdown <= lightsWindow) {
          const litElapsed = lightsWindow - state.countdown;
          const stepSec = track.isTestTrack ? 0.42 : 0.58;
          state.lightsLit = clamp(Math.floor(litElapsed / stepSec) + 1, 0, 5);
        } else {
          state.lightsLit = 0;
        }

        if (state.lightsLit > prevLights && state.lightsLit <= 5) {
          emitSfx('light_red', 0, 7, -196, -1);
        }

        // Lifelike F1 Grid Prep: engine idle vibration + brake-warming taillight check + steering wiggle check!
        const introT = 11.2 - state.countdown;
        for (const car of cars) {
          if (car.hiddenInTest || car.isSpectatorCar) continue;
          car.pitch = Math.sin(introT * 28 + car.id) * 0.007;
          if (!track.isTestTrack && !state.rfRestart && state.countdown > 4.2) {
            car.brake = (state.countdown > 8.5 && state.countdown < 9.6) ? 1.0 : 0.0;
            car.steerAngle = (state.countdown > 3.9 && state.countdown < 8.1)
              ? Math.sin((8.1 - state.countdown) * 5.2 + car.id * 0.7) * 0.16
              : 0.0;
          } else {
            car.brake = 0;
            car.steerAngle = 0;
          }
        }
        if (state.countdown <= 0) {
          for (const car of cars) { car.brake = 0; car.steerAngle = 0; }
          state.racePhase = 'racing';
          state.lightsLit = 0;
          emitSfx('race_go', 0, 7, -196, -1);
          if (state.rfRestart) {
            state.rfRestart = false;
            if (state.redFlag) { state.redFlag.stage = 'done'; state.redFlag.restartTime = state.time; }
            pushRadio(REFEREE_META, '赛事广播', '🟢 红灯熄灭，红旗重启！最终按总时间排名！', 'GO 🟢', 3);
          } else {
            pushRadio(REFEREE_META, '赛事广播', `🟢 五盏红灯熄灭！${teams.length} 支车队 ${cars.length} 车 ${TOTAL_LAPS} 圈正赛（${RULES.label}）正式开始！`, 'START 🏁', 3);
          }
        }
        return;
      }

      state.time += dt;

      // Update Global Broadcast Banner & Full-Map Top-Down Locator Camera Timer!
      if (state.overviewCamTimer > 0) state.overviewCamTimer = Math.max(0, state.overviewCamTimer - dt);
      if (state.globalAlert) {
        state.globalAlert.ttl -= dt;
        if (state.globalAlert.ttl <= 0) state.globalAlert = null;
      }

      // 0. Weather Arc: S1_CLASSIC (scripted L2 storm -> L4 clearing) vs S2_BALANCED (seeded random weather)
      if (!track.isTestTrack && !state.weatherCycleFinished) {
        let leadCar = cars[0];
        for (const c of cars) {
          if (!c.hiddenInTest && c.totalProgress > leadCar.totalProgress) leadCar = c;
        }
        const rfFrozen = state.redFlag && (state.redFlag.stage === 'procession' || state.redFlag.stage === 'paused');

        if (RULES.weatherMode === 'scripted') {
          if (!rfFrozen) state.rainForecastSec -= dt;
          if (state.weather === 'sunny') {
            const midLap2Reached = leadCar && leadCar.lap >= 2 && leadCar.s >= track.totalLength * 0.45;
            if (midLap2Reached || state.rainForecastSec <= 0) {
              state.weather = 'rain_warn';
              state.weatherStage = 1;
              state.rainForecastSec = 10.0;
            }
          } else if (state.weather === 'rain_warn') {
            if (state.rainForecastSec <= 0) {
              state.weather = 'rain';
              state.weatherStage = 2;
              state.rainForecastSec = 155.0;
              state.rainStartTime = state.time;
              emitSfx('thunder', 0, 20, 0, -1);
              pushRadio(null, '气象中心', '⛈️ 暴雨降临赛道！干地胎抓地力骤降，各车队迎来雨战换胎博弈！', 'RAIN ⛈️', 3);
            }
          } else if (state.weather === 'rain') {
            const approachingFinalLapWindow = leadCar && (
              (leadCar.lap === TOTAL_LAPS - 1 && leadCar.s >= track.totalLength * 0.82) ||
              leadCar.lap >= TOTAL_LAPS
            );
            if (approachingFinalLapWindow || state.rainForecastSec <= 0) {
              state.weather = 'clearing';
              state.weatherStage = 3;
              state.weatherCycleFinished = true;
              state.rainForecastSec = 999.0;
              state.globalAlert = {
                kind: 'items',
                title: '🌤️ 决胜圈前雨停放晴 · 路面正快速变干！',
                sub: '进站花6秒换干地软胎末圈反扑，还是顶着雨胎过热硬撑跑完最后一圈？',
                ttl: 3.6,
                maxTtl: 3.6,
                locators: []
              };
              pushRadio(null, '气象中心', '🌤️ 决胜圈前雨停放晴！赛道加速变干：换回干胎冲刺还是雨胎硬撑到底？', 'DRYING 🌤️', 3);
            }
          }
        } else {
          // Random seeded weather (S2_BALANCED)
          const wp = state.weatherPlan;
          const leadLapNum = leadCar ? (leadCar.lap <= 0 ? 0 : leadCar.lap + leadCar.s / track.totalLength) : 0;
          if (state.weather === 'sunny') {
            if (wp && wp.willRain) {
              const estSec = Math.max(1.0, (wp.startLap - leadLapNum) * 72.0);
              const horizon = RULES.forecastHorizonSec || 90;
              state.rainForecastSec = estSec <= horizon ? estSec : 999.0;
              if (leadLapNum >= wp.startLap) {
                state.weather = 'rain_warn';
                state.weatherStage = 1;
                state.rainForecastSec = wp.warnSec;
                pushRadio(null, '气象中心', `🌧️ 气象雷达预警：预计 ${Math.round(wp.warnSec)} 秒后迎来【${wp.label}】，请各车队提前规划换胎策略！`, 'WARN 🌧️', 2);
              }
            } else {
              state.rainForecastSec = 999.0;
            }
          } else if (state.weather === 'rain_warn') {
            if (!rfFrozen) state.rainForecastSec -= dt;
            if (state.rainForecastSec <= 0) {
              state.weather = 'rain';
              state.weatherStage = 2;
              state.rainForecastSec = wp ? wp.durationSec : 90.0;
              state.rainStartTime = state.time;
              emitSfx('thunder', 0, 20, 0, -1);
              const lvLabel = wp ? wp.label : '降雨';
              const icon = (wp && wp.maxWet >= 0.99) ? '⛈️' : ((wp && wp.maxWet >= 0.75) ? '🌧️' : '🌦️');
              pushRadio(null, '气象中心', `${icon} 【${lvLabel}】降临赛道（最大湿滑 ${Math.round((wp ? wp.maxWet : 1) * 100)}%）！赛道开始积水，进入雨战节奏！`, 'RAIN ⛈️', 3);
            }
          } else if (state.weather === 'rain') {
            if (!rfFrozen) state.rainForecastSec -= dt;
            if (state.rainForecastSec <= 0) {
              state.weather = 'clearing';
              state.weatherStage = 3;
              state.weatherCycleFinished = true;
              state.rainForecastSec = 999.0;
              state.globalAlert = {
                kind: 'items',
                title: '🌤️ 降雨停止 · 赛道路面正逐步变干！',
                sub: '现在进站换干胎，还是用雨胎撑完剩余圈数？',
                ttl: 3.4,
                maxTtl: 3.4,
                locators: []
              };
              pushRadio(null, '气象中心', '🌤️ 降雨停止放晴！路面正逐步变干，各车队面临换回干胎或硬撑到底的抉择！', 'DRYING 🌤️', 3);
            }
          }
        }
      }

      const maxWetCap = (state.weatherPlan && state.weatherPlan.willRain) ? state.weatherPlan.maxWet : 1.0;
      const targetRain = state.weather === 'rain' ? maxWetCap : (state.weather === 'rain_warn' ? 0.16 : 0.0);
      const rainRate = targetRain > state.rainIntensity ? 0.24 : 0.35;
      state.rainIntensity += clamp(targetRain - state.rainIntensity, -rainRate * dt, rainRate * dt);

      if (state.weather === 'rain') {
        state.trackWetness = Math.min(maxWetCap, state.trackWetness + (RULES.wetRisePerSec || 0.15) * dt);
      } else if (state.weather === 'rain_warn') {
        state.trackWetness = Math.max(0.0, state.trackWetness - 0.03 * dt);
      } else {
        state.trackWetness = Math.max(0.0, state.trackWetness - (RULES.dryPerSec || 0.032) * dt);
        if (state.weather === 'clearing' && state.trackWetness <= 0.02) {
          state.weather = 'sunny';
          state.weatherStage = 0;
        }
      }

      // 🚩 Rain red flag: ~20 s after the downpour starts (S1 always; S2 only during heavy storms at redFlagChance)
      const allowRedFlag = RULES.redFlag === 'always' ||
        (RULES.redFlag === 'heavy' && state.weatherPlan && state.weatherPlan.willRedFlag);
      if (allowRedFlag && !track.isTestTrack && !state.redFlag && state.racePhase === 'racing' && state.weather === 'rain' &&
          state.rainStartTime != null && state.time - state.rainStartTime >= RF_DELAY_AFTER_RAIN) {
        const leadNow = cars.filter(c => !c.hiddenInTest).sort((a, b) => b.totalProgress - a.totalProgress)[0];
        if (leadNow && leadNow.lap < TOTAL_LAPS) triggerRedFlag();
      }

      // Single P1 Leader Bomb Spawner + Mid-Race / Quiet-Lull Item Airdrop Spawner (Grand Prix mode only!)
      if (!track.isTestTrack) {
        state.bombCooldown -= dt;
        if (state.bombCooldown <= 0 && bombs.length === 0 && state.overviewCamTimer <= 0 && state.time > 45.0 && state.racePhase === 'racing') {
          spawnLeaderBomb(false);
          if (bombs.length === 0) state.bombCooldown = 10.0;
        }

        const anyActiveItems = trackItems.some(it => it.active);
        if (!anyActiveItems) {
          // Wait until mid-race (>68s, ~Lap 2+), and accelerate 2.8x whenever race enters a quiet lull (>15s with no highlights)!
          const lastHlTime = highlightEvents.length > 0 ? highlightEvents[highlightEvents.length - 1].time : 0;
          const lullMult = (state.time - lastHlTime > 15.0) ? 2.8 : 1.0;
          state.itemWaveCooldown -= dt * lullMult;
          if (state.itemWaveCooldown <= 0 && state.overviewCamTimer <= 0 && state.time > 68.0 && state.racePhase === 'racing') {
            spawnItemWave(false);
          }
        }
      }

      // Smooth Dynamic Electronic Pit-Entry Boom Gate: opens automatically whenever a car approaches pit entry or is entering!
      const anyCarApproachingPit = cars.some(c => {
        if (c.pitState === 'entering' || c.playerPitPhase === 'in_lane') return true;
        if (!c.wantsPit || c.lap >= TOTAL_LAPS) return false;
        let dPit = track.pitEntryS - c.s;
        if (dPit < -30) dPit += track.totalLength;
        return dPit >= -40 && dPit < 145;
      });
      const gateTarget = anyCarApproachingPit ? 1.0 : 0.0;
      state.pitGateOpen += (gateTarget - state.pitGateOpen) * Math.min(1, dt * 6.5);

      // 1. Update Cars
      for (const car of cars) {
        if (car.hiddenInTest || car.isSpectatorCar) continue;
        if (car.impactCooldown > 0) car.impactCooldown -= dt;
        if (car.knockupCooldown > 0) car.knockupCooldown = Math.max(0, car.knockupCooldown - dt);
        if (car.bumpSlipTimer > 0) car.bumpSlipTimer = Math.max(0, car.bumpSlipTimer - dt);
        if (car.rescuedByHeli) continue; // Helicopter controls car pose while airlifting!

        if (car.pitState !== 'none') {
          car.shoveVx = 0;
          car.shoveVz = 0;
          car.airborne = false;
          car.vy = 0;
          updatePitVehicle(car, dt);
          continue;
        }

        // Recharge skill cooldown (Drifting recharges skills 1.45x faster!)
        if (car.skillCharge < car.skillMaxCd) {
          const driftBonus = Math.abs(car.slipAngle) > 0.16 ? 1.45 : 1.0;
          car.skillCharge = Math.min(car.skillMaxCd, car.skillCharge + dt * driftBonus);
        }

        // Buff / debuff timers
        if (car.nitroTimer > 0) car.nitroTimer = Math.max(0, car.nitroTimer - dt);
        if (car.overdriveTimer > 0) car.overdriveTimer = Math.max(0, car.overdriveTimer - dt);
        if (car.miniTurboTimer > 0) car.miniTurboTimer = Math.max(0, car.miniTurboTimer - dt);
        if (car.empSurgeTimer > 0) car.empSurgeTimer = Math.max(0, car.empSurgeTimer - dt);
        if (car.shieldTimer > 0) car.shieldTimer = Math.max(0, car.shieldTimer - dt);
        if (car.empSlowTimer > 0) car.empSlowTimer = Math.max(0, car.empSlowTimer - dt);
        if (car.obstacleSlowTimer > 0) car.obstacleSlowTimer = Math.max(0, car.obstacleSlowTimer - dt);
        // Black smoke is now simply "durability below 35"
        car.smoking = car.carHealth < HEALTH_SMOKE;
        if (state.racePhase === 'racing' && !car.finished) {
          car.telemetry.healthSum = (car.telemetry.healthSum || 0) + car.carHealth * dt;
          car.telemetry.healthTime = (car.telemetry.healthTime || 0) + dt;
        }
        if (car.fireTimer > 0) {
          car.fireTimer -= dt;
          if (car.fireTimer <= 0) car.onFire = false;
        }

        // Triple Banana sequential drop
        if (car.bananaDropQueue > 0) {
          car.bananaDropTick -= dt;
          if (car.bananaDropTick <= 0) {
            dropSingleBanana(car);
            car.bananaDropQueue--;
            car.bananaDropTick = 0.18;
          }
        }

        // Query track surface & geometry beneath car (treat pit-lane corridor as smooth tarmac for manual pit driving!)
        const q = track.queryTrack(car.x, car.z);
        const inPitManual = car.isPlayerControlled && isInsidePitCorridor(car.x, car.z, car.wantsPit || car.playerPitPhase !== 'none');
        car.surface = inPitManual ? 'tarmac' : q.surface;
        car.lateralOffset = q.lateral;
        car.sector = q.sample.sector;

        // Vertical Airborne Physics when launched ("顶飞") vs Grounded Suspension Tracking!
        if (car.airborne) {
          car.vy -= 26.0 * dt;
          car.y += car.vy * dt;
          if (car.y <= q.elev) {
            car.y = q.elev;
            car.vy = 0;
            car.airborne = false;
            car.airPitchVel = 0;
            car.airRollVel = 0;
            car.bumpSlipTimer = Math.max(car.bumpSlipTimer, 0.35);
            emitSfx('bump', car.x, car.y, car.z, car.id);
            for (let k = 0; k < 8; k++) {
              emitParticle({
                type: 'spark',
                x: car.x, y: car.y + 0.25, z: car.z,
                vx: (Math.random() - 0.5) * 14, vy: 1.5 + Math.random() * 5, vz: (Math.random() - 0.5) * 14,
                size: 0.30, ttl: 0.28, maxTtl: 0.28, color: '#FDE047'
              });
            }
          }
        } else {
          // Proving Ground Stage 2 Tabletop Crest Jump (~332m): realistic suspension unload & brief air hop into the storm zone!
          if (track.isTestTrack && !car.isPaceDrone && !car._testJumpDone && car.s > 322 && car.s < 346 && car.speed > 26.0) {
            car._testJumpDone = true;
            car.airborne = true;
            car.vy = 3.2 + Math.min(2.6, car.speed * 0.045);
          } else {
            car.y += (q.elev - car.y) * Math.min(1, dt * 14);
          }
        }

        if (q.surface === 'grass' || q.surface === 'mud_deep') {
          car.telemetry.offTrackSeconds += dt;
        }

        // Lap progression & Sector tracking
        car.prevS = car.s;
        car.s = q.s;
        let ds = car.s - car.prevS;
        if (ds < -track.totalLength * 0.5 && car.lineBackCross > 0) {
          // Re-crossing the line forward after being knocked back over it: not a new lap
          ds += track.totalLength;
          car.lineBackCross--;
          car.lap++;
        } else if (ds < -track.totalLength * 0.5) {
          // Crossed Start/Finish forward!
          ds += track.totalLength;
          if (car.lap >= 1) {
            if (!car.skipLapTime) {
              car.lastLapTime = car.currentLapTime;
              if (!car.bestLapTime || car.lastLapTime < car.bestLapTime) {
                car.bestLapTime = car.lastLapTime;
              }
            }
            if (car.lap >= TOTAL_LAPS && !car.finished) {
              car.finished = true;
              car.finishTime = state.time;
              if (car.rank <= 3) {
                pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, `🏁 第 ${car.rank} 名冲过终点线！成绩 ${car.finishTime.toFixed(2)}s！`, 'FINISH 🏁', 3);
              }
            }
          }
          car.lap++;
          car.skipLapTime = false;
          car.currentLapTime = 0;
          car.pitDecisionMadeThisLap = false;
          if (car.lap >= TOTAL_LAPS) car.wantsPit = false; // Never pit on final 175m before checkered flag!
        } else if (ds > track.totalLength * 0.5) {
          // Pushed/spun BACKWARDS over the line: undo the lap so progress stays continuous and the next forward
          // crossing is not counted twice (used to give a car a free lap in start-line pile-ups)
          ds -= track.totalLength;
          car.lap--;
          car.lineBackCross = (car.lineBackCross || 0) + 1;
        }
        car.currentLapTime += dt;
        car.telemetry.sectorTimes[car.sector - 1] += dt;
        car.totalProgress = (car.lap - 1) * track.totalLength + car.s;

        // Check Aerodynamic Slipstream Tow behind cars ahead (keeps pack tight & enables comeback!)
        car.inSlipstream = false;
        if (car.speed > 24 && !car.finished) {
          for (const other of cars) {
            if (other.id === car.id || other.hiddenInTest || other.isSpectatorCar || other.pitState !== 'none' || other.rescuedByHeli) continue;
            let gapS = other.s - car.s;
            if (gapS < -track.totalLength * 0.5) gapS += track.totalLength;
            if (gapS > track.totalLength * 0.5) gapS -= track.totalLength;
            if (gapS > 3.5 && gapS < 27.0 && Math.abs(other.lateralOffset - car.lateralOffset) < 2.5) {
              car.inSlipstream = true;
              break;
            }
          }
        }

        // Controls: Player (Forza Horizon-style snappy steering + smart Brake/Reverse + crisp Handbrake Drift!) vs AI Script
        let ctrl;
        if (car.isPlayerControlled && !car.finished && state.racePhase !== 'red_flag') {
          const inp = state.playerInput;
          const steerSens = clamp(Number(state.steerSensitivity) || 1.0, 0.5, 1.6);
          const isAnalogTouch = typeof inp.touchSteer === 'number';
          const lowCalm = clamp(Math.abs(car.forwardSpeed || 0) / 16.0, 0, 1);
          if (isAnalogTouch) {
            // Speed-sensitive analog touch joystick: calm & progressive at launch (<55 km/h), crisp 1:1 linear at race speed!
            const rawT = clamp(inp.touchSteer * steerSens, -1, 1);
            const lowCurve = 1.0 + 0.60 * (1.0 - lowCalm);
            const shapedTouch = Math.sign(rawT) * Math.pow(Math.abs(rawT), lowCurve) * (0.72 + 0.28 * lowCalm);
            car.playerSteerAxis += (shapedTouch - car.playerSteerAxis) * Math.min(1, dt * (14.0 + 14.0 * lowCalm));
          } else if (typeof inp.mouseSteer === 'number') {
            car.playerSteerAxis += (clamp(inp.mouseSteer * steerSens, -1, 1) - car.playerSteerAxis) * Math.min(1, dt * 16.0);
          } else {
            const rawKey = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
            const lowSpdRatio = clamp(Math.abs(car.forwardSpeed || 0) / 16.0, 0, 1);
            if (rawKey !== 0) {
              // Calm & progressive at low speed (no twitchiness), crisp & responsive at cornering speed!
              const turnInRate = (4.6 + 5.2 * lowSpdRatio) * steerSens;
              const rampRate = (rawKey * car.playerSteerAxis < 0) ? ((11.5 + 6.5 * lowSpdRatio) * steerSens) : turnInRate;
              car.playerSteerAxis = clamp(car.playerSteerAxis + rawKey * rampRate * dt, -1, 1);
            } else {
              car.playerSteerAxis *= Math.exp(-14.5 * dt);
              if (Math.abs(car.playerSteerAxis) < 0.005) car.playerSteerAxis = 0;
            }
          }
          let shapedSteer;
          if (isAnalogTouch) {
            shapedSteer = clamp(car.playerSteerAxis * (0.94 + 0.12 * steerSens), -1, 1);
          } else {
            const lowExp = 1.05 + 0.35 * (1.0 - clamp(Math.abs(car.forwardSpeed || 0) / 14.0, 0, 1));
            shapedSteer = clamp(Math.sign(car.playerSteerAxis) * Math.pow(Math.abs(car.playerSteerAxis), lowExp) * (0.76 + 0.24 * steerSens), -1, 1);
          }
          // Gentle stability assist ONLY when releasing steering (never fights the player's active turn!)
          if (!inp.drift && Math.abs(car.playerSteerAxis) < 0.12 && Math.abs(car.slipAngle) > 0.08) {
            shapedSteer = clamp(shapedSteer - car.slipAngle * 0.22, -1, 1);
          }
          // Handle Transmission inputs: Shift/Ctrl immediately enter Manual Mode (MT); R toggles AT <-> MT!
          if (inp.toggleGearMode) {
            car.gearMode = car.gearMode === 'manual' ? 'auto' : 'manual';
            if (car.gearMode === 'manual' && car.gear === 0) car.gear = 1;
            state.playerInput.toggleGearMode = false;
            emitSfx('shift', car.x, car.y, car.z, car.id);
          }
          if (inp.shiftUp) {
            car.gearMode = 'manual';
            const prevG = car.gear;
            car.gear = car.gear < 1 ? 1 : Math.min(6, car.gear + 1);
            if (car.gear !== prevG) {
              const spdAbs = Math.abs(car.forwardSpeed || 0);
              const highSpeedShift = spdAbs > 22.0 && car.gear >= 3; // >= ~80 km/h: authentic composed shift beat (no rubber-band surge!)
              const hotShift = highSpeedShift && (car.rpm || 0) > 6000;
              car.shiftCutTimer = highSpeedShift ? 0.068 : 0;
              car.shiftSurgeTimer = highSpeedShift ? 0.14 : 0;
              if (highSpeedShift) car.pitch = clamp((car.pitch || 0) - 0.011, -0.07, 0.07);
              emitSfx('shift_up', car.x, car.y, car.z, car.id);
              // Visible exhaust backfire pop out the tailpipe on high-speed/high-RPM shift!
              if (hotShift) {
                const bx = car.x - Math.cos(car.heading) * 2.35;
                const bz = car.z - Math.sin(car.heading) * 2.35;
                for (let k = 0; k < 5; k++) {
                  emitParticle({
                    type: 'spark',
                    x: bx + (Math.random() - 0.5) * 0.35, y: car.y + 0.34, z: bz + (Math.random() - 0.5) * 0.35,
                    vx: car.vx * 0.3 - Math.cos(car.heading) * (8 + Math.random() * 6),
                    vy: 0.6 + Math.random() * 1.8,
                    vz: car.vz * 0.3 - Math.sin(car.heading) * (8 + Math.random() * 6),
                    size: 0.34, ttl: 0.18, maxTtl: 0.18, color: k % 2 === 0 ? '#38BDF8' : '#FB923C'
                  });
                }
              }
            }
            state.playerInput.shiftUp = false;
          }
          if (inp.shiftDown) {
            car.gearMode = 'manual';
            const prevG = car.gear;
            if (car.gear > 1) {
              car.gear--;
            } else if (car.gear === 1 && (car.forwardSpeed || 0) <= 3.5) {
              car.gear = -1; // Shift down into Reverse (R) when slowed/stopped
            }
            if (car.gear !== prevG) {
              const spdAbs = Math.abs(car.forwardSpeed || 0);
              const highSpeedDn = spdAbs > 22.0 && car.gear >= 2;
              car.shiftCutTimer = highSpeedDn ? 0.042 : 0;
              car.engineBrakeTimer = (car.gear >= 2 && spdAbs > 20.0) ? 0.22 : 0;
              if (highSpeedDn) car.pitch = clamp((car.pitch || 0) + 0.010, -0.07, 0.07);
              car.rpm = Math.min(9000, (car.rpm || 3000) + (highSpeedDn ? 1500 : 700));
              emitSfx('shift_down', car.x, car.y, car.z, car.id);
              const bx = car.x - Math.cos(car.heading) * 2.35;
              const bz = car.z - Math.sin(car.heading) * 2.35;
              for (let k = 0; k < 4; k++) {
                emitParticle({
                  type: 'spark',
                  x: bx + (Math.random() - 0.5) * 0.3, y: car.y + 0.34, z: bz + (Math.random() - 0.5) * 0.3,
                  vx: car.vx * 0.25 - Math.cos(car.heading) * (6 + Math.random() * 5),
                  vy: 0.5 + Math.random() * 1.5,
                  vz: car.vz * 0.25 - Math.sin(car.heading) * (6 + Math.random() * 5),
                  size: 0.30, ttl: 0.16, maxTtl: 0.16, color: '#F97316'
                });
              }
            }
            state.playerInput.shiftDown = false;
          }

          // Horizon smart W / S + Manual R-gear support
          const curFwd = car.forwardSpeed || 0;
          let pThrottle = 0.0;
          let pBrake = 0.0;
          let pReverse = false;
          if (car.gearMode === 'manual' && car.gear === -1) {
            // In Manual Reverse (R): W drives backward, S brakes!
            if (inp.up && !inp.down) {
              if (curFwd > 0.6) pBrake = 1.0;
              else pReverse = true;
            } else if (inp.down) {
              pBrake = 1.0;
            }
          } else if (inp.up && !inp.down) {
            car.reverseHoldTimer = 0;
            if (curFwd < -0.6) {
              pBrake = 1.0; // Moving backward -> W brakes first cleanly
            } else {
              pThrottle = 1.0;
            }
          } else if (inp.down && !inp.up) {
            if (curFwd > 1.2) {
              pBrake = 1.0; // Moving forward -> S applies strong ABS braking
              car.reverseHoldTimer = 0;
            } else {
              // Near standstill -> brief 0.14s transition then smooth reverse gear!
              car.reverseHoldTimer = (car.reverseHoldTimer || 0) + dt;
              if (curFwd <= 0.15 || car.reverseHoldTimer >= 0.14) {
                pReverse = true;
              } else {
                pBrake = 1.0;
              }
            }
          } else {
            car.reverseHoldTimer = 0;
            if (inp.down) pBrake = 1.0;
          }
          ctrl = {
            steer: shapedSteer,
            throttle: pThrottle,
            brake: pBrake,
            reverse: pReverse,
            drift: !!inp.drift,
            useSkill: inp.skill,
            boxBox: inp.pitToggle,
            pitTire: (state.weather === 'rain' || state.trackWetness > 0.36)
              ? 'wet'
              : chooseSmartDryTire(Math.max(1, state.totalLaps - car.lap + 1), car.carIndexInTeam, false),
            pitMode: 'tire_only'
          };
          state.playerInput.skill = false;
          state.playerInput.pitToggle = false;
        } else if (state.racePhase === 'red_flag') {
          ctrl = redFlagProcessionControls(car);
        } else if (car.isPaceDrone) {
          // Staggered Referee Pace Drones: cruise smoothly & steer cleanly around any banana peels on the road!
          const examCar = state.testExam ? cars[state.testExam.carId] : null;
          let targetLane = car.paceTargetLat || 0.0;
          for (const bn of bananas) {
            const qb = track.queryTrack(bn.x, bn.z);
            let ds = qb.s - car.s;
            if (ds < -track.totalLength * 0.5) ds += track.totalLength;
            if (ds > track.totalLength * 0.5) ds -= track.totalLength;
            if (ds > -2.5 && ds < 30.0 && Math.abs(qb.lateral - targetLane) < 2.8) {
              const dodgeDir = qb.lateral >= 0 ? -3.4 : 3.4;
              targetLane = clamp(qb.lateral + dodgeDir, -qb.halfWidth * 0.72, qb.halfWidth * 0.72);
              break;
            }
          }
          const targetSpd = (!examCar || examCar.s < 245) ? 10.2 : (car.paceCruiseSpd || 20.5);
          const aheadSp = track.sampleAtS(car.s + 16);
          const tx = aheadSp.x + aheadSp.rx * targetLane;
          const tz = aheadSp.z + aheadSp.rz * targetLane;
          const desH = Math.atan2(tz - car.z, tx - car.x);
          ctrl = {
            steer: clamp(wrapAngle(desH - car.heading) * 2.4 - car.yawRate * 0.1, -1, 1),
            throttle: car.speed < targetSpd ? 0.68 : 0.04,
            brake: car.speed > targetSpd + 2.2 ? 0.35 : 0.0,
            drift: false,
            useSkill: false,
            boxBox: false
          };
        } else {
          ctrl = computeAiControls(car);
        }
        car.isHandbraking = !!ctrl.drift;

        if (ctrl.useSkill && state.racePhase === 'racing') triggerCarSkill(car);

        // Pit Entry Window Decision: max 3 total pit stops per team (1 code upgrade + 2 fast tire/repair swaps)!
        if (ctrl.boxBox && state.racePhase === 'racing' && !car.isPlayerControlled && !car.wantsPit && car.lap >= 1 && car.lap < TOTAL_LAPS && car.team.pitStopsLeft > 0) {
          const reqMode = (ctrl.pitMode === 'upgrade' && car.team.pitQuotaLeft > 0) ? 'upgrade' : 'tire_only';
          car.wantsPit = true;
          car.desiredPitTire = ctrl.pitTire || ((state.weather === 'rain' || state.trackWetness > 0.36) ? 'wet' : 'slick');
          car.desiredPitMode = reqMode;
          const tMetaRadio = getTireMeta(car.desiredPitTire);
          const tireName = `${tMetaRadio.icon}${tMetaRadio.name}`;
          pushRadio(car.team, `第 ${car.teamIdx + 1} 号车队 · #${car.num}`, `🔧 申请本圈进站：更换${tireName}并检修赛车`, 'BOX BOX', 2);
        }

        // Player Manual Pit-Lane State Machine vs AI Auto Pit-Entry
        if (car.isPlayerControlled && !track.isTestTrack && state.racePhase === 'racing') {
          const inLaneArea = car.x >= -244 && car.x <= 72 && car.z >= -196.8 && car.z <= -176.0;
          if (car.playerPitPhase === 'none' && car.wantsPit && car.lap < TOTAL_LAPS && inLaneArea) {
            car.playerPitPhase = 'in_lane';
            car.playerPitAuto = false;
          } else if (car.playerPitPhase === 'in_lane') {
            // If player manually drives into their own team's pit box and slows to a stop -> open Right-Side Pit Drawer!
            const box = pitBoxFor(car);
            if (box) {
              const distToBox = Math.hypot(car.x - box.x, car.z - box.z);
              if (distToBox <= 4.8 && Math.abs(car.forwardSpeed || 0) <= 2.4) {
                car.x = box.x;
                car.z = box.z;
                car.heading = 0;
                car.vx = 0; car.vz = 0; car.speed = 0; car.forwardSpeed = 0; car.lateralSpeed = 0;
                car.wantsPit = false;
                car.playerPitAuto = false;
                car.playerPitPhase = 'servicing';
                car.pitState = 'waiting';
                state.racePhase = 'paused_pit';
                state.pendingPitCar = car;
                continue;
              }
            }
            // If player drove all the way past the exit without stopping -> cancel cleanly
            if (car.x > 136 || (car.x > 75 && car.z < -200)) {
              car.playerPitPhase = 'none';
              car.wantsPit = false;
            }
          } else if (car.playerPitPhase === 'leaving') {
            if (car.x >= 134 || car.z <= -199.5) {
              car.playerPitPhase = 'none';
            }
          }
        } else if (car.wantsPit && !car.isPlayerControlled && car.lap < TOTAL_LAPS && car.s > track.pitEntryS - 24 && car.s < track.pitEntryS + 26) {
          car.pitPath = buildPitEntryWaypoints(car, pitBoxFor(car));
          car.pitPathIdx = 0;
          car.pitState = 'entering';
          continue;
        }

        // Compute Effective Stats + Tire Wear Curve (classic or cliff) + Compound vs Weather/Surface Physics
        const tcPerf = tireCurve(RULES.tireCurve, car.tireHealth);
        const tireSpeedMult = tcPerf.speed;
        const tireGripMult = tcPerf.grip;

        const wet = wetnessAt(car);
        const isWetTire = car.tireCompound === 'wet';
        const onPaved = (car.surface === 'tarmac' || car.surface === 'curb');
        const isDirt = (car.surface === 'gravel' || car.surface === 'mud' || car.surface === 'mud_deep');
        const sw = RULES.slickWet || RULESETS.S2_BALANCED.slickWet;
        const wetRainSpd = RULES.wetTireRainSpeed || 0.0;

          const cSpec = getTireMeta(car.tireCompound);
          let compoundGripMult = cSpec.grip;
          let compoundSpeedMult = cSpec.speed;
          let compoundAccelMult = cSpec.accel;
          let compoundSlipMult = 1.0;
          let compoundWearMult = cSpec.wearMult;

          if (!isWetTire) {
            if (onPaved && wet > 0.05) {
              compoundGripMult *= (1.0 - sw.grip * wet);
              compoundSpeedMult *= (1.0 - sw.speed * wet);
              compoundAccelMult *= (1.0 - sw.accel * wet);
              compoundSlipMult = 1.0 + sw.slip * wet;
            } else if (isDirt) {
              const ds = sw.dirtScale != null ? sw.dirtScale : 1.0;
              compoundGripMult *= (0.86 - 0.34 * ds * wet);
              compoundSpeedMult *= (0.94 - 0.14 * ds * wet);
              compoundAccelMult *= (0.90 - 0.22 * ds * wet);
              compoundSlipMult = 1.28 + 1.45 * ds * wet;
            }
          } else {
            if (onPaved) {
              const dryness = clamp(1.0 - wet * 2.6, 0, 1);
              compoundGripMult = 0.98 - 0.18 * dryness;
              compoundSpeedMult = (0.99 - wetRainSpd * wet) - 0.125 * dryness;
              compoundAccelMult = 0.98 - 0.12 * dryness;
              compoundSlipMult = 0.85 + 0.30 * dryness;
              compoundWearMult = 1.0 + 1.35 * dryness;
            } else if (isDirt) {
              compoundGripMult = 1.10 + 0.15 * wet;
              compoundSpeedMult = 1.04;
              compoundAccelMult = 1.08;
              compoundSlipMult = 0.82;
              compoundWearMult = 1.05;
            } else {
              compoundGripMult = 1.05;
              compoundSpeedMult = 1.02;
            }
          }

        const surfaceGrip = {
          tarmac:   1.00,
          curb:     0.94,
          gravel:   0.78,
          mud:      0.62 - wet * 0.10,
          grass:    0.50 - wet * 0.10,
          mud_deep: 0.44 - wet * 0.08
        }[car.surface] || 0.8;

        const hasOverdrive = car.overdriveTimer > 0;
        const surfaceDrag = hasOverdrive ? 1.02 : ({
          tarmac:   1.00,
          curb:     1.00,
          gravel:   0.93,
          mud:      0.87,
          grass:    0.76,
          mud_deep: 0.70
        }[car.surface] || 0.9);

        // Balanced Stat Scaling (0..4 points, sum=10 — no single stat dominates!):
        // Speed per point reduced (was 1.95 / 1.35) so 4-speed builds no longer dominate; average car (2.5pt) unchanged.
        let maxTopSpeed = (SPEED_TOP_BASE + car.stats.speed * SPEED_TOP_PER_PT) * tireSpeedMult * surfaceDrag * (hasOverdrive ? 1.0 : compoundSpeedMult);
        let engineAccel = (SPEED_ACC_BASE + car.stats.speed * SPEED_ACC_PER_PT) * (hasOverdrive ? 1.0 : compoundAccelMult);

        // Durability: below 70 the car slowly loses top speed & grip; below 35 (black smoke) boosts are weaker.
        const hp = healthPerf(car);
        const boostMul = m => 1.0 + (m - 1.0) * hp.boost;
        maxTopSpeed *= hp.speed;
        engineAccel *= 0.5 + 0.5 * hp.speed;

        if (car.inSlipstream) {
          maxTopSpeed *= 1.075; // +7.5% slipstream tow draft to reel in leader!
          engineAccel *= 1.14;
        }
        if (car.overdriveTimer > 0) {
          maxTopSpeed *= boostMul(1.29);  // 🔥 Overdrive Berserk Crystal: +29% speed & ignores surface/wet penalties!
          engineAccel *= boostMul(1.75);
        } else if (car.nitroTimer > 0) {
          maxTopSpeed *= boostMul(NITRO_TOP);  // ⚡ Nitro
          engineAccel *= boostMul(NITRO_ACC);
        } else if (car.miniTurboTimer > 0) {
          maxTopSpeed *= boostMul(1.15);  // 💜 Drift Exit Mini-Turbo Boost!
          engineAccel *= boostMul(1.42);
        }
        if (car.empSurgeTimer > 0) {
          maxTopSpeed *= boostMul(EMP_SURGE_TOP);
          engineAccel *= boostMul(1.20);
        }
        if (car.empSlowTimer > 0) {
          maxTopSpeed *= 0.68;
          engineAccel *= 0.62;
        }
        if (car.obstacleSlowTimer > 0) {
          maxTopSpeed *= 0.45; // 🚧 Severe Roadblock Impact Penalty (~2.2s heavy bog-down!)
          engineAccel *= 0.38;
        }
        if (car.bananaSpinTimer > 0) {
          car.bananaSpinTimer = Math.max(0, car.bananaSpinTimer - dt);
          car.bananaSpinPhase += dt * 14.0;
          maxTopSpeed *= 0.44;
          ctrl.throttle = 0.1;
        }
        if (car.onFire) {
          maxTopSpeed *= 0.35;
          ctrl.throttle = 0;
          ctrl.steer = Math.sin(state.time * 11 + car.id) * 0.9;
        }
        if (car.airborne) {
          ctrl.throttle = 0;
          ctrl.brake = 0;
        }

        // Dynamic 2D Bicycle + Handbrake Power-Slide + Drift Mini-Turbo + Knockback Shove Physics
        const cosA = Math.cos(car.heading);
        const sinA = Math.sin(car.heading);
        let vFwd = car.vx * cosA + car.vz * sinA;
        let vLat = -car.vx * sinA + car.vz * cosA;

        // Speed-Sensitive Steering Lock Attenuation:
        // Super calm & smooth at launch (<16 m/s), crisp & authoritative through medium/high-speed corners!
        const pLowBlend = clamp(Math.abs(vFwd) / 16.0, 0, 1);
        const baseMaxSteer = (car.isPlayerControlled ? (0.27 + 0.35 * pLowBlend) : 0.54) + car.stats.handling * 0.032;
        const speedSteerScale = 1.0 / (1.0 + Math.max(0, Math.abs(vFwd) - 16.0) * (car.isPlayerControlled ? 0.022 : 0.034));
        const maxSteer = baseMaxSteer * speedSteerScale * (ctrl.drift ? (car.isPlayerControlled ? 1.32 : 1.18) : 1.0);
        const targetSteer = ctrl.steer * maxSteer;
        const steerServo = car.isPlayerControlled ? (8.8 + 12.0 * pLowBlend) : 13.5;
        car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, dt * steerServo);

        // Longitudinal force + 6-Speed (+R) Transmission Physics (calibrated to true aero-drag equilibrium!)
        const baseAccForGear = SPEED_ACC_BASE + car.stats.speed * SPEED_ACC_PER_PT;
        const vEqFlat = (-0.32 + Math.sqrt(0.32 * 0.32 + 4 * 0.0085 * baseAccForGear)) / (2 * 0.0085);
        const refTop = Math.max(38, vEqFlat * 1.05); // ~43-45.5 m/s (real flat-road top speed)
        const GEAR_SPECS = {
          '-1': { minF: -0.35, maxF: 0.0,  rpmMinF: 0.00, rpmMaxF: 0.35, tq: 0.82 },
          '1':  { minF: 0.00,  maxF: 0.25, rpmMinF: 0.00, rpmMaxF: 0.25, tq: 1.28 },
          '2':  { minF: 0.17,  maxF: 0.43, rpmMinF: 0.12, rpmMaxF: 0.43, tq: 1.18 },
          '3':  { minF: 0.34,  maxF: 0.60, rpmMinF: 0.26, rpmMaxF: 0.60, tq: 1.11 },
          '4':  { minF: 0.50,  maxF: 0.76, rpmMinF: 0.41, rpmMaxF: 0.76, tq: 1.05 },
          '5':  { minF: 0.65,  maxF: 0.90, rpmMinF: 0.55, rpmMaxF: 0.90, tq: 1.01 },
          '6':  { minF: 0.78,  maxF: 1.50, rpmMinF: 0.62, rpmMaxF: 1.12, tq: 0.99 }
        };
        if (car.shiftCutTimer > 0) car.shiftCutTimer = Math.max(0, car.shiftCutTimer - dt);
        if (car.shiftSurgeTimer > 0) car.shiftSurgeTimer = Math.max(0, car.shiftSurgeTimer - dt);
        if (car.engineBrakeTimer > 0) car.engineBrakeTimer = Math.max(0, car.engineBrakeTimer - dt);

        // Update gear & RPM
        if (!car.isPlayerControlled || car.gearMode !== 'manual') {
          if (vFwd < -0.35 || ctrl.reverse) {
            car.gear = -1;
          } else {
            const fSpd = Math.max(0, vFwd) / refTop;
            let g = car.gear >= 1 ? car.gear : 1;
            const upThresh = [0, 0.25, 0.41, 0.57, 0.72, 0.85, 9.9];
            const dnThresh = [0, -1,   0.14, 0.31, 0.46, 0.61, 0.74];
            const sinceShift = state.time - (car.lastAutoShiftTime ?? -9);
            if (sinceShift >= 0.40) {
              while (g < 6 && fSpd > upThresh[g]) g++;
            }
            if (g === car.gear && sinceShift >= 0.30) {
              while (g > 1 && fSpd < dnThresh[g]) g--;
            }
            if (car.isPlayerControlled && g !== car.gear && car.gear >= 1) {
              const isUp = g > car.gear;
              const spdAbs = Math.abs(vFwd);
              const highSpeedShift = spdAbs > 22.0 && (isUp ? g >= 4 : g >= 3);
              car.lastAutoShiftTime = state.time;
              if (highSpeedShift) {
                car.shiftCutTimer = isUp ? 0.066 : 0.042;
                if (isUp) {
                  car.shiftSurgeTimer = 0.13;
                  // Subtle tailpipe flash on crisp 4th/5th/6th upshift!
                  if (g >= 4) {
                    const bx = car.x - Math.cos(car.heading) * 2.35;
                    const bz = car.z - Math.sin(car.heading) * 2.35;
                    emitParticle({ type: 'fire', x: bx, y: car.y + 0.36, z: bz, vx: -Math.cos(car.heading) * 6, vy: 0.7, vz: -Math.sin(car.heading) * 6, size: 0.34, ttl: 0.13, maxTtl: 0.13, color: '#38BDF8' });
                  }
                } else {
                  car.engineBrakeTimer = 0.20;
                }
                car.pitch = clamp((car.pitch || 0) + (isUp ? -0.011 : 0.009), -0.07, 0.07);
              }
              emitSfx(isUp ? 'shift_up' : 'shift_down', car.x, car.y, car.z, car.id);
            }
            car.gear = g;
          }
        }
        const gSpec = GEAR_SPECS[String(car.gear)] || GEAR_SPECS['1'];
        const fNorm = Math.max(0, vFwd) / refTop;
        let targetRpm;
        if (car.gear === -1) {
          targetRpm = 1600 + clamp(Math.abs(vFwd) / 15.0, 0, 1) * 5800;
        } else {
          const span = Math.max(0.14, gSpec.rpmMaxF - gSpec.rpmMinF);
          const posInGear = clamp((fNorm - gSpec.rpmMinF) / span, 0, 1.12);
          targetRpm = clamp(1600 + posInGear * 7100 + (ctrl.throttle > 0.2 && vFwd < 3 ? 1300 : 0), 1300, 9000);
          // Authentic rev-limiter bounce when pinned at redline in Manual Mode!
          if (car.isPlayerControlled && car.gearMode === 'manual' && car.gear < 6 && targetRpm > 8680 && ctrl.throttle > 0.2) {
            targetRpm = 8620 + Math.sin(state.time * 72.0) * 260;
          }
        }
        car.rpm = (car.rpm || 1600) + (targetRpm - (car.rpm || 1600)) * Math.min(1, dt * 15.0);

        const driftDrag = (ctrl.drift && Math.abs(ctrl.steer) > 0.12) ? (car.isPlayerControlled ? 0.88 : 0.93) : 1.0;
        let accelCmd;
        if (car.isPlayerControlled) {
          if (ctrl.reverse) {
            accelCmd = vFwd > -14.5 ? -18.0 : 0.0;
          } else if (ctrl.brake > 0) {
            // Grip-coupled ABS braking: fresh Softs bite hard; bald/wet slicks genuinely stretch braking zones!
            const brakeGrip = clamp(surfaceGrip * tireGripMult * compoundGripMult, 0.42, 1.18);
            const brakeForce = (26.0 + 18.0 * brakeGrip) * ctrl.brake;
            accelCmd = vFwd > 0 ? -Math.min(brakeForce, vFwd / Math.max(dt, 0.016)) : (vFwd < 0 ? Math.min(brakeForce, -vFwd / Math.max(dt, 0.016)) : 0);
          } else {
            const handbrakeScrub = (ctrl.drift && vFwd > 14) ? -5.5 : 0;
            // Smooth motorsport powerband: strong pull in 4800..8400 RPM, authentic bogging only when shifted way too early
            const rpmNormPB = clamp((car.rpm - 1800) / 6800, 0, 1);
            const powerband = 0.84 + 0.24 * Math.sin(Math.pow(rpmNormPB, 0.82) * Math.PI * 0.90);
            let gearMult = car.gear >= 1 ? (gSpec.tq * powerband) : 1.0;
            let gearTopCap = maxTopSpeed;
            if (car.gearMode === 'manual' && car.gear >= 1) {
              // Authentic lugging only if shifting way too early into a high gear
              if (car.gear >= 3 && fNorm < gSpec.minF * 0.78) {
                gearMult *= clamp(0.54 + 0.46 * (fNorm / Math.max(0.05, gSpec.minF * 0.78)), 0.54, 1.0);
              }
              const boostExt = (car.nitroTimer > 0 || car.overdriveTimer > 0 || car.miniTurboTimer > 0) ? 1.12 : 1.0;
              if (car.gear < 6) {
                gearTopCap = Math.min(maxTopSpeed * 1.04, refTop * gSpec.maxF * boostExt);
              } else {
                gearTopCap = maxTopSpeed * 1.04;
              }
            }
            // Authentic composed shift beat: brief crisp torque pause, then smooth re-engagement (NO rubber-band lurch!)
            const shiftPhase = car.shiftCutTimer > 0 ? 0.36 : (car.shiftSurgeTimer > 0 ? 1.04 : 1.0);
            const engBrake = (car.engineBrakeTimer > 0 && ctrl.throttle < 0.35 && vFwd > 20) ? -9.0 : 0;
            accelCmd = ctrl.throttle * engineAccel * gearMult * shiftPhase * driftDrag + handbrakeScrub + engBrake;
            if (vFwd > gearTopCap && accelCmd > 0) {
              accelCmd = (car.gearMode === 'manual' && car.gear < 6) ? -7.5 : 0;
            }
          }
        } else {
          accelCmd = ctrl.throttle * engineAccel * driftDrag - ctrl.brake * 36.0;
          if (vFwd > maxTopSpeed && accelCmd > 0) accelCmd = 0;
        }
        const dragCoeff = car.inSlipstream ? 0.0060 : 0.0085;
        const aeroDrag = dragCoeff * vFwd * Math.abs(vFwd) + 0.32 * vFwd;
        vFwd += (accelCmd - aeroDrag) * dt;
        vFwd = clamp(vFwd, car.isPlayerControlled ? -15 : -10, 76);

        // Angular velocity & lateral grip (undiluted Forza Horizon semi-sim physics: compound & tire wear genuinely felt!)
        const handlingGrip = (HANDLING_GRIP_BASE + car.stats.handling * HANDLING_GRIP_PER_PT) * surfaceGrip * tireGripMult * compoundGripMult * hp.grip;
        const turnRateFactor = car.airborne ? 0.0 : clamp(Math.abs(vFwd) / (car.isPlayerControlled ? 11.0 : 10.0), 0, 1);
        const gripTurnAuthority = car.isPlayerControlled
          ? clamp(0.18 + 0.82 * handlingGrip, 0.30, 1.28)
          : clamp(0.32 + 0.68 * handlingGrip, 0.40, 1.24);
        const driftYawMult = (ctrl.drift && Math.abs(vFwd) > 9.5 && Math.abs(ctrl.steer) > 0.10) ? (car.isPlayerControlled ? 1.46 : 1.26) : 1.0;
        // Authentic Front-Wheel Weight Transfer (Trail-Braking / Lift-Off Bite):
        // Pinning 100% throttle into a hairpin understeers; lifting gas or tapping brake shifts weight forward (+16% turn-in bite)!
        const frontLoadBonus = car.isPlayerControlled
          ? (ctrl.brake > 0.15 ? 1.18 : (ctrl.throttle < 0.25 ? 1.13 : 1.0))
          : 1.0;
        const kinYawRate = (vFwd / 2.95) * Math.tan(car.steerAngle) * gripTurnAuthority * driftYawMult * turnRateFactor;
        const absV = Math.max(8.0, Math.abs(vFwd));
        const kinFullLock = (absV / 2.95) * Math.tan(Math.max(0.05, maxSteer)) * gripTurnAuthority * driftYawMult * turnRateFactor;
        const gripFullLock = (car.isPlayerControlled ? (PLAYER_STEER_LAT_ACCEL * frontLoadBonus) : STEER_LAT_ACCEL_MAX) * gripTurnAuthority * driftYawMult / absV;
        const steerGainScale = kinFullLock > gripFullLock ? gripFullLock / kinFullLock : 1.0;
        const targetYawRate = kinYawRate * steerGainScale;
        if (!car.airborne) {
          car.yawRate += (targetYawRate - car.yawRate) * Math.min(1, dt * (car.isPlayerControlled ? 14.5 : 11.5));
        } else {
          car.yawRate *= Math.exp(-0.8 * dt);
        }

        // Hydroplaning & worn-tire instability when pushing hard on bald/wet slicks!
        if (!car.airborne && !isWetTire && wet > 0.48 && vFwd > 26) {
          car.yawRate += Math.sin(state.time * 13.5 + car.id * 2.3) * 0.78 * wet * dt;
        } else if (!car.airborne && car.isPlayerControlled && car.tireHealth < 28 && vFwd > 24 && Math.abs(ctrl.steer) > 0.35) {
          car.yawRate += Math.sin(state.time * 9.5 + car.id) * 0.38 * (1.0 - car.tireHealth / 28.0) * dt;
        }
        car.heading = wrapAngle(car.heading + car.yawRate * dt);

        // Alive centrifugal corner slip + True Controllable Tail-Out Handbrake / Auto-Drift Power-Slide!
        const wearSlipBoost = 1.0 + Math.max(0, 1.0 - tireGripMult) * 1.75;
        const isActivePlayerDrift = car.isPlayerControlled && ctrl.drift && vFwd > 9.5 && Math.abs(ctrl.steer) > 0.10;
        let baseSlip = (isDirt ? (car.isPlayerControlled ? 0.56 : 0.32) : (car.isPlayerControlled ? 0.44 : 0.15)) * wearSlipBoost;
        if (isActivePlayerDrift) {
          baseSlip = Math.max(baseSlip, 0.96);
        } else if (ctrl.drift && vFwd > 14 && Math.abs(ctrl.steer) > 0.12) {
          baseSlip = Math.max(baseSlip, 0.42);
        }
        if (!car.airborne) {
          vLat -= car.yawRate * vFwd * baseSlip * compoundSlipMult * dt;
          // Crisp drift-entry tail kick so the rear visibly swings out within ~0.16s into a controllable 18~26 deg slide!
          if (isActivePlayerDrift) {
            vLat -= Math.sign(ctrl.steer) * Math.min(vFwd * 0.28, 10.0) * dt * 5.4;
          }
        }

        // Lateral damping: tactile road weight transfer on grip, loose controllable power-slide on drift!
        let dampStrength = car.isPlayerControlled ? 2.55 : 6.4;
        if (car.airborne) dampStrength = 0.35;
        else if (car.bumpSlipTimer > 0) dampStrength = 2.0;
        else if (isActivePlayerDrift) dampStrength = 1.45;
        else if (ctrl.drift && vFwd > 14) dampStrength = 2.5;
        else if (tireGripMult < 0.72 || compoundGripMult < 0.76) dampStrength = 2.05;
        const latDamp = Math.exp(-handlingGrip * dampStrength * dt);
        vLat *= latDamp;
        if (car.isPlayerControlled && !car.airborne) {
          // Smooth anti-spinout cap (~27.5 deg max slip angle) so drifts feel heroic & controllable like Forza Horizon!
          const maxSafeLat = Math.max(4.5, Math.abs(vFwd) * 0.52);
          vLat = clamp(vLat, -maxSafeLat, maxSafeLat);
        }

        const nCos = Math.cos(car.heading);
        const nSin = Math.sin(car.heading);
        const prevX = car.x;
        const prevZ = car.z;

        const shoveDecay = Math.exp(-3.2 * dt);
        car.shoveVx *= shoveDecay;
        car.shoveVz *= shoveDecay;

        car.vx = nCos * vFwd - nSin * vLat;
        car.vz = nSin * vFwd + nCos * vLat;
        car.x += (car.vx + car.shoveVx) * dt;
        car.z += (car.vz + car.shoveVz) * dt;
        car.forwardSpeed = vFwd;
        car.lateralSpeed = vLat;
        car.speed = Math.hypot(car.vx + car.shoveVx, car.vz + car.shoveVz);
        car.slipAngle = Math.atan2(vLat + (-car.shoveVx * nSin + car.shoveVz * nCos), Math.abs(vFwd) + 2.0);
        car.wheelSpin += vFwd * dt * 2.4;

        // Build Drift Charge while power-sliding & unleash Exit Mini-Turbo upon straightening out!
        const absSlip = Math.abs(car.slipAngle);
        const driftChargingNow = !car.airborne && vFwd > 10.5 && !car.onFire && car.surface !== 'grass'
          && (absSlip > 0.135 || (ctrl.drift && absSlip > 0.105 && Math.abs(ctrl.steer) > 0.18));
        if (driftChargingNow) {
          car.driftCharge = Math.min(1.5, car.driftCharge + dt * (ctrl.drift ? 1.25 : 0.78));
        } else {
          if (!car.airborne && car.driftCharge >= 0.48 && !ctrl.drift && vFwd > 10.0 && !car.onFire) {
            const superBoost = car.driftCharge >= 1.00;
            car.miniTurboTimer = Math.max(car.miniTurboTimer, superBoost ? 1.45 : 0.95);
            emitSfx('mini_turbo', car.x, car.y, car.z, car.id);
          }
          car.driftCharge = Math.max(0, car.driftCharge - dt * 2.4);
        }

        // Tactile Suspension Body Roll & Pitch (or mid-air tumble when launched!)
        if (car.airborne) {
          car.pitch = clamp(car.pitch + car.airPitchVel * dt, -0.58, 0.65);
          car.roll = clamp(car.roll + car.airRollVel * dt, -0.68, 0.68);
        } else {
          const targetRoll = clamp(-car.yawRate * vFwd * 0.0042, -0.16, 0.16);
          const targetPitch = clamp((ctrl.brake * 0.065) - (ctrl.throttle * 0.032), -0.06, 0.08);
          car.roll += (targetRoll - car.roll) * Math.min(1, dt * 10);
          car.pitch += (targetPitch - car.pitch) * Math.min(1, dt * 10);
        }
        car.throttle = ctrl.throttle;
        car.brake = ctrl.brake;

        // Balanced Tire Wear (high handling saves ~18% tire wear over a stint!)
        if (!car.airborne) {
          const slideWear = absSlip > 0.18 ? (ctrl.drift ? 1.15 : 1.32) : 1.0;
          const surfWear = car.surface === 'gravel' ? 1.18 : 1.0;
          const handlingWearSave = 1.0 - car.stats.handling * 0.045;
          const wearRate = RULES.tireWearPerSec != null ? RULES.tireWearPerSec : 0.36;
          car.tireHealth = Math.max(0, car.tireHealth - dt * wearRate * slideWear * surfWear * compoundWearMult * handlingWearSave);
        }

        // F1 Pit-Lane Speed Limiter (90 km/h = 25 m/s) when player drives manually inside pit lane
        if (car.isPlayerControlled && (car.playerPitPhase === 'in_lane' || car.playerPitPhase === 'leaving') && car.x >= -176 && car.x <= 76 && car.z > -196.2) {
          if (vFwd > 25.0) vFwd = Math.max(25.0, vFwd - 30.0 * dt);
        }

        // Outer Guardrail / Canyon Wall Collision Check (with Pit-Lane Corridor exemption for manual player pit entry/exit!)
        const qAfter = track.queryTrack(car.x, car.z);
        const allowPitCorridor = car.isPlayerControlled && isInsidePitCorridor(car.x, car.z, car.wantsPit || car.playerPitPhase !== 'none');
        if (allowPitCorridor) {
          // Bound player smoothly inside the pit road between pit wall (z >= -195.2) and garages (z <= -177.5)
          if (car.x >= -172 && car.x <= 72) {
            if (car.z > -177.8) { car.z = -177.8; if (car.vz > 0) car.vz = 0; }
            if (car.z < -195.0 && car.playerPitPhase !== 'none') { car.z = -195.0; if (car.vz < 0) car.vz = 0; }
          }
        }
        const wallLimit = qAfter.halfWidth + 3.8;
        if (car.wallContactTimer > 0) car.wallContactTimer = Math.max(0, car.wallContactTimer - dt);
        if (!allowPitCorridor && Math.abs(qAfter.lateral) > wallLimit) {
          const sign = Math.sign(qAfter.lateral);
          const pushDist = Math.abs(qAfter.lateral) - wallLimit;
          car.x -= qAfter.sample.rx * sign * pushDist;
          car.z -= qAfter.sample.rz * sign * pushDist;
          const vn = (car.vx + car.shoveVx) * qAfter.sample.rx * sign + (car.vz + car.shoveVz) * qAfter.sample.rz * sign;
          car.shoveVx *= 0.35;
          car.shoveVz *= 0.35;
          if (vn > 0) {
            car.vx -= qAfter.sample.rx * sign * vn * 1.35;
            car.vz -= qAfter.sample.rz * sign * vn * 1.35;
            // Count one hit per scrape, not one per 60Hz frame of contact (a continuous grind = 1 hit).
            if (car.wallContactTimer <= 0) car.telemetry.wallHits++;
            car.wallContactTimer = 0.6;
            if (vn > 6.0) {
              emitSfx('bump', car.x, car.y, car.z, car.id);
              for (let k = 0; k < 7; k++) {
                emitParticle({
                  type: 'spark',
                  x: car.x, y: car.y + 0.5, z: car.z,
                  vx: (Math.random() - 0.5) * 14, vy: 2 + Math.random() * 7, vz: (Math.random() - 0.5) * 14,
                  size: 0.28, ttl: 0.32, maxTtl: 0.32, color: '#FDE047'
                });
              }
            }
            // Durability loss scales with the impact speed into the wall (light scrapes cost little)
            if (vn > 2.5) {
              rollStabilityHazard(car, clamp(vn / 18.0, 0.10, 0.85), '高速擦撞护栏');
            }
          }
        }

        // Stuck detection -> Summon Rescue Helicopter (never kidnap a player car parking in pit lane or reversing!)
        const playerFreeStop = car.isPlayerControlled && (car.playerPitPhase !== 'none' || car.wantsPit || car.surface === 'tarmac' || car.surface === 'curb');
        const stuckLimit = car.isPlayerControlled ? 6.5 : 3.5;
        if (!playerFreeStop && car.speed < 2.2 && state.time > 6.5 && !car.finished) {
          car.stuckTimer += dt;
          if (car.stuckTimer > stuckLimit) {
            car.stuckTimer = 0;
            summonHelicopter(car, '冲出赛道受困');
          }
        } else {
          car.stuckTimer = Math.max(0, car.stuckTimer - dt * 2);
        }

        // Continuous Non-Flickering Visual VFX (Tire Smoke, Drift Charge Sparks, Wet Spray, Mud Plumes, Nitro/Overdrive/Mini-Turbo)
        const isDrifting = (absSlip > 0.125 || (ctrl.drift && absSlip > 0.095)) && car.speed > 10.5;
        const isMuddy = (car.surface === 'mud' || car.surface === 'gravel' || car.surface === 'mud_deep') && car.speed > 8;

        if ((isDrifting || ctrl.brake > 0.72) && wet < 0.75) {
          const skCol = isMuddy ? '#6B4423' : '#1E242B';
          addSkid(prevX, car.y + 0.03, prevZ, car.x, car.y + 0.03, car.z, skCol, isMuddy ? 0.55 : 0.46);
        }

        // Drift Charge Wheel-Rim Sparks (Blue -> Gold when Mini-Turbo is charged and ready to pop!)
        if (car.driftCharge >= 0.45 && Math.random() < 0.65) {
          const spkSide = Math.sign(car.slipAngle || 1) * 0.88;
          emitParticle({
            type: 'spark',
            x: car.x - nCos * 1.65 - nSin * spkSide,
            y: car.y + 0.18,
            z: car.z - nSin * 1.65 + nCos * spkSide,
            vx: -car.vx * 0.2 + (Math.random() - 0.5) * 4.5,
            vy: 0.9 + Math.random() * 2.2,
            vz: -car.vz * 0.2 + (Math.random() - 0.5) * 4.5,
            size: car.driftCharge >= 1.05 ? 0.32 : 0.24,
            ttl: 0.20,
            maxTtl: 0.20,
            color: car.driftCharge >= 1.05 ? '#FACC15' : '#60A5FA'
          });
        }

        // Wet Track F1 Water Spray Roostertail from Left & Right Rear Wheels (fine mist, never blocks center lens!)
        if (wet > 0.30 && onPaved && car.speed > 14 && Math.random() < 0.55) {
          const side = Math.random() < 0.5 ? -0.84 : 0.84;
          emitParticle({
            type: 'water_spray',
            x: car.x - nCos * 1.95 - nSin * side + (Math.random() - 0.5) * 0.35,
            y: car.y + 0.24,
            z: car.z - nSin * 1.95 + nCos * side + (Math.random() - 0.5) * 0.35,
            vx: -car.vx * 0.14 + (Math.random() - 0.5) * 1.8,
            vy: 0.85 + Math.random() * 1.1 * wet,
            vz: -car.vz * 0.14 + (Math.random() - 0.5) * 1.8,
            size: 0.34 + wet * 0.18,
            ttl: 0.32,
            maxTtl: 0.32,
            color: '#DBEAFE'
          });
        }
        if (isDrifting || isMuddy) {
          const dustCol = car.surface === 'mud' || car.surface === 'mud_deep'
            ? '#8B5A2B'
            : (car.surface === 'gravel' ? '#C9A36B' : '#E2E8F0');
          emitParticle({
            type: 'dust',
            x: car.x - nCos * 1.8 + (Math.random() - 0.5) * 1.1,
            y: car.y + 0.22,
            z: car.z - nSin * 1.8 + (Math.random() - 0.5) * 1.1,
            vx: -car.vx * 0.15 + (Math.random() - 0.5) * 2.4,
            vy: 0.9 + Math.random() * 1.5,
            vz: -car.vz * 0.15 + (Math.random() - 0.5) * 2.4,
            size: isMuddy ? 1.15 : 0.88,
            ttl: 0.62,
            maxTtl: 0.62,
            color: dustCol
          });
        }

        // High-frequency Exhaust Jet Plume: Magenta Overdrive > Sky-Blue Nitro > Violet Drift Mini-Turbo!
        if (car.overdriveTimer > 0 || car.nitroTimer > 0 || car.miniTurboTimer > 0) {
          const flameCol = car.overdriveTimer > 0 ? '#EC4899' : (car.nitroTimer > 0 ? '#38BDF8' : '#A855F7');
          const flameSz = car.overdriveTimer > 0 ? 0.68 : (car.nitroTimer > 0 ? 0.52 : 0.44);
          for (let side of [-0.42, 0.42]) {
            const px = car.x - nCos * 2.25 - nSin * side;
            const pz = car.z - nSin * 2.25 + nCos * side;
            emitParticle({
              type: 'nitro',
              x: px, y: car.y + 0.36, z: pz,
              vx: -nCos * 16 + car.vx * 0.4,
              vy: (Math.random() - 0.5) * 0.6,
              vz: -nSin * 16 + car.vz * 0.4,
              size: flameSz,
              ttl: 0.22,
              maxTtl: 0.22,
              color: flameCol
            });
          }
        }

        // Damage Black Smoke / Engine Fire
        // Lighter trail than before so a damaged car no longer blacks out the chase / on-board cameras
        if ((car.smoking && Math.random() < 0.45) || car.onFire) {
          emitParticle({
            type: 'smoke',
            x: car.x - nCos * 1.6 + (Math.random() - 0.5) * 0.5,
            y: car.y + 0.6,
            z: car.z - nSin * 1.6 + (Math.random() - 0.5) * 0.5,
            vx: (Math.random() - 0.5) * 1.6,
            vy: 1.9 + Math.random() * 1.4,
            vz: (Math.random() - 0.5) * 1.6,
            size: car.onFire ? 0.95 : 0.62,
            ttl: car.onFire ? 0.78 : 0.55,
            maxTtl: car.onFire ? 0.78 : 0.55,
            color: car.onFire ? '#1F2937' : '#4B5563'
          });
        }
        if (car.onFire) {
          emitParticle({
            type: 'fire',
            x: car.x - nCos * 0.9 + (Math.random() - 0.5) * 0.45,
            y: car.y + 0.72,
            z: car.z - nSin * 0.9 + (Math.random() - 0.5) * 0.45,
            vx: (Math.random() - 0.5) * 2.2,
            vy: 3.2 + Math.random() * 2.0,
            vz: (Math.random() - 0.5) * 2.2,
            size: 0.78,
            ttl: 0.35,
            maxTtl: 0.35,
            color: '#F97316'
          });
        }
      }

      // 🚩 Red flag bookkeeping: pause once everybody is parked. After RF_PROCESSION_MAX seconds of footage the
      // stragglers are placed straight into their boxes (their gaps were already recorded when the flag came out,
      // so this changes nothing in the result — it only saves up to 1.5 minutes of slow driving).
      if (state.redFlag && state.redFlag.stage === 'procession') {
        if (state.time - state.redFlag.triggerTime > RF_PROCESSION_MAX) {
          for (const c of cars) {
            if (c.hiddenInTest || c.finished || !state.redFlag.snapshot[c.id]) continue;
            if (c.pitState === 'waiting' && c.redFlagHold) continue;
            if (c.rescuedByHeli) {
              const hi = helicopters.findIndex(h => h.car === c);
              if (hi >= 0) helicopters.splice(hi, 1);
              c.rescuedByHeli = false;
            }
            const box = pitBoxFor(c);
            c.x = box.x; c.z = box.z; c.y = 0.04; c.heading = 0; c.speed = 0; c.vx = 0; c.vz = 0;
            c.pitPath = null; c.pitState = 'waiting'; c.redFlagHold = true; c.wantsPit = false; c.onFire = false;
            const q = track.queryTrack(c.x, c.z);
            c.s = q.s; c.prevS = q.s;
          }
        }
        if (redFlagReadyToPause()) enterRedFlagPause();
      } else if (state.redFlag && state.redFlag.stage === 'releasing' && state.racePhase === 'racing') {
        if (cars.every(c => c.hiddenInTest || c.pitState === 'none' || !c.redFlagRelease)) state.redFlag.stage = 'done';
      }

      // 2. Real Car-to-Car Shoving, High-Speed Rear-End Airborne Launch ("顶飞", Shield Immune!) & PIT Spin Physics!
      for (let i = 0; state.racePhase === 'racing' && i < cars.length; i++) {
        const a = cars[i];
        if (a.hiddenInTest || a.isSpectatorCar || a.pitState !== 'none' || a.rescuedByHeli) continue;
        for (let j = i + 1; j < cars.length; j++) {
          const b = cars[j];
          if (b.hiddenInTest || b.isSpectatorCar || b.pitState !== 'none' || b.rescuedByHeli) continue;
          // If one car was already launched high into the air (>1.35m vertical separation), let cars pass cleanly underneath!
          if (Math.abs(a.y - b.y) > 1.35) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.001 || dist > 4.25) continue;

          const nx = dx / dist;
          const nz = dz / dist;
          // Oriented bounding capsule: ~2.18m door-to-door side contact, ~4.00m nose-to-tail bumper contact!
          const avgCos = (Math.cos(a.heading) + Math.cos(b.heading)) * 0.5;
          const avgSin = (Math.sin(a.heading) + Math.sin(b.heading)) * 0.5;
          const fLen = Math.hypot(avgCos, avgSin) || 1;
          const along = Math.abs(nx * (avgCos / fLen) + nz * (avgSin / fLen));
          const minDist = 2.18 + 1.82 * along;

          if (dist < minDist) {
            const massA = (1.0 + a.stats.stability * 0.18) * (a.shieldTimer > 0 ? 2.8 : 1.0);
            const massB = (1.0 + b.stats.stability * 0.18) * (b.shieldTimer > 0 ? 2.8 : 1.0);
            const invSum = 1.0 / (massA + massB);
            const shareA = massB * invSum;
            const shareB = massA * invSum;

            const overlap = minDist - dist;
            a.x -= nx * overlap * shareA;
            a.z -= nz * overlap * shareA;
            b.x += nx * overlap * shareB;
            b.z += nz * overlap * shareB;

            const rvx = (b.vx + b.shoveVx) - (a.vx + a.shoveVx);
            const rvz = (b.vz + b.shoveVz) - (a.vz + a.shoveVz);
            const relNormalVel = rvx * nx + rvz * nz;

            if (relNormalVel < 1.8) {
              const closingSpd = Math.max(0, -relNormalVel);

              // Check for High-Speed Rear-End Ramming Airborne Launch ("顶飞"):
              // Determine if A is ramming B from behind (nx,nz points A->B, aligned with B's forward vector) or B is ramming A from behind!
              const aCos = Math.cos(a.heading), aSin = Math.sin(a.heading);
              const bCos = Math.cos(b.heading), bSin = Math.sin(b.heading);
              const aRearHitsB = (nx * bCos + nz * bSin);       // > 0.45 means B is ahead of A along B's heading
              const bRearHitsA = ((-nx) * aCos + (-nz) * aSin); // > 0.45 means A is ahead of B along A's heading

              let attacker = null, victim = null, ramDirX = 0, ramDirZ = 0;
              if (aRearHitsB > 0.42 && a.speed > b.speed + 4.0) {
                attacker = a; victim = b; ramDirX = nx; ramDirZ = nz;
              } else if (bRearHitsA > 0.42 && b.speed > a.speed + 4.0) {
                attacker = b; victim = a; ramDirX = -nx; ramDirZ = -nz;
              }

              const attackerBoosting = attacker && (attacker.nitroTimer > 0 || attacker.overdriveTimer > 0);
              const speedDiff = attacker ? (attacker.speed - victim.speed) : 0;
              const notAiTeammate = attacker && victim && (attacker.teamIdx !== victim.teamIdx || attacker.isPlayerControlled);
              // Realistic Motorsport Blocking vs Ram Launch:
              // - Without Nitro: requires HUGE ~70+ km/h speed diff (only happens slamming into a stalled/crawling car!)
              // - With Nitro/Overdrive: easier, but STILL requires a substantial ~45+ km/h speed advantage!
              const qualifiesForLaunch = attacker && victim && notAiTeammate && !victim.airborne && victim.knockupCooldown <= 0 &&
                (state.time > 9.0 || track.isTestTrack) &&
                ((attackerBoosting && closingSpd >= 13.0 && speedDiff >= 12.5 + victim.stats.stability * STAB_LAUNCH_PER_PT) ||
                 (closingSpd >= 20.5 && speedDiff >= 19.5 + victim.stats.stability * STAB_LAUNCH_PER_PT));

              if (qualifiesForLaunch) {
                if (victim.shieldTimer > 0) {
                  // 开护盾霸体不怕！Shielded front car stands rock-solid and recoils the ramming attacker!
                  victim.knockupCooldown = 1.2;
                  attacker.shoveVx -= ramDirX * 14.0;
                  attacker.shoveVz -= ramDirZ * 14.0;
                  attacker.vx *= 0.68;
                  attacker.vz *= 0.68;
                  attacker.bumpSlipTimer = 0.45;
                  emitSfx('shield', victim.x, victim.y + 0.5, victim.z, victim.id);
                  for (let k = 0; k < 12; k++) {
                    emitParticle({
                      type: 'spark',
                      x: victim.x, y: victim.y + 0.6, z: victim.z,
                      vx: (Math.random() - 0.5) * 18, vy: 2 + Math.random() * 8, vz: (Math.random() - 0.5) * 18,
                      size: 0.36, ttl: 0.32, maxTtl: 0.32, color: '#FACC15'
                    });
                  }
                  continue;
                } else {
                  // 💥 AIRBORNE LAUNCH ("顶飞")!
                  const stabResist = 1.0 - victim.stats.stability * 0.075;
                  const launchVy = clamp((8.6 + closingSpd * 0.36 + (attackerBoosting ? 2.2 : 0)) * stabResist, 8.8, 13.8);
                  const sideToss = (victim.id % 2 === 0 ? 1 : -1) * (4.2 + Math.random() * 2.5);
                  const perpX = -ramDirZ, perpZ = ramDirX;

                  victim.airborne = true;
                  victim.vy = launchVy;
                  victim.y += 0.22;
                  victim.knockupCooldown = 2.6;
                  victim.vx = victim.vx * 0.58 + ramDirX * 11.5 + perpX * sideToss;
                  victim.vz = victim.vz * 0.58 + ramDirZ * 11.5 + perpZ * sideToss;
                  victim.shoveVx = ramDirX * 8.0 + perpX * sideToss * 0.8;
                  victim.shoveVz = ramDirZ * 8.0 + perpZ * sideToss * 0.8;
                  victim.airPitchVel = (Math.random() < 0.5 ? 1 : -1) * 3.4;
                  victim.airRollVel = (sideToss > 0 ? 1 : -1) * 4.6;
                  victim.yawRate += (sideToss > 0 ? 1 : -1) * 3.6;
                  victim.bananaSpinTimer = Math.max(victim.bananaSpinTimer, 0.65);

                  // Attacker plows right through while keeping strong momentum!
                  const keepRatio = attackerBoosting ? 0.88 : 0.78;
                  attacker.vx *= keepRatio;
                  attacker.vz *= keepRatio;

                  attacker.telemetry.ramLaunchesDealt = (attacker.telemetry.ramLaunchesDealt || 0) + 1;
                  victim.telemetry.ramLaunchesTaken = (victim.telemetry.ramLaunchesTaken || 0) + 1;
                  attacker.telemetry.carCollisions++;
                  victim.telemetry.carCollisions++;

                  const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5, my = (a.y + b.y) * 0.5 + 0.55;
                  emitSfx('explosion_missile', mx, my, mz, attacker.id);
                  empWaves.push({
                    x: mx, y: my, z: mz,
                    ownerId: attacker.id, teamIdx: attacker.teamIdx,
                    radius: 1.0, maxRadius: 9.5, ttl: 0.36, isPulseArmor: true
                  });
                  for (let k = 0; k < 18; k++) {
                    emitParticle({
                      type: k % 3 === 0 ? 'fire' : 'spark',
                      x: mx, y: my, z: mz,
                      vx: (Math.random() - 0.5) * 20, vy: 3 + Math.random() * 10, vz: (Math.random() - 0.5) * 20,
                      size: k % 3 === 0 ? 0.95 : 0.38, ttl: 0.38, maxTtl: 0.38,
                      color: k % 2 === 0 ? '#38BDF8' : '#FACC15'
                    });
                  }
                  const boostTag = attackerBoosting ? '氮气追尾' : '高速冲顶';
                  pushRadio(attacker.team, `第 ${attacker.teamIdx + 1} 号车队 · #${attacker.num}`, `💥 ${boostTag}顶飞第 ${victim.teamIdx + 1} 号车队 #${victim.num}`, 'RAM 💥', 3, 'minor');
                  highlightEvents.push({ time: state.time, carId: attacker.id, victimId: victim.id, type: 'ram_launch', label: `💥 #${attacker.num} 顶飞 #${victim.num}`, duration: 3.6 });
                  rollStabilityHazard(victim, 0.72, '被后车高速顶飞');
                  continue;
                }
              }

              // Realistic wheel-to-wheel door-rub / defensive blocking impulse (firm & tactical, not easy to punt aside!)
              const shoveMag = clamp(closingSpd * 1.05 + 2.6 * (1.0 - along * 0.45), 2.4, 15.5);

              if (a.shieldTimer <= 0) {
                a.shoveVx -= nx * shoveMag * shareA * 1.05;
                a.shoveVz -= nz * shoveMag * shareA * 1.05;
                a.vx -= nx * closingSpd * shareA * 0.55;
                a.vz -= nz * closingSpd * shareA * 0.55;
                a.bumpSlipTimer = Math.max(a.bumpSlipTimer, 0.34);
                a.roll = clamp(a.roll - 0.10, -0.22, 0.22);
              }
              if (b.shieldTimer <= 0) {
                b.shoveVx += nx * shoveMag * shareB * 1.05;
                b.shoveVz += nz * shoveMag * shareB * 1.05;
                b.vx += nx * closingSpd * shareB * 0.55;
                b.vz += nz * closingSpd * shareB * 0.55;
                b.bumpSlipTimer = Math.max(b.bumpSlipTimer, 0.34);
                b.roll = clamp(b.roll + 0.10, -0.22, 0.22);
              }

              // PIT-Maneuver Yaw Torque when clipping rival's rear quarter panel!
              const hitFwdOnB = (-dx) * bCos + (-dz) * bSin;
              const hitRightOnB = (-dx) * (-bSin) + (-dz) * bCos;
              if (hitFwdOnB < -0.55 && Math.abs(hitRightOnB) > 0.35 && b.shieldTimer <= 0) {
                b.yawRate += Math.sign(hitRightOnB) * clamp(shoveMag * 0.15 * shareB * 2.0, 0.5, 2.2);
              }
              const hitFwdOnA = dx * aCos + dz * aSin;
              const hitRightOnA = dx * (-aSin) + dz * aCos;
              if (hitFwdOnA < -0.55 && Math.abs(hitRightOnA) > 0.35 && a.shieldTimer <= 0) {
                a.yawRate += Math.sign(hitRightOnA) * clamp(shoveMag * 0.15 * shareA * 2.0, 0.5, 2.2);
              }

              // Emit bright door-banging sparks at contact point!
              if (closingSpd > 2.0 || Math.random() < 0.38) {
                const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5, my = (a.y + b.y) * 0.5 + 0.45;
                for (let k = 0; k < 6; k++) {
                  emitParticle({
                    type: 'spark',
                    x: mx, y: my, z: mz,
                    vx: (Math.random() - 0.5) * 16, vy: 2.2 + Math.random() * 6.5, vz: (Math.random() - 0.5) * 16,
                    size: 0.29, ttl: 0.30, maxTtl: 0.30, color: k % 2 === 0 ? '#FDE047' : '#FB923C'
                  });
                }
              }

              if (closingSpd > 4.0) {
                emitSfx('bump', (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5, a.id);
                // one collision per 0.6 s of contact (not one per frame)
                if (state.time - (a.lastBumpTime ?? -9) > 0.6) a.telemetry.carCollisions++;
                if (state.time - (b.lastBumpTime ?? -9) > 0.6) b.telemetry.carCollisions++;
                a.lastBumpTime = state.time;
                b.lastBumpTime = state.time;
                // light door-banging costs little; real hits cost more
                const bumpSev = clamp((closingSpd - 4.0) / 20.0, 0.03, 0.5);
                rollStabilityHazard(a, bumpSev, '近身激烈顶撞');
                rollStabilityHazard(b, bumpSev, '近身激烈顶撞');
              }
            }
          }
        }
      }

      // 3. Update Delayed-Homing Dodgeable Missiles!
      //    - First 0.35s: flies straight without guidance (delayed lock)
      //    - Mid-course (>11m): smooth 1.72 rad/s tracking
      //    - Terminal (<11m): guidance locks/freezes (0.15 rad/s) + tight 1.82m hitbox so last-second steering jinks dodge cleanly!
      for (let i = missiles.length - 1; i >= 0; i--) {
        const m = missiles[i];
        m.ttl -= dt;
        m.age = (m.age || 0) + dt;
        if (m.ttl <= 0) {
          missiles.splice(i, 1);
          continue;
        }

        const mCos = Math.cos(m.heading);
        const mSin = Math.sin(m.heading);

        if (m.age >= (m.homingDelay ?? 0.35)) {
          let bestTarget = null;
          let bestScore = 85.0;
          for (const c of cars) {
            if (c.hiddenInTest || c.teamIdx === m.teamIdx || c.pitState !== 'none' || c.rescuedByHeli) continue;
            const dx = c.x - m.x;
            const dz = c.z - m.z;
            const d = Math.hypot(dx, dz);
            if (d < 82 && d > 0.5) {
              const dot = (dx * mCos + dz * mSin) / d;
              if (dot > 0.78 && d < bestScore) {
                bestScore = d;
                bestTarget = c;
              }
            }
          }

          if (bestTarget) {
            if (bestScore <= MISSILE_TERMINAL_LOCK) {
              m.terminalLocked = true; // Terminal guidance freeze: sharp jink now beats the missile!
            }
            const maxTurnRate = m.terminalLocked ? 0.15 : 1.72;
            const desired = Math.atan2(bestTarget.z - m.z, bestTarget.x - m.x);
            m.heading = wrapAngle(m.heading + clamp(wrapAngle(desired - m.heading), -maxTurnRate * dt, maxTurnRate * dt));
          }
        }

        m.x += Math.cos(m.heading) * m.speed * dt;
        m.z += Math.sin(m.heading) * m.speed * dt;
        const qm = track.queryTrack(m.x, m.z);
        m.y = qm.elev + 0.65;

        emitParticle({
          type: 'missile_trail',
          x: m.x, y: m.y, z: m.z,
          vx: (Math.random() - 0.5) * 1.5, vy: 0.4, vz: (Math.random() - 0.5) * 1.5,
          size: 0.55, ttl: 0.28, maxTtl: 0.28, color: m.age < (m.homingDelay ?? 0.35) ? '#FDE047' : '#FB7185'
        });

        let exploded = Math.abs(qm.lateral) > qm.halfWidth + 4.5;
        const postCos = Math.cos(m.heading), postSin = Math.sin(m.heading);
        for (const c of cars) {
          if (c.hiddenInTest || c.id === m.ownerId || c.teamIdx === m.teamIdx || c.pitState !== 'none' || c.rescuedByHeli) continue;
          if (c.airborne && (c.y - m.y) > 1.35) continue;
          const dx = c.x - m.x, dz = c.z - m.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.82) {
            exploded = true;
            c.telemetry.missileHitsTaken++;
            if (c.shieldTimer <= 0) {
              // Hit reward for the shooter: short boost + part of the cooldown refunded
              const shooter = cars[m.ownerId];
              if (shooter && !shooter.finished) {
                shooter.miniTurboTimer = Math.max(shooter.miniTurboTimer, MISSILE_HIT_BOOST);
                shooter.skillCharge = Math.min(shooter.skillMaxCd, shooter.skillCharge + shooter.skillMaxCd * MISSILE_HIT_REFUND);
              }
              c.vx *= stabKeep(c, MISSILE_SPEED_KEEP);
              c.vz *= stabKeep(c, MISSILE_SPEED_KEEP);
              c.bananaSpinTimer = Math.max(c.bananaSpinTimer, MISSILE_SPIN * stabResilience(c));
              rollStabilityHazard(c, 0.88, '被追踪导弹直接命中');
            }
            break;
          } else if (d < 4.3 && m.nearMissedIds && !m.nearMissedIds.includes(c.id)) {
            const passDot = dx * postCos + dz * postSin;
            if (passDot < -0.4) {
              m.nearMissedIds.push(c.id);
            }
          }
        }

        if (exploded) {
          emitSfx('explosion_missile', m.x, m.y, m.z, m.ownerId);
          for (let k = 0; k < 16; k++) {
            emitParticle({
              type: 'fire',
              x: m.x, y: m.y + 0.4, z: m.z,
              vx: (Math.random() - 0.5) * 18, vy: 2 + Math.random() * 10, vz: (Math.random() - 0.5) * 18,
              size: 1.25, ttl: 0.45, maxTtl: 0.45, color: k % 2 === 0 ? '#F97316' : '#FACC15'
            });
          }
          missiles.splice(i, 1);
        }
      }

      // 4. Update Bananas (1.4s spin + heavy slow — Teammate NOT immune!)
      for (let i = bananas.length - 1; i >= 0; i--) {
        const b = bananas[i];
        b.ttl -= dt;
        if (b.ttl <= 0) {
          bananas.splice(i, 1);
          continue;
        }
        for (const c of cars) {
          if (c.hiddenInTest || c.isPaceDrone || c.isSpectatorCar) continue;
          if (c.id === b.ownerId && b.ttl > BANANA_TTL - 1.2) continue; // Only brief self-drop grace; teammates ARE vulnerable!
          if (c.pitState !== 'none' || c.rescuedByHeli || (c.airborne && (c.y - b.y) > 1.0)) continue;
          if (Math.hypot(c.x - b.x, c.z - b.z) < 2.05) {
            emitSfx('banana_slip', c.x, c.y, c.z, c.id);
            if (c.shieldTimer <= 0) {
              c.bananaSpinTimer = BANANA_SPIN * stabResilience(c);
              c.vx *= stabKeep(c, BANANA_SPEED_KEEP);
              c.vz *= stabKeep(c, BANANA_SPEED_KEEP);
              c.telemetry.bananaHitsTaken++;
              if (c.teamIdx === b.teamIdx && c.id !== b.ownerId) {
                pushRadio(c.team, `第 ${c.teamIdx + 1} 号车队 · #${c.num}`, `🍌 踩中香蕉皮打滑失控`, 'SLIP 🍌', 2, 'minor');
              }
              rollStabilityHazard(c, 0.40, '踩中香蕉皮失控打转');
            }
            bananas.splice(i, 1);
            break;
          }
        }
      }

      // 4A. Update Knockable & Respawning Road Obstacles (1.0s vehicle slow on impact + flying barrel + respawn!)
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.state === 'active') {
          if (ob.popScale < 1.0) ob.popScale = Math.min(1.0, ob.popScale + dt * 4.5);
          if (ob.isMovingSled && ob.spRef) {
            ob.latOffset = Math.sin(state.time * ob.sledOmega + ob.sledPhase) * ob.sledAmp;
            ob.x = ob.spRef.x + ob.spRef.rx * ob.latOffset;
            ob.z = ob.spRef.z + ob.spRef.rz * ob.latOffset;
            ob.yaw += dt * 1.4;
          }
          for (const c of cars) {
            if (c.hiddenInTest || c.isSpectatorCar || c.isPaceDrone || c.pitState !== 'none' || c.rescuedByHeli) continue;
            if (c.airborne && (c.y - ob.y) > 1.25) continue;
            const dx = ob.x - c.x, dz = ob.z - c.z;
            const d = Math.hypot(dx, dz);
            if (d < 2.05) {
              // Knock the roadblock barrel flying off the road!
              const cCos = Math.cos(c.heading), cSin = Math.sin(c.heading);
              const sideX = d > 0.05 ? dx / d : -cSin;
              const sideZ = d > 0.05 ? dz / d : cCos;
              const launchSpd = Math.max(20.0, c.speed * 0.92);
              ob.state = 'flying';
              ob.timer = 1.45;
              ob.vx = cCos * launchSpd + sideX * 7.5;
              ob.vz = cSin * launchSpd + sideZ * 7.5;
              ob.vy = 7.6 + Math.min(7.5, c.speed * 0.16);
              ob.vPitch = 11.0;
              ob.vRoll = (Math.random() < 0.5 ? -1 : 1) * 10.0;

              emitSfx('bump', ob.x, ob.y + 0.5, ob.z, c.id);
              for (let k = 0; k < 18; k++) {
                emitParticle({
                  type: 'spark',
                  x: ob.x, y: ob.y + 0.55, z: ob.z,
                  vx: (Math.random() - 0.5) * 19, vy: 2.5 + Math.random() * 9, vz: (Math.random() - 0.5) * 19,
                  size: 0.42, ttl: 0.42, maxTtl: 0.42, color: k % 2 === 0 ? '#FB923C' : '#F8FAFC'
                });
              }

              // Heavy 2.2-second crunch & speed loss (Shield / Overdrive smashes cleanly without slowdown or hit penalty!)
              if (c.shieldTimer <= 0 && c.overdriveTimer <= 0) {
                c.telemetry.obstacleHits = (c.telemetry.obstacleHits || 0) + 1;
                c.obstacleSlowTimer = 2.2 * stabResilience(c);
                c.vx *= stabKeep(c, 0.42);
                c.vz *= stabKeep(c, 0.42);
                c.speed = Math.hypot(c.vx, c.vz);
                c.forwardSpeed = c.speed;
                c.nitroTimer = 0;
                c.miniTurboTimer = 0;
                c.driftCharge *= 0.25;
                c.pitch = -0.11;
                c.shoveVx -= sideX * 5.2;
                c.shoveVz -= sideZ * 5.2;
                c.bumpSlipTimer = Math.max(c.bumpSlipTimer, 0.68);
                rollStabilityHazard(c, 0.42, '猛烈撞击赛道路障防撞桶');
              }
              break;
            }
          }
        } else if (ob.state === 'flying') {
          ob.timer -= dt;
          ob.vy -= 24.0 * dt;
          ob.x += ob.vx * dt;
          ob.y += ob.vy * dt;
          ob.z += ob.vz * dt;
          ob.pitch += ob.vPitch * dt;
          ob.roll += ob.vRoll * dt;
          if (ob.y < ob.baseY) {
            ob.y = ob.baseY;
            ob.vy = Math.abs(ob.vy) * 0.38;
            ob.vx *= 0.68;
            ob.vz *= 0.68;
          }
          if (ob.timer <= 0) {
            ob.state = 'cooldown';
            ob.timer = ob.respawnDelay;
          }
        } else if (ob.state === 'cooldown') {
          ob.timer -= dt;
          if (ob.timer <= 0) {
            ob.state = 'active';
            ob.x = ob.baseX;
            ob.y = ob.baseY;
            ob.z = ob.baseZ;
            ob.vx = 0; ob.vy = 0; ob.vz = 0;
            ob.pitch = 0; ob.roll = 0;
            ob.popScale = 0.15;
          }
        }
      }

      // 4B. Update Anti-Runaway Leader Bombs & 4-Type Track Supply Pickups!
      for (let i = bombs.length - 1; i >= 0; i--) {
        const bm = bombs[i];
        bm.ttl -= dt;
        if (bm.armTimer > 0) bm.armTimer -= dt;
        if (bm.ttl <= 0) {
          bombs.splice(i, 1);
          continue;
        }
        if (bm.armTimer > 0) continue;

        let detonated = false;
        for (const c of cars) {
          if (c.hiddenInTest || c.isSpectatorCar || c.isPaceDrone || c.pitState !== 'none' || c.rescuedByHeli) continue;
          const dx = c.x - bm.x, dz = c.z - bm.z;
          const d = Math.hypot(dx, dz);
          if (d < 2.65) {
            detonated = true;
            c.telemetry.bombHitsTaken++;
            if (c.shieldTimer <= 0) {
              const pushX = d > 0.05 ? dx / d : -Math.sin(c.heading);
              const pushZ = d > 0.05 ? dz / d : Math.cos(c.heading);
              c.shoveVx += pushX * 15.0;
              c.shoveVz += pushZ * 15.0;
              c.bumpSlipTimer = 0.70;
              c.vx *= stabKeep(c, 0.36);
              c.vz *= stabKeep(c, 0.36);
              c.bananaSpinTimer = Math.max(c.bananaSpinTimer, 1.45 * stabResilience(c));
              pushRadio(c.team, `第 ${c.teamIdx + 1} 号车队 · #${c.num}`, `💥 撞中赛道高爆路障失控`, 'BOOM 💥', 3, 'minor');
              rollStabilityHazard(c, 1.05, '撞上头名路障炸弹');
            }
            break;
          }
        }

        if (detonated) {
          emitSfx('explosion_bomb', bm.x, bm.y, bm.z, -1);
          empWaves.push({
            x: bm.x, y: bm.y, z: bm.z,
            ownerId: -1, teamIdx: -1,
            radius: 1.2, maxRadius: 12.0, ttl: 0.45, isBombBlast: true
          });
          for (let k = 0; k < 26; k++) {
            emitParticle({
              type: k % 3 === 0 ? 'spark' : 'fire',
              x: bm.x, y: bm.y + 0.5, z: bm.z,
              vx: (Math.random() - 0.5) * 24, vy: 3 + Math.random() * 13, vz: (Math.random() - 0.5) * 24,
              size: 1.45, ttl: 0.55, maxTtl: 0.55, color: k % 2 === 0 ? '#EF4444' : '#FACC15'
            });
          }
          bombs.splice(i, 1);
        }
      }

      for (let i = trackItems.length - 1; i >= 0; i--) {
        const it = trackItems[i];
        if (!it.active) continue;
        it.ttl -= dt;
        if (it.ttl <= 0) {
          it.active = false;
          continue;
        }
        for (const c of cars) {
          // Each car can pick at most 1 item per airdrop wave so the Front Group cannot eat Batch 2 too!
          if (c.hiddenInTest || c.isSpectatorCar || c.isPaceDrone || c.pitState !== 'none' || c.rescuedByHeli || c.lastItemWavePicked === it.waveId) continue;
          if (Math.hypot(c.x - it.x, c.z - it.z) < 2.85) {
            it.active = false;
            c.lastItemWavePicked = it.waveId;
            c.telemetry.itemsPicked++;
            emitSfx('item_pickup', it.x, it.y, it.z, c.id);

            let burstCol = '#38BDF8';
            if (it.type === 'overdrive') {
              c.overdriveTimer = 3.0;
              c.smoking = false;
              c.smokeTimer = 0;
              burstCol = '#EC4899';
            } else if (it.type === 'pulse_armor') {
              c.shieldTimer = Math.max(c.shieldTimer, 4.5);
              c.empSlowTimer = 0;
              c.bananaSpinTimer = 0;
              c.smoking = false;
              c.smokeTimer = 0;
              burstCol = '#FACC15';
              empWaves.push({
                x: c.x, y: c.y + 0.65, z: c.z,
                ownerId: c.id, teamIdx: c.teamIdx,
                radius: 1.2, maxRadius: 16.5, ttl: 0.48, isPulseArmor: true
              });
              for (const other of cars) {
                if (other.id === c.id || other.teamIdx === c.teamIdx || other.pitState !== 'none' || other.rescuedByHeli || other.shieldTimer > 0) continue;
                const dx = other.x - c.x, dz = other.z - c.z;
                const d = Math.hypot(dx, dz);
                if (d < 16.5 && d > 0.1) {
                  other.shoveVx += (dx / d) * 11.0;
                  other.shoveVz += (dz / d) * 11.0;
                  other.bumpSlipTimer = 0.50;
                  other.empSlowTimer = Math.max(other.empSlowTimer, 0.75);
                }
              }
            } else if (it.type === 'charge') {
              c.skillCharge = c.skillMaxCd;
              c.nitroTimer = Math.max(c.nitroTimer, 1.35);
              burstCol = '#38BDF8';
            } else {
              c.tireHealth = Math.min(100.0, c.tireHealth + 40.0);
              c.carHealth = Math.min(100.0, c.carHealth + ITEM_REPAIR_HEALTH);
              c.nitroTimer = Math.max(c.nitroTimer, 1.05);
              c.smoking = false;
              c.smokeTimer = 0;
              c.onFire = false;
              c.fireTimer = 0;
              burstCol = '#34D399';
            }
            for (let k = 0; k < 12; k++) {
              emitParticle({
                type: 'spark',
                x: it.x, y: it.y, z: it.z,
                vx: (Math.random() - 0.5) * 13, vy: 2 + Math.random() * 6, vz: (Math.random() - 0.5) * 13,
                size: 0.38, ttl: 0.36, maxTtl: 0.36, color: burstCol
              });
            }
            break;
          }
        }
      }

      // 5. Update EMP Shockwaves
      for (let i = empWaves.length - 1; i >= 0; i--) {
        const w = empWaves[i];
        w.ttl -= dt;
        w.radius = w.maxRadius * (1.0 - w.ttl / 0.55);
        if (w.ttl <= 0) empWaves.splice(i, 1);
      }

      // 6. Update Rescue Helicopters
      for (let i = helicopters.length - 1; i >= 0; i--) {
        const h = helicopters[i];
        h.timer += dt;
        h.rotorAngle += dt * 32.0;
        const c = h.car;

        if (h.phase === 'lifting' || h.phase === 'dropping') {
          const ang = Math.random() * Math.PI * 2;
          emitParticle({
            type: 'dust',
            x: h.x + Math.cos(ang) * 4.5, y: c.y + 0.2, z: h.z + Math.sin(ang) * 4.5,
            vx: Math.cos(ang) * 6, vy: 0.7, vz: Math.sin(ang) * 6,
            size: 1.0, ttl: 0.45, maxTtl: 0.45, color: '#CBD5E1'
          });
        }

        if (h.phase === 'inbound') {
          const tx = c.x;
          const ty = c.y + 10.5;
          const tz = c.z;
          h.x += (tx - h.x) * Math.min(1, dt * 4.5);
          h.y += (ty - h.y) * Math.min(1, dt * 4.5);
          h.z += (tz - h.z) * Math.min(1, dt * 4.5);
          h.heading = Math.atan2(tz - h.z, tx - h.x);
          if (Math.hypot(tx - h.x, tz - h.z) < 1.2) {
            h.phase = 'lifting';
            h.timer = 0;
          }
        } else if (h.phase === 'lifting') {
          h.cableLen = Math.min(5.2, h.timer * 9.0);
          c.y = (h.y - 5.2) * Math.min(1, h.timer / 0.75) + c.y * (1 - Math.min(1, h.timer / 0.75));
          c.onFire = false;
          c.fireTimer = 0;
          if (h.timer > 0.8) {
            h.phase = h.hoverRepair > 0 ? 'repairing' : 'carrying';
            h.timer = 0;
          }
        } else if (h.phase === 'repairing') {
          // Final-lap / test-track fire: the car hangs under the helicopter while it is patched up.
          c.y = h.y - 5.2;
          if (h.timer >= h.hoverRepair) {
            c.carHealth = 100;
            c.smoking = false;
            h.phase = 'carrying';
            h.timer = 0;
          }
        } else if (h.phase === 'carrying') {
          const tx = h.dropX;
          const ty = h.dropY + 11.0;
          const tz = h.dropZ;
          h.x += (tx - h.x) * Math.min(1, dt * 3.8);
          h.y += (ty - h.y) * Math.min(1, dt * 3.8);
          h.z += (tz - h.z) * Math.min(1, dt * 3.8);
          h.heading = h.dropHeading;
          c.x = h.x;
          c.z = h.z;
          c.y = h.y - 5.2;
          c.heading += wrapAngle(h.dropHeading - c.heading) * Math.min(1, dt * 5);
          if (Math.hypot(tx - h.x, tz - h.z) < 1.2) {
            h.phase = 'dropping';
            h.timer = 0;
          }
        } else if (h.phase === 'dropping') {
          const p = Math.min(1, h.timer / 0.55);
          c.x = h.dropX;
          c.z = h.dropZ;
          c.y = (h.y - 5.2) * (1 - p) + h.dropY * p;
          if (p >= 1) {
            c.rescuedByHeli = false;
            c.onFire = false;
            c.fireTimer = 0;
            c.shoveVx = 0;
            c.shoveVz = 0;
            c.heading = h.dropHeading;
            if (h.toPit) {
              dropCarIntoPitAfterFire(c, h);
            } else {
              c.smoking = c.carHealth < HEALTH_SMOKE;
              c.shieldTimer = Math.max(c.shieldTimer, 3.0); // 3s post-airlift respawn protection so oncoming traffic doesn't insta-chain-explode it!
              c.impactCooldown = 3.0;
              c.s = h.dropS;
              c.prevS = h.dropS;
              c.speed = 12.0;
              c.vx = Math.cos(c.heading) * 12.0;
              c.vz = Math.sin(c.heading) * 12.0;
              if (state.redFlag && state.redFlag.stage === 'procession') c.wantsPit = true;
            }
            h.phase = 'outbound';
            h.timer = 0;
          }
        } else if (h.phase === 'outbound') {
          h.x += Math.cos(h.heading + 0.6) * 28 * dt;
          h.y += 18 * dt;
          h.z += Math.sin(h.heading + 0.6) * 28 * dt;
          if (h.timer > 1.5) helicopters.splice(i, 1);
        }
      }

      // 7. Update Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.ttl -= dt;
        if (p.ttl <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.type === 'dust' || p.type === 'smoke' || p.type === 'water_spray') {
          p.size += dt * (p.type === 'water_spray' ? 0.65 : 1.45);
          p.vx *= 0.95;
          p.vz *= 0.95;
        }
      }

      // 8. Sort Live Leaderboard Standings & Check 720m Proving Ground Exam Finish!
      updateStandings();

      // 8B. Live 720m FIA 3-Stage Proving Ground ("科目三 · 魔鬼闯关摸底赛") Telemetry, Rival Banter & S~F Scorecard!
      if (track.isTestTrack && state.testExam && state.testExam.active) {
        const ex = state.testExam;
        const tc = cars[ex.carId];
        if (tc) {
          ex.elapsedSec = state.time;
          ex.peakKmh = Math.max(ex.peakKmh, tc.speed * 3.6);
          ex.progressM = clamp(tc.s, 0, ex.finishS);
          ex.maxS = Math.max(ex.maxS || 0, tc.s < 900 ? tc.s : 0);
          if (tc.s >= 320 && tc.s <= 535) {
            ex.lineErrSum += Math.abs(tc.lateralOffset - track.sampleAtS(tc.s).idealOffset) * dt;
            ex.lineTimeSum += dt;
          }
          if (tc.miniTurboTimer > 0 && !ex._prevMiniTurbo) ex.miniTurbos++;
          ex._prevMiniTurbo = tc.miniTurboTimer > 0;

          // Neutral Track Broadcast callouts during 720m Exam
          if (!ex._banterJump && tc.s > 332 && tc.s < 420) {
            ex._banterJump = true;
            pushRadio(REFEREE_META, '赛道广播', `🌧️ #${tc.num} 进入第二赛段人工暴雨 S 弯！`, 'STAGE 2 ⛈️', 2);
          }
          if (!ex._banterHit && (tc.telemetry.bombHitsTaken > 0 || tc.telemetry.bananaHitsTaken > 0)) {
            ex._banterHit = true;
            pushRadio(REFEREE_META, '赛道广播', `💥 #${tc.num} 触碰赛道障碍物发生打滑！`, 'HAZARD 💥', 2);
          }
          if (!ex._banterPass && ex.droneIds && ex.droneIds.length > 0) {
            const passedCount = ex.droneIds.filter(did => {
              const dc = cars[did];
              return dc && !dc.hiddenInTest && tc.s > dc.s + 3.5 && tc.s < 735;
            }).length;
            ex.dronesOvertaken = Math.max(ex.dronesOvertaken || 0, passedCount);
            if (passedCount >= ex.droneIds.length) {
              ex._banterPass = true;
              pushRadio(REFEREE_META, '赛道广播', `⚡ #${tc.num} 成功超越全部领航靶车！`, 'PASS ⚡', 2);
            }
          }

          // Count bombs cleanly passed without exploding!
          for (const bSpec of ex.bombSpecs) {
            if (!bSpec.counted && tc.s > bSpec.s + 6.5 && tc.s < 850) {
              bSpec.counted = true;
              const stillAlive = bombs.some(bm => Math.abs(bm.s - bSpec.s) < 2.0);
              if (stillAlive) ex.bombsDodged = (ex.bombsDodged || 0) + 1;
            }
          }

          const crossedFinish = tc.s >= ex.finishS && tc.s < 980 && state.time > 4.0;
          const timedOut = state.time >= 29.0;
          const airlifted = tc.rescuedByHeli;

          if (crossedFinish || timedOut || airlifted) {
            ex.active = false;
            tc.finished = true;
            tc.finishTime = state.time;
            state.racePhase = 'finished';

            const timeSec = +state.time.toFixed(2);
            const avgLineErr = ex.lineTimeSum > 0 ? (ex.lineErrSum / ex.lineTimeSum) : 3.0;
            const bombsHit = tc.telemetry.bombHitsTaken;
            const bombsDodged = clamp(ex.bombsDodged || 0, 0, 3);
            const obstacleHits = tc.telemetry.obstacleHits || 0;
            const itemsPicked = tc.telemetry.itemsPicked;
            const wallHits = tc.telemetry.wallHits;
            const offSec = +tc.telemetry.offTrackSeconds.toFixed(1);
            const dronesPassed = ex.dronesOvertaken || 0;

            // 100-Point Objective Engineering Rubric (calibrated so crisp runs earn S/A while crashes drop to B/C):
            // 1) Speed, Double-Qwen-Target-Car Overtake & Finish Time (40 pts): <=21.8s + 2 overtakes gets full 40!
            let speedScore = crossedFinish
              ? clamp(32 + Math.min(2, dronesPassed) * 4.0 - Math.max(0, timeSec - 21.8) * 2.6, 8, 40)
              : Math.round(clamp((ex.progressM / ex.finishS) * 18, 2, 18));
            // 2) Clean Slalom Bomb/Moving-Sled Evasion & Item Pickup (35 pts)
            let obstacleScore = clamp(5 + bombsDodged * 8 + Math.min(3, itemsPicked) * 3.0 - bombsHit * 9 - obstacleHits * 6.0, 0, 35);
            // 3) Stage-2 Storm S-Chicane Racing Line, Drift Boost & Mud/Banana Control (25 pts)
            let lineScore = clamp(23 - Math.max(0, avgLineErr - 2.2) * 2.6 - wallHits * 4.2 - offSec * 3.2 - tc.telemetry.bananaHitsTaken * 4.0 + Math.min(2, ex.miniTurbos) * 2.5, 0, 25);

            const totalScore = Math.round(clamp(speedScore + obstacleScore + lineScore, 0, 100));
            let grade = 'B';
            let badge = 'B级 · 合格拿证';
            let roast = '规规矩矩闯完三关，但距离顶尖赛车算法还差一口氮气与极限抽头！';

            if (!crossedFinish) {
              grade = 'F';
              badge = airlifted ? 'F级 · 考场起火吊装' : 'F级 · 超时未完赛';
              roast = airlifted
                ? '科目三当场把考车开冒烟起火叫来救援直升机，场边五支围观车队笑出猪叫！'
                : '在暴雨泥坑或护栏边彻底迷失自我，未能冲过 720m 终点线，建议回炉重写！';
            } else if (totalScore >= 91) {
              grade = 'S';
              badge = 'S级 · 赛道教科书';
              roast = '横移麋鹿靶丝滑闪避 + 坡顶飞跳控住暴雨弯 + 连超两台千问靶车冲线，场边对手全看沉默了！';
            } else if (totalScore >= 77) {
              grade = 'A';
              badge = 'A级 · 王牌老司机';
              roast = `避障凌厉、暴雨泥地稳健，连超 ${dronesPassed}/2 台千问靶车，具备冲击五圈总冠军的硬实力！`;
            } else if (totalScore >= 64) {
              grade = 'B';
              badge = 'B级 · 勉强及格';
              roast = (bombsHit > 0 || obstacleHits > 0)
                ? `虽然冲过了终点，但撞上 ${bombsHit} 颗炸弹、${obstacleHits} 个防撞障碍，把场边围观对手看乐了！`
                : '安全有余但超车与抢道具偏保守，二测还可以再激进一点！';
            } else {
              grade = 'C';
              badge = 'C级 · 马路杀手';
              roast = `擦墙 ${wallHits} 次、撞炸弹 ${bombsHit} 颗、撞路障 ${obstacleHits} 次，把科目三闯关场开成了拆迁现场！`;
            }

            ex.result = {
              teamIdx: ex.teamIdx,
              teamId: tc.team.id,
              teamName: tc.team.name,
              teamColor: tc.team.primary,
              driver: tc.driver,
              attemptNum: ex.attemptNum,
              finished: crossedFinish,
              timeSec,
              peakKmh: Math.round(ex.peakKmh),
              bombsDodged,
              bombsHit,
              obstacleHits,
              itemsPicked,
              wallHits,
              offSec,
              miniTurbos: ex.miniTurbos,
              dronesPassed,
              scriptErrors: tc.telemetry.scriptErrors || 0,
              scriptErrorMsg: tc.team.lastScriptError || null,
              speedScore: Math.round(speedScore),
              obstacleScore: Math.round(obstacleScore),
              lineScore: Math.round(lineScore),
              totalScore,
              grade,
              badge,
              roast
            };
            emitSfx('race_go', tc.x, tc.y, tc.z, tc.id);
          }
        }
      } else if (cars.every(c => c.hiddenInTest || c.isSpectatorCar || c.finished)) {
        state.cutoffHud = null;
        state.racePhase = 'finished';
      } else if (!track.isTestTrack) {
        const gpCars = cars.filter(c => !c.hiddenInTest && !c.isSpectatorCar);
        const finCars = gpCars.filter(c => c.finished && c.finishTime != null);
        // Start 60-second closing countdown as soon as P1 crosses the finish line (works for ANY grid size!)
        if (finCars.length >= 1 && state.cutoffStartTime == null) {
          finCars.sort((a, b) => a.finishTime - b.finishTime);
          state.cutoffStartTime = finCars[0].finishTime;
        }
        if (state.cutoffStartTime != null) {
          const cutoffDur = Number(RULES.cutoffSec) > 0 ? Number(RULES.cutoffSec) : 60.0;
          const deadline = state.cutoffStartTime + cutoffDur;
          const rem = Math.max(0, deadline - state.time);
          const leftUnfin = gpCars.length - finCars.length;
          state.cutoffHud = {
            state: 'counting',
            secInt: Math.max(1, Math.ceil(rem)),
            rem,
            heroLabel: leftUnfin > 0 ? `剩余 ${leftUnfin} 车冲线` : ''
          };
          if (state.time >= deadline) state.racePhase = 'finished';
        } else {
          state.cutoffHud = null;
        }
      }
    }

    // Launch a deterministic 720m 3-Stage FIA Dramatic Proving Ground Exam Run ("科目三 · 魔鬼闯关摸底赛")!
    function startTestTrackExam(teamIdx = 0, attemptNum = 1, keepPlayerDrive = false) {
      const tm = teams[clamp(teamIdx, 0, teams.length - 1)];
      const testCar = cars.find(c => c.teamIdx === tm.idx && c.carIndexInTeam === 0) || cars[0];
      // Pick TWO rival cars to serve as staggered Referee Pace-Target Drones starting EARLY at s = 286m & 314m!
      const rivalTwos = cars.filter(c => c.teamIdx !== tm.idx && c.carIndexInTeam === 1);
      const rivalFallback = cars.filter(c => c.teamIdx !== tm.idx && c.id !== testCar.id);
      const dronePool = rivalTwos.length > 0 ? rivalTwos : rivalFallback;
      const droneCar1 = dronePool[0] || cars.find(c => c.id !== testCar.id) || null;
      const droneCar2 = dronePool[1] || (dronePool[0] && rivalFallback.find(c => c.id !== dronePool[0].id)) || null;
      const wasPlayerDriving = keepPlayerDrive || cars.some(c => c.isPlayerControlled);

      missiles.length = 0;
      bananas.length = 0;
      bombs.length = 0;
      trackItems.length = 0;
      empWaves.length = 0;
      helicopters.length = 0;
      particles.length = 0;
      skidSegments.length = 0;
      radioFeed.length = 0;
      highlightEvents.length = 0;
      sfxEvents.length = 0;
      initTrackObstacles();

      cars.forEach(c => {
        c.hiddenInTest = true;
        c.isPaceDrone = false;
        c.paceDroneSlot = 0;
        c.isSpectatorCar = false;
        c._testJumpDone = false;
        c.paceTargetLat = 0;
        c.paceCruiseSpd = 20.5;
        c.isPlayerControlled = false;
        c.finished = false;
        c.rescuedByHeli = false;
        c.pitState = 'none';
        c.wantsPit = false;
        c.vx = 0; c.vy = 0; c.vz = 0; c.speed = 0;
        c.airborne = false; c.airPitchVel = 0; c.airRollVel = 0; c.knockupCooldown = 0;
        c.shoveVx = 0; c.shoveVz = 0; c.bumpSlipTimer = 0;
        c.smoking = false; c.smokeTimer = 0;
        c.onFire = false; c.fireTimer = 0;
        c.nitroTimer = 0; c.overdriveTimer = 0; c.miniTurboTimer = 0; c.empSurgeTimer = 0;
        c.driftCharge = 0; c.shieldTimer = 0; c.empSlowTimer = 0; c.obstacleSlowTimer = 0; c.bananaSpinTimer = 0;
        c.tireHealth = 100.0;
        c.carHealth = 100.0;
        c.redFlagHold = false;
        c.tireCompound = normalizeTire(c.startTire, c.carIndexInTeam === 0 ? 'soft' : 'hard');
        c.lastItemWavePicked = -1;
        c.telemetry = {
          wallHits: 0, carCollisions: 0, missileHitsTaken: 0, bananaHitsTaken: 0,
          bombHitsTaken: 0, obstacleHits: 0, ramLaunchesDealt: 0, ramLaunchesTaken: 0,
          empHitsTaken: 0, itemsPicked: 0, skillsUsed: 0,
          offTrackSeconds: 0, scriptErrors: 0, damageTaken: 0, fires: 0, helis: 0, healthSum: 0, healthTime: 0, sectorTimes: [0, 0, 0]
        };
        c.scriptRuntime = null;
        c.wallContactTimer = 0;
      });
      teams.forEach(t => { t.scriptErrorCount = 0; t.lastScriptError = null; t.lastScriptErrorRadioTime = -999; });

      // Park the OTHER 5 Rival AI Teams' #1 Flagship Cars along the Launch Viewing Apron (hazard blinkers ON, cheering/heckling!)
      const specOnes = cars.filter(c => c.teamIdx !== tm.idx && c.carIndexInTeam === 0);
      specOnes.forEach((sc, idx) => {
        sc.hiddenInTest = false;
        sc.isSpectatorCar = true;
        sc.x = -346.0 + idx * 14.5;
        sc.z = -69.5;
        sc.y = 0.0;
        sc.heading = 0.62; // Angled cleanly toward the launch runway!
        sc.steerAngle = -0.18;
      });

      // Place Exam Car at s = 6m, centerline!
      const sp0 = track.sampleAtS(6.0);
      testCar.hiddenInTest = false;
      testCar.isPlayerControlled = wasPlayerDriving;
      testCar.x = sp0.x; testCar.y = sp0.y; testCar.z = sp0.z;
      testCar.heading = Math.atan2(sp0.tz, sp0.tx);
      testCar.s = 6.0; testCar.prevS = 6.0;
      testCar.lap = 1; testCar.totalProgress = 6.0;
      testCar.lateralOffset = 0;
      testCar.skillMaxCd = testCar.skillMeta.baseCd * (1.0 - testCar.stats.charge * CHARGE_PER_PT);
      testCar.skillCharge = testCar.skillMaxCd * 0.90;

      // Place TWO Staggered Official Qwen Chief-Referee Target Cars (s = 286m Left & s = 314m Right) through the Rain S-Bend!
      const droneConfigs = [
        { car: droneCar1, slot: 1, s: 286.0, lat: -2.6, spd: 19.6 },
        { car: droneCar2, slot: 2, s: 314.0, lat:  2.6, spd: 20.4 }
      ];
      const activeDroneIds = [];
      droneConfigs.forEach((dc, dIdx) => {
        if (!dc.car || (dIdx === 1 && dc.car.id === droneCar1.id)) return;
        const spD = track.sampleAtS(dc.s);
        dc.car.hiddenInTest = false;
        dc.car.isPaceDrone = true;
        dc.car.paceDroneSlot = dc.slot;
        dc.car.paceTargetLat = dc.lat;
        dc.car.paceCruiseSpd = dc.spd;
        dc.car.x = spD.x + spD.rx * dc.lat;
        dc.car.y = spD.y;
        dc.car.z = spD.z + spD.rz * dc.lat;
        dc.car.heading = Math.atan2(spD.tz, spD.tx);
        dc.car.s = dc.s; dc.car.prevS = dc.s;
        dc.car.lap = 1; dc.car.totalProgress = dc.s;
        dc.car.lateralOffset = dc.lat;
        dc.car.speed = 10.2;
        dc.car.vx = Math.cos(dc.car.heading) * 10.2;
        dc.car.vz = Math.sin(dc.car.heading) * 10.2;
        activeDroneIds.push(dc.car.id);
      });

      // Airy ~68m Stage-1 spacing (82m Bomb1+Item1 -> 152m Sled1 -> 218m Bomb2+Item2 -> 282m Sled2) + Stage-3 Sprint (568m Item3 -> 628m Bomb3)
      const bombSpecs = [
        { s: 82,  lat:  0.0, counted: false },
        { s: 218, lat: -2.3, counted: false },
        { s: 648, lat: -2.5, counted: false }
      ];
      bombSpecs.forEach((bs, idx) => {
        const sp = track.sampleAtS(bs.s);
        bombs.push({
          id: 900 + idx,
          s: bs.s,
          latOffset: bs.lat,
          x: sp.x + sp.rx * bs.lat,
          y: sp.y + 0.55,
          z: sp.z + sp.rz * bs.lat,
          ttl: 999.0,
          armTimer: 0.0,
          targetCarId: testCar.id
        });
      });

      const itemSpecs = [
        { s: 86,  lat: -3.6, type: 'charge',      waveId: 701 },
        { s: 222, lat:  3.4, type: 'overdrive',   waveId: 702 },
        { s: 568, lat: -2.8, type: 'pulse_armor', waveId: 703 }
      ];
      itemSpecs.forEach((is, idx) => {
        const sp = track.sampleAtS(is.s);
        trackItems.push({
          id: 800 + idx,
          waveId: is.waveId,
          batch: idx + 1,
          s: is.s,
          latOffset: is.lat,
          x: sp.x + sp.rx * is.lat,
          y: sp.y + 0.78,
          z: sp.z + sp.rz * is.lat,
          type: is.type,
          active: true,
          ttl: 999.0
        });
      });

      // Outside understeer banana traps (punishes cars that slide wide in wet/mud turns without punishing crisp apex lines or pace cars!)
      [
        { s: 432, lat:  4.5 },
        { s: 498, lat: -4.5 }
      ].forEach((bn, idx) => {
        const sp = track.sampleAtS(bn.s);
        bananas.push({
          id: 950 + idx,
          ownerId: -1,
          teamIdx: -1,
          x: sp.x + sp.rx * bn.lat,
          y: sp.y + 0.04,
          z: sp.z + sp.rz * bn.lat,
          rot: idx * 1.7,
          ttl: 999.0,
          armTimer: 0.0
        });
      });

      state.time = 0;
      state.racePhase = 'countdown';
      state.countdown = 1.4; // Snappy 1.4s 3-light exam launch!
      state.lightsLit = 2;
      state.weather = 'sunny';
      state.rainIntensity = 0.0;
      state.trackWetness = 0.16;
      state.globalAlert = null;

      state.testExam = {
        active: true,
        teamIdx: tm.idx,
        attemptNum,
        carId: testCar.id,
        droneIds: activeDroneIds,
        dronesOvertaken: 0,
        bombsDodged: 0,
        maxS: 6.0,
        finishS: track.testFinishS || 720.0,
        elapsedSec: 0,
        peakKmh: 0,
        progressM: 0,
        lineErrSum: 0,
        lineTimeSum: 0,
        miniTurbos: 0,
        _prevMiniTurbo: false,
        bombSpecs,
        result: null
      };

      pushRadio(REFEREE_META, '赛道广播', `🏁 第 ${tm.idx + 1} 号车队 (#${testCar.num}) 720m 科目三测试开始！`, 'EXAM 🏁', 2);
      return testCar;
    }

    // Report card sent back to the AI after each 科目三 test: test 1 -> write v2, test 2 -> write v3 (final pre-race code).
    // prev = the team's previous test result, so after test 2 the AI can see whether its v2 changes helped.
    function buildTestFeedbackPrompt(res, prev) {
      const tm = teams[res.teamIdx];
      const c1 = cars.find(c => c.teamIdx === res.teamIdx && c.carIndexInTeam === 0);
      const c2 = cars.find(c => c.teamIdx === res.teamIdx && c.carIndexInTeam === 1);
      const isLast = res.attemptNum >= 2;
      const nextV = isLast ? 3 : 2;
      const t = r => (r.finished ? `${r.timeSec}s` : '未完赛');
      const compareLine = prev
        ? `\n- 与第 ${prev.attemptNum} 测对比：总分 ${prev.totalScore} → ${res.totalScore} ｜ 用时 ${t(prev)} → ${t(res)} ｜ 擦墙 ${prev.wallHits} → ${res.wallHits} 次 ｜ 撞炸弹 ${prev.bombsHit} → ${res.bombsHit} 颗 ｜ 撞桶 ${prev.obstacleHits || 0} → ${res.obstacleHits || 0} 个 ｜ 道具 ${prev.itemsPicked} → ${res.itemsPicked} 个 ｜ 超靶车 ${prev.dronesPassed ?? 0} → ${res.dronesPassed ?? 0} 台`
        : '';
      const nextStep = isLast
        ? '现在给你【最后一次改代码机会（v3）】！v3 不再测试，直接带进全未知盲测地形、6队12车混战的五圈总决赛，并且从发车跑到终点全程只用这一份 v3（正赛中途包括红旗都不能再改代码）。如果你认为现在的代码已经够好，也可以只回复"保持原代码"。'
        : '现在给你【第 1 次赛前改代码机会（v2）】！v2 会再跑一次科目三（第 2 测），二测成绩单同样会发给你，你还有最后一次改成 v3 的机会；v3 将直接带进全未知盲测地形、6队12车混战的五圈总决赛，正赛全程只用 v3，中途不能再改代码。';
      return `【AI无限竞技场 · 720米科目三魔鬼闯关第 ${res.attemptNum} 次成绩单反馈（主考官：千问）】
车队：${tm.name} ｜ 综合评级：【${res.badge}】（总分 ${res.totalScore} / 100）
- 完赛与双车超车：${res.finished ? `成功冲过 720m 终点线，用时 ${res.timeSec}s` : '❌ 未能完赛（起火吊装或超时）'} ｜ 超越裁判领航靶车：${res.dronesPassed ?? 0}/2 台 ｜ 最高时速：${res.peakKmh} KM/H（速度超车分 ${res.speedScore}/40）
- 直线麋鹿避障与道具拾取：成功躲开炸弹 ${res.bombsDodged}/3 颗（撞上 ${res.bombsHit} 颗）｜ 撞飞路障防撞桶 ${res.obstacleHits || 0} 个 ｜ 主动拾取赛道道具 ${res.itemsPicked}/3 个（避障道具分 ${res.obstacleScore}/35）
- 急S弯漂移与湿泥地控车：擦撞护栏 ${res.wallHits} 次 ｜ 冲出赛道 ${res.offSec}s ｜ 触发漂移出弯小喷 ${res.miniTurbos} 次（走线控车分 ${res.lineScore}/25）
- 脚本运行报错：${res.scriptErrors ? `⚠️ ${res.scriptErrors} 帧报错（报错期间赛车被强制安全慢行），最近一次错误：${res.scriptErrorMsg}` : '0 次'}
- 裁判长千问毒舌判词：${res.roast}${compareLine}

${nextStep}
⏱️ 计时规则（以本条为准）：v2、v3 两轮各自从你收到科目三成绩单开始计时，到代码成功导入为止（代码报错需要再修的话，修 bug 的时间也算）；两轮用时相加，总用时越短，正赛发车位越靠前。每轮提交了几版代码也会公开。本轮计时从现在开始。
正赛提醒：每队两台车共 3 次进站（obs.teamPitStopsLeft，返回 boxBox: true 申请，换胎 6 秒 + 每修 10% 耐久 1 秒）；车辆耐久 obs.carHealth 低于 70 会变慢、低于 35 冒烟、归零起火被吊走大修。
⚠️ 红旗规则更新（以本条为准，替代第一份赛题里的说法）：正赛中途暴雨后的红旗【不再给改代码机会，也没有任何罚时】。红旗时全场由系统接管、限速驶入维修区，每台车免费修满耐久、统一换上全新雨胎（不占 3 次进站额度），然后按红旗时的名次回到发车格重新发车；红旗前落后领跑者的差距计入总时间，最终按总时间排名。所以 v3 必须自己处理好全场：红旗重启后还在下雨，第 4 圈末雨停、路面变干后要不要、什么时候进站换回干胎，全靠你的代码判断。
请先用 2~3 句话回应你刚才的测试表现（可嘴硬、复盘或放狠话），然后输出 v${nextV} 的完整 \`\`\`json ... \`\`\` 参赛数据包（可微调双车 10 点属性/技能，并重点优化 drive(obs) 的躲路障防撞桶/高爆炸弹、抢道具、急弯手刹 drift 小喷、少撞车保耐久，以及正赛修车与晴雨换胎策略）！

你当前的配置与 v${tm.scriptVersion} 代码参考：
1号车：${c1.driver} ${JSON.stringify(c1.stats)} skill="${c1.skillId}"
2号车：${c2.driver} ${JSON.stringify(c2.stats)} skill="${c2.skillId}"
\`\`\`javascript
${tm.customCodeStr}
\`\`\``;
    }

    // Generate copy-pasteable AI Telemetry Report for Subscription Workflow!
    function buildPitPromptReport(car) {
      const t = car.telemetry;
      const weatherMap = {
        sunny: '☀️ 晴朗干地',
        rain_warn: `🌧️ 降雨预警（预计 ${Math.ceil(state.rainForecastSec)}s 后下雨）`,
        rain: `⛈️ 暴雨湿滑（积水度 ${Math.round(state.trackWetness * 100)}%）`,
        clearing: `🌤️ 雨停变干中（残留积水 ${Math.round(state.trackWetness * 100)}%）`
      };
      return `【AI无限竞技场 · 维修区遥测战报（手动试驾调试用）】
车队：${car.team.name}（进站后剩余总进站次数：${Math.max(0, car.team.pitStopsLeft - 1)}/3 ｜ 车辆耐久 ${Math.round(car.carHealth)}%）
进站赛车：#${car.num} ${car.driver} ｜ 当前排名：P${car.rank}/${cars.length} ｜ 圈数：第 ${car.lap}/${TOTAL_LAPS} 圈
实时天气：${weatherMap[state.weather] || state.weather} ｜ 当前轮胎：${car.tireCompound === 'wet' ? '🔵全雨胎(wet)' : '🔴干地胎(slick)'}（剩余 ${car.tireHealth.toFixed(1)}%）
配置点数：极速 ${car.stats.speed} · 稳定性 ${car.stats.stability} · 操控 ${car.stats.handling} · 技能充能 ${car.stats.charge}（锁定技能：${car.skillMeta.name}）
实战遥测暴露问题统计：擦撞护栏 ${t.wallHits} 次 ｜ 撞路障桶 ${t.obstacleHits || 0} 次 ｜ 车辆顶撞 ${t.carCollisions} 次 ｜ 撞头名炸弹 ${t.bombHitsTaken} 次 ｜ 被导弹命中 ${t.missileHitsTaken} 次 ｜ 踩香蕉皮 ${t.bananaHitsTaken} 次 ｜ 拾取赛道补给 ${t.itemsPicked} 次 ｜ 冲出赛道 ${t.offTrackSeconds.toFixed(1)}s
${scriptErrorSummary(car.team)}

请先用 1~2 句话吐槽当前战况，然后针对上方暴露的问题升级下方 drive(obs) 脚本（输出完整 function drive(obs) {...} 代码块）：
\`\`\`javascript
${car.team.customCodeStr}
\`\`\``;
    }

    // Validate & Apply Pre-Race AI Team Configuration (Stats 0~4 sum=10, Immutable Skill, and dry-run tested drive(obs) script!)
    // opts.skipValidation: only compile (used when reloading a previously saved script that fails the newer, stricter dry run).
    function applyTeamSetup(teamIdx, setup, opts) {
      const tm = teams[teamIdx];
      if (!tm) throw new Error('无效的车队编号');

      let compiledFn = tm.customScriptFn;
      const codeStr = (setup.script != null ? String(setup.script) : tm.customCodeStr).trim();
      // Never let the built-in AI or the game's own sample script stand in for an AI's code by accident
      // (e.g. pressing save before pasting the AI's reply, which would also lock in the default stats).
      if (codeStr === String(tm.defaultCodeStr || '').trim()) {
        throw new Error('代码框里还是游戏自带的示例脚本，不是 AI 写的：请先把 AI 的整段回复粘贴进来再保存');
      }
      if (codeStr.length <= 15 && !tm.customScriptFn) {
        throw new Error('没有找到 drive(obs) 代码：请把 AI 的整段回复粘贴进来再保存');
      }
      if (codeStr.length > 15) {
        const teamCars0 = cars.filter(c => c.teamIdx === teamIdx);
        const skillsToTest = (Array.isArray(setup.cars) && setup.cars.some(c => c && SKILLS[c.skill]))
          ? setup.cars.filter(c => c && SKILLS[c.skill]).map(c => c.skill)
          : teamCars0.map(c => c.skillId);
        try {
          if (opts && opts.skipValidation) {
            try {
              compiledFn = compileDriveFactory(codeStr);
              instantiateDrive(compiledFn);
            } catch (compileErr) {
              // Code that cannot even compile keeps the team on ITS OWN code in limp mode (error counted),
              // never silently on the built-in AI.
              const why = compileErr && compileErr.message ? compileErr.message : String(compileErr);
              compiledFn = () => { throw new Error('脚本无法编译：' + why); };
            }
          } else {
            compiledFn = validateDriveScript(codeStr, skillsToTest);
          }
        } catch (err) {
          throw new Error(`脚本编译/试运行报错：${err.message}`);
        }
      }

      const teamCars = cars.filter(c => c.teamIdx === teamIdx).sort((a, b) => a.carIndexInTeam - b.carIndexInTeam);
      if (Array.isArray(setup.cars)) {
        for (let idx = 0; idx < Math.min(teamCars.length, setup.cars.length); idx++) {
          const cfg = setup.cars[idx];
          const car = teamCars[idx];
          if (!cfg || !car) continue;
          if (cfg.stats) {
            const sp = Math.round(Number(cfg.stats.speed));
            const st = Math.round(Number(cfg.stats.stability));
            const hd = Math.round(Number(cfg.stats.handling));
            const ch = Math.round(Number(cfg.stats.charge));
            for (const [k, v] of [['极速', sp], ['稳定性', st], ['操控', hd], ['充能', ch]]) {
              if (Number.isNaN(v) || v < 0 || v > 4) {
                throw new Error(`${idx + 1}号车【${k}】必须为 0~4 之间的整数（当前: ${v}）`);
              }
            }
            const sum = sp + st + hd + ch;
            if (sum !== 10) {
              throw new Error(`${idx + 1}号车四项属性总和必须严格等于 10 点（当前合计: ${sum} 点）`);
            }
            car.stats = { speed: sp, stability: st, handling: hd, charge: ch };
          }
          if (cfg.skill) {
            if (!SKILLS[cfg.skill]) {
              throw new Error(`${idx + 1}号车技能无效: "${cfg.skill}"（可选: nitro, emp, missile, shield, banana）`);
            }
            car.skillId = cfg.skill;
            car.skillMeta = SKILLS[cfg.skill];
          }
          if (cfg.driver && String(cfg.driver).trim()) {
            car.driver = String(cfg.driver).trim().slice(0, 22);
          }
          car.skillMaxCd = car.skillMeta.baseCd * (1.0 - car.stats.charge * CHARGE_PER_PT);
        }
      }

      // BOX BOX radio lines written by the AI itself (newest first, one per imported version: v3, v2, v1).
      // The game's own preset lines (TEAMS_CONFIG.pitQuotes) are never mixed in for an AI team.
      const presetQuotes = new Set((TEAM_CFG[teamIdx] && TEAM_CFG[teamIdx].pitQuotes) || []);
      const cleanQuote = q => String(q == null ? '' : q).trim();
      const isAiQuote = q => q && !presetQuotes.has(q);
      if (Array.isArray(setup.principalQuotes)) {
        tm.aiQuotes = setup.principalQuotes.map(cleanQuote).filter(isAiQuote).slice(0, 3);
      }
      const newQuote = cleanQuote(setup.principalQuote);
      if (isAiQuote(newQuote)) {
        tm.aiQuotes = [newQuote, ...(tm.aiQuotes || []).filter(q => q !== newQuote)].slice(0, 3);
      }
      if (setup.scriptNotes && String(setup.scriptNotes).trim()) {
        tm.scriptNotes = String(setup.scriptNotes).trim();
      }
      // an empty code box only updates stats: the team keeps its current code (text and function)
      const finalCode = codeStr.length > 15 ? codeStr : tm.customCodeStr;
      tm.customCodeStr = finalCode;
      tm.customScriptFn = compiledFn;
      tm.scriptVersion = tm.baseScriptVersion || 1;
      tm.scriptErrorCount = 0;
      tm.lastScriptError = null;
      return true;
    }

    // Version number of a team's current pre-race code (v1 = first import, v2/v3 = after each 科目三 report).
    // Only a label: shown on the HUD and in the reports sent to the AI.
    function setTeamCodeVersion(teamIdx, version) {
      const tm = teams[teamIdx];
      if (!tm) return;
      const v = Math.max(1, Math.round(Number(version) || 1));
      tm.baseScriptVersion = v;
      tm.scriptVersion = v;
    }

    // Set the starting order of teams (array of teamIdx, P1 first) and put every car back on the grid.
    function setGridOrder(order) {
      const n = teams.length;
      const valid = Array.isArray(order) && order.length === n &&
        new Set(order).size === n && order.every(i => Number.isInteger(i) && i >= 0 && i < n);
      if (!valid) throw new Error(`发车顺序必须是 0~${n - 1} 共 ${n} 个车队编号的排列`);
      state.gridOrder = order.slice();
      restartRace();
    }

    // Full Clean Race Reset (places all cars back on Starting Grid with their configured stats/skills/scripts!)
    function restartRace(newSeed) {
      state.raceSerial = (state.raceSerial || 0) + 1;
      weatherSeed = (newSeed != null) ? (Number(newSeed) >>> 0) : ((Math.random() * 4294967296) >>> 0);
      state.weatherSeed = weatherSeed;
      state.weatherPlan = makeWeatherPlan(weatherSeed, RULES, TOTAL_LAPS);
      teams.forEach(tm => {
        tm.pitStopsLeft = PIT_STOPS_PER_TEAM;
        tm.pitQuotaLeft = 0;
        tm.scriptVersion = tm.baseScriptVersion || 1;
        tm.boxRadioCount = 0; // the first BOX BOX radio of a race uses the newest AI line
        tm.scriptErrorCount = 0;
        tm.lastScriptError = null;
        tm.lastScriptErrorRadioTime = -999;
      });

      cars.forEach(car => {
        const orderPos = Math.max(0, state.gridOrder.indexOf(car.teamIdx));
        const gridSlot = car.carIndexInTeam * teams.length + orderPos;
        car.scriptRuntime = null; // fresh script state for every race
        car.wallContactTimer = 0;
        const sGrid = (track.totalLength - 18 - gridSlot * 10.5) % track.totalLength;
        const sp = track.sampleAtS(sGrid);
        const sideOffset = (gridSlot % 2 === 0 ? -3.6 : 3.6);

        car.x = sp.x + sp.rx * sideOffset;
        car.y = sp.y;
        car.z = sp.z + sp.rz * sideOffset;
        car.heading = Math.atan2(sp.tz, sp.tx);
        car.vx = 0; car.vy = 0; car.vz = 0; car.speed = 0;
        car.airborne = false; car.airPitchVel = 0; car.airRollVel = 0; car.knockupCooldown = 0;
        car.forwardSpeed = 0; car.lateralSpeed = 0;
        car.yawRate = 0; car.steerAngle = 0; car.wheelSpin = 0;
        car.roll = 0; car.pitch = 0; car.throttle = 0; car.brake = 0;

        car.s = sGrid; car.prevS = sGrid;
        car.lap = 0;
        car.totalProgress = -(gridSlot * 10.5);
        car.rank = gridSlot + 1;
        car.gapToLeader = 0;
        car.sector = 1;
        car.surface = 'tarmac';
        car.lateralOffset = sideOffset;
        car.slipAngle = 0;
        car.bestLapTime = null; car.lastLapTime = null; car.currentLapTime = 0;
        car.finished = false; car.finishTime = null;

        car.tireHealth = 100.0;
        car.carHealth = 100.0;
        car.redFlagHold = false;
        car.redFlagGap = 0;
        car.redFlagRank = 0;
        car.rfTimeOffset = 0;
        car.skipLapTime = false;
        car.lineBackCross = 0;
        car.tireCompound = normalizeTire(car.startTire, car.carIndexInTeam === 0 ? 'soft' : 'hard');
        car.inSlipstream = false;
        car.smoking = false; car.smokeTimer = 0;
        car.onFire = false; car.fireTimer = 0;
        car.stuckTimer = 0; car.impactCooldown = 0;
        car.shoveVx = 0; car.shoveVz = 0; car.bumpSlipTimer = 0;

        car.skillMaxCd = car.skillMeta.baseCd * (1.0 - car.stats.charge * CHARGE_PER_PT);
        car.skillCharge = car.skillMaxCd * 0.5;
        car.nitroTimer = 0; car.overdriveTimer = 0; car.miniTurboTimer = 0; car.empSurgeTimer = 0;
        car.driftCharge = 0; car.isHandbraking = false; car.playerSteerAxis = 0;
        car.shieldTimer = 0; car.empSlowTimer = 0; car.obstacleSlowTimer = 0;
        car.bananaSpinTimer = 0; car.bananaDropQueue = 0; car.bananaDropTick = 0; car.bananaSpinPhase = 0;

        car.wantsPit = false; car.desiredPitTire = 'medium'; car.desiredPitMode = 'upgrade';
        car.pitDecisionMadeThisLap = false; car.pitState = 'none';
        car.playerPitPhase = 'none'; car.playerPitAuto = false;
        car.pitPath = null; car.pitPathIdx = 0;
        car.pitWaitTotal = 0; car.pitWaitRemaining = 0; car.pitRealMinutesUsed = 0;
        car.pitCount = 0; car.lastPitTime = -999; car.lastItemWavePicked = 0;
        car.rescuedByHeli = false;

        car.telemetry = {
          wallHits: 0, carCollisions: 0, missileHitsTaken: 0, bananaHitsTaken: 0,
          bombHitsTaken: 0, obstacleHits: 0, ramLaunchesDealt: 0, ramLaunchesTaken: 0,
          empHitsTaken: 0, itemsPicked: 0, skillsUsed: 0,
          offTrackSeconds: 0, scriptErrors: 0, damageTaken: 0, fires: 0, helis: 0, healthSum: 0, healthTime: 0, sectorTimes: [0, 0, 0]
        };
      });

      missiles.length = 0;
      bananas.length = 0;
      bombs.length = 0;
      trackItems.length = 0;
      empWaves.length = 0;
      helicopters.length = 0;
      particles.length = 0;
      skidSegments.length = 0;
      radioFeed.length = 0;
      highlightEvents.length = 0;
      sfxEvents.length = 0;
      initTrackObstacles();

      state.time = 0;
      state.rfRestart = false;
      state.racePhase = 'countdown';
      state.countdown = track.isTestTrack ? 1.4 : 11.2;
      state.lightsLit = 0;
      state.pendingPitCar = null;
      applyInitialWeatherToState(state, cars);
      state.weatherCycleFinished = false;
      state.bombCooldown = 42.0;
      state.itemWaveCooldown = 82.0;
      state.itemWaveId = 0;
      state.lastMinorRadioTime = -99;
      state.pitGateOpen = 0.0;
      state.overviewCamTimer = 0.0;
      state.globalAlert = null;
      state.cutoffStartTime = null;
      state.cutoffHud = null;
      state.redFlag = null;
      state.rainStartTime = null;
    }

    return {
      SKILLS,
      RULES,
      referee: REFEREE_META,
      teams,
      cars,
      missiles,
      bananas,
      bombs,
      obstacles,
      trackItems,
      empWaves,
      helicopters,
      particles,
      skidSegments,
      radioFeed,
      highlightEvents,
      sfxEvents,
      state,
      step,
      summonHelicopter,
      spawnLeaderBomb,
      spawnItemWave,
      toggleWeatherDemo,
      triggerCarSkill,
      applyPitModification,
      applyPlayerPitService,
      togglePlayerBox,
      engagePlayerPitAutopilot,
      pitBoxFor,
      pitRepairSeconds,
      applyTeamSetup,
      validateDriveScript,
      triggerRedFlag,
      applyCarDamage: rollStabilityHazard,
      applyRedFlagDecisions,
      healthPerf,
      setGridOrder,
      setTeamCodeVersion,
      restartRace,
      startTestTrackExam,
      buildTestFeedbackPrompt,
      buildPitPromptReport,
      TIRE_COMPOUNDS,
      getTireMeta,
      normalizeTire
    };
  }

  return { createSimulation, SKILLS, TIRE_COMPOUNDS, getTireMeta, normalizeTire, TEAMS_CONFIG, RULESETS, resolveRules, mulberry32 };
})();
