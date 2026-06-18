import { randomUUID } from "crypto";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "fs/promises";
import path from "path";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_TOTAL_SIZE_BYTES = 50 * 1024 * 1024;

const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
const TEMP_ROOT = path.join(UPLOAD_ROOT, "tmp");

export type TempAttachmentMeta = {
  tempId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  fileSize: number;
  tempPath: string;
  uploadedBy: string;
  uploadedAt: string;
};

export async function saveTempAttachment(file: File, uploadedBy: string) {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }

  await mkdir(TEMP_ROOT, { recursive: true });

  const tempId = randomUUID();
  const originalName = sanitizeFileName(file.name || "attachment");
  const storedName = `${tempId}-${originalName}`;
  const tempPath = path.join(TEMP_ROOT, storedName);
  const bytes = Buffer.from(await file.arrayBuffer());

  await writeFile(tempPath, bytes);

  const meta: TempAttachmentMeta = {
    tempId,
    originalName,
    storedName,
    mimeType: file.type || getMimeFromName(originalName),
    fileSize: file.size,
    tempPath,
    uploadedBy,
    uploadedAt: new Date().toISOString(),
  };

  await writeFile(getMetaPath(tempId), JSON.stringify(meta, null, 2), "utf8");

  return meta;
}

export async function removeTempAttachment(tempId: string) {
  const meta = await readTempAttachment(tempId).catch(() => null);

  if (meta) {
    await unlink(meta.tempPath).catch(() => {});
  }

  await unlink(getMetaPath(tempId)).catch(() => {});
}

export async function moveTempAttachmentToJr(tempId: string, jrNo: string) {
  const meta = await readTempAttachment(tempId);
  const storageParts = getJrStorageParts(jrNo);
  const jrFolder = path.join(
    UPLOAD_ROOT,
    "jr",
    storageParts.plant,
    storageParts.year,
    storageParts.month,
    sanitizePathSegment(jrNo),
  );

  await mkdir(jrFolder, { recursive: true });

  const finalName = `${meta.tempId}-${meta.originalName}`;
  const finalPath = path.join(jrFolder, finalName);

  await rename(meta.tempPath, finalPath);
  await unlink(getMetaPath(tempId)).catch(() => {});

  return {
    ...meta,
    storedName: finalName,
    filePath: finalPath,
  };
}

export async function readTempAttachment(tempId: string) {
  const metaPath = getMetaPath(tempId);
  const rawMeta = await readFile(metaPath, "utf8");
  const meta = JSON.parse(rawMeta) as TempAttachmentMeta;
  const fileStat = await stat(meta.tempPath);

  if (!fileStat.isFile()) {
    throw new Error("TEMP_FILE_NOT_FOUND");
  }

  return meta;
}

function getJrStorageParts(jrNo: string) {
  const match = jrNo.match(/(\d{4})-(\d{2})-\d{2}/);
  const plantPrefix = match?.index === undefined
    ? ""
    : jrNo.slice(0, match.index).replace(/-+$/, "").trim();

  return {
    plant: sanitizePathSegment(plantPrefix || "unknown"),
    year: match?.[1] || "unknown",
    month: match?.[2] || "unknown",
  };
}

function getMetaPath(tempId: string) {
  return path.join(TEMP_ROOT, `${sanitizePathSegment(tempId)}.json`);
}

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 180);
}

function sanitizePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function getMimeFromName(fileName: string) {
  const extension = fileName.split(".").pop()?.toLowerCase();

  if (extension === "pdf") return "application/pdf";
  if (["jpg", "jpeg"].includes(extension ?? "")) return "image/jpeg";
  if (extension === "png") return "image/png";

  return "application/octet-stream";
}
