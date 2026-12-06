// 听心 (Ascolta) tarot front end: ask → shuffle & draw → flip → stream AI reading.
import * as i18n from "./i18n.js";
import { t, cardName, cardAltName, cardSide, cardImagery } from "./i18n.js";
import * as amb from "./ambience.js";

// Topic, spread, guide and card-back text in the current language (see i18n.js).
let TOPICS, SPREADS, TOPIC_GUIDE, BACKS;
function loadLangData() {
  TOPICS = i18n.topics();
  SPREADS = i18n.spreads();
  TOPIC_GUIDE = i18n.topicGuide();
  BACKS = i18n.backs();
}
loadLangData();

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const $ = (id) => document.getElementById(id);
// Card backs. "classic" is the CSS-drawn original; the rest are images in /backs.
// The back each topic gets when the user leaves the choice on "随主题".
const TOPIC_BACK = {
  general: "classic", love: "velvet", career: "compass", money: "geometry", people: "stars", health: "moon",
};
const BACK_KEY = "tarot-card-back";

const state = { topic: "general", spread: "timeline", question: "", deck: [], picks: [] };
let CARDS = [];
let CARD_BY_ID = new Map();

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  remove(k) { try { localStorage.removeItem(k); } catch {} },
};

// ---------- random ----------
function randInt(n) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}
function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- sky ----------
function makeStars() {
  const field = $("starfield");
  const n = window.innerWidth < 600 ? 70 : 130;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    const size = Math.random() < 0.85 ? 1 + Math.random() : 2 + Math.random() * 1.5;
    s.className = "star" + (Math.random() < 0.15 ? " gold" : "");
    s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${size}px;height:${size}px;--d:${3 + Math.random() * 5}s;--delay:${-Math.random() * 6}s`;
    field.appendChild(s);
  }
}

// ---------- step 1: ask ----------
function radioGroup(el, onPick) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[role=radio]");
    if (!b) return;
    el.querySelectorAll("[role=radio]").forEach((c) => c.setAttribute("aria-checked", String(c === b)));
    onPick(b.dataset.key);
  });
}

function renderOptions() {
  renderTopicsAndSpreads();
  renderBacks();
  renderGuide();
}

function renderTopicsAndSpreads() {
  $("topics").innerHTML = Object.entries(TOPICS).map(([k, [label, ico]]) =>
    `<button type="button" class="chip" role="radio" data-key="${k}" aria-checked="${k === state.topic}"><span class="ico">${ico}</span>${label}</button>`,
  ).join("");
  $("spreads").innerHTML = Object.entries(SPREADS).map(([k, s]) => {
    const n = s.positions.length;
    return `<button type="button" class="spread-opt" role="radio" data-key="${k}" aria-checked="${k === state.spread}">${spreadIcon(k)}<b>${s.name}</b><small>${n === 1 ? t("cardsCountOne") : t("cardsCount", { n })} · ${s.desc}</small></button>`;
  }).join("");
}

// Spread picker icons. One, three and three cards are small gilded cards drawn in
// SVG (gradients live in the hidden <svg> at the top of index.html); the Celtic
// Cross is a fan of ten real card backs, so it follows the chosen back.
function miniCard(x, y, w, h) {
  const cx = x + w / 2, cy = y + h / 2, st = w * 0.44;
  return `<rect class="c" x="${x}" y="${y}" width="${w}" height="${h}" rx="1.6"/>` +
    `<rect class="ci" x="${x + 1.6}" y="${y + 1.6}" width="${w - 3.2}" height="${h - 3.2}" rx=".8"/>` +
    `<use href="#sg-star" class="cs" x="${cx - st / 2}" y="${cy - st / 2}" width="${st}" height="${st}"/>`;
}
const SPREAD_ICON = {
  single: () => `<circle cx="30" cy="24" r="20" fill="url(#sg-glow)"/>` + miniCard(22, 9, 16, 28),
  timeline: () => miniCard(6, 12, 13, 22) + miniCard(23.5, 12, 13, 22) + miniCard(41, 12, 13, 22) +
    `<path class="ln" d="M8 40H52M48 37.5L52 40L48 42.5"/>`,
  advice: () => miniCard(5, 15, 13, 22) + miniCard(23.5, 6, 13, 22) + miniCard(42, 15, 13, 22) +
    `<use href="#sg-star" class="cs" x="19" y="40" width="4" height="4"/><use href="#sg-star" class="cs" x="28" y="42" width="4" height="4"/><use href="#sg-star" class="cs" x="37" y="40" width="4" height="4"/>`,
};
function spreadIcon(key) {
  if (SPREAD_ICON[key]) return `<svg class="s-ico" viewBox="0 0 60 48" aria-hidden="true">${SPREAD_ICON[key]()}</svg>`;
  const n = SPREADS[key].positions.length, max = 42;
  const fan = Array.from({ length: n }, (_, i) =>
    `<span class="fc" style="--a:${(n === 1 ? 0 : -max + (2 * max * i) / (n - 1)).toFixed(1)}deg"><span class="back"></span></span>`).join("");
  return `<span class="s-ico fan" aria-hidden="true">${fan}</span>`;
}

// Listeners are bound once; the option buttons are re-rendered when the language changes.
function bindOptions() {
  radioGroup($("topics"), (k) => { state.topic = k; renderGuide(); applyBack(); });
  radioGroup($("backs"), (k) => { store.set(BACK_KEY, k); applyBack(); });
  $("examples").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ex]");
    if (!b) return;
    const q = $("question");
    q.value = b.dataset.ex;
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
    updateExamples();
  });
  $("question").addEventListener("input", updateExamples);
  radioGroup($("spreads"), (k) => (state.spread = k));
}

// Card-back picker: "auto" follows the topic, anything else is pinned and remembered.
function backPref() {
  const v = store.get(BACK_KEY);
  return v && (v === "auto" || BACKS[v]) ? v : "auto";
}
function renderBacks() {
  const pref = backPref();
  const opt = (k, label, back) =>
    `<button type="button" class="back-opt" role="radio" data-key="${k}" aria-checked="${k === pref}">` +
    `<span class="thumb" data-back="${back}"><span class="back"></span></span><small>${label}</small></button>`;
  $("backs").innerHTML = opt("auto", t("followTopic"), "auto") +
    Object.entries(BACKS).map(([k, label]) => opt(k, label, k)).join("");
  applyBack();
}
function applyBack() {
  const pref = backPref();
  const back = pref === "auto" ? TOPIC_BACK[state.topic] : pref;
  document.documentElement.dataset.back = back;
  // The "随主题" thumbnail previews the back the current topic would get.
  const auto = document.querySelector('.back-opt [data-back="auto"]');
  if (auto) auto.dataset.show = TOPIC_BACK[state.topic];
  $("back-note").textContent = pref === "auto"
    ? t("backAuto", { topic: TOPICS[state.topic][0], back: BACKS[back] })
    : t("backFixed", { back: BACKS[back] });
}

// Topic-specific tip, placeholder and tappable example questions.
function renderGuide() {
  const g = TOPIC_GUIDE[state.topic];
  $("q-guide").textContent = g.tip;
  $("question").placeholder = `${g.ph}\n${t("leaveEmpty")}`;
  $("examples").innerHTML = `<span class="ex-label">${t("tryAsking")}</span>` +
    g.ex.map((q) => `<button type="button" class="ex" data-ex="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join("");
  updateExamples();
}

// Examples only help when the box is empty or holds an example; hide them
// once the user writes their own question so a tap can't wipe it out.
function updateExamples() {
  const v = $("question").value.trim();
  const own = v && !i18n.allExamples().includes(v);
  $("examples").hidden = Boolean(own);
}

