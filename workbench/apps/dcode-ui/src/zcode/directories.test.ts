import { describe, expect, it } from "vitest";
import {
  DIRECTORY_LIMIT,
  directoryError,
  directoryListing,
  directoriesOnly,
} from "./directories";

describe("directoriesOnly", () => {
  it("keeps directories and drops files", () => {
    const entries = [
      { name: "docs", path: "D:/docs", type: "directory" as const },
      { name: "README.md", path: "D:/README.md", type: "file" as const },
      { name: "src", path: "D:/src", type: "directory" as const },
    ];
    expect(directoriesOnly(entries).map((entry) => entry.name)).toEqual(["docs", "src"]);
  });

  it("caps very large listings", () => {
    const entries = Array.from({ length: DIRECTORY_LIMIT + 20 }, (_, index) => ({
      name: `dir-${index}`,
      path: `D:/dir-${index}`,
      type: "directory" as const,
    }));
    expect(directoriesOnly(entries)).toHaveLength(DIRECTORY_LIMIT);
  });
});

describe("directoryListing", () => {
  it("keeps the pre-cap count and marks truncation", () => {
    const entries = Array.from({ length: DIRECTORY_LIMIT + 2 }, (_, index) => ({
      name: `dir-${index}`,
      path: `D:/dir-${index}`,
      type: "directory" as const,
    }));
    const listing = directoryListing("D:/", entries);
    expect(listing.path).toBe("D:/");
    expect(listing.entries).toHaveLength(DIRECTORY_LIMIT);
    expect(listing.totalDirectories).toBe(DIRECTORY_LIMIT + 2);
    expect(listing.truncated).toBe(true);
  });

  it("reports a complete listing when under the cap", () => {
    const listing = directoryListing("D:/", [
      { name: "docs", path: "D:/docs", type: "directory" },
      { name: "README.md", path: "D:/README.md", type: "file" },
    ]);
    expect(listing.entries).toHaveLength(1);
    expect(listing.totalDirectories).toBe(1);
    expect(listing.truncated).toBe(false);
  });
});

describe("directoryError", () => {
  it("prefers the RPC business message", () => {
    expect(directoryError({ rpcError: { message: "目录不存在" } })).toBe("目录不存在");
  });

  it("maps common filesystem failures to actionable copy", () => {
    expect(directoryError(new Error("EACCES"))).toBe("没有权限访问该目录");
    expect(directoryError(new Error("ENOENT"))).toBe("目录不存在或已被移动");
    expect(directoryError(new Error("ENOTDIR"))).toBe("该路径不是目录");
    expect(directoryError(new Error("project.absolute-path-required"))).toContain("绝对路径");
    expect(directoryError("denied")).toBe("denied");
  });
});
