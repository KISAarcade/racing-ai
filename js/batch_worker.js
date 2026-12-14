// E:\KISA_racing\js\batch_worker.js
// Web Worker for "百场统计": runs races with no rendering, off the main thread, so the page never freezes.
// The live race, its replay and localStorage are never touched (each race is a brand-new simulation).
self.window = self;
importScripts('track.js?v=86', 'sim.js?v=86', 'batch_core.js?v=86');

let track = null;

self.onmessage = (e) => {
  const msg = e.data || {};
  if (msg.cmd !== 'run') return;
  if (!track) track = self.KISATrack.buildTrack();
  try {
    const res = self.KISABatch.runRace(self.KISASim, track, msg.config, t => {
      self.postMessage({ type: 'progress', raceIdx: msg.raceIdx, t });
    }, msg.seed);
    self.postMessage({ type: 'result', raceIdx: msg.raceIdx, res });
  } catch (err) {
    self.postMessage({ type: 'error', raceIdx: msg.raceIdx, message: String((err && err.message) || err) });
  }
};
