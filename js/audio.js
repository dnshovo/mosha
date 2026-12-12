/* ==========================================================================
   Mosha vs Tumi — Pure Web Audio API Sound Engine (No external audio files)
   ========================================================================== */

(function (global) {
  'use strict';

  const MG = (global.MoshaGame = global.MoshaGame || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.noiseBuffer = null;

      // Continuous mosquito buzz nodes
      this.buzzOsc = null;
      this.buzzHarmonic = null;
      this.buzzLfo = null;
      this.buzzLfoGain = null;
      this.buzzFilter = null;
      this.buzzGain = null;
      this.buzzStarted = false;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this._createNoiseBuffer();
      this._initBuzz();
    }

    _createNoiseBuffer() {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.0);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    _initBuzz() {
      if (this.buzzStarted || !this.ctx) return;
      const now = this.ctx.currentTime;

      this.buzzOsc = this.ctx.createOscillator();
      this.buzzOsc.type = 'sawtooth';
      this.buzzOsc.frequency.setValueAtTime(510, now);

      this.buzzHarmonic = this.ctx.createOscillator();
      this.buzzHarmonic.type = 'triangle';
      this.buzzHarmonic.frequency.setValueAtTime(1020, now);

      // Wingbeat vibrato LFO
      this.buzzLfo = this.ctx.createOscillator();
      this.buzzLfo.type = 'sine';
      this.buzzLfo.frequency.setValueAtTime(34, now);

      this.buzzLfoGain = this.ctx.createGain();
      this.buzzLfoGain.gain.setValueAtTime(22, now);

      this.buzzFilter = this.ctx.createBiquadFilter();
      this.buzzFilter.type = 'bandpass';
      this.buzzFilter.frequency.setValueAtTime(1150, now);
      this.buzzFilter.Q.setValueAtTime(2.6, now);

      const harmonicGain = this.ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.35, now);

      this.buzzGain = this.ctx.createGain();
      this.buzzGain.gain.setValueAtTime(0.0001, now);

      this.buzzLfo.connect(this.buzzLfoGain);
      this.buzzLfoGain.connect(this.buzzOsc.frequency);

      this.buzzOsc.connect(this.buzzFilter);
      this.buzzHarmonic.connect(harmonicGain);
      harmonicGain.connect(this.buzzFilter);

      this.buzzFilter.connect(this.buzzGain);
      this.buzzGain.connect(this.ctx.destination);

      this.buzzOsc.start(now);
      this.buzzHarmonic.start(now);
      this.buzzLfo.start(now);
      this.buzzStarted = true;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.muted && this.buzzGain && this.ctx) {
        this.buzzGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    /**
     * Adjusts mosquito buzzing loudness and pitch based on proximity to pillow.
     * proximity01: 0 (far) -> 1 (right on the sleeper's pillow)
     */
    updateBuzz(proximity01, active, isCoilSlow) {
      if (!this.ctx || !this.buzzStarted) return;
      const now = this.ctx.currentTime;

      if (this.muted || !active) {
        this.buzzGain.gain.setTargetAtTime(0.0001, now, 0.06);
        return;
      }

      const p = Math.max(0, Math.min(1, proximity01));
      // Noticeably louder near the pillow (exponential feel)
      const targetVol = 0.012 + Math.pow(p, 1.85) * 0.14;
      const slowFactor = isCoilSlow ? 0.78 : 1.0;
      const baseFreq = (470 + p * 165) * slowFactor;

      this.buzzGain.gain.setTargetAtTime(targetVol, now, 0.08);
      this.buzzOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
      this.buzzHarmonic.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.08);
      this.buzzLfo.frequency.setTargetAtTime(isCoilSlow ? 18 : 34 + p * 12, now, 0.1);
    }

    playSwat(isElectric) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      if (isElectric) {
        // Electric bat crackle + high zap
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);

        this._playNoiseBurst(0.12, 2600, 0.22);
      } else {
        // Classic rubber slipper slap: snappy noise + low thump
        this._playNoiseBurst(0.09, 1300, 0.28);

        const thump = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(175, now);
        thump.frequency.exponentialRampToValueAtTime(52, now + 0.09);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        thump.connect(gain);
        gain.connect(this.ctx.destination);
        thump.start(now);
        thump.stop(now + 0.11);
      }
    }

    playSplat(combo) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      // Squish pop
      const pop = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(320, now);
      pop.frequency.exponentialRampToValueAtTime(95, now + 0.12);
      popGain.gain.setValueAtTime(0.24, now);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      pop.connect(popGain);
      popGain.connect(this.ctx.destination);
      pop.start(now);
      pop.stop(now + 0.14);

      // Satisfying combo ding
      const c = Math.min(8, Math.max(1, combo || 1));
      const ding = this.ctx.createOscillator();
      const dingGain = this.ctx.createGain();
      ding.type = 'triangle';
      const freq = 440 * Math.pow(1.12, c - 1);
      ding.frequency.setValueAtTime(freq, now + 0.03);
      ding.frequency.setValueAtTime(freq * 1.25, now + 0.09);
      dingGain.gain.setValueAtTime(0.001, now);
      dingGain.gain.linearRampToValueAtTime(0.18, now + 0.04);
      dingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      ding.connect(dingGain);
      dingGain.connect(this.ctx.destination);
      ding.start(now + 0.02);
      ding.stop(now + 0.25);
    }

    playBite() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      // Sharp sting + sleepy groan
      const sting = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      sting.type = 'square';
      sting.frequency.setValueAtTime(780, now);
      sting.frequency.exponentialRampToValueAtTime(340, now + 0.11);
      sGain.gain.setValueAtTime(0.11, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      sting.connect(sGain);
      sGain.connect(this.ctx.destination);
      sting.start(now);
      sting.stop(now + 0.13);

      const groan = this.ctx.createOscillator();
      const gGain = this.ctx.createGain();
      groan.type = 'sawtooth';
      groan.frequency.setValueAtTime(165, now + 0.05);
      groan.frequency.linearRampToValueAtTime(120, now + 0.26);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      gGain.gain.setValueAtTime(0.14, now + 0.05);
      gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      groan.connect(lp);
      lp.connect(gGain);
      gGain.connect(this.ctx.destination);
      groan.start(now + 0.05);
      groan.stop(now + 0.29);
    }

    playDodge() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.11);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    playTaunt() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [620, 740, 620];
      notes.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.075;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.075);
      });
    }

    playFakeDot() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      // Comical hollow wall bonk + downward "wah"
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.22);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playPowerup(type) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      if (type === 'bat') {
        // Rising electric charge
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(1100, now + 0.25);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.29);
      } else if (type === 'coil') {
        // Match strike + calming smoke hiss
        this._playNoiseBurst(0.28, 3200, 0.12);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.linearRampToValueAtTime(580, now + 0.2);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (type === 'fan') {
        // Big whoosh
        this._playNoiseBurst(0.45, 520, 0.24);
      }
    }

    playLoadShedding(powerOff) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      if (powerOff) {
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.42);
      } else {
        osc.frequency.setValueAtTime(90, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.24);
      }
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    }

    playGameOver() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [440, 392, 349, 262];
      notes.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.14;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    _playNoiseBurst(duration, centerFreq, volume) {
      if (!this.noiseBuffer || !this.ctx) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(centerFreq, now);
      filter.Q.setValueAtTime(1.1, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    }
  }

  MG.SoundEngine = SoundEngine;
})(window);