function showStep(id) {
  if (id !== "step-calm") calm?.cancel();
  for (const s of ["step-gate", "step-ask", "step-calm", "step-draw", "step-reveal", "step-journal"]) $(s).hidden = s !== id;
  document.body.classList.toggle("calming", id === "step-calm"); // hide the big header so the breathing orb fits on a phone
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- step 2: draw (cards fanned in arcs) ----------
function layoutDeck() {
  const table = $("deck");
  const W = Math.min(table.clientWidth || 600, 900);
  const mobile = W < 600;
  const w = mobile ? 42 : 60;
  const h = (w * 527) / 300;
  const spread = mobile ? 16 : 20; // max rotation in degrees
  // rotated edge cards swing outwards by about h·sin(angle); keep them inside
  const pad = Math.ceil(h * Math.sin((spread * Math.PI) / 180) * 0.9);
  const sag = mobile ? 14 : 22;

  table.querySelectorAll(".arc").forEach((arc, r) => {
    const cards = [...arc.children];
    arc.style.width = `${W}px`;
    arc.style.height = `${h + sag + 14}px`;
    arc.style.marginTop = r === 0 ? "0" : `${-h * 0.3}px`;
    const step = (W - w - 2 * pad) / Math.max(cards.length - 1, 1);
    cards.forEach((c, i) => {
      const t = cards.length === 1 ? 0.5 : i / (cards.length - 1);
      const ang = -spread + 2 * spread * t;
      const drop = (1 - Math.cos((ang * Math.PI) / 180)) / (1 - Math.cos((spread * Math.PI) / 180)) * sag;
      c.style.setProperty("--w", `${w}px`);
      c.style.setProperty("--r", `${ang}deg`);
      c.style.setProperty("--y", "0px");
      c.style.left = `${pad + i * step}px`;
      c.style.bottom = `${sag - drop}px`;
    });
  });
}

async function startDraw() {
  if (!requireSignIn()) return;
  const note = $("ask-note");
  note.hidden = true;
  note.classList.remove("guard");
  const question = $("question").value.trim();
  const btn = $("btn-shuffle");
  if (btn.classList.contains("checking")) return;
  btn.classList.add("checking");
  const verdict = await screenQuestion(question);
  btn.classList.remove("checking");
  if (verdict && !verdict.ok) {
    note.textContent = verdict.message;
    note.classList.add("guard");
    note.hidden = false;
    note.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  state.question = question;
  state.tidy = tidyQuestion(state.question);
  const need = SPREADS[state.spread].positions.length;
  if ($("calm-pref").checked && !(await runCalm(question, need))) return;
  state.picks = [];
  state.deck = shuffled(CARDS).map((card) => ({ card, reversed: randInt(2) === 1 }));

  const table = $("deck");
  table.innerHTML = "";
  table.classList.add("shuffling");
  const rows = window.innerWidth < 600 ? 5 : 3;
  const per = Math.ceil(state.deck.length / rows);
  for (let r = 0; r < rows; r++) {
    const arc = document.createElement("div");
    arc.className = "arc";
    state.deck.slice(r * per, (r + 1) * per).forEach((entry, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "deck-card";
      b.style.animationDelay = `${(r * per + i) * 10}ms`;
      b.setAttribute("aria-label", t("deckCardAria", { n: r * per + i + 1 }));
      b.innerHTML = `<span class="back"></span><span class="confirm-tip">${t("confirmTip")}</span>`;
      b.onclick = (e) => { e.stopPropagation(); pick(entry, b); };
      b.disabled = true;
      arc.appendChild(b);
    });
    table.appendChild(arc);
  }

  state.preview = null;
  table.onclick = () => clearPreview();
  $("tray").innerHTML = '<span class="slot-mini"></span>'.repeat(need);
  $("draw-hint").textContent = t("shuffling");
  showStep("step-draw");
  requestAnimationFrame(layoutDeck);

  setTimeout(() => {
    table.classList.remove("shuffling");
    table.querySelectorAll(".deck-card").forEach((b) => (b.disabled = false));
    updateDrawHint(need);
  }, 1800);
}

function updateDrawHint(need) {
  const left = need - state.picks.length;
  $("draw-hint").textContent =
    left <= 0 ? t("picked")
    : state.preview ? t("tapAgain")
    : t("pickN", { need, left });
}

function clearPreview() {
  if (!state.preview) return;
  state.preview.btn.classList.remove("preview");
  state.preview = null;
  updateDrawHint(SPREADS[state.spread].positions.length);
}

// Two-step pick: first click lifts the card out as a preview, second click confirms it.
function pick(entry, btn) {
  const need = SPREADS[state.spread].positions.length;
  if (state.picks.length >= need) return;
  if (state.preview?.btn !== btn) {
    if (state.preview) state.preview.btn.classList.remove("preview");
    state.preview = { entry, btn };
    btn.classList.add("preview");
    amb.sfx("lift");
    amb.haptic(8);
    updateDrawHint(need);
    return;
  }
  btn.classList.remove("preview");
  state.preview = null;
  state.picks.push(entry);
  new Image().src = entry.card.imageHd; // warm the sharp version before the flip
  btn.classList.add("taken");
  amb.sfx(state.picks.length === need ? "ready" : "pick");
  amb.haptic(state.picks.length === need ? [20, 80, 30] : 18);
  const slot = $("tray").children[state.picks.length - 1];
  slot.classList.add("filled");
  slot.innerHTML = '<span class="back"></span>';
  updateDrawHint(need);
  if (state.picks.length === need) setTimeout(startReveal, 700);
}

// ---------- step 1.5: calm down before picking ----------
// Settle, breathe three times with the glowing orb, then "don't overthink it".
// Skippable, and can be turned off with the toggle above the shuffle button.
const CALM_KEY = "tarot-calm";
const IN_MS = 4000, OUT_MS = 5000;
let calm = null; // { phase, n, need, q, cancel }

function renderCalm() {
  if (!calm) return;
  const { phase, n, need, q } = calm;
  const title = $("calm-title"), sub = $("calm-sub"), word = $("calm-word"), count = $("calm-count");
  if (phase === "intro") {
    title.textContent = t("calmIntro");
    sub.textContent = q ? t("calmIntroQ", { q }) : t("calmIntroSub");
    word.textContent = "";
    count.textContent = "";
  } else if (phase === "in" || phase === "out") {
    title.textContent = t("breatheTitle");
    sub.textContent = t(phase === "in" ? "breatheInSub" : "breatheOutSub");
    word.textContent = t(phase === "in" ? "breatheIn" : "breatheOut");
    count.textContent = t("breathCount", { n });
  } else {
    title.textContent = t("calmReady");
    sub.textContent = need === 1 ? t("calmReadySub1") : t("calmReadySub", { need });
    word.textContent = "✦";
    count.textContent = "";
  }
}

// Resolves true when the visitor is ready (or skips), false if they leave the step.
function runCalm(question, need) {
  calm?.cancel();
  return new Promise((resolve) => {
    const orb = $("calm-orb");
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const setPhase = (phase, n = 0) => {
      calm.phase = phase; calm.n = n;
      orb.className = `orb ${phase}`;
      orb.style.setProperty("--dur", `${phase === "in" ? IN_MS : phase === "out" ? OUT_MS : 1500}ms`);
      renderCalm();
    };
    const end = (ok) => {
      if (!calm || calm.resolve !== resolve) return;
      timers.forEach(clearTimeout);
      calm = null;
      $("btn-calm-go").onclick = $("btn-calm-skip").onclick = null;
      resolve(ok);
    };
    calm = { phase: "intro", n: 0, need, q: question, resolve, cancel: () => end(false) };
    $("btn-calm-go").hidden = true;
    $("btn-calm-go").onclick = () => end(true);
    $("btn-calm-skip").onclick = () => end(true);
    setPhase("intro");
    showStep("step-calm");

    let ms = question ? 5000 : 3500;
    for (let n = 1; n <= 3; n++) {
      at(ms, () => { setPhase("in", n); amb.breath("in", IN_MS / 1000); amb.haptic(10); });
      ms += IN_MS;
      at(ms, () => { setPhase("out", n); amb.breath("out", OUT_MS / 1000); });
      ms += OUT_MS;
    }
    at(ms, () => {
      setPhase("ready");
      $("btn-calm-go").hidden = false;
      $("btn-calm-skip").hidden = true;
      amb.haptic([15, 60, 15]);
    });
  }).finally(() => { $("btn-calm-skip").hidden = false; });
}

// ---------- shop door, sound and vibration ----------
const ENTERED_KEY = "tarot-entered"; // per visit (sessionStorage)

function renderSoundBtn() {
  const on = amb.soundOn();
  const b = $("btn-sound");
  b.classList.toggle("muted", !on);
  b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", t(on ? "soundOnLabel" : "soundOff"));
  b.title = t(on ? "soundOnLabel" : "soundOff");
}

// Background-music picker: a small menu under the ♪ button. Tapping a piece
// switches to it straight away, so the visitor hears it before deciding.
function renderMusicMenu() {
  const menu = $("music-menu");
  const cur = amb.currentTrack();
  menu.innerHTML = `<p class="mm-title">${t("musicTitle")}<small>${t("musicHint")}</small></p>` +
    amb.TRACKS.map((id) => `
      <button type="button" role="menuitemradio" class="mm-item${id === cur ? " on" : ""}" aria-checked="${id === cur}" data-track="${id}">
        <span class="mm-name">${t("music_" + id)}</span>
        <span class="mm-desc">${t("music_" + id + "_d")}</span>
      </button>`).join("");
  for (const b of menu.querySelectorAll(".mm-item")) {
    b.onclick = () => {
      amb.setTrack(b.dataset.track);
      amb.haptic(15);
      renderMusicMenu();
      renderSoundBtn();
    };
  }
}

function initMusicMenu() {
  const btn = $("btn-music");
  const menu = $("music-menu");
  const show = (open) => {
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) renderMusicMenu();
  };
  btn.onclick = (e) => { e.stopPropagation(); show(menu.hidden); };
  document.addEventListener("click", (e) => {
    if (!menu.hidden && !menu.contains(e.target)) show(false);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { show(false); btn.focus(); } });
}

function initAmbience() {
  initMusicMenu();
  $("calm-pref").checked = store.get(CALM_KEY) !== "off";
  $("calm-pref").onchange = (e) => store.set(CALM_KEY, e.target.checked ? "on" : "off");
  renderSoundBtn();
  $("btn-sound").onclick = () => {
    amb.setSound(!amb.soundOn());
    renderSoundBtn();
    amb.haptic(10);
  };
  let entered = false;
  try { entered = sessionStorage.getItem(ENTERED_KEY) === "1"; } catch {}
  if (entered) {
    // Already inside this visit: start the music quietly on the first tap, no bell.
    // touchend/click, not pointerdown: iPhone only lets sound start on those.
    const first = () => {
      document.removeEventListener("touchend", first, true);
      document.removeEventListener("click", first, true);
      amb.unlock({ bell: false });
    };
    document.addEventListener("touchend", first, true);
    document.addEventListener("click", first, true);
    return;
  }
  const door = $("door");
  door.hidden = false;
  document.body.classList.add("door-open");
  const enter = (quiet) => {
    amb.unlock({ quiet });
    amb.haptic(quiet ? 20 : [35, 60, 25]); // a short "zz" as the door opens
    renderSoundBtn();
    try { sessionStorage.setItem(ENTERED_KEY, "1"); } catch {}
    door.classList.add("leaving");
    document.body.classList.remove("door-open");
    setTimeout(() => (door.hidden = true), 900);
  };
  $("btn-door").onclick = () => enter(false);
  $("btn-door-quiet").onclick = () => enter(true);
  $("btn-door").focus();
}

// ---------- step 3: reveal ----------
function startReveal(restored = false) {
  if (!restored) { state.entry = null; state.doc = null; }
  stopTranslating();
  const spread = SPREADS[state.spread];
  state.tidiedShown = null;
  renderSummary();

  const el = $("spread");
  el.className = `spread n${spread.positions.length}`;
  el.innerHTML = "";
  state.picks.forEach((entry, i) => {
    const { card, reversed } = entry;
    const slot = document.createElement("div");
    slot.className = "slot";
    slot.innerHTML = `
      <div class="pos"></div>
      <button type="button" class="flip">
        <span class="flip-inner">
          <span class="back"></span>
          <span class="face ${reversed ? "reversed" : ""}">
            <img src="${card.imageHd}" alt="">
          </span>
        </span>
      </button>
      <div class="name"></div>`;
    labelSlot(slot, i);
    const flipBtn = slot.querySelector(".flip");
    flipBtn.onclick = () => {
      if (flipBtn.classList.contains("open")) return openCardDetail(i);
      if (state.entry) return; // a saved reading: cards are already open
      flipBtn.classList.add("open");
      slot.classList.add("open");
      entry.open = true;
      amb.sfx("flip");
      amb.haptic(25); // a small tap as the card turns over
      showCardName(slot, entry);
      const allOpen = state.picks.every((p) => p.open);
      $("btn-read").disabled = !allOpen;
      $("flip-hint").textContent = allOpen ? t("allOpen") : t("flipHint");
    };
    if (restored) {
      flipBtn.classList.add("open");
      slot.classList.add("open");
      showCardName(slot, entry);
    }
    el.appendChild(slot);
  });

  $("btn-read").disabled = true;
  $("btn-read").hidden = false;
  $("flip-hint").textContent = t("flipHint");
  $("flip-hint").hidden = false;
  $("reading").hidden = true;
  $("reading").innerHTML = "";
  $("reading")._secs = null;
  $("btn-again").hidden = true;
  $("btn-to-journal").hidden = true;
  $("after").hidden = true;
  $("guest-cta").hidden = true;
  showStep("step-reveal");
  showTidiedQuestion();
}

function renderSummary() {
  const shown = state.tidiedShown ?? state.question;
  $("summary").innerHTML =
    `<p class="q" id="q-text">${escapeHtml(shown || t("overallAsk"))}</p>` +
    `<div class="meta"><span class="pill">${TOPICS[state.topic][0]}</span><span class="pill">${SPREADS[state.spread].name}</span></div>`;
  if (state.tidiedShown) $("q-text").title = t("originalWords", { q: state.question });
}

// Position label, button label and image alt text of one slot in the spread.
function labelSlot(slot, i) {
  const { card, reversed } = state.picks[i];
  slot.querySelector(".pos").innerHTML = `<b>${ROMAN[i]}</b>${escapeHtml(SPREADS[state.spread].positions[i])}`;
  slot.querySelector(".flip").setAttribute("aria-label", t("flipAria", { n: i + 1 }));
  slot.querySelector(".face img").alt = cardName(card) + (reversed ? t("reversedParen") : "");
}

const sideTag = (reversed) => `<span class="tag ${reversed ? "rev" : "up"}">${reversed ? t("reversed") : t("upright")}</span>`;

function showCardName(slot, { card, reversed }) {
  slot.querySelector(".name").innerHTML =
    `<strong>${escapeHtml(cardName(card))}${sideTag(reversed)}</strong>` +
    `<small>${escapeHtml(cardSide(card, reversed).keywords)}</small>`;
}

// ---------- card detail modal ----------
function openCardDetail(i) {
  const entry = state.picks[i];
  if (!entry) return;
  openCardInfo(entry, `${ROMAN[i]} · ${SPREADS[state.spread].positions[i]}`);
}

function openCardInfo({ card, reversed }, label) {
  const img = $("cd-img");
  img.src = card.imageHd;
  img.alt = cardName(card);
  img.classList.toggle("reversed", reversed);
  const rot = $("cd-rotate");
  rot.hidden = !reversed;
  rot.textContent = t("rotateUp");
  rot.onclick = () => {
    const flipped = img.classList.toggle("reversed");
    rot.textContent = flipped ? t("rotateUp") : t("rotateBack");
  };
  $("cd-pos").textContent = `${label} · ${reversed ? t("reversed") : t("upright")}`;
  $("cd-name").textContent = cardName(card);
  $("cd-en").textContent = cardAltName(card);
  $("cd-imagery").textContent = cardImagery(card);
  for (const [id, side, drawn] of [["cd-up", cardSide(card, false), !reversed], ["cd-rev", cardSide(card, true), reversed]]) {
    const box = $(id);
    box.classList.toggle("drawn", drawn);
    box.querySelector(".kw").textContent = side.keywords;
    box.querySelector(".mn").textContent = side.meaning;
  }
  const dlg = $("card-dialog");
  document.documentElement.classList.add("cd-lock");
  dlg.showModal();
  dlg.querySelector(".cd-grid").scrollTop = 0;
}

// ---------- question guardrail ----------
// Asks the server whether the question is fit for a reading (illegal, sexual or
// meaningless questions are turned away with a message). Returns null when the
// check can't run; the server checks again before reading, so that's safe.
async function screenQuestion(question) {
  if (!question) return null;
  try {
    const res = await fetch("/api/screen", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ question }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// ---------- tidy the (often voice-typed) question ----------
// Runs while the user is drawing; the banner swaps to the tidied text when ready.
async function tidyQuestion(question) {
  if (question.length < 8) return null;
  try {
    const res = await fetch("/api/tidy", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ question }),
    });
    if (!res.ok) return null;
    return (await res.json()).question || null;
  } catch {
    return null;
  }
}

