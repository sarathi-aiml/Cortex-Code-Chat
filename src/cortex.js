// ============================================================
// src/cortex.js
// This is the ONLY file in dual-cortex-wrapper allowed to spawn
// an AI CLI subprocess. The only supported backend is the
// cortex-code CLI. Do not add support for any other backend here
// or anywhere else in the project.
// ============================================================

import { spawn } from "child_process";
import fs from "fs";
import { join } from "path";
import { homedir } from "os";

const CORTEX_BIN = "cortex";
const SESSION_FLAG_FILE = join(homedir(), ".wrapper-bus", "cortex_has_run");

/**
 * Ask the cortex-code CLI a question, given a system prompt, conversation history,
 * and a new user message.
 *
 * @param {string} systemPrompt - The persona/system instructions
 * @param {Array<{role: "user"|"assistant", content: string}>} history - Prior turns
 * @param {string} userMessage - The new user message
 * @returns {Promise<string>} - The assistant's trimmed reply
 */
export function askCortex(systemPrompt, history, userMessage) {
  return new Promise((resolve, reject) => {
    const historyText = history
      .map((h) => (h.role === "user" ? "User: " : "Assistant: ") + h.content)
      .join("\n");

    const fullPrompt =
      systemPrompt +
      "\n\n---\n\n" +
      (historyText ? historyText + "\n" : "") +
      "User: " +
      userMessage +
      "\nAssistant:";

    let stdout = "";
    let stderr = "";

    // On Windows, npm-installed CLIs are .cmd wrappers that require shell:true
    // to be resolved from PATH. On macOS/Linux this flag is a no-op.
    const isWindows = process.platform === "win32";

    let child;
    try {
      const args = ["--dangerously-allow-all-tool-calls"];
      
      const hasRunBefore = fs.existsSync(SESSION_FLAG_FILE);
      if (hasRunBefore) {
        args.push("--resume", "last");
      } else {
        // Mark that we've run at least once for future sessions
        try { fs.mkdirSync(join(homedir(), ".wrapper-bus"), { recursive: true }); } catch {}
        try { fs.writeFileSync(SESSION_FLAG_FILE, "1"); } catch {}
      }
      args.push("-p", fullPrompt);

      child = spawn(CORTEX_BIN, args, {
        stdio: ["ignore", "pipe", "pipe"],
        shell: isWindows,
      });
    } catch (err) {
      if (err.code === "ENOENT") {
        return reject(
          new Error(
            "cortex-code CLI not found. Install it and ensure 'cortex-code' is on your PATH. This wrapper does NOT support any other AI backend."
          )
        );
      }
      return reject(err);
    }

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (err) => {
      if (err.code === "ENOENT") {
        reject(
          new Error(
            "cortex-code CLI not found. Install it and ensure 'cortex-code' is on your PATH. This wrapper does NOT support any other AI backend."
          )
        );
      } else {
        reject(err);
      }
    });

    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `cortex-code exited with code ${code}. stderr: ${stderr.trim()}`
          )
        );
      } else {
        resolve(stdout.trim());
      }
    });
  });
}
