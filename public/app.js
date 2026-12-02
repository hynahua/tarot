// 塔罗占卜 front end: ask → shuffle & draw → flip → stream AI reading.
// Keep TOPICS / SPREADS in sync with lib/reading.js.
const TOPICS = {
  general: "综合运势", love: "感情", career: "事业与学业",
  money: "财运", people: "人际关系", health: "身心健康",
};
const SPREADS = {
  single: { name: "每日一牌", positions: ["今日指引"] },
  timeline: { name: "过去·现在·未来", positions: ["过去", "现在", "未来"] },
  advice: { name: "现状·阻碍·建议", positions: ["现状", "阻碍", "建议"] },
  celtic: {
    name: "凯尔特十字",
    positions: ["现状", "阻碍", "根基", "过去", "目标与可能", "近期未来", "自我", "外在环境", "希望与恐惧", "最终结果"],
  },
};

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

// ---------- step 1: ask ----------
function renderChips(el, entries, current, onPick) {
  el.innerHTML = "";
  for (const [key, label, extra] of entries) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(key === current));
    b.innerHTML = label + (extra ? `<small>${extra}</small>` : "");
    b.onclick = () => {
      el.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-checked", "false"));
      b.setAttribute("aria-checked", "true");
      onPick(key);
    };
    el.appendChild(b);
  }
}

