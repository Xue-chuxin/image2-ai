import { describe, expect, it } from "vitest";

import { describeUpstreamFailure, sanitizeUpstreamMessage } from "@/lib/upstream-error";

describe("sanitizeUpstreamMessage", () => {
  it("脱敏 API Key、Authorization 与 URL 并截断", () => {
    const input = `Bearer sk-abcdefghijklmnop failed at https://relay.internal/v1/images; authorization: "sk-zzzzzzzzzzzz" ${"x".repeat(500)}`;
    const output = sanitizeUpstreamMessage(input);
    expect(output).not.toContain("sk-abcdefghijklmnop");
    expect(output).not.toContain("relay.internal");
    expect(output.length).toBeLessThanOrEqual(240);
  });
});

describe("describeUpstreamFailure", () => {
  it("只回传状态码和 JSON error.message 摘要，不回传整个响应体", async () => {
    const response = new Response(JSON.stringify({ error: { message: "Invalid model", type: "x", debug: "https://internal.host/trace/123" } }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
    const message = await describeUpstreamFailure("DeepSeek", response);
    expect(message).toContain("400");
    expect(message).toContain("Invalid model");
    expect(message).not.toContain("internal.host");
  });

  it("非 JSON 响应体只保留状态码", async () => {
    const response = new Response("<html>nginx 502 at http://10.0.0.3</html>", { status: 502 });
    const message = await describeUpstreamFailure("DeepSeek", response);
    expect(message).toBe("DeepSeek 请求失败（502）");
  });
});
