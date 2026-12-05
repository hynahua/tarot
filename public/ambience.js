// Shop atmosphere: door bell, soft background music, small sound effects and
// phone vibration. Every sound is synthesised live with the Web Audio API, so
// there are no audio files and nothing third-party to license.
//
// Browsers only allow sound after the visitor taps something, so nothing plays
// until unlock() is called from a tap (the "step inside" door).
const SOUND_KEY = "tarot-sound"; // "on" | "off"

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

let ctx = null;
let master, sfxBus, musicBus, reverb;
let enabled = store.get(SOUND_KEY) !== "off";
let music = null; // running background-music scheduler

export const soundOn = () => enabled;

function setup() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 1 : 0;
  // Gentle limiter so overlapping chimes never clip.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);

  reverb = ctx.createConvolver();
  reverb.buffer = impulse(3.2, 2.4);
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  reverb.connect(wet).connect(master);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.9;
  sfxBus.connect(master);
  sfxBus.connect(reverb);

  musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  musicBus.connect(master);
  musicBus.connect(reverb);

  // Pause everything while the app is in the background (phone locked, tab switched).
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { ctx.suspend(); keepAlive(false); }
    else if (enabled) { ctx.resume().catch(() => {}); keepAlive(true); }
  });
  // Phones may refuse resume() outside a tap (and iOS "interrupts" audio after a
  // call or another app), so any later tap brings the sound back.
  for (const ev of ["touchend", "click"]) {
    document.addEventListener(ev, () => {
      if (enabled && ctx.state !== "running") { ctx.resume().catch(() => {}); keepAlive(true); }
    }, { capture: true, passive: true });
  }
  return ctx;
}

// Synthetic room reverb: stereo noise with an exponential tail.
function impulse(seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

// One sine partial with a fast attack and exponential decay.
function partial(dest, freq, at, peak, decay, type = "sine") {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + decay + 0.05);
}

// A small brass bell: inharmonic partials, the higher ones dying faster.
function bell(at, f, vol, dest = sfxBus) {
  const parts = [[1, 1, 1.6], [2.76, 0.5, 0.9], [5.4, 0.28, 0.5], [8.93, 0.14, 0.3], [0.5, 0.18, 1.2]];
  for (const [ratio, amp, dec] of parts) partial(dest, f * ratio, at, vol * amp, dec);
}

// Soft music-box note (used for picks and the background melody).
function chimeNote(at, f, vol, dest = sfxBus, len = 1.8) {
  partial(dest, f, at, vol, len);
  partial(dest, f * 2, at, vol * 0.25, len * 0.5);
  partial(dest, f * 3.01, at, vol * 0.08, len * 0.25);
}

const now = () => ctx.currentTime + 0.01;
// Sounds may be scheduled while the context is still waking up from a tap
// (resume() is asynchronous on phones); they play as soon as it runs.
const ready = () => ctx && enabled && ctx.state !== "closed";

// ---------- iPhone silent switch ----------
// iOS treats Web Audio as "ambient" sound, which the ring/silent switch mutes, so
// most iPhones heard nothing. Marking the page as media playback fixes that:
// navigator.audioSession on iOS 17+, and on older iOS a silent looping <audio>
// element started in the same tap. The site's own mute button still works.
let silentEl = null;
function silentWavUrl() {
  const rate = 8000, n = rate / 2; // half a second of silence
  const b = new DataView(new ArrayBuffer(44 + n));
  const str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); b.setUint32(4, 36 + n, true); str(8, "WAVE"); str(12, "fmt ");
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true);
  str(36, "data"); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}
const isIOS = () => /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
function keepAlive(on) {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  if (!isIOS() || navigator.audioSession) return;
  if (on) {
    if (!silentEl) {
      silentEl = new Audio(silentWavUrl());
      silentEl.loop = true;
      silentEl.setAttribute("playsinline", "");
    }
    silentEl.play().catch(() => {});
  } else silentEl?.pause();
}

// ---------- public sounds ----------

// "叮铃铃": the bell over the shop door, struck a few times as the door swings.
export function doorBell() {
  if (!ready()) return;
  const t = now();
  const hits = [[0, 1568, 0.32], [0.13, 1760, 0.26], [0.29, 1568, 0.2], [0.5, 1760, 0.13], [0.78, 1568, 0.07]];
  for (const [dt, f, v] of hits) bell(t + dt, f * (1 + (Math.random() - 0.5) * 0.004), v);
}

export function sfx(kind) {
  if (!ready()) return;
  const t = now();
  if (kind === "lift") chimeNote(t, 1318.5, 0.05, sfxBus, 0.5);
  else if (kind === "pick") { chimeNote(t, 1174.7, 0.11); chimeNote(t + 0.07, 1760, 0.06); }
  else if (kind === "flip") [1568, 1975.5, 2349.3].forEach((f, i) => chimeNote(t + i * 0.06, f, 0.05, sfxBus, 1.2));
  else if (kind === "ready") [587.3, 880, 1174.7, 1480].forEach((f, i) => chimeNote(t + i * 0.12, f, 0.08, sfxBus, 2.6));
}

