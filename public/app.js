// 塔罗占卜 front end: ask → shuffle & draw → flip → stream AI reading.
// Keep TOPICS / SPREADS in sync with lib/reading.js.
const TOPICS = {
  general: ["综合运势", "✧"], love: ["感情", "♡"], career: ["事业与学业", "♜"],
  money: ["财运", "◈"], people: ["人际关系", "☍"], health: ["身心健康", "❀"],
};
const SPREADS = {
  single: { name: "每日一牌", desc: "一个简单的指引", positions: ["今日指引"] },
  timeline: { name: "过去·现在·未来", desc: "看清事情的走向", positions: ["过去", "现在", "未来"] },
  advice: { name: "现状·阻碍·建议", desc: "找到卡住的地方", positions: ["现状", "阻碍", "建议"] },
  celtic: {
    name: "凯尔特十字", desc: "全面深入的分析",
    positions: ["现状", "阻碍", "根基", "过去", "目标与可能", "近期未来", "自我", "外在环境", "希望与恐惧", "最终结果"],
  },
};
// Per-topic guidance for the question box: what to mention, a placeholder,
// and example questions the user can tap to fill in.
const TOPIC_GUIDE = {
  general: {
    tip: "说说你最近关心的事，或者想看哪一段时间的整体状态。",
    ph: "例如：接下来一个月，我整体的状态会怎样？需要特别留意什么？",
    ex: ["接下来一个月，我需要特别留意什么？", "我最近总觉得卡住了，问题出在哪里？", "今年剩下的时间，我最该把精力放在哪里？"],
  },
  love: {
    tip: "说说你现在的感情状态（单身、暧昧、恋爱中、刚分开）和你最在意的点。",
    ph: "例如：我们在一起两年，最近常常吵架，这段关系接下来会怎么发展？",
    ex: ["我现在单身，接下来半年有机会遇到合适的人吗？", "我和对方暧昧了一段时间，对方是怎么想的？", "分开三个月了，我还该不该挽回这段感情？"],
  },
  career: {
    tip: "说说你的处境（在职、求职、读书、备考）和想看的时间范围，越具体越好。",
    ph: "例如：接下来三个月，我的工作会有什么变化？我该不该考虑换工作？",
    ex: ["接下来三个月，我的工作会有什么变化？", "我在纠结要不要跳槽，留下和离开各会怎样？", "这次考试或申请，我需要在哪方面多下功夫？"],
  },
  money: {
    tip: "说说你关心的是收入、开销、存钱，还是某个具体的财务决定。",
    ph: "例如：接下来半年我的收入会有起色吗？我该怎么调整花钱和存钱的习惯？",
    ex: ["接下来半年，我的财务状况会怎么变化？", "我最近花钱有点失控，问题出在哪里？", "我在考虑做副业增加收入，这个方向适合我吗？"],
  },
  people: {
    tip: "说说是和谁的关系（同事、朋友、家人），以及具体是什么让你困扰。",
    ph: "例如：最近和一位同事关系很紧张，我该怎么和对方相处？",
    ex: ["我和一位老朋友最近疏远了，这段友谊还能修复吗？", "和领导相处让我很累，我该怎么调整？", "和家人在一件事上意见不合，我该怎么沟通？"],
  },
  health: {
    tip: "说说你最近的身心状态，比如压力、睡眠、情绪或想养成的习惯。塔罗不能代替医生的意见。",
    ph: "例如：最近压力很大、总是睡不好，我该怎么调整自己的状态？",
    ex: ["最近压力很大，我该怎么照顾好自己的情绪？", "我想养成规律运动的习惯，是什么在阻碍我？", "这段时间总觉得很疲惫，我需要关注哪些方面？"],
  },
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const $ = (id) => document.getElementById(id);
// Card backs. "classic" is the CSS-drawn original; the rest are images in /backs.
const BACKS = {
  classic: "经典紫金", stars: "星图", geometry: "金色几何", moon: "月相", velvet: "酒红丝绒", compass: "太阳罗盘",
};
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
  $("topics").innerHTML = Object.entries(TOPICS).map(([k, [label, ico]]) =>
    `<button type="button" class="chip" role="radio" data-key="${k}" aria-checked="${k === state.topic}"><span class="ico">${ico}</span>${label}</button>`,
  ).join("");
  $("spreads").innerHTML = Object.entries(SPREADS).map(([k, s]) => {
    const n = s.positions.length;
    const mini = `<span class="mini${n > 3 ? " celtic" : ""}">${"<i></i>".repeat(n > 3 ? 8 : n)}</span>`;
    return `<button type="button" class="spread-opt" role="radio" data-key="${k}" aria-checked="${k === state.spread}">${mini}<b>${s.name}</b><small>${n} 张 · ${s.desc}</small></button>`;
  }).join("");
  radioGroup($("topics"), (k) => { state.topic = k; renderGuide(); applyBack(); });
  renderBacks();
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
  renderGuide();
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
  $("backs").innerHTML = opt("auto", "随主题", "auto") +
    Object.entries(BACKS).map(([k, label]) => opt(k, label, k)).join("");
  radioGroup($("backs"), (k) => { store.set(BACK_KEY, k); applyBack(); });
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
    ? `随主题：「${TOPICS[state.topic][0]}」用${BACKS[back]}卡背`
    : `固定使用${BACKS[back]}卡背`;
}

