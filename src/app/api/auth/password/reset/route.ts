import { NextResponse } from "next/server";

import { jsonError } from "@/lib/app-error";
import { resetPasswordWithEmailCode } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

type ResetPasswordPayload = {
  email?: string;
  code?: string;
  newPassword?: string;
};

/** 忘记密码：邮箱验证码（purpose=password_reset）+ 新密码。成功后该账号所有旧会话失效。 */
export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as ResetPasswordPayload | null;
  const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";

  const rateLimit = checkRateLimit(request, `auth:password-reset:${email || "unknown"}`, {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rateLimit.ok) {
    return NextResponse.json(
      { ok: false, error: rateLimit.message },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    await resetPasswordWithEmailCode({
      email,
      code: typeof payload?.code === "string" ? payload.code : "",
      newPassword: typeof payload?.newPassword === "string" ? payload.newPassword : "",
    });
    return NextResponse.json({ ok: true, message: "密码已重置，请使用新密码登录。" });
  } catch (error) {
    return jsonError(error, "重置密码失败，请检查邮箱和验证码。");
  }
}
