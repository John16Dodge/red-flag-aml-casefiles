/**
 * Original Web Audio API dark-noir ambient & tension synthesizer (SP-18..SP-20).
 * Generates zero-copyright suspense audio directly in the browser with mute & volume controls.
 */

class NoirSoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.droneOsc = null;
    this.droneFilter = null;
    this.pulseTimer = null;
    this.muted = false;
    this.volume = 0.25;
    this.tension = 0.2;
    this.running = false;
  }

  #ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return Boolean(this.ctx);
  }

  startAmbient() {
    if (this.running || !this.#ensureContext()) return;
    this.running = true;

    this.droneOsc = this.ctx.createOscillator();
    this.droneFilter = this.ctx.createBiquadFilter();
    const subGain = this.ctx.createGain();

    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 55; // Low A1 noir hum
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 140;
    subGain.gain.value = 0.22;

    this.droneOsc.connect(this.droneFilter);
    this.droneFilter.connect(subGain);
    subGain.connect(this.masterGain);
    this.droneOsc.start();

    this.#schedulePulse();
  }

  #schedulePulse() {
    if (!this.running) return;
    const intervalMs = Math.max(420, Math.round(1400 - this.tension * 920));
    this.pulseTimer = setTimeout(() => {
      if (this.running && !this.muted && this.ctx) {
        this.#playHeartbeat();
      }
      this.#schedulePulse();
    }, intervalMs);
  }

  #playHeartbeat() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75 + this.tension * 45, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 + this.tension * 0.2, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  setTension(level) {
    this.tension = Math.min(1, Math.max(0, level));
    if (this.droneFilter && this.ctx) {
      this.droneFilter.frequency.setTargetAtTime(120 + this.tension * 340, this.ctx.currentTime, 0.2);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setVolume(vol) {
    this.volume = Math.min(1, Math.max(0, Number(vol)));
    if (!this.muted && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  playCue(type = 'alert') {
    if (this.muted || !this.#ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type === 'danger' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(type === 'danger' ? 420 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(type === 'danger' ? 210 : 880, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  stop() {
    this.running = false;
    clearTimeout(this.pulseTimer);
    try {
      this.droneOsc?.stop();
    } catch {
      // ignore
    }
    this.droneOsc = null;
  }
}

export const soundEngine = new NoirSoundEngine();