async function showTidiedQuestion() {
  const tidied = await state.tidy;
  const el = $("q-text");
  if (!tidied || !el || tidied === state.question) return;
  el.classList.add("fade");
  setTimeout(() => {
    state.tidiedShown = tidied;
    el.textContent = tidied;
    el.title = t("originalWords", { q: state.question });
    el.classList.remove("fade");
  }, 250);
}

// ---------- reading ----------
async function requestReading() {
  const btn = $("btn-read");
  btn.disabled = true;
  const out = $("reading");
  out.hidden = false;
  out._secs = null;
  out.innerHTML = `<div class="loading-orb">${t("listening")}</div>`;
  out.scrollIntoView({ behavior: "smooth", block: "start" });

  const body = JSON.stringify({
    question: state.question,
    topic: state.topic,
    spread: state.spread,
    cards: state.picks.map((p) => ({ id: p.card.id, reversed: p.reversed })),
  });

  const askedIn = i18n.lang;
  const res = await apiPost("/api/reading", body);
  if (res.cancelled) {
    out.hidden = true;
    btn.disabled = false;
    return;
  }
  if (res.error) return showError(res.error);

  btn.hidden = true;
  $("flip-hint").hidden = true;
  state.readingInFlight = true;
  const text = await readStream(res, (s) => renderReading(out, s, true)).finally(() => (state.readingInFlight = false));
  renderReading(out, text, false);
  state.doc = { reading: text, lang: askedIn, translations: {} };
  $("btn-again").hidden = false;
  $("btn-to-journal").hidden = isGuest();
  if (isGuest()) {
    $("guest-cta").hidden = false;
  } else if (out._secs?.some((sec) => sec.heading)) {
    await saveNewEntry(state.doc);
    showAfter();
  }
  ensureLang(); // the language may have been switched while the reading was written
}

