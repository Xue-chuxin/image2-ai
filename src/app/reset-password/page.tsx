import { KeyRound } from "lucide-react";

import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata = {
  title: "找回密码",
};

export default function ResetPasswordPage() {
  return (
    <section className="w-full max-w-[420px] animate-float-in rounded-2xl border border-line bg-panel p-7 shadow-card">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-chip">
        <KeyRound size={20} />
      </div>
      <h1 className="mt-4 text-2xl font-extrabold text-ink">找回密码</h1>
      <p className="mt-1.5 text-sm leading-6 text-ink-secondary">
        输入注册邮箱获取验证码，即可重新设置登录密码。通过第三方账号注册、尚未设置过密码的用户也可在此设置密码。
      </p>

      <div className="mt-6">
        <ResetPasswordForm />
      </div>
    </section>
  );
}
