#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { collectChangedFiles, formatVerificationPlan, PROFILES, selectVerificationPlan } from "./verification-plan.mjs";
import { runVerificationPlan } from "./lib/verification-runner.mjs";

const USAGE = `usage: node scripts/verify.mjs [--profile docs|quick|merge|package|desktop|release] [--base main]
       [--budget-seconds N] [--files a,b] [--report path] [--owner development|merge|release|independent]
       [--no-cache | --fresh] [--cache-release]

Executes the selected verification plan and writes durable evidence under
artifacts/verification/. --budget-seconds applies to package/desktop profiles
(default 300; 0 disables budget-based deferral) and is never used to skip tests
silently: deferred suites are listed in stdout and report.deferredSteps. --profile
release always runs the complete matrix. Successful evidence is reused only for
the same source fingerprint and environment; local dir-only desktop builds and
--fast desktop tests also verify their output artifacts still exist and match.
Compressed installer builds, publication and full desktop regression are always
fresh unless --cache-release is explicitly supplied.`;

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
    else if (arg === "--budget-seconds") options.budgetSeconds = Number(value("--budget-seconds"));
    else if (arg === "--files") options.files = value("--files").split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg === "--report") options.report = value("--report");
    else if (arg === "--owner") options.owner = value("--owner");
    else if (arg === "--no-cache" || arg === "--fresh") options.fresh = true;
    else if (arg === "--cache-release") options.cacheRelease = true;
    else if (arg === "--help" || arg === "-h") return null;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!PROFILES.includes(options.profile)) throw new Error(`unknown verification profile: ${options.profile}`);
  if (options.budgetSeconds !== undefined && (!Number.isFinite(options.budgetSeconds) || options.budgetSeconds < 0)) {
    throw new Error(`--budget-seconds must be a non-negative number, got ${options.budgetSeconds}`);
  }
  if (!["development", "merge", "release", "independent"].includes(options.owner)) throw new Error(`unknown verification owner: ${options.owner}`);
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options) {
      console.log(USAGE);
    } else {
      const changedFiles = options.files ?? collectChangedFiles({ base: options.base });
      let runtimeCurrent = false;
      if (options.profile === "package" || options.profile === "desktop" || options.profile === "merge") {
        try {
          const { isRuntimeBuildCurrent } = await import("./runtime-build-cache.mjs");
          runtimeCurrent = isRuntimeBuildCurrent();
        } catch {
          runtimeCurrent = false;
        }
      }
      const plan = selectVerificationPlan({ profile: options.profile, changedFiles, budgetSeconds: options.budgetSeconds, runtimeCurrent });
      console.log(formatVerificationPlan(plan, { profile: options.profile, changedFiles }));
      console.log("");
      const report = await runVerificationPlan({
        ...options,
        deferredSteps: plan.deferred ?? [],
        budgetSeconds: plan.budgetSeconds ?? null,
        reportPath: options.report,
        plan,
        changedFiles,
      });
      process.exitCode = report.exitCode ?? 1;
    }
  } catch (error) {
    console.error(`[verify] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
