import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/auth";

export const runtime = "nodejs";

/** 人工确认到账已下线；保留管理员鉴权，避免未来重新启用时带着无鉴权的入口上线。 */
export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "请先登录管理员账号。" }, { status: 401 });
  }

  return NextResponse.json(
    {
      ok: false,
      error: "人工确认到账已关闭，请使用在线支付回调自动到账。",
    },
    {
      status: 410,
    },
  );
}
