import readline from "readline";
import { loadRole } from "./roleLoader.js";
import { askCortex } from "./cortex.js";
import { ensureBusFile, initBus, watchBus, sendMessage } from "./bus.js";
import { detectSendIntent } from "./parser.js";

// ANSI color codes
const COLORS = {
  alex: "\x1b[36m",    // cyan
  dave: "\x1b[35m",   // magenta
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
};

function colorFor(name) {
  return COLORS[name] || COLORS.reset;
}

function printBanner(myName, role) {
  const color = colorFor(myName);
  const reset = COLORS.reset;
  const bold = COLORS.bold;
  const line = "════════════════════════════════";
  console.log(`\n${color}${bold}${line}${reset}`);
  console.log(`${color}${bold}   ${role.name} is online${reset}`);
  console.log(`${color}   Backend: cortex-code${reset}`);
  console.log(`${color}   Role loaded from roles/${myName}.md${reset}`);
  console.log(`${color}   Type /help for commands${reset}`);
  console.log(`${color}${bold}${line}${reset}\n`);
}

function printHelp() {
  console.log(
    [
      "",
      "  Commands:",
      "    /help     — Show this help message",
      "    /exit     — Exit the REPL",
      "    /quit     — Exit the REPL",
      "    /history  — Print conversation history",
      "    /clear    — Clear conversation history",
      "    /role     — Print the loaded system prompt",
      "",
      "  Send messages to the other wrapper:",
      '    send <message> to <name>',
      '    tell <name> [to] <message>',
      '    say <message> to <name>',
      '    ask [to] <name> [to] <message>',
      '    message <name> <message>',
      '    <name>, <message>',
      '    <name> <message>           (name first)',
      "",
    ].join("\n")
  );
}

/**
 * Build the full system prompt by prepending a hard meta-context block
 * so cortex-code does not confuse our external REPL setup with its own
 * internal agent/teammate features.
 */
function buildSystemPrompt(myName, roleSystemPrompt) {
  const other = myName === "alex" ? "Dave" : "Alex";
  const meta = `
=== CRITICAL SETUP CONTEXT — READ FIRST ===
You are running as a standalone terminal REPL persona. This is NOT a cortex session with teammates or agents.
- You are: ${myName.charAt(0).toUpperCase() + myName.slice(1)}
- The other persona (${other}) is running in a SEPARATE terminal process on the same machine.
- Communication between you happens through an EXTERNAL file-based message bus managed by the wrapper software.
- Do NOT use cortex's /agents, /skill, or teammate features. They are irrelevant here.
- Do NOT say things like "there is no teammate named ${other}" — ${other} exists in their own terminal.
- When you see "[Incoming message from ${other.toLowerCase()}]", that message arrived via the external bus. Process it and reply as your persona.
- When you see "[Reply received from ${other.toLowerCase()}]", summarize it for the user. Do not auto-forward it.
- Stay in character at all times. Answer based on your expertise.
===========================================

`.trimStart();
  return meta + roleSystemPrompt;
}

/**
 * Start the REPL for the given wrapper identity.
 * @param {string} myName - "alex" or "dave"
 */
