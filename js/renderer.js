/* ==========================================================================
   Mosha vs Tumi — Pure Canvas Cartoon Renderer
   Draws: 3 AM bedroom, sleeping character, expressive mosquitoes, slipper /
   electric bat, coil smoke, ceiling fan, splats, load-shedding torch, and
   the 'V' AI Debug/Demo visualization overlay.
   ========================================================================== */

(function (global) {
  'use strict';

  const MG = (global.MoshaGame = global.MoshaGame || {});

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.fanAngle = 0;
    }

    render(state) {
      const ctx = this.ctx;
      const w = state.width;
      const h = state.height;
      if (w <= 0 || h <= 0) return;

      ctx.save();

      // Screen shake on hit / zap
      if (state.shakeTimer > 0) {
        const mag = state.shakeIntensity * (state.shakeTimer / state.shakeDuration);
        const sx = (Math.random() - 0.5) * 2 * mag;
        const sy = (Math.random() - 0.5) * 2 * mag;
        ctx.translate(sx, sy);
      }

      // 1. 3 AM Bedroom Background
      this._drawBedroom(ctx, w, h, state);

      // 2. Ceiling Fan (top center)
      this._drawCeilingFan(ctx, w, h, state);

      // 3. Bed, Pillow, and Sleeping Character ("Tumi")
      this._drawBedAndSleeper(ctx, w, h, state);

      // 4. Mosquito Coil (bedside table)
      this._drawCoil(ctx, w, h, state);

      // 5. Persistent Cartoon Splat Marks
      this._drawSplats(ctx, state.splats);

      // 6. Fake Mosquito (Wall Dot)
      if (state.fakeDot) {
        this._drawFakeDot(ctx, state.fakeDot);
      }

      // 7. Fan Wind Streaks (if active)
      if (state.powerups.fan.active) {
        this._drawWindStreaks(ctx, w, h, state.time);
      }

      // 8. Coil Smoke Puffs (if active)
      this._drawParticles(ctx, state.smokeParticles, true);

      // 9. Mosquitoes + Speech Bubbles
      for (let i = 0; i < state.mosquitoes.length; i++) {
        this._drawMosquito(ctx, state.mosquitoes[i], state.time, state.powerups.coil.active);
      }
      // Draw speech bubbles on top of all mosquitoes so they stay readable
      for (let i = 0; i < state.mosquitoes.length; i++) {
        const m = state.mosquitoes[i];
        if (m.speech && m.speechTimer > 0) {
          this._drawSpeechBubble(ctx, m.x, m.y - 34, m.speech, w, '#ffffff', '#141836');
        }
      }

      // 10. Hit Sparks & Splat Particles
      this._drawParticles(ctx, state.particles, false);

      // 11. Active Slipper / Electric Bat Swat Animation
      for (let i = 0; i < state.swatEffects.length; i++) {
        this._drawSwatEffect(ctx, state.swatEffects[i]);
      }

      // 12. Floating Score / Combo / Comic Popups
      this._drawFloatingTexts(ctx, state.floatingTexts);

      // 13. Load-Shedding Darkness + Cursor Torchlight
      if (state.loadShedding.active) {
        this._drawLoadShedding(ctx, w, h, state);
      }

      // 14. Hover Reticle (subtle slipper/bat range indicator on desktop)
      if (state.running && !state.paused && state.pointer.visible) {
        this._drawPointerReticle(ctx, state);
      }

      // 15. AI Vision / Debug Overlay (Press V)
      if (state.showDebug) {
        this._drawDebugOverlay(ctx, w, h, state);
      }

      ctx.restore();
    }

    _drawBedroom(ctx, w, h, state) {
      // Wall gradient
      const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
      wallGrad.addColorStop(0, '#182048');
      wallGrad.addColorStop(0.7, '#222b5c');
      wallGrad.addColorStop(1, '#151b3b');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical wallpaper stripes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      const stripeW = Math.max(26, Math.round(w / 22));
      for (let x = 0; x < w; x += stripeW * 2) {
        ctx.fillRect(x, 0, stripeW, h * 0.78);
      }

      // Moonlit Window (top-right)
      const winW = Math.min(130, w * 0.22);
      const winH = Math.min(115, h * 0.24);
      const winX = w - winW - Math.max(18, w * 0.05);
      const winY = Math.max(22, h * 0.06);

      // Window glow
      const glow = ctx.createRadialGradient(
        winX + winW * 0.5, winY + winH * 0.5, 10,
        winX + winW * 0.5, winY + winH * 0.5, winW * 1.15
      );
      glow.addColorStop(0, 'rgba(130, 175, 255, 0.16)');
      glow.addColorStop(1, 'rgba(130, 175, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(winX - winW * 0.6, winY - winH * 0.4, winW * 2.2, winH * 1.9);

      // Night sky inside window
      ctx.fillStyle = '#090e24';
      this._roundRect(ctx, winX, winY, winW, winH, 8);
      ctx.fill();

      // Crescent Moon
      const moonX = winX + winW * 0.68;
      const moonY = winY + winH * 0.34;
      const moonR = Math.min(16, winW * 0.14);
      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090e24';
      ctx.beginPath();
      ctx.arc(moonX + moonR * 0.38, moonY - moonR * 0.15, moonR * 0.85, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling stars
      ctx.fillStyle = '#ffffff';
      const stars = [
        [0.2, 0.25], [0.42, 0.2], [0.28, 0.55], [0.75, 0.72], [0.48, 0.75]
      ];
      for (let i = 0; i < stars.length; i++) {
        const twinkle = 0.55 + 0.45 * Math.sin(state.time * 2.5 + i * 1.7);
        ctx.globalAlpha = twinkle;
        ctx.beginPath();
        ctx.arc(winX + winW * stars[i][0], winY + winH * stars[i][1], 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Window frame & panes
      ctx.strokeStyle = '#3d4c8c';
      ctx.lineWidth = 5;
      this._roundRect(ctx, winX, winY, winW, winH, 8);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(winX + winW / 2, winY);
      ctx.lineTo(winX + winW / 2, winY + winH);
      ctx.moveTo(winX, winY + winH / 2);
      ctx.lineTo(winX + winW, winY + winH / 2);
      ctx.stroke();

      // Bedside table (left side) + 3:00 AM digital clock
      const tableW = Math.min(110, w * 0.2);
      const tableH = Math.min(92, h * 0.2);
      const tableX = Math.max(14, w * 0.04);
      const tableY = h - tableH;

      ctx.fillStyle = '#3c2a4d';
      ctx.strokeStyle = '#1b1226';
      ctx.lineWidth = 3;
      this._roundRect(ctx, tableX, tableY, tableW, tableH + 6, 8);
      ctx.fill();
      ctx.stroke();

      // Drawer line & knob
      ctx.strokeStyle = '#241830';
      ctx.lineWidth = 2;
      ctx.strokeRect(tableX + 10, tableY + 14, tableW - 20, 26);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(tableX + tableW / 2, tableY + 27, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Digital 3:00 AM Clock sitting on bedside table
      const clockW = Math.min(72, tableW * 0.72);
      const clockH = 26;
      const clockX = tableX + (tableW - clockW) / 2;
      const clockY = tableY - clockH + 2;
      ctx.fillStyle = '#111424';
      ctx.strokeStyle = '#47558f';
      ctx.lineWidth = 2;
      this._roundRect(ctx, clockX, clockY, clockW, clockH, 6);
      ctx.fill();
      ctx.stroke();

      const mins = Math.floor((state.elapsedSec / 12) % 60);
      const minStr = mins < 10 ? '0' + mins : '' + mins;
      const colon = Math.floor(state.time * 2) % 2 === 0 ? ':' : ' ';
      ctx.fillStyle = '#ff4d6d';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('03' + colon + minStr, clockX + clockW / 2, clockY + clockH / 2 + 1);
    }

    _drawCeilingFan(ctx, w, h, state) {
      const fanX = w * 0.5;
      const fanY = Math.max(20, h * 0.055);
      const active = state.powerups.fan.active;
      this.fanAngle += active ? 0.42 : 0.035;

      // Downrod
      ctx.strokeStyle = '#4f5d96';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fanX, 0);
      ctx.lineTo(fanX, fanY);
      ctx.stroke();

      // Blades (perspective ellipse rotation)
      const bladeLen = Math.min(82, w * 0.14);
      ctx.save();
      ctx.translate(fanX, fanY);

      if (active) {
        // Motion blur disc when spinning fast
        ctx.fillStyle = 'rgba(76, 201, 240, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 0, bladeLen * 1.05, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 3; i++) {
        const a = this.fanAngle + (i * Math.PI * 2) / 3;
        const bx = Math.cos(a) * bladeLen;
        const by = Math.sin(a) * 11;
        ctx.strokeStyle = active ? '#7ae5ff' : '#7382bd';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Center hub
      ctx.fillStyle = active ? '#4cc9f0' : '#cfd8ff';
      ctx.strokeStyle = '#1b234a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawBedAndSleeper(ctx, w, h, state) {
      const pz = state.pillowZone;
      const sleeper = state.sleeper;
      const bedW = Math.min(430, w * 0.66);
      const bedH = Math.min(148, h * 0.31);
      const bedX = pz.x - bedW / 2;
      const bedY = h - bedH + 10;

      // Wooden headboard behind pillow
      ctx.fillStyle = '#4e3352';
      ctx.strokeStyle = '#1f1224';
      ctx.lineWidth = 3.5;
      this._roundRect(ctx, bedX + 8, bedY - 26, bedW - 16, 46, 14);
      ctx.fill();
      ctx.stroke();

      // Mattress / Blanket base
      const blankGrad = ctx.createLinearGradient(bedX, bedY, bedX, h);
      blankGrad.addColorStop(0, '#4361ee');
      blankGrad.addColorStop(1, '#2b3a8f');
      ctx.fillStyle = blankGrad;
      ctx.strokeStyle = '#161f52';
      ctx.lineWidth = 3.5;
      this._roundRect(ctx, bedX, bedY + 12, bedW, bedH, 22);
      ctx.fill();
      ctx.stroke();

      // Blanket fold trim
      ctx.fillStyle = '#6c87ff';
      this._roundRect(ctx, bedX + 6, bedY + 26, bedW - 12, 16, 8);
      ctx.fill();

      // Fluffy Pillow (centered at pillowZone)
      const hurtShake = sleeper.hurtTimer > 0 ? Math.sin(state.time * 48) * 3.5 : 0;
      const breath = Math.sin(state.time * 2.1) * 2;
      ctx.save();
      ctx.translate(pz.x + hurtShake, pz.y);

      ctx.fillStyle = '#eef2ff';
      ctx.strokeStyle = '#9aa8db';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 4, pz.rx, pz.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle pillow crease
      ctx.strokeStyle = 'rgba(120, 138, 196, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-pz.rx * 0.45, 4, 16, -0.7, 0.7);
      ctx.stroke();

      // Sleeping Character ("Tumi") Head
      const headR = Math.min(34, pz.ry * 0.72);
      ctx.translate(0, breath * 0.6);

      // Messy bed hair (back)
      ctx.fillStyle = '#1b1d30';
      ctx.beginPath();
      ctx.arc(0, -4, headR + 4, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();

      // Face
      ctx.fillStyle = sleeper.hurtTimer > 0 ? '#ffc4b8' : '#f7c9a6';
      ctx.strokeStyle = '#3b241d';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hair bangs
      ctx.fillStyle = '#1b1d30';
      ctx.beginPath();
      ctx.moveTo(-headR + 3, -8);
      ctx.quadraticCurveTo(-headR * 0.4, -headR - 6, 0, -headR * 0.62);
      ctx.quadraticCurveTo(headR * 0.45, -headR - 8, headR - 3, -6);
      ctx.quadraticCurveTo(headR * 0.65, -headR * 1.15, 0, -headR * 1.05);
      ctx.quadraticCurveTo(-headR * 0.65, -headR * 1.15, -headR + 3, -8);
      ctx.fill();

      // Expressions based on Sleep Meter & Hurt state
      ctx.strokeStyle = '#2a1c17';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';

      if (sleeper.hurtTimer > 0) {
        // Wincing > < eyes!
        ctx.beginPath();
        ctx.moveTo(-16, -5);
        ctx.lineTo(-8, -1);
        ctx.lineTo(-16, 3);
        ctx.moveTo(16, -5);
        ctx.lineTo(8, -1);
        ctx.lineTo(16, 3);
        ctx.stroke();

        // Open shouting mouth
        ctx.fillStyle = '#c92a49';
        ctx.beginPath();
        ctx.ellipse(0, 12, 8, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Red bite bump on cheek
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath();
        ctx.arc(14, 7, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (state.sleepMeter < 35) {
        // Exhausted & irritated
        ctx.strokeStyle = '#574b80';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-11, 3, 6, 0.2, Math.PI - 0.2);
        ctx.arc(11, 3, 6, 0.2, Math.PI - 0.2);
        ctx.stroke();

        ctx.strokeStyle = '#2a1c17';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-17, -4);
        ctx.lineTo(-6, -1);
        ctx.moveTo(17, -4);
        ctx.lineTo(6, -1);
        ctx.stroke();

        // Grumpy wavy mouth
        ctx.beginPath();
        ctx.arc(0, 15, 7, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        // Sweat drop
        ctx.fillStyle = '#4cc9f0';
        ctx.beginPath();
        ctx.arc(-headR + 6, -12, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Peaceful sleeping closed eyes
        ctx.beginPath();
        ctx.arc(-11, -1, 5.5, 0.15, Math.PI - 0.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(11, -1, 5.5, 0.15, Math.PI - 0.15);
        ctx.stroke();

        // Soft sleeping mouth
        ctx.beginPath();
        ctx.arc(0, 11, 4.5, 0, Math.PI);
        ctx.stroke();

        // Rosy cheeks
        ctx.fillStyle = 'rgba(255, 110, 130, 0.35)';
        ctx.beginPath();
        ctx.arc(-17, 6, 4.5, 0, Math.PI * 2);
        ctx.arc(17, 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating "Zzz" when peaceful and not recently bitten
      if (sleeper.hurtTimer <= 0 && state.sleepMeter > 25 && state.running) {
        const zPhase = (state.time * 0.7) % 1;
        ctx.fillStyle = 'rgba(210, 226, 255, ' + (1 - zPhase).toFixed(2) + ')';
        ctx.font = 'bold ' + Math.round(13 + zPhase * 7) + 'px "Trebuchet MS", sans-serif';
        ctx.fillText('Zzz', headR * 0.8 + zPhase * 18, -headR * 0.7 - zPhase * 28);
      }

      ctx.restore();

      // Sleeper reaction speech bubble when bitten
      if (sleeper.hurtTimer > 0 && sleeper.reactionText) {
        this._drawSpeechBubble(ctx, pz.x + 12, pz.y - 54, sleeper.reactionText, w, '#ffe3e8', '#80132a');
      }
    }

    _drawCoil(ctx, w, h, state) {
      if (!state.powerups.coil.active) return;
      const cx = Math.max(58, w * 0.11);
      const cy = h - Math.min(112, h * 0.23);

      ctx.save();
      ctx.translate(cx, cy);

      // Green glow aura
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 36);
      glow.addColorStop(0, 'rgba(82, 229, 165, 0.55)');
      glow.addColorStop(1, 'rgba(82, 229, 165, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();

      // Spiral coil
      ctx.strokeStyle = '#38d39f';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5.2; a += 0.25) {
        const r = 2 + a * 1.15;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r * 0.65;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Glowing ember tip
      const endA = Math.PI * 5.2;
      const ex = Math.cos(endA) * (2 + endA * 1.15);
      const ey = Math.sin(endA) * (2 + endA * 1.15) * 0.65;
      ctx.fillStyle = '#ff6b35';
      ctx.beginPath();
      ctx.arc(ex, ey, 3.8 + Math.sin(state.time * 12) * 0.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawWindStreaks(ctx, w, h, time) {
      ctx.save();
      ctx.strokeStyle = 'rgba(122, 229, 255, 0.32)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const p = ((time * 1.8 + i * 0.19) % 1);
        const startX = w * 0.5 + (i - 4.5) * (w * 0.085);
        const y = h * 0.1 + p * (h * 0.72);
        const sway = Math.sin(time * 8 + i) * 18;
        ctx.beginPath();
        ctx.moveTo(startX + sway, y);
        ctx.quadraticCurveTo(startX + sway + 18, y + 26, startX + sway - 8, y + 54);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawFakeDot(ctx, dot) {
      ctx.save();
      ctx.translate(dot.x, dot.y);

      if (!dot.revealed) {
        // Deceptively looks like a tiny resting mosquito on the wall!
        ctx.fillStyle = '#12131f';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 3.3, 0.4, 0, Math.PI * 2);
        ctx.fill();

        // Tiny smudge specks that mimic legs at a glance
        ctx.strokeStyle = 'rgba(16, 18, 30, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.lineTo(-7, -5);
        ctx.moveTo(4, 2);
        ctx.lineTo(7, 5);
        ctx.stroke();
      } else {
        // Revealed as a funny wall stain!
        ctx.globalAlpha = Math.max(0, Math.min(1, dot.revealTimer / 1.8));
        ctx.fillStyle = '#2d314d';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Wall Dot! 😅', 0, -20);
      }

      ctx.restore();
    }

    _drawMosquito(ctx, m, time, isCoilSlow) {
      // Dodge motion trail
      for (let i = 0; i < m.dodgeTrail.length; i++) {
        const t = m.dodgeTrail[i];
        ctx.fillStyle = 'rgba(255, 209, 102, ' + (t.life * 1.4).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 7 * (t.life / 0.22), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(m.x, m.y);
      const scale = m.isBoss ? 1.12 : 0.94;
      ctx.scale(m.facing * scale, scale);

      // Slight body tilt based on state
      const tilt =
        m.state === 'Bite' ? 0.35 :
        m.state === 'Dodge' ? -0.28 :
        m.state === 'Taunt' ? Math.sin(time * 12) * 0.14 :
        Math.sin(time * 8 + m.noiseSeed) * 0.08;
      ctx.rotate(tilt);

      // Dangling Cartoon Legs
      ctx.strokeStyle = '#181a2c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 6);
      ctx.lineTo(-11, 15);
      ctx.lineTo(-7, 20);
      ctx.moveTo(1, 7);
      ctx.lineTo(-2, 17);
      ctx.lineTo(3, 21);
      ctx.moveTo(6, 6);
      ctx.lineTo(10, 15);
      ctx.lineTo(15, 19);
      ctx.stroke();

      // Fluttering Translucent Wings
      const wingFlap = Math.sin(m.wingPhase) * 0.65;
      ctx.save();
      ctx.translate(-2, -6);
      ctx.fillStyle = 'rgba(215, 240, 255, 0.72)';
      ctx.strokeStyle = '#7ea6d9';
      ctx.lineWidth = 1.4;

      ctx.save();
      ctx.rotate(-0.55 + wingFlap);
      ctx.beginPath();
      ctx.ellipse(-6, -10, 7, 14, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(0.2 - wingFlap * 0.8);
      ctx.beginPath();
      ctx.ellipse(2, -10, 6, 12, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      // Striped Abdomen (turns plump & reddish when biting!)
      const bellyColor = m.state === 'Bite' ? '#e63946' : '#3a3f63';
      ctx.fillStyle = bellyColor;
      ctx.strokeStyle = '#141626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(-11, 2, 12, 7.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Stripes on abdomen
      ctx.strokeStyle = '#cfd6f5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-12, 8);
      ctx.moveTo(-8, -4);
      ctx.lineTo(-7, 8);
      ctx.stroke();

      // Needle Proboscis (Beak)
      ctx.strokeStyle = '#141626';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(24, 6);
      ctx.stroke();

      // Head
      ctx.fillStyle = isCoilSlow ? '#74b89c' : '#4f5785';
      ctx.strokeStyle = '#141626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(6, -1, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Boss Mini Crown (shows it's the main smart mosquito!)
      if (m.isBoss) {
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#664800';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(2, -19);
        ctx.lineTo(6, -14);
        ctx.lineTo(10, -19);
        ctx.lineTo(12, -11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Expressive Big Cartoon Eyes
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#141626';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(4, -3, 4.6, 0, Math.PI * 2);
      ctx.arc(11.5, -3, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupils & State-based Eyebrows/Mouth
      const pupilColor = m.state === 'Bite' ? '#e63946' : '#111322';
      ctx.fillStyle = pupilColor;

      if (m.state === 'Taunt') {
        // Cheeky wink + grin!
        ctx.beginPath();
        ctx.arc(4.8, -3, 2.0, 0, Math.PI * 2);
        ctx.fill();
        // Wink right eye
        ctx.strokeStyle = '#141626';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(9, -3);
        ctx.lineTo(14, -3);
        ctx.stroke();
        // Smug grin
        ctx.beginPath();
        ctx.arc(8, 2.5, 3.8, 0.1, Math.PI - 0.2);
        ctx.stroke();
      } else if (m.state === 'Dodge') {
        // Wide startled/focused pupils
        ctx.beginPath();
        ctx.arc(4.5, -3, 1.5, 0, Math.PI * 2);
        ctx.arc(12, -3, 1.5, 0, Math.PI * 2);
        ctx.fill();
        // Surprised 'o' mouth
        ctx.strokeStyle = '#141626';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(8, 4, 2.2, 0, Math.PI * 2);
        ctx.stroke();
      } else if (m.state === 'Bite') {
        // Hungry evil eyes + angled brows
        ctx.beginPath();
        ctx.arc(5, -2.5, 2.3, 0, Math.PI * 2);
        ctx.arc(12, -2.5, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#141626';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(7, -5.5);
        ctx.moveTo(15, -8);
        ctx.lineTo(9, -5.5);
        ctx.stroke();
      } else {
        // Sneak: mischievous narrowed brows
        ctx.beginPath();
        ctx.arc(5, -2.5, 2.0, 0, Math.PI * 2);
        ctx.arc(12.2, -2.5, 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#141626';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -7.2);
        ctx.lineTo(7, -6);
        ctx.moveTo(15, -7.2);
        ctx.lineTo(9, -6);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawSpeechBubble(ctx, x, y, text, canvasW, bgColor, textColor) {
      ctx.save();
      ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
      const padX = 10;
      const metrics = ctx.measureText(text);
      const bw = Math.max(54, metrics.width + padX * 2);
      const bh = 25;

      // Clamp bubble inside canvas horizontally & vertically
      let bx = x - bw / 2;
      bx = Math.max(8, Math.min(canvasW - bw - 8, bx));
      let by = y - bh;
      if (by < 8) by = 8;

      ctx.fillStyle = bgColor || '#ffffff';
      ctx.strokeStyle = '#181e42';
      ctx.lineWidth = 2.2;
      this._roundRect(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      // Pointer tail
      const tailX = Math.max(bx + 12, Math.min(bx + bw - 12, x));
      ctx.beginPath();
      ctx.moveTo(tailX - 5, by + bh - 1);
      ctx.lineTo(tailX, by + bh + 6);
      ctx.lineTo(tailX + 5, by + bh - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Text
      ctx.fillStyle = textColor || '#141836';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
      ctx.restore();
    }

    _drawSplats(ctx, splats) {
      for (let i = 0; i < splats.length; i++) {
        const s = splats[i];
        const alpha = Math.min(1, s.life / 1.5);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.globalAlpha = alpha * 0.85;

        // Cartoon splat blobs
        ctx.fillStyle = s.isElectric ? '#4cc9f0' : '#ff4d6d';
        for (let b = 0; b < s.blobs.length; b++) {
          const bl = s.blobs[b];
          ctx.beginPath();
          ctx.arc(bl.dx, bl.dy, bl.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tiny flattened X-eyed splat center
        ctx.strokeStyle = '#1a0a14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, -4);
        ctx.lineTo(-1, 0);
        ctx.moveTo(-1, -4);
        ctx.lineTo(-5, 0);
        ctx.moveTo(1, -4);
        ctx.lineTo(5, 0);
        ctx.moveTo(5, -4);
        ctx.lineTo(1, 0);
        ctx.stroke();

        ctx.restore();
      }
    }

    _drawSwatEffect(ctx, sw) {
      const p = 1 - sw.life / sw.duration; // 0 -> 1
      ctx.save();
      ctx.translate(sw.x, sw.y);

      // Impact ring
      ctx.strokeStyle = sw.isElectric
        ? 'rgba(76, 201, 240, ' + (1 - p).toFixed(2) + ')'
        : 'rgba(255, 209, 102, ' + (1 - p).toFixed(2) + ')';
      ctx.lineWidth = sw.isElectric ? 4 : 3;
      ctx.beginPath();
      ctx.arc(0, 0, sw.radius * (0.45 + p * 0.6), 0, Math.PI * 2);
      ctx.stroke();

      // Animated Slipper or Electric Bat
      const slamScale = p < 0.25 ? 1.35 - p * 1.4 : 1.0;
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, p - 0.35) / 0.65);
      ctx.scale(slamScale, slamScale);
      ctx.rotate(-0.45 + p * 0.22);

      if (sw.isElectric) {
        // Cartoon Electric Racket Bat!
        ctx.fillStyle = 'rgba(76, 201, 240, 0.28)';
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(0, -14, 34, 42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Mesh grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.2;
        for (let gx = -20; gx <= 20; gx += 10) {
          ctx.beginPath();
          ctx.moveTo(gx, -50);
          ctx.lineTo(gx, 22);
          ctx.stroke();
        }
        for (let gy = -42; gy <= 14; gy += 11) {
          ctx.beginPath();
          ctx.moveTo(-30, gy);
          ctx.lineTo(30, gy);
          ctx.stroke();
        }

        // Handle
        ctx.fillStyle = '#ff4d6d';
        ctx.strokeStyle = '#1b1e38';
        ctx.lineWidth = 2.5;
        this._roundRect(ctx, -7, 26, 14, 36, 6);
        ctx.fill();
        ctx.stroke();

        // Electric lightning zigzags
        ctx.strokeStyle = '#7ae5ff';
        ctx.lineWidth = 2.5;
        for (let k = 0; k < 3; k++) {
          const ang = (k * Math.PI * 2) / 3 + p * 4;
          const x1 = Math.cos(ang) * 18;
          const y1 = -14 + Math.sin(ang) * 18;
          const x2 = Math.cos(ang + 0.3) * 44;
          const y2 = -14 + Math.sin(ang + 0.3) * 44;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo((x1 + x2) / 2 + 6, (y1 + y2) / 2 - 5);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      } else {
        // Classic Cartoon Rubber Slipper (Chappal)!
        ctx.fillStyle = '#ff7b54';
        ctx.strokeStyle = '#24142c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner sole
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.ellipse(0, 2, 15, 29, 0, 0, Math.PI * 2);
        ctx.fill();

        // V-strap
        ctx.strokeStyle = '#1d3557';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.lineTo(0, -16);
        ctx.lineTo(14, 6);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawParticles(ctx, list, isSmoke) {
      for (let i = 0; i < list.length; i++) {
        const pt = list[i];
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = isSmoke ? a * 0.42 : a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (isSmoke ? (1.8 - a * 0.8) : a), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFloatingTexts(ctx, list) {
      for (let i = 0; i < list.length; i++) {
        const ft = list[i];
        const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife * 1.4));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 ' + (ft.size || 18) + 'px "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#11152e';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color || '#ffd166';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    _drawLoadShedding(ctx, w, h, state) {
      const lx = state.pointer.hasInteracted ? state.pointer.x : w * 0.5;
      const ly = state.pointer.hasInteracted ? state.pointer.y : h * 0.55;
      const torchR = Math.max(85, Math.min(145, Math.min(w, h) * 0.24));

      ctx.save();
      const grad = ctx.createRadialGradient(lx, ly, torchR * 0.28, lx, ly, torchR);
      grad.addColorStop(0, 'rgba(5, 7, 18, 0.04)');
      grad.addColorStop(0.65, 'rgba(5, 7, 18, 0.52)');
      grad.addColorStop(1, 'rgba(4, 6, 15, 0.94)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Warm flashlight rim ring
      ctx.strokeStyle = 'rgba(255, 226, 138, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, torchR * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawPointerReticle(ctx, state) {
      const isBat = state.powerups.bat.active;
      const r = isBat ? state.batHitRadius : state.slipperHitRadius;
      ctx.save();
      ctx.strokeStyle = isBat ? 'rgba(76, 201, 240, 0.65)' : 'rgba(255, 209, 102, 0.35)';
      ctx.lineWidth = isBat ? 2.5 : 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(state.pointer.x, state.pointer.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    _drawDebugOverlay(ctx, w, h, state) {
      const ai = state.ai;
      const cols = ai.gridCols;
      const rows = ai.gridRows;
      const cellW = w / cols;
      const cellH = h / rows;

      ctx.save();

      // 1. Spatial Heatmap Grid (learned player favorite areas)
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const heat = ai.heatmap[r * cols + c];
          ctx.strokeStyle = 'rgba(76, 201, 240, 0.14)';
          ctx.lineWidth = 1;
          ctx.strokeRect(c * cellW, r * cellH, cellW, cellH);

          if (heat > 0.15) {
            const norm = Math.min(1, heat / 4.2);
            ctx.fillStyle = 'rgba(255, 77, 109, ' + (norm * 0.34).toFixed(2) + ')';
            ctx.fillRect(c * cellW + 1, r * cellH + 1, cellW - 2, cellH - 2);
            ctx.fillStyle = 'rgba(255, 220, 225, 0.85)';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'left';
            ctx.fillText('H:' + heat.toFixed(1), c * cellW + 5, r * cellH + 13);
          }
        }
      }

      // 2. Predicted Next Swat Zone
      const pred = ai.predicted;
      const pulse = 1 + Math.sin(state.time * 7) * 0.05;

      ctx.fillStyle = 'rgba(76, 201, 240, 0.12)';
      ctx.strokeStyle = '#4cc9f0';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(pred.x, pred.y, pred.radius * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Crosshair inside predicted zone
      ctx.beginPath();
      ctx.moveTo(pred.x - 10, pred.y);
      ctx.lineTo(pred.x + 10, pred.y);
      ctx.moveTo(pred.x, pred.y - 10);
      ctx.lineTo(pred.x, pred.y + 10);
      ctx.stroke();

      // Label for predicted swat zone
      ctx.fillStyle = '#4cc9f0';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PREDICTED SWAT ZONE', pred.x, Math.max(16, pred.y - pred.radius - 8));

      // Velocity arrow from current pointer to predicted center
      if (state.pointer.visible) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(state.pointer.x, state.pointer.y);
        ctx.lineTo(pred.x, pred.y);
        ctx.stroke();
      }

      // 3. Per-mosquito State Badge & Vectors
      const stateColors = {
        Sneak: '#52e5a5',
        Bite: '#ff4d6d',
        Dodge: '#ffd166',
        Taunt: '#c77dff'
      };

      for (let i = 0; i < state.mosquitoes.length; i++) {
        const m = state.mosquitoes[i];
        const col = stateColors[m.state] || '#ffffff';

        // Target vector
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.debugTarget.x, m.debugTarget.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Heatmap avoidance vector (orange)
        if (Math.hypot(m.debugAvoid.x, m.debugAvoid.y) > 8) {
          ctx.strokeStyle = '#ff9f1c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x + m.debugAvoid.x, m.y + m.debugAvoid.y);
          ctx.stroke();
        }

        // State pill below mosquito
        ctx.fillStyle = 'rgba(10, 14, 34, 0.88)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        this._roundRect(ctx, m.x - 32, m.y + 22, 64, 18, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.state.toUpperCase(), m.x, m.y + 31);
      }

      // 4. Compact AI Telemetry Panel (top-left)
      const panelW = Math.min(238, w - 16);
      const panelH = 104;
      const px = 10;
      const py = 10;

      ctx.fillStyle = 'rgba(10, 14, 34, 0.88)';
      ctx.strokeStyle = '#4cc9f0';
      ctx.lineWidth = 2;
      this._roundRect(ctx, px, py, panelW, panelH, 10);
      ctx.fill();
      ctx.stroke();

      const primary = state.mosquitoes[0];
      const primaryState = primary ? primary.state : 'Respawning';
      const diffPct = Math.round(ai.difficulty * 100);
      const fav = ai.getFavoriteZone();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#4cc9f0';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('AI DEMO OVERLAY [V]', px + 10, py + 8);

      ctx.fillStyle = '#f4f6ff';
      ctx.font = '11px monospace';
      ctx.fillText('State: ' + primaryState + (state.mosquitoes.length > 1 ? ' (+' + (state.mosquitoes.length - 1) + ')' : ''), px + 10, py + 26);
      ctx.fillText('Difficulty: ' + diffPct + '% (' + ai.getDifficultyLabel() + ')', px + 10, py + 43);

      // Difficulty bar
      ctx.fillStyle = '#1f2854';
      ctx.fillRect(px + 10, py + 58, panelW - 20, 7);
      ctx.fillStyle = diffPct > 70 ? '#ff4d6d' : diffPct > 40 ? '#ffd166' : '#52e5a5';
      ctx.fillRect(px + 10, py + 58, (panelW - 20) * ai.difficulty, 7);

      ctx.fillStyle = '#cfd8ff';
      ctx.fillText('Swats/s: ' + ai.swatsPerSec.toFixed(1) + ' | Acc: ' + ai.getAccuracy() + '%', px + 10, py + 70);
      ctx.fillText(
        'Hot Zone: ' + (fav.heat > 0.4 ? 'C' + (fav.col + 1) + ',R' + (fav.row + 1) : 'Learning...'),
        px + 10,
        py + 86
      );

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }
  }

  MG.GameRenderer = GameRenderer;
})(window);
