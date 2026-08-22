import { isIP } from "net";
import { lookup } from "dns/promises";

import { AppError } from "@/lib/app-error";

export const DEFAULT_MAX_REMOTE_IMAGE_BYTES = 20 * 1024 * 1024;

/** 判断 IP 是否属于回环 / 私网 / 链路本地 / 云元数据等不应由服务端主动访问的地址段。 */
export function isPrivateAddress(ip: string) {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") {
      return true;
    }
    if (lower.startsWith("::ffff:")) {
      return isPrivateAddress(lower.slice(7));
    }
    return /^(fc|fd|fe[89ab])/.test(lower);
  }
  return true;
}

/**
 * 校验一个"服务端将主动访问"的 URL：仅 http(s)，主机名解析后不得落在私网/回环/元数据地址段。
 * 用于上游中转返回的图片 URL 等第三方给出的地址，防止 SSRF。
 */
export async function assertSafeRemoteUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new AppError("BAD_REQUEST", "图片地址无效。", 400);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AppError("BAD_REQUEST", "图片地址协议不受支持。", 400);
  }
  if (url.username || url.password) {
    throw new AppError("BAD_REQUEST", "图片地址不允许携带凭据。", 400);
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".internal")) {
    throw new AppError("BAD_REQUEST", "图片地址指向内部网络，已拒绝。", 400);
  }
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new AppError("BAD_REQUEST", "图片地址指向内部网络，已拒绝。", 400);
    }
    return url;
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new AppError("BAD_REQUEST", "图片地址无法解析。", 400);
  }
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new AppError("BAD_REQUEST", "图片地址指向内部网络，已拒绝。", 400);
  }
  return url;
}

async function readBodyWithLimit(response: Response, maxBytes: number) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) {
    throw new AppError("BAD_REQUEST", "图片体积超过限制。", 400);
  }
  if (!response.body) {
    return Buffer.alloc(0);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => null);
      throw new AppError("BAD_REQUEST", "图片体积超过限制。", 400);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export type FetchedRemoteImage = {
  buffer: Buffer;
  mimeType: string;
};

/**
 * 安全地下载一张远程图片：SSRF 校验 + 体积上限 + 超时 + 不跟随到私网的重定向。
 * 调用方仍应用 sharp/魔数再校验内容是否真的是图片。
 */
export async function fetchRemoteImage(
  value: string,
  options: { maxBytes?: number; timeoutMs?: number } = {},
): Promise<FetchedRemoteImage> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_REMOTE_IMAGE_BYTES;
  const timeoutMs = options.timeoutMs ?? 60_000;
  let current = await assertSafeRemoteUrl(value);

  for (let hop = 0; hop < 4; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(current, { redirect: "manual", signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new AppError("BAD_REQUEST", "图片地址重定向无效。", 400);
      }
      current = await assertSafeRemoteUrl(new URL(location, current).toString());
      continue;
    }

    if (!response.ok) {
      throw new Error(`下载图片失败，状态码 ${response.status}`);
    }

    const contentType = (response.headers.get("content-type") || "image/png").toLowerCase();
    const mimeType = contentType.includes("jpeg") || contentType.includes("jpg")
      ? "image/jpeg"
      : contentType.includes("webp")
        ? "image/webp"
        : "image/png";
    const buffer = await readBodyWithLimit(response, maxBytes);
    return { buffer, mimeType };
  }

  throw new AppError("BAD_REQUEST", "图片地址重定向次数过多。", 400);
}