// A soft rising (in) or falling (out) swell that follows the breathing guide.
export function breath(dir, seconds) {
  if (!ready()) return;
  const t = now();
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last; } // brown-ish noise
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass"; f.Q.value = 0.8;
  const [lo, hi] = dir === "in" ? [300, 900] : [900, 250];
  f.frequency.setValueAtTime(lo, t);
  f.frequency.exponentialRampToValueAtTime(hi, t + seconds);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.9, t + seconds * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t);
  src.stop(t + seconds + 0.05);
}

// ---------- background music ----------
// A slow, generative piece in D dorian: a warm pad that drifts through four
// chords, with sparse music-box notes on top. Never repeats exactly.
const CHORDS = [
  [146.83, 220, 261.63, 329.63], // Dm9 colour: D A C E
  [116.54, 174.61, 220, 293.66], // Bbmaj7: Bb F A D
  [87.31, 130.81, 164.81, 220], // Fmaj7: F C E A
  [130.81, 196, 220, 293.66], // C6/9: C G A D
];
const MELODY = [587.33, 698.46, 783.99, 880, 1046.5, 1174.66, 1396.91]; // D F G A C D F
const CHORD_SECONDS = 14;

function padChord(freqs, at, len) {
  const filt = ctx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.value = 1100; // phone speakers lose most of the pad below this
  filt.Q.value = 0.3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(0.06, at + 4);
  g.gain.setValueAtTime(0.06, at + len - 1);
  g.gain.linearRampToValueAtTime(0.0001, at + len + 4);
  filt.connect(g).connect(musicBus);
  for (const f of freqs) {
    for (const det of [-5, 5]) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(filt);
      o.start(at);
      o.stop(at + len + 4.1);
    }
  }
}

function startMusic() {
  if (music || !ctx) return;
  let chord = 0;
  let nextChord = ctx.currentTime + 0.2;
  let nextNote = ctx.currentTime + 3;
  const tick = () => {
    const horizon = ctx.currentTime + 2;
    while (nextChord < horizon) {
      padChord(CHORDS[chord % CHORDS.length], nextChord, CHORD_SECONDS);
      chord++;
      nextChord += CHORD_SECONDS;
    }
    while (nextNote < horizon) {
      const f = MELODY[Math.floor(Math.random() * MELODY.length)];
      chimeNote(nextNote, f, 0.05 + Math.random() * 0.025, musicBus, 2.6);
      if (Math.random() < 0.3) chimeNote(nextNote + 0.35, MELODY[Math.floor(Math.random() * MELODY.length)], 0.025, musicBus, 2.6);
      nextNote += 2.2 + Math.random() * 4;
    }
  };
  tick();
  music = setInterval(tick, 500);
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
  musicBus.gain.linearRampToValueAtTime(1, ctx.currentTime + 3);
}

// ---------- on / off ----------

// Call from a tap. Starts audio (if the visitor has sound on) and rings the door bell.
// bell: false when the visitor is already inside (a reload in the same visit).
export function unlock({ quiet = false, bell = true } = {}) {
  if (quiet) setSound(false);
  if (!setup()) return;
  if (enabled) keepAlive(true);
  try { ctx.resume()?.catch?.(() => {}); } catch {}
  // iOS needs a sound started inside the tap itself; a silent blip does it.
  partial(master, 440, ctx.currentTime, 0.0001, 0.01);
  if (enabled) { if (bell) doorBell(); startMusic(); }
}

export function setSound(on) {
  enabled = Boolean(on);
  store.set(SOUND_KEY, enabled ? "on" : "off");
  if (!ctx && (!enabled || !setup())) return;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(master.gain.value, t);
  master.gain.linearRampToValueAtTime(enabled ? 1 : 0, t + 0.4);
  keepAlive(enabled);
  if (enabled) { ctx.resume().catch(() => {}); startMusic(); }
}

// ---------- vibration ----------
// Android browsers support navigator.vibrate. iPhone Safari does not; on iOS 18+
// toggling a hidden "switch" checkbox during a tap gives a light tap instead.
let iosSwitch = null;
export function haptic(pattern = 12) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch {} return; }
  if (!isIOS()) return;
  if (!iosSwitch) {
    iosSwitch = document.createElement("label");
    iosSwitch.setAttribute("aria-hidden", "true");
    iosSwitch.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    iosSwitch.appendChild(input);
    document.body.appendChild(iosSwitch);
  }
  iosSwitch.click();
}