// POSTs JSON with the caller's credentials. On 401 it asks the user to sign
// in (Clerk) or for the password (before Clerk is set up), retrying after a
// password. Resolves to the Response, { cancelled: true }, or { error: message }.
async function apiPost(url, body, signal) {
  for (;;) {
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body,
        signal,
      });
    } catch {
      return { error: t("netFail") };
    }
    if (res.status === 401) {
      if (await askToSignIn()) continue;
      return { cancelled: true };
    }
    if (!res.ok) {
      let msg = t("reqFail", { status: res.status });
      const raw = await res.text().catch(() => "");
      try { msg = JSON.parse(raw).error ?? msg; } catch { if (raw) msg += `：${raw.slice(0, 200)}`; }
      return { error: msg };
    }
    return res;
  }
}

async function readStream(res, onText) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    onText(text);
  }
  return text + decoder.decode();
}

function showError(msg) {
  const out = $("reading");
  out._secs = null;
  out.innerHTML = `<div class="sec error-box">${escapeHtml(msg)}</div>`;
  $("btn-read").disabled = false;
}

// ---------- journal ----------
// Each person (identified by their password) has their own journal. It is
// saved in this browser right away (also an offline cache, kept per person),
// and synced to the server's /api/journal when cloud storage is set up.
const LEGACY_JOURNAL_KEY = "tarot-journal"; // the cache from before accounts existed
const MAX_ENTRIES = 300;
const MAX_FOLLOWUPS = 10; // keep in sync with lib/reading.js

const sync = {
  remote: null, // null unknown, true cloud, false local only
  user: store.get("tarot-user"), // whose journal this browser last opened
  chain: Promise.resolve(),
};
const journalKey = () => `tarot-journal:u:${sync.user ?? ""}`;

function loadJournal() {
  if (!sync.user) return [];
  try { return JSON.parse(localStorage.getItem(journalKey())) ?? []; } catch { return []; }
}
function saveJournal(list) {
  if (!sync.user) return false;
  try { localStorage.setItem(journalKey(), JSON.stringify(list)); return true; } catch { return false; }
}

// Calls /api/journal. Asks for the password on 401 only when `interactive`.
async function journalFetch(method, payload, interactive = false) {
  for (;;) {
    let res;
    try {
      res = await fetch("/api/journal", {
        method,
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: payload ? JSON.stringify(payload) : undefined,
      });
    } catch {
      return { error: t("netFailShort") };
    }
    if (res.status === 401) {
      if (interactive && await askToSignIn()) continue;
      return { error: t("needSignIn"), auth: true };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: data.error ?? t("serverStatus", { status: res.status }) };
    return data;
  }
}

// Takes a message key from i18n.js (and its values) so the status can be
// shown again in the other language after a switch. A value given as
// [key, values] is itself translated.
function setSyncStatus(key, vars = {}, cls = "") {
  sync.status = [key, vars, cls];
  const el = $("sync-status");
  const v = Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, Array.isArray(x) ? t(...x) : x]));
  el.textContent = t(key, v);
  el.className = `sync-status ${cls}`;
}

// Shows whose journal this is (only with accounts).
function showWho() {
  const user = auth.clerk?.user;
  $("who").hidden = !user;
  $("who-name").textContent = user ? (user.primaryEmailAddress?.emailAddress ?? user.fullName ?? "") : "";
}

// The signed-in account decides whose journal this is. When it changes,
// switch to that account's cache and close any reading of the previous one.
function setUser(id) {
  if (id === sync.user) return;
  sync.user = id;
  sync.remote = null;
  if (id) store.set("tarot-user", id); else store.remove("tarot-user");
  if (state.entry) {
    state.entry = null;
    state.doc = null;
    stopTranslating();
    if (!$("step-reveal").hidden) showStep("step-ask");
  }
  showWho();
}

// The cache from before accounts goes to whoever first signs in on this
// browser. Entries it had already uploaded are in the cloud (the server gives
// them to the owner), so only ones that never made it up are carried over.
function adoptLegacyCache(configured) {
  let legacy;
  try { legacy = JSON.parse(localStorage.getItem(LEGACY_JOURNAL_KEY)); } catch { legacy = null; }
  if (!Array.isArray(legacy)) return;
  const uploaded = store.get("tarot-journal-migrated") === "1";
  const mine = new Set(loadJournal().map((e) => e.id));
  const carry = legacy.filter((e) => !mine.has(e.id) && (!configured || !uploaded || e._pending));
  if (carry.length) saveJournal([...loadJournal(), ...carry.map((e) => ({ ...e, _pending: true }))].sort((a, b) => b.ts - a.ts));
  try { localStorage.removeItem(LEGACY_JOURNAL_KEY); localStorage.removeItem("tarot-journal-migrated"); } catch {}
}

// Pulls this person's cloud journal into the local cache, pushing up first
// any entry that hasn't been uploaded yet.
async function syncJournal(interactive = false) {
  const r = await journalFetch("GET", null, interactive);
  if (r.error) {
    if (r.auth) setSyncStatus(auth.mode === "clerk" ? "syncSignIn" : "syncPassword", {}, "warn");
    else setSyncStatus("syncOffline", { err: r.error }, "warn");
    return false;
  }
  sync.seen = authIdentity();
  setUser(r.user);
  adoptLegacyCache(r.configured);
  if (!r.configured) {
    sync.remote = false;
    const seen = r.envNames?.length ? ["syncEnvSeen", { names: r.envNames.join(", ") }] : ["syncEnvNone"];
    setSyncStatus("syncLocalOnly", { seen }, "warn");
    return true;
  }
  sync.remote = true;
  const remote = new Map(r.entries.map((e) => [e.id, e]));
  const upload = loadJournal().filter((e) => e._pending).map(({ _pending, ...e }) => e);
  for (let i = 0; i < upload.length; i += 50) {
    const put = await journalFetch("PUT", { entries: upload.slice(i, i + 50) });
    if (put.error) {
      setSyncStatus("syncUploadFail", { err: put.error }, "warn");
      return false;
    }
  }
  for (const e of upload) remote.set(e.id, e);
  saveJournal([...remote.values()].sort((a, b) => b.ts - a.ts));
  setSyncStatus("synced", {}, "ok");
  return true;
}

