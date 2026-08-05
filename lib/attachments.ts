import { randomUUID } from "crypto";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "fs/promises";
import path from "path";
import { getUploadRoot, isPathInside, toStoredUploadPath } from "@/lib/upload-paths";

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024;
export const MAX_TOTAL_SIZE_BYTES = 300 * 1024 * 1024;
export const MAX_ATTACHMENT_COUNT = 50;

const TEMP_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UPLOAD_ROOT = getUploadRoot();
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
  if (file.size <= 0) {
    throw new Error("EMPTY_FILE");
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }

  await mkdir(TEMP_ROOT, { recursive: true });

  const tempId = randomUUID();
  const originalName = sanitizeFileName(file.name || "attachment");
  const storedName = `${tempId}-${originalName}`;
  const tempPath = path.join(TEMP_ROOT, storedName);
  const uploadedBytes = Buffer.from(await file.arrayBuffer());
  const bytes = normalizeAllowedFileBytes(originalName, uploadedBytes);
  const mimeType = detectAllowedFileType(originalName, file.type, bytes);

  await writeFile(tempPath, bytes);

  const meta: TempAttachmentMeta = {
    tempId,
    originalName,
    storedName,
    mimeType,
    fileSize: bytes.length,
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

export async function moveTempAttachmentToJr(
  tempId: string,
  jrNo: string,
  expectedUploadedBy?: string,
) {
  const meta = await readTempAttachment(tempId);

  if (expectedUploadedBy && meta.uploadedBy !== expectedUploadedBy) {
    throw new Error("ATTACHMENT_FORBIDDEN");
  }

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
    filePath: toStoredUploadPath(finalPath),
  };
}

export async function readTempAttachment(tempId: string) {
  const metaPath = getMetaPath(tempId);
  const rawMeta = await readFile(metaPath, "utf8");
  const parsedMeta: unknown = JSON.parse(rawMeta);
  const meta = validateTempAttachmentMeta(parsedMeta, tempId);
  const fileStat = await stat(meta.tempPath);

  if (!fileStat.isFile() || fileStat.size !== meta.fileSize) {
    throw new Error("TEMP_FILE_NOT_FOUND");
  }

  return meta;
}

export async function validateTempAttachmentSet(
  tempIds: string[],
  uploadedBy: string,
  additionalAllowedTempIds: readonly string[] = [],
) {
  const uniqueTempIds = Array.from(new Set(tempIds));
  const additionalAllowedTempIdSet = new Set(additionalAllowedTempIds);

  if (uniqueTempIds.length !== tempIds.length) {
    throw new Error("DUPLICATE_ATTACHMENTS");
  }

  if (uniqueTempIds.length > MAX_ATTACHMENT_COUNT) {
    throw new Error("TOO_MANY_ATTACHMENTS");
  }

  let totalSize = 0;

  for (const tempId of uniqueTempIds) {
    const meta = await readTempAttachment(tempId);

    if (meta.uploadedBy !== uploadedBy && !additionalAllowedTempIdSet.has(tempId)) {
      throw new Error("ATTACHMENT_FORBIDDEN");
    }

    const bytes = await readFile(meta.tempPath);
    const detectedMimeType = detectAllowedFileType(meta.originalName, meta.mimeType, bytes);

    if (detectedMimeType !== meta.mimeType) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    totalSize += meta.fileSize;
  }

  if (totalSize > MAX_TOTAL_SIZE_BYTES) {
    throw new Error("ATTACHMENTS_TOO_LARGE");
  }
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
  if (!TEMP_ID_PATTERN.test(tempId)) {
    throw new Error("INVALID_TEMP_ID");
  }

  return path.join(TEMP_ROOT, `${tempId}.json`);
}

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 180);
}

function sanitizePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function normalizeAllowedFileBytes(fileName: string, bytes: Buffer) {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (!["jpg", "jpeg", "jpe", "jfif"].includes(extension)) {
    return bytes;
  }

  const startsAsJpeg =
    bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  if (!startsAsJpeg) {
    return bytes;
  }

  const jpegEndMarker = Buffer.from([0xff, 0xd9]);
  const jpegEndIndex = bytes.lastIndexOf(jpegEndMarker);

  if (jpegEndIndex < 3 || jpegEndIndex === bytes.length - jpegEndMarker.length) {
    return bytes;
  }

  // Some mobile apps (including LINE) append a small opaque trailer after the
  // JPEG end marker. Keep only the valid JPEG payload instead of storing it.
  return bytes.subarray(0, jpegEndIndex + jpegEndMarker.length);
}