export async function startRepl(myName) {
  // 1. Load role FIRST — exit immediately on failure
  let role;
  try {
    role = loadRole(myName);
  } catch (err) {
    console.error(`\x1b[31mError: ${err.message}\x1b[0m`);
    process.exit(1);
  }

  // Augment the system prompt with meta-context to prevent cortex session bleed
  role.systemPrompt = buildSystemPrompt(myName, role.systemPrompt);

  // 2. In-memory conversation history
  const history = [];

  // 3. Set up bus
  ensureBusFile();
  initBus(myName);

  // 4. Print banner
  printBanner(myName, role);

  // 5. Create readline interface
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: `${colorFor(myName)}${myName}> \x1b[0m`,
  });

  // Handle incoming messages from the other wrapper
  async function handleIncoming(msg) {
    const label = msg.isReply ? "📬 Reply" : "📨 Message";
    process.stdout.write(`\n\x1b[33m${label} from ${msg.from}: ${msg.text}\x1b[0m\n`);

    const incomingTurn = msg.isReply
      ? `[Reply received from ${msg.from}]\n${msg.text}\n\nSummarize this reply for the user.`
      : `[Incoming message from ${msg.from}]\n${msg.text}\n\nPlease process this and reply.`;

    let reply;
    try {
      reply = await askCortex(role.systemPrompt, history, incomingTurn);
    } catch (err) {
      console.error(`\x1b[31mError calling cortex-code: ${err.message}\x1b[0m`);
      rl.prompt();
      return;
    }

    const color = colorFor(myName);
    console.log(`\n${color}${role.name}: ${reply}\x1b[0m\n`);

    // Push both turns to history
    history.push({ role: "user", content: incomingTurn });
    history.push({ role: "assistant", content: reply });

    // Auto-send reply back ONLY for original messages, not replies (prevents echo loop)
    if (!msg.isReply) {
      sendMessage(myName, msg.from, reply, true);
    }

    rl.prompt();
  }

  // Start watching the bus after readline is set up
  watchBus(myName, handleIncoming);

  rl.prompt();

  rl.on("line", async (line) => {
    const input = line.trim();

    if (!input) {
      rl.prompt();
      return;
    }

    // Built-in commands
    if (input === "/exit" || input === "/quit") {
      console.log(`\n${colorFor(myName)}Goodbye from ${role.name}!\x1b[0m\n`);
      rl.close();
      process.exit(0);
    }

    if (input === "/help") {
      printHelp();
      rl.prompt();
      return;
    }

    if (input === "/history") {
      if (history.length === 0) {
        console.log("\n  (no history yet)\n");
      } else {
        console.log("\n--- Conversation History ---");
        for (const turn of history) {
          const label = turn.role === "user" ? "You" : role.name;
          console.log(`  ${label}: ${turn.content}`);
        }
        console.log("---------------------------\n");
      }
      rl.prompt();
      return;
    }

    if (input === "/clear") {
      history.length = 0;
      console.log(`\n  ${colorFor(myName)}History cleared.\x1b[0m\n`);
      rl.prompt();
      return;
    }

    if (input === "/role") {
      console.log(`\n--- System Prompt for ${role.name} ---\n${role.systemPrompt}\n--------------------------------------\n`);
      rl.prompt();
      return;
    }

    // Detect send intent
    const intent = detectSendIntent(input, myName);

    if (intent.isSend) {
      let finalPayload = intent.payload;

      // Dave rewrites the message before sending
      if (myName === "dave") {
        const metaPrompt =
          "You are a communication specialist. Rewrite the following casual request as a properly structured instruction for Alex the Data Engineer. Include: context, the specific ask, any constraints, and the expected output format. Output ONLY the rewritten instruction, nothing else.";
        try {
          process.stdout.write(`${colorFor(myName)}(Dave is restructuring the message...)\x1b[0m\n`);
          finalPayload = await askCortex(metaPrompt, [], intent.payload);
        } catch (err) {
          console.error(`\x1b[31mError calling cortex-code: ${err.message}\x1b[0m`);
          rl.prompt();
          return;
        }
      }

      console.log(`\n${colorFor(myName)}[sending to ${intent.target}]: ${finalPayload}\x1b[0m\n`);
      sendMessage(myName, intent.target, finalPayload);

      history.push({
        role: "user",
        content: `(asked to relay to ${intent.target}): ${input}`,
      });

      rl.prompt();
      return;
    }

    // Normal chat turn
    let reply;
    try {
      reply = await askCortex(role.systemPrompt, history, input);
    } catch (err) {
      console.error(`\x1b[31mError calling cortex-code: ${err.message}\x1b[0m`);
      rl.prompt();
      return;
    }

    const color = colorFor(myName);
    console.log(`\n${color}${role.name}: ${reply}\x1b[0m\n`);

    history.push({ role: "user", content: input });
    history.push({ role: "assistant", content: reply });

    rl.prompt();
  });

  rl.on("close", () => {
    process.exit(0);
  });
}