// Signs out and lets someone else sign in on this browser.
async function switchUser() {
  if (!auth.clerk) return;
  await auth.clerk.signOut();
  auth.clerk.openSignIn();
}

// Writes state.entry to the local cache, then uploads it (uploads run one at a
// time so an older save can never land after a newer one). Returns false if
// the browser's storage is full.
function persistEntry() {
  const e = state.entry;
  if (!e) return false;
  e.updated = Date.now();
  const ok = cacheEntry({ ...e, _pending: true });
  if (sync.remote !== false) {
    const snapshot = JSON.parse(JSON.stringify(e));
    sync.chain = sync.chain.then(async () => {
      const put = await journalFetch("PUT", { entries: [snapshot] });
      if (put.error) return;
      const cur = loadJournal().find((x) => x.id === snapshot.id);
      if (cur && cur.updated === snapshot.updated) cacheEntry(snapshot);
    });
  }
  return ok;
}

function cacheEntry(entry) {
  const list = loadJournal().filter((x) => x.id !== entry.id);
  list.push(entry);
  list.sort((a, b) => b.ts - a.ts);
  return saveJournal(list.slice(0, MAX_ENTRIES));
}

async function saveNewEntry(doc) {
  const tidied = await state.tidy;
  // learn whose journal this goes into (the password may have just changed)
  if (!sync.user || sync.seen !== authIdentity()) await syncJournal();
  state.entry = {
    id: `${Date.now().toString(36)}${randInt(1e6).toString(36)}`,
    ts: Date.now(),
    topic: state.topic,
    spread: state.spread,
    question: state.question,
    tidied: tidied && tidied !== state.question ? tidied : null,
    cards: state.picks.map((p) => ({ id: p.card.id, reversed: p.reversed })),
    reading: doc.reading,
    lang: doc.lang, // the language it was written in
    translations: doc.translations,
    followups: [],
    note: "",
  };
  state.doc = state.entry;
  if (!persistEntry()) $("note-status").textContent = t("storageFull");
}

async function openJournal() {
  renderJournal();
  showStep("step-journal");
  if (await syncJournal(true) && !$("step-journal").hidden) renderJournal();
}

