import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export const MAX_ENQUIRY_FILE_BYTES = 50 * 1024 * 1024; // 50 MB for sketch images/PDFs
// Optional STL byte limit — unset / 0 means unlimited (no 25 MB cap)
export const MAX_STL_FILE_BYTES = process.env.ORCA_WORKER_MAX_FILE_MB
  ? Number(process.env.ORCA_WORKER_MAX_FILE_MB) * 1024 * 1024
  : 0;

export function getPrivateStorageRoot(): string {
  const configured = process.env.PRIVATE_STORAGE_DIR || ".susi-data/storage";
  return path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
}

export function getLocalDataRoot(): string {
  return path.join(process.cwd(), ".susi-data");
}

function getTokenSecret(): string {
  return (
    process.env.FILE_TOKEN_SECRET ||
    "dev-only-insecure-file-secret-change-in-production"
  );
}

/**
 * Generates a unique, non-sequential human-friendly reference code.
 * Example: SL-ENQ-7K4M9P or SL-PRT-3N8Q2V
 */
export function generateReferenceCode(prefix: "ENQ" | "PRT"): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `SL-${prefix}-${code}`;
}

export interface StoredFileMeta {
  id: string;
  originalName: string;
  storedRelativePath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  expiresAt: string;
}

/**
 * Validates file content independently of filename extension using magic bytes.
 */
export function detectSafeFileType(
  buffer: Buffer,
  kind: "sketch" | "stl"
): { valid: boolean; mimeType: string; extension: string; reason?: string } {
  if (buffer.length === 0) {
    return { valid: false, mimeType: "", extension: "", reason: "File is empty." };
  }

  if (kind === "stl") {
    if (MAX_STL_FILE_BYTES > 0 && buffer.length > MAX_STL_FILE_BYTES) {
      return {
        valid: false,
        mimeType: "",
        extension: "",
        reason: `Model exceeds ${Math.round(MAX_STL_FILE_BYTES / (1024 * 1024))} MB limit.`,
      };
    }
    // Check binary STL: 80-byte header + 4-byte uint32 triCount + triCount * 50 bytes
    if (buffer.length >= 84) {
      const triCount = buffer.readUInt32LE(80);
      if (triCount > 0 && 84 + triCount * 50 === buffer.length) {
        return { valid: true, mimeType: "model/stl", extension: ".stl" };
      }
    }
    // Check ASCII STL: starts with "solid" and contains "facet normal" and "endsolid"
    const head = buffer.subarray(0, Math.min(2048, buffer.length)).toString("utf8").trimStart();
    if (/^solid\b/i.test(head)) {
      const fullText = buffer.toString("utf8");
      if (/facet\s+normal/i.test(fullText) && /endsolid/i.test(fullText)) {
        return { valid: true, mimeType: "model/stl", extension: ".stl" };
      }
    }
    return {
      valid: false,
      mimeType: "",
      extension: "",
      reason: "File does not appear to be a valid binary or ASCII STL model.",
    };
  }

  // Sketch / reference image or PDF
  if (buffer.length > MAX_ENQUIRY_FILE_BYTES) {
    return {
      valid: false,
      mimeType: "",
      extension: "",
      reason: "Reference file exceeds the 15 MB limit.",
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, mimeType: "image/png", extension: ".png" };
  }
  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { valid: true, mimeType: "image/jpeg", extension: ".jpg" };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { valid: true, mimeType: "image/webp", extension: ".webp" };
  }
  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { valid: true, mimeType: "application/pdf", extension: ".pdf" };
  }

  return {
    valid: false,
    mimeType: "",
    extension: "",
    reason: "Only PNG, JPG, WebP, or PDF reference files are accepted here.",
  };
}

export async function savePrivateFile(params: {
  buffer: Buffer;
  originalName: string;
  bucket: "enquiries" | "models" | "outputs";
  mimeType: string;
  extension: string;
  retentionDays?: number;
}): Promise<StoredFileMeta> {
  const id = crypto.randomUUID();
  const safeOriginal = params.originalName
    .replace(/[^\w.\-() ]+/g, "_")
    .slice(0, 120);
  const relativePath = path.join(params.bucket, `${id}${params.extension}`);
  const root = getPrivateStorageRoot();
  const fullPath = path.join(root, relativePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);

  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");
  const now = new Date();
  const retention = params.retentionDays ?? Number(process.env.FILE_RETENTION_DAYS || 30);
  const expiresAt = new Date(now.getTime() + retention * 86400 * 1000);

  return {
    id,
    originalName: safeOriginal || `${id}${params.extension}`,
    storedRelativePath: relativePath.replace(/\\/g, "/"),
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    sha256,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function readPrivateFile(relativePath: string): Promise<Buffer | null> {
  const root = path.resolve(getPrivateStorageRoot());
  const resolved = path.resolve(root, relativePath);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid file path traversal attempt.");
  }
  try {
    return await fs.readFile(resolved);
  } catch {
    return null;
  }
}

export async function deletePrivateFile(relativePath: string): Promise<boolean> {
  const root = path.resolve(getPrivateStorageRoot());
  const resolved = path.resolve(root, relativePath);
  if (!resolved.startsWith(root + path.sep)) {
    return false;
  }
  try {
    await fs.unlink(resolved);
    return true;
  } catch {
    return false;
  }
}

export function signFileDownloadToken(fileId: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${fileId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyFileDownloadToken(
  token: string,
  expectedFileId: string
): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [fileId, expStr, sig] = parts;
  if (fileId !== expectedFileId) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
    return false;
  }
  const payload = `${fileId}.${expStr}`;
  const expectedSig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");
  if (sig.length !== expectedSig.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
}
