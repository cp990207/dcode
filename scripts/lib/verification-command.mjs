import { existsSync, readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const ALLOWED_COMMANDS = new Set(["node", "git", "pnpm", "bash"]);

/**
 * Parse the planner's deliberately small command language. Commands are never
 * handed to cmd.exe, PowerShell or `bash -c`, so shell operators stay literal
 * only inside an argument and are rejected everywhere else.
 */
export function parseCommand(command) {
  if (typeof command !== "string" || !command.trim()) throw new Error("verification command is empty");
  if (command.includes("\n") || command.includes("\r") || command.includes("\0")) {
    throw new Error(`unsafe command metacharacter: ${JSON.stringify(command)}`);
  }
  const args = [];
  let token = "";
  let quote = null;
  let started = false;
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index];
    if (quote) {
      if (char === quote) {
        quote = null;
      } else if (quote === '"' && char === "\\" && (command[index + 1] === '"' || command[index + 1] === "\\")) {
        token += command[++index];
      } else {
        token += char;
      }
      started = true;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) {
      if (started) args.push(token);
      token = "";
      started = false;
    } else {
      if (/[&|<>^%!`;$()]/.test(char)) {
        throw new Error(`unsafe shell operator ${JSON.stringify(char)} in command: ${command}`);
      }
      token += char;
      started = true;
    }
  }
  if (quote) throw new Error(`unterminated quote in command: ${command}`);
  if (started) args.push(token);
  const [name, ...rest] = args;
  if (!ALLOWED_COMMANDS.has(name)) throw new Error(`unsupported verification command: ${name}`);
  return { command: name, args: rest };
}

function pathEntries(environment) {
  const key = Object.keys(environment).find((entry) => entry === "PATH")
    ?? Object.keys(environment).find((entry) => entry.toLowerCase() === "path");
  return key ? environment[key].split(delimiter).filter(Boolean) : [];
}

export function findRepositoryNode(root = ROOT, environment = process.env) {
  if (environment.DCODE_NODE_EXE && existsSync(environment.DCODE_NODE_EXE)) return environment.DCODE_NODE_EXE;
  const tools = join(root, ".tools");
  const preferred = join(tools, "node-v24.23.0-win-x64", "node.exe");
  if (existsSync(preferred)) return preferred;
  if (!existsSync(tools)) return null;
  const installed = readdirSync(tools)
    .filter((name) => /^node-v.+-win-x64$/.test(name))
    .sort()
    .reverse();
  for (const name of installed) {
    const candidate = join(tools, name, "node.exe");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function corepackEntry(root, nodeExecutable) {
  const local = join(dirname(nodeExecutable), "node_modules", "corepack", "dist", "pnpm.js");
  if (existsSync(local)) return local;
  const shim = join(root, ".tools", "bin", "pnpm.CMD");
  if (!existsSync(shim)) return null;
  const match = readFileSync(shim, "utf8").match(/[^\s"']*corepack[\\/]dist[\\/]pnpm\.js/i);
  if (!match) return null;
  const entry = match[0].replaceAll("\\", "/").replace("%~dp0", ".");
  const candidates = [entry, join(dirname(shim), entry)];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function windowsPnpmEntry(environment, root) {
  if (environment.DCODE_PNPM) {
    if (/\.(?:cjs|mjs|js)$/i.test(environment.DCODE_PNPM)) {
      return { executable: findRepositoryNode(root, environment) ?? process.execPath, args: [environment.DCODE_PNPM] };
    }
    const shimPath = environment.DCODE_PNPM;
    for (const name of ["pnpm.mjs", "pnpm.cjs"]) {
      const entry = join(dirname(shimPath), "node_modules", "pnpm", "bin", name);
      if (existsSync(entry)) return { executable: process.execPath, args: [entry] };
    }
    throw new Error(`cannot locate the Node entry next to ${shimPath}`);
  }
  const repositoryNode = findRepositoryNode(root, environment);
  if (repositoryNode) {
    const entry = corepackEntry(root, repositoryNode);
    if (!entry) throw new Error(`repository Node exists but its corepack pnpm.js is missing: ${repositoryNode}`);
    return { executable: repositoryNode, args: [entry] };
  }
  const candidates = pathEntries(environment).map((directory) => join(directory, "pnpm.cmd"));
  const shimPath = candidates.find((candidate) => existsSync(candidate));
  if (!shimPath) throw new Error("pnpm.cmd was not found on PATH (set DCODE_PNPM to its pnpm.cmd or Node entry)");
  for (const name of ["pnpm.mjs", "pnpm.cjs"]) {
    const entry = join(dirname(shimPath), "node_modules", "pnpm", "bin", name);
    if (existsSync(entry)) return { executable: process.execPath, args: [entry] };
  }
  throw new Error(`cannot locate the Node entry next to ${shimPath}; set DCODE_PNPM to pnpm.mjs`);
}

export function findWindowsBash(environment = process.env) {
  if (environment.DCODE_BASH && existsSync(environment.DCODE_BASH)) return environment.DCODE_BASH;
  if (environment.CODEBUDDY_CODE_GIT_BASH_PATH && existsSync(environment.CODEBUDDY_CODE_GIT_BASH_PATH)) {
    return environment.CODEBUDDY_CODE_GIT_BASH_PATH;
  }
  const gitCandidates = [];
  for (const directory of pathEntries(environment)) {
    if (/[\\/](?:git[\\/])?(?:cmd|bin)$/i.test(directory) || /PortableGit/i.test(directory)) {
      gitCandidates.push(join(directory, "git.exe"));
    }
  }
  try {
    const result = spawnSync("where.exe", ["git"], { encoding: "utf8", windowsHide: true });
    if (result.status === 0) gitCandidates.push(...result.stdout.split(/\r?\n/).filter(Boolean));
  } catch {
    // PATH-derived Git locations below still work when where.exe is unavailable.
  }
  for (const executable of gitCandidates) {
    const binDir = dirname(executable);
    const parentRoot = dirname(binDir); // .../Git/cmd or .../Git/bin or .../PortableGit/mingw64
    const gitRoot = dirname(parentRoot); // .../Git or .../PortableGit when executable is .../mingw64/bin/git.exe
    for (const candidate of [
      join(parentRoot, "bin", "bash.exe"),
      join(parentRoot, "usr", "bin", "bash.exe"),
      join(gitRoot, "bin", "bash.exe"),
      join(gitRoot, "usr", "bin", "bash.exe"),
    ]) {
      if (existsSync(candidate)) return candidate;
    }
  }
  throw new Error("Git Bash was not found; add Git to PATH or set DCODE_BASH to bash.exe");
}

export function resolveCommand(parsed, { environment = process.env, platform = process.platform, root = ROOT } = {}) {
  const repositoryNode = platform === "win32" ? findRepositoryNode(root, environment) : null;
  if (parsed.command === "node") return { executable: repositoryNode ?? process.execPath, args: parsed.args };
  if (parsed.command === "pnpm" && platform === "win32") {
    const entry = windowsPnpmEntry(environment, root);
    return { executable: entry.executable, args: [...entry.args, ...parsed.args] };
  }
  if (parsed.command === "bash" && platform === "win32") {
    return { executable: findWindowsBash(environment), args: parsed.args };
  }
  return { executable: parsed.command, args: parsed.args };
}

/**
 * Strip host-agent shell interception that breaks mktemp, xargs, sha256sum and
 * negative file-deletion tests (EXP-0130). User toolchains and TEMP/TMP stay intact.
 */
export function sanitizeHostShellEnvironment(environment, platform = process.platform) {
  if (platform !== "win32") return environment;
  const result = { ...environment };
  for (const key of Object.keys(result)) {
    const upper = key.toUpperCase();
    if (
      upper === "BASH_ENV" ||
      upper.startsWith("BASH_FUNC_RM") ||
      upper.startsWith("BASH_FUNC_RMDIR") ||
      upper.startsWith("BASH_FUNC_UNLINK") ||
      upper === "CODEBUDDY_MCP_CONFIG" ||
      upper === "CODEBUDDY_MCP_TRACE_SERVERS" ||
      upper.startsWith("CODEBUDDY_SAFE_DELETE")
    ) {
      delete result[key];
    }
  }
  if (typeof result.NODE_OPTIONS === "string" && /sandbox-center-runtime-kit|safe-delete|node-language-shim/i.test(result.NODE_OPTIONS)) {
    const cleaned = result.NODE_OPTIONS
      .replace(/--require=(?:"[^"]*"|'[^']*'|\S+)/g, (token) => (/sandbox-center-runtime-kit|safe-delete|node-language-shim/i.test(token) ? "" : token))
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned) result.NODE_OPTIONS = cleaned;
    else delete result.NODE_OPTIONS;
  }
  const pathKey = Object.keys(result).find((key) => key === "PATH")
    ?? Object.keys(result).find((key) => key.toLowerCase() === "path");
  if (pathKey) {
    result[pathKey] = result[pathKey]
      .split(delimiter)
      .filter((entry) => entry && !/sandbox-center-runtime-kit/i.test(entry) && !/[\\/]safe-bin$/i.test(entry))
      .join(delimiter);
  }
  // MSYS mktemp/sha256sum get a POSIX ASCII /tmp path; native Windows Node still uses TEMP/TMP.
  result.TMPDIR = "/tmp";
  return result;
}

/** Match .tools/activate.sh for direct pnpm/node steps and their lifecycle scripts. */
export function repositoryEnvironment({ root = ROOT, environment = process.env, platform = process.platform } = {}) {
  const cleanInherited = sanitizeHostShellEnvironment(environment, platform);
  const nodeExecutable = platform === "win32" ? findRepositoryNode(root, cleanInherited) : null;
  const pathDirectories = nodeExecutable ? [dirname(nodeExecutable), join(root, ".tools", "bin")] : [];
  const result = { ...cleanInherited };
  if (platform === "win32") {
    const pathKey = Object.keys(result).find((key) => key === "PATH")
      ?? Object.keys(result).find((key) => key.toLowerCase() === "path");
    const inheritedPath = pathKey ? result[pathKey] : "";
    for (const key of Object.keys(result)) {
      if (key.toLowerCase() === "path") delete result[key];
    }
    result.PATH = [...pathDirectories, ...inheritedPath.split(delimiter).filter(Boolean)].join(delimiter);
  }
  if (nodeExecutable) result.NODE_HOME = dirname(nodeExecutable);
  return { environment: result, nodeExecutable, pathDirectories };
}
