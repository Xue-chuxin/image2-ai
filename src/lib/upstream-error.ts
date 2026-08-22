/**
 * 把上游（DeepSeek / OpenAI 兼容中转等）返回的错误响应转成可安全展示给用户的短消息：
 * 完整响应体只写服务端日志，对外仅给状态码 + 经脱敏、截断的摘要。
 */
export function sanitizeUpstreamMessage(value: string, maxLength = 240) {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/sk-[A-Za-z0-9._-]{8,}/g, "[redacted]")
    .replace(/key-[A-Za-z0-9._-]{8,}/g, "[redacted]")
    .replace(/authorization["']?\s*:\s*["'][^"']+["']/gi, "authorization: [redacted]")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export async function describeUpstreamFailure(label: string, response: Response) {
  const bodyText = await response.text().catch(() => "");
  if (bodyText) {
    console.error(`[${label}] upstream ${response.status}: ${bodyText.slice(0, 2000)}`);
  }
  let summary = "";
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText) as { error?: { message?: string } | string; message?: string };
      const candidate =
        (typeof parsed?.error === "object" && parsed.error?.message) ||
        (typeof parsed?.error === "string" && parsed.error) ||
        parsed?.message ||
        "";
      summary = typeof candidate === "string" ? candidate : "";
    } catch {
      summary = "";
    }
  }
  const clean = summary ? sanitizeUpstreamMessage(summary, 160) : "";
  return `${label} 请求失败（${response.status}）${clean ? `：${clean}` : ""}`;
}
