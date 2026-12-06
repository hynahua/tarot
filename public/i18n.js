// Chinese and English text for the site. The chosen language is remembered in
// this browser; on a first visit it follows the browser's language.
// Keep TOPICS / SPREADS in sync with lib/reading.js.
const LANG_KEY = "tarot-lang";

function initialLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "zh" || saved === "en") return saved;
  } catch {}
  const nav = typeof navigator === "undefined" ? {} : navigator;
  const prefs = nav.languages?.length ? nav.languages : [nav.language || "zh"];
  const first = prefs.find((l) => /^(zh|en)\b/i.test(l)) ?? "zh";
  return /^en/i.test(first) ? "en" : "zh";
}

export let lang = initialLang();

export function setLang(next) {
  lang = next === "en" ? "en" : "zh";
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
}

// Topic: [label, icon]
const TOPICS = {
  zh: {
    general: ["综合运势", "✧"], love: ["感情", "♡"], career: ["事业与学业", "♜"],
    money: ["财运", "◈"], people: ["人际关系", "☍"], health: ["身心健康", "❀"],
  },
  en: {
    general: ["General", "✧"], love: ["Love", "♡"], career: ["Career & study", "♜"],
    money: ["Money", "◈"], people: ["Relationships", "☍"], health: ["Wellbeing", "❀"],
  },
};

const SPREADS = {
  zh: {
    single: { name: "每日一牌", desc: "一个简单的指引", positions: ["今日指引"] },
    timeline: { name: "过去·现在·未来", desc: "看清事情的走向", positions: ["过去", "现在", "未来"] },
    advice: { name: "现状·阻碍·建议", desc: "找到卡住的地方", positions: ["现状", "阻碍", "建议"] },
    celtic: {
      name: "凯尔特十字", desc: "全面深入的分析",
      positions: ["现状", "阻碍", "根基", "过去", "目标与可能", "近期未来", "自我", "外在环境", "希望与恐惧", "最终结果"],
    },
  },
  en: {
    single: { name: "Daily card", desc: "One simple piece of guidance", positions: ["Today's guidance"] },
    timeline: { name: "Past · Present · Future", desc: "See where things are heading", positions: ["Past", "Present", "Future"] },
    advice: { name: "Situation · Obstacle · Advice", desc: "Find what's holding you back", positions: ["Situation", "Obstacle", "Advice"] },
    celtic: {
      name: "Celtic Cross", desc: "A full, in-depth reading",
      positions: ["Present", "Challenge", "Foundation", "Past", "Goal & potential", "Near future", "Self", "Environment", "Hopes & fears", "Outcome"],
    },
  },
};

// Per-topic guidance for the question box: what to mention, a placeholder,
// and example questions the user can tap to fill in.
const TOPIC_GUIDE = {
  zh: {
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
  },
  en: {
    general: {
      tip: "Tell us what's been on your mind lately, or which stretch of time you'd like to look at.",
      ph: "e.g. How will things go for me over the next month? What should I watch out for?",
      ex: ["What should I pay special attention to over the next month?", "I've been feeling stuck lately. Where is the problem?", "Where should I put my energy for the rest of this year?"],
    },
    love: {
      tip: "Share where you are in love right now (single, it's complicated, together, just split up) and what matters most to you.",
      ph: "e.g. We've been together two years and argue a lot lately. Where is this relationship heading?",
      ex: ["I'm single. Will I meet someone right for me in the next six months?", "We've been flirting for a while. What does the other person think?", "We split up three months ago. Should I try to win them back?"],
    },
    career: {
      tip: "Describe your situation (working, job hunting, studying, preparing for exams) and the time frame. The more specific, the better.",
      ph: "e.g. How will my work change over the next three months? Should I think about changing jobs?",
      ex: ["How will my work change over the next three months?", "I can't decide whether to change jobs. What happens if I stay or go?", "What should I focus on for this exam or application?"],
    },
    money: {
      tip: "Say whether you're thinking about income, spending, saving, or a specific money decision.",
      ph: "e.g. Will my income pick up in the next six months? How should I change my spending and saving habits?",
      ex: ["How will my finances change over the next six months?", "My spending has got out of hand lately. What's behind it?", "I'm thinking about a side hustle for extra income. Is it right for me?"],
    },
    people: {
      tip: "Say who the relationship is with (a colleague, friend, family) and what exactly is bothering you.",
      ph: "e.g. Things are tense with a colleague lately. How should I deal with them?",
      ex: ["An old friend and I have drifted apart. Can this friendship be mended?", "Dealing with my manager wears me out. How can I handle it better?", "My family and I disagree about something. How should I talk to them?"],
    },
    health: {
      tip: "Describe how you've been feeling in body and mind: stress, sleep, mood, or a habit you want to build. Tarot is no substitute for a doctor's advice.",
      ph: "e.g. I've been very stressed and can't sleep well. How can I get back on track?",
      ex: ["I've been under a lot of stress. How can I look after my emotions?", "I want to exercise regularly. What's holding me back?", "I've felt exhausted lately. What should I pay attention to?"],
    },
  },
};

