const path = require("node:path");
const { createRequire } = require("node:module");

const requireFromApp = createRequire(path.join(__dirname, "package.json"));
const electronRoot = path.dirname(requireFromApp.resolve("electron/package.json"));
const electronVersion = require(path.join(electronRoot, "package.json")).version;

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: "dev.dcode.desktop",
  electronVersion,
  electronDist: path.join(electronRoot, "dist"),
  electronLanguages: ["en-US", "zh-CN"],
  npmRebuild: false,
  productName: "dcode",
  copyright: "dcode",
  // extraResources applies electron-builder's default node_modules exclusion,
  // including nested plugin dependencies. Copy the complete staged server after
  // packing so official plugins, bundled skills and their native deps survive.
  afterPack: async (context) => {
    const fs = require("node:fs");
    const source = path.join(__dirname, "stage", "server");
    const destination = path.join(context.appOutDir, "resources", "server");
    if (!fs.existsSync(source)) {
      throw new Error(`staging server missing: ${source}`);
    }
    fs.rmSync(destination, { recursive: true, force: true });
    fs.cpSync(source, destination, { recursive: true, dereference: true });
    for (const relativePath of [
      "packages/bundled-skills/skills/dynamic-workflows/SKILL.md",
      "packages/zcode-guide-plugin/.zcode-plugin/plugin.json",
      "packages/node-repl-host/dist/mcp/server.js",
    ]) {
      if (!fs.existsSync(path.join(destination, relativePath))) {
        throw new Error(`packaged desktop capability asset missing: ${relativePath}`);
      }
    }
  },
  directories: {
    output: "release",
  },
  files: ["dist/**/*", "src/startup.html", "package.json"],
  asar: true,
  electronFuses: {
    runAsNode: true,
  },
  extraResources: [
    { from: "stage/ui", to: "ui" },
    { from: "stage/server", to: "server" },
    { from: "stage/tools", to: "tools" },
    { from: "stage/node", to: "node" },
    { from: "stage/icon.png", to: "icon.png" },
    { from: "stage/manifest.json", to: "manifest.json" },
  ],
  win: {
    target: [
      { target: "dir", arch: ["x64"] },
      { target: "nsis", arch: ["x64"] },
      { target: "portable", arch: ["x64"] },
    ],
    icon: "stage/icon.png",
    signAndEditExecutable: false,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowElevation: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    shortcutName: "dcode",
  },
  portable: {
    artifactName: "${productName}-${version}-portable.${ext}",
    // Keep a single startup surface: the Electron splash. The stock NSIS
    // BgImage splash was a second, non-topmost window during extraction.
    // ZIP still expands directly into the final directory and avoids the 7z
    // temp-directory + CopyFiles double write.
    useZip: true,
  },
  artifactName: "${productName}-${version}-win-${arch}.${ext}",
};
