"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, FileUp, Trash2 } from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";

const MAX_FILE_SIZE_MB = 100;
const MAX_TOTAL_SIZE_MB = 300;
const MAX_ATTACHMENT_COUNT = 50;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_TOTAL_SIZE_BYTES = MAX_TOTAL_SIZE_MB * 1024 * 1024;
const ALLOWED_FILE_EXTENSION_PATTERN = /\.(pdf|jpe?g|jpe|jfif|png|webp|heic|heif|avif|gif|bmp|tiff?|docx?|xlsx?|pptx?|mp4|mov|m4v|webm|avi)$/i;
const ACCEPTED_FILE_TYPES = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".jpe",
  ".jfif",
  ".png",
  ".webp",
  ".heic",
  ".heif",
  ".avif",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".avi",
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/avif",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-msvideo",
].join(",");
const ACCEPTED_FILE_LABEL = "PDF, รูปภาพจากมือถือ, Word, Excel, PowerPoint และ Video";

type Attachment = {
  tempId?: string;
  id?: string;
  name: string;
  type: string;
  size: number;
  source?: "temp" | "existing";
};

type AttachmentPickerProps = {
  initialAttachments?: Attachment[];
  allowRemoveExisting?: boolean;
  variant?: "default" | "compact";
};

export default function AttachmentPicker({
  initialAttachments = [],
  allowRemoveExisting = false,
  variant = "default",
}: AttachmentPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<Attachment[]>(initialAttachments);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
  const [isCapex, setIsCapex] = useState(false);
  const [existingTouched, setExistingTouched] = useState(false);

  const attachmentNames = attachments.map((file) => file.name).join(", ");
  const attachmentTempIds = attachments
    .filter((file) => file.source !== "existing")
    .map((file) => file.tempId)
    .filter((tempId): tempId is string => Boolean(tempId))
    .join(",");
  const attachmentMeta = JSON.stringify(attachments);

  useEffect(() => {
    const update = () => {
      const selected = document.querySelector<HTMLInputElement>(
        'input[name="accountingCostType"]:checked',
      );
      setIsCapex(selected?.value.toUpperCase() === "CAPEX");
    };

    update();
    document.addEventListener("change", update);

    return () => {
      document.removeEventListener("change", update);
    };
  }, []);

  const selectFiles = async (files: FileList | null) => {
    if (!files) return;

    const newFiles = Array.from(files);
    const invalidType = newFiles.find((file) => !ALLOWED_FILE_EXTENSION_PATTERN.test(file.name));

    if (invalidType) {
      setError(`ไฟล์ ${invalidType.name} ไม่รองรับ กรุณาเลือก ${ACCEPTED_FILE_LABEL}`);
      clearInput();
      return;
    }

    if (attachments.length + newFiles.length > MAX_ATTACHMENT_COUNT) {
      setError(`แนบไฟล์ได้ไม่เกิน ${MAX_ATTACHMENT_COUNT} ไฟล์`);
      clearInput();
      return;
    }

    const oversized = newFiles.find((file) => file.size > MAX_FILE_SIZE_BYTES);

    if (oversized) {
      setError(`ไฟล์ ${oversized.name} ใหญ่เกิน ${MAX_FILE_SIZE_MB} MB`);
      clearInput();
      return;
    }

    const totalSize = [...attachments, ...newFiles].reduce((sum, file) => sum + file.size, 0);

    if (totalSize > MAX_TOTAL_SIZE_BYTES) {
      setError(`ขนาดไฟล์รวมต้องไม่เกิน ${MAX_TOTAL_SIZE_MB} MB`);
      clearInput();
      return;
    }

    setError("");
    setIsUploading(true);

    const uploaded: Attachment[] = [];

    try {
      for (const file of newFiles) {
        uploaded.push(await uploadTempFile(file));
      }

      setAttachments((current) => [...current, ...uploaded]);
    } catch (uploadError) {
      await Promise.allSettled(
        uploaded
          .map((attachment) => attachment.tempId)
          .filter((tempId): tempId is string => Boolean(tempId))
          .map((tempId) =>
            fetch(`${withAppBasePath("/api/attachments/temp")}?id=${encodeURIComponent(tempId)}`, {
              method: "DELETE",
            }),
          ),
      );
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Upload ไฟล์แนบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
      );
    } finally {
      setIsUploading(false);
      clearInput();
    }
  };

  const removeFile = (removeIndex: number) => {
    const removed = attachments[removeIndex];

    if (removed?.source === "existing") {
      setExistingTouched(true);
    }

    if (removed?.source !== "existing" && removed?.tempId) {
      void fetch(`${withAppBasePath("/api/attachments/temp")}?id=${encodeURIComponent(removed.tempId)}`, {
        method: "DELETE",
      });
    }

    setAttachments((current) => current.filter((_, index) => index !== removeIndex));
    setError("");
    clearInput();
  };

  const clearInput = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void selectFiles(event.dataTransfer.files);
  };

  if (variant === "compact") {
    return (
      <section className="rounded-md border border-slate-300 bg-white p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-[13px] font-medium leading-5 text-[#374151]">
              ไฟล์แนบประกอบงบประมาณ
            </label>
            {isCapex ? <span className="text-red-600">*</span> : null}
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white hover:bg-[#991b1b]"
          >
            <FileUp size={13} />
            แนบไฟล์
          </button>
        </div>

        {isCapex && attachments.length === 0 ? (
          <div className="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#7f1d1d]">
            CAPEX ต้องแนบไฟล์ประกอบก่อน Submit
          </div>
        ) : null}

          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            onChange={(event) => void selectFiles(event.target.files)}
            className="sr-only"
        />

        <input type="hidden" name="attachmentNames" value={attachmentNames} />
        <input type="hidden" name="attachmentTempIds" value={attachmentTempIds} />
        <input type="hidden" name="attachmentMeta" value={attachmentMeta} />
        <input type="hidden" name="attachmentExistingTouched" value={existingTouched ? "1" : "0"} />
        <input type="hidden" name="attachmentCount" value={attachments.length} />

        {error ? <p className="mt-2 text-xs font-medium text-red-600">{error}</p> : null}
        {isUploading ? (
          <p className="mt-2 text-xs font-medium text-[#7f1d1d]">กำลัง Upload ไฟล์แนบ...</p>
        ) : null}

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`mt-2 flex min-h-10 cursor-pointer items-center justify-center rounded-md border border-dashed px-3 py-2 text-center text-[11px] font-semibold transition ${
            isDragging
              ? "border-[#7f1d1d] bg-red-50 text-[#7f1d1d]"
              : "border-slate-300 bg-slate-50 text-slate-500 hover:border-[#7f1d1d] hover:bg-red-50/50"
          }`}
        >
          วางไฟล์ที่นี่ หรือกดแนบไฟล์ ({ACCEPTED_FILE_LABEL})
        </div>

        <div className="mt-2 divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200">
          {attachments.length > 0 ? (
            attachments.map((file, index) => (
              <div
                key={`${file.name}-${file.size}-${index}`}
                className="grid grid-cols-[1fr_46px_46px] items-center gap-2 px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-700" title={file.name}>
                    {file.name}
                  </div>
                  <div className="mt-0.5 text-slate-500">{formatFileSize(file.size)}</div>
                </div>
                <a
                  href={getAttachmentPreviewUrl(file) ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-7 items-center justify-center rounded-sm bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                  title={`ดู ${file.name}`}
                >
                  <Eye size={13} />
                </a>
                {file.source === "existing" && !allowRemoveExisting ? (
                  <span className="inline-flex h-7 items-center justify-center text-slate-400">-</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    className="inline-flex h-7 items-center justify-center rounded-sm bg-[#111827] text-white hover:bg-[#7f1d1d]"
                    title={`ลบ ${file.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="px-3 py-2 text-center text-[11px] text-slate-500">
              ยังไม่มีไฟล์แนบ
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <label className="block text-[13px] font-medium leading-5 text-[#374151]">
          ไฟล์แนบ
        </label>
        {isCapex ? <span className="text-red-600">*</span> : null}
        <FileUp size={20} className="text-[#7f1d1d]" />
        <span className="text-[12px] text-slate-500">
          รองรับ {ACCEPTED_FILE_LABEL}, ไฟล์ละไม่เกิน {MAX_FILE_SIZE_MB} MB, รวมไม่เกิน {MAX_TOTAL_SIZE_MB} MB
        </span>
      </div>
      {isCapex && attachments.length === 0 ? (
        <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#7f1d1d]">
          CAPEX ต้องแนบไฟล์ประกอบก่อน Submit
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_TYPES}
        onChange={(event) => void selectFiles(event.target.files)}
        className="sr-only"
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`mt-3 flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-4 text-center transition ${
          isDragging
            ? "border-[#7f1d1d] bg-red-50 text-[#7f1d1d]"
            : "border-slate-300 bg-slate-50 text-slate-500 hover:border-[#7f1d1d] hover:bg-red-50/50"
        }`}
      >
        <FileUp size={24} />
        <p className="mt-2 text-xs font-semibold">
          ลากไฟล์จากคอมมาวางตรงนี้ หรือคลิกเพื่อเลือกไฟล์
        </p>
        <p className="mt-1 text-[11px]">
          เลือกเพิ่มได้หลายไฟล์ แล้วลบออกทีละไฟล์จากตารางด้านล่าง
        </p>
      </div>

      {error ? <p className="mt-2 text-xs font-medium text-red-600">{error}</p> : null}
      {isUploading ? (
        <p className="mt-2 text-xs font-medium text-[#7f1d1d]">กำลัง Upload ไฟล์แนบ...</p>
      ) : null}

      <input type="hidden" name="attachmentNames" value={attachmentNames} />
      <input type="hidden" name="attachmentTempIds" value={attachmentTempIds} />
      <input type="hidden" name="attachmentMeta" value={attachmentMeta} />
      <input type="hidden" name="attachmentExistingTouched" value={existingTouched ? "1" : "0"} />
      <input type="hidden" name="attachmentCount" value={attachments.length} />

      <div className="mt-3 overflow-hidden border border-slate-300">
        <div className="grid grid-cols-[42px_1fr_100px_88px_70px_70px] bg-[#181b22] text-center text-[11px] font-semibold text-white">
          <div className="border-r border-slate-300 px-2 py-2">No.</div>
          <div className="border-r border-slate-300 px-2 py-2">ชื่อไฟล์</div>
          <div className="border-r border-slate-300 px-2 py-2">ประเภท</div>
          <div className="border-r border-slate-300 px-2 py-2">ขนาด</div>
          <div className="border-r border-slate-300 px-2 py-2">ดู</div>
          <div className="px-2 py-2">ลบ</div>
        </div>
        {attachments.length > 0 ? (
          attachments.map((file, index) => (
            <div
              key={`${file.name}-${file.size}-${index}`}
              className="grid grid-cols-[42px_1fr_100px_88px_70px_70px] border-t border-slate-200 text-[11px] text-slate-600"
            >
              <div className="border-r border-slate-200 px-2 py-2 text-center">{index + 1}</div>
              <div className="truncate border-r border-slate-200 px-2 py-2" title={file.name}>
                {file.name}
              </div>
              <div className="truncate border-r border-slate-200 px-2 py-2 text-center">
                {file.type || "-"}
              </div>
              <div className="border-r border-slate-200 px-2 py-2 text-center">
                {formatFileSize(file.size)}
              </div>
              <div className="border-r border-slate-200 px-2 py-1 text-center">
                <a
                  href={getAttachmentPreviewUrl(file) ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-6 w-8 items-center justify-center rounded-sm bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                  title={`ดู ${file.name}`}
                >
                  <Eye size={13} />
                </a>
              </div>
              <div className="px-2 py-1 text-center">
                {file.source === "existing" && !allowRemoveExisting ? (
                  <span className="inline-flex h-6 w-8 items-center justify-center text-slate-400">-</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    className="inline-flex h-6 w-8 items-center justify-center rounded-sm bg-[#111827] text-white hover:bg-[#7f1d1d]"
                    title={`ลบ ${file.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="px-3 py-4 text-center text-[11px] text-slate-500">
            ยังไม่มีไฟล์แนบ
          </div>
        )}
      </div>
    </section>
  );
}

function formatFileSize(size: number) {
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function getFileExtension(fileName: string) {
  const extension = fileName.split(".").pop();
  return extension ? `.${extension}` : "";
}

function getAttachmentPreviewUrl(file: Attachment) {
  if (file.source === "existing") {
    return file.id
      ? `${withAppBasePath("/api/attachments")}/${encodeURIComponent(file.id)}`
      : null;
  }

  return file.tempId
    ? `${withAppBasePath("/api/attachments/temp")}?id=${encodeURIComponent(file.tempId)}`
    : null;
}

async function uploadTempFile(file: File): Promise<Attachment> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(withAppBasePath("/api/attachments/temp"), {
    method: "POST",
    body: formData,
  });

  const data = (await response.json()) as {
    attachment?: {
      tempId: string;
      name: string;
      type: string;
      size: number;
    };
    error?: string;
  };

  if (!response.ok || !data.attachment) {
    throw new Error(data.error || "Upload ไฟล์แนบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  }

  return {
    tempId: data.attachment.tempId,
    name: data.attachment.name,
    type: data.attachment.type || getFileExtension(data.attachment.name),
    size: data.attachment.size,
    source: "temp",
  };
}
