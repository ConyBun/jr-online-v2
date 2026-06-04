import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureJrStatusInfrastructure } from "@/lib/jr-status";

export const runtime = "nodejs";

type CmmsStatusPayload = {
  jr_req_no?: string;
  status?: number | string;
  jr_req_status_seq?: number | string;
  jr_req_status_seq_sup?: number | string;
  status_seq?: number | string;
  status_seq_sup?: number | string;
  jr_req_upd_by?: string;
  jrb_cmms_detail_causes?: string;
  jrb_cmms_solved_detail?: string;
  jrb_cmms_detail_other?: string;
  jrb_cmms_budget?: string;
};

const MAX_CMMS_TEXT_LENGTH = 10000;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CmmsStatusPayload;

    const jrNo = body.jr_req_no?.trim();
    const status = parseOptionalNumber(body.status);
    const statusSeq = parseOptionalNumber(body.jr_req_status_seq ?? body.status_seq);
    const statusSeqSup = parseOptionalNumber(body.jr_req_status_seq_sup ?? body.status_seq_sup);
    const updatedBy = sanitizeText(body.jr_req_upd_by, 50) || "CMMS";

    if (!jrNo) {
      return NextResponse.json(
        { success: false, message: "Missing jr_req_no" },
        { status: 400 },
      );
    }

    const shouldClose = status === 90 || status === 999 || statusSeq === 90 || statusSeqSup === 999;

    if (!shouldClose) {
      return NextResponse.json(
        { success: false, message: "Unsupported status. Expected status 90 or 999" },
        { status: 400 },
      );
    }

    await ensureJrStatusInfrastructure();

    const result = await prisma.$executeRaw`
      UPDATE dbo.jr_req
      SET
        jr_req_status = ${"CLOSED"},
        jr_req_status_seq = ${90},
        jr_req_status_seq_sup = ${999},
        jr_req_upd_by = ${updatedBy},
        jr_req_upd_dt = SYSDATETIME(),
        jrb_cmms_detail_causes = ${sanitizeText(body.jrb_cmms_detail_causes, MAX_CMMS_TEXT_LENGTH)},
        jrb_cmms_solved_detail = ${sanitizeText(body.jrb_cmms_solved_detail, MAX_CMMS_TEXT_LENGTH)},
        jrb_cmms_detail_other = ${sanitizeText(body.jrb_cmms_detail_other, MAX_CMMS_TEXT_LENGTH)},
        jrb_cmms_budget = ${sanitizeText(body.jrb_cmms_budget, MAX_CMMS_TEXT_LENGTH)}
      WHERE jr_req_no = ${jrNo}
        AND jr_req_status = ${"ACCEPTED"}
        AND jr_req_status_seq = ${40}
        AND jr_req_status_seq_sup = ${410}
    `;

    return NextResponse.json({
      success: true,
      updated: Number(result),
      jr_req_no: jrNo,
      jr_req_status: "CLOSED",
      jr_req_status_seq: 90,
      jr_req_status_seq_sup: 999,
    });
  } catch (error) {
    console.error("[cmms] status sync failed", error);

    return NextResponse.json(
      { success: false, message: "CMMS status sync failed" },
      { status: 500 },
    );
  }
}

function sanitizeText(value: string | undefined, maxLength: number) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  return trimmed.slice(0, maxLength);
}

function parseOptionalNumber(value: number | string | undefined) {
  if (value === undefined || value === null || value === "") return null;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
