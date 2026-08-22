import { NextResponse } from "next/server";

import { jsonError } from "@/lib/app-error";

import { getAdminSession } from "@/lib/auth";
import { openChatGPTWebLoginBrowser } from "@/lib/chatgpt-web";
import { getChatGPTWebQueueRuntimeState } from "@/lib/generation-jobs";

export const runtime = "nodejs";

export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "未登录管理员账号。" }, { status: 401 });
  }

  try {
    const queueState = getChatGPTWebQueueRuntimeState();
    if (queueState.busy) {
      return NextResponse.json(
        {
          ok: false,
          error: `ChatGPT Web 正在执行 ${queueState.activeJobCount} 个任务 (${queueState.activeJobIds.join(", ")}），请任务完成后再打开登录浏览器。`,
        },
        { status: 409 },
      );
    }

    const status = await openChatGPTWebLoginBrowser();
    return NextResponse.json({ ok: true, status });
  } catch (error) {
    // 非 AppError 的底层异常（Playwright / 文件路径）只写日志，不透出给接口调用方。
    return jsonError(error, "打开 ChatGPT 登录浏览器失败。");
  }
}
