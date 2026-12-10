/**
 * Electron 测试子进程环境：移除会把 Electron 切成 Node 模式的污染变量，
 * 并注入隔离的测试凭据密钥，避免依赖真实系统凭据库。
 * Windows 环境变量名大小写不敏感，因此不能只删除一种拼写。
 */
const TEST_CREDENTIAL_SECRET = "dcode-desktop-test-only-credential-secret-32-bytes";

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
