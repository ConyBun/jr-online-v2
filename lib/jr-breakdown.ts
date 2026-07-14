import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { sendMail } from "@/lib/mail";
import type { SessionUser } from "@/lib/session";

export type BreakdownPayload = {
  readonly id: string;
  readonly createdAt: string;
  readonly requester: {
    readonly id: string;
    readonly username: string;
    readonly name: string;
    readonly email: string | null;
    readonly department: string | null;
    readonly costCenter: string | null;
    readonly companyCode: string | null;
    readonly plantCode: string | null;
  };
  readonly jrNo: string;
  readonly inspectorEmail: string;
  readonly machineCode: string;
  readonly breakdownDate: string;
  readonly operationStatus: string;
  readonly transcript: string;
  readonly note: string | null;
  readonly audio: {
    readonly fileName: string;
    readonly storedPath: string;
    readonly mimeType: string;
    readonly size: number;
  } | null;
};

export type BreakdownSubmitResult =
  | {
      readonly status: "sent";
      readonly id: string;
      readonly messageId: string;
    }
  | {
      readonly status: "skipped";
      readonly id: string;
      readonly reason: string;
    };

const AUDIO_DIR = path.join(process.cwd(), "uploads", "jr-breakdown-audio");
const MAX_TEXT_LENGTH = 5000;
const MAX_AUDIO_SIZE = 25 * 1024 * 1024;
const ALLOWED_AUDIO_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "audio/x-m4a",
]);

export async function sendBreakdownInspectionEmail({
  formData,
  user,
}: {
  formData: FormData;
  user: SessionUser;
}): Promise<BreakdownSubmitResult> {
  const id = randomUUID();
  const audioFile = getOptionalFile(formData.get("audio"));
  const storedAudio = audioFile ? await storeAudioFile(id, audioFile) : null;
  const inspectorEmail = requiredText(
    formData,
    "inspectorEmail",
    "Inspector email is required",
    255,
  );

  if (!isValidEmail(inspectorEmail)) {
    throw new Error("Inspector email is invalid");
  }

  const payload: BreakdownPayload = {
    id,
    createdAt: new Date().toISOString(),
    requester: {
      id: optionalText(formData, "requesterId", 50) || user.id,
      username: optionalText(formData, "requesterUsername", 100) || user.username,
      name: optionalText(formData, "requesterName", 255) || user.name,
      email: user.email,
      department: optionalText(formData, "requesterDepartment", 255) || user.department,
      costCenter: user.costCenter,
      companyCode: user.companyCode,
      plantCode: user.plantCode,
    },
    jrNo: requiredText(formData, "jrNo", "JR NO. is required", 40),
    inspectorEmail,
    machineCode: requiredText(formData, "machineCode", "Machine code is required", 40),
    breakdownDate: requiredText(formData, "breakdownDate", "Breakdown date is required", 20),
    operationStatus: requiredText(formData, "operationStatus", "Operation status is required", 20),
    transcript: requiredText(formData, "transcript", "Transcript is required", MAX_TEXT_LENGTH),
    note: optionalText(formData, "note", MAX_TEXT_LENGTH),
    audio: storedAudio,
  };

  return await deliverBreakdownInspectionEmail(payload);
}

async function deliverBreakdownInspectionEmail(
  payload: BreakdownPayload,
): Promise<BreakdownSubmitResult> {
  const mailResult = await sendMail({
    to: payload.inspectorEmail,
    subject: `[JR Breakdown] ${payload.jrNo}`,
    text: buildBreakdownTextEmail(payload),
    html: buildBreakdownHtmlEmail(payload),
  });

  if (mailResult.status === "skipped") {
    return {
      status: "skipped",
      id: payload.id,
      reason: mailResult.reason,
    };
  }

  return {
    status: "sent",
    id: payload.id,
    messageId: mailResult.messageId,
  };
}

async function storeAudioFile(id: string, file: File) {
  if (!ALLOWED_AUDIO_TYPES.has(file.type)) {
    throw new Error("Unsupported audio file type");
  }

  if (file.size > MAX_AUDIO_SIZE) {
    throw new Error("Audio file is too large");
  }

  await mkdir(AUDIO_DIR, { recursive: true });

  const extension = getAudioExtension(file);
  const fileName = `${id}${extension}`;
  const storedPath = path.join(AUDIO_DIR, fileName);
  const buffer = Buffer.from(await file.arrayBuffer());

  await writeFile(storedPath, buffer);

  return {
    fileName: sanitizeFileName(file.name),
    storedPath,
    mimeType: file.type,
    size: file.size,
  };
}

