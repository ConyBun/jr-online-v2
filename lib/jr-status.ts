import { prisma } from "@/lib/db";

export const JR_STATUS = {
  DRAFT: "DRAFT",
  SAVE_DRAFT: "SAVE_DRAFT",
  WAIT_APPROVE: "WAIT_APPROVE",
  APPROVED: "APPROVED",
  REVISE: "REVISE",
  REJECTED: "REJECTED",
  WAIT_ASSIGN: "WAIT_ASSIGN",
  WAIT_ACCEPT: "WAIT_ACCEPT",
  ACCEPTED: "ACCEPTED",
  TEC_REJECT: "TEC_REJECT",
  IN_PROGRESS: "IN_PROGRESS",
  CANCELLED: "CANCELLED",
  CLOSED: "CLOSED",
} as const;

export type JrStatusCode = (typeof JR_STATUS)[keyof typeof JR_STATUS];

const STATUS_DEFINITIONS: Record<
  JrStatusCode,
  {
    name: string;
    action: string;
    icon: string;
    color: string;
    desc: string;
    seq: number;
    seqSup: number;
  }
> = {
  DRAFT: {
    name: "ร่าง",
    action: "Draft",
    icon: "file-pen",
    color: "slate",
    desc: "สร้างเอกสาร",
    seq: 10,
    seqSup: 101,
  },
  SAVE_DRAFT: {
    name: "บันทึกร่าง",
    action: "Save Draft",
    icon: "save",
    color: "gray",
    desc: "บันทึกเอกสาร",
    seq: 10,
    seqSup: 110,
  },
  WAIT_APPROVE: {
    name: "รออนุมัติ",
    action: "Wait Approve",
    icon: "clock",
    color: "amber",
    desc: "รออนุมัติ",
    seq: 20,
    seqSup: 201,
  },
  APPROVED: {
    name: "อนุมัติแล้ว",
    action: "Approved",
    icon: "check",
    color: "emerald",
    desc: "อนุมัติแล้ว",
    seq: 20,
    seqSup: 210,
  },
  REVISE: {
    name: "ส่งกลับแก้ไข",
    action: "Revise",
    icon: "rotate-ccw",
    color: "sky",
    desc: "ส่งกลับแก้ไข",
    seq: 20,
    seqSup: 220,
  },
  REJECTED: {
    name: "ไม่อนุมัติ",
    action: "Rejected",
    icon: "x",
    color: "red",
    desc: "ไม่อนุมัติ",
    seq: 20,
    seqSup: 230,
  },
  WAIT_ASSIGN: {
    name: "รอมอบหมาย",
    action: "Wait Assign",
    icon: "users",
    color: "orange",
    desc: "รอมอบหมาย",
    seq: 30,
    seqSup: 301,
  },
  WAIT_ACCEPT: {
    name: "รอช่างตอบรับ",
    action: "Wait Accept",
    icon: "wrench",
    color: "yellow",
    desc: "รอช่างตอบรับ",
    seq: 40,
    seqSup: 401,
  },
  ACCEPTED: {
    name: "รับงานแล้ว",
    action: "Accepted",
    icon: "wrench",
    color: "teal",
    desc: "รับงานแล้ว",
    seq: 40,
    seqSup: 410,
  },
  TEC_REJECT: {
    name: "ช่างปฏิเสธงาน",
    action: "Technician Rejected",
    icon: "ban",
    color: "rose",
    desc: "ช่างปฏิเสธงาน",
    seq: 40,
    seqSup: 420,
  },
  IN_PROGRESS: {
    name: "กำลังดำเนินการ",
    action: "In Progress",
    icon: "loader",
    color: "blue",
    desc: "กำลังดำเนินการ",
    seq: 50,
    seqSup: 501,
  },
  CANCELLED: {
    name: "ยกเลิกงาน",
    action: "Cancelled",
    icon: "x-circle",
    color: "zinc",
    desc: "ยกเลิกงาน",
    seq: 80,
    seqSup: 888,
  },
  CLOSED: {
    name: "ปิดงาน",
    action: "Closed",
    icon: "archive",
    color: "purple",
    desc: "ปิดงาน",
    seq: 90,
    seqSup: 999,
  },
};

type StatusSeqRow = {
  jr_status_seq: number | null;
  jr_status_seq_sup: number | null;
};

export function getDefaultStatusSeq(code: string) {
  return STATUS_DEFINITIONS[code as JrStatusCode]?.seq ?? 0;
}

export function getDefaultStatusSeqSup(code: string) {
  return STATUS_DEFINITIONS[code as JrStatusCode]?.seqSup ?? 0;
}

export async function getJrStatusSeq(code: string) {
  const rows = await prisma.$queryRaw<StatusSeqRow[]>`
    SELECT TOP (1)
      jr_status_seq,
      jr_status_seq_sup
    FROM dbo.jr_status
    WHERE jr_status_code = ${code}
      AND jr_status_active = ${true}
  `;

  return {
    seq: rows[0]?.jr_status_seq ?? getDefaultStatusSeq(code),
    seqSup: rows[0]?.jr_status_seq_sup ?? getDefaultStatusSeqSup(code),
  };
}

