import { describe, expect, it } from "vitest";

import { publicDisplayName } from "@/lib/public-display";

describe("publicDisplayName", () => {
  it("优先使用昵称", () => {
    expect(publicDisplayName("  小明 ", "xiaoming@example.com")).toBe("小明");
  });

  it("没有昵称时只展示脱敏后的邮箱本地部分，绝不包含完整邮箱", () => {
    const name = publicDisplayName(null, "xiaoming@example.com");
    expect(name).toBe("xi***g");
    expect(name).not.toContain("@");
    expect(name).not.toContain("example.com");
  });

  it("超短本地部分也脱敏", () => {
    expect(publicDisplayName("", "ab@example.com")).toBe("a**");
  });

  it("昵称和邮箱都为空时回退默认值", () => {
    expect(publicDisplayName(null, null)).toBe("创作者");
    expect(publicDisplayName(undefined, "", "用户")).toBe("用户");
  });
});
