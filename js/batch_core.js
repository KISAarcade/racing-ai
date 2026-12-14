// E:\KISA_racing\js\batch_core.js
// "百场统计" core: run the broadcast race's exact configuration many times without rendering and add up the results.
// Shared by the Web Worker (js/batch_worker.js) and by Node for headless checks — one source of truth.
//
// config = {
//   gridOrder: [teamIdx x6],                       // same starting order as the broadcast race
//   teams: [{ name, short, custom, code, version,  // custom=false -> built-in AI (no script), like the live race
//             cars: [{ driver, stats, skill }, ...] }]
// }
// Every race uses one code per team from start to finish: the rain red flag only repairs the cars and fits fresh
// tyres (sim.applyRedFlagDecisions runs by itself), so there is nothing to replay under the red flag.
(function (root) {
  'use strict';

  const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

  function pointsFor(pos) {
    return pos >= 1 && pos <= F1_POINTS.length ? F1_POINTS[pos - 1] : 0;
  }

  // Deterministic Mulberry32 PRNG so any race #1..#N from the 100-race batch can be reconstructed frame-identically!
  function createSeededRandom(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function applyConfig(sim, config) {
    sim.cars.forEach(c => {
      c.hiddenInTest = false;
      c.isPaceDrone = false;
      c.paceDroneSlot = 0;
      c.isSpectatorCar = false;
      c.isPlayerControlled = false;
    });
    config.teams.forEach((t, i) => {
      const teamCars = sim.cars.filter(c => c.teamIdx === i).sort((a, b) => a.carIndexInTeam - b.carIndexInTeam);
      if (t.custom && t.code) {
        sim.applyTeamSetup(i, { cars: t.cars, script: t.code }, { skipValidation: true });
        if (t.version) sim.setTeamCodeVersion(i, t.version);
      } else {
        (t.cars || []).forEach((cc, k) => {
          const c = teamCars[k];
          if (!c || !cc) return;
          c.stats = Object.assign({}, cc.stats);
          if (sim.SKILLS[cc.skill]) { c.skillId = cc.skill; c.skillMeta = sim.SKILLS[cc.skill]; }
          if (cc.driver) c.driver = cc.driver;
        });
      }
    });
    const order = (Array.isArray(config.gridOrder) && config.gridOrder.length === sim.teams.length)
      ? config.gridOrder
      : sim.teams.map((_, idx) => idx);
    sim.setGridOrder(order); // also restarts the race with the configured cars
  }

  // Snapshot of one finished race (also used for the live broadcast race)
  function collectResult(sim, extra) {
    return Object.assign({
      time: +sim.state.time.toFixed(2),
      rules: sim.RULES ? sim.RULES.id : 'S2_BALANCED',
      laps: sim.state.totalLaps || 5,
      hadRain: sim.state.rainStartTime != null,
      weatherPlan: sim.state.weatherPlan ? Object.assign({}, sim.state.weatherPlan) : null,
      teamVersions: sim.teams.map(t => t.scriptVersion),
      cars: sim.cars.filter(c => !c.hiddenInTest).map(c => {
        const t = c.telemetry || {};
        return {
          id: c.id,
          teamIdx: c.teamIdx,
          carIndex: c.carIndexInTeam,
          num: c.num,
          driver: c.driver,
          pos: c.rank,
          finished: !!c.finished,
          finishTime: c.finishTime != null ? +c.finishTime.toFixed(2) : null,
          totalTime: c.finishTime != null ? +(c.finishTime + (c.rfTimeOffset || 0)).toFixed(2) : null,
          gapToLeader: +(c.gapToLeader || 0).toFixed(2),
          ramLaunches: t.ramLaunchesDealt || 0,
          missileHits: t.missileHitsTaken || 0,
          bombHits: t.bombHitsTaken || 0,
          fires: t.fires || 0,
          helis: t.helis || 0,
          avgHealth: t.healthTime > 0 ? +(t.healthSum / t.healthTime).toFixed(1) : 100,
          pits: c.pitCount || 0,
          damage: +(t.damageTaken || 0).toFixed(1),
          scriptErrors: t.scriptErrors || 0
        };
      })
    }, extra || {});
  }

  function runRace(KISASim, track, config, onProgress, seed) {
    const origRandom = Math.random;
    const raceSeed = (seed != null ? Number(seed) : ((Date.now() ^ (origRandom() * 0xFFFFFFFF)) >>> 0)) >>> 0;
    Math.random = createSeededRandom(raceSeed);
    try {
      const simOpts = {
        rules: config.rules || 'S2_BALANCED',
        laps: config.laps || 5,
        seed: raceSeed
      };
      if (Array.isArray(config.simTeams) && config.simTeams.length > 0) {
        simOpts.teams = config.simTeams;
      }
      const sim = KISASim.createSimulation(track, simOpts);
      applyConfig(sim, config);
      if (typeof sim.restartRace === 'function') {
        // Keep the deterministic weatherSeed after setGridOrder's restartRace()
        sim.restartRace(raceSeed);
      }
      let redFlag = null;
      let guard = 0;
      let lastReport = 0;
      let prevP1CarId = null;
      let lastLeadSwapT = -99;
      let leadChanges = 0;
      let lastLapLeadChanges = 0;

      while (sim.state.racePhase !== 'finished' && sim.state.time < 900 && guard++ < 60 * 1000) {
        sim.step(1 / 60);
        if (sim.state.racePhase === 'racing' && sim.state.time > 6.0) {
          const p1 = sim.cars.find(c => !c.hiddenInTest && c.rank === 1);
          if (p1) {
            if (prevP1CarId !== null && p1.id !== prevP1CarId && (sim.state.time - lastLeadSwapT) >= 2.0) {
              leadChanges++;
              const maxLap = sim.cars.reduce((m, x) => Math.max(m, x.lap || 0), 0);
              if (maxLap >= (sim.state.totalLaps || 5)) lastLapLeadChanges++;
              lastLeadSwapT = sim.state.time;
              prevP1CarId = p1.id;
            } else if (prevP1CarId === null) {
              prevP1CarId = p1.id;
            }
          }
        }
        const rf = sim.state.redFlag;
        if (!redFlag && rf && rf.results) {
          redFlag = { time: +rf.triggerTime.toFixed(1), tires: sim.cars.filter(c => !c.hiddenInTest).map(c => c.tireCompound) };
        }
        if (sim.state.racePhase === 'paused_pit') {
          sim.state.pendingPitCar = null;
          sim.state.racePhase = 'racing';
        }
        if (onProgress && sim.state.time - lastReport >= 20) {
          lastReport = sim.state.time;
          onProgress(sim.state.time);
        }
      }

      const base = collectResult(sim, { seed: raceSeed, redFlag });
      const byPos = base.cars.slice().sort((a, b) => a.pos - b.pos);
      const p1c = byPos[0], p2c = byPos[1];
      const winMarginSec = (p1c && p2c && p1c.totalTime != null && p2c.totalTime != null)
        ? +Math.max(0, p2c.totalTime - p1c.totalTime).toFixed(2)
        : (p2c ? +(p2c.gapToLeader || 0).toFixed(2) : 9.9);
      const ramLaunches = base.cars.reduce((s, c) => s + (c.ramLaunches || 0), 0);
      const fires = base.cars.reduce((s, c) => s + (c.fires || 0), 0);
      const helis = base.cars.reduce((s, c) => s + (c.helis || 0), 0);
      const bombHits = base.cars.reduce((s, c) => s + (c.bombHits || 0), 0);
      const missileHits = base.cars.reduce((s, c) => s + (c.missileHits || 0), 0);
      const closeBonus = Math.max(0, Math.min(26, (3.2 - winMarginSec) * 8.0));
      const dramaScore = Math.round(
        leadChanges * 8 +
        lastLapLeadChanges * 20 +
        ramLaunches * 10 +
        fires * 6 +
        bombHits * 4 +
        missileHits * 2 +
        closeBonus
      );
      base.drama = {
        dramaScore,
        leadChanges,
        lastLapLeadChanges,
        ramLaunches,
        fires,
        helis,
        bombHits,
        missileHits,
        winMarginSec
      };
      return base;
    } finally {
      Math.random = origRandom;
    }
  }

  // results[0] may be the broadcast race ({ broadcast: true }); every result counts equally.
  function aggregate(results, teamsMeta) {
    const nT = teamsMeta.length;
    const N = results.length;
    const T = teamsMeta.map((tm, i) => ({
      teamIdx: i, name: tm.name, short: tm.short, color: tm.color,
      points: 0, wins: 0, podiums: 0, posSum: 0, posN: 0,
      fires: 0, helis: 0, healthSum: 0, healthN: 0, pits: 0, pitN: 0, teamRankSum: 0
    }));
    const C = new Map();
    const raceTeamOrders = [];

    for (const r of results) {
      const racePts = new Array(nT).fill(0);
      const bestPos = new Array(nT).fill(99);
      for (const c of r.cars) {
        const t = T[c.teamIdx];
        const pts = pointsFor(c.pos);
        racePts[c.teamIdx] += pts;
        bestPos[c.teamIdx] = Math.min(bestPos[c.teamIdx], c.pos);
        t.points += pts;
        if (c.pos === 1) t.wins++;
        if (c.pos <= 3) t.podiums++;
        t.posSum += c.pos; t.posN++;
        t.fires += c.fires; t.helis += c.helis;
        t.healthSum += c.avgHealth; t.healthN++;
        t.pits += c.pits; t.pitN++;
        const key = c.teamIdx * 10 + c.carIndex;
        if (!C.has(key)) C.set(key, { teamIdx: c.teamIdx, carIndex: c.carIndex, num: c.num, driver: c.driver, posSum: 0, n: 0, wins: 0, podiums: 0, points: 0 });
        const cc = C.get(key);
        cc.posSum += c.pos; cc.n++; cc.points += pts;
        if (c.pos === 1) cc.wins++;
        if (c.pos <= 3) cc.podiums++;
      }
      // team order in this race: points, then best car
      const order = T.map(t => t.teamIdx).sort((a, b) => racePts[b] - racePts[a] || bestPos[a] - bestPos[b]);
      order.forEach((ti, k) => { T[ti].teamRankSum += k + 1; });
      raceTeamOrders.push({ broadcast: !!r.broadcast, order, points: racePts });
    }

    const teams = T.map(t => ({
      teamIdx: t.teamIdx, name: t.name, short: t.short, color: t.color,
      avgPoints: N ? t.points / N : 0,
      wins: t.wins,
      podiums: t.podiums,
      avgPos: t.posN ? t.posSum / t.posN : 0,
      avgTeamRank: N ? t.teamRankSum / N : 0,
      firesPerRace: N ? t.fires / N : 0,
      helisPerRace: N ? t.helis / N : 0,
      avgHealth: t.healthN ? t.healthSum / t.healthN : 100,
      avgPits: t.pitN ? t.pits / t.pitN : 0
    })).sort((a, b) => b.avgPoints - a.avgPoints || a.avgPos - b.avgPos);
    teams.forEach((t, k) => { t.rank = k + 1; });

    const cars = [...C.values()].map(c => Object.assign(c, { avgPos: c.posSum / c.n, avgPoints: c.points / c.n }))
      .sort((a, b) => a.avgPos - b.avgPos);

    let broadcast = { available: false };
    const bIdx = results.findIndex(r => r.broadcast);
    if (bIdx >= 0) {
      const b = results[bIdx];
      const bOrder = raceTeamOrders[bIdx].order;
      const aggOrder = teams.map(t => t.teamIdx);
      const winnerCar = b.cars.find(c => c.pos === 1);
      const top3B = bOrder.slice(0, 3);
      const top3A = aggOrder.slice(0, 3);
      const exactSame = bOrder.every((ti, k) => ti === aggOrder[k]);
      broadcast = {
        available: true,
        raceNumber: bIdx + 1,
        teamOrder: bOrder,
        teamPoints: raceTeamOrders[bIdx].points,
        winnerCar: winnerCar ? { teamIdx: winnerCar.teamIdx, num: winnerCar.num, driver: winnerCar.driver } : null,
        championSame: bOrder[0] === aggOrder[0],
        top3SameSet: top3B.every(ti => top3A.includes(ti)),
        top3Overlap: top3B.filter(ti => top3A.includes(ti)).length,
        exactSameOrder: exactSame,
        broadcastChampionWinRate: (() => {
          const ti = bOrder[0];
          const wins = raceTeamOrders.filter(o => o.order[0] === ti).length;
          return N ? wins / N : 0;
        })()
      };
    }
    return { races: N, teams, cars, broadcast };
  }

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function toCsv(summary, results, teamsMeta) {
    const lines = [];
    const row = arr => lines.push(arr.map(csvCell).join(','));
    row(['车队排名（F1积分 25-18-15-12-10-8-6-4-2-1，两车相加后按场平均）', `共 ${summary.races} 场`]);
    row(['名次', '车队', '场均积分', '冠军次数', '领奖台次数', '平均名次(两车)', '平均车队排名', '起火/场', '吊装/场', '平均耐久', '平均进站/车']);
    for (const t of summary.teams) {
      row([t.rank, t.name, t.avgPoints.toFixed(2), t.wins, t.podiums, t.avgPos.toFixed(2), t.avgTeamRank.toFixed(2),
        t.firesPerRace.toFixed(2), t.helisPerRace.toFixed(2), t.avgHealth.toFixed(1), t.avgPits.toFixed(2)]);
    }
    lines.push('');
    row(['个人车排名']);
    row(['名次', '车号', '车手', '车队', '平均名次', '冠军次数', '领奖台次数', '场均积分']);
    summary.cars.forEach((c, k) => {
      row([k + 1, `#${c.num}`, c.driver, teamsMeta[c.teamIdx].name, c.avgPos.toFixed(2), c.wins, c.podiums, c.avgPoints.toFixed(2)]);
    });
    lines.push('');
    row(['逐场明细（第 1 场 = 转播场，预先指定）']);
    row(['场次', '转播场', '车号', '车队', '名次', '积分', '完赛', '起火', '吊装', '平均耐久', '进站', '掉耐久', '脚本报错帧']);
    results.forEach((r, k) => {
      r.cars.slice().sort((a, b) => a.pos - b.pos).forEach(c => {
        row([k + 1, r.broadcast ? '是' : '', `#${c.num}`, teamsMeta[c.teamIdx].name, c.pos, pointsFor(c.pos), c.finished ? '是' : '否',
          c.fires, c.helis, c.avgHealth, c.pits, c.damage, c.scriptErrors]);
      });
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  root.KISABatch = { F1_POINTS, pointsFor, createSeededRandom, applyConfig, runRace, collectResult, aggregate, toCsv };
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
