/**
 * Electron 测试子进程环境：移除会把 Electron 切成 Node 模式的污染变量，
 * 并注入隔离的测试凭据密钥，避免依赖真实系统凭据库。
 * Windows 环境变量名大小写不敏感，因此不能只删除一种拼写。
 */
const TEST_CREDENTIAL_SECRET = "dcode-desktop-test-only-credential-secret-32-bytes";

/**
 * 测试自带的 server 必须自己决定是否鉴权。
 * 在 dcode 桌面端内置 Agent 里跑 E2E 时，宿主进程会带着桌面端的
 * `ZCODE_SERVER_AUTH_TOKEN`；子进程继承后 `/api/*` 全部 401，
 * 就绪探测与浏览器会话都会失败。
 */
const INHERITED_SERVER_TOKEN_KEYS = ["ZCODE_SERVER_AUTH_TOKEN"];

function hasNonEmptyEnv(env, name) {
  const target = name.toLowerCase();
  return Object.keys(env).some(
    (key) => key.toLowerCase() === target && String(env[key] ?? "").length > 0,
  );
}

export function desktopTestEnv(overrides = {}) {
  const env = { ...process.env, ...overrides };
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === "electron_run_as_node") delete env[key];
  }
  for (const key of Object.keys(env)) {
    if (INHERITED_SERVER_TOKEN_KEYS.some((name) => name.toLowerCase() === key.toLowerCase())) {
      delete env[key];
    }
  }
  // Windows Credential Manager can be unavailable in CI/headless sessions.
  // Desktop tests must use an isolated secret instead of touching the real store.
  if (
    !hasNonEmptyEnv(env, "ZCODE_CREDENTIAL_SECRET") &&
    !hasNonEmptyEnv(env, "ZCODE_CREDENTIAL_SECRET_FILE")
  ) {
    env.ZCODE_CREDENTIAL_SECRET = TEST_CREDENTIAL_SECRET;
  }
  return env;
}
