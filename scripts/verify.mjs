#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { collectChangedFiles, formatVerificationPlan, PROFILES, selectVerificationPlan } from "./verification-plan.mjs";
import { runVerificationPlan } from "./lib/verification-runner.mjs";

const USAGE = `usage: node scripts/verify.mjs [--profile docs|quick|merge|desktop|release] [--base main]
       [--report path] [--owner development|merge|release|independent]
       [--no-cache | --fresh] [--cache-release]

Sequentially execute the selected verification plan and write durable evidence
under artifacts/verification/. --report chooses the latest report path (default:
artifacts/verification/latest.json). Successful evidence is reused only for the
same source fingerprint, command and environment. Build/desktop/package/artifact
commands are always fresh unless --cache-release is explicitly supplied.`;

function parseArgs(argv) {
  const options = { profile: "merge", base: "main", report: "artifacts/verification/latest.json", owner: "development", cacheRelease: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = (name) => {
      const next = argv[++index];
      if (!next || next.startsWith("--")) throw new Error(`${name} requires a value`);
      return next;
    };
    if (arg === "--profile") options.profile = value("--profile");
    else if (arg === "--base") options.base = value("--base");
    else if (arg === "--report") options.report = value("--report");
    else if (arg === "--owner") options.owner = value("--owner");
    else if (arg === "--no-cache" || arg === "--fresh") options.fresh = true;
    else if (arg === "--cache-release") options.cacheRelease = true;
    else if (arg === "--help" || arg === "-h") return null;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!PROFILES.includes(options.profile)) throw new Error(`unknown verification profile: ${options.profile}`);
  if (!["development", "merge", "release", "independent"].includes(options.owner)) throw new Error(`unknown verification owner: ${options.owner}`);
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options) {
      console.log(USAGE);
    } else {
      const changedFiles = collectChangedFiles({ base: options.base });
      const plan = selectVerificationPlan({ profile: options.profile, changedFiles });
      console.log(formatVerificationPlan(plan, { profile: options.profile, changedFiles }));
      console.log("");
      const report = await runVerificationPlan({ ...options, reportPath: options.report, plan, changedFiles });
      process.exitCode = report.exitCode ?? 1;
    }
  } catch (error) {
    console.error(`[verify] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
