import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * 无需鉴权的存活探针，供 Docker / 负载均衡 healthcheck 使用。
 * 故意不暴露任何配置或数据库状态（详细自检见需要管理员登录的 /api/admin/health）。
 */
export async function GET() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
