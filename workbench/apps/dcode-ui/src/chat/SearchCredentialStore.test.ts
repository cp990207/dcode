// @vitest-environment node
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FileSearchCredentialStore,
  type SearchCredentialCipher,
} from "../../../dcode-desktop/src/chat/SearchCredentialStore";

const cipher: SearchCredentialCipher = {
  encrypt(value) {
    return `encrypted:${Buffer.from(value, "utf8").toString("base64")}`;
  },
  decrypt(value) {
    if (!value.startsWith("encrypted:")) throw new Error("invalid ciphertext");
    return Buffer.from(value.slice("encrypted:".length), "base64").toString("utf8");
  },
};

describe("FileSearchCredentialStore", () => {
  let root: string;
  let filePath: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "dcode-search-credentials-"));
    filePath = join(root, "chat", "search-credentials.json");
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("stores ciphertext only and resolves each service independently", async () => {
    const store = new FileSearchCredentialStore({ filePath, cipher });
    await store.init();

    const deepseek = await store.save("deepseek", "deepseek-search-secret");
    const zhipu = await store.save("zhipu", "zhipu-search-secret");
    const raw = await readFile(filePath, "utf8");

    expect(raw).not.toContain("deepseek-search-secret");
    expect(raw).not.toContain("zhipu-search-secret");
    expect(raw).toContain('"ciphertext"');
    expect(await store.listMetadata()).toEqual({
      deepseek: { revision: deepseek.revision, updatedAt: deepseek.updatedAt },
      zhipu: { revision: zhipu.revision, updatedAt: zhipu.updatedAt },
    });
    expect(await store.resolve("deepseek")).toEqual({
      apiKey: "deepseek-search-secret",
      revision: deepseek.revision,
    });
    expect(await store.resolve("zhipu")).toEqual({
      apiKey: "zhipu-search-secret",
      revision: zhipu.revision,
    });
  });

  it("deletes only the selected service credential", async () => {
    const store = new FileSearchCredentialStore({ filePath, cipher });
    await store.init();
    await store.save("deepseek", "deepseek-search-secret");
    await store.save("zhipu", "zhipu-search-secret");

    await store.delete("deepseek");

    expect(await store.resolve("deepseek")).toBeUndefined();
    expect((await store.resolve("zhipu"))?.apiKey).toBe("zhipu-search-secret");
  });

  it("fails closed on corrupt data without overwriting it", async () => {
    await mkdir(join(root, "chat"), { recursive: true });
    await writeFile(filePath, "{broken", "utf8");
    const store = new FileSearchCredentialStore({ filePath, cipher });
    await store.init();

    await expect(store.listMetadata()).rejects.toThrow("搜索凭据存储不可用");
    await expect(store.save("deepseek", "secret")).rejects.toThrow("搜索凭据存储不可用");
    expect(await readFile(filePath, "utf8")).toBe("{broken");
  });

  it("does not write when secure encryption is unavailable", async () => {
    const store = new FileSearchCredentialStore({
      filePath,
      cipher: {
        encrypt() {
          throw new Error("secure storage unavailable");
        },
        decrypt() {
          throw new Error("secure storage unavailable");
        },
      },
    });
    await store.init();

    await expect(store.save("deepseek", "secret")).rejects.toThrow("系统安全存储不可用");
    expect(existsSync(filePath)).toBe(false);
  });
});
