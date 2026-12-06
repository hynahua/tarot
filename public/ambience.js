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
// Four generative pieces the visitor can choose between (all synthesised here,
// so there is nothing to license). Each never repeats exactly. Switching
// crossfades: the old piece fades out while the new one fades in.
const MUSIC_KEY = "tarot-music";
export const TRACKS = ["starlight", "bowls", "harp", "rain"];
let track = TRACKS.includes(store.get(MUSIC_KEY)) ? store.get(MUSIC_KEY) : "starlight";
export const currentTrack = () => track;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Warm detuned-triangle pad for one chord, faded in and out.
function padChord(freqs, at, len, dest, vol = 0.06, cutoff = 1100) {
  const filt = ctx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.value = cutoff; // phone speakers lose most of the pad below this
  filt.Q.value = 0.3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 4);
  g.gain.setValueAtTime(vol, at + len - 1);
  g.gain.linearRampToValueAtTime(0.0001, at + len + 4);
  filt.connect(g).connect(dest);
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

// A singing bowl: a few inharmonic partials with slow beating and a long ring.
function bowl(at, f, vol, dest) {
  for (const [ratio, amp, dec] of [[1, 1, 9], [2.71, 0.45, 6], [5.15, 0.18, 3.5], [8.4, 0.06, 2]]) {
    partial(dest, f * ratio, at, vol * amp, dec);
    partial(dest, f * ratio * 1.004, at, vol * amp * 0.6, dec * 0.9); // the slow "wah-wah" beat
  }
}

// A plucked harp string: bright attack that mellows as it rings.
function pluck(at, f, vol, dest, len = 3) {
  const filt = ctx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.setValueAtTime(f * 6, at);
  filt.frequency.exponentialRampToValueAtTime(f * 1.5, at + len * 0.6);
  filt.connect(dest);
  partial(filt, f, at, vol, len, "triangle");
  partial(filt, f * 2, at, vol * 0.35, len * 0.5);
  partial(filt, f * 3, at, vol * 0.12, len * 0.3);
}

// A soft felt-piano note: mostly fundamental, a little warmth on top.
function softKey(at, f, vol, dest, len = 4) {
  partial(dest, f, at, vol, len);
  partial(dest, f * 2.001, at, vol * 0.3, len * 0.6, "triangle");
  partial(dest, f * 3, at, vol * 0.08, len * 0.35);
}

function noiseBuffer(seconds, smooth) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * smooth + (Math.random() * 2 - 1) * (1 - smooth); d[i] = last; }
  }
  return buf;
}

