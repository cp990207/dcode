/**
 * E2E 浏览器启动：msedge channel → 本机 Edge/Chrome 可执行文件路径。
 *
 * 用户已经开着 Edge 时，`chromium.launch()` 会失败：新进程被 Edge 当成
 * “已运行实例的命令”转发后立刻退出，Playwright 报
 * “Target page, context or browser has been closed”。改用独立 profile 的
 * persistent context 可以绕开单实例转发，因此两种方式都试。
 */
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BROWSER_CANDIDATES = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];

/** 把 BrowserContext 包成脚本使用的 Browser 形状。 */
function adaptContext(context, profileDir) {
  return {
    async newPage(options) {
      const page = await context.newPage();
      if (options?.viewport) await page.setViewportSize(options.viewport);
      return page;
    },
    contexts() {
      return [context];
    },
    async close() {
      await context.close().catch(() => undefined);
      rmSync(profileDir, { recursive: true, force: true });
    },
  };
}

export async function launchE2EBrowser({ chromium, log }) {
  const attempts = [
    { label: "msedge channel", options: { channel: "msedge" } },
    ...BROWSER_CANDIDATES.filter((candidate) => existsSync(candidate)).map((candidate) => ({
      label: candidate,
      options: { executablePath: candidate },
    })),
  ];
  for (const attempt of attempts) {
    try {
      return await chromium.launch({ ...attempt.options, headless: true });
    } catch (error) {
      log(`浏览器启动失败 ${attempt.label}：${error.message}`);
      const profileDir = mkdtempSync(join(tmpdir(), "dcode-e2e-browser-"));
      try {
        const context = await chromium.launchPersistentContext(profileDir, {
          ...attempt.options,
          headless: true,
        });
        log(`改用独立 profile 启动成功：${attempt.label}`);
        return adaptContext(context, profileDir);
      } catch (persistentError) {
        log(`独立 profile 启动失败 ${attempt.label}：${persistentError.message}`);
        rmSync(profileDir, { recursive: true, force: true });
      }
    }
  }
  throw new Error("找不到可用的 Edge/Chrome");
}