function detectAllowedFileType(fileName: string, reportedMimeType: string, bytes: Buffer) {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  const normalizedMimeType = reportedMimeType.trim().toLowerCase();
  const allowsReportedMimeType = (...expectedMimeTypes: string[]) =>
    !normalizedMimeType ||
    normalizedMimeType === "application/octet-stream" ||
    expectedMimeTypes.includes(normalizedMimeType);

  if (extension === "pdf") {
    if (!allowsReportedMimeType("application/pdf")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    if (bytes.length < 5 || bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("INVALID_FILE_SIGNATURE");
    }

    return "application/pdf";
  }

  if (["jpg", "jpeg", "jpe", "jfif"].includes(extension)) {
    if (!allowsReportedMimeType("image/jpeg", "image/jpg", "image/pjpeg")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    if (
      bytes.length < 4 ||
      bytes[0] !== 0xff ||
      bytes[1] !== 0xd8 ||
      bytes[2] !== 0xff ||
      bytes[bytes.length - 2] !== 0xff ||
      bytes[bytes.length - 1] !== 0xd9
    ) {
      throw new Error("INVALID_FILE_SIGNATURE");
    }

    return "image/jpeg";
  }

  if (extension === "png") {
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    if (!allowsReportedMimeType("image/png")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    if (bytes.length < pngSignature.length || !bytes.subarray(0, 8).equals(pngSignature)) {
      throw new Error("INVALID_FILE_SIGNATURE");
    }

    return "image/png";
  }

  if (extension === "webp") {
    if (!allowsReportedMimeType("image/webp")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertWebpSignature(bytes);
    return "image/webp";
  }

  if (extension === "heic" || extension === "heif") {
    if (
      !allowsReportedMimeType(
        "image/heic",
        "image/heic-sequence",
        "image/heif",
        "image/heif-sequence",
      )
    ) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertIsoBaseMediaImageSignature(bytes, [
      "heic",
      "heix",
      "hevc",
      "hevx",
      "heim",
      "heis",
      "mif1",
      "msf1",
    ]);
    return extension === "heic" ? "image/heic" : "image/heif";
  }

  if (extension === "avif") {
    if (!allowsReportedMimeType("image/avif", "image/avif-sequence")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertIsoBaseMediaImageSignature(bytes, ["avif", "avis"]);
    return "image/avif";
  }

  if (extension === "gif") {
    if (!allowsReportedMimeType("image/gif")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertGifSignature(bytes);
    return "image/gif";
  }

  if (extension === "bmp") {
    if (!allowsReportedMimeType("image/bmp", "image/x-ms-bmp")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertBmpSignature(bytes);
    return "image/bmp";
  }

  if (extension === "tif" || extension === "tiff") {
    if (!allowsReportedMimeType("image/tiff")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertTiffSignature(bytes);
    return "image/tiff";
  }

  if (extension === "docx") {
    if (!allowsReportedMimeType("application/vnd.openxmlformats-officedocument.wordprocessingml.document")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertZipSignature(bytes);
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  if (extension === "xlsx") {
    if (!allowsReportedMimeType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertZipSignature(bytes);
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }

  if (extension === "pptx") {
    if (!allowsReportedMimeType("application/vnd.openxmlformats-officedocument.presentationml.presentation")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertZipSignature(bytes);
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }

  if (extension === "doc") {
    if (!allowsReportedMimeType("application/msword", "application/vnd.ms-word")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertCompoundDocumentSignature(bytes);
    return "application/msword";
  }

  if (extension === "xls") {
    if (!allowsReportedMimeType("application/vnd.ms-excel", "application/msexcel")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertCompoundDocumentSignature(bytes);
    return "application/vnd.ms-excel";
  }

  if (extension === "ppt") {
    if (!allowsReportedMimeType("application/vnd.ms-powerpoint", "application/mspowerpoint")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertCompoundDocumentSignature(bytes);
    return "application/vnd.ms-powerpoint";
  }

  if (extension === "mp4" || extension === "m4v") {
    if (!allowsReportedMimeType("video/mp4", "video/x-m4v")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertIsoBaseMediaSignature(bytes);
    return "video/mp4";
  }

  if (extension === "mov") {
    if (!allowsReportedMimeType("video/quicktime")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertIsoBaseMediaSignature(bytes);
    return "video/quicktime";
  }

  if (extension === "webm") {
    if (!allowsReportedMimeType("video/webm")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertWebmSignature(bytes);
    return "video/webm";
  }

  if (extension === "avi") {
    if (!allowsReportedMimeType("video/x-msvideo", "video/avi", "video/msvideo")) {
      throw new Error("FILE_TYPE_MISMATCH");
    }

    assertAviSignature(bytes);
    return "video/x-msvideo";
  }

  throw new Error("FILE_TYPE_NOT_ALLOWED");
}

function assertZipSignature(bytes: Buffer) {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertCompoundDocumentSignature(bytes: Buffer) {
  const signature = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

  if (bytes.length < signature.length || !bytes.subarray(0, signature.length).equals(signature)) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertWebpSignature(bytes: Buffer) {
  if (
    bytes.length < 12 ||
    bytes.subarray(0, 4).toString("ascii") !== "RIFF" ||
    bytes.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertIsoBaseMediaImageSignature(bytes: Buffer, allowedBrands: readonly string[]) {
  if (bytes.length < 16 || bytes.subarray(4, 8).toString("ascii") !== "ftyp") {
    throw new Error("INVALID_FILE_SIGNATURE");
  }

  const declaredBoxSize = bytes.readUInt32BE(0);

  if (declaredBoxSize < 16 || declaredBoxSize > bytes.length) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }

  const brandBoxEnd = declaredBoxSize;
  const brands = [bytes.subarray(8, 12).toString("ascii")];

  for (let offset = 16; offset + 4 <= brandBoxEnd; offset += 4) {
    brands.push(bytes.subarray(offset, offset + 4).toString("ascii"));
  }

  if (!brands.some((brand) => allowedBrands.includes(brand))) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertGifSignature(bytes: Buffer) {
  const signature = bytes.subarray(0, 6).toString("ascii");

  if (bytes.length < 6 || (signature !== "GIF87a" && signature !== "GIF89a")) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertBmpSignature(bytes: Buffer) {
  if (bytes.length < 14 || bytes.subarray(0, 2).toString("ascii") !== "BM") {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertTiffSignature(bytes: Buffer) {
  const littleEndianSignature = Buffer.from([0x49, 0x49, 0x2a, 0x00]);
  const bigEndianSignature = Buffer.from([0x4d, 0x4d, 0x00, 0x2a]);

  if (
    bytes.length < 8 ||
    (!bytes.subarray(0, 4).equals(littleEndianSignature) &&
      !bytes.subarray(0, 4).equals(bigEndianSignature))
  ) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertIsoBaseMediaSignature(bytes: Buffer) {
  if (bytes.length < 12 || bytes.subarray(4, 8).toString("ascii") !== "ftyp") {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertWebmSignature(bytes: Buffer) {
  const signature = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

  if (bytes.length < signature.length || !bytes.subarray(0, signature.length).equals(signature)) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function assertAviSignature(bytes: Buffer) {
  if (
    bytes.length < 12 ||
    bytes.subarray(0, 4).toString("ascii") !== "RIFF" ||
    bytes.subarray(8, 12).toString("ascii") !== "AVI "
  ) {
    throw new Error("INVALID_FILE_SIGNATURE");
  }
}

function validateTempAttachmentMeta(value: unknown, expectedTempId: string) {
  if (!value || typeof value !== "object") {
    throw new Error("INVALID_ATTACHMENT_META");
  }

  const meta = value as Partial<TempAttachmentMeta>;

  if (
    meta.tempId !== expectedTempId ||
    typeof meta.originalName !== "string" ||
    typeof meta.storedName !== "string" ||
    typeof meta.mimeType !== "string" ||
    typeof meta.fileSize !== "number" ||
    !Number.isSafeInteger(meta.fileSize) ||
    meta.fileSize <= 0 ||
    meta.fileSize > MAX_FILE_SIZE_BYTES ||
    typeof meta.tempPath !== "string" ||
    typeof meta.uploadedBy !== "string" ||
    typeof meta.uploadedAt !== "string"
  ) {
    throw new Error("INVALID_ATTACHMENT_META");
  }

  const resolvedTempPath = path.resolve(meta.tempPath);
  const expectedTempPath = path.resolve(TEMP_ROOT, meta.storedName);

  if (
    !meta.storedName.startsWith(`${expectedTempId}-`) ||
    path.basename(meta.storedName) !== meta.storedName ||
    resolvedTempPath !== expectedTempPath ||
    !isPathInside(TEMP_ROOT, resolvedTempPath)
  ) {
    throw new Error("INVALID_ATTACHMENT_PATH");
  }

  return meta as TempAttachmentMeta;
}
