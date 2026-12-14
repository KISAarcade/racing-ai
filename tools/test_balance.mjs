// Fast multi-threaded 100-race balance & regression test runner for KISA Racing Open Edition
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const ROOT = 'E:/KISA_racing_open';

function loadIntoGlobal() {
  globalThis.window = globalThis;
  globalThis.self = globalThis;
  for (const rel of ['js/track.js', 'js/sim.js', 'js/season1.js', 'js/batch_core.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    (0, eval)(code);
  }
}

function buildS1BatchConfig(KISASim, KISA_SEASON1, rulesId) {
  const teams = KISASim.TEAMS_CONFIG.map(tc => {
    const s1 = KISA_SEASON1.teams[tc.id];
    const latest = s1.versions[s1.versions.length - 1];
    return {
      name: tc.name,
      short: tc.short,
      color: tc.primary,
      custom: true,
      code: latest.script,
      version: latest.version,
      cars: latest.cars.map((c, idx) => ({
        driver: c.driver,
        stats: c.stats,
        skill: c.skill,
        num: tc.cars[idx].num
      }))
    };
  });
  return { rules: rulesId, laps: 5, gridOrder: [0, 1, 2, 3, 4, 5], teams };
}

if (!isMainThread) {
  loadIntoGlobal();
  const { KISATrack, KISASim, KISA_SEASON1, KISABatch } = globalThis;
  const track = KISATrack.buildTrack();
  const cfg = buildS1BatchConfig(KISASim, KISA_SEASON1, workerData.rulesId);
  const out = [];
  for (const seed of workerData.seeds) {
    out.push(KISABatch.runRace(KISASim, track, cfg, null, seed));
  }
  parentPort.postMessage(out);
} else {
  // 1. Syntax check all JS files
  const jsFiles = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js'));
  for (const f of jsFiles) {
    const code = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    new vm.Script(code, { filename: f });
  }
  console.log(`[OK] Syntax check passed for all ${jsFiles.length} JS files.`);

  loadIntoGlobal();
  const { KISATrack, KISASim, KISA_SEASON1, KISABatch } = globalThis;

  // 2. S1_CLASSIC regression (6 races)
  {
    const track = KISATrack.buildTrack();
    const cfg = buildS1BatchConfig(KISASim, KISA_SEASON1, 'S1_CLASSIC');
    let rainCount = 0, rfCount = 0, errFrames = 0;
    for (let i = 0; i < 6; i++) {
      const res = KISABatch.runRace(KISASim, track, cfg, null, 1001 + i);
      if (res.hadRain) rainCount++;
      if (res.redFlag) rfCount++;
      errFrames += res.cars.reduce((s, c) => s + (c.scriptErrors || 0), 0);
    }
    console.log(`[S1_CLASSIC x6] rain=${rainCount}/6, redFlag=${rfCount}/6, scriptErrors=${errFrames}`);
  }

  // 3. Parallel 100-race S2_BALANCED audit
  const t0 = Date.now();
  const totalRaces = 100;
  const nWorkers = Math.max(2, Math.min(8, os.cpus().length - 1));
  const buckets = Array.from({ length: nWorkers }, () => []);
  for (let i = 0; i < totalRaces; i++) buckets[i % nWorkers].push(202600 + i);

  const selfPath = fileURLToPath(import.meta.url);
  const workerResults = await Promise.all(buckets.map(seeds => new Promise((resolve, reject) => {
    const w = new Worker(selfPath, { workerData: { rulesId: 'S2_BALANCED', seeds } });
    w.on('message', resolve);
    w.on('error', reject);
  })));
  const results = workerResults.flat();

  let rainCount = 0, rfCount = 0, errFrames = 0;
  const levels = { '小雨': 0, '中雨': 0, '暴雨': 0, '晴天': 0 };
  for (const res of results) {
    if (res.hadRain) rainCount++;
    if (res.redFlag) rfCount++;
    const lv = (res.weatherPlan && res.weatherPlan.label) || '晴天';
    levels[lv] = (levels[lv] || 0) + 1;
    errFrames += res.cars.reduce((s, c) => s + (c.scriptErrors || 0), 0);
  }
  const cfg = buildS1BatchConfig(KISASim, KISA_SEASON1, 'S2_BALANCED');
  const summary = KISABatch.aggregate(results, cfg.teams.map(t => ({ name: t.name, short: t.short, color: t.color })));
  const avgPitsAll = summary.teams.reduce((s, t) => s + t.avgPits, 0) / summary.teams.length;
  console.log(`\n[S2_BALANCED x${results.length}] (${nWorkers} threads, ${((Date.now() - t0) / 1000).toFixed(1)}s) | rain=${rainCount}% | redFlag=${rfCount}% | levels=${JSON.stringify(levels)} | avgPits/car=${avgPitsAll.toFixed(2)} | scriptErrors=${errFrames}`);
  console.log('Rank | Team           | AvgPts | Wins | Pod | AvgPos | Pits/car | Fires/race | AvgHP');
  for (const tm of summary.teams) {
    console.log(
      `  P${tm.rank} | ${tm.short.padEnd(14)} | ${tm.avgPoints.toFixed(2).padStart(6)} | ${String(tm.wins).padStart(4)} | ${String(tm.podiums).padStart(3)} | ${tm.avgPos.toFixed(2).padStart(6)} | ${tm.avgPits.toFixed(2).padStart(8)} | ${tm.firesPerRace.toFixed(2).padStart(10)} | ${tm.avgHealth.toFixed(1).padStart(5)}`
    );
  }

  // 4. Custom lineup edge cases: 4x1, 10x2 (20 cars), Test Track 3x1
  const track = KISATrack.buildTrack();
  const makeCustomTeams = (nTeams, carsPerTeam) => Array.from({ length: nTeams }, (_, i) => ({
    id: `custom_${i}`,
    model: ['claude', 'deepseek', 'gpt', 'gemini', 'grok', 'doubao'][i % 6],
    name: `Custom ${i + 1}`,
    short: `C${i + 1}`,
    principal: `AI-${i + 1}`,
    primary: '#38BDF8',
    secondary: '#0F172A',
    accent: '#FACC15',
    pitQuotes: ['BOX BOX!'],
    scriptNotes: 'test',
    cars: Array.from({ length: carsPerTeam }, (_, ci) => ({
      num: String(i * carsPerTeam + ci + 1).padStart(2, '0'),
      driver: `Drv-${i + 1}-${ci + 1}`,
      stats: { speed: 3, stability: 2, handling: 3, charge: 2 },
      skill: ['nitro', 'emp', 'missile', 'shield', 'banana'][(i + ci) % 5],
      control: 'ai'
    }))
  }));

  for (const [label, nT, nC] of [['4x1 (4 cars)', 4, 1], ['10x2 (20 cars)', 10, 2]]) {
    const simTeams = makeCustomTeams(nT, nC);
    const sim = KISASim.createSimulation(track, { teams: simTeams, rules: 'S2_BALANCED', laps: 3, seed: 4242 });
    let guard = 0;
    while (sim.state.racePhase !== 'finished' && guard++ < 60 * 600) sim.step(1 / 60);
    const fin = sim.cars.filter(c => c.finished).length;
    console.log(`[CUSTOM ${label}] phase=${sim.state.racePhase}, time=${sim.state.time.toFixed(1)}s, finished=${fin}/${sim.cars.length}, pitBoxes=${track.pitBoxes.length}`);
    if (sim.state.racePhase !== 'finished') throw new Error(`Custom test ${label} did not finish!`);
  }

  const testTrack = KISATrack.buildTestTrack();
  const tSim = KISASim.createSimulation(testTrack, { teams: makeCustomTeams(3, 1), rules: 'S2_BALANCED' });
  tSim.startTestTrackExam(0, 1, false);
  let g = 0;
  while (tSim.state.racePhase !== 'finished' && g++ < 60 * 120) tSim.step(1 / 60);
  console.log(`[TEST TRACK 3x1] phase=${tSim.state.racePhase}, score=${tSim.state.testExam?.result?.totalScore}, grade=${tSim.state.testExam?.result?.grade}`);
  if (!tSim.state.testExam?.result) throw new Error('Test track 3x1 produced no result!');

  console.log('\n[ALL HEADLESS TESTS PASSED]');
}
