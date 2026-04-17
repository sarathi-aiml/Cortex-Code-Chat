import { mkdirSync, existsSync, readFileSync, writeFileSync, appendFileSync, watch } from "fs";
import { join } from "path";
import { homedir } from "os";

const BUS_DIR = join(homedir(), ".wrapper-bus");
const BUS_FILE = join(BUS_DIR, "messages.jsonl");

/**
 * Ensure the bus directory and file exist.
 */
export function ensureBusFile() {
  if (!existsSync(BUS_DIR)) {
    mkdirSync(BUS_DIR, { recursive: true });
  }
  if (!existsSync(BUS_FILE)) {
    writeFileSync(BUS_FILE, "", "utf8");
  }
}

/**
 * Generate a unique message ID.
 * @returns {string}
 */
export function generateId() {
  return Date.now() + "-" + Math.random().toString(36).slice(2, 10);
}

/**
 * Append a new message to the bus file.
 *
 * @param {string} from      - Sender name ("alex" or "dave")
 * @param {string} to        - Recipient name ("alex" or "dave")
 * @param {string} text      - Message content
 * @param {boolean} isReply  - True when this is an auto-reply; prevents echo loops
 */
export function sendMessage(from, to, text, isReply = false) {
  const msg = {
    id: generateId(),
    from,
    to,
    text,
    isReply,
    timestamp: Date.now(),
    delivered: [],
  };
  // Retry once on Windows EBUSY (file locked by the other process)
  try {
    appendFileSync(BUS_FILE, JSON.stringify(msg) + "\n", "utf8");
  } catch (err) {
    if (err.code === "EBUSY" || err.code === "EPERM") {
      setTimeout(() => {
        try {
          appendFileSync(BUS_FILE, JSON.stringify(msg) + "\n", "utf8");
        } catch {
          // silently drop if still locked
        }
      }, 100);
    }
  }
}

/**
 * Read all messages from the bus file.
 * Silently ignores malformed lines.
 * @returns {Array<object>}
 */
function readAllMessages() {
  const raw = readFileSync(BUS_FILE, "utf8");
  const messages = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      messages.push(JSON.parse(trimmed));
    } catch {
      // skip malformed lines
    }
  }
  return messages;
}

/**
 * Write all messages back to the bus file.
 * @param {Array<object>} messages
 */
function writeAllMessages(messages) {
  const content = messages.map((m) => JSON.stringify(m)).join("\n") + (messages.length > 0 ? "\n" : "");
  writeFileSync(BUS_FILE, content, "utf8");
}

/**
 * Mark all existing messages as already delivered to myName so
 * old messages from previous sessions are not replayed.
 *
 * @param {string} myName
 */
export function initBus(myName) {
  const messages = readAllMessages();
  let changed = false;
  for (const msg of messages) {
    if (msg.to === myName && !msg.delivered.includes(myName)) {
      msg.delivered.push(myName);
      changed = true;
    }
  }
  if (changed) {
    writeAllMessages(messages);
  }
}

/**
 * Watch the bus file for changes. When a new message arrives addressed to myName,
 * call onMessage(msg) and mark it as delivered.
 *
 * @param {string} myName
 * @param {function} onMessage - Called with each new message object
 */
export function watchBus(myName, onMessage) {
  let debounceTimer = null;

  const watcher = watch(BUS_FILE, () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        const messages = readAllMessages();
        const pending = messages.filter(
          (m) => m.to === myName && !m.delivered.includes(myName)
        );

        if (pending.length === 0) return;

        for (const msg of pending) {
          msg.delivered.push(myName);
          onMessage(msg);
        }

        writeAllMessages(messages);
      } catch {
        // Ignore transient read/write errors during concurrent access (common on Windows)
      }
    }, 100); // 100ms debounce — more reliable on Windows than 50ms
  });

  // Prevent unhandled watcher errors from crashing the process (can occur on Windows)
  watcher.on("error", () => {});
}
