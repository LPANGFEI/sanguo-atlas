#!/usr/bin/env node
// 视觉回归一键入口：构建本地镜像 → 起镜像服务（8766）→ 调共享 visual-check 脚本 → 收尾。
// 用法：node scripts/visual/run.mjs [--seed | --diff-only | --fail-on-diff | --page <name>]
// 共享脚本默认取 ~/.agents/skills/visual-check/scripts/visual-check.mjs，可用环境变量 VISUAL_CHECK_SCRIPT 覆盖。
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, PORT, ensureVendor, buildMirror, createMirrorServer } from "./mirror.mjs";

const candidates = [
  process.env.VISUAL_CHECK_SCRIPT,
  path.join(os.homedir(), ".agents/skills/visual-check/scripts/visual-check.mjs"),
  path.join(os.homedir(), ".qoder/skills/visual-check/scripts/visual-check.mjs"),
].filter(Boolean);
const script = candidates.find((p) => fs.existsSync(p));
if (!script) {
  console.error("[visual] 找不到共享 visual-check 脚本（~/.agents/skills/visual-check/scripts/visual-check.mjs）；可用 VISUAL_CHECK_SCRIPT 指定");
  process.exit(1);
}

await ensureVendor();
buildMirror();
const server = createMirrorServer();
await new Promise((res) => server.listen(PORT, "127.0.0.1", res));
console.log(`[visual] 本地镜像：http://127.0.0.1:${PORT}/index.html`);

const child = spawn(process.execPath, [script, "--config", ".visual-check.json", ...process.argv.slice(2)], {
  cwd: ROOT,
  stdio: "inherit",
});
const code = await new Promise((res) => child.on("exit", (c) => res(c ?? 1)));
server.close();
process.exit(code);
