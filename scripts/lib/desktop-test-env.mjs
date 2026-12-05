/**
 * Electron 测试子进程环境：移除会把 Electron 切成 Node 模式的污染变量。
 * Windows 环境变量名大小写不敏感，因此不能只删除一种拼写。
 */
export function desktopTestEnv(overrides = {}) {
  const env = { ...process.env, ...overrides };
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === "electron_run_as_node") delete env[key];
  }
  return env;
}
