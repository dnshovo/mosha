/* ==========================================================================
   Mosha vs Tumi — Adaptive AI Brain & 4-State Mosquito FSM
   Features:
   - Swat position & speed recorder
   - Spatial heatmap learning (avoids player's favorite screen areas)
   - Next-swat zone predictor (cursor velocity + swat cadence + heatmap)
   - Adaptive difficulty (many hits -> smarter; many misses -> careless)
   - 4 States: Sneak, Bite, Dodge, Taunt
   - Context-aware Banglish speech bubbles
   ========================================================================== */

(function (global) {
  'use strict';

  const MG = (global.MoshaGame = global.MoshaGame || {});

  const BANGLISH_LINES = {
    missStreak: [
      'Miss korla bhai!',
      'Choshma lagao mama!',
      'Hawa maro keno?',
      'Eto slow keno bhai?',
      'Andhare til maro naki?'
    ],
    dodge: [
      'Dhorte parba na!',
      'Too slow, mama!',
      'Uff, ektu jonno bachlam!',
      'Ami Matrix mosha!',
      'Ektu jore maro!'
    ],
    bite: [
      'Mmm, O+ blood!',
      'Shuvo ratri, hehe!',
      'Ekta chumu dei!',
      'Dinner is served!',
      'Bishal tasty blood!'
    ],
    fakeDot: [
      'Eta deyal-er dag!',
      'Hahaha, dot marla!',
      'Deyal bhangba naki?',
      'Ami ekhane, oikhane na!'
    ],
    loadShedding: [
      'Current nai, party time!',
      'Andhare dekhba kemne?',
      'DESCO amar bondhu!'
    ],
    bat: [
      'Ai baba, current bat!',
      'Shock lagbe, bhago!',
      'Not the electric bat!'
    ],
    coil: [
      'Dhoya te kashi ashe!',
      'Khuu khuu... matha ghurse!',
      'Coil nibhao bhai!'
    ],
    fan: [
      'Ure gelam re!',
      'Batash komao mama!',
      'Cyclone aslo naki?!'
    ],
    highDiff: [
      'Tumi pro, ami ultra pro!',
      'Brain 200% unlocked!',
      'Tomar sob chaal jani!'
    ],
    lowDiff: [
      'Easy match ajke!',
      'Ghumao bhai, parba na!',
      'Chill mood e asi!'
    ],
    spawn: [
      '3 AM! Ghumate dibo na!',
      'Bzzzz... kemon aso?',
      'Ami abar ashchi!'
    ]
  };

  class PlayerBehaviorAI {
    constructor() {
      this.gridCols = 6;
      this.gridRows = 4;
      this.reset();
    }

    reset() {
      // Spatial heatmap (normalized coordinates mapped to 6x4 cells)
      this.heatmap = new Float32Array(this.gridCols * this.gridRows);
      this.swatHistory = []; // { nx, ny, time, hit }
      this.recentOutcomes = []; // last 12 booleans (true=hit, false=miss)

      // Pointer tracking (normalized 0..1)
      this.pointer = { nx: 0.5, ny: 0.5, active: false };
      this.pointerVel = { vx: 0, vy: 0 };
      this.lastPointerTime = 0;

      // Metrics
      this.swatsPerSec = 0;
      this.avgSwatInterval = 1.2;
      this.totalSwats = 0;
      this.totalHits = 0;
      this.hitStreak = 0;
      this.missStreak = 0;

      // Adaptive difficulty: 0.15 (careless) -> 1.0 (genius)
      this.difficulty = 0.42;

      // Predicted next swat zone (in normalized coordinates + pixel cache)
      this.predicted = {
        nx: 0.5,
        ny: 0.5,
        x: 0,
        y: 0,
        radius: 68,
        confidence: 0.25,
        velX: 0,
        velY: 0
      };

      this.lastLineByCategory = {};
    }

    pickLine(category) {
      const list = BANGLISH_LINES[category] || BANGLISH_LINES.dodge;
      if (list.length === 1) return list[0];
      const prev = this.lastLineByCategory[category];
      let choice = list[Math.floor(Math.random() * list.length)];
      if (choice === prev) {
        choice = list[(list.indexOf(prev) + 1) % list.length];
      }
      this.lastLineByCategory[category] = choice;
      return choice;
    }

    getDifficultyLabel() {
      const d = this.difficulty;
      if (d < 0.3) return 'Careless';
      if (d < 0.52) return 'Normal';
      if (d < 0.74) return 'Smart';
      if (d < 0.88) return 'Genius';
      return 'Einstein Mosha';
    }

    updatePointer(x, y, width, height, nowSec) {
      if (width <= 0 || height <= 0) return;
      const nx = Math.max(0, Math.min(1, x / width));
      const ny = Math.max(0, Math.min(1, y / height));
      const dt = this.lastPointerTime > 0 ? Math.max(0.008, nowSec - this.lastPointerTime) : 0.016;

      if (this.pointer.active && dt < 0.5) {
        const instVx = (nx - this.pointer.nx) / dt;
        const instVy = (ny - this.pointer.ny) / dt;
        // Exponential smoothing for stable prediction vector
        const alpha = 0.35;
        this.pointerVel.vx = this.pointerVel.vx * (1 - alpha) + instVx * alpha;
        this.pointerVel.vy = this.pointerVel.vy * (1 - alpha) + instVy * alpha;
      }

      this.pointer.nx = nx;
      this.pointer.ny = ny;
      this.pointer.active = true;
      this.lastPointerTime = nowSec;
    }

    recordSwat(x, y, width, height, nowSec, hit, hitFakeDot) {
      if (width <= 0 || height <= 0) return;
      const nx = Math.max(0, Math.min(1, x / width));
      const ny = Math.max(0, Math.min(1, y / height));

      this.totalSwats++;
      if (hit) {
        this.totalHits++;
        this.hitStreak++;
        this.missStreak = 0;
      } else {
        this.missStreak++;
        this.hitStreak = 0;
      }

      this.swatHistory.push({ nx, ny, time: nowSec, hit });
      if (this.swatHistory.length > 16) this.swatHistory.shift();

      this.recentOutcomes.push(Boolean(hit));
      if (this.recentOutcomes.length > 12) this.recentOutcomes.shift();

      // Update spatial heatmap (cell + soft splash to neighbors)
      const col = Math.min(this.gridCols - 1, Math.max(0, Math.floor(nx * this.gridCols)));
      const row = Math.min(this.gridRows - 1, Math.max(0, Math.floor(ny * this.gridRows)));
      this._addHeat(col, row, 1.15);
      this._addHeat(col - 1, row, 0.32);
      this._addHeat(col + 1, row, 0.32);
      this._addHeat(col, row - 1, 0.32);
      this._addHeat(col, row + 1, 0.32);

      // Compute swat cadence / speed
      if (this.swatHistory.length >= 2) {
        const recent = this.swatHistory.slice(-6);
        let totalInterval = 0;
        let count = 0;
        for (let i = 1; i < recent.length; i++) {
          const diff = recent[i].time - recent[i - 1].time;
          if (diff > 0.04 && diff < 6.0) {
            totalInterval += diff;
            count++;
          }
        }
        if (count > 0) {
          this.avgSwatInterval = totalInterval / count;
          this.swatsPerSec = Math.min(8, 1 / Math.max(0.12, this.avgSwatInterval));
        }
      }

      // Adaptive difficulty update
      if (hit) {
        const speedBonus = this.swatsPerSec > 1.8 ? 0.025 : 0;
        const streakBonus = Math.min(0.05, this.hitStreak * 0.015);
        this.difficulty = Math.min(1.0, this.difficulty + 0.075 + streakBonus + speedBonus);
      } else {
        const missPenalty = this.missStreak >= 3 ? 0.075 : 0.045;
        const fakeBonus = hitFakeDot ? 0.05 : 0;
        this.difficulty = Math.max(0.15, this.difficulty - missPenalty - fakeBonus);
      }

      // Update pointer immediately for touch devices (where move events may not precede tap)
      this.pointer.nx = nx;
      this.pointer.ny = ny;
      this.pointer.active = true;
      this.lastPointerTime = nowSec;
    }

    _addHeat(col, row, amount) {
      if (col < 0 || col >= this.gridCols || row < 0 || row >= this.gridRows) return;
      const idx = row * this.gridCols + col;
      this.heatmap[idx] = Math.min(6.0, this.heatmap[idx] + amount);
    }

    getCellHeat(nx, ny) {
      const col = Math.min(this.gridCols - 1, Math.max(0, Math.floor(nx * this.gridCols)));
      const row = Math.min(this.gridRows - 1, Math.max(0, Math.floor(ny * this.gridRows)));
      return this.heatmap[row * this.gridCols + col];
    }

    getFavoriteZone() {
      let bestIdx = 0;
      let bestVal = 0;
      for (let i = 0; i < this.heatmap.length; i++) {
        if (this.heatmap[i] > bestVal) {
          bestVal = this.heatmap[i];
          bestIdx = i;
        }
      }
      const col = bestIdx % this.gridCols;
      const row = Math.floor(bestIdx / this.gridCols);
      return {
        col,
        row,
        nx: (col + 0.5) / this.gridCols,
        ny: (row + 0.5) / this.gridRows,
        heat: bestVal
      };
    }

    /**
     * Returns a normalized repulsion vector pushing a mosquito away from
     * the player's learned favorite swat cells.
     */
    getHeatmapAvoidance(nx, ny) {
      let ax = 0;
      let ay = 0;
      for (let r = 0; r < this.gridRows; r++) {
        for (let c = 0; c < this.gridCols; c++) {
          const heat = this.heatmap[r * this.gridCols + c];
          if (heat < 0.45) continue;
          const cx = (c + 0.5) / this.gridCols;
          const cy = (r + 0.5) / this.gridRows;
          const dx = nx - cx;
          const dy = ny - cy;
          const distSq = dx * dx + dy * dy + 0.012;
          if (distSq < 0.16) {
            const force = (heat / 6.0) / distSq * 0.065;
            ax += dx * force;
            ay += dy * force;
          }
        }
      }
      const mag = Math.hypot(ax, ay);
      if (mag > 1) {
        ax /= mag;
        ay /= mag;
      }
      return { x: ax, y: ay };
    }

    getAccuracy() {
      if (this.totalSwats === 0) return 0;
      return Math.round((this.totalHits / this.totalSwats) * 100);
    }

    /**
     * Called each frame to decay heatmap, damp pointer velocity, and compute
     * the predicted next swat zone.
     */
    update(dt, width, height, nowSec, primaryTargetPos) {
      // Gentle heatmap decay so AI adapts if player changes habits
      const decay = Math.exp(-0.042 * dt);
      for (let i = 0; i < this.heatmap.length; i++) {
        this.heatmap[i] *= decay;
      }

      // Damp pointer velocity when pointer stops moving
      const damp = Math.exp(-5.5 * dt);
      this.pointerVel.vx *= damp;
      this.pointerVel.vy *= damp;

      // Compute prediction lead time based on player swat speed & AI difficulty
      const leadTime = (0.14 + this.difficulty * 0.24) * Math.min(1.4, 0.7 + this.swatsPerSec * 0.22);

      // 1. Pointer kinematic extrapolation
      let predNx = this.pointer.nx + this.pointerVel.vx * leadTime;
      let predNy = this.pointer.ny + this.pointerVel.vy * leadTime;

      // 2. Recent swat jump vector (great for mobile taps or fast flicks)
      if (this.swatHistory.length >= 2) {
        const last = this.swatHistory[this.swatHistory.length - 1];
        const prev = this.swatHistory[this.swatHistory.length - 2];
        const age = nowSec - last.time;
        if (age < 1.8) {
          const swatDt = Math.max(0.12, last.time - prev.time);
          const svx = (last.nx - prev.nx) / swatDt;
          const svy = (last.ny - prev.ny) / swatDt;
          const weight = Math.max(0, 0.35 * (1 - age / 1.8));
          predNx = predNx * (1 - weight) + (last.nx + svx * 0.16) * weight;
          predNy = predNy * (1 - weight) + (last.ny + svy * 0.16) * weight;
        }
      }

      // 3. Pull slightly toward learned favorite zone when pointer is idle
      const fav = this.getFavoriteZone();
      const idleSec = nowSec - this.lastPointerTime;
      if (fav.heat > 0.8 && idleSec > 0.45) {
        const favWeight = Math.min(0.45, (fav.heat / 6.0) * 0.38);
        predNx = predNx * (1 - favWeight) + fav.nx * favWeight;
        predNy = predNy * (1 - favWeight) + fav.ny * favWeight;
      }

      // 4. Smart anticipation: if pointer is moving toward the mosquito, lock slightly ahead of mosquito
      if (primaryTargetPos && width > 0 && height > 0) {
        const mx = primaryTargetPos.x / width;
        const my = primaryTargetPos.y / height;
        const toMx = mx - this.pointer.nx;
        const toMy = my - this.pointer.ny;
        const dot = toMx * this.pointerVel.vx + toMy * this.pointerVel.vy;
        if (dot > 0.02) {
          const lockWeight = 0.15 + this.difficulty * 0.25;
          predNx = predNx * (1 - lockWeight) + mx * lockWeight;
          predNy = predNy * (1 - lockWeight) + my * lockWeight;
        }
      }

      predNx = Math.max(0.05, Math.min(0.95, predNx));
      predNy = Math.max(0.05, Math.min(0.95, predNy));

      const baseScale = Math.min(width, height);
      // Higher difficulty = tighter, more confident predicted danger zone
      const predRadius = Math.max(46, Math.min(105, baseScale * (0.145 - this.difficulty * 0.03)));

      this.predicted.nx = predNx;
      this.predicted.ny = predNy;
      this.predicted.x = predNx * width;
      this.predicted.y = predNy * height;
      this.predicted.radius = predRadius;
      this.predicted.confidence = Math.min(0.98, 0.25 + this.difficulty * 0.65 + Math.min(0.1, this.swatsPerSec * 0.03));
      this.predicted.velX = this.pointerVel.vx * width;
      this.predicted.velY = this.pointerVel.vy * height;
    }
  }

  /* ========================================================================
     Mosquito Entity with 4-State FSM: Sneak, Bite, Dodge, Taunt
     ======================================================================== */
  class MosquitoEntity {
    constructor(id, x, y, isBoss) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.vx = (Math.random() - 0.5) * 120;
      this.vy = (Math.random() - 0.5) * 120;
      this.isBoss = Boolean(isBoss);
      this.radius = isBoss ? 22 : 18;

      this.state = 'Sneak'; // 'Sneak' | 'Bite' | 'Dodge' | 'Taunt'
      this.stateTimer = 0;
      this.dodgeCooldown = 0.6;
      this.biteTickTimer = 0;
      this.biteDuration = 0;

      // Erratic flight & animation
      this.wingPhase = Math.random() * Math.PI * 2;
      this.noiseSeed = Math.random() * 100;
      this.facing = 1; // 1 right, -1 left
      this.dodgeTrail = [];

      // Speech bubble
      this.speech = '';
      this.speechTimer = 0;

      // Debug vectors for 'V' overlay
      this.debugTarget = { x: x, y: y };
      this.debugAvoid = { x: 0, y: 0 };

      this.alive = true;
    }

    say(text, duration) {
      this.speech = text;
      this.speechTimer = duration || 2.1;
    }

    enterState(newState, ai, sound, speechCategory) {
      this.state = newState;
      this.stateTimer = 0;

      if (newState === 'Dodge') {
        this.dodgeCooldown = Math.max(0.55, 1.55 - ai.difficulty * 0.85);
        if (sound) sound.playDodge();
        if (speechCategory && Math.random() < 0.72) {
          this.say(ai.pickLine(speechCategory), 1.7);
        }
      } else if (newState === 'Taunt') {
        if (sound) sound.playTaunt();
        this.say(ai.pickLine(speechCategory || 'dodge'), 2.1);
      } else if (newState === 'Bite') {
        this.biteTickTimer = 0.25;
        this.biteDuration = 0;
        if (Math.random() < 0.65) {
          this.say(ai.pickLine('bite'), 1.9);
        }
      }
    }

    triggerDodgeFrom(px, py, width, height, ai, sound, speechCategory) {
      const dx = this.x - px;
      const dy = this.y - py;
      const dist = Math.hypot(dx, dy) || 1;

      // Escape perpendicular + away, preferring low-heat & inward from walls
      const baseAngle = Math.atan2(dy, dx);
      let bestAngle = baseAngle;
      let bestScore = -Infinity;

      const candidates = [0, 0.55, -0.55, 1.05, -1.05, Math.PI * 0.5, -Math.PI * 0.5];
      for (let i = 0; i < candidates.length; i++) {
        const ang = baseAngle + candidates[i];
        const testX = this.x + Math.cos(ang) * 120;
        const testY = this.y + Math.sin(ang) * 120;
        let score = 0;
        // Prefer staying inside safe margins
        if (testX > 50 && testX < width - 50 && testY > 55 && testY < height - 55) {
          score += 2.0;
        }
        // Prefer lower-heat cells
        const nx = Math.max(0, Math.min(1, testX / Math.max(1, width)));
        const ny = Math.max(0, Math.min(1, testY / Math.max(1, height)));
        score -= ai.getCellHeat(nx, ny) * 0.55;
        // Slight randomness so player can't trivially corner it
        score += Math.random() * 0.45;
        if (score > bestScore) {
          bestScore = score;
          bestAngle = ang;
        }
      }

      const burstSpeed = (340 + ai.difficulty * 220) * (this.isBoss ? 1.08 : 0.96);
      this.vx = Math.cos(bestAngle) * burstSpeed;
      this.vy = Math.sin(bestAngle) * burstSpeed;

      this.enterState('Dodge', ai, sound, speechCategory);
    }

    update(dt, ctx) {
      const {
        width,
        height,
        pillowZone,
        ai,
        sound,
        powerups,
        isLoadShedding,
        onBite
      } = ctx;

      this.stateTimer += dt;
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
      this.wingPhase += dt * (powerups.coil.active ? 22 : 52);
      if (this.speechTimer > 0) {
        this.speechTimer = Math.max(0, this.speechTimer - dt);
        if (this.speechTimer === 0) this.speech = '';
      }

      // Record short motion trail during Dodge
      if (this.state === 'Dodge') {
        this.dodgeTrail.push({ x: this.x, y: this.y, life: 0.22 });
      }
      for (let i = this.dodgeTrail.length - 1; i >= 0; i--) {
        this.dodgeTrail[i].life -= dt;
        if (this.dodgeTrail[i].life <= 0) this.dodgeTrail.splice(i, 1);
      }

      const speedMult = powerups.coil.active ? 0.42 : 1.0;
      const diff = ai.difficulty;
      const pred = ai.predicted;

      const distToPred = Math.hypot(this.x - pred.x, this.y - pred.y);
      const dangerRadius = pred.radius + (powerups.bat.active ? 32 : 14);
      const distToPillow = Math.hypot(this.x - pillowZone.x, this.y - pillowZone.y);

      // Compute heatmap avoidance vector
      const nx = Math.max(0, Math.min(1, this.x / Math.max(1, width)));
      const ny = Math.max(0, Math.min(1, this.y / Math.max(1, height)));
      const heatAvoid = ai.getHeatmapAvoidance(nx, ny);
      this.debugAvoid.x = heatAvoid.x * 120;
      this.debugAvoid.y = heatAvoid.y * 120;

      // Proactive AI Dodge check (scaled by adaptive difficulty!)
      const canProactiveDodge =
        this.dodgeCooldown <= 0 &&
        this.state !== 'Dodge' &&
        !powerups.coil.active;

      if (canProactiveDodge && distToPred < dangerRadius) {
        // Careless AI (low difficulty) often fails to react in time; smart AI dodges crisply
        const reactChancePerSec = 0.65 + Math.pow(diff, 1.35) * 7.5;
        const biteGreedFactor = this.state === 'Bite' ? (0.35 + diff * 0.65) : 1.0;
        const loadSheddingChill = isLoadShedding ? 0.75 : 1.0;
        if (Math.random() < reactChancePerSec * biteGreedFactor * loadSheddingChill * dt) {
          this.triggerDodgeFrom(pred.x, pred.y, width, height, ai, sound, 'dodge');
        }
      }

      // ---------------- FSM STATE BEHAVIOR ----------------
      let steerX = 0;
      let steerY = 0;

      if (this.state === 'Sneak') {
        // Aim for an offset spot on the sleeper's pillow
        const angle = this.noiseSeed + this.stateTimer * 1.1;
        const targetX = pillowZone.x + Math.cos(angle) * (pillowZone.rx * 0.55);
        const targetY = pillowZone.y + Math.sin(angle) * (pillowZone.ry * 0.45);
        this.debugTarget.x = targetX;
        this.debugTarget.y = targetY;

        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.hypot(dx, dy) || 1;

        const sneakSpeed = (125 + diff * 110) * speedMult;
        steerX = (dx / dist) * sneakSpeed;
        steerY = (dy / dist) * sneakSpeed;

        // Erratic zigzag weave
        const weave = Math.sin(this.stateTimer * 6.5 + this.noiseSeed) * (65 + diff * 35);
        steerX += (-dy / dist) * weave;
        steerY += (dx / dist) * weave;

        // Steer around player's learned favorite areas
        const heatWeight = (90 + diff * 210) * speedMult;
        steerX += heatAvoid.x * heatWeight;
        steerY += heatAvoid.y * heatWeight;

        // Softly skirt predicted swat zone if smart
        if (distToPred < dangerRadius * 1.45 && diff > 0.35) {
          const awayX = (this.x - pred.x) / (distToPred || 1);
          const awayY = (this.y - pred.y) / (distToPred || 1);
          steerX += awayX * (95 * diff);
          steerY += awayY * (95 * diff);
        }

        // Transition to Bite when close to pillow
        if (distToPillow < pillowZone.rx * 0.72 && !powerups.fan.active) {
          this.enterState('Bite', ai, sound);
        }
      } else if (this.state === 'Bite') {
        // Hover/land right over the sleeper on the pillow
        const jitterX = Math.sin(this.stateTimer * 16 + this.noiseSeed) * 8;
        const jitterY = Math.cos(this.stateTimer * 13 + this.noiseSeed) * 6;
        const targetX = pillowZone.x + jitterX;
        const targetY = pillowZone.y + jitterY;
        this.debugTarget.x = targetX;
        this.debugTarget.y = targetY;

        steerX = (targetX - this.x) * 4.5;
        steerY = (targetY - this.y) * 4.5;

        this.biteDuration += dt;
        this.biteTickTimer -= dt;
        if (this.biteTickTimer <= 0) {
          this.biteTickTimer = powerups.coil.active ? 1.25 : 0.72;
          if (onBite) onBite(this);
        }

        // Smart mosquito leaves earlier to stay safe; careless one gets greedy
        const maxBiteTime = Math.max(1.2, 3.1 - diff * 1.5);
        if (this.biteDuration >= maxBiteTime) {
          if (Math.random() < 0.55) {
            this.triggerDodgeFrom(pillowZone.x, pillowZone.y, width, height, ai, sound);
          } else {
            this.enterState('Sneak', ai, sound);
          }
        }
      } else if (this.state === 'Dodge') {
        // Maintain fast evasive burst with gentle drag
        this.debugTarget.x = this.x + this.vx * 0.3;
        this.debugTarget.y = this.y + this.vy * 0.3;

        const drag = Math.exp(-1.9 * dt);
        this.vx *= drag;
        this.vy *= drag;
        steerX = this.vx;
        steerY = this.vy;

        if (this.stateTimer > 0.52) {
          // After dodging, often taunt the player!
          const tauntChance = ai.missStreak >= 2 ? 0.85 : 0.45;
          if (Math.random() < tauntChance) {
            this.enterState('Taunt', ai, sound, ai.missStreak >= 2 ? 'missStreak' : 'dodge');
          } else {
            this.enterState('Sneak', ai, sound);
          }
        }
      } else if (this.state === 'Taunt') {
        // Hover smugly in the upper-mid room away from predicted zone
        const safeX = width * (0.22 + 0.56 * ((Math.sin(this.noiseSeed) + 1) * 0.5));
        const safeY = height * (0.18 + 0.24 * ((Math.cos(this.noiseSeed) + 1) * 0.5));
        this.debugTarget.x = safeX;
        this.debugTarget.y = safeY;

        const bobX = Math.sin(this.stateTimer * 5.2) * 48;
        const bobY = Math.cos(this.stateTimer * 7.5) * 18;
        steerX = (safeX + bobX - this.x) * 2.2;
        steerY = (safeY + bobY - this.y) * 2.2;

        // Careless mosquito taunts longer; smart mosquito gets back to business faster
        const tauntDur = 1.45 + (1 - diff) * 1.1;
        if (this.stateTimer > tauntDur) {
          this.enterState('Sneak', ai, sound);
        }
      }

      // Ceiling Fan power-up: strong wind blows mosquitoes away from the pillow!
      if (powerups.fan.active) {
        const awayX = this.x - pillowZone.x;
        const awayY = this.y - pillowZone.y;
        const d = Math.hypot(awayX, awayY) || 1;
        // Blow upward & sideways toward top corners
        steerX += (awayX / d) * 340 + Math.sin(this.stateTimer * 9 + this.noiseSeed) * 180;
        steerY += -310 + (awayY / d) * 160;
        if (this.state === 'Bite') {
          this.enterState('Sneak', ai, sound);
        }
      }

      // Smooth velocity blending
      if (this.state !== 'Dodge') {
        const blend = Math.min(1, dt * 6.5);
        this.vx += (steerX - this.vx) * blend;
        this.vy += (steerY - this.vy) * blend;
      }

      // Apply coil slow-down to velocity as well
      const moveFactor = powerups.coil.active ? 0.52 : 1.0;
      this.x += this.vx * dt * moveFactor;
      this.y += this.vy * dt * moveFactor;

      // Soft wall bounce inside playfield
      const pad = 28;
      if (this.x < pad) {
        this.x = pad;
        this.vx = Math.abs(this.vx) * 0.8 + 40;
      } else if (this.x > width - pad) {
        this.x = width - pad;
        this.vx = -Math.abs(this.vx) * 0.8 - 40;
      }
      if (this.y < pad + 10) {
        this.y = pad + 10;
        this.vy = Math.abs(this.vy) * 0.8 + 40;
      } else if (this.y > height - pad) {
        this.y = height - pad;
        this.vy = -Math.abs(this.vy) * 0.8 - 40;
      }

      if (Math.abs(this.vx) > 12) {
        this.facing = this.vx >= 0 ? 1 : -1;
      }
    }
  }

  MG.PlayerBehaviorAI = PlayerBehaviorAI;
  MG.MosquitoEntity = MosquitoEntity;
})(window);
