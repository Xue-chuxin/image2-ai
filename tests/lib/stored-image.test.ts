import path from "node:path";

import { describe, expect, it } from "vitest";

import { resolveLocalImagePath } from "@/lib/stored-image";

const baseDir = path.resolve(process.cwd(), "public", "storage");

describe("resolveLocalImagePath", () => {
  it("把 public 相对 URL 解析到 public/ 目录内", () => {
    const resolved = resolveLocalImagePath("/storage/generated/a.png", baseDir);
    expect(resolved).toBeTruthy();
    expect(resolved!.startsWith(path.resolve(process.cwd(), "public"))).toBe(true);
  });

  it("/storage/ 前缀只会落到 public/ 或 localBaseDir 之内", () => {
    const privateBase = path.resolve(process.cwd(), "var", "private");
    const resolved = resolveLocalImagePath("/storage/uploads/payments/p.png", privateBase);
    const publicDir = path.resolve(process.cwd(), "public");
    expect(resolved).toBeTruthy();
    expect(resolved!.startsWith(publicDir) || resolved!.startsWith(privateBase)).toBe(true);
    expect(resolved!.endsWith(path.join("uploads", "payments", "p.png"))).toBe(true);
  });

  it("越界路径（../）不会逃出 public 或 localBaseDir", () => {
    const resolved = resolveLocalImagePath("/storage/../../etc/passwd", baseDir);
    const publicDir = path.resolve(process.cwd(), "public");
    if (resolved) {
      expect(resolved.startsWith(publicDir) || resolved.startsWith(baseDir)).toBe(true);
      expect(resolved).not.toBe("/etc/passwd");
    }
  });

  it("绝对 URL 只取路径部分", () => {
    const resolved = resolveLocalImagePath("https://cdn.example.com/storage/generated/x.png?v=1", baseDir);
    expect(resolved).toBeTruthy();
    expect(resolved).not.toContain("?");
  });
});
