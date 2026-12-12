/* ==========================================================================
   Mosha vs Tumi — Main Game Controller
   Manages: Game loop, scoring & combos, Sleep Meter, power-ups with
   cooldowns, funny events (Load-shedding, Fake Wall Dot), screens, and
   localStorage high score.
   ========================================================================== */

(function (global) {
  'use strict';

  const MG = (global.MoshaGame = global.MoshaGame || {});
  const HIGHSCORE_KEY = 'mosha_vs_tumi_highscore_v1';

  const SLEEPER_REACTIONS = [
    'Uff! Kamor dilo!',
    'Ghumate de bhai!',
    'Ouch! Mosha!',
    'Aar parbo na!',
    'Koi amar chappal?!'
  ];

  const GAMEOVER_ROASTS = [
    '"Mosha jitse, tumi harla bhai!"',
    '"3 AM theke 6 AM — ghum puro shesh!"',
    '"Mosha bolse: Thanks for the O+ buffet!"',
    '"Next time electric bat niye ghumaiyo!"',
    '"AI Mosha 1 — Tumi 0. Rematch naki?"'
  ];

  class MoshaVsTumiGame {
    constructor() {
      // DOM elements
      this.canvas = document.getElementById('game-canvas');
      this.stageWrap = document.getElementById('stage-wrap');
      this.scoreEl = document.getElementById('score-val');
      this.highScoreEl = document.getElementById('highscore-val');
      this.startHighScoreEl = document.getElementById('start-highscore');
      this.comboBadgeEl = document.getElementById('combo-badge');
      this.sleepPctEl = document.getElementById('sleep-pct');
      this.sleepFillEl = document.getElementById('sleep-bar-fill');
      this.eventBannerEl = document.getElementById('event-banner');

      this.screenStart = document.getElementById('screen-start');
      this.screenPause = document.getElementById('screen-pause');
      this.screenGameOver = document.getElementById('screen-gameover');

      this.btnStart = document.getElementById('btn-start');
      this.btnResume = document.getElementById('btn-resume');
      this.btnRestartPause = document.getElementById('btn-restart-pause');
      this.btnRestart = document.getElementById('btn-restart');
      this.btnPause = document.getElementById('btn-pause');
      this.btnMute = document.getElementById('btn-mute');
      this.muteIconEl = document.getElementById('mute-icon');
      this.btnDebug = document.getElementById('btn-debug');

      this.finalScoreEl = document.getElementById('final-score');
      this.finalHighScoreEl = document.getElementById('final-highscore');
      this.finalKillsEl = document.getElementById('final-kills');
      this.finalComboEl = document.getElementById('final-combo');
      this.gameOverRoastEl = document.getElementById('gameover-roast');
      this.newRecordEl = document.getElementById('new-record-tag');

      this.puButtons = {
        bat: {
          btn: document.getElementById('pu-bat'),
          status: document.getElementById('pu-bat-status'),
          cdFill: document.getElementById('pu-bat-cd')
        },
        coil: {
          btn: document.getElementById('pu-coil'),
          status: document.getElementById('pu-coil-status'),
          cdFill: document.getElementById('pu-coil-cd')
        },
        fan: {
          btn: document.getElementById('pu-fan'),
          status: document.getElementById('pu-fan-status'),
          cdFill: document.getElementById('pu-fan-cd')
        }
      };

      // Subsystems
      this.sound = new MG.SoundEngine();
      this.ai = new MG.PlayerBehaviorAI();
      this.renderer = new MG.GameRenderer(this.canvas);

      // Core state
      this.width = 800;
      this.height = 500;
      this.pillowZone = { x: 400, y: 410, rx: 110, ry: 46 };
      this.slipperHitRadius = 36;
      this.batHitRadius = 68;

      this.highScore = this._loadHighScore();
      this.running = false;
      this.paused = false;
      this.chatOpen = false;
      this.wasPausedBeforeChat = false;
      this.gameOver = false;
      this.showDebug = false;

      this.time = 0;
      this.elapsedSec = 0;
      this.lastFrameTime = 0;
      this.nextMosquitoId = 1;

      this.pointer = { x: 400, y: 250, visible: false, hasInteracted: false };
      this.bannerTimer = 0;

      this._resetRunState();
      this._bindEvents();
      this._handleResize();
      this._syncHighScoreUI();
      this._updateHUD();

      // In-game Mosha Guru AI chat controller
      this.chat = MG.MoshaChatController ? new MG.MoshaChatController(this) : null;

      // Start render loop (draws animated 3 AM bedroom even behind Start screen)
      this.lastFrameTime = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _resetRunState() {
      this.ai.reset();

      this.score = 0;
      this.kills = 0;
      this.combo = 0;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.sleepMeter = 100;
      this.elapsedSec = 0;
      this.isNewRecord = false;

      this.sleeper = {
        hurtTimer: 0,
        reactionText: ''
      };

      this.mosquitoes = [];
      this.respawnTimer = 0.2;
      this.extraSpawnTimer = 5.0;

      this.splats = [];
      this.particles = [];
      this.smokeParticles = [];
      this.swatEffects = [];
      this.floatingTexts = [];

      this.shakeTimer = 0;
      this.shakeDuration = 0.2;
      this.shakeIntensity = 0;

      // Power-ups (duration & cooldown in seconds)
      this.powerups = {
        bat: { active: false, timeLeft: 0, duration: 6.0, cooldown: 0, maxCooldown: 14.0 },
        coil: { active: false, timeLeft: 0, duration: 7.0, cooldown: 0, maxCooldown: 16.0 },
        fan: { active: false, timeLeft: 0, duration: 5.0, cooldown: 0, maxCooldown: 15.0 }
      };

      // Funny Event 1: Load-Shedding
      this.loadShedding = {
        active: false,
        timeLeft: 0,
        nextTrigger: 20 + Math.random() * 8
      };

      // Funny Event 2: Fake Mosquito (Wall Dot)
      this.fakeDot = null;
      this.nextFakeDotTimer = 11 + Math.random() * 7;

      this.coilSmokeAccum = 0;
      this.prevDiffTier = this.ai.getDifficultyLabel();
      this.telemetryTimer = 0;
      this._hideBanner();
    }

    _loadHighScore() {
      try {
        const raw = global.localStorage.getItem(HIGHSCORE_KEY);
        const parsed = parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch (_) {
        return 0;
      }
    }

    _saveHighScore(val) {
      try {
        global.localStorage.setItem(HIGHSCORE_KEY, String(val));
      } catch (_) {
        // Ignore storage restrictions
      }
    }

    _syncHighScoreUI() {
      this.highScoreEl.textContent = String(this.highScore);
      this.startHighScoreEl.textContent = String(this.highScore);
    }

    _bindEvents() {
      global.addEventListener('resize', () => this._handleResize());

      // Start / Pause / Restart buttons
      this.btnStart.addEventListener('click', () => this.startGame());
      this.btnResume.addEventListener('click', () => this.setPaused(false));
      this.btnRestartPause.addEventListener('click', () => this.startGame());
      this.btnRestart.addEventListener('click', () => this.startGame());
      this.btnPause.addEventListener('click', () => {
        if (this.running && !this.gameOver) {
          this.setPaused(!this.paused);
        }
      });

      this.btnMute.addEventListener('click', () => {
        this.sound.init();
        const muted = this.sound.toggleMute();
        this.muteIconEl.textContent = muted ? '🔇' : '🔊';
      });

      this.btnDebug.addEventListener('click', () => this.toggleDebug());

      // Power-up buttons
      ['bat', 'coil', 'fan'].forEach((key) => {
        this.puButtons[key].btn.addEventListener('click', () => {
          this.activatePowerup(key);
        });
      });

      // Unified pointer input (works seamlessly for Mouse & Touch)
      this.canvas.addEventListener('pointermove', (e) => {
        const pos = this._getCanvasCoords(e);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        this.pointer.hasInteracted = true;
        this.pointer.visible = e.pointerType !== 'touch';
        if (this.running && !this.paused) {
          this.ai.updatePointer(pos.x, pos.y, this.width, this.height, this.time);
        }
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.pointer.visible = false;
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const pos = this._getCanvasCoords(e);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        this.pointer.hasInteracted = true;
        this.pointer.visible = e.pointerType !== 'touch';
        if (this.running && !this.paused && !this.gameOver) {
          this._handleSwat(pos.x, pos.y);
        }
      });

      // Keyboard controls (ignored while typing in chat or while chat panel is open)
      global.addEventListener('keydown', (e) => {
        const target = e.target;
        const isTyping =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable);

        if (this.chatOpen) {
          if (e.key === 'Escape' && this.chat) {
            this.chat.close();
          }
          return;
        }
        if (isTyping) return;

        const k = e.key.toLowerCase();
        if (k === 'v') {
          this.toggleDebug();
        } else if (k === 'p' || k === 'escape') {
          if (this.running && !this.gameOver) {
            this.setPaused(!this.paused);
          }
        } else if (k === 'm') {
          this.sound.init();
          const muted = this.sound.toggleMute();
          this.muteIconEl.textContent = muted ? '🔇' : '🔊';
        } else if (k === '1') {
          this.activatePowerup('bat');
        } else if (k === '2') {
          this.activatePowerup('coil');
        } else if (k === '3') {
          this.activatePowerup('fan');
        }
      });
    }

    _getCanvasCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    _handleResize() {
      const rect = this.stageWrap.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));
      const dpr = Math.min(2, global.devicePixelRatio || 1);

      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Update pillow geometry proportionally
      const rx = Math.min(115, Math.max(66, w * 0.16));
      const ry = Math.min(48, Math.max(32, h * 0.095));
      this.pillowZone = {
        x: w * 0.5,
        y: h - Math.min(86, Math.max(58, h * 0.16)),
        rx,
        ry
      };

      // Responsive hit radii (slightly forgiving on compact touchscreens)
      const minDim = Math.min(w, h);
      this.slipperHitRadius = Math.max(34, Math.min(44, minDim * 0.082));
      this.batHitRadius = Math.max(64, Math.min(84, minDim * 0.15));
    }

    toggleDebug() {
      this.showDebug = !this.showDebug;
      this.btnDebug.classList.toggle('active', this.showDebug);
    }

    startGame() {
      this.sound.init();
      this._resetRunState();
      this.running = true;
      this.paused = false;
      this.gameOver = false;

      this.screenStart.classList.add('hidden');
      this.screenPause.classList.add('hidden');
      this.screenGameOver.classList.add('hidden');

      // Spawn the main smart mosquito right away
      this._spawnMosquito(true, 'spawn');
      this._updateHUD();
    }

    setPaused(paused) {
      this.paused = Boolean(paused);
      this.screenPause.classList.toggle('hidden', !this.paused);
      if (this.paused) {
        this.sound.updateBuzz(0, false, false);
      }
    }

    onChatOpen() {
      this.chatOpen = true;
      this.wasPausedBeforeChat = this.paused;
      if (this.running && !this.gameOver) {
        this.paused = true;
        this.sound.updateBuzz(0, false, false);
      }
    }

    onChatClose() {
      this.chatOpen = false;
      if (this.running && !this.gameOver && !this.wasPausedBeforeChat) {
        this.paused = false;
      }
    }

    getLiveContext() {
      const primary = this.mosquitoes.length > 0 ? this.mosquitoes[0] : null;
      return {
        score: Math.round(this.score),
        highScore: Math.round(this.highScore),
        level: this._getCurrentLevel(),
        difficultyLabel: this.ai.getDifficultyLabel(),
        difficultyPct: Math.round(this.ai.difficulty * 100),
        sleepMeter: Math.round(this.sleepMeter),
        mosquitoState: primary ? primary.state : (this.gameOver ? 'Victory' : 'Respawning'),
        combo: this.combo,
        kills: this.kills,
        loadShedding: Boolean(this.loadShedding.active),
        running: Boolean(this.running),
        paused: Boolean(this.paused),
        gameOver: Boolean(this.gameOver)
      };
    }

    triggerGameOver() {
      this.running = false;
      this.paused = false;
      this.gameOver = true;
      this.sound.updateBuzz(0, false, false);
      this.sound.playGameOver();

      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.isNewRecord = true;
        this._saveHighScore(this.highScore);
        this._syncHighScoreUI();
      }

      this.finalScoreEl.textContent = String(this.score);
      this.finalHighScoreEl.textContent = String(this.highScore);
      this.finalKillsEl.textContent = String(this.kills);
      this.finalComboEl.textContent = 'x' + this.maxCombo;
      this.gameOverRoastEl.textContent =
        GAMEOVER_ROASTS[Math.floor(Math.random() * GAMEOVER_ROASTS.length)];
      this.newRecordEl.classList.toggle('hidden', !this.isNewRecord);

      this.screenGameOver.classList.remove('hidden');
    }

    activatePowerup(type) {
      if (!this.running || this.paused || this.gameOver) return;
      const pu = this.powerups[type];
      if (!pu || pu.active || pu.cooldown > 0) return;

      this.sound.init();
      pu.active = true;
      pu.timeLeft = pu.duration;
      pu.cooldown = pu.maxCooldown;
      this.sound.playPowerup(type);

      if (type === 'bat') {
        this._showBanner('⚡ ELECTRIC BAT ACTIVE! Bigger zap zone!', 2.4);
      } else if (type === 'coil') {
        this._showBanner('🌀 MOSHA COIL LIT! Mosquitoes slowed down!', 2.4);
      } else if (type === 'fan') {
        this._showBanner('💨 CEILING FAN MAX! Blowing mosquitoes away!', 2.4);
      }

      // Mosquito reacts in Banglish to the power-up!
      if (this.mosquitoes.length > 0) {
        this.mosquitoes[0].say(this.ai.pickLine(type), 2.1);
      }
    }

    _spawnMosquito(isBoss, speechCategory) {
      // Pick a spawn position near top/sides, avoiding the player's hottest zone if smart
      let bestX = this.width * (0.15 + Math.random() * 0.7);
      let bestY = this.height * (0.12 + Math.random() * 0.25);
      let lowestHeat = Infinity;

      for (let attempt = 0; attempt < 5; attempt++) {
        const cx = this.width * (0.1 + Math.random() * 0.8);
        const cy = this.height * (0.1 + Math.random() * 0.3);
        const heat = this.ai.getCellHeat(cx / this.width, cy / this.height);
        if (heat < lowestHeat) {
          lowestHeat = heat;
          bestX = cx;
          bestY = cy;
        }
      }

      const m = new MG.MosquitoEntity(this.nextMosquitoId++, bestX, bestY, isBoss);
      if (speechCategory) {
        m.say(this.ai.pickLine(speechCategory), 2.2);
      }
      this.mosquitoes.push(m);
      return m;
    }

    _spawnFakeDot() {
      // Place on the upper/mid wall away from the pillow
      const x = this.width * (0.15 + Math.random() * 0.7);
      const y = this.height * (0.16 + Math.random() * 0.38);
      this.fakeDot = {
        x,
        y,
        life: 11.5,
        revealed: false,
        revealTimer: 0
      };
    }

    _handleSwat(x, y) {
      this.sound.init();
      const isElectric = this.powerups.bat.active;
      const hitRadius = isElectric ? this.batHitRadius : this.slipperHitRadius;

      this.sound.playSwat(isElectric);
      this.swatEffects.push({
        x,
        y,
        radius: hitRadius,
        isElectric,
        life: 0.26,
        duration: 0.26
      });

      // Check hits against all mosquitoes
      let hitsThisSwat = 0;
      for (let i = this.mosquitoes.length - 1; i >= 0; i--) {
        const m = this.mosquitoes[i];
        const dist = Math.hypot(m.x - x, m.y - y);
        if (dist <= hitRadius + m.radius * 0.78) {
          hitsThisSwat++;
          this._killMosquito(i, isElectric);
        }
      }

      // Check if player swatted the Fake Mosquito (Wall Dot)!
      let hitFakeDot = false;
      if (hitsThisSwat === 0 && this.fakeDot && !this.fakeDot.revealed) {
        const dDot = Math.hypot(this.fakeDot.x - x, this.fakeDot.y - y);
        if (dDot <= hitRadius + 10) {
          hitFakeDot = true;
          this.fakeDot.revealed = true;
          this.fakeDot.revealTimer = 2.0;
          this.combo = 0;
          this.comboTimer = 0;
          this.sound.playFakeDot();
          this._showBanner('🤣 FAKE MOSHA! Eta toh deyal-er dag!', 2.4);
          this._spawnFloatingText(x, y - 16, 'FAKE DOT!', '#ffd166', 17);

          // Nearest real mosquito immediately taunts!
          if (this.mosquitoes.length > 0) {
            this.mosquitoes[0].enterState('Taunt', this.ai, this.sound, 'fakeDot');
          }
        }
      }

      // Record swat into AI brain (updates heatmap, swat speed, and adaptive difficulty)
      this.ai.recordSwat(x, y, this.width, this.height, this.time, hitsThisSwat > 0, hitFakeDot);

      if (hitsThisSwat === 0) {
        // Missed! Reset combo
        this.combo = 0;
        this.comboTimer = 0;

        if (!hitFakeDot) {
          this._spawnFloatingText(x, y - 12, 'MISS!', '#a6b1e1', 14);
          // Any mosquito nearby dodges or taunts!
          for (let i = 0; i < this.mosquitoes.length; i++) {
            const m = this.mosquitoes[i];
            const dist = Math.hypot(m.x - x, m.y - y);
            if (dist < hitRadius * 2.6 && m.state !== 'Dodge') {
              m.triggerDodgeFrom(
                x,
                y,
                this.width,
                this.height,
                this.ai,
                this.sound,
                this.ai.missStreak >= 2 ? 'missStreak' : 'dodge'
              );
            } else if (this.ai.missStreak >= 2 && i === 0 && m.speechTimer <= 0) {
              m.enterState('Taunt', this.ai, this.sound, 'missStreak');
            }
          }
        }
      } else {
        // Check if adaptive difficulty jumped up to announce it humorously
        const newTier = this.ai.getDifficultyLabel();
        if (newTier !== this.prevDiffTier && (newTier === 'Genius' || newTier === 'Einstein Mosha')) {
          this._showBanner('🧠 AI EVOLVED: ' + newTier.toUpperCase() + '!', 2.2);
        }
        this.prevDiffTier = newTier;
      }

      this._updateHUD();
    }

    _killMosquito(index, isElectric) {
      const m = this.mosquitoes[index];
      this.mosquitoes.splice(index, 1);

      this.kills++;
      if (this.comboTimer > 0) {
        this.combo++;
      } else {
        this.combo = 1;
      }
      this.comboTimer = 2.2;
      if (this.combo > this.maxCombo) {
        this.maxCombo = this.combo;
      }

      // +10 base, multiplied by combo!
      const gained = 10 * this.combo;
      this.score += gained;

      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.isNewRecord = true;
        this._saveHighScore(this.highScore);
        this._syncHighScoreUI();
      }

      this.sound.playSplat(this.combo);
      this._triggerShake(isElectric ? 9 : 6, 0.22);

      // Cartoon splat decal
      const blobs = [{ dx: 0, dy: 0, r: 12 }];
      for (let b = 0; b < 6; b++) {
        const ang = (b * Math.PI * 2) / 6 + Math.random() * 0.5;
        const dist = 9 + Math.random() * 11;
        blobs.push({
          dx: Math.cos(ang) * dist,
          dy: Math.sin(ang) * dist,
          r: 3.5 + Math.random() * 4.5
        });
      }
      this.splats.push({
        x: m.x,
        y: m.y,
        blobs,
        isElectric,
        life: 6.0
      });
      if (this.splats.length > 10) this.splats.shift();

      // Burst particles
      const pCount = isElectric ? 18 : 13;
      for (let p = 0; p < pCount; p++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 190;
        this.particles.push({
          x: m.x,
          y: m.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 3 + Math.random() * 4,
          color: isElectric
            ? (p % 2 === 0 ? '#7ae5ff' : '#ffd166')
            : (p % 2 === 0 ? '#ff4d6d' : '#ffd166'),
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7
        });
      }

      // Floating comic text
      const label =
        this.combo >= 2
          ? '+' + gained + ' COMBO x' + this.combo + '!'
          : (isElectric ? 'ZAP! +10' : 'THWACK! +10');
      this._spawnFloatingText(m.x, m.y - 14, label, this.combo >= 2 ? '#ffd166' : '#52e5a5', this.combo >= 2 ? 20 : 17);

      // Schedule quick respawn if no mosquitoes left
      if (this.mosquitoes.length === 0) {
        this.respawnTimer = 0.55;
      }
    }

    _handleMosquitoBite(mosquito) {
      const damage = mosquito.isBoss ? 7.5 : 5.5;
      this.sleepMeter = Math.max(0, this.sleepMeter - damage);
      this.sleeper.hurtTimer = 0.95;
      this.sleeper.reactionText =
        SLEEPER_REACTIONS[Math.floor(Math.random() * SLEEPER_REACTIONS.length)];

      this.sound.playBite();
      this._triggerShake(4.5, 0.16);
      this._spawnFloatingText(
        this.pillowZone.x + (Math.random() - 0.5) * 40,
        this.pillowZone.y - 26,
        '-' + Math.round(damage) + ' SLEEP',
        '#ff4d6d',
        15
      );

      this._updateHUD();
      if (this.sleepMeter <= 0) {
        this.triggerGameOver();
      }
    }

    _triggerShake(intensity, duration) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeDuration = duration;
      this.shakeTimer = duration;
    }

    _spawnFloatingText(x, y, text, color, size) {
      this.floatingTexts.push({
        x,
        y,
        vy: -48,
        text,
        color,
        size,
        life: 0.95,
        maxLife: 0.95
      });
    }

    _showBanner(text, duration) {
      this.eventBannerEl.textContent = text;
      this.eventBannerEl.classList.remove('hidden');
      this.bannerTimer = duration || 2.5;
    }

    _hideBanner() {
      this.eventBannerEl.classList.add('hidden');
      this.bannerTimer = 0;
    }

    _loop(timestamp) {
      const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastFrameTime) / 1000));
      this.lastFrameTime = timestamp;
      this.time += dt;

      if (this.running && !this.paused && !this.gameOver) {
        this._update(dt);
      }

      this.renderer.render({
        width: this.width,
        height: this.height,
        time: this.time,
        elapsedSec: this.elapsedSec,
        running: this.running,
        paused: this.paused,
        showDebug: this.showDebug,
        pillowZone: this.pillowZone,
        sleeper: this.sleeper,
        sleepMeter: this.sleepMeter,
        mosquitoes: this.mosquitoes,
        fakeDot: this.fakeDot,
        splats: this.splats,
        particles: this.particles,
        smokeParticles: this.smokeParticles,
        swatEffects: this.swatEffects,
        floatingTexts: this.floatingTexts,
        powerups: this.powerups,
        loadShedding: this.loadShedding,
        pointer: this.pointer,
        slipperHitRadius: this.slipperHitRadius,
        batHitRadius: this.batHitRadius,
        shakeTimer: this.shakeTimer,
        shakeDuration: this.shakeDuration,
        shakeIntensity: this.shakeIntensity,
        ai: this.ai
      });

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _update(dt) {
      this.elapsedSec += dt;

      // Banner timer
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this._hideBanner();
      }

      // Combo decay
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this.comboBadgeEl.classList.add('hidden');
        }
      }

      // Screen shake & sleeper reaction decay
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        if (this.shakeTimer === 0) this.shakeIntensity = 0;
      }
      if (this.sleeper.hurtTimer > 0) {
        this.sleeper.hurtTimer = Math.max(0, this.sleeper.hurtTimer - dt);
      }

      // Power-ups timers & cooldowns
      ['bat', 'coil', 'fan'].forEach((key) => {
        const pu = this.powerups[key];
        if (pu.active) {
          pu.timeLeft -= dt;
          if (pu.timeLeft <= 0) {
            pu.active = false;
            pu.timeLeft = 0;
          }
        }
        if (pu.cooldown > 0) {
          pu.cooldown = Math.max(0, pu.cooldown - dt);
        }
      });

      // Coil smoke particles
      if (this.powerups.coil.active) {
        this.coilSmokeAccum += dt;
        if (this.coilSmokeAccum > 0.09) {
          this.coilSmokeAccum = 0;
          const cx = Math.max(58, this.width * 0.11);
          const cy = this.height - Math.min(118, this.height * 0.24);
          this.smokeParticles.push({
            x: cx + (Math.random() - 0.5) * 14,
            y: cy,
            vx: 14 + Math.random() * 22,
            vy: -38 - Math.random() * 24,
            size: 7 + Math.random() * 6,
            color: '#52e5a5',
            life: 1.6,
            maxLife: 1.6
          });
        }
      }

      // Funny Event 1: Load-Shedding lifecycle
      if (this.loadShedding.active) {
        this.loadShedding.timeLeft -= dt;
        if (this.loadShedding.timeLeft <= 0) {
          this.loadShedding.active = false;
          this.loadShedding.nextTrigger = 24 + Math.random() * 14;
          this.sound.playLoadShedding(false);
          this._showBanner('💡 CURRENT ASHCHE! Lights back on!', 2.2);
        }
      } else {
        this.loadShedding.nextTrigger -= dt;
        if (this.loadShedding.nextTrigger <= 0) {
          this.loadShedding.active = true;
          this.loadShedding.timeLeft = 6.5;
          this.sound.playLoadShedding(true);
          this._showBanner('⚡ LOAD-SHEDDING! Use cursor/finger torch!', 3.2);
          if (this.mosquitoes.length > 0) {
            this.mosquitoes[0].say(this.ai.pickLine('loadShedding'), 2.5);
          }
        }
      }

      // Funny Event 2: Fake Mosquito (Wall Dot) lifecycle
      if (this.fakeDot) {
        if (this.fakeDot.revealed) {
          this.fakeDot.revealTimer -= dt;
          if (this.fakeDot.revealTimer <= 0) {
            this.fakeDot = null;
            this.nextFakeDotTimer = 14 + Math.random() * 10;
          }
        } else {
          this.fakeDot.life -= dt;
          if (this.fakeDot.life <= 0) {
            this.fakeDot = null;
            this.nextFakeDotTimer = 12 + Math.random() * 8;
          }
        }
      } else {
        this.nextFakeDotTimer -= dt;
        if (this.nextFakeDotTimer <= 0) {
          this._spawnFakeDot();
        }
      }

      // Mosquito spawning (always maintain the main Smart Boss Mosha + occasional buddies for combos!)
      if (this.mosquitoes.length === 0) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) {
          const quip = this.ai.difficulty > 0.72 ? 'highDiff' : this.ai.difficulty < 0.3 ? 'lowDiff' : 'spawn';
          this._spawnMosquito(true, quip);
        }
      } else {
        const maxMosquitoes = this.score >= 120 ? 3 : 2;
        if (this.mosquitoes.length < maxMosquitoes) {
          this.extraSpawnTimer -= dt;
          if (this.extraSpawnTimer <= 0) {
            const hasBoss = this.mosquitoes.some((m) => m.isBoss);
            this._spawnMosquito(!hasBoss, null);
            this.extraSpawnTimer = Math.max(3.2, 6.2 - this.ai.difficulty * 2.2);
          }
        }
      }

      // Update AI Brain (heatmap decay + next swat prediction)
      const primaryPos = this.mosquitoes.length > 0 ? this.mosquitoes[0] : null;
      this.ai.update(dt, this.width, this.height, this.time, primaryPos);

      // Update each mosquito & compute closest proximity to pillow for Web Audio buzz
      let maxProximity = 0;
      const maxDist = Math.hypot(this.width, this.height) * 0.65 || 1;

      for (let i = 0; i < this.mosquitoes.length; i++) {
        const m = this.mosquitoes[i];
        m.update(dt, {
          width: this.width,
          height: this.height,
          pillowZone: this.pillowZone,
          ai: this.ai,
          sound: this.sound,
          powerups: this.powerups,
          isLoadShedding: this.loadShedding.active,
          onBite: (biter) => this._handleMosquitoBite(biter)
        });

        const distToPillow = Math.hypot(m.x - this.pillowZone.x, m.y - this.pillowZone.y);
        const prox = Math.max(0, 1 - distToPillow / maxDist);
        if (prox > maxProximity) maxProximity = prox;
      }

      // Update Web Audio buzzing volume based on pillow proximity
      this.sound.updateBuzz(maxProximity, this.mosquitoes.length > 0, this.powerups.coil.active);

      // Update visual effects
      this._updateList(this.splats, dt);
      this._updateList(this.swatEffects, dt);
      this._updateParticles(this.particles, dt, 180);
      this._updateParticles(this.smokeParticles, dt, -10);
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      // Update power-up buttons UI smoothly
      this._updatePowerupUI();
    }

    _getCurrentLevel() {
      // Level scales from 1 upward based on score
      return Math.max(1, 1 + Math.floor(this.score / 50));
    }

    _updateList(arr, dt) {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life -= dt;
        if (arr[i].life <= 0) arr.splice(i, 1);
      }
    }

    _updateParticles(arr, dt, gravity) {
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += gravity * dt;
        p.life -= dt;
        if (p.life <= 0) arr.splice(i, 1);
      }
    }

    _updateHUD() {
      this.scoreEl.textContent = String(this.score);
      const pct = Math.ceil(this.sleepMeter);
      this.sleepPctEl.textContent = pct + '%';
      this.sleepFillEl.style.width = Math.max(0, Math.min(100, this.sleepMeter)) + '%';

      this.sleepFillEl.classList.remove('warn', 'danger');
      if (this.sleepMeter <= 30) {
        this.sleepFillEl.classList.add('danger');
      } else if (this.sleepMeter <= 60) {
        this.sleepFillEl.classList.add('warn');
      }

      if (this.combo >= 2 && this.comboTimer > 0) {
        this.comboBadgeEl.textContent = 'x' + this.combo + ' COMBO!';
        this.comboBadgeEl.classList.remove('hidden');
      } else {
        this.comboBadgeEl.classList.add('hidden');
      }
    }

    _updatePowerupUI() {
      ['bat', 'coil', 'fan'].forEach((key) => {
        const pu = this.powerups[key];
        const ui = this.puButtons[key];

        if (pu.active) {
          ui.btn.classList.add('active-pu');
          ui.btn.classList.remove('on-cooldown');
          ui.btn.disabled = true;
          ui.status.textContent = 'ACTIVE ' + pu.timeLeft.toFixed(1) + 's';
          ui.cdFill.style.width = ((pu.timeLeft / pu.duration) * 100).toFixed(1) + '%';
        } else if (pu.cooldown > 0) {
          ui.btn.classList.remove('active-pu');
          ui.btn.classList.add('on-cooldown');
          ui.btn.disabled = true;
          ui.status.textContent = Math.ceil(pu.cooldown) + 's';
          ui.cdFill.style.width = ((pu.cooldown / pu.maxCooldown) * 100).toFixed(1) + '%';
        } else {
          ui.btn.classList.remove('active-pu', 'on-cooldown');
          ui.btn.disabled = !this.running || this.paused;
          ui.status.textContent = 'READY';
          ui.cdFill.style.width = '0%';
        }
      });
    }
  }

  // Boot once DOM is ready
  global.addEventListener('DOMContentLoaded', () => {
    MG.instance = new MoshaVsTumiGame();
  });
})(window);
