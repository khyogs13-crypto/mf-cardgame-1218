// ASHLEDGER feel: ember particles on a canvas, floating numbers, screen
// shake and synthesized WebAudio (no audio files, no network). Feedback
// lands in four channels at once: motion, number, sound and banner text.

const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let audioCtx = null;
let muted = false;
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur = 0.12, type = 'sine', gain = 0.08, slideTo = null) {
  if (muted || typeof AudioContext === 'undefined') return;
  try {
    audioCtx = audioCtx || new AudioContext();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    amp.gain.setValueAtTime(gain, audioCtx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch { /* sound is decoration; never break the duel for it */ }
}

export const sfx = {
  play: () => tone(520, 0.1, 'triangle', 0.07, 780),
  hit: () => tone(160, 0.18, 'sawtooth', 0.09, 70),
  shield: () => tone(330, 0.14, 'sine', 0.07, 440),
  heal: () => { tone(587, 0.12); setTimeout(() => tone(880, 0.16), 90); },
  burn: () => tone(220, 0.3, 'sawtooth', 0.05, 55),
  harmony: () => { tone(659, 0.12); setTimeout(() => tone(988, 0.2), 80); },
  denied: () => tone(140, 0.12, 'square', 0.05),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle'), i * 160)),
};

/** Floating combat text over a table anchor: -8, +6 shield, HARMONY +3. */
export function floatText(layer, text, kind, xPercent = 50, yPercent = 42) {
  const el = document.createElement('div');
  el.className = `floater floater-${kind}`;
  el.textContent = text;
  el.style.left = `${xPercent}%`;
  el.style.top = `${yPercent}%`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), reducedMotion() ? 400 : 1400);
}

export function shakeTable(el, strength = 1) {
  if (reducedMotion()) return;
  el.classList.remove('shake');
  void el.offsetWidth; // restart the animation
  el.style.setProperty('--shake', `${strength * 6}px`);
  el.classList.add('shake');
}

/** Ambient embers drifting up behind the table; dt-scaled, capped count. */
export function startEmberField(canvas) {
  const ctx = canvas.getContext('2d');
  let motes = [];
  let last = performance.now();
  let raf = 0;
  const resize = () => {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    const count = reducedMotion() ? 0 : Math.min(70, Math.floor(canvas.width / 18));
    motes = Array.from({ length: count }, () => spawn(canvas, true));
  };
  const spawn = (c, anywhere = false) => ({
    x: Math.random() * c.width,
    y: anywhere ? Math.random() * c.height : c.height + 6,
    r: 1 + Math.random() * 2.4,
    vy: 14 + Math.random() * 30,
    sway: Math.random() * Math.PI * 2,
    hue: 18 + Math.random() * 30,
  });
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const m of motes) {
      m.y -= m.vy * dt;
      m.sway += dt * 1.6;
      m.x += Math.sin(m.sway) * 12 * dt;
      if (m.y < -8) Object.assign(m, spawn(canvas));
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${m.hue} 90% 62% / 0.55)`;
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  };
  resize();
  addEventListener('resize', resize);
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
}

/** A burst of sparks where a card lands. */
export function sparkBurst(layer, xPercent, yPercent, color = '#ffb347', count = 14) {
  if (reducedMotion()) return;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'spark';
    const angle = (i / count) * Math.PI * 2;
    const dist = 40 + Math.random() * 70;
    el.style.left = `${xPercent}%`;
    el.style.top = `${yPercent}%`;
    el.style.background = color;
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 750);
  }
}
