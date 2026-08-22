import { existsSync } from "fs";
import { readFile } from "fs/promises";
import path from "path";

import { AppError } from "@/lib/app-error";
import { fetchRemoteImage } from "@/lib/safe-fetch";
import { getStorageRuntimeConfig, type StorageRuntimeConfig } from "@/lib/settings";
import { getS3Object } from "@/lib/storage-s3";

function extractImagePathname(imageUrl: string) {
  try {
    return new URL(imageUrl).pathname;
  } catch {
    return imageUrl;
  }
}

function safeDecodePathname(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isInside(baseDir: string, filePath: string) {
  return filePath === baseDir || filePath.startsWith(`${baseDir}${path.sep}`);
}

/**
 * 把存储 URL（相对路径 / 本站绝对地址）解析为本地磁盘路径。
 * 只返回位于 public/ 或 localBaseDir 之内的路径，解析后越界一律视为不存在。
 */
export function resolveLocalImagePath(imageUrl: string, storageLocalBaseDir: string) {
  const clean = safeDecodePathname(extractImagePathname(imageUrl).split("?")[0].split("#")[0])
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
  const publicDir = path.resolve(process.cwd(), "public");
  const localBaseDir = path.resolve(storageLocalBaseDir);
  const candidates: string[] = [];

  const publicPath = path.resolve(publicDir, clean);
  if (isInside(publicDir, publicPath)) {
    candidates.push(publicPath);
  }

  const publicRelativeBase = path.relative(publicDir, localBaseDir).replace(/\\/g, "/");
  if (publicRelativeBase && !publicRelativeBase.startsWith("..") && !path.isAbsolute(publicRelativeBase)) {
    const prefix = `${publicRelativeBase.replace(/^\/+|\/+$/g, "")}/`;
    if (clean.startsWith(prefix)) {
      const nested = path.resolve(localBaseDir, clean.slice(prefix.length));
      if (isInside(localBaseDir, nested)) {
        candidates.push(nested);
      }
    }
  }

  // /storage/<prefix>/<file> 形式（经鉴权路由访问的本地文件）。
  if (clean.startsWith("storage/")) {
    const nested = path.resolve(localBaseDir, clean.slice("storage/".length));
    if (isInside(localBaseDir, nested)) {
      candidates.push(nested);
    }
  }

  const direct = path.resolve(localBaseDir, clean);
  if (isInside(localBaseDir, direct)) {
    candidates.push(direct);
  }

  return candidates.find((candidate) => existsSync(candidate)) || candidates[0] || null;
}

function objectKeyFromUrl(imageUrl: string, config: StorageRuntimeConfig) {
  const pathname = safeDecodePathname(extractImagePathname(imageUrl).split("?")[0]).replace(/^\/+/, "");
  if (pathname.startsWith("storage/")) {
    return pathname.slice("storage/".length);
  }
  if (config.publicBaseUrl && imageUrl.startsWith(config.publicBaseUrl)) {
    return imageUrl.slice(config.publicBaseUrl.length).replace(/^\/+/, "").split("?")[0];
  }
  // 路径风格：/<bucket>/<key>
  if (config.forcePathStyle && config.bucket && pathname.startsWith(`${config.bucket}/`)) {
    return pathname.slice(config.bucket.length + 1);
  }
  return pathname;
}

export type StoredImageData = {
  buffer: Buffer;
  mimeType: string;
};

/**
 * 读取一张"本系统保存过"的图片字节：
 * - local 存储：直接读磁盘（不经 HTTP，不依赖请求 Host，杜绝 SSRF）；
 * - 对象存储：通过 SDK 读取对象；
 * - 其它绝对地址（例如外部图床）：走带私网拦截和体积上限的安全下载。
 */
export async function readStoredImage(imageUrl: string, mimeTypeHint?: string | null): Promise<StoredImageData> {
  const config = await getStorageRuntimeConfig();
  const isAbsolute = /^https?:\/\//i.test(imageUrl);

  if (config.provider === "local" || !isAbsolute) {
    const localPath = resolveLocalImagePath(imageUrl, config.localBaseDir);
    if (localPath && existsSync(localPath)) {
      return { buffer: await readFile(localPath), mimeType: mimeTypeHint || "image/png" };
    }
    if (config.provider === "local") {
      throw new AppError("NOT_FOUND", "原图文件不存在。", 404);
    }
  }

  if ((config.provider as string) !== "local") {
    const object = await getS3Object(config, objectKeyFromUrl(imageUrl, config)).catch(() => null);
    if (object) {
      return { buffer: object.body, mimeType: object.contentType || mimeTypeHint || "image/png" };
    }
    if (!isAbsolute) {
      throw new AppError("NOT_FOUND", "原图文件不存在。", 404);
    }
  }

  const fetched = await fetchRemoteImage(imageUrl);
  return { buffer: fetched.buffer, mimeType: mimeTypeHint || fetched.mimeType };
}