export async function ensureJrStatusInfrastructure() {
  await prisma.$executeRaw`
    IF COL_LENGTH('dbo.jr_req', 'jr_req_status_seq') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_status_seq int NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jr_req_status_seq_sup') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_status_seq_sup int NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jr_req_draft_data') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jr_req_draft_data nvarchar(max) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jrb_cmms_detail_causes') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jrb_cmms_detail_causes nvarchar(max) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jrb_cmms_solved_detail') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jrb_cmms_solved_detail nvarchar(max) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jrb_cmms_detail_other') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jrb_cmms_detail_other nvarchar(max) NULL;
    END

    IF COL_LENGTH('dbo.jr_req', 'jrb_cmms_budget') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_req
      ADD jrb_cmms_budget nvarchar(max) NULL;
    END

    IF COL_LENGTH('dbo.jr_status', 'jr_status_stage_seq') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_status
      ADD jr_status_stage_seq int NULL;
    END

    IF COL_LENGTH('dbo.jr_status', 'jr_status_seq_sup') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_status
      ADD jr_status_seq_sup int NULL;
    END

    EXEC('
      CREATE OR ALTER TRIGGER dbo.trg_jr_req_auto_closed
      ON dbo.jr_req
      AFTER INSERT, UPDATE
      AS
      BEGIN
        SET NOCOUNT ON;

        UPDATE r
        SET
          jr_req_status = ''CLOSED'',
          jr_req_status_seq = 90,
          jr_req_status_seq_sup = 999,
          jr_req_upd_dt = SYSDATETIME()
        FROM dbo.jr_req r
        JOIN inserted i
          ON i.jr_req_id = r.jr_req_id
        WHERE (
            i.jr_req_status_seq_sup = 999
            OR i.jr_req_status_seq = 90
          )
          AND (
            ISNULL(r.jr_req_status, '''') <> ''CLOSED''
            OR ISNULL(r.jr_req_status_seq, -1) <> 90
            OR ISNULL(r.jr_req_status_seq_sup, -1) <> 999
          );
      END
    ');
  `;

  for (const [code, status] of Object.entries(STATUS_DEFINITIONS)) {
    await prisma.$executeRaw`
      MERGE dbo.jr_status AS target
      USING (
        SELECT
          ${code} AS jr_status_code,
          ${status.name} AS jr_status_name,
          ${status.action} AS jr_status_action,
          ${status.icon} AS jr_status_icon,
          ${status.color} AS jr_status_color,
          ${status.desc} AS jr_status_desc,
          ${status.seq} AS jr_status_seq,
          ${status.seqSup} AS jr_status_seq_sup
      ) AS source
      ON target.jr_status_code = source.jr_status_code
      WHEN MATCHED THEN
        UPDATE SET
          jr_status_name = source.jr_status_name,
          jr_status_action = source.jr_status_action,
          jr_status_icon = source.jr_status_icon,
          jr_status_color = source.jr_status_color,
          jr_status_desc = source.jr_status_desc,
          jr_status_seq = source.jr_status_seq,
          jr_status_stage_seq = source.jr_status_seq,
          jr_status_seq_sup = source.jr_status_seq_sup,
          jr_status_active = 1,
          jr_status_upd_by = ${"SYSTEM"},
          jr_status_upd_dt = SYSDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (
          jr_status_code,
          jr_status_name,
          jr_status_action,
          jr_status_icon,
          jr_status_color,
          jr_status_desc,
          jr_status_seq,
          jr_status_stage_seq,
          jr_status_seq_sup,
          jr_status_active,
          jr_status_cr_by,
          jr_status_cr_dt,
          jr_status_upd_by,
          jr_status_upd_dt
        )
        VALUES (
          source.jr_status_code,
          source.jr_status_name,
          source.jr_status_action,
          source.jr_status_icon,
          source.jr_status_color,
          source.jr_status_desc,
          source.jr_status_seq,
          source.jr_status_seq,
          source.jr_status_seq_sup,
          1,
          ${"SYSTEM"},
          SYSDATETIME(),
          ${"SYSTEM"},
          SYSDATETIME()
        );
    `;
  }

  await prisma.$executeRaw`
    UPDATE dbo.jr_req
    SET jr_req_status = ${JR_STATUS.WAIT_ACCEPT}
    WHERE jr_req_status = ${"ASSIGNED"};

    UPDATE dbo.jr_req
    SET jr_req_status = ${JR_STATUS.WAIT_ASSIGN}
    WHERE jr_req_status = ${JR_STATUS.TEC_REJECT};

    UPDATE dbo.jr_req
    SET jr_req_status = ${JR_STATUS.CLOSED},
        jr_req_status_seq = ${90},
        jr_req_status_seq_sup = ${999}
    WHERE (
        jr_req_status_seq_sup = ${999}
        OR jr_req_status_seq = ${90}
      )
      AND (
        ISNULL(jr_req_status, '') <> ${JR_STATUS.CLOSED}
        OR ISNULL(jr_req_status_seq, -1) <> ${90}
        OR ISNULL(jr_req_status_seq_sup, -1) <> ${999}
      );

    UPDATE r
    SET
      jr_req_status_seq = s.jr_status_seq,
      jr_req_status_seq_sup = s.jr_status_seq_sup
    FROM dbo.jr_req r
    JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE
      r.jr_req_status_seq IS NULL
      OR r.jr_req_status_seq_sup IS NULL
      OR r.jr_req_status_seq <> s.jr_status_seq
      OR r.jr_req_status_seq_sup <> s.jr_status_seq_sup;
  `;
}
