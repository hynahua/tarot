// The site can be used in Chinese or English. The browser sends its choice in
// the x-lang header; anything other than "en" means Chinese.
export function langOf(req) {
  const v = req?.headers?.["x-lang"];
  return (Array.isArray(v) ? v[0] : v) === "en" ? "en" : "zh";
}

// Picks the Chinese or English version of a message.
export const L = (lang, zh, en) => (lang === "en" ? en : zh);
