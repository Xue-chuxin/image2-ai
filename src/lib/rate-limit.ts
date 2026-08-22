export type RateLimitOptions = {
  limit: number;
  windowMs: number;
  /** 为 true 时 action 自身已包含用户标识，不再按 IP 分桶，避免通过伪造 IP 头重置限流。 */
  perUser?: boolean;
};

export type RateLimitResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      retryAfterSeconds: number;
      message: string;
    };

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

/**
 * 是否信任反向代理传来的客户端 IP 头。
 * 只有部署在可信代理（Nginx/Caddy/Cloudflare 等会覆盖这些头）之后并显式设置 TRUST_PROXY=true 时才信任；
 * 否则这些头完全由客户端伪造，任何人都能通过轮换 X-Forwarded-For 绕过限流。
 */
function shouldTrustProxyHeaders() {
  const value = process.env.TRUST_PROXY?.trim().toLowerCase();
  return value === "true" || value === "1" || value === "yes";
}

function isPlausibleIp(value: string) {
  return /^[0-9a-fA-F:.]{3,45}$/.test(value);
}

export function getClientIp(request: Request) {
  if (shouldTrustProxyHeaders()) {
    const candidates = [
      request.headers.get("cf-connecting-ip")?.trim(),
      request.headers.get("x-real-ip")?.trim(),
      // 取最后一跳之前由代理追加的最右侧地址更安全，但常见代理只追加一项，这里取第一个非空值并校验格式。
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    ];
    for (const candidate of candidates) {
      if (candidate && isPlausibleIp(candidate)) {
        return candidate;
      }
    }
  }
  // 不信任代理头时，Next.js 的 Request 拿不到 socket 地址：所有请求共享一个桶（保守限流）。
  // 带用户 ID 的 action 不受影响（见 checkRateLimit）。
  return "direct";
}

function cleanupExpiredBuckets(now: number) {
  if (buckets.size < 1000) {
    return;
  }

  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

export function checkRateLimit(request: Request, action: string, options: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  cleanupExpiredBuckets(now);

  // action 已带用户 ID（形如 "generation:create:usr_xxx"）时按用户分桶，不再叠加 IP，
  // 否则伪造代理头即可重置限流。
  const perUser = options.perUser === true;
  const key = perUser ? action : `${action}:${getClientIp(request)}`;
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, {
      count: 1,
      resetAt: now + options.windowMs,
    });
    return { ok: true };
  }

  if (current.count >= options.limit) {
    return {
      ok: false,
      retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000),
      message: "操作过于频繁，请稍后再试。",
    };
  }

  current.count += 1;
  return { ok: true };
}
