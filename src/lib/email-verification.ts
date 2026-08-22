import { createHmac, randomInt } from "crypto";

import { AppError } from "@/lib/app-error";
import { safeEqual } from "@/lib/app-crypto";
import { getAuthSecret } from "@/lib/auth-secret";
import { prisma } from "@/lib/db";
import { sendSystemEmail } from "@/lib/email";
import { buildVerificationCodeEmail, getEmailBrand } from "@/lib/email-templates";

export type EmailVerificationPurpose = "register" | "password_reset";

const CODE_TTL_MS = 10 * 60 * 1000;
const SEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function assertEmail(value: unknown) {
  const email = normalizeEmail(value);
  if (!email) {
    throw new AppError("BAD_REQUEST", "请输入邮箱。", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("BAD_REQUEST", "邮箱格式不正确。", 400);
  }
  return email;
}

function normalizeCode(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function hashVerificationCode(email: string, purpose: EmailVerificationPurpose, code: string) {
  return createHmac("sha256", getAuthSecret()).update(`${purpose}:${email}:${code}`).digest("hex");
}

function generateCode() {
  return randomInt(0, 1000000).toString().padStart(6, "0");
}

export async function sendEmailVerificationCode(emailInput: unknown, purpose: EmailVerificationPurpose = "register") {
  const email = assertEmail(emailInput);

  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
    select: {
      role: true,
    },
  });

  if (purpose === "password_reset") {
    // 找回密码：邮箱未注册时静默返回成功（不真正发信），避免通过该接口探测邮箱是否已注册。
    // 管理员账号同样允许通过邮箱找回（后台登录入口不同，但账号体系相同）。
    if (!existingUser) {
      return {
        email,
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      };
    }
  } else {
    if (existingUser?.role === "ADMIN") {
      throw new AppError("FORBIDDEN", "管理员账号请前往后台登录。", 403);
    }
    if (existingUser) {
      throw new AppError("CONFLICT", "该邮箱已注册，请直接登录。", 409);
    }
  }

  const now = new Date();
  const latestCode = await prisma.emailVerificationCode.findFirst({
    where: {
      email,
      purpose,
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      createdAt: true,
    },
  });

  if (latestCode) {
    const retryAfterSeconds = Math.ceil((SEND_COOLDOWN_MS - (now.getTime() - latestCode.createdAt.getTime())) / 1000);
    if (retryAfterSeconds > 0) {
      throw new AppError("RATE_LIMITED", `验证码已发送，请 ${retryAfterSeconds} 秒后再试。`, 429);
    }
  }

  const code = generateCode();
  const expiresAt = new Date(now.getTime() + CODE_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.emailVerificationCode.updateMany({
      where: {
        email,
        purpose,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    await tx.emailVerificationCode.create({
      data: {
        email,
        purpose,
        codeHash: hashVerificationCode(email, purpose, code),
        expiresAt,
      },
    });
  });

  const brand = await getEmailBrand();
  await sendSystemEmail({
    to: email,
    ...buildVerificationCodeEmail(brand, { code }),
  });

  return {
    email,
    expiresAt,
  };
}

export async function verifyEmailCodeForRegistration(emailInput: unknown, codeInput: unknown) {
  return verifyEmailCode(emailInput, codeInput, "register");
}

export async function verifyEmailCodeForPasswordReset(emailInput: unknown, codeInput: unknown) {
  return verifyEmailCode(emailInput, codeInput, "password_reset");
}

async function verifyEmailCode(emailInput: unknown, codeInput: unknown, purpose: EmailVerificationPurpose) {
  const email = assertEmail(emailInput);
  const code = normalizeCode(codeInput);

  if (!code) {
    throw new AppError("BAD_REQUEST", "请先发送并输入邮箱验证码。", 400);
  }
  if (!/^\d{6}$/.test(code)) {
    throw new AppError("BAD_REQUEST", "邮箱验证码应为 6 位数字。", 400);
  }

  const record = await prisma.emailVerificationCode.findFirst({
    where: {
      email,
      purpose,
      consumedAt: null,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (!record) {
    throw new AppError("BAD_REQUEST", "请先发送并输入邮箱验证码。", 400);
  }

  if (record.expiresAt.getTime() < Date.now()) {
    await prisma.emailVerificationCode.update({
      where: {
        id: record.id,
      },
      data: {
        consumedAt: new Date(),
      },
    });
    throw new AppError("BAD_REQUEST", "邮箱验证码已过期，请重新获取。", 400);
  }

  if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
    await prisma.emailVerificationCode.update({
      where: {
        id: record.id,
      },
      data: {
        consumedAt: new Date(),
      },
    });
    throw new AppError("BAD_REQUEST", "邮箱验证码错误次数过多，请重新获取。", 400);
  }

  const expectedHash = hashVerificationCode(email, purpose, code);
  if (!safeEqual(expectedHash, record.codeHash)) {
    await prisma.emailVerificationCode.update({
      where: {
        id: record.id,
      },
      data: {
        attempts: {
          increment: 1,
        },
      },
    });
    throw new AppError("UNAUTHORIZED", "邮箱验证码不正确。", 401);
  }

  await prisma.emailVerificationCode.update({
    where: {
      id: record.id,
    },
    data: {
      attempts: {
        increment: 1,
      },
      consumedAt: new Date(),
    },
  });

  return email;
}
