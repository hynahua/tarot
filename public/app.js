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
const state = { topic: "general", spread: "timeline", question: "", deck: [], picks: [] };
let CARDS = [];

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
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
  radioGroup($("topics"), (k) => { state.topic = k; renderGuide(); });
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
  for (const s of ["step-ask", "step-draw", "step-reveal"]) $(s).hidden = s !== id;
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

function startDraw() {
  state.question = $("question").value.trim();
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
function startReveal() {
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
      flipBtn.classList.add("open");
      slot.classList.add("open");
      entry.open = true;
      const side = reversed ? card.reversed : card.upright;
      slot.querySelector(".name").innerHTML =
        `<strong>${card.name}<span class="tag ${reversed ? "rev" : "up"}">${reversed ? "逆位" : "正位"}</span></strong>` +
        `<small>${side.keywords}</small>`;
      const allOpen = state.picks.every((p) => p.open);
      $("btn-read").disabled = !allOpen;
      $("flip-hint").textContent = allOpen ? "牌已全部翻开，准备好了就开始解读吧" : "点击卡牌，逐一翻开";
    };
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
  showStep("step-reveal");
  showTidiedQuestion();
}

// ---------- card detail modal ----------
function openCardDetail(i) {
  const entry = state.picks[i];
  if (!entry) return;
  const { card, reversed } = entry;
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
  $("cd-pos").textContent = `${ROMAN[i]} · ${SPREADS[state.spread].positions[i]} · ${reversed ? "逆位" : "正位"}`;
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

// ---------- tidy the (often voice-typed) question ----------
// Runs while the user is drawing; the banner swaps to the tidied text when ready.
async function tidyQuestion(question) {
  if (question.length < 8) return null;
  try {
    const res = await fetch("/api/tidy", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-app-password": store.get("tarot-pw") ?? "" },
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

  let res;
  try {
    res = await fetch("/api/reading", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-app-password": store.get("tarot-pw") ?? "" },
      body,
    });
  } catch {
    return showError("网络连接失败，请稍后再试。");
  }

  if (res.status === 401) {
    const ok = await askPassword(store.get("tarot-pw") != null);
    if (ok) return requestReading();
    out.hidden = true;
    btn.disabled = false;
    return;
  }
  if (!res.ok) {
    let msg = `解读失败（服务器返回 ${res.status}）`;
    const raw = await res.text().catch(() => "");
    try { msg = JSON.parse(raw).error ?? msg; } catch { if (raw) msg += `：${raw.slice(0, 200)}`; }
    return showError(msg);
  }

  btn.hidden = true;
  $("flip-hint").hidden = true;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    renderReading(out, text, true);
  }
  text += decoder.decode();
  renderReading(out, text, false);
  $("btn-again").hidden = false;
}

function showError(msg) {
  const out = $("reading");
  out._secs = null;
  out.innerHTML = `<div class="sec error-box">${escapeHtml(msg)}</div>`;
  $("btn-read").disabled = false;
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

function sectionShell(sec, cardIdx) {
  const el = document.createElement("section");
  const h = sec.heading;
  if (!h) {
    el.className = "sec";
  } else if (/整体|总结/.test(h)) {
    el.className = "sec sec-summary";
    el.innerHTML = '<div class="sec-head"><span class="badge">✦ SUMMARY ✦</span><h3>整体解读</h3></div>';
  } else if (/建议/.test(h)) {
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
    const isCard = sec.heading && !/整体|总结|建议/.test(sec.heading);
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
  makeStars();
  renderOptions();
  $("btn-shuffle").onclick = startDraw;
  $("btn-back").onclick = () => showStep("step-ask");
  $("btn-read").onclick = requestReading;
  $("reading").addEventListener("click", (e) => {
    const t = e.target.closest("[data-pick]");
    if (t) openCardDetail(Number(t.dataset.pick));
  });
  const cd = $("card-dialog");
  $("cd-close").onclick = () => cd.close();
  cd.addEventListener("click", (e) => { if (e.target === cd) cd.close(); });
  $("btn-again").onclick = () => { $("question").value = ""; showStep("step-ask"); };
  window.addEventListener("resize", () => { if (!$("step-draw").hidden) layoutDeck(); });

  const btn = $("btn-shuffle");
  btn.disabled = true;
  btn.firstElementChild.textContent = "加载中……";
  CARDS = await (await fetch("data/cards.json")).json();
  for (const c of CARDS) { const img = new Image(); img.src = c.image; }
  btn.disabled = false;
  btn.firstElementChild.textContent = "开始洗牌";
}

init();
