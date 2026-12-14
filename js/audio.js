// ============================================================================
// KISA Racing — Procedural WebAudio Racing Sound Engine (audio.js)
// Zero external audio files needed! Synthesizes 6-gear F1/GT engine growl,
// tarmac drift squeal / S3 gravel crunch, rainstorm & thunder, explosions,
// nitro/mini-turbo whooshes, item chimes, and provides a live MediaStreamTrack
// so 1080p60 MP4 exports include full synchronized race audio when unmuted!
// ============================================================================
window.KISAAudio = (function () {
  'use strict';

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  function createAudioEngine() {
    let ctx = null;
    let masterGain = null;
    let compressor = null;
    let exportDest = null;
    let noiseBuffer = null;

    // Continuous voice nodes
    let engOsc1 = null;
    let engOsc2 = null;
    let engFilter = null;
    let engGain = null;

    let tireSource = null;
    let tireFilter = null;
    let tireGain = null;

    let rainSource = null;
    let rainFilter = null;
    let rainGain = null;

    let heliOsc = null;
    let heliGain = null;

    let enabled = true;
    let volume = 0.70;
    try {
      const savedVol = localStorage.getItem('kisa_volume');
      if (savedVol != null && savedVol !== '') volume = clamp(Number(savedVol) / 100, 0, 1);
    } catch (_) {}
    if (volume <= 0.001) enabled = false;
    let initialized = false;
    let lastBumpTime = 0;
    let lastExplosionTime = 0;

    function ensureInit() {
      if (initialized) {
        if (ctx && ctx.state === 'suspended' && enabled) {
          ctx.resume().catch(() => {});
        }
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;

      try {
        ctx = new AC();
      } catch (e) {
        return false;
      }

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.18;

      masterGain = ctx.createGain();
      masterGain.gain.value = enabled ? 0.60 * volume : 0.0;

      exportDest = ctx.createMediaStreamDestination();
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);
      masterGain.connect(exportDest);

      // 2.5s looping white/pink-ish noise buffer for tire screech, rain & explosions
      const len = Math.floor(ctx.sampleRate * 2.5);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = clamp((b0 + b1 + b2 + w * 0.18) * 1.6, -1, 1);
      }

      // 1. Focused Car Dual-Harmonic 6-Speed Engine Synth
      engOsc1 = ctx.createOscillator();
      engOsc2 = ctx.createOscillator();
      engOsc1.type = 'sawtooth';
      engOsc2.type = 'triangle';
      engOsc1.frequency.value = 68;
      engOsc2.frequency.value = 136;

      engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 320;
      engFilter.Q.value = 2.2;

      engGain = ctx.createGain();
      engGain.gain.value = 0.0;

      const osc2Mix = ctx.createGain();
      osc2Mix.gain.value = 0.55;

      engOsc1.connect(engFilter);
      engOsc2.connect(osc2Mix);
      osc2Mix.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(compressor);
      engOsc1.start();
      engOsc2.start();

      // 2. Tire Drift Squeal / Gravel Slide Loop
      tireSource = ctx.createBufferSource();
      tireSource.buffer = noiseBuffer;
      tireSource.loop = true;

      tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1280;
      tireFilter.Q.value = 5.0;

      tireGain = ctx.createGain();
      tireGain.gain.value = 0.0;

      tireSource.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(compressor);
      tireSource.start();

      // 3. Rainstorm Ambience Loop
      rainSource = ctx.createBufferSource();
      rainSource.buffer = noiseBuffer;
      rainSource.loop = true;

      rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1050;
      rainFilter.Q.value = 0.75;

      rainGain = ctx.createGain();
      rainGain.gain.value = 0.0;

      rainSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(compressor);
      rainSource.start();

      // 4. Rescue Helicopter Blade Chop Oscillator
      heliOsc = ctx.createOscillator();
      heliOsc.type = 'sawtooth';
      heliOsc.frequency.value = 26;
      const heliFilter = ctx.createBiquadFilter();
      heliFilter.type = 'lowpass';
      heliFilter.frequency.value = 135;
      heliGain = ctx.createGain();
      heliGain.gain.value = 0.0;
      heliOsc.connect(heliFilter);
      heliFilter.connect(heliGain);
      heliGain.connect(compressor);
      heliOsc.start();

      initialized = true;
      return true;
    }

    function unlock() {
      ensureInit();
      if (ctx && ctx.state === 'suspended' && enabled) {
        ctx.resume().catch(() => {});
      }
    }

    function setEnabled(flag) {
      enabled = !!flag;
      if (enabled) unlock();
      if (initialized && masterGain && ctx) {
        masterGain.gain.setTargetAtTime(enabled ? 0.60 * volume : 0.0, ctx.currentTime, 0.04);
      }
      return enabled;
    }

    function setVolume(vol01) {
      volume = clamp(Number(vol01), 0, 1);
      enabled = volume > 0.001;
      if (initialized && masterGain && ctx) {
        masterGain.gain.setTargetAtTime(enabled ? 0.60 * volume : 0.0, ctx.currentTime, 0.04);
      }
      return volume;
    }

    function toggle() {
      return setEnabled(!enabled);
    }

    function isEnabled() {
      return enabled;
    }

    function silenceContinuous() {
      if (!initialized || !ctx) return;
      const now = ctx.currentTime;
      engGain.gain.setTargetAtTime(0.0, now, 0.05);
      tireGain.gain.setTargetAtTime(0.0, now, 0.05);
      rainGain.gain.setTargetAtTime(0.0, now, 0.08);
      heliGain.gain.setTargetAtTime(0.0, now, 0.08);
    }

    // Update continuous engine, drift squeal, rain & helicopter loops every frame
    function updateContinuous(sim, focusCarId, isPaused) {
      if (!initialized || !ctx || ctx.state !== 'running' || !enabled || isPaused) {
        if (initialized && isPaused) silenceContinuous();
        return;
      }

      const now = ctx.currentTime;
      const fc = sim.cars[focusCarId] || sim.cars[0];
      if (!fc) return;

      // 1. Engine RPM with 6-speed virtual gearbox modulation
      const spd = Math.max(0, fc.speed || 0);
      const isCountdown = sim.state.racePhase === 'countdown';
      let rpmNorm = 0.18;
      if (isCountdown) {
        rpmNorm = 0.25 + 0.18 * Math.max(0, Math.sin(sim.state.countdown * 9.5));
      } else if (fc.rpm && fc.rpm > 0) {
        rpmNorm = clamp((fc.rpm - 1200) / 7600, 0.16, 1.12);
      } else {
        const gearSpan = 10.5;
        const gearIdx = Math.min(5, Math.floor(spd / gearSpan));
        const inGear = (spd - gearIdx * gearSpan) / gearSpan;
        rpmNorm = clamp(0.22 + gearIdx * 0.09 + inGear * 0.48, 0.18, 1.08);
      }

      const boostActive = (fc.overdriveTimer > 0 || fc.nitroTimer > 0 || fc.miniTurboTimer > 0);
      const baseHz = (56 + rpmNorm * 132) * (boostActive ? 1.14 : 1.0);
      const load = isCountdown ? 0.45 : ((fc.pitState !== 'none' || fc.rescuedByHeli) ? 0.15 : (0.45 + (fc.throttle || 0.6) * 0.55));
      const targetEngVol = (fc.rescuedByHeli || sim.state.racePhase === 'paused_pit') ? 0.01 : (0.065 + load * 0.075);

      engOsc1.frequency.setTargetAtTime(baseHz, now, 0.035);
      engOsc2.frequency.setTargetAtTime(baseHz * 2.005, now, 0.035);
      engFilter.frequency.setTargetAtTime(240 + rpmNorm * 950 + (boostActive ? 650 : 0), now, 0.04);
      engGain.gain.setTargetAtTime(targetEngVol, now, 0.04);

      // 2. Tire Drift Squeal (Tarmac) vs Rally Gravel Crunch (S3 Mud/Gravel)
      const absSlip = Math.abs(fc.slipAngle || 0);
      const onDirt = fc.surface === 'gravel' || fc.surface === 'mud' || fc.surface === 'mud_deep' || fc.surface === 'grass';
      let slipIntensity = 0;
      if (fc.pitState === 'none' && !fc.rescuedByHeli && spd > 10) {
        if (onDirt) {
          slipIntensity = clamp((spd - 8) / 38, 0, 0.85) * (0.45 + clamp(absSlip * 2.2, 0, 0.7));
          tireFilter.frequency.setTargetAtTime(460 + spd * 4.5, now, 0.04);
          tireFilter.Q.setTargetAtTime(1.3, now, 0.04);
        } else if (absSlip > 0.14 || (fc.brake > 0.75 && spd > 16)) {
          const wetDamp = 1.0 - (sim.state.trackWetness || 0) * 0.45;
          slipIntensity = clamp((absSlip - 0.12) * 2.6 + (fc.brake > 0.75 ? 0.35 : 0), 0, 1.0) * wetDamp;
          tireFilter.frequency.setTargetAtTime(1250 + Math.sin(now * 24) * 95 + clamp(absSlip * 420, 0, 320), now, 0.03);
          tireFilter.Q.setTargetAtTime(6.2, now, 0.04);
        }
      }
      tireGain.gain.setTargetAtTime(slipIntensity * (onDirt ? 0.11 : 0.085), now, 0.035);

      // 3. Rainstorm Ambience
      const rainInt = clamp(sim.state.rainIntensity || 0, 0, 1);
      rainGain.gain.setTargetAtTime(rainInt * 0.11, now, 0.10);

      // 4. Rescue Helicopter Blade Chop (attenuated by distance to focused car)
      let heliVol = 0;
      if (sim.helicopters && sim.helicopters.length > 0) {
        let minD = 999;
        for (const h of sim.helicopters) {
          const d = Math.hypot(h.x - fc.x, h.z - fc.z);
          if (d < minD) minD = d;
        }
        heliVol = clamp(1.0 - minD / 140, 0, 1) * 0.13;
        heliOsc.frequency.setTargetAtTime(15 + Math.sin(now * 44) * 3, now, 0.02);
      }
      heliGain.gain.setTargetAtTime(heliVol, now, 0.06);
    }

    // Play discrete synthesized racing & combat SFX
    function playTone(freqStart, freqEnd, dur, type, vol, delay = 0) {
      if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(compressor);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function playNoiseBurst(dur, filterFreq, filterQ, vol, filterType = 'lowpass') {
      if (!ctx || !noiseBuffer) return;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.playbackRate.value = 0.85 + Math.random() * 0.35;
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(filterFreq, t0);
      flt.frequency.exponentialRampToValueAtTime(Math.max(60, filterFreq * 0.28), t0 + dur);
      flt.Q.value = filterQ;

      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(flt);
      flt.connect(g);
      g.connect(compressor);
      src.start(t0, Math.random() * 1.2, dur + 0.03);
    }

    function playEvent(ev, focusCar) {
      if (!initialized || !ctx || ctx.state !== 'running' || !enabled || !ev) return;

      // Distance attenuation for spatial track events
      let att = 1.0;
      if (focusCar && ev.kind !== 'light_red' && ev.kind !== 'race_go' && ev.kind !== 'thunder' && !ev.kind.startsWith('alert_')) {
        const d = Math.hypot((ev.x || 0) - focusCar.x, (ev.z || 0) - focusCar.z);
        att = clamp(1.12 - d / 135.0, 0.12, 1.0);
        if (ev.carId === focusCar.id) att = 1.0;
      }
      if (att <= 0.13 && ev.kind === 'bump') return;

      const nowMs = performance.now();
      switch (ev.kind) {
        case 'light_red':
          playTone(440, 440, 0.14, 'triangle', 0.20);
          break;
        case 'race_go':
          playTone(880, 880, 0.38, 'triangle', 0.24);
          playTone(1318.5, 1318.5, 0.42, 'sine', 0.18);
          break;
        case 'nitro':
          playNoiseBurst(0.36, 1800, 1.2, 0.16 * att, 'bandpass');
          playTone(260, 680, 0.32, 'sawtooth', 0.11 * att);
          break;
        case 'mini_turbo':
          playNoiseBurst(0.24, 2200, 1.8, 0.13 * att, 'bandpass');
          playTone(390, 820, 0.22, 'triangle', 0.12 * att);
          break;
        case 'item_pickup':
          playTone(587.3, 587.3, 0.09, 'sine', 0.16 * att, 0.0);
          playTone(880.0, 880.0, 0.10, 'sine', 0.16 * att, 0.06);
          playTone(1174.7, 1318.5, 0.16, 'triangle', 0.18 * att, 0.12);
          break;
        case 'shield':
          playTone(320, 640, 0.28, 'sine', 0.15 * att);
          playTone(480, 960, 0.30, 'triangle', 0.10 * att, 0.04);
          break;
        case 'emp':
          playTone(960, 110, 0.38, 'sawtooth', 0.18 * att);
          playNoiseBurst(0.30, 1400, 3.0, 0.16 * att, 'bandpass');
          break;
        case 'missile_fire':
          playNoiseBurst(0.28, 2400, 2.2, 0.16 * att, 'bandpass');
          playTone(520, 1380, 0.24, 'sawtooth', 0.11 * att);
          break;
        case 'explosion_missile':
        case 'explosion_bomb': {
          if (nowMs - lastExplosionTime < 75) break;
          lastExplosionTime = nowMs;
          const big = ev.kind === 'explosion_bomb' ? 1.28 : 1.0;
          playTone(125, 28, 0.48 * big, 'sine', 0.34 * att * big);
          playNoiseBurst(0.52 * big, 620, 0.9, 0.30 * att * big, 'lowpass');
          break;
        }
        case 'bump':
          if (nowMs - lastBumpTime < 95) break;
          lastBumpTime = nowMs;
          playTone(145, 46, 0.12, 'triangle', 0.18 * att);
          playNoiseBurst(0.09, 1100, 1.5, 0.12 * att, 'bandpass');
          break;
        case 'banana_slip':
          playTone(680, 320, 0.14, 'sine', 0.15 * att, 0.0);
          playTone(340, 760, 0.16, 'sine', 0.14 * att, 0.11);
          break;
        case 'thunder':
          playNoiseBurst(1.45, 210, 0.7, 0.32, 'lowpass');
          playTone(68, 30, 1.1, 'triangle', 0.18);
          break;
        case 'alert_bomb':
          playTone(740, 740, 0.10, 'square', 0.08, 0.0);
          playTone(554, 554, 0.14, 'square', 0.08, 0.12);
          break;
        case 'alert_items':
          playTone(659.3, 659.3, 0.09, 'triangle', 0.10, 0.0);
          playTone(987.8, 987.8, 0.14, 'triangle', 0.11, 0.09);
          break;
        case 'shift':
        case 'shift_up':
          // Crisp paddle upshift thump + brief turbo flutter
          playTone(210, 88, 0.075, 'triangle', 0.16 * att, 0.0);
          playNoiseBurst(0.065, 1950, 2.2, 0.08 * att, 'bandpass');
          break;
        case 'shift_down':
          // Tactile downshift rev-match exhaust bark!
          playTone(135, 290, 0.085, 'sawtooth', 0.13 * att, 0.0);
          playNoiseBurst(0.06, 980, 1.4, 0.08 * att, 'bandpass');
          break;
      }
    }

    function drainSimEvents(sim, focusCarId) {
      if (!sim.sfxEvents || sim.sfxEvents.length === 0) return;
      const fc = sim.cars[focusCarId] || sim.cars[0];
      while (sim.sfxEvents.length > 0) {
        const ev = sim.sfxEvents.shift();
        playEvent(ev, fc);
      }
    }

    function getExportAudioTrack() {
      if (!enabled) return null;
      if (!ensureInit() || !exportDest) return null;
      const tracks = exportDest.stream.getAudioTracks();
      return tracks.length > 0 ? tracks[0] : null;
    }

    return {
      unlock,
      setEnabled,
      setVolume,
      toggle,
      isEnabled,
      silenceContinuous,
      updateContinuous,
      playEvent,
      drainSimEvents,
      getExportAudioTrack
    };
  }

  return { createAudioEngine };
})();