function fmtTime(ts) {
  return new Date(ts).toLocaleString(i18n.lang === "en" ? "en-AU" : "zh-CN", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function renderJournal() {
  const list = loadJournal();
  const el = $("journal-list");
  if (auth.mode === "clerk" && !auth.clerk?.user) {
    el.innerHTML = `<div class="j-empty">${t("journalSignIn")}<br><button type="button" class="link-btn" data-signin>${t("signInUp")}</button></div>`;
    return;
  }
  if (!list.length) {
    el.innerHTML = `<div class="j-empty">${t("journalEmpty")}</div>`;
    return;
  }
  el.innerHTML = list.map((e) => {
    const cards = e.cards.map((c) => CARD_BY_ID.get(c.id) && { card: CARD_BY_ID.get(c.id), reversed: c.reversed }).filter(Boolean);
    const q = e.tidied || e.question || t("overall");
    const fu = e.followups?.length ? `<span class="j-meta-item">${t("followupCount", { n: e.followups.length })}</span>` : "";
    const note = e.note?.trim() ? `<p class="j-note">✎ ${escapeHtml(e.note.trim().slice(0, 80))}${e.note.trim().length > 80 ? "…" : ""}</p>` : "";
    return `<article class="j-item" data-id="${escapeHtml(e.id)}">
      <button type="button" class="j-open" data-open="${escapeHtml(e.id)}" aria-label="${t("openEntry")}">
        <span class="j-date">${fmtTime(e.ts)}</span>
        <span class="j-q">${escapeHtml(q)}</span>
        <span class="j-meta"><span class="pill">${TOPICS[e.topic]?.[0] ?? ""}</span><span class="pill">${SPREADS[e.spread]?.name ?? ""}</span>${fu}</span>
        <span class="j-cards">${cards.map(({ card, reversed }) =>
          `<span class="j-card${reversed ? " reversed" : ""}" title="${escapeHtml(cardName(card))}${reversed ? t("reversedParen") : ""}"><img src="${card.image}" alt="" loading="lazy"></span>`).join("")}</span>
        ${note}
      </button>
      <button type="button" class="j-del" data-del="${escapeHtml(e.id)}">${t("del")}</button>
    </article>`;
  }).join("");
}

function onJournalClick(e) {
  if (e.target.closest("[data-signin]")) return auth.clerk?.openSignIn();
  const del = e.target.closest("[data-del]");
  if (del) {
    // two taps to delete, so a stray tap can't lose a reading
    if (!del.classList.contains("armed")) {
      del.classList.add("armed");
      del.textContent = t("confirmDel");
      setTimeout(() => { del.classList.remove("armed"); del.textContent = t("del"); }, 3000);
      return;
    }
    const id = del.dataset.del;
    saveJournal(loadJournal().filter((x) => x.id !== id));
    renderJournal();
    if (sync.remote !== false) {
      journalFetch("DELETE", { id }).then((r) => {
        if (r.error) setSyncStatus("syncDeleteFail", { err: r.error }, "warn");
      });
    }
    return;
  }
  const open = e.target.closest("[data-open]");
  if (open) {
    const entry = loadJournal().find((x) => x.id === open.dataset.open);
    if (entry) openEntry(entry);
  }
}

// Restores a saved reading on the reveal screen: cards open, reading, follow-ups and note.
function openEntry({ _pending, ...entry }) {
  state.entry = entry;
  state.topic = entry.topic;
  state.spread = entry.spread;
  state.question = entry.question;
  state.tidy = Promise.resolve(entry.tidied);
  state.picks = entry.cards.map((c) => ({ card: CARD_BY_ID.get(c.id), reversed: c.reversed, open: true }));
  if (state.picks.some((p) => !p.card)) return;
  startReveal(true);
  $("btn-read").hidden = true;
  $("flip-hint").hidden = true;
  const out = $("reading");
  out.hidden = false;
  state.doc = entry;
  renderReading(out, shownText(entry, "reading"), false);
  $("btn-again").hidden = false;
  $("btn-to-journal").hidden = false;
  showAfter();
  ensureLang();
}

// ---------- after the reading: follow-ups + notes ----------
function showAfter() {
  const e = state.entry;
  $("after").hidden = false;
  $("note").value = e.note ?? "";
  $("fu-q").value = "";
  $("fu-extra").checked = false;
  renderFollowups();
  updateFollowupLeft();
}

function renderFollowups() {
  $("fu-list").innerHTML = "";
  (state.entry?.followups ?? []).forEach((f, i) => {
    const item = followupShell(f, i);
    item.body.innerHTML = blocksToHtml(shownText(f, "answer").split("\n"));
  });
}

function updateFollowupLeft() {
  const n = state.entry?.followups?.length ?? 0;
  const left = MAX_FOLLOWUPS - n;
  $("btn-fu").disabled = left <= 0;
  $("fu-q").disabled = left <= 0;
  $("fu-left").textContent = left <= 0 ? t("followupsUsed") : n ? t("followupsLeft", { n: left }) : "";
}

function followupShell(f, i) {
  const el = document.createElement("div");
  el.className = "fu-item";
  const extra = f.extra && CARD_BY_ID.get(f.extra.id);
  const extraHtml = extra
    ? `<button type="button" class="fu-card${f.extra.reversed ? " reversed" : ""}" data-extra="${i}" aria-label="${escapeHtml(t("zoomExtra", { name: cardName(extra) }))}">
         <img src="${extra.image}" alt=""><span class="zoom">⌕</span>
       </button>
       <div class="fu-card-name"><span class="badge">${t("extraBadge")}</span><strong>${escapeHtml(cardName(extra))}${sideTag(f.extra.reversed)}</strong></div>`
    : "";
  el.innerHTML = `<div class="fu-q"><span class="fu-label">${t("followupN", { n: i + 1 })}</span>${escapeHtml(f.question)}</div>
    <div class="fu-a${extra ? " has-card" : ""}">${extraHtml}<div class="fu-body sec"></div></div>`;
  $("fu-list").appendChild(el);
  return { el, body: el.querySelector(".fu-body") };
}

async function askFollowup() {
  const e = state.entry;
  const question = $("fu-q").value.trim();
  if (!e || !question) { $("fu-q").focus(); return; }
  if (e.followups.length >= MAX_FOLLOWUPS) return;

  let extra = null;
  if ($("fu-extra").checked) {
    const used = new Set([...e.cards.map((c) => c.id), ...e.followups.filter((f) => f.extra).map((f) => f.extra.id)]);
    const pool = CARDS.filter((c) => !used.has(c.id));
    const card = pool[randInt(pool.length)];
    extra = { id: card.id, reversed: randInt(2) === 1 };
    new Image().src = card.imageHd;
  }
  const f = { question, extra, answer: "", lang: i18n.lang, translations: {} };
  state.pendingFu = f;
  const i = e.followups.length;
  const item = followupShell(f, i);
  item.body.innerHTML = `<div class="loading-orb">${t("listening")}</div>`;
  item.el.scrollIntoView({ behavior: "smooth", block: "start" });
  const btn = $("btn-fu");
  btn.disabled = true;
  $("fu-q").value = "";
  $("fu-extra").checked = false;

  const res = await apiPost("/api/followup", JSON.stringify({
    question: e.question, topic: e.topic, spread: e.spread, cards: e.cards, reading: e.reading,
    history: e.followups.map(({ question, extra, answer }) => ({ question, extra, answer })),
    followup: { question, extra },
  }));
  if (res.cancelled || res.error) {
    state.pendingFu = null;
    item.el.remove();
    $("fu-q").value = question;
    if (res.error) {
      const err = document.createElement("div");
      err.className = "fu-error";
      err.textContent = res.error;
      $("fu-list").appendChild(err);
      setTimeout(() => err.remove(), 8000);
    }
    btn.disabled = false;
    return;
  }
  const text = await readStream(res, (s) => {
    item.body.innerHTML = blocksToHtml(s.split("\n"));
    item.body.classList.add("typing");
  });
  item.body.classList.remove("typing");
  item.body.innerHTML = blocksToHtml(text.split("\n"));
  f.answer = text.trim();
  state.pendingFu = null;
  if (f.answer) {
    e.followups.push(f);
    persistEntry();
  }
  updateFollowupLeft();
  ensureLang();
}

// ---------- the reading in the chosen language ----------
// A reading (and each follow-up answer) is written in the language that was on
// when it was asked. After a switch it is shown translated by the AI; the
// translation is kept with it (in the journal for saved readings), so switching
// back and forth is instant and is only paid for once.
function guessLang(text) {
  const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const words = (text.match(/[A-Za-z]+/g) || []).length;
  return cjk >= words ? "zh" : "en";
}
// item is a reading ({ reading, lang, translations }) or a follow-up ({ answer, … }).
const writtenIn = (item, field) => item.lang ?? guessLang(item[field] ?? "");
const hasText = (item, field, lang) => writtenIn(item, field) === lang || Boolean(item.translations?.[lang]);
function shownText(item, field) {
  if (writtenIn(item, field) === i18n.lang) return item[field];
  return item.translations?.[i18n.lang] || item[field];
}

let translating = null; // AbortController of the translation in progress
function stopTranslating() {
  if (translating) {
    translating.abort();
    $("reading")._streaming = false; // a half-shown translation is redrawn by the caller
  }
  translating = null;
  trNote(null);
}

// A one-line note above the reading while it is being translated (or if that failed).
function trNote(text, warn = false) {
  let el = $("tr-note");
  if (!el) {
    el = document.createElement("p");
    el.id = "tr-note";
    el.className = "hint center tr-note";
    $("reading").before(el);
  }
  el.hidden = !text;
  el.textContent = text ?? "";
  el.classList.toggle("warn", warn);
}

// Streams a translation of `text` into `lang`. Resolves to the text, or null.
async function translate(text, lang, cards, signal, onText) {
  const res = await apiPost("/api/translate", JSON.stringify({ text, to: lang, cards, spread: state.spread }), signal);
  if (res.cancelled || res.error) return { error: res.error };
  try {
    const out = (await readStream(res, onText)).trim();
    return out && !out.includes("⚠️") ? { text: out } : { error: out.slice(out.indexOf("⚠️") + 2).trim() };
  } catch {
    return { error: null }; // aborted or the connection dropped
  }
}

// Makes sure the reading and follow-ups on screen are in the chosen language,
// translating whatever isn't yet.
async function ensureLang() {
  stopTranslating();
  const doc = state.doc;
  const out = $("reading");
  if (!doc || state.readingInFlight || state.pendingFu || $("step-reveal").hidden) return;
  const lang = i18n.lang;
  const ctl = (translating = new AbortController());
  const cards = state.picks.map((p) => p.card.id);
  let changed = false;
  const fail = (error) => {
    if (!ctl.signal.aborted) trNote(t("translateFail", { err: error || t("netFailShort") }), true);
  };

  if (!hasText(doc, "reading", lang)) {
    trNote(t("translating"));
    out._secs = null;
    const r = await translate(doc.reading, lang, cards, ctl.signal, (s) => renderReading(out, s, true));
    if (ctl.signal.aborted) return;
    if (!r.text) { out._secs = null; renderReading(out, doc.reading, false); return fail(r.error); }
    (doc.translations ??= {})[lang] = r.text;
    changed = true;
    renderReading(out, r.text, false);
  }
  const fus = doc.followups ?? [];
  for (let i = 0; i < fus.length; i++) {
    const f = fus[i];
    if (hasText(f, "answer", lang)) continue;
    trNote(t("translating"));
    const body = $("fu-list").children[i]?.querySelector(".fu-body");
    const r = await translate(f.answer, lang, f.extra ? [...cards, f.extra.id] : cards, ctl.signal, (s) => {
      if (body) body.innerHTML = blocksToHtml(s.split("\n"));
    });
    if (ctl.signal.aborted) return;
    if (!r.text) { if (body) body.innerHTML = blocksToHtml(f.answer.split("\n")); return fail(r.error); }
    (f.translations ??= {})[lang] = r.text;
    changed = true;
    if (body) body.innerHTML = blocksToHtml(r.text.split("\n"));
  }
  if (changed && doc === state.entry) persistEntry();
  translating = null;
  trNote(null);
}

let noteTimer;
function onNoteInput() {
  if (!state.entry) return;
  $("note-status").textContent = t("saving");
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    state.entry.note = $("note").value;
    $("note-status").textContent = persistEntry() ? t("noteSavedOk") : t("noteFull");
  }, 500);
}

// ---------- sign-in ----------
// With Clerk configured on the server, people sign in with email or Google and
// each account has its own journal. Without it, the old shared password works.
const auth = { mode: "password", clerk: null, lastId: undefined, failed: false };

// A visitor who chose "游客进入" (remembered for this browser tab only).
function isGuest() {
  if (auth.mode !== "clerk" || auth.clerk?.user) return false;
  try { return sessionStorage.getItem("tarot-guest") === "1"; } catch { return false; }
}

// Credentials for the API, plus the language its answers and messages should use.
async function authHeaders() {
  const lang = { "x-lang": i18n.lang };
  if (auth.mode === "clerk") {
    const token = await auth.clerk?.session?.getToken().catch(() => null);
    if (token) return { ...lang, Authorization: `Bearer ${token}` };
    return isGuest() ? { ...lang, "x-guest": "1" } : lang;
  }
  return { ...lang, "x-app-password": store.get("tarot-pw") ?? "" };
}

// Something that changes when a different person signs in on this browser.
function authIdentity() {
  return auth.mode === "clerk" ? auth.clerk?.user?.id ?? null : store.get("tarot-pw");
}

// Resolves true when the caller should retry the request now.
async function askToSignIn() {
  if (auth.mode === "clerk") {
    auth.clerk?.openSignIn();
    return false;
  }
  return askPassword(store.get("tarot-pw") != null);
}

