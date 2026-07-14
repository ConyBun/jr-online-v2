import { cookies } from "next/headers";
import { readFile } from "fs/promises";
import { readTempAttachment, removeTempAttachment, saveTempAttachment } from "@/lib/attachments";
import { isAdminUser } from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getUser();

  if (!user) {
    return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return Response.json({ success: false, message: "File not found" }, { status: 400 });
  }

  try {
    const meta = await saveTempAttachment(file, user.id);

    return Response.json({
      success: true,
      attachment: {
        tempId: meta.tempId,
        name: meta.originalName,
        type: meta.mimeType,
        size: meta.fileSize,
      },
    });
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : "";
    const message = getUploadErrorMessage(errorCode);

    return Response.json({ success: false, error: message }, { status: 400 });
  }
}

export async function GET(request: Request) {
  const user = await getUser();

  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const tempId = searchParams.get("id")?.trim();

  if (!tempId) {
    return new Response("Missing id", { status: 400 });
  }

  const meta = await readTempAttachment(tempId).catch(() => null);

  if (!meta) {
    return new Response("Attachment not found", { status: 404 });
  }

  if (meta.uploadedBy !== user.id && !(await isAdminUser(user))) {
    return new Response("Forbidden", { status: 403 });
  }

  const bytes = await readFile(meta.tempPath);
  const dispositionType = searchParams.get("download") === "1" ? "attachment" : "inline";
  const safeName = encodeURIComponent(meta.originalName);

  return new Response(bytes, {
    headers: {
      "Content-Type": meta.mimeType || "application/octet-stream",
      "Content-Length": bytes.byteLength.toString(),
      "Content-Disposition": `${dispositionType}; filename*=UTF-8''${safeName}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(request: Request) {
  const user = await getUser();

  if (!user) {
    return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const tempId = searchParams.get("id")?.trim();

  if (!tempId) {
    return Response.json({ success: false, message: "Missing id" }, { status: 400 });
  }

  const meta = await readTempAttachment(tempId).catch(() => null);

  if (!meta) {
    return Response.json({ success: false, message: "Attachment not found" }, { status: 404 });
  }

  if (meta.uploadedBy !== user.id && !(await isAdminUser(user))) {
    return Response.json({ success: false, message: "Forbidden" }, { status: 403 });
  }

  await removeTempAttachment(tempId);

  return Response.json({ success: true });
}

async function getUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) return null;

  return await verifySessionToken(token);
}

function getUploadErrorMessage(errorCode: string) {
  if (errorCode === "EMPTY_FILE") return "ไฟล์ว่างเปล่า ไม่สามารถอัปโหลดได้";
  if (errorCode === "FILE_TOO_LARGE") return "ไฟล์มีขนาดเกิน 100 MB";
  if (errorCode === "FILE_TYPE_NOT_ALLOWED") return "รองรับเฉพาะไฟล์ PDF, JPG, PNG, Word, Excel, PowerPoint และ Video";
  if (errorCode === "FILE_TYPE_MISMATCH") return "นามสกุลและประเภทไฟล์ไม่ตรงกัน";
  if (errorCode === "INVALID_FILE_SIGNATURE") return "เนื้อหาไฟล์ไม่ตรงกับประเภทไฟล์";

  return "อัปโหลดไฟล์ไม่สำเร็จ";
}
