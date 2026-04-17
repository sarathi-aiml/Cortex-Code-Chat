/**
 * Detect whether the user's input is a "send to other wrapper" intent.
 *
 * Supports natural language phrasings with optional preambles:
 *   "can you ask alex ...", "please tell alex ...", "could you send to alex ..."
 *   "tell <name> [to] <payload>"
 *   "ask [to] <name> [to] <payload>"
 *   "send <payload> to <name>"
 *   "say <payload> to <name>"
 *   "message <name> <payload>"
 *   "<name>, <payload>"
 *   "<name> <payload>"   (name-first)
 *
 * Target is always the opposite wrapper (alex ↔ dave).
 *
 * @param {string} text   - Raw user input
 * @param {string} myName - Current wrapper's name ("alex" or "dave")
 * @returns {{ isSend: true, target: string, payload: string } | { isSend: false }}
 */
export function detectSendIntent(text, myName) {
  const other = myName === "alex" ? "dave" : "alex";
  const t = text.trim();

  let match;

  // Optional preamble: "can you", "could you", "please", "would you", "will you"
  const pre = `(?:(?:can|could|will|would)\\s+you\\s+|please\\s+)?`;

  // "send <payload> to <name>"
  match = t.match(new RegExp(`^${pre}send\\s+(.+?)\\s+to\\s+${other}\\s*$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  // "say <payload> to <name>"
  match = t.match(new RegExp(`^${pre}say\\s+(.+?)\\s+to\\s+${other}\\s*$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  // "tell <name> [to] <payload>"
  match = t.match(new RegExp(`^${pre}tell\\s+${other}\\s+(?:to\\s+)?(.+)$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  // "ask [to] <name> [to/about/for] <payload>"
  match = t.match(new RegExp(`^${pre}ask\\s+(?:to\\s+)?${other}\\s+(?:to\\s+|about\\s+|for\\s+)?(.+)$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  // "message <name> <payload>"
  match = t.match(new RegExp(`^${pre}message\\s+${other}\\s+(.+)$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  // "forward [this] to <name> [: payload]" or "relay to <name>"
  match = t.match(new RegExp(`^${pre}(?:forward|relay)\\s+(?:this\\s+)?to\\s+${other}(?:\\s*[:\\-]?\\s*(.+))?$`, "i"));
  if (match) return { isSend: true, target: other, payload: (match[1] || "please review my last message").trim() };

  // "<name>, <payload>"  (name + comma)
  match = t.match(new RegExp(`^${other}\\s*,\\s*(.+)$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  // "<name> <payload>"  (name-first, natural: "alex tell me...", "alex what is...")
  match = t.match(new RegExp(`^${other}\\s+(.+)$`, "i"));
  if (match) return { isSend: true, target: other, payload: match[1].trim() };

  return { isSend: false };
}