function requiredText(formData: FormData, key: string, message: string, maxLength: number) {
  const value = optionalText(formData, key, maxLength);

  if (!value) {
    throw new Error(message);
  }

  return value;
}

function optionalText(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key);

  if (typeof value !== "string") return null;

  const text = value.trim();
  return text ? text.slice(0, maxLength) : null;
}

function getOptionalFile(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return null;

  return value;
}

function sanitizeFileName(value: string) {
  return value.replace(/[^\w.-]/g, "_").slice(0, 120) || "breakdown-audio";
}

function getAudioExtension(file: File) {
  const nameExtension = path.extname(file.name).toLowerCase();

  if (nameExtension && nameExtension.length <= 8) {
    return nameExtension;
  }

  if (file.type === "audio/webm") return ".webm";
  if (file.type === "audio/ogg") return ".ogg";
  if (file.type === "audio/wav") return ".wav";
  if (file.type === "audio/mp4" || file.type === "audio/x-m4a") return ".m4a";

  return ".mp3";
}

function buildBreakdownTextEmail(payload: BreakdownPayload) {
  return [
    `JR No.: ${payload.jrNo}`,
    `Requester: ${payload.requester.id} / ${payload.requester.name}`,
    `Department: ${payload.requester.department || "-"}`,
    `Plant: ${payload.requester.plantCode || "-"}`,
    `รหัสเครื่องจักร: ${payload.machineCode}`,
    `วันที่: ${payload.breakdownDate}`,
    `Operation status: ${payload.operationStatus}`,
    `Audio: ${payload.audio ? `${payload.audio.fileName} (${formatFileSize(payload.audio.size)})` : "-"}`,
    "",
    "รายละเอียดงาน:",
    payload.transcript,
    "",
    "หมายเหตุเพิ่มเติม:",
    payload.note || "-",
  ].join("\n");
}

function buildBreakdownHtmlEmail(payload: BreakdownPayload) {
  return `
    <div style="font-family: Tahoma, Arial, sans-serif; color: #111827; line-height: 1.45;">
      <div style="max-width: 680px; border: 1px solid #d1d5db; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #181b22; color: #ffffff; padding: 18px 20px;">
          <div style="font-size: 22px; font-weight: 800;">JR Breakdown</div>
          <div style="margin-top: 4px; font-size: 15px; color: #e5e7eb;">JR No. ${escapeHtml(payload.jrNo)}</div>
        </div>
        <div style="padding: 18px 20px;">
          ${emailLine("ผู้แจ้งงาน", `${payload.requester.id} / ${payload.requester.name}`)}
          ${emailLine("แผนก/หน่วยงาน", payload.requester.department || "-")}
          ${emailLine("Plant", payload.requester.plantCode || "-")}
          ${emailLine("รหัสเครื่องจักร", payload.machineCode)}
          ${emailLine("วันที่", payload.breakdownDate)}
          ${emailLine("Operation status", payload.operationStatus)}
          ${emailLine(
            "คลิปเสียง",
            payload.audio ? `${payload.audio.fileName} (${formatFileSize(payload.audio.size)})` : "-",
          )}
          ${emailDetail("รายละเอียดงาน", payload.transcript)}
          ${emailDetail("หมายเหตุเพิ่มเติม", payload.note || "-")}
        </div>
      </div>
    </div>
  `;
}

function emailLine(label: string, value: string) {
  return `
    <div style="margin-bottom: 9px;">
      <span style="display: inline-block; min-width: 132px; color: #374151; font-weight: 700;">${escapeHtml(label)} :</span>
      <span style="color: #111827; font-weight: 700;">${escapeHtml(value)}</span>
    </div>
  `;
}

function emailDetail(label: string, value: string) {
  return `
    <div style="margin-top: 14px;">
      <div style="margin-bottom: 6px; color: #374151; font-weight: 800;">${escapeHtml(label)}</div>
      <div style="white-space: pre-wrap; border: 1px solid #e5e7eb; border-radius: 8px; background: #f8fafc; padding: 12px; color: #111827;">${escapeHtml(value)}</div>
    </div>
  `;
}

function formatFileSize(size: number) {
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
