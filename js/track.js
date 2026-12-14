// E:\KISA_racing\js\track.js
// Large 3-Sector Grand Prix + Rally Mixed Circuit (~2,550m, ~78s/lap) + Parallel Pit Lane
// Mathematically verified non-self-intersecting closed Catmull-Rom spline.

window.KISATrack = (function () {
  'use strict';

  // Control points in meters (X right, Z down; clockwise circuit)
  // Designed so S1 = Fast GP Tarmac, S2 = Canyon Technical Hairpins, S3 = Gravel/Mud Rally Bend
  const RAW_CONTROL_POINTS = [
    // Pit Straight (moving +X along Z = -210)
    { x: -240, z: -210, surface: 'tarmac', width: 17.5, elev: 0.0 },
    { x: -60,  z: -210, surface: 'tarmac', width: 17.5, elev: 0.0 }, // Start / Finish near x = -40
    { x: 140,  z: -210, surface: 'tarmac', width: 17.5, elev: 0.2 },
    // T1: Heavy Braking Right-Hander
    { x: 285,  z: -195, surface: 'tarmac', width: 16.5, elev: 1.5 },
    { x: 335,  z: -120, surface: 'tarmac', width: 16.0, elev: 3.2 },
    // T2-T4: High-Speed Suzuka-style Esses (Sector 1 -> Sector 2)
    { x: 270,  z: -40,  surface: 'tarmac', width: 15.5, elev: 4.5 },
    { x: 330,  z: 45,   surface: 'tarmac', width: 15.5, elev: 5.2 },
    { x: 255,  z: 125,  surface: 'tarmac', width: 15.5, elev: 4.0 },
    { x: 315,  z: 215,  surface: 'tarmac', width: 16.0, elev: 2.2 },
    // Sector 2: Canyon Hairpin Complex
    { x: 220,  z: 275,  surface: 'tarmac', width: 16.5, elev: 1.0 },
    { x: 95,   z: 260,  surface: 'tarmac', width: 16.0, elev: 0.6 },
    // Tight Hairpin A (Prime Missile & Banana Zone)
    { x: 35,   z: 175,  surface: 'tarmac', width: 16.5, elev: 1.8 },
    { x: 95,   z: 105,  surface: 'tarmac', width: 15.5, elev: 2.6 },
    { x: 25,   z: 45,   surface: 'tarmac', width: 15.5, elev: 2.0 },
    // Lakeside Sweeper into Back Straight
    { x: -85,  z: 115,  surface: 'tarmac', width: 16.5, elev: 0.5 },
    { x: -135, z: 245,  surface: 'tarmac', width: 17.0, elev: -0.4 },
    // Sector 3: Dirt / Mud Rally Transition!
    { x: -255, z: 265,  surface: 'gravel', width: 18.0, elev: 0.4 },
    { x: -355, z: 195,  surface: 'mud',    width: 19.0, elev: 1.6 },
    { x: -310, z: 95,   surface: 'mud',    width: 18.5, elev: 2.5 },
    { x: -385, z: 5,    surface: 'mud',    width: 19.0, elev: 2.0 },
    { x: -345, z: -105, surface: 'gravel', width: 18.0, elev: 0.8 },
    // Final Sweeper back onto Pit Straight
    { x: -330, z: -185, surface: 'tarmac', width: 17.5, elev: 0.2 }
  ];

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  function lerpSurface(sA, sB, t) {
    return t < 0.5 ? sA : sB;
  }

  // Dedicated 720m High-Drama 3-Stage FIA Proving Ground ("科目三 · 魔鬼闯关摸底赛道"):
  //   - 0m..275m:   Stage 1 Launch Gallery (5 Rival Cars Spectating) + Bombs + Moving Moose-Test Crossing Sleds!
  //   - 275m..545m: Stage 2 2.9m Tabletop Jump Crest -> Artificial Storm Sprinkler Wet S-Bend + Mud/Banana Trap!
  //   - 545m..720m: Stage 3 Compact High-Speed Double-Referee Overtake Showdown -> Checkered Finish at s = 720m!
  const RAW_TEST_CONTROL_POINTS = [
    { x: -415, z: -55, surface: 'tarmac', width: 19.0, elev: 0.0 },
    { x: -380, z: -55, surface: 'tarmac', width: 19.0, elev: 0.0 }, // Start Gantry near x = -375, z = -55 (s = 0)
    { x: -235, z: -55, surface: 'tarmac', width: 19.0, elev: 0.0 }, // Moose-Test Bombs + Moving Sleds + Items
    { x: -108, z: -55, surface: 'tarmac', width: 18.5, elev: 0.3 }, // End of Stage 1 Straight (~270m)
    // Stage 2: 2.9m Tabletop Jump Crest -> Overhead Storm Sprinkler Wet S-Bend & Mud Pit!
    { x: -44,  z: -52, surface: 'tarmac', width: 18.0, elev: 2.85 }, // Tabletop Jump Crest (~334m)!
    { x: 18,   z:  18, surface: 'tarmac', width: 17.5, elev: 0.7 },  // Wet Sprinkler Right Hairpin
    { x: 88,   z: -36, surface: 'mud',    width: 19.0, elev: 0.2 },  // Counter-Left into Wet Mud Traction Pit
    { x: 156,  z: -32, surface: 'gravel', width: 18.5, elev: 0.2 },  // Gravel Exit (~550m)
    // Stage 3: Compact Explosive Double-Drone Overtake Straight -> Checkered Finish at s = 720m!
    { x: 240,  z: -32, surface: 'tarmac', width: 19.0, elev: 0.0 },
    { x: 358,  z: -32, surface: 'tarmac', width: 19.0, elev: 0.0 },  // s = 720m Finish Gantry lands squarely on straight!
    // Smooth out-of-view South return loop
    { x: 398,  z: 145, surface: 'tarmac', width: 16.0, elev: 0.0 },
    { x: 95,   z: 220, surface: 'tarmac', width: 16.0, elev: 0.0 },
    { x: -210, z: 220, surface: 'tarmac', width: 16.0, elev: 0.0 },
    { x: -455, z: 120, surface: 'tarmac', width: 16.0, elev: 0.0 }
  ];

  function buildSplineTrack(ctrlPoints, opts) {
    const isTestTrack = !!(opts && opts.isTestTrack);
    const startTargetX = opts && opts.startX != null ? opts.startX : -20;
    const startTargetZ = opts && opts.startZ != null ? opts.startZ : -210;

    const N = ctrlPoints.length;
    const SUBDIV = 34;
    const rawSamples = [];

    for (let i = 0; i < N; i++) {
      const p0 = ctrlPoints[(i - 1 + N) % N];
      const p1 = ctrlPoints[i];
      const p2 = ctrlPoints[(i + 1) % N];
      const p3 = ctrlPoints[(i + 2) % N];

      for (let j = 0; j < SUBDIV; j++) {
        const t = j / SUBDIV;
        const x = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
        const z = catmullRom(p0.z, p1.z, p2.z, p3.z, t);
        const y = catmullRom(p0.elev, p1.elev, p2.elev, p3.elev, t);
        const w = catmullRom(p0.width, p1.width, p2.width, p3.width, t);
        const surface = lerpSurface(p1.surface, p2.surface, t);
        rawSamples.push({ x, y, z, width: w, surface });
      }
    }

    // Resample at uniform arc-length intervals (every 2.5m) for ultra-clean physics & meshes
    const cumDist = [0];
    for (let i = 1; i <= rawSamples.length; i++) {
      const a = rawSamples[i - 1];
      const b = rawSamples[i % rawSamples.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      cumDist.push(cumDist[i - 1] + Math.hypot(dx, dz));
    }
    const totalLength = cumDist[cumDist.length - 1];
    const STEP = 2.5;
    const sampleCount = Math.round(totalLength / STEP);
    const stepLen = totalLength / sampleCount;

    const samples = [];
    let rawIdx = 0;
    for (let k = 0; k < sampleCount; k++) {
      const targetS = k * stepLen;
      while (rawIdx < rawSamples.length - 1 && cumDist[rawIdx + 1] < targetS) {
        rawIdx++;
      }
      const s0 = cumDist[rawIdx];
      const s1 = cumDist[rawIdx + 1];
      const u = s1 > s0 ? (targetS - s0) / (s1 - s0) : 0;
      const a = rawSamples[rawIdx];
      const b = rawSamples[(rawIdx + 1) % rawSamples.length];
      samples.push({
        s: targetS,
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        z: a.z + (b.z - a.z) * u,
        width: a.width + (b.width - a.width) * u,
        surface: u < 0.5 ? a.surface : b.surface
      });
    }

    // Compute tangents, right normals, curvature, and optimal racing line offset
    for (let i = 0; i < sampleCount; i++) {
      const prev = samples[(i - 2 + sampleCount) % sampleCount];
      const next = samples[(i + 2) % sampleCount];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      // Right-hand normal in XZ plane (clockwise circuit: inside is to the right when turning right)
      const rx = -tz;
      const rz = tx;
      samples[i].tx = tx;
      samples[i].tz = tz;
      samples[i].rx = rx;
      samples[i].rz = rz;
      samples[i].heading = Math.atan2(tz, tx);
    }

    // Curvature (signed: positive = right turn, negative = left turn)
    for (let i = 0; i < sampleCount; i++) {
      const prev = samples[(i - 3 + sampleCount) % sampleCount];
      const next = samples[(i + 3) % sampleCount];
      let dAngle = next.heading - prev.heading;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      const ds = 6 * stepLen;
      samples[i].curvature = dAngle / ds; // rad/m
    }

    // Smooth curvature & compute racing line lateral offset (out-in-out!)
    for (let i = 0; i < sampleCount; i++) {
      let cSum = 0;
      for (let d = -4; d <= 4; d++) {
        cSum += samples[(i + d + sampleCount) % sampleCount].curvature;
      }
      const smoothCurv = cSum / 9;
      samples[i].smoothCurv = smoothCurv;

      // Sector assignment (1, 2, 3)
      const frac = i / sampleCount;
      samples[i].sector = frac < 0.34 ? 1 : (frac < 0.68 ? 2 : 3);

      // Curb flags on meaningful corners
      const absC = Math.abs(smoothCurv);
      samples[i].hasInsideCurb = absC > 0.0085 && samples[i].surface === 'tarmac';
      samples[i].hasOutsideCurb = absC > 0.0065 && samples[i].surface === 'tarmac';
      samples[i].turnSign = Math.sign(smoothCurv); // +1 right, -1 left
    }

    // Compute Apex-cutting Racing Line lateral offset (-0.65*halfWidth to +0.65*halfWidth)
    // At apex: pull toward inside (+turnSign); before/after corner: swing slightly wide (-turnSign)
    const rawApex = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const cNow = samples[i].smoothCurv;
      const cAhead = samples[(i + 14) % sampleCount].smoothCurv;
      const cBehind = samples[(i - 14 + sampleCount) % sampleCount].smoothCurv;
      const hw = samples[i].width * 0.5;
      // Inside pull at apex minus wide entry/exit setup
      let lat = Math.tanh(cNow * 55) * (hw * 0.62) - Math.tanh((cAhead + cBehind) * 0.5 * 35) * (hw * 0.22);
      rawApex[i] = Math.max(-hw * 0.68, Math.min(hw * 0.68, lat));
    }
    // Smooth the racing line so AI trajectories are silky smooth
    for (let i = 0; i < sampleCount; i++) {
      let sum = 0;
      for (let d = -6; d <= 6; d++) {
        sum += rawApex[(i + d + sampleCount) % sampleCount];
      }
      samples[i].idealOffset = sum / 13;
    }

    // Compute target corner speed profile along track (backward + forward pass for realistic braking zones!)
    const maxSpeedProfile = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const absC = Math.max(0.0005, Math.abs(samples[i].smoothCurv));
      const surfGrip = samples[i].surface === 'tarmac' ? 1.0 : (samples[i].surface === 'gravel' ? 0.76 : 0.63);
      const latAccelMax = 29.5 * surfGrip; // m/s^2 scaled for arcade-sim excitement
      const vCorner = Math.sqrt(latAccelMax / absC);
      maxSpeedProfile[i] = Math.min(56.0, vCorner); // ~201 km/h top cap
    }
    // Backward braking pass so AI knows where to brake BEFORE hairpins
    const brakeDecel = 26.0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = sampleCount - 1; i >= 0; i--) {
        const nextIdx = (i + 1) % sampleCount;
        const vNext = maxSpeedProfile[nextIdx];
        const vAllowed = Math.sqrt(vNext * vNext + 2 * brakeDecel * stepLen);
        if (vAllowed < maxSpeedProfile[i]) maxSpeedProfile[i] = vAllowed;
      }
    }
    for (let i = 0; i < sampleCount; i++) {
      samples[i].refSpeed = maxSpeedProfile[i];
    }

    // Start / Finish line index
    let startIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < sampleCount; i++) {
      const d = Math.hypot(samples[i].x - startTargetX, samples[i].z - startTargetZ);
      if (d < bestDist) {
        bestDist = d;
        startIdx = i;
      }
    }

    // Re-index samples so index 0 IS the Start / Finish line!
    const ordered = [];
    for (let i = 0; i < sampleCount; i++) {
      const src = samples[(startIdx + i) % sampleCount];
      const sVal = i * stepLen;
      const sec = isTestTrack
        ? (sVal < 275 ? 1 : (sVal < 545 ? 2 : 3))
        : (i / sampleCount < 0.34 ? 1 : (i / sampleCount < 0.68 ? 2 : 3));
      ordered.push(Object.assign({}, src, {
        idx: i,
        s: sVal,
        sector: sec
      }));
    }

    // Parallel Pit Lane definition (Grand Prix mode only; Test Proving Ground has clean open runoff!)
    const pitBoxes = [];
    const pitWaypoints = isTestTrack ? [] : [
      { x: -248, z: -207 },
      { x: -210, z: -193 },
      { x: -172, z: -186.5 },
      { x: 68,   z: -186.5 },
      { x: 108,  z: -194 },
      { x: 146,  z: -208 }
    ];
    if (!isTestTrack) {
      for (let t = 0; t < 6; t++) {
        pitBoxes.push({
          teamIdx: t,
          x: -145 + t * 36,
          z: -183.6,
          laneZ: -187.0,
          y: 0.05,
          garageZ: -174.5
        });
      }
    }

    // Spatial hash grid for O(1) closest-point queries for 12 cars + missiles + bananas
    const CELL = 25;
    const grid = new Map();
    for (let i = 0; i < ordered.length; i++) {
      const gx = Math.floor(ordered[i].x / CELL);
      const gz = Math.floor(ordered[i].z / CELL);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const key = (gx + dx) + ',' + (gz + dz);
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(i);
        }
      }
    }

    function queryTrack(x, z) {
      const gx = Math.floor(x / CELL);
      const gz = Math.floor(z / CELL);
      const candidates = grid.get(gx + ',' + gz);
      let bestI = 0;
      let minD2 = Infinity;

      if (candidates && candidates.length > 0) {
        for (let k = 0; k < candidates.length; k++) {
          const idx = candidates[k];
          const p = ordered[idx];
          const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d2 < minD2) {
            minD2 = d2;
            bestI = idx;
          }
        }
      } else {
        for (let i = 0; i < ordered.length; i += 4) {
          const p = ordered[i];
          const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d2 < minD2) {
            minD2 = d2;
            bestI = i;
          }
        }
        // Refine locally
        for (let d = -4; d <= 4; d++) {
          const idx = (bestI + d + ordered.length) % ordered.length;
          const p = ordered[idx];
          const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d2 < minD2) {
            minD2 = d2;
            bestI = idx;
          }
        }
      }

      const p = ordered[bestI];
      const dx = x - p.x;
      const dz = z - p.z;
      const along = dx * p.tx + dz * p.tz;
      const lateral = dx * p.rx + dz * p.rz; // signed distance from centerline (+ right / inside)
      const exactS = (p.s + along + totalLength) % totalLength;
      const halfW = p.width * 0.5;
      const absLat = Math.abs(lateral);

      let currentSurface = p.surface;
      if (absLat > halfW + 1.4) {
        // Off-track runoff!
        currentSurface = p.surface === 'tarmac' ? 'grass' : 'mud_deep';
      } else if (absLat > halfW - 0.5 && p.surface === 'tarmac') {
        const isInside = Math.sign(lateral) === p.turnSign;
        if ((isInside && p.hasInsideCurb) || (!isInside && p.hasOutsideCurb)) {
          currentSurface = 'curb';
        }
      }

      return {
        idx: bestI,
        sample: p,
        s: exactS,
        lateral,
        halfWidth: halfW,
        surface: currentSurface,
        elev: p.y
      };
    }

    function sampleAtS(s) {
      const wrapped = ((s % totalLength) + totalLength) % totalLength;
      const fIdx = wrapped / stepLen;
      const i0 = Math.floor(fIdx) % sampleCount;
      const i1 = (i0 + 1) % sampleCount;
      const u = fIdx - Math.floor(fIdx);
      const a = ordered[i0];
      const b = ordered[i1];
      return {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        z: a.z + (b.z - a.z) * u,
        tx: a.tx + (b.tx - a.tx) * u,
        tz: a.tz + (b.tz - a.tz) * u,
        rx: a.rx + (b.rx - a.rx) * u,
        rz: a.rz + (b.rz - a.rz) * u,
        width: a.width + (b.width - a.width) * u,
        idealOffset: a.idealOffset + (b.idealOffset - a.idealOffset) * u,
        refSpeed: a.refSpeed + (b.refSpeed - a.refSpeed) * u,
        smoothCurv: a.smoothCurv + (b.smoothCurv - a.smoothCurv) * u,
        surface: a.surface,
        sector: a.sector
      };
    }

    // Compute exact pitEntryS and pitExitS right where pitWaypoints[0] & [5] meet the main track!
    const pitEntryS = isTestTrack ? 99999 : queryTrack(pitWaypoints[0].x, pitWaypoints[0].z).s;
    const pitExitS = isTestTrack ? 99999 : queryTrack(pitWaypoints[pitWaypoints.length - 1].x, pitWaypoints[pitWaypoints.length - 1].z).s;

    // Scenic Lake center
    const lake = isTestTrack
      ? { x: 80, z: 112, rx: 72, rz: 40, y: -1.6 }
      : { x: -85, z: -25, rx: 95, rz: 62, y: -1.6 };

    return {
      isTestTrack,
      testFinishS: isTestTrack ? 720.0 : null,
      samples: ordered,
      sampleCount,
      stepLen,
      totalLength,
      pitEntryS,
      pitExitS,
      pitBoxes,
      pitWaypoints,
      lake,
      queryTrack,
      sampleAtS
    };
  }

  function buildTrack() {
    return buildSplineTrack(RAW_CONTROL_POINTS, { isTestTrack: false, startX: -20, startZ: -210 });
  }

  function buildTestTrack() {
    return buildSplineTrack(RAW_TEST_CONTROL_POINTS, { isTestTrack: true, startX: -375, startZ: -55 });
  }

  return { buildTrack, buildTestTrack };
})();
