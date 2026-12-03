#!/usr/bin/env node
/**
 * 找到监听指定端口的 PID；找不到时退出码 1。
 * Windows 使用 netstat -ano；其他平台尝试 lsof/ss。
 */
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const index = args.indexOf("--port");
const port = Number(index >= 0 ? args[index + 1] : 3030);

function fromWindows() {
  const output = execSync("netstat -ano", { encoding: "utf8", timeout: 10000 });
  for (const line of output.split(/\r?\n/)) {
    if (!/LISTENING/i.test(line)) continue;
    if (!new RegExp(`[:.]${port}\\s`).test(line)) continue;
    const parts = line.trim().split(/\s+/);
    const pid = Number(parts.at(-1));
    if (Number.isFinite(pid) && pid > 0) return pid;
  }
  return undefined;
}

function fromUnix() {
  for (const command of [`lsof -ti tcp:${port}`, `ss -ltnp 'sport = :${port}'`]) {
    try {
      const output = execSync(command, { encoding: "utf8", timeout: 5000 }).trim();
      const match = output.match(/(\d+)/);
      if (match) return Number(match[1]);
    } catch {
      /* 尝试下一种方式 */
    }
  }
  return undefined;
}

const pid = process.platform === "win32" ? fromWindows() : fromUnix();
if (pid) {
  console.log(pid);
  process.exit(0);
}
process.exit(1);
