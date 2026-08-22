"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

type ApiResponse = {
  ok: boolean;
  message?: string;
  error?: string;
};

async function readApiResponse(response: Response): Promise<ApiResponse> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await response.json()) as ApiResponse;
  }
  const text = await response.text();
  return { ok: false, error: text.includes("<!DOCTYPE") ? "接口返回了 HTML 错误页，请查看服务端日志。" : text || "接口返回格式异常。" };
}

const inputWrapClass =
  "mt-1.5 flex items-center gap-2.5 rounded-xl border border-line bg-page/60 px-3.5 py-2.5 transition focus-within:border-brand-400 focus-within:bg-panel focus-within:ring-2 focus-within:ring-brand-100";
const inputClass = "w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint";

export function ResetPasswordForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [codeCooldown, setCodeCooldown] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (codeCooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => setCodeCooldown((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [codeCooldown]);

  async function sendCode() {
    setError("");
    setMessage("");
    setIsSendingCode(true);
    try {
      const response = await fetch("/api/auth/email-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "password_reset" }),
      });
      const data = await readApiResponse(response);
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "验证码发送失败。");
      }
      setMessage("如果该邮箱已注册，验证码已发送，请查收邮箱（10 分钟内有效）。");
      setCodeCooldown(60);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "验证码发送失败。");
    } finally {
      setIsSendingCode(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致。");
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, newPassword }),
      });
      const data = await readApiResponse(response);
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "重置密码失败。");
      }
      setDone(true);
      setMessage(data.message || "密码已重置，请使用新密码登录。");
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "重置密码失败。");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">{message}</p>
        <Link
          href="/signin"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-bold text-white shadow-chip transition hover:bg-brand-600"
        >
          去登录
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className="block">
        <span className="text-sm font-semibold text-ink-secondary">注册邮箱</span>
        <div className={inputWrapClass}>
          <Mail size={15} className="shrink-0 text-ink-faint" />
          <input value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} placeholder="name@example.com" type="email" name="email" autoComplete="email" />
        </div>
      </label>

      <div className="block">
        <span className="text-sm font-semibold text-ink-secondary">邮箱验证码</span>
        <div className="mt-1.5 flex items-stretch gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line bg-page/60 px-3.5 py-2.5 transition focus-within:border-brand-400 focus-within:bg-panel focus-within:ring-2 focus-within:ring-brand-100">
            <ShieldCheck size={15} className="shrink-0 text-ink-faint" />
            <input
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className={inputClass}
              placeholder="6 位验证码"
              inputMode="numeric"
              maxLength={6}
            />
          </div>
          <button
            type="button"
            onClick={() => void sendCode()}
            disabled={isSendingCode || isSubmitting || codeCooldown > 0 || !email.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-panel px-4 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-page disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSendingCode ? <Loader2 size={15} className="animate-spin" /> : null}
            {isSendingCode ? "发送中" : codeCooldown > 0 ? `${codeCooldown} 秒后重发` : "发送验证码"}
          </button>
        </div>
      </div>

      <label className="block">
        <span className="text-sm font-semibold text-ink-secondary">新密码</span>
        <div className={inputWrapClass}>
          <LockKeyhole size={15} className="shrink-0 text-ink-faint" />
          <input value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={inputClass} placeholder="至少 6 位" type="password" autoComplete="new-password" />
        </div>
      </label>

      <label className="block">
        <span className="text-sm font-semibold text-ink-secondary">确认新密码</span>
        <div className={inputWrapClass}>
          <LockKeyhole size={15} className="shrink-0 text-ink-faint" />
          <input value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass} placeholder="再次输入新密码" type="password" autoComplete="new-password" />
        </div>
      </label>

      {message ? <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">{message}</p> : null}
      {error ? <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-500 dark:bg-rose-500/10 dark:text-rose-300">{error}</p> : null}

      <button
        type="submit"
        disabled={isSubmitting || !email.trim() || code.length !== 6 || !newPassword}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-bold text-white shadow-chip transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : null}
        {isSubmitting ? "提交中" : "重置密码"}
      </button>

      <p className="pt-1 text-center text-sm font-medium text-ink-secondary">
        想起密码了？
        <Link href="/signin" className="ml-1 font-semibold text-brand-600 transition hover:text-brand-500">
          返回登录
        </Link>
      </p>
    </form>
  );
}