function loadScript(src, attrs = {}) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.crossOrigin = "anonymous";
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.onload = resolve;
    el.onerror = () => reject(new Error(t("loadFail", { src })));
    document.head.appendChild(el);
  });
}

// Loads Clerk's script and sign-in screens from the app's own Clerk domain,
// which is encoded in the publishable key.
async function loadClerk(publishableKey) {
  const domain = atob(publishableKey.split("_")[2]).replace(/\$$/, "");
  await loadScript(`https://${domain}/npm/@clerk/ui@1/dist/ui.browser.js`);
  await loadScript(`https://${domain}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, { "data-clerk-publishable-key": publishableKey });
  // Clerk's own screens are in English by default; load the Chinese text only when needed.
  const localization = i18n.lang === "zh" ? (await import("./vendor/clerk-zh-CN.js")).zhCN : undefined;
  await window.Clerk.load({
    ui: { ClerkUI: window.__internal_ClerkUICtor },
    localization,
    appearance: {
      variables: {
        colorPrimary: "#e0bb6e", colorPrimaryForeground: "#2a1d05",
        colorBackground: "#1a1438", colorForeground: "#f1ecfa",
        colorMutedForeground: "#a9a1c8", colorInput: "#0f0b26", colorInputForeground: "#f1ecfa",
        colorNeutral: "#f1ecfa", borderRadius: "12px",
        fontFamily: '"PingFang SC", "Noto Sans SC", system-ui, sans-serif',
      },
    },
  });
  return window.Clerk;
}

async function initAuth() {
  let cfg = { auth: "password" };
  try { cfg = await (await fetch("api/config")).json(); } catch { /* offline: keep password mode */ }
  if (cfg.auth !== "clerk") return;
  auth.mode = "clerk";
  renderAccount();
  if (!isGuest()) showStep("step-gate"); // until we know whether someone is signed in
  try {
    auth.clerk = await loadClerk(cfg.publishableKey);
  } catch (err) {
    console.error(err);
    auth.failed = true;
    renderAccount();
    $("gate-error").hidden = false;
    $("gate-error").textContent = t("authLoadFailGate");
    return;
  }
  auth.clerk.addListener(onAccountChange);
  onAccountChange();
}

function onAccountChange() {
  renderAccount();
  showWho();
  const id = auth.clerk?.user?.id ?? null;
  if (id === auth.lastId) return;
  const prev = auth.lastId;
  auth.lastId = id;
  if (id) {
    try { sessionStorage.removeItem("tarot-guest"); } catch {}
    if (!$("step-gate").hidden) showStep("step-ask");
    syncJournal().then(() => { if (!$("step-journal").hidden) renderJournal(); });
    return;
  }
  // Signed out: forget the previous account's copy if it's safely in the cloud.
  if (prev && sync.remote === true) store.remove(`tarot-journal:u:${prev}`);
  setUser(null);
  if (!$("step-journal").hidden) renderJournal();
  if (!isGuest()) showStep("step-gate");
}

// The account area in the top bar: a sign-in button, or Clerk's avatar menu.
function renderAccount() {
  const box = $("account");
  if (auth.mode !== "clerk") { box.hidden = true; return; }
  box.hidden = false;
  if (auth.clerk?.user) {
    if (!box.dataset.mounted) {
      box.innerHTML = "";
      auth.clerk.mountUserButton(box);
      box.dataset.mounted = "1";
    }
    return;
  }
  if (box.dataset.mounted) {
    auth.clerk.unmountUserButton(box);
    delete box.dataset.mounted;
  }
  box.innerHTML = `<button type="button" class="nav-btn" id="btn-signin">${auth.failed ? t("authLoadFailBtn") : auth.clerk ? t("signInUp") : t("authLoadingBtn")}</button>`;
  $("btn-signin").disabled = !auth.clerk;
  $("btn-signin").onclick = () => auth.clerk?.openSignIn();
}

// With accounts, a reading needs someone signed in (the AI isn't free).
function requireSignIn() {
  if (auth.mode !== "clerk" || auth.clerk?.user || isGuest()) return true;
  const note = $("ask-note");
  note.hidden = false;
  note.classList.remove("guard");
  note.textContent = auth.failed ? t("authFailRefresh")
    : auth.clerk ? t("signInToStart") : t("authStillLoading");
  auth.clerk?.openSignIn();
  return false;
}

// ---------- password ----------
function askPassword(wasWrong) {
  return new Promise((resolve) => {
    const dlg = $("pw-dialog");
    $("pw-error").hidden = !wasWrong;
    $("pw-input").value = "";
    const onClose = () => {
      dlg.removeEventListener("close", onClose);
      const v = $("pw-input").value.trim();
      if (dlg.returnValue !== "cancel" && v) {
        store.set("tarot-pw", v);
        resolve(true);
      } else resolve(false);
    };
    dlg.addEventListener("close", onClose);
    dlg.addEventListener("cancel", () => (dlg.returnValue = "cancel"), { once: true });
    dlg.returnValue = "";
    dlg.showModal();
  });
}

// ---------- structured reading renderer ----------
// The model writes a short opening with no heading, then "### heading" sections: one per card, then 整体解读, then 给你的建议
// (in English: "Card 1 | …", "Overall reading", "Advice for you").
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function inline(s) {
  return escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}
function blocksToHtml(lines) {
  const html = [];
  let list = null;
  const close = () => { if (list) { html.push(`</${list}>`); list = null; } };
  for (const raw of lines) {
    const line = raw.trim();
    let m;
    if ((m = line.match(/^>\s?(.*)/))) { close(); if (m[1]) html.push(`<blockquote>${inline(m[1])}</blockquote>`); }
    else if ((m = line.match(/^[-*•]\s+(.*)/))) { if (list !== "ul") { close(); html.push("<ul>"); list = "ul"; } html.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = line.match(/^\d+[.、)]\s+(.*)/))) { if (list !== "ol") { close(); html.push("<ol>"); list = "ol"; } html.push(`<li>${inline(m[1])}</li>`); }
    else if (!line || /^(---+|\*\*\*+)$/.test(line)) close();
    else { close(); html.push(`<p>${inline(line)}</p>`); }
  }
  close();
  return html.join("");
}

// Does a heading name this card? Readings saved in either language must still match.
const namesCard = (h, card) => h.includes(card.name) || h.toLowerCase().includes(card.nameEn.toLowerCase());

function findCard(heading, index) {
  // match by card name (longest first so 「权杖王后」 never matches a shorter name)
  const byName = [...state.picks].sort((a, b) => b.card.name.length - a.card.name.length || b.card.nameEn.length - a.card.nameEn.length)
    .find((p) => namesCard(heading, p.card));
  return byName ?? state.picks[index];
}

// Renders incrementally: each section's element is created once and only its
// body is updated as text streams in, so nothing re-animates or flickers.
function parseSections(text, streaming) {
  const lines = text.split("\n");
  // while streaming, a half-received heading line would change on every chunk; wait for it
  if (streaming && /^#/.test(lines[lines.length - 1])) lines.pop();
  const sections = [];
  let cur = { heading: null, lines: [] };
  for (const line of lines) {
    const m = line.match(/^#{1,6}\s+(.*)/);
    if (m) { if (cur.heading || cur.lines.some((l) => l.trim())) sections.push(cur); cur = { heading: m[1].trim(), lines: [] }; }
    else cur.lines.push(line);
  }
  if (cur.heading || cur.lines.some((l) => l.trim())) sections.push(cur);
  return sections;
}

// Card headings come first ("### 第3张｜建议｜…"): a position name such as 建议
// must not turn a card into the advice section, so check for a card before the
// summary/advice keywords.
function sectionKind(h) {
  if (!h) return "plain";
  if (/^(第\s*[0-9一二三四五六七八九十]+\s*张|card\s*\d+)/i.test(h) || state.picks.some((p) => namesCard(h, p.card))) return "card";
  if (/整体|总结|overall|summary/i.test(h)) return "summary";
  if (/建议|advice|guidance/i.test(h)) return "advice";
  return "card";
}

function sectionShell(sec, cardIdx) {
  const el = document.createElement("section");
  const h = sec.heading;
  const kind = sectionKind(h);
  if (kind === "plain") {
    // the reader's opening words before the first card
    el.className = cardIdx === 0 ? "sec sec-intro" : "sec";
  } else if (kind === "summary") {
    el.className = "sec sec-summary";
    el.innerHTML = `<div class="sec-head"><span class="badge">✦ SUMMARY ✦</span><h3>${t("summaryTitle")}</h3></div>`;
  } else if (kind === "advice") {
    el.className = "sec sec-advice";
    el.innerHTML = `<div class="sec-head"><span class="badge">GUIDANCE</span><h3>${t("adviceTitle")}</h3></div>`;
  } else {
    const entry = findCard(h, cardIdx);
    const i = entry ? state.picks.indexOf(entry) : cardIdx;
    const pos = SPREADS[state.spread].positions[i] ?? "";
    const title = entry
      ? `${escapeHtml(cardName(entry.card))}${sideTag(entry.reversed)}`
      : inline(h);
    const thumb = entry
      ? `<button type="button" class="thumb${entry.reversed ? " reversed" : ""}" data-pick="${i}" aria-label="${escapeHtml(t("zoomCard", { name: cardName(entry.card) }))}"><img src="${entry.card.image}" alt=""><span class="zoom">⌕</span></button>`
      : "";
    el.className = "sec sec-card";
    el.innerHTML = `${thumb}<div class="sec-head"><span class="badge">CARD ${ROMAN[i] ?? i + 1} · ${escapeHtml(pos)}</span><h3>${title}</h3></div>`;
  }
  const body = document.createElement("div");
  body.className = "sec-body";
  el.appendChild(body);
  return { heading: h, el, body, html: "" };
}

function renderReading(out, text, streaming) {
  out._text = text;
  out._streaming = streaming;
  if (!out._secs) {
    out._secs = [];
    out.innerHTML = `<h2 class="reading-title">${t("readingTitle")}</h2><div class="loading-orb">${t("listening")}</div>`;
  }
  const secs = out._secs;
  const parsed = parseSections(text, streaming);
  let cardIdx = 0;
  parsed.forEach((sec, i) => {
    const isCard = sectionKind(sec.heading) === "card";
    if (!secs[i] || secs[i].heading !== sec.heading) {
      secs[i]?.el.remove();
      secs[i] = sectionShell(sec, cardIdx);
      out.querySelector(".loading-orb")?.remove();
      out.appendChild(secs[i].el);
    }
    if (isCard) cardIdx++;
    const html = blocksToHtml(sec.lines);
    if (html !== secs[i].html) { secs[i].body.innerHTML = html; secs[i].html = html; }
    secs[i].body.classList.toggle("typing", streaming && i === parsed.length - 1);
  });
  if (!streaming) out.querySelector(".loading-orb")?.remove();
}

// ---------- language ----------
// Fixed text in index.html is marked with data-i18n (text), data-i18n-ph
// (placeholder) and data-i18n-aria (aria-label).
function applyStaticText() {
  document.documentElement.lang = i18n.lang === "en" ? "en" : "zh-CN";
  document.title = t("title");
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-ph]")) el.placeholder = t(el.dataset.i18nPh);
  for (const el of document.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
  const btn = $("btn-lang");
  btn.textContent = t("switchLang");
  btn.lang = i18n.lang === "en" ? "zh-CN" : "en";
  btn.setAttribute("aria-label", t("switchLangLabel"));
  btn.title = t("switchLangLabel");
  renderSoundBtn();
  if (!$("music-menu").hidden) renderMusicMenu();
}

// Switches the whole page to the other language without losing where the user is.
function switchLang() {
  i18n.setLang(i18n.lang === "en" ? "zh" : "en");
  loadLangData();
  applyStaticText();
  renderOptions();
  if (state.ready) $("btn-shuffle").firstElementChild.textContent = t("shuffle");
  $("ask-note").hidden = true;
  renderAccount();
  // draw step
  for (const tip of document.querySelectorAll("#deck .confirm-tip")) tip.textContent = t("confirmTip");
  document.querySelectorAll("#deck .deck-card").forEach((b, i) => b.setAttribute("aria-label", t("deckCardAria", { n: i + 1 })));
  if (!$("step-draw").hidden && !$("deck").classList.contains("shuffling")) updateDrawHint(SPREADS[state.spread].positions.length);
  else if (!$("step-draw").hidden) $("draw-hint").textContent = t("shuffling");
  // reveal step: labels, card names, the reading's section titles and follow-ups
  stopTranslating();
  if (state.picks.length && $("summary").childElementCount) {
    renderSummary();
    [...$("spread").children].forEach((slot, i) => {
      labelSlot(slot, i);
      if (slot.classList.contains("open")) showCardName(slot, state.picks[i]);
    });
    $("flip-hint").textContent = state.picks.every((p) => p.open) ? t("allOpen") : t("flipHint");
    const out = $("reading");
    if (out._secs) {
      out._secs = null; // rebuilt in the new language (now, or with the next streamed chunk)
      if (!out._streaming) renderReading(out, state.doc ? shownText(state.doc, "reading") : out._text, false);
    }
    if (state.entry && !state.pendingFu) { renderFollowups(); updateFollowupLeft(); }
    ensureLang();
  }
  // journal
  if (!$("step-journal").hidden) renderJournal();
  if (sync.status) setSyncStatus(...sync.status);
  showWho();
  renderCalm();
}

// ---------- init ----------
async function init() {
  const authReady = initAuth();
  makeStars();
  initAmbience();
  applyStaticText();
  $("btn-lang").onclick = switchLang;
  bindOptions();
  renderOptions();
  $("btn-shuffle").onclick = startDraw;
  $("btn-back").onclick = () => showStep("step-ask");
  $("btn-read").onclick = requestReading;
  $("reading").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick]");
    if (btn) openCardDetail(Number(btn.dataset.pick));
  });
  $("fu-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-extra]");
    const i = btn && Number(btn.dataset.extra);
    const f = btn && state.entry?.followups[i];
    const extra = f?.extra ?? (btn && i === state.entry?.followups.length ? state.pendingFu?.extra : null);
    if (extra) openCardInfo({ card: CARD_BY_ID.get(extra.id), reversed: extra.reversed }, t("extraLabel", { n: i + 1 }));
  });
  $("btn-fu").onclick = askFollowup;
  $("fu-q").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) askFollowup();
  });
  $("note").addEventListener("input", onNoteInput);
  $("btn-journal").onclick = openJournal;
  $("btn-to-journal").onclick = openJournal;
  $("btn-journal-back").onclick = () => showStep("step-ask");
  $("journal-list").addEventListener("click", onJournalClick);
  $("btn-switch").onclick = switchUser;
  $("btn-gate-signin").onclick = () => {
    if (auth.clerk) return auth.clerk.openSignIn();
    $("gate-error").hidden = false;
    $("gate-error").textContent = auth.failed ? t("authFailLater") : t("authStillLoadingTap");
  };
  $("btn-gate-guest").onclick = () => {
    try { sessionStorage.setItem("tarot-guest", "1"); } catch {}
    showStep("step-ask");
  };
  $("btn-guest-signin").onclick = () => auth.clerk?.openSignIn();
  showWho();
  const cd = $("card-dialog");
  $("cd-close").onclick = () => cd.close();
  cd.addEventListener("click", (e) => { if (e.target === cd) cd.close(); });
  cd.addEventListener("close", () => document.documentElement.classList.remove("cd-lock"));
  $("btn-again").onclick = () => { $("question").value = ""; showStep("step-ask"); };
  window.addEventListener("resize", () => { if (!$("step-draw").hidden) layoutDeck(); });

  const btn = $("btn-shuffle");
  btn.disabled = true;
  btn.firstElementChild.textContent = t("loading");
  CARDS = await (await fetch("data/cards.json")).json();
  CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
  $("btn-journal").disabled = false;
  await authReady;
  if (auth.mode === "password") syncJournal(); // quietly pull the cloud journal and push any unsynced readings
  for (const c of CARDS) { const img = new Image(); img.src = c.image; }
  btn.disabled = false;
  state.ready = true;
  btn.firstElementChild.textContent = t("shuffle");
}

init();
