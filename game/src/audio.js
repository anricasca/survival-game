// Ember Vale — sound effects and campfire ambience, all synthesised with WebAudio.
// No audio files, no network: every sound is built from oscillators and noise.

import { EVENT_BITE, EVENT_BUILD, EVENT_CHOP, EVENT_DAWN, EVENT_DENIED, EVENT_EAT, EVENT_HOWL, EVENT_OVER, EVENT_PICKUP, EVENT_SWING, EVENT_WOLF_FLEE } from './world.js';

/** Create the audio layer; it stays silent until the first user gesture. */
export function createAudio() {
  let ctx = null;
  let muted = false;
  let crackleTimer = null;
  let crackleGain = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // Campfire crackle: looped filtered noise, quiet.
      const len = ctx.sampleRate * 1.2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.0;
      src.connect(filter);
      filter.connect(crackleGain);
      crackleGain.connect(ctx.destination);
      src.start();
      crackleTimer = setInterval(() => {
        if (!ctx || muted) return;
        // Random pops: short gain bursts.
        const t = ctx.currentTime;
        crackleGain.gain.cancelScheduledValues(t);
        crackleGain.gain.setValueAtTime(0.012, t);
        crackleGain.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
        crackleGain.gain.exponentialRampToValueAtTime(0.012, t + 0.12);
      }, 260);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, freq) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 1200;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t);
  }

  function play(event) {
    if (muted) return;
    switch (event) {
      case EVENT_CHOP:
        noise(0.09, 0.25, 900);
        tone(160, 0.08, 'triangle', 0.18, 90);
        break;
      case EVENT_PICKUP:
        tone(660, 0.09, 'sine', 0.2, 990);
        break;
      case EVENT_EAT:
        tone(300, 0.08, 'triangle', 0.18, 220);
        setTimeout(() => tone(260, 0.08, 'triangle', 0.16, 180), 90);
        break;
      case EVENT_BUILD:
        tone(220, 0.12, 'square', 0.12, 330);
        setTimeout(() => tone(330, 0.14, 'square', 0.12, 440), 110);
        break;
      case EVENT_DENIED:
        tone(140, 0.16, 'sawtooth', 0.1, 110);
        break;
      case EVENT_SWING:
        noise(0.12, 0.16, 2400);
        break;
      case EVENT_BITE:
        tone(110, 0.25, 'sawtooth', 0.25, 60);
        noise(0.15, 0.2, 700);
        break;
      case EVENT_HOWL:
        tone(420, 0.9, 'sine', 0.1, 640);
        setTimeout(() => tone(520, 0.7, 'sine', 0.08, 380), 500);
        break;
      case EVENT_DAWN:
        tone(523, 0.2, 'sine', 0.16);
        setTimeout(() => tone(659, 0.2, 'sine', 0.16), 160);
        setTimeout(() => tone(784, 0.35, 'sine', 0.16), 320);
        break;
      case EVENT_WOLF_FLEE:
        tone(300, 0.3, 'sine', 0.12, 520);
        break;
      case EVENT_OVER:
        tone(220, 0.5, 'triangle', 0.2, 110);
        setTimeout(() => tone(165, 0.8, 'triangle', 0.18, 82), 400);
        break;
      default:
        break;
    }
  }

  return {
    play,
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (crackleGain && ctx) crackleGain.gain.value = muted ? 0 : 0.012;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
