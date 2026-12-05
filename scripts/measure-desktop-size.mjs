#!/usr/bin/env node
/**
 * Measure desktop staging/package size without modifying build outputs.
 * Usage: node scripts/measure-desktop-size.mjs [--out <json>]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isPrunedBuildArtifact } from "./stage-desktop-resources.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const APP = join(ROOT, "workbench", ".work", "zcode", "apps", "dcode-desktop");
const STAGE = join(APP, "stage");
const RELEASE = join(APP, "release");
const outIndex = process.argv.indexOf("--out");
const OUT = outIndex >= 0 ? resolve(process.argv[outIndex + 1]) : null;

function filesUnder(root) {
  if (!existsSync(root)) return [];
  const files = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = join(directory, entry.name);
      if (entry.isDirectory()) visit(absolute);
      else if (entry.isFile()) files.push(absolute);
    }
  };
  visit(root);
  return files;
}

function stats(root) {
  const files = filesUnder(root);
  return { files: files.length, bytes: files.reduce((sum, file) => sum + statSync(file).size, 0) };
}

const stageFiles = filesUnder(STAGE);
const debugFiles = stageFiles.filter((file) => isPrunedBuildArtifact(file) && !file.endsWith(".map"));
const mapFiles = stageFiles.filter((file) => file.endsWith(".map"));
const localeFiles = filesUnder(join(RELEASE, "win-unpacked", "locales")).filter((file) =>
  file.endsWith(".pak"),
);
const artifactFiles = existsSync(RELEASE)
  ? readdirSync(RELEASE, { withFileTypes: true })
      .filter((entry) => entry.isFile() && (entry.name.endsWith(".exe") || entry.name.endsWith(".zip")))
      .map((entry) => {
        const file = join(RELEASE, entry.name);
        return { name: entry.name, bytes: statSync(file).size };
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  : [];
const agent = join(STAGE, "server", "zcode.cjs");
const agentSource = existsSync(agent) ? readFileSync(agent, "utf8") : "";

const result = {
  capturedAt: new Date().toISOString(),
  stage: stats(STAGE),
  stageParts: {
    ui: stats(join(STAGE, "ui")),
    server: stats(join(STAGE, "server")),
    serverNodeModules: stats(join(STAGE, "server", "node_modules")),
    node: stats(join(STAGE, "node")),
    tools: stats(join(STAGE, "tools")),
  },
  agent: {
    path: "server/zcode.cjs",
    bytes: existsSync(agent) ? statSync(agent).size : 0,
    sourcemapPresent: existsSync(`${agent}.map`),
    sourceMappingURLPresent: /(?:^|\r?\n)\s*\/\/[#@]\s*sourceMappingURL=/.test(agentSource),
  },
  debugArtifacts: {
    files: debugFiles.length,
    bytes: debugFiles.reduce((sum, file) => sum + statSync(file).size, 0),
    byExtension: Object.entries(
      debugFiles.reduce((groups, file) => {
        const extension = file.slice(file.lastIndexOf(".")).toLowerCase();
        const group = groups[extension] ?? { files: 0, bytes: 0 };
        group.files += 1;
        group.bytes += statSync(file).size;
        groups[extension] = group;
        return groups;
      }, {}),
    )
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([extension, value]) => ({ extension, ...value })),
  },
  sourcemaps: {
    files: mapFiles.length,
    bytes: mapFiles.reduce((sum, file) => sum + statSync(file).size, 0),
  },
  locales: {
    files: localeFiles.length,
    bytes: localeFiles.reduce((sum, file) => sum + statSync(file).size, 0),
    names: localeFiles.map((file) => basename(file)).sort(),
  },
  artifacts: artifactFiles,
};

const json = `${JSON.stringify(result, null, 2)}\n`;
if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, json);
  console.log(`wrote ${OUT}`);
} else {
  console.log(json);
}