function showStep(id) {
  for (const s of ["step-ask", "step-draw", "step-reveal"]) $(s).hidden = s !== id;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- step 2: draw ----------
function startDraw() {
  state.question = $("question").value.trim();
  state.picks = [];
  state.deck = shuffled(CARDS).map((card) => ({ card, reversed: randInt(2) === 1 }));
  const need = SPREADS[state.spread].positions.length;

  const deckEl = $("deck");
  deckEl.innerHTML = "";
  deckEl.classList.add("shuffling");
  state.deck.forEach((entry, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "deck-card";
    b.style.animationDelay = `${Math.min(i * 8, 500)}ms`;
    b.setAttribute("aria-label", `第 ${i + 1} 张牌`);
    b.innerHTML = '<span class="back"></span>';
    b.onclick = () => pick(entry, b);
    b.disabled = true;
    deckEl.appendChild(b);
  });
  $("draw-hint").textContent = "正在洗牌……请在心里默念你的问题";
  showStep("step-draw");

  setTimeout(() => {
    deckEl.classList.remove("shuffling");
    deckEl.querySelectorAll(".deck-card").forEach((b) => (b.disabled = false));
    updateDrawHint(need);
  }, 1600);
}

function updateDrawHint(need) {
  const left = need - state.picks.length;
  $("draw-hint").textContent = `凭直觉选出 ${need} 张牌（还差 ${left} 张）`;
}

function pick(entry, btn) {
  const need = SPREADS[state.spread].positions.length;
  if (state.picks.length >= need) return;
  state.picks.push(entry);
  btn.classList.add("taken");
  updateDrawHint(need);
  if (state.picks.length === need) setTimeout(startReveal, 500);
}

// ---------- step 3: reveal ----------
function startReveal() {
  const spread = SPREADS[state.spread];
  $("summary").innerHTML =
    `<p class="q">${escapeHtml(state.question || "（整体解读）")}</p>` +
    `<p class="hint" style="margin:0">${TOPICS[state.topic]} · ${spread.name}</p>`;

  const el = $("spread");
  el.className = `spread n${spread.positions.length}`;
  el.innerHTML = "";
  state.picks.forEach((entry, i) => {
    const { card, reversed } = entry;
    const slot = document.createElement("div");
    slot.className = "slot";
    slot.innerHTML = `
      <div class="pos">${i + 1}. ${spread.positions[i]}</div>
      <button type="button" class="flip" aria-label="翻开第 ${i + 1} 张牌">
        <span class="flip-inner">
          <span class="back"></span>
          <span class="face ${reversed ? "reversed" : ""}">
            <img src="${card.image}" alt="${card.name}${reversed ? "（逆位）" : ""}" loading="eager">
          </span>
        </span>
      </button>
      <div class="name"></div>`;
    const flipBtn = slot.querySelector(".flip");
    flipBtn.onclick = () => {
      if (flipBtn.classList.contains("open")) return;
      flipBtn.classList.add("open");
      entry.open = true;
      const side = reversed ? card.reversed : card.upright;
      slot.querySelector(".name").innerHTML =
        `${card.name}<span class="tag ${reversed ? "rev" : "up"}">${reversed ? "逆位" : "正位"}</span>` +
        `<small>${side.keywords}</small>`;
      const allOpen = state.picks.every((p) => p.open);
      $("btn-read").disabled = !allOpen;
      $("flip-hint").textContent = allOpen ? "牌已全部翻开" : "点击卡牌翻开";
    };
    el.appendChild(slot);
  });

  $("btn-read").disabled = true;
  $("btn-read").hidden = false;
  $("flip-hint").textContent = "点击卡牌翻开";
  $("flip-hint").hidden = false;
  $("reading").hidden = true;
  $("reading").innerHTML = "";
  $("btn-again").hidden = true;
  showStep("step-reveal");
}

// ---------- reading ----------
async function requestReading() {
  const btn = $("btn-read");
  btn.disabled = true;
  const out = $("reading");
  out.hidden = false;
  out.innerHTML = '<p class="loading cursor">正在为你解读</p>';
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
    out.innerHTML = '<p class="error">网络连接失败，请稍后再试。</p>';
    btn.disabled = false;
    return;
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
    out.innerHTML = `<p class="error">${escapeHtml(msg)}</p>`;
    btn.disabled = false;
    return;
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
    out.innerHTML = renderMarkdown(text);
    out.lastElementChild?.classList.add("cursor");
  }
  text += decoder.decode();
  out.innerHTML = renderMarkdown(text);
  $("btn-again").hidden = false;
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

// ---------- tiny markdown renderer (headings, bold, lists, paragraphs) ----------
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function inline(s) {
  return escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
}
function renderMarkdown(md) {
  const html = [];
  let list = null;
  const closeList = () => { if (list) { html.push(`</${list}>`); list = null; } };
  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^#{1,6}\s+(.*)/))) { closeList(); html.push(`<h3>${inline(m[1])}</h3>`); }
    else if ((m = line.match(/^\s*[-*•]\s+(.*)/))) {
      if (list !== "ul") { closeList(); html.push("<ul>"); list = "ul"; }
      html.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\s*\d+[.、)]\s+(.*)/))) {
      if (list !== "ol") { closeList(); html.push("<ol>"); list = "ol"; }
      html.push(`<li>${inline(m[1])}</li>`);
    } else if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) { closeList(); }
    else if (line.trim() === "") { closeList(); }
    else { closeList(); html.push(`<p>${inline(line)}</p>`); }
  }
  closeList();
  return html.join("");
}

// ---------- init ----------
async function init() {
  renderChips($("topics"), Object.entries(TOPICS).map(([k, v]) => [k, v]), state.topic, (k) => (state.topic = k));
  renderChips(
    $("spreads"),
    Object.entries(SPREADS).map(([k, v]) => [k, v.name, `${v.positions.length}张`]),
    state.spread,
    (k) => (state.spread = k),
  );
  $("btn-shuffle").onclick = startDraw;
  $("btn-back").onclick = () => showStep("step-ask");
  $("btn-read").onclick = requestReading;
  $("btn-again").onclick = () => { $("question").value = ""; showStep("step-ask"); };

  const btn = $("btn-shuffle");
  btn.disabled = true;
  btn.textContent = "加载中……";
  CARDS = await (await fetch("data/cards.json")).json();
  // warm the image cache so flips are instant
  for (const c of CARDS) { const img = new Image(); img.src = c.image; }
  btn.disabled = false;
  btn.textContent = "开始洗牌";
}

init();
