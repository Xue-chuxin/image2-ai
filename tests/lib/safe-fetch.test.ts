import { describe, expect, it } from "vitest";

import { assertSafeRemoteUrl, isPrivateAddress } from "@/lib/safe-fetch";

describe("isPrivateAddress", () => {
  it("识别回环、私网、链路本地与云元数据地址", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.8.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });

  it("公网地址放行", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700::1111"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it("非法 IP 视为不安全", () => {
    expect(isPrivateAddress("not-an-ip")).toBe(true);
  });
});

describe("assertSafeRemoteUrl", () => {
  it("拒绝非 http(s) 协议", async () => {
    await expect(assertSafeRemoteUrl("file:///etc/passwd")).rejects.toThrow();
    await expect(assertSafeRemoteUrl("ftp://example.com/a.png")).rejects.toThrow();
  });

  it("拒绝 localhost 与直接写私网 IP 的地址", async () => {
    await expect(assertSafeRemoteUrl("http://localhost:3000/a.png")).rejects.toThrow();
    await expect(assertSafeRemoteUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow();
    await expect(assertSafeRemoteUrl("http://[::1]/a.png")).rejects.toThrow();
  });

  it("拒绝携带凭据的地址", async () => {
    await expect(assertSafeRemoteUrl("https://user:pass@8.8.8.8/a.png")).rejects.toThrow();
  });

  it("公网 IP 地址放行", async () => {
    const url = await assertSafeRemoteUrl("https://8.8.8.8/a.png");
    expect(url.hostname).toBe("8.8.8.8");
  });
});
