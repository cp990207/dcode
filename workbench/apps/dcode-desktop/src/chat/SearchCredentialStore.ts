import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { SearchServiceId } from "./types";

export interface SearchCredentialCipher {
  encrypt(plaintext: string): string;
  decrypt(ciphertext: string): string;
}

export interface SearchCredentialMetadata {
  revision: string;
  updatedAt: string;
}

export interface ResolvedSearchCredential {
  apiKey: string;
  revision: string;
}

export interface SearchCredentialStore {
  init(): Promise<void>;
  listMetadata(): Promise<Partial<Record<SearchServiceId, SearchCredentialMetadata>>>;
  save(service: SearchServiceId, apiKey: string): Promise<SearchCredentialMetadata>;
  delete(service: SearchServiceId): Promise<void>;
  resolve(service: SearchServiceId): Promise<ResolvedSearchCredential | undefined>;
}

interface StoredCredential extends SearchCredentialMetadata {
  ciphertext: string;
}

interface StoredCredentialFile {
  version: 1;
  credentials: Partial<Record<SearchServiceId, StoredCredential>>;
}

function isSearchService(value: unknown): value is SearchServiceId {
  return value === "deepseek" || value === "zhipu";
}

function normalizeApiKey(value: unknown): string {
  if (typeof value !== "string") throw new Error("搜索 API Key 格式无效");
  const apiKey = value.trim();
  if (!apiKey || apiKey.length > 4096 || [...apiKey].some((character) => {
    const code = character.charCodeAt(0);
    return /\s/u.test(character) || code <= 0x1f || code === 0x7f;
  })) {
    throw new Error("搜索 API Key 格式无效");
  }
  return apiKey;
}

function parseStoredFile(raw: string): StoredCredentialFile {
  const parsed = JSON.parse(raw) as Partial<StoredCredentialFile>;
  if (parsed.version !== 1 || !parsed.credentials || typeof parsed.credentials !== "object") {
    throw new Error("invalid credential file");
  }
  const credentials: StoredCredentialFile["credentials"] = {};
  for (const service of ["deepseek", "zhipu"] as const) {
    const entry = parsed.credentials[service];
    if (entry === undefined) continue;
    if (
      !entry ||
      typeof entry.ciphertext !== "string" ||
      !entry.ciphertext ||
      typeof entry.revision !== "string" ||
      !entry.revision ||
      typeof entry.updatedAt !== "string" ||
      Number.isNaN(Date.parse(entry.updatedAt))
    ) {
      throw new Error("invalid credential entry");
    }
    credentials[service] = {
      ciphertext: entry.ciphertext,
      revision: entry.revision,
      updatedAt: entry.updatedAt,
    };
  }
  return { version: 1, credentials };
}

export class FileSearchCredentialStore implements SearchCredentialStore {
  readonly #filePath: string;
  readonly #cipher: SearchCredentialCipher;
  #credentials: StoredCredentialFile["credentials"] = {};
  #loadError?: Error;
  #write: Promise<void> = Promise.resolve();

  constructor(options: { filePath: string; cipher: SearchCredentialCipher }) {
    this.#filePath = options.filePath;
    this.#cipher = options.cipher;
  }

  async init(): Promise<void> {
    this.#loadError = undefined;
    this.#credentials = {};
    try {
      const raw = await readFile(this.#filePath, "utf8");
      this.#credentials = parseStoredFile(raw).credentials;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        this.#loadError = new Error("搜索凭据存储损坏，无法读取");
      }
    }
  }

  async listMetadata(): Promise<Partial<Record<SearchServiceId, SearchCredentialMetadata>>> {
    this.#assertUsable();
    const metadata: Partial<Record<SearchServiceId, SearchCredentialMetadata>> = {};
    for (const service of ["deepseek", "zhipu"] as const) {
      const entry = this.#credentials[service];
      if (entry) {
        metadata[service] = { revision: entry.revision, updatedAt: entry.updatedAt };
      }
    }
    return metadata;
  }

  async save(service: SearchServiceId, apiKey: string): Promise<SearchCredentialMetadata> {
    this.#assertUsable();
    if (!isSearchService(service)) throw new Error("未知搜索服务");
    const ciphertext = this.#encrypt(normalizeApiKey(apiKey));
    const metadata: SearchCredentialMetadata = {
      revision: randomUUID(),
      updatedAt: new Date().toISOString(),
    };
    const operation = this.#write.then(async () => {
      const next: StoredCredentialFile["credentials"] = {
        ...this.#credentials,
        [service]: { ...metadata, ciphertext },
      };
      await this.#writeFile(next);
      this.#credentials = next;
    });
    this.#write = operation.catch(() => undefined);
    await operation;
    return metadata;
  }

  async delete(service: SearchServiceId): Promise<void> {
    this.#assertUsable();
    if (!isSearchService(service)) throw new Error("未知搜索服务");
    if (!this.#credentials[service]) return;
    const operation = this.#write.then(async () => {
      const next = { ...this.#credentials };
      delete next[service];
      await this.#writeFile(next);
      this.#credentials = next;
    });
    this.#write = operation.catch(() => undefined);
    await operation;
  }

  async resolve(service: SearchServiceId): Promise<ResolvedSearchCredential | undefined> {
    this.#assertUsable();
    if (!isSearchService(service)) throw new Error("未知搜索服务");
    const entry = this.#credentials[service];
    if (!entry) return undefined;
    let apiKey: string;
    try {
      apiKey = this.#cipher.decrypt(entry.ciphertext);
    } catch {
      throw new Error("搜索 Key 无法解密，请重新配置");
    }
    if (typeof apiKey !== "string" || !apiKey) {
      throw new Error("搜索 Key 无法解密，请重新配置");
    }
    return { apiKey, revision: entry.revision };
  }

  #assertUsable(): void {
    if (this.#loadError) {
      throw new Error("搜索凭据存储不可用，请检查 search-credentials.json 后重试");
    }
  }

  #encrypt(apiKey: string): string {
    try {
      const ciphertext = this.#cipher.encrypt(apiKey);
      if (typeof ciphertext !== "string" || !ciphertext) throw new Error("empty ciphertext");
      return ciphertext;
    } catch {
      throw new Error("系统安全存储不可用，无法保存搜索 Key");
    }
  }

  async #writeFile(credentials: StoredCredentialFile["credentials"]): Promise<void> {
    await mkdir(dirname(this.#filePath), { recursive: true });
    const temp = `${this.#filePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await writeFile(
        temp,
        `${JSON.stringify({ version: 1, credentials } satisfies StoredCredentialFile, null, 2)}\n`,
        { encoding: "utf8", mode: 0o600 },
      );
      await rename(temp, this.#filePath);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}