const BACKS = {
  zh: { classic: "经典紫金", stars: "星图", geometry: "金色几何", moon: "月相", velvet: "酒红丝绒", compass: "太阳罗盘" },
  en: { classic: "Classic", stars: "Star chart", geometry: "Gold geometry", moon: "Moon phases", velvet: "Velvet", compass: "Sun compass" },
};

// Interface text. {name} placeholders are filled in by t().
const UI = {
  zh: {
    title: "听心",
    eyebrow: "✦ ASCOLTA ✦",
    tagline: "静下心来，聆听牌的低语",
    switchLang: "EN",
    switchLangLabel: "Switch to English",
    journal: "塔罗日记",
    gateTitle: "欢迎来到听心",
    gateSub: "登录后，每次占卜都会存进你的塔罗日记，可以写笔记、追问，换手机也能看到。",
    signInUp: "登录 / 注册",
    enterAsGuest: "游客进入",
    gateNote: "游客可以体验一次占卜，但不会保存记录，也不能追问。",
    chooseTopic: "选择主题",
    askWhat: "你想问什么？",
    chooseSpread: "选择牌阵",
    cardBack: "卡背",
    topicAria: "主题",
    spreadAria: "牌阵",
    backAria: "卡背",
    examplesAria: "示例问题",
    shuffle: "开始洗牌",
    soundOff: "打开声音",
    soundOnLabel: "关闭声音（音乐和铃声）",
    musicPick: "选择背景音乐",
    musicTitle: "背景音乐",
    musicHint: "点一下就能试听",
    music_starlight: "星夜",
    music_starlight_d: "柔和的铺底和音乐盒（原来那首）",
    music_bowls: "颂钵",
    music_bowls_d: "低沉的嗡鸣和颂钵声，适合静心",
    music_harp: "竖琴",
    music_harp_d: "慢慢拨动的竖琴，温柔安静",
    music_rain: "雨夜",
    music_rain_d: "窗外细雨，配几声轻轻的钢琴",
    doorTitle: "欢迎来到塔罗小铺",
    doorSub: "推门进来，把外面的喧嚣留在门外。\n在这里，你可以放下所有，\n让我听一听你内心的声音。",
    doorEnter: "推门进入",
    doorQuiet: "静音进入",
    doorHint: "戴上耳机感受更好 · 右上角随时可以关掉声音",
    calmToggle: "洗牌前，先静下心深呼吸",
    calmTag: "✦ 静 心 ✦",
    calmIntro: "先让自己静下来",
    calmIntroSub: "放松肩膀，把注意力放回呼吸上。",
    calmIntroQ: "在心里轻轻默念你的问题：「{q}」",
    breatheTitle: "跟着光，深呼吸三次",
    breatheIn: "吸气",
    breatheOut: "呼气",
    breatheInSub: "用鼻子慢慢吸气……",
    breatheOutSub: "再缓缓地呼出来……",
    breathCount: "第 {n} 次 / 共 3 次",
    calmReady: "好，现在不要想太多",
    calmReadySub: "凭第一感觉，选出你心里感应最深的那 {need} 张牌。",
    calmReadySub1: "凭第一感觉，选出你心里感应最深的那一张牌。",
    calmGo: "我准备好了",
    calmSkip: "跳过",
    loading: "加载中……",
    backToChoose: "返回重选",
    flipHint: "点击卡牌，逐一翻开",
    allOpen: "牌已全部翻开，准备好了就开始解读吧",
    startReading: "✦ 开始解读 ✦",
    guestCta: "游客模式不会保存这次占卜，也不能追问。注册登录后，就能把占卜存进塔罗日记、写笔记和追问。",
    followup: "追问",
    followupHint: "对这次解读还有疑问？可以接着问，AI 会结合同一组牌回答。觉得哪里看不清，也可以再抽一张补充牌。",
    followupPh: "例如：第二张牌说的阻碍，具体指的是什么？",
    extraCard: "再抽一张补充牌",
    myNotes: "我的笔记",
    notePh: "写下你此刻的感受、当时的处境，或者之后事情是怎么发展的……",
    noteSaved: "这次占卜已自动存进塔罗日记，笔记也会自动保存。",
    again: "再占一次",
    viewJournal: "查看塔罗日记",
    journalTitle: "塔 罗 日 记",
    whoPre: "当前是 ",
    whoPost: " 的日记",
    switchAccount: "换个账号",
    journalHint: "每次占卜都会自动记在这里，点开可以回看解读、继续追问或补写笔记。",
    connecting: "正在连接云端……",
    backToReading: "返回占卜",
    close: "关闭",
    imagery: "牌面画面",
    upright: "正位",
    reversed: "逆位",
    reversedParen: "（逆位）",
    pwTitle: "请输入访问密码",
    pwWrong: "密码不正确，请再试一次。",
    ok: "确定",
    cardsCount: "{n} 张",
    cardsCountOne: "1 张",
    followTopic: "随主题",
    backAuto: "随主题：「{topic}」用{back}卡背",
    backFixed: "固定使用{back}卡背",
    leaveEmpty: "也可以留空，做这个主题的整体解读",
    tryAsking: "试试这样问：",
    deckCardAria: "第 {n} 张牌",
    confirmTip: "再点一次确认",
    shuffling: "正在洗牌……请在心里默念你的问题",
    picked: "牌已选好",
    tapAgain: "再点一次这张牌确认 · 或点别的牌换一张",
    pickN: "凭直觉选出 {need} 张牌 · 还差 {left} 张",
    overallAsk: "请为我做一次整体解读",
    flipAria: "翻开第 {n} 张牌",
    rotateUp: "↻ 转正查看",
    rotateBack: "↺ 恢复逆位",
    originalWords: "原话：{q}",
    listening: "正在聆听牌的低语……",
    netFail: "网络连接失败，请稍后再试。",
    netFailShort: "网络连接失败",
    reqFail: "请求失败（服务器返回 {status}）",
    needSignIn: "需要登录",
    serverStatus: "服务器返回 {status}",
    syncSignIn: "登录后就能看到你的塔罗日记。",
    syncPassword: "输入密码后才能同步云端日记。现在显示的是这台设备上的记录。",
    syncOffline: "暂时连不上云端（{err}），现在显示的是这台设备上的记录。",
    syncEnvSeen: "服务器看到的相关变量：{names}，但没有配成一对可用的地址和密钥。",
    syncEnvNone: "服务器上还没有 Upstash 的连接变量。",
    syncLocalOnly: "云端存储还没开通，日记暂时只保存在这台设备的浏览器里。（{seen}）",
    syncUploadFail: "上传本地日记时出错（{err}），稍后会再试。",
    synced: "✓ 已同步到云端，手机和电脑都能看到你的日记。",
    syncDeleteFail: "云端删除失败（{err}），下次同步时这条记录可能会重新出现。",
    storageFull: "⚠️ 浏览器存储空间不足，这次占卜没能存进日记。",
    journalSignIn: "登录后可以看到你的塔罗日记。",
    journalEmpty: "还没有记录。完成一次占卜后，会自动出现在这里。",
    overall: "整体解读",
    followupCount: "追问 {n} 次",
    openEntry: "打开这条记录",
    del: "删除",
    confirmDel: "确认删除？",
    followupsUsed: "这次占卜的追问次数已用完，可以再占一次。",
    followupsLeft: "还可以追问 {n} 次",
    zoomExtra: "放大查看补充牌{name}",
    extraBadge: "补充牌",
    followupN: "追问 {n}",
    extraLabel: "补充牌 · 追问 {n}",
    saving: "正在保存……",
    noteSavedOk: "笔记已保存 ✓",
    noteFull: "⚠️ 浏览器存储空间不足，笔记没能保存。",
    loadFail: "无法加载 {src}",
    authLoadFailGate: "登录服务暂时加载不出来，可以先用游客进入，或稍后刷新再试。",
    authLoadFailBtn: "登录服务加载失败",
    authLoadingBtn: "正在加载……",
    authFailRefresh: "登录服务暂时加载不出来，请刷新页面再试。",
    signInToStart: "请先登录或注册，就可以开始占卜了。",
    authStillLoading: "登录组件还在加载，请稍等几秒。",
    authFailLater: "登录服务暂时加载不出来，请稍后刷新再试。",
    authStillLoadingTap: "登录组件还在加载，请稍等几秒再点。",
    summaryTitle: "整体解读",
    adviceTitle: "给你的建议",
    zoomCard: "放大查看{name}",
    readingTitle: "牌 的 启 示",
    translating: "正在把这次解读翻译成中文……",
    translateFail: "暂时没能翻译（{err}），先显示原文。",
  },
  en: {
    title: "Ascolta",
    eyebrow: "✦ TAROT ✦",
    tagline: "Be still, and listen to what the cards whisper",
    switchLang: "中文",
    switchLangLabel: "切换到中文",
    journal: "Tarot Journal",
    gateTitle: "Welcome to Ascolta",
    gateSub: "Once you sign in, every reading is saved to your tarot journal, where you can add notes and ask follow-up questions, on any device.",
    signInUp: "Sign in / Sign up",
    enterAsGuest: "Continue as guest",
    gateNote: "Guests can try one reading, but it won't be saved and you can't ask follow-up questions.",
    chooseTopic: "Choose a topic",
    askWhat: "What would you like to ask?",
    chooseSpread: "Choose a spread",
    cardBack: "Card back",
    topicAria: "Topic",
    spreadAria: "Spread",
    backAria: "Card back",
    examplesAria: "Example questions",
    shuffle: "Shuffle the deck",
    soundOff: "Turn sound on",
    soundOnLabel: "Turn sound off (music and bells)",
    musicPick: "Choose background music",
    musicTitle: "Background music",
    musicHint: "Tap one to hear it",
    music_starlight: "Starlight",
    music_starlight_d: "Soft pads and a music box (the original)",
    music_bowls: "Singing bowls",
    music_bowls_d: "A low hum and ringing bowls, for stillness",
    music_harp: "Harp",
    music_harp_d: "Slow, gentle harp arpeggios",
    music_rain: "Rainy night",
    music_rain_d: "Soft rain with a few quiet piano notes",
    doorTitle: "Welcome to the tarot shop",
    doorSub: "Step in, and leave the noise of the world at the door.\nHere you can set everything down, and let me listen to the voice inside you.",
    doorEnter: "Step inside",
    doorQuiet: "Enter quietly",
    doorHint: "Best with headphones · turn sound off any time, top right",
    calmToggle: "Take a few calm breaths before shuffling",
    calmTag: "✦ BREATHE ✦",
    calmIntro: "First, let yourself settle",
    calmIntroSub: "Drop your shoulders and bring your attention back to your breath.",
    calmIntroQ: "Quietly hold your question in mind: “{q}”",
    breatheTitle: "Follow the light. Three deep breaths.",
    breatheIn: "In",
    breatheOut: "Out",
    breatheInSub: "Breathe in slowly through your nose…",
    breatheOutSub: "And let it all out, gently…",
    breathCount: "Breath {n} of 3",
    calmReady: "Good. Don't overthink it now.",
    calmReadySub: "Go with your first feeling and pick the {need} cards that call to you most.",
    calmReadySub1: "Go with your first feeling and pick the one card that calls to you most.",
    calmGo: "I'm ready",
    calmSkip: "Skip",
    loading: "Loading…",
    backToChoose: "Go back",
    flipHint: "Tap each card to turn it over",
    allOpen: "All cards are turned over. Start the reading when you're ready",
    startReading: "✦ Read the cards ✦",
    guestCta: "Guest readings aren't saved and don't allow follow-up questions. Sign up to save readings to your tarot journal, write notes and ask follow-ups.",
    followup: "Ask a follow-up",
    followupHint: "Still wondering about something? Keep asking and the AI will answer using the same cards. If something feels unclear, you can draw one extra card too.",
    followupPh: "e.g. What exactly is the obstacle the second card talks about?",
    extraCard: "Draw an extra card",
    myNotes: "My notes",
    notePh: "Write down how you feel right now, what's going on, or how things turned out later…",
    noteSaved: "This reading has been saved to your tarot journal, and your notes save automatically.",
    again: "New reading",
    viewJournal: "View tarot journal",
    journalTitle: "Tarot Journal",
    whoPre: "",
    whoPost: "'s journal",
    switchAccount: "Switch account",
    journalHint: "Every reading is saved here automatically. Open one to look back at the reading, ask more questions or add notes.",
    connecting: "Connecting to the cloud…",
    backToReading: "Back to reading",
    close: "Close",
    imagery: "The picture",
    upright: "Upright",
    reversed: "Reversed",
    reversedParen: " (reversed)",
    pwTitle: "Enter the access password",
    pwWrong: "That password isn't right. Please try again.",
    ok: "OK",
    cardsCount: "{n} cards",
    cardsCountOne: "1 card",
    followTopic: "Match topic",
    backAuto: "Matching the topic: \"{topic}\" uses the {back} back",
    backFixed: "Always using the {back} back",
    leaveEmpty: "Or leave it blank for an overall reading on this topic",
    tryAsking: "Try asking:",
    deckCardAria: "Card {n}",
    confirmTip: "Tap again to confirm",
    shuffling: "Shuffling… hold your question in your mind",
    picked: "Your cards are chosen",
    tapAgain: "Tap this card again to confirm · or tap another card",
    pickN: "Trust your intuition and pick {need} · {left} to go",
    overallAsk: "Please give me an overall reading",
    flipAria: "Turn over card {n}",
    rotateUp: "↻ View upright",
    rotateBack: "↺ Back to reversed",
    originalWords: "Original: {q}",
    listening: "Listening to the cards…",
    netFail: "Couldn't connect. Please try again later.",
    netFailShort: "Couldn't connect",
    reqFail: "Request failed (server returned {status})",
    needSignIn: "Sign-in needed",
    serverStatus: "Server returned {status}",
    syncSignIn: "Sign in to see your tarot journal.",
    syncPassword: "Enter the password to sync your cloud journal. Showing readings saved on this device for now.",
    syncOffline: "Can't reach the cloud right now ({err}). Showing readings saved on this device.",
    syncEnvSeen: "The server sees these related variables: {names}, but not a working URL and token pair.",
    syncEnvNone: "The server doesn't have the Upstash connection variables yet.",
    syncLocalOnly: "Cloud storage isn't set up yet, so the journal is only saved in this browser for now. ({seen})",
    syncUploadFail: "Couldn't upload readings saved on this device ({err}). Will try again later.",
    synced: "✓ Synced to the cloud. Your journal is on your phone and computer.",
    syncDeleteFail: "Couldn't delete it from the cloud ({err}). It may come back next time it syncs.",
    storageFull: "⚠️ This browser's storage is full, so this reading couldn't be saved to the journal.",
    journalSignIn: "Sign in to see your tarot journal.",
    journalEmpty: "Nothing here yet. Your readings will appear here once you've done one.",
    overall: "Overall reading",
    followupCount: "{n} follow-ups",
    openEntry: "Open this reading",
    del: "Delete",
    confirmDel: "Delete?",
    followupsUsed: "You've used all follow-up questions for this reading. You can start a new one.",
    followupsLeft: "{n} follow-up questions left",
    zoomExtra: "Zoom in on the extra card, {name}",
    extraBadge: "Extra card",
    followupN: "Follow-up {n}",
    extraLabel: "Extra card · Follow-up {n}",
    saving: "Saving…",
    noteSavedOk: "Notes saved ✓",
    noteFull: "⚠️ This browser's storage is full, so your notes couldn't be saved.",
    loadFail: "Couldn't load {src}",
    authLoadFailGate: "Sign-in couldn't load right now. You can continue as a guest, or refresh and try again later.",
    authLoadFailBtn: "Sign-in failed to load",
    authLoadingBtn: "Loading…",
    authFailRefresh: "Sign-in couldn't load. Please refresh the page and try again.",
    signInToStart: "Sign in or sign up to start a reading.",
    authStillLoading: "Sign-in is still loading. Please wait a few seconds.",
    authFailLater: "Sign-in couldn't load. Please refresh and try again later.",
    authStillLoadingTap: "Sign-in is still loading. Wait a few seconds and tap again.",
    summaryTitle: "Overall reading",
    adviceTitle: "Advice for you",
    zoomCard: "Zoom in on {name}",
    readingTitle: "What the cards reveal",
    translating: "Translating this reading into English…",
    translateFail: "Couldn't translate it right now ({err}), so here is the original.",
  },
};

export function t(key, vars = {}) {
  const s = UI[lang][key] ?? UI.zh[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export const topics = () => TOPICS[lang];
export const spreads = () => SPREADS[lang];
export const topicGuide = () => TOPIC_GUIDE[lang];
export const backs = () => BACKS[lang];
// Example questions in every language, so a tapped example is never mistaken for the user's own words.
export const allExamples = () => Object.values(TOPIC_GUIDE).flatMap((g) => Object.values(g).flatMap((x) => x.ex));

// A card's text in the current language.
export function cardName(card) {
  return lang === "en" ? card.nameEn : card.name;
}
// The other language's name, shown as a subtitle in the card detail.
export function cardAltName(card) {
  return lang === "en" ? card.name : card.nameEn;
}
export function cardSide(card, reversed) {
  const src = lang === "en" && card.en ? card.en : card;
  return reversed ? src.reversed : src.upright;
}
export function cardImagery(card) {
  return lang === "en" && card.en ? card.en.imagery : card.imagery;
}

// For the check script: both languages must define the same keys.
export const _all = { UI, TOPICS, SPREADS, TOPIC_GUIDE, BACKS };