// Topic-specific tip, placeholder and tappable example questions.
function renderGuide() {
  const g = TOPIC_GUIDE[state.topic];
  $("q-guide").textContent = g.tip;
  $("question").placeholder = `${g.ph}\n也可以留空，做这个主题的整体解读`;
  $("examples").innerHTML = `<span class="ex-label">试试这样问：</span>` +
    g.ex.map((q) => `<button type="button" class="ex" data-ex="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join("");
  updateExamples();
}

// Examples only help when the box is empty or holds an example; hide them
// once the user writes their own question so a tap can't wipe it out.
function updateExamples() {
  const v = $("question").value.trim();
  const own = v && !Object.values(TOPIC_GUIDE).some((g) => g.ex.includes(v));
  $("examples").hidden = Boolean(own);
}

function showStep(id) {
  for (const s of ["step-gate", "step-ask", "step-draw", "step-reveal", "step-journal"]) $(s).hidden = s !== id;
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
  state.picks = [];
  state.deck = shuffled(CARDS).map((card) => ({ card, reversed: randInt(2) === 1 }));
  const need = SPREADS[state.spread].positions.length;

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
      b.setAttribute("aria-label", `第 ${r * per + i + 1} 张牌`);
      b.innerHTML = '<span class="back"></span><span class="confirm-tip">再点一次确认</span>';
      b.onclick = (e) => { e.stopPropagation(); pick(entry, b); };
      b.disabled = true;
      arc.appendChild(b);
    });
    table.appendChild(arc);
  }

  state.preview = null;
  table.onclick = () => clearPreview();
  $("tray").innerHTML = '<span class="slot-mini"></span>'.repeat(need);
  $("draw-hint").textContent = "正在洗牌……请在心里默念你的问题";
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
    left <= 0 ? "牌已选好"
    : state.preview ? `再点一次这张牌确认 · 或点别的牌换一张`
    : `凭直觉选出 ${need} 张牌 · 还差 ${left} 张`;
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
    updateDrawHint(need);
    return;
  }
  btn.classList.remove("preview");
  state.preview = null;
  state.picks.push(entry);
  new Image().src = entry.card.imageHd; // warm the sharp version before the flip
  btn.classList.add("taken");
  const slot = $("tray").children[state.picks.length - 1];
  slot.classList.add("filled");
  slot.innerHTML = '<span class="back"></span>';
  updateDrawHint(need);
  if (state.picks.length === need) setTimeout(startReveal, 700);
}

// ---------- step 3: reveal ----------
function startReveal(restored = false) {
  if (!restored) state.entry = null;
  const spread = SPREADS[state.spread];
  $("summary").innerHTML =
    `<p class="q" id="q-text">${escapeHtml(state.question || "请为我做一次整体解读")}</p>` +
    `<div class="meta"><span class="pill">${TOPICS[state.topic][0]}</span><span class="pill">${spread.name}</span></div>`;

  const el = $("spread");
  el.className = `spread n${spread.positions.length}`;
  el.innerHTML = "";
  state.picks.forEach((entry, i) => {
    const { card, reversed } = entry;
    const slot = document.createElement("div");
    slot.className = "slot";
    slot.innerHTML = `
      <div class="pos"><b>${ROMAN[i]}</b>${spread.positions[i]}</div>
      <button type="button" class="flip" aria-label="翻开第 ${i + 1} 张牌">
        <span class="flip-inner">
          <span class="back"></span>
          <span class="face ${reversed ? "reversed" : ""}">
            <img src="${card.imageHd}" alt="${card.name}${reversed ? "（逆位）" : ""}">
          </span>
        </span>
      </button>
      <div class="name"></div>`;
    const flipBtn = slot.querySelector(".flip");
    flipBtn.onclick = () => {
      if (flipBtn.classList.contains("open")) return openCardDetail(i);
      if (state.entry) return; // a saved reading: cards are already open
      flipBtn.classList.add("open");
      slot.classList.add("open");
      entry.open = true;
      showCardName(slot, entry);
      const allOpen = state.picks.every((p) => p.open);
      $("btn-read").disabled = !allOpen;
      $("flip-hint").textContent = allOpen ? "牌已全部翻开，准备好了就开始解读吧" : "点击卡牌，逐一翻开";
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
  $("flip-hint").textContent = "点击卡牌，逐一翻开";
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

function showCardName(slot, { card, reversed }) {
  const side = reversed ? card.reversed : card.upright;
  slot.querySelector(".name").innerHTML =
    `<strong>${card.name}<span class="tag ${reversed ? "rev" : "up"}">${reversed ? "逆位" : "正位"}</span></strong>` +
    `<small>${side.keywords}</small>`;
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
  img.alt = card.name;
  img.classList.toggle("reversed", reversed);
  const rot = $("cd-rotate");
  rot.hidden = !reversed;
  rot.textContent = "↻ 转正查看";
  rot.onclick = () => {
    const flipped = img.classList.toggle("reversed");
    rot.textContent = flipped ? "↻ 转正查看" : "↺ 恢复逆位";
  };
  $("cd-pos").textContent = `${label} · ${reversed ? "逆位" : "正位"}`;
  $("cd-name").textContent = card.name;
  $("cd-en").textContent = card.nameEn;
  $("cd-imagery").textContent = card.imagery;
  for (const [id, side, drawn] of [["cd-up", card.upright, !reversed], ["cd-rev", card.reversed, reversed]]) {
    const box = $(id);
    box.classList.toggle("drawn", drawn);
    box.querySelector(".kw").textContent = side.keywords;
    box.querySelector(".mn").textContent = side.meaning;
  }
  const dlg = $("card-dialog");
  dlg.showModal();
  dlg.querySelector(".cd-text").scrollTop = 0;
  dlg.scrollTop = 0;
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
    el.textContent = tidied;
    el.title = `原话：${state.question}`;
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
  out.innerHTML = '<div class="loading-orb">正在聆听牌的低语……</div>';
  out.scrollIntoView({ behavior: "smooth", block: "start" });

  const body = JSON.stringify({
    question: state.question,
    topic: state.topic,
    spread: state.spread,
    cards: state.picks.map((p) => ({ id: p.card.id, reversed: p.reversed })),
  });

  const res = await apiPost("/api/reading", body);
  if (res.cancelled) {
    out.hidden = true;
    btn.disabled = false;
    return;
  }
  if (res.error) return showError(res.error);

  btn.hidden = true;
  $("flip-hint").hidden = true;
  const text = await readStream(res, (t) => renderReading(out, t, true));
  renderReading(out, text, false);
  $("btn-again").hidden = false;
  $("btn-to-journal").hidden = isGuest();
  if (isGuest()) {
    $("guest-cta").hidden = false;
  } else if (out._secs?.some((sec) => sec.heading)) {
    await saveNewEntry(text);
    showAfter();
  }
}

// POSTs JSON with the caller's credentials. On 401 it asks the user to sign
// in (Clerk) or for the password (before Clerk is set up), retrying after a
// password. Resolves to the Response, { cancelled: true }, or { error: message }.
async function apiPost(url, body) {
  for (;;) {
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body,
      });
    } catch {
      return { error: "网络连接失败，请稍后再试。" };
    }
    if (res.status === 401) {
      if (await askToSignIn()) continue;
      return { cancelled: true };
    }
    if (!res.ok) {
      let msg = `请求失败（服务器返回 ${res.status}）`;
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
      return { error: "网络连接失败" };
    }
    if (res.status === 401) {
      if (interactive && await askToSignIn()) continue;
      return { error: "需要登录", auth: true };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: data.error ?? `服务器返回 ${res.status}` };
    return data;
  }
}

function setSyncStatus(text, cls = "") {
  const el = $("sync-status");
  el.textContent = text;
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
    setSyncStatus(r.auth
      ? (auth.mode === "clerk" ? "登录后就能看到你的塔罗日记。" : "输入密码后才能同步云端日记。现在显示的是这台设备上的记录。")
      : `暂时连不上云端（${r.error}），现在显示的是这台设备上的记录。`, "warn");
    return false;
  }
  sync.seen = authIdentity();
  setUser(r.user);
  adoptLegacyCache(r.configured);
  if (!r.configured) {
    sync.remote = false;
    const seen = r.envNames?.length ? `服务器看到的相关变量：${r.envNames.join("、")}，但没有配成一对可用的地址和密钥。` : "服务器上还没有 Upstash 的连接变量。";
    setSyncStatus(`云端存储还没开通，日记暂时只保存在这台设备的浏览器里。（${seen}）`, "warn");
    return true;
  }
  sync.remote = true;
  const remote = new Map(r.entries.map((e) => [e.id, e]));
  const upload = loadJournal().filter((e) => e._pending).map(({ _pending, ...e }) => e);
  for (let i = 0; i < upload.length; i += 50) {
    const put = await journalFetch("PUT", { entries: upload.slice(i, i + 50) });
    if (put.error) {
      setSyncStatus(`上传本地日记时出错（${put.error}），稍后会再试。`, "warn");
      return false;
    }
  }
  for (const e of upload) remote.set(e.id, e);
  saveJournal([...remote.values()].sort((a, b) => b.ts - a.ts));
  setSyncStatus("✓ 已同步到云端，手机和电脑都能看到你的日记。", "ok");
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

async function saveNewEntry(reading) {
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
    reading,
    followups: [],
    note: "",
  };
  if (!persistEntry()) $("note-status").textContent = "⚠️ 浏览器存储空间不足，这次占卜没能存进日记。";
}

async function openJournal() {
  renderJournal();
  showStep("step-journal");
  if (await syncJournal(true) && !$("step-journal").hidden) renderJournal();
}

function fmtTime(ts) {
  return new Date(ts).toLocaleString("zh-CN", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function renderJournal() {
  const list = loadJournal();
  const el = $("journal-list");
  if (auth.mode === "clerk" && !auth.clerk?.user) {
    el.innerHTML = '<div class="j-empty">登录后可以看到你的塔罗日记。<br><button type="button" class="link-btn" data-signin>登录 / 注册</button></div>';
    return;
  }
  if (!list.length) {
    el.innerHTML = '<div class="j-empty">还没有记录。完成一次占卜后，会自动出现在这里。</div>';
    return;
  }
  el.innerHTML = list.map((e) => {
    const cards = e.cards.map((c) => CARD_BY_ID.get(c.id) && { card: CARD_BY_ID.get(c.id), reversed: c.reversed }).filter(Boolean);
    const q = e.tidied || e.question || "整体解读";
    const fu = e.followups?.length ? `<span class="j-meta-item">追问 ${e.followups.length} 次</span>` : "";
    const note = e.note?.trim() ? `<p class="j-note">✎ ${escapeHtml(e.note.trim().slice(0, 80))}${e.note.trim().length > 80 ? "…" : ""}</p>` : "";
    return `<article class="j-item" data-id="${escapeHtml(e.id)}">
      <button type="button" class="j-open" data-open="${escapeHtml(e.id)}" aria-label="打开这条记录">
        <span class="j-date">${fmtTime(e.ts)}</span>
        <span class="j-q">${escapeHtml(q)}</span>
        <span class="j-meta"><span class="pill">${TOPICS[e.topic]?.[0] ?? ""}</span><span class="pill">${SPREADS[e.spread]?.name ?? ""}</span>${fu}</span>
        <span class="j-cards">${cards.map(({ card, reversed }) =>
          `<span class="j-card${reversed ? " reversed" : ""}" title="${card.name}${reversed ? "（逆位）" : ""}"><img src="${card.image}" alt="" loading="lazy"></span>`).join("")}</span>
        ${note}
      </button>
      <button type="button" class="j-del" data-del="${escapeHtml(e.id)}">删除</button>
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
      del.textContent = "确认删除？";
      setTimeout(() => { del.classList.remove("armed"); del.textContent = "删除"; }, 3000);
      return;
    }
    const id = del.dataset.del;
    saveJournal(loadJournal().filter((x) => x.id !== id));
    renderJournal();
    if (sync.remote !== false) {
      journalFetch("DELETE", { id }).then((r) => {
        if (r.error) setSyncStatus(`云端删除失败（${r.error}），下次同步时这条记录可能会重新出现。`, "warn");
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
  renderReading(out, entry.reading, false);
  $("btn-again").hidden = false;
  $("btn-to-journal").hidden = false;
  showAfter();
}

// ---------- after the reading: follow-ups + notes ----------
function showAfter() {
  const e = state.entry;
  $("after").hidden = false;
  $("note").value = e.note ?? "";
  $("fu-q").value = "";
  $("fu-extra").checked = false;
  $("fu-list").innerHTML = "";
  (e.followups ?? []).forEach((f, i) => {
    const item = followupShell(f, i);
    item.body.innerHTML = blocksToHtml(f.answer.split("\n"));
  });
  updateFollowupLeft();
}

function updateFollowupLeft() {
  const n = state.entry?.followups?.length ?? 0;
  const left = MAX_FOLLOWUPS - n;
  $("btn-fu").disabled = left <= 0;
  $("fu-q").disabled = left <= 0;
  $("fu-left").textContent = left <= 0 ? "这次占卜的追问次数已用完，可以再占一次。" : n ? `还可以追问 ${left} 次` : "";
}

function followupShell(f, i) {
  const el = document.createElement("div");
  el.className = "fu-item";
  const extra = f.extra && CARD_BY_ID.get(f.extra.id);
  const extraHtml = extra
    ? `<button type="button" class="fu-card${f.extra.reversed ? " reversed" : ""}" data-extra="${i}" aria-label="放大查看补充牌${extra.name}">
         <img src="${extra.image}" alt=""><span class="zoom">⌕</span>
       </button>
       <div class="fu-card-name"><span class="badge">补充牌</span><strong>${extra.name}<span class="tag ${f.extra.reversed ? "rev" : "up"}">${f.extra.reversed ? "逆位" : "正位"}</span></strong></div>`
    : "";
  el.innerHTML = `<div class="fu-q"><span class="fu-label">追问 ${i + 1}</span>${escapeHtml(f.question)}</div>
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
  const f = { question, extra, answer: "" };
  state.pendingFu = f;
  const i = e.followups.length;
  const item = followupShell(f, i);
  item.body.innerHTML = '<div class="loading-orb">正在聆听牌的低语……</div>';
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
  const text = await readStream(res, (t) => {
    item.body.innerHTML = blocksToHtml(t.split("\n"));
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
}

let noteTimer;
function onNoteInput() {
  if (!state.entry) return;
  $("note-status").textContent = "正在保存……";
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    state.entry.note = $("note").value;
    $("note-status").textContent = persistEntry() ? "笔记已保存 ✓" : "⚠️ 浏览器存储空间不足，笔记没能保存。";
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

async function authHeaders() {
  if (auth.mode === "clerk") {
    const token = await auth.clerk?.session?.getToken().catch(() => null);
    if (token) return { Authorization: `Bearer ${token}` };
    return isGuest() ? { "x-guest": "1" } : {};
  }
  return { "x-app-password": store.get("tarot-pw") ?? "" };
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
    el.onerror = () => reject(new Error(`无法加载 ${src}`));
    document.head.appendChild(el);
  });
}

// Loads Clerk's script and sign-in screens from the app's own Clerk domain,
// which is encoded in the publishable key.
async function loadClerk(publishableKey) {
  const domain = atob(publishableKey.split("_")[2]).replace(/\$$/, "");
  await loadScript(`https://${domain}/npm/@clerk/ui@1/dist/ui.browser.js`);
  await loadScript(`https://${domain}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, { "data-clerk-publishable-key": publishableKey });
  const { zhCN } = await import("./vendor/clerk-zh-CN.js");
  await window.Clerk.load({
    ui: { ClerkUI: window.__internal_ClerkUICtor },
    localization: zhCN,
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
    $("gate-error").textContent = "登录服务暂时加载不出来，可以先用游客进入，或稍后刷新再试。";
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
  box.innerHTML = `<button type="button" class="nav-btn" id="btn-signin">${auth.failed ? "登录服务加载失败" : auth.clerk ? "登录 / 注册" : "正在加载……"}</button>`;
  $("btn-signin").disabled = !auth.clerk;
  $("btn-signin").onclick = () => auth.clerk?.openSignIn();
}

// With accounts, a reading needs someone signed in (the AI isn't free).
function requireSignIn() {
  if (auth.mode !== "clerk" || auth.clerk?.user || isGuest()) return true;
  const note = $("ask-note");
  note.hidden = false;
  note.classList.remove("guard");
  note.textContent = auth.failed ? "登录服务暂时加载不出来，请刷新页面再试。"
    : auth.clerk ? "请先登录或注册，就可以开始占卜了。" : "登录组件还在加载，请稍等几秒。";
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
      const v = $("pw-input").value;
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
// The model writes "### heading" sections: one per card, then 整体解读, then 给你的建议.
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

function findCard(heading, index) {
  // match by card name (longest first so 「权杖王后」 never matches a shorter name)
  const byName = [...state.picks].sort((a, b) => b.card.name.length - a.card.name.length)
    .find((p) => heading.includes(p.card.name));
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
  if (/^第\s*[0-9一二三四五六七八九十]+\s*张/.test(h) || state.picks.some((p) => h.includes(p.card.name))) return "card";
  if (/整体|总结/.test(h)) return "summary";
  if (/建议/.test(h)) return "advice";
  return "card";
}

function sectionShell(sec, cardIdx) {
  const el = document.createElement("section");
  const h = sec.heading;
  const kind = sectionKind(h);
  if (kind === "plain") {
    el.className = "sec";
  } else if (kind === "summary") {
    el.className = "sec sec-summary";
    el.innerHTML = '<div class="sec-head"><span class="badge">✦ SUMMARY ✦</span><h3>整体解读</h3></div>';
  } else if (kind === "advice") {
    el.className = "sec sec-advice";
    el.innerHTML = '<div class="sec-head"><span class="badge">GUIDANCE</span><h3>给你的建议</h3></div>';
  } else {
    const entry = findCard(h, cardIdx);
    const i = entry ? state.picks.indexOf(entry) : cardIdx;
    const pos = SPREADS[state.spread].positions[i] ?? "";
    const title = entry
      ? `${escapeHtml(entry.card.name)}<span class="tag ${entry.reversed ? "rev" : "up"}">${entry.reversed ? "逆位" : "正位"}</span>`
      : inline(h);
    const thumb = entry
      ? `<button type="button" class="thumb${entry.reversed ? " reversed" : ""}" data-pick="${i}" aria-label="放大查看${escapeHtml(entry.card.name)}"><img src="${entry.card.image}" alt=""><span class="zoom">⌕</span></button>`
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
  if (!out._secs) {
    out._secs = [];
    out.innerHTML = '<h2 class="reading-title">牌 的 启 示</h2><div class="loading-orb">正在聆听牌的低语……</div>';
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

// ---------- init ----------
async function init() {
  const authReady = initAuth();
  makeStars();
  renderOptions();
  $("btn-shuffle").onclick = startDraw;
  $("btn-back").onclick = () => showStep("step-ask");
  $("btn-read").onclick = requestReading;
  $("reading").addEventListener("click", (e) => {
    const t = e.target.closest("[data-pick]");
    if (t) openCardDetail(Number(t.dataset.pick));
  });
  $("fu-list").addEventListener("click", (e) => {
    const t = e.target.closest("[data-extra]");
    const i = t && Number(t.dataset.extra);
    const f = t && state.entry?.followups[i];
    const extra = f?.extra ?? (t && i === state.entry?.followups.length ? state.pendingFu?.extra : null);
    if (extra) openCardInfo({ card: CARD_BY_ID.get(extra.id), reversed: extra.reversed }, `补充牌 · 追问 ${i + 1}`);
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
    $("gate-error").textContent = auth.failed ? "登录服务暂时加载不出来，请稍后刷新再试。" : "登录组件还在加载，请稍等几秒再点。";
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
  $("btn-again").onclick = () => { $("question").value = ""; showStep("step-ask"); };
  window.addEventListener("resize", () => { if (!$("step-draw").hidden) layoutDeck(); });

  const btn = $("btn-shuffle");
  btn.disabled = true;
  btn.firstElementChild.textContent = "加载中……";
  CARDS = await (await fetch("data/cards.json")).json();
  CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
  $("btn-journal").disabled = false;
  await authReady;
  if (auth.mode === "password") syncJournal(); // quietly pull the cloud journal and push any unsynced readings
  for (const c of CARDS) { const img = new Image(); img.src = c.image; }
  btn.disabled = false;
  btn.firstElementChild.textContent = "开始洗牌";
}

init();
