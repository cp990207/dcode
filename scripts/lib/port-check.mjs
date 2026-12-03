#!/usr/bin/env node
/**
 * 端口检查：
 *   退出码 0 = 空闲；2 = 已被 dcode Server 使用；3 = 被其他服务占用。
 * 输出始终是 JSON，便于启动脚本判断。
 */
import net from "node:net";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const port = Number(option("--port", "3030"));
const connectTimeout = Number(option("--timeout", "1200"));

function canConnect() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const done = (value) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(connectTimeout);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

const occupied = await canConnect();
if (!occupied) {
  console.log(JSON.stringify({ port, status: "free" }));
  process.exit(0);
}

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 1500);
try {
  const response = await fetch(`http://127.0.0.1:${port}/api/server-info`, {
    cache: "no-store",
    signal: controller.signal,
  });
  const body = response.ok ? await response.json().catch(() => undefined) : undefined;
  if (body?.version) {
    console.log(
      JSON.stringify({ port, status: "dcode", version: body.version, protocolVersion: body.protocolVersion }),
    );
    process.exit(2);
  }
  console.log(JSON.stringify({ port, status: "occupied", detail: `HTTP ${response.status}` }));
  process.exit(3);
} catch (error) {
  console.log(
    JSON.stringify({
      port,
      status: "occupied",
      detail: error?.name === "AbortError" ? "HTTP 探测超时" : error.message,
    }),
  );
  process.exit(3);
} finally {
  clearTimeout(timer);
}
