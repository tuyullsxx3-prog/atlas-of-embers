// Procedural WebAudio: every sound is synthesized, no audio files ship.
// A soft two-oscillator drone under the halls, plucked notes for pickups,
// a low thud for warden hits and a small fanfare for the waygate.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startDrone();
    return true;
  }

  function startDrone() {
    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    for (const freq of [73.42, 110, 146.83]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.018;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();
    filter.connect(gain);
    gain.connect(master);
  }

  function tone(freq, { type = 'sine', dur = 0.25, vol = 0.2, delay = 0, slide = 0 } = {}) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    play(event) {
      if (event === 'key') { tone(880, { dur: 0.3, vol: 0.22 }); tone(1318, { dur: 0.42, vol: 0.18, delay: 0.09 }); }
      else if (event === 'oil') tone(659, { type: 'triangle', dur: 0.3, vol: 0.16 });
      else if (event === 'flare') tone(1568, { dur: 0.5, vol: 0.14, slide: -900 });
      else if (event === 'hurt') { tone(140, { type: 'sawtooth', dur: 0.32, vol: 0.24, slide: -70 }); tone(70, { dur: 0.4, vol: 0.3 }); }
      else if (event === 'sealed') tone(196, { type: 'square', dur: 0.18, vol: 0.07 });
      else if (event === 'gate-open') [523, 659, 784, 1046].forEach((f, i) => tone(f, { dur: 0.55, vol: 0.16, delay: i * 0.11 }));
      else if (event === 'clear' || event === 'victory') {
        [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.7, vol: 0.18, delay: i * 0.13 }));
      } else if (event === 'gameover') [330, 262, 196, 131].forEach((f, i) => tone(f, { dur: 0.6, vol: 0.16, delay: i * 0.18 }));
      else if (event === 'step') tone(180 + Math.random() * 40, { type: 'triangle', dur: 0.05, vol: 0.025 });
      else if (event === 'click') tone(740, { type: 'triangle', dur: 0.08, vol: 0.1 });
    },
  };
}
