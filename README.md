# dual-cortex-wrapper

Two AI personas — **Alex** (Data Engineer) and **Dave** (Product Manager) — running as long-lived REPLs in separate terminal tabs, both powered **exclusively by the `cortex-code` CLI**, communicating through a shared file-based message bus.

---

## What it does

- **Alex** is a Data Engineer persona. Ask him about ETL pipelines, SQL, Spark, Airflow, dbt, data modeling, and observability.
- **Dave** is a Product Manager persona. He rewrites your casual requests into properly structured instructions before sending them to Alex, and summarizes Alex's replies back in plain language.
- Both run as interactive REPLs in separate terminals.
- When Dave sends a message to Alex, it passes through a file-based message bus at `~/.wrapper-bus/messages.jsonl`.
- Alex automatically processes incoming messages and sends replies back to Dave, who then summarizes them for you.

> **NOTE:** This wrapper supports **ONLY the `cortex-code` CLI** as its AI backend. No other AI CLI is supported, and no fallback exists.

---

## Prerequisites

- **Node.js 18+**
- **`cortex-code` CLI** installed globally and available on your `PATH`

Verify with:
```bash
cortex-code --version
```

---

## Install

```bash
cd dual-cortex-wrapper
npm install -g .
```

This registers two global commands: `alex` and `dave`.

---

## How to run

Open **two terminal tabs**:

**Terminal 1 — Alex:**
```bash
alex
```

**Terminal 2 — Dave:**
```bash
dave
```

Each terminal shows a colored banner confirming the persona is online. Alex is displayed in **cyan** and Dave in **magenta**.

---

## Example flow

```
# In the Dave terminal:
dave> tell alex to design a small ETL pipeline

# Or, for something fun:
dave> tell alex to make some pancakes shortly

(Dave is restructuring the message...)
[sending to alex]: Context: We need to build a small data pipeline for our project.
Specific ask: Please design a small ETL pipeline that extracts data from a source,
transforms it, and loads it into a destination.
Constraints: Keep it simple and suitable for a small dataset.
Expected output: A step-by-step description of the pipeline stages, tools recommended,
and a brief example.

# In the Alex terminal (message arrives automatically):
📨 Message from dave: Context: We need to build a small data pipeline...

Alex: Here's a simple ETL pipeline design:
1. Extract: Use Python + requests or psycopg2 to pull data from the source...
...
SUMMARY: Designed a small ETL pipeline using Python, Pandas, and PostgreSQL.

# Back in Dave terminal (reply arrives automatically):
📬 Reply from alex: Here's a simple ETL pipeline design...

Dave: Alex has outlined a clear ETL pipeline: ...
SUMMARY: Summarized Alex's ETL pipeline design for the user.
```

---

## REPL commands

| Command    | Description                              |
|------------|------------------------------------------|
| `/help`    | Show available commands and send patterns |
| `/exit`    | Exit the REPL                            |
| `/quit`    | Exit the REPL                            |
| `/history` | Print in-memory conversation history     |
| `/clear`   | Clear conversation history               |
| `/role`    | Print the loaded system prompt           |

---

## Send messages to the other persona

The following natural-language patterns are all recognized (case-insensitive). Optional preambles like `can you`, `could you`, `please`, `would you`, and `will you` are also supported.

| Pattern | Example |
|---|---|
| `send <message> to <name>` | `send a status update to alex` |
| `tell <name> [to] <message>` | `tell alex to review the pipeline` |
| `say <message> to <name>` | `say hello to alex` |
| `ask <name> [to/about/for] <message>` | `ask alex about data modeling` |
| `message <name> <message>` | `message alex what is dbt?` |
| `forward [this] to <name>` | `forward this to alex` |
| `relay to <name>` | `relay to dave` |
| `<name>, <message>` | `alex, what tools do you recommend?` |
| `<name> <message>` | `alex explain Airflow DAGs` |

**With preamble:**
```
can you tell alex to check the schema changes
please ask alex about partitioning strategies
```

---

## Customizing personas

Edit [roles/alex.md](roles/alex.md) or [roles/dave.md](roles/dave.md) — no code changes required. Both files are loaded at startup. Changes take effect on the next launch.

**Alex's role** covers: ETL/ELT pipelines, SQL, Python, Spark, Airflow, dbt, data modeling, warehousing, and observability.

**Dave's role** covers: Structuring instructions clearly, breaking down vague requests, coordinating communication, and summarizing technical replies.

---

## Project structure

```
dual-cortex-wrapper/
├── bin/
│   ├── alex.js          # Entry point for the `alex` command
│   └── dave.js         # Entry point for the `dave` command
├── src/
│   ├── repl.js          # Core REPL loop, banner, help, and bus wiring
│   ├── cortex.js        # Spawns the cortex-code CLI subprocess (single backend)
│   ├── bus.js           # File-based message bus (read/write ~/.wrapper-bus/)
│   ├── parser.js        # Detects "send to other wrapper" intent in user input
│   └── roleLoader.js    # Loads persona system prompts from roles/
├── roles/
│   ├── alex.md          # Alex's system prompt / persona definition
│   └── dave.md         # Dave's system prompt / persona definition
└── package.json
```

---

## Message bus

```
~/.wrapper-bus/messages.jsonl
```

Each line is a JSON object with these fields:

| Field       | Type    | Description                                      |
|-------------|---------|--------------------------------------------------|
| `id`        | string  | Unique message ID                                |
| `from`      | string  | Sender name (`alex` or `dave`)                  |
| `to`        | string  | Recipient name (`alex` or `dave`)               |
| `text`      | string  | Message content                                  |
| `timestamp` | string  | ISO 8601 timestamp                               |
| `delivered` | boolean | Whether the recipient has processed this message |
| `isReply`   | boolean | `true` if this is an auto-reply, not a new message |

Delete this file to reset the message bus and start fresh.

---

## Troubleshooting

### `cortex` not found

```
Error: cortex-code CLI not found. Install it and ensure 'cortex-code' is on your PATH.
This wrapper does NOT support any other AI backend.
```

**Fix:** Ensure the `cortex-code` CLI is installed and available on your PATH:

```bash
cortex-code --version
```

This wrapper will **not** fall back to any other AI CLI. `cortex-code` is the only supported backend.

---

### Messages not being received

- Make sure **both** terminals are running (`alex` and `dave` both started).
- Check the bus file exists: `cat ~/.wrapper-bus/messages.jsonl`
- If the file is corrupted or stale, delete it: `rm ~/.wrapper-bus/messages.jsonl`

---

### Conversation feels out of context

Use `/clear` in the relevant terminal to reset that persona's in-memory conversation history. This does not affect the message bus.

---

## License

MIT
