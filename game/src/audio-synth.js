// ASHEN BANNER — synthesised WebAudio SFX (no audio files). Starts lazily on
// the first user interaction; M toggles mute.
'use strict';
AB.audio = { ctx: null, muted: false,
  ensureAudio() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* silent */ } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  tone(freq, dur, type, vol, slideTo) { if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur); },
  noise(dur, vol, freq) { if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900;
    const g = this.ctx.createGain(); g.gain.value = vol || 0.15;
    src.connect(f).connect(g).connect(this.ctx.destination); src.start(t); },
  playSfx(name) { this.ensureAudio(); if (!this.ctx || this.muted) return;
    if (name === 'move') this.noise(0.09, 0.05, 500);
    else if (name === 'select') this.tone(660, 0.07, 'triangle', 0.07);
    else if (name === 'hit') { this.noise(0.16, 0.22, 1400); this.tone(180, 0.16, 'square', 0.1, 70); }
    else if (name === 'crit') { this.noise(0.25, 0.28, 2000); this.tone(880, 0.2, 'sawtooth', 0.1, 220); }
    else if (name === 'miss') this.noise(0.18, 0.1, 2600);
    else if (name === 'heal') { this.tone(523, 0.18, 'sine', 0.1); setTimeout(() => this.tone(784, 0.24, 'sine', 0.1), 110); }
    else if (name === 'fire') { this.noise(0.4, 0.2, 600); this.tone(140, 0.35, 'sawtooth', 0.07, 60); }
    else if (name === 'death') this.tone(320, 0.4, 'triangle', 0.12, 60);
    else if (name === 'victory') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.32, 'triangle', 0.12), i * 150));
    else if (name === 'defeat') [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.36, 'triangle', 0.12), i * 180));
  } };