// Each piece: make(dest) returns { tick(horizon), stop(at) }.
const PIECES = {
  // 星夜: the original. Pad drifting through four chords in D dorian, music-box notes on top.
  starlight(dest) {
    const CHORDS = [
      [146.83, 220, 261.63, 329.63], // Dm9 colour: D A C E
      [116.54, 174.61, 220, 293.66], // Bbmaj7
      [87.31, 130.81, 164.81, 220], // Fmaj7
      [130.81, 196, 220, 293.66], // C6/9
    ];
    const MELODY = [587.33, 698.46, 783.99, 880, 1046.5, 1174.66, 1396.91];
    let chord = 0, nextChord = now() + 0.2, nextNote = now() + 3;
    return {
      tick(h) {
        while (nextChord < h) { padChord(CHORDS[chord++ % CHORDS.length], nextChord, 14, dest); nextChord += 14; }
        while (nextNote < h) {
          chimeNote(nextNote, pick(MELODY), 0.05 + Math.random() * 0.025, dest, 2.6);
          if (Math.random() < 0.3) chimeNote(nextNote + 0.35, pick(MELODY), 0.025, dest, 2.6);
          nextNote += 2.2 + Math.random() * 4;
        }
      },
    };
  },

  // 颂钵: a low hum with singing bowls struck now and then. Meditative, slow.
  bowls(dest) {
    const hum = ctx.createGain();
    hum.gain.value = 0;
    hum.gain.linearRampToValueAtTime(0.035, now() + 6);
    hum.connect(dest);
    const oscs = [];
    for (const [f, det] of [[110, -3], [110, 3], [164.81, 0], [220, 2]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f; o.detune.value = det;
      o.connect(hum); o.start(); oscs.push(o);
    }
    const BOWLS = [220, 261.63, 293.66, 329.63, 392]; // A C D E G: pentatonic
    let next = now() + 0.5;
    return {
      tick(h) {
        while (next < h) {
          bowl(next, pick(BOWLS), 0.07 + Math.random() * 0.03, dest);
          next += 5 + Math.random() * 5;
        }
      },
      stop(at) { for (const o of oscs) o.stop(at); },
    };
  },

  // 竖琴: slow rolling harp arpeggios over a quiet pad, in A minor.
  harp(dest) {
    const CHORDS = [
      [220, 261.63, 329.63, 440, 523.25], // Am
      [174.61, 220, 261.63, 349.23, 440], // F
      [130.81, 196, 261.63, 329.63, 392], // C
      [196, 246.94, 293.66, 392, 493.88], // G
    ];
    let chord = 0, bar = now() + 0.3;
    const BAR = 8;
    return {
      tick(h) {
        while (bar < h) {
          const notes = CHORDS[chord++ % CHORDS.length];
          padChord(notes.slice(0, 3).map((f) => f / 2), bar, BAR, dest, 0.03, 700);
          const up = [...notes, notes[2] * 2];
          const order = Math.random() < 0.5 ? up : [...up.slice(0, 4), ...up.slice(0, 4).reverse()];
          order.forEach((f, i) => pluck(bar + i * 0.42 + Math.random() * 0.03, f, 0.06 - i * 0.004, dest));
          if (Math.random() < 0.6) pluck(bar + 5.2, pick(notes.slice(2)) * 2, 0.035, dest, 3.5);
          bar += BAR;
        }
      },
    };
  },

  // 雨夜: soft rain against the window, with a few slow felt-piano notes.
  rain(dest) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(4, 0.6);
    src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 500;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5000;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.12, now() + 5);
    src.connect(hp).connect(lp).connect(g).connect(dest);
    src.start();
    const CHORDS = [
      [130.81, 196, 246.94, 329.63], // Cmaj7
      [110, 164.81, 196, 261.63], // Am7
      [87.31, 130.81, 220, 329.63], // Fmaj7
      [98, 146.83, 220, 293.66], // G sus
    ];
    const TOP = [523.25, 587.33, 659.25, 783.99, 880];
    let chord = 0, bar = now() + 1.5, drop = now() + 0.5;
    return {
      tick(h) {
        while (bar < h) {
          const c = CHORDS[chord++ % CHORDS.length];
          c.forEach((f, i) => softKey(bar + i * 0.18, f, 0.045, dest, 5));
          softKey(bar + 2.5 + Math.random(), pick(TOP), 0.035, dest, 4);
          if (Math.random() < 0.5) softKey(bar + 5 + Math.random(), pick(TOP), 0.028, dest, 4);
          bar += 9;
        }
        while (drop < h) { // a heavier drop on the sill now and then
          partial(dest, 1800 + Math.random() * 1600, drop, 0.012, 0.05);
          drop += 0.15 + Math.random() * 1.2;
        }
      },
      stop(at) { src.stop(at); },
    };
  },
};

// Evens out loudness between pieces (measured RMS; starlight is the reference).
const LEVEL = { starlight: 1, bowls: 1.7, harp: 2.1, rain: 2.4 };

function startMusic() {
  if (music || !ctx) return;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(musicBus);
  const piece = PIECES[track](gain);
  const tick = () => piece.tick(ctx.currentTime + 2);
  tick();
  const timer = setInterval(tick, 500);
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(LEVEL[track], t + 2.5);
  music = { gain, piece, timer };
  musicBus.gain.cancelScheduledValues(t);
  musicBus.gain.setValueAtTime(musicBus.gain.value, t);
  musicBus.gain.linearRampToValueAtTime(1, t + 3);
}

function stopMusic() {
  if (!music) return;
  const { gain, piece, timer } = music;
  music = null;
  clearInterval(timer);
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.linearRampToValueAtTime(0, t + 1.8);
  piece.stop?.(t + 2);
  setTimeout(() => gain.disconnect(), 8000); // let scheduled notes run out silently
}

// Choose a piece. Called from a tap, so it also turns sound on to let the
// visitor hear what they picked.
export function setTrack(id) {
  if (!TRACKS.includes(id)) return;
  track = id;
  store.set(MUSIC_KEY, id);
  if (!setup()) return;
  stopMusic();
  if (!enabled) { setSound(true); return; }
  keepAlive(true);
  try { ctx.resume()?.catch?.(() => {}); } catch {}
  startMusic();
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
// toggling a hidden "switch" checkbox during a tap gives a light system tap
// instead (one tap per "on" step of the pattern).
let iosSwitch = null;
function iosTap() {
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
export function haptic(pattern = 20) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch {} return; }
  if (!isIOS()) return;
  const steps = Array.isArray(pattern) ? pattern : [pattern];
  let at = 0;
  steps.forEach((ms, i) => {
    if (i % 2 === 0) { if (at === 0) iosTap(); else setTimeout(iosTap, at); }
    at += ms;
  });
}
