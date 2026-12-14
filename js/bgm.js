// E:\KISA_racing_open\js\bgm.js
// Hybrid Adaptive Motorsport Soundtrack Engine (Real MP3 Tracks + Showroom Synth + Smooth Crossfades)
// - 'menu'      : Stylish rhythmic 3D showroom synth groove (116 BPM)
// - 'race'      : assets/bgm/race_rising_tide.mp3 (122 BPM intense racing tension)
// - 'final_lap' : assets/bgm/race_final_vanguard.mp3 (Final Lap peak push crossfade!)
// - 'podium'    : assets/bgm/podium_home_was_you.mp3 (Climax victory anthem!)

(function () {
  'use strict';

  const LS_BGM_VOL = 'kisa_bgm_vol';
  const LS_VIB = 'kisa_vibration';

  const MP3_TRACKS = {
    race:      { url: 'assets/bgm/race_rising_tide.mp3?v=1',     gainMul: 0.72 },
    final_lap: { url: 'assets/bgm/race_final_vanguard.mp3?v=1',  gainMul: 0.78 },
    podium:    { url: 'assets/bgm/podium_home_was_you.mp3?v=1',  gainMul: 0.82 }
  };

  function readLS(k, def) {
    try { const v = localStorage.getItem(k); return v == null ? def : v; } catch (_) { return def; }
  }
  function writeLS(k, v) {
    try { localStorage.setItem(k, String(v)); } catch (_) {}
  }
  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  let ctx = null;
  let synthMasterGain = null;
  let synthFilterNode = null;
  let noiseBuf = null;
  let synthTimer = null;
  let stepIdx = 0;
  let nextStepTime = 0;

  let currentTrack = null;
  let desiredTrack = null;
  let bgmVolume = Math.max(0, Math.min(1, Number(readLS(LS_BGM_VOL, '45')) / 100));
  let muted = false;
  let ducked = false;
  let unlocked = false;

  // Managed HTMLAudioElement pool for real MP3 tracks with smooth per-track crossfade
  const audioPool = {};
  const audioFadeTimers = {};

  function getTargetMp3Vol(name) {
    if (muted || bgmVolume <= 0.001) return 0;
    const mul = (MP3_TRACKS[name] && MP3_TRACKS[name].gainMul) || 0.75;
    return Math.max(0, Math.min(1, bgmVolume * mul * (ducked ? 0.28 : 1.0)));
  }

  function ensureMp3Audio(name) {
    const cfg = MP3_TRACKS[name];
    if (!cfg) return null;
    if (audioPool[name]) return audioPool[name];
    const a = new Audio();
    a.src = cfg.url;
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0;
    audioPool[name] = a;
    return a;
  }

  function fadeMp3(name, toVol, durSec, pauseOnZero) {
    const a = audioPool[name];
    if (!a) return;
    if (audioFadeTimers[name]) {
      cancelAnimationFrame(audioFadeTimers[name]);
      audioFadeTimers[name] = 0;
    }
    const startVol = a.volume;
    const ms = Math.max(40, (durSec || 0.6) * 1000);
    const t0 = performance.now();
    function step(now) {
      const p = Math.min(1, (now - t0) / ms);
      const eased = p * (2 - p);
      try { a.volume = Math.max(0, Math.min(1, startVol + (toVol - startVol) * eased)); } catch (_) {}
      if (p < 1) {
        audioFadeTimers[name] = requestAnimationFrame(step);
      } else {
        audioFadeTimers[name] = 0;
        if (pauseOnZero && toVol <= 0.002) {
          try { a.pause(); a.currentTime = 0; } catch (_) {}
        }
      }
    }
    audioFadeTimers[name] = requestAnimationFrame(step);
  }

  function preloadGameTracks() {
    Object.keys(MP3_TRACKS).forEach(k => { ensureMp3Audio(k); });
  }

  // ---- Web Audio Showroom Synth ('menu' track) ----
  function ensureSynthCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    synthFilterNode = ctx.createBiquadFilter();
    synthFilterNode.type = 'lowpass';
    synthFilterNode.frequency.value = 14000;
    synthFilterNode.Q.value = 0.7;
    synthMasterGain = ctx.createGain();
    synthMasterGain.gain.value = 0.0001;
    synthFilterNode.connect(synthMasterGain);
    synthMasterGain.connect(ctx.destination);

    const len = ctx.sampleRate * 0.25;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function effectiveSynthGain() {
    if (muted || bgmVolume <= 0.001) return 0.0001;
    return Math.max(0.0001, bgmVolume * 0.24 * (ducked ? 0.30 : 1.0));
  }

  function rampSynthGain(target, sec) {
    if (!ctx || !synthMasterGain) return;
    const now = ctx.currentTime;
    try {
      synthMasterGain.gain.cancelScheduledValues(now);
      synthMasterGain.gain.setValueAtTime(Math.max(0.0001, synthMasterGain.gain.value), now);
      synthMasterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.03, sec));
    } catch (_) {}
  }

  function playKick(t, punch, gain) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punch || 118, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g); g.connect(synthFilterNode);
    osc.start(t); osc.stop(t + 0.20);
  }
  function playHat(t, dur, gain, hpFreq) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = hpFreq || 8500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp); hp.connect(g); g.connect(synthFilterNode);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function playSnare(t, gain) {
    playHat(t, 0.12, gain * 0.72, 1800);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(115, t + 0.07);
    g.gain.setValueAtTime(gain * 0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
    osc.connect(g); g.connect(synthFilterNode);
    osc.start(t); osc.stop(t + 0.11);
  }
  function playNote(t, midi, dur, type, gain, cutoff, detuneCents) {
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type || 'sawtooth';
    osc.frequency.setValueAtTime(midiToFreq(midi), t);
    if (detuneCents) osc.detune.setValueAtTime(detuneCents, t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff || 2000, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(240, (cutoff || 2000) * 0.35), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.025, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(flt); flt.connect(g); g.connect(synthFilterNode);
    osc.start(t); osc.stop(t + dur + 0.03);
  }

  const MENU_SYNTH = {
    bpm: 116,
    chords: [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64, 69],
      [50, 53, 57, 60, 64],
      [52, 57, 59, 64, 68]
    ],
    bass: [45, 41, 38, 40],
    arp:  [69, 72, 76, 79, 76, 72, 74, 71],
    step(s, t, sDur) {
      const bar = Math.floor(s / 16) % 4;
      const pos = s % 16;
      if (pos === 0 || pos === 4 || pos === 8 || pos === 12) playKick(t, 118, 0.42);
      if (pos % 2 === 0) playHat(t, pos % 4 === 2 ? 0.055 : 0.025, pos % 4 === 2 ? 0.13 : 0.06, 8500);
      if (pos === 4 || pos === 12) playSnare(t, 0.15);
      if (pos === 0) {
        const ch = this.chords[bar];
        ch.forEach((m, i) => playNote(t, m, sDur * 15.2, i % 2 === 0 ? 'triangle' : 'sawtooth', 0.34 / ch.length, 1550, (i - 1) * 5));
      }
      if (pos === 0 || pos === 3 || pos === 6 || pos === 10 || pos === 14) {
        playNote(t, this.bass[bar] + (pos === 14 ? 2 : 0), sDur * 2.2, 'triangle', 0.34, 620);
      }
      if (pos % 2 === 0) {
        playNote(t, this.arp[(bar * 2 + (pos >> 1)) % this.arp.length], sDur * 1.6, 'sine', 0.10, 3200);
      }
    }
  };

  function startMenuSynth() {
    ensureSynthCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (synthTimer) clearInterval(synthTimer);
    stepIdx = 0;
    nextStepTime = ctx.currentTime + 0.05;
    synthTimer = setInterval(() => {
      if (!ctx || currentTrack !== 'menu' || ctx.state !== 'running') return;
      const sDur = (60 / MENU_SYNTH.bpm) / 4;
      while (nextStepTime < ctx.currentTime + 0.18) {
        MENU_SYNTH.step(stepIdx, nextStepTime, sDur);
        stepIdx = (stepIdx + 1) % 64;
        nextStepTime += sDur;
      }
    }, 35);
    rampSynthGain(effectiveSynthGain(), 0.75);
  }

  function stopMenuSynth(fadeSec) {
    if (ctx) rampSynthGain(0.0001, fadeSec || 0.45);
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
  }

  function switchTrackNow(name, fadeSec) {
    desiredTrack = name;
    if (!unlocked) return;
    const xf = fadeSec != null ? fadeSec : 0.9;

    if (currentTrack === name) {
      if (name === 'menu') rampSynthGain(effectiveSynthGain(), 0.3);
      else if (MP3_TRACKS[name]) fadeMp3(name, getTargetMp3Vol(name), 0.3, false);
      return;
    }

    // Smoothly fade out all other tracks
    if (currentTrack === 'menu') stopMenuSynth(xf * 0.75);
    Object.keys(audioPool).forEach(k => {
      if (k !== name) fadeMp3(k, 0, xf, true);
    });

    currentTrack = name;
    if (name === 'menu') {
      startMenuSynth();
    } else if (MP3_TRACKS[name]) {
      const a = ensureMp3Audio(name);
      if (a) {
        try {
          a.currentTime = 0;
          a.volume = 0;
          const pr = a.play();
          if (pr && typeof pr.catch === 'function') pr.catch(() => {});
          fadeMp3(name, getTargetMp3Vol(name), xf, false);
        } catch (_) {}
      }
    }
  }

  function unlockAudio() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (currentTrack && MP3_TRACKS[currentTrack]) {
        const a = audioPool[currentTrack];
        if (a && a.paused) a.play().catch(() => {});
      }
      return;
    }
    unlocked = true;
    if (desiredTrack) switchTrackNow(desiredTrack, 0.85);
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, unlockAudio, { passive: true });
  });

  function play(trackName, fadeSec) {
    desiredTrack = trackName;
    if (MP3_TRACKS[trackName]) preloadGameTracks();
    if (unlocked) switchTrackNow(trackName, fadeSec);
  }

  function setVolume(pct) {
    const v = Math.max(0, Math.min(100, Number(pct)));
    if (!Number.isFinite(v)) return;
    bgmVolume = v / 100;
    writeLS(LS_BGM_VOL, Math.round(v));
    if (currentTrack === 'menu') rampSynthGain(effectiveSynthGain(), 0.15);
    else if (currentTrack && MP3_TRACKS[currentTrack]) fadeMp3(currentTrack, getTargetMp3Vol(currentTrack), 0.15, false);
  }

  function getVolume() {
    return Math.round(bgmVolume * 100);
  }

  function setMuted(isMuted) {
    muted = !!isMuted;
    if (currentTrack === 'menu') rampSynthGain(effectiveSynthGain(), 0.15);
    else if (currentTrack && MP3_TRACKS[currentTrack]) fadeMp3(currentTrack, getTargetMp3Vol(currentTrack), 0.15, false);
  }

  function setDucked(isDucked) {
    ducked = !!isDucked;
    if (currentTrack === 'menu') {
      rampSynthGain(effectiveSynthGain(), 0.25);
      if (synthFilterNode && ctx) {
        try { synthFilterNode.frequency.setTargetAtTime(ducked ? 950 : 14000, ctx.currentTime, 0.12); } catch (_) {}
      }
    } else if (currentTrack && MP3_TRACKS[currentTrack]) {
      fadeMp3(currentTrack, getTargetMp3Vol(currentTrack), 0.28, false);
    }
  }

  function isVibrationEnabled() {
    return readLS(LS_VIB, 'on') !== 'off';
  }

  function vibrate(pattern) {
    if (!isVibrationEnabled()) return;
    try {
      if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch (_) {}
  }

  window.KISABgm = {
    play,
    setVolume,
    getVolume,
    setMuted,
    setDucked,
    isVibrationEnabled,
    vibrate,
    preloadGameTracks
  };
})();
