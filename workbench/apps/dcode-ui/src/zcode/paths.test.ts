import { describe, expect, it } from "vitest";
import {
  breadcrumbs,
  directoryName,
  isAbsolutePath,
  isWindowsPath,
  joinPath,
  normalizePath,
  parentDirectory,
  samePath,
  samePathOrInside,
  shortenHomePath,
} from "./paths";

describe("paths", () => {
  it("normalizes Windows and POSIX separators without losing the root", () => {
    expect(normalizePath("D:\\开发工具\\dcode\\")).toBe("D:/开发工具/dcode");
    expect(normalizePath("C:\\")).toBe("C:/");
    expect(normalizePath("/home/user/")).toBe("/home/user");
    expect(normalizePath("//server/share/folder")).toBe("//server/share/folder");
  });

  it("collapses dot segments but never walks above the root", () => {
    expect(normalizePath("C:\\Users\\caope\\..\\Public")).toBe("C:/Users/Public");
    expect(normalizePath("/../../etc")).toBe("/etc");
    expect(normalizePath("C:\\..\\..")).toBe("C:/");
  });

  it("detects Windows, UNC and absolute paths", () => {
    expect(isWindowsPath("D:/projects")).toBe(true);
    expect(isWindowsPath("\\\\server\\share")).toBe(true);
    expect(isWindowsPath("/home/user")).toBe(false);
    expect(isAbsolutePath("D:/projects")).toBe(true);
    expect(isAbsolutePath("//server/share")).toBe(true);
    expect(isAbsolutePath("/home/user")).toBe(true);
    expect(isAbsolutePath("relative/path")).toBe(false);
  });

  it("returns parents for drive, UNC and POSIX paths", () => {
    expect(parentDirectory("C:/Users/caope/Desktop")).toBe("C:/Users/caope");
    expect(parentDirectory("C:/Users")).toBe("C:/");
    expect(parentDirectory("C:/")).toBeUndefined();
    expect(parentDirectory("//server/share/folder")).toBe("//server/share");
    expect(parentDirectory("//server/share")).toBeUndefined();
    expect(parentDirectory("/home/user")).toBe("/home");
    expect(parentDirectory("/")).toBeUndefined();
  });

  it("extracts directory names including roots", () => {
    expect(directoryName("D:/projects/demo")).toBe("demo");
    expect(directoryName("D:/")).toBe("D:");
    expect(directoryName("//server/share")).toBe("share");
    expect(directoryName("/")).toBe("/");
    expect(directoryName("/home/user")).toBe("user");
  });

  it("joins paths without duplicate separators", () => {
    expect(joinPath("C:/Users", "caope")).toBe("C:/Users/caope");
    expect(joinPath("C:/", "/caope/")).toBe("C:/caope");
    expect(joinPath("//server/share", "folder")).toBe("//server/share/folder");
    expect(joinPath("/home/user", "docs")).toBe("/home/user/docs");
  });

  it("builds drive breadcrumbs", () => {
    expect(breadcrumbs("C:/Users/caope/Desktop")).toEqual([
      { label: "C:", path: "C:/" },
      { label: "Users", path: "C:/Users" },
      { label: "caope", path: "C:/Users/caope" },
      { label: "Desktop", path: "C:/Users/caope/Desktop" },
    ]);
  });

  it("builds UNC and POSIX breadcrumbs", () => {
    expect(breadcrumbs("//server/share/folder")).toEqual([
      { label: "//server/share", path: "//server/share" },
      { label: "folder", path: "//server/share/folder" },
    ]);
    expect(breadcrumbs("/home/user")).toEqual([
      { label: "/", path: "/" },
      { label: "home", path: "/home" },
      { label: "user", path: "/home/user" },
    ]);
  });

  it("replaces the home prefix with a 主目录 crumb", () => {
    expect(breadcrumbs("C:/Users/caope/Desktop", "C:/Users/caope")).toEqual([
      { label: "主目录", path: "C:/Users/caope" },
      { label: "Desktop", path: "C:/Users/caope/Desktop" },
    ]);
  });

  it("shortens home paths for display", () => {
    expect(shortenHomePath("C:/Users/caope", "C:/Users/caope")).toBe("~");
    expect(shortenHomePath("C:/Users/caope/Desktop", "C:/Users/caope")).toBe("~/Desktop");
    expect(shortenHomePath("D:/projects", "C:/Users/caope")).toBe("D:/projects");
  });

  it("compares paths case-insensitively on Windows and exactly on POSIX", () => {
    expect(samePath("C:/Users/Caope", "c:/users/caope")).toBe(true);
    expect(samePath("/home/User", "/home/user")).toBe(false);
    expect(samePathOrInside("C:/Users/caope/Desktop", "C:/Users/caope")).toBe(true);
    expect(samePathOrInside("C:/Users/caope2", "C:/Users/caope")).toBe(false);
    expect(samePathOrInside("/home/user/docs", "/home/user")).toBe(true);
  });

  it("handles empty input without throwing", () => {
    expect(normalizePath("   ")).toBe("");
    expect(parentDirectory("")).toBeUndefined();
    expect(directoryName("")).toBe("");
    expect(breadcrumbs("")).toEqual([]);
    expect(shortenHomePath("", "C:/Users/caope")).toBe("");
  });
});
