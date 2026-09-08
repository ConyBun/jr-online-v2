import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import PrintButton from "@/components/print-button";
import DocumentHistoryDialog from "@/components/document-history-dialog";
import SubmitConfirmButton from "@/components/submit-confirm-button";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getJrDraft } from "@/lib/jr-draft";
import { getJrAssignments } from "@/lib/jr-assignment";
import { getTodayJrNoPreview } from "@/lib/jr-number";
import { getUserRoleAccess, hasDispatcherRoleCode, hasTechnicianRoleCode, normalizeRole } from "@/lib/roles";
import { verifySessionToken, type SessionUser } from "@/lib/session";
import {
  ArrowLeftCircle,
  Download,
  Edit3,
  Eye,
  Mail,
  Paperclip,
  RotateCcw,
  Send,
  Wrench,
} from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";
import FormSpeechTextarea from "@/components/form-speech-textarea";

type PreviewJrPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type JrPreviewRow = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_need_dt: string | null;
  jr_req_emp_no: string | null;
  jr_req_emp_display: string | null;
  jr_req_emp_name: string | null;
  jr_req_dept: string | null;
  jr_req_cc: string | null;
  jr_req_cc_name: string | null;
  jr_req_mc_code: string | null;
  jr_req_mc_name: string | null;
  jr_req_cost_type: string | null;
  jr_req_work_type: string | null;
  jr_req_rank: string | null;
  jr_req_budget_no: string | null;
  jr_req_ac_code: string | null;
  jr_req_ac_name: string | null;
  jr_req_detail: string | null;
  jr_req_op_status: string | null;
  jrb_cmms_detail_causes: string | null;
  jrb_cmms_solved_detail: string | null;
  jrb_cmms_detail_other: string | null;
  jrb_cmms_budget: string | null;
  jr_req_cr_by: string | null;
  jr_req_cr_dt: string | null;
  jr_req_upd_by: string | null;
  jr_req_upd_dt: string | null;
  jr_req_upd_name: string | null;
  jr_req_status: string | null;
  jr_status_name: string | null;
};

type JrAttachmentRow = {
  jr_attach_id: string;
  jr_attach_org_name: string;
  jr_attach_type: string | null;
  jr_attach_size: string;
};

type JrApproverRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
  jr_appr_name: string | null;
  jr_appr_status: string | null;
  jr_appr_dt: string | null;
  jr_appr_remark: string | null;
};

type JrTechnicianStampRow = {
  jr_asg_unit: string | null;
  jr_asg_emp_no: string | null;
  jr_asg_emp_name: string | null;
  jr_asg_status: string | null;
  jr_asg_accept_dt: string | null;
};

type JrHistoryLogRow = {
  jr_log_action: string | null;
  jr_log_from: string | null;
  jr_log_to: string | null;
  jr_log_by: string | null;
  actor_name: string | null;
  jr_log_dt: string | null;
  jr_log_remark: string | null;
};

type CurrentApprovalRow = {
  jr_appr_seq: number;
  jr_appr_emp_no: string | null;
};

const rankingLabels: Record<string, string> = {
  B1: "ภายในวันที่รับ",
  B2: "ภายใน 2 วัน",
  P1: "ภายใน 15 วัน",
  P2: "ภายใน 30 วัน",
  P3: "ภายใน 90 วัน",
  E1: "ภายใน 120 วัน",
  E2: "ภายใน 180 วัน",
};

export default async function PreviewJrPage({ searchParams }: PreviewJrPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  const params = (await searchParams) ?? {};

  if (!token) redirect(`/login?next=${encodeURIComponent(getPreviewNextPath(params))}`);

  const user = await verifySessionToken(token);
  const roleAccess = await getUserRoleAccess(user);
  const isAdmin = roleAccess.isAdmin;
  const draftId = getValue(params.draftId);
  const jrId = getValue(params.jrId);
  const intent = getApprovalIntent(getValue(params.intent));
  const returnTarget = getPreviewReturnTarget(
    getValue(params.from),
    getValue(params.returnTo),
  );
  const reminded = getValue(params.reminded) === "1";
  const approvalError = getValue(params.approvalError);
  const draft = draftId ? await getJrDraft(draftId, user) : null;
  const submitted = jrId ? await getSubmittedJr(jrId, user, isAdmin) : null;
  const currentApproval = jrId ? await getCurrentApproval(jrId) : null;
  const draftData = draft?.data;
  const draftCostCenterName =
    !submitted && draftData?.requesterCostCenter
      ? await getCostCenterName(draftData.requesterCostCenter)
      : "";
  const data = submitted
    ? submitted.data
    : {
        mode: "draft",
        jrNo: draftData?.jrNo || getTodayJrNoPreview(),
        requesterId: draftData?.requesterId || "",
        requesterName: draftData?.requesterName || "",
        requesterDepartment: draftData?.requesterDepartment || "",
        requesterCostCenter: draftData?.requesterCostCenter || "",
        requesterCostCenterName: draftCostCenterName,
        machineCode: draftData?.machineCode || "",
        machineName: draftData?.machineName || "",
        problemCode: draftData?.problemCode || "",
        problemDetail: draftData?.problemDetail || "",
        requestDate: draftData?.requestDate || "",
        accountingCostType: draftData?.accountingCostType || "",
        budgetNo: draftData?.budgetNo || "",
        costElement: draftData?.costElement || "",
        costElementName: draftData?.costElementName || "",
        workType: draftData?.workType || "",
        attachmentNames: draftData?.attachmentNames || "",
        approvers: draftData?.approvers || "",
        ranking: draftData?.ranking || "",
        workDetail: draftData?.workDetail || "",
        operationStatus: draftData?.operationStatus || "",
        cmmsDetailCauses: "",
        cmmsSolvedDetail: "",
        cmmsDetailOther: "",
        cmmsBudget: "",
        status: "DRAFT",
        statusName: "Draft",
        creatorId: user.id,
        updaterId: user.id,
        preparedBy: formatPersonDisplay(user.name, user.username),
        preparedAt: "",
        attachments: [],
        approverRows: [],
        technicianRows: [],
        cmmsClosedBy: "",
        cmmsClosedAt: "",
        historyLogs: [],
      };

  if ((draftId && !draft) || (jrId && !submitted)) {
    redirect("/my-jr");
  }

  const approverList = data.approvers
    .split(",")
    .map((approver) => approver.trim())
    .filter(Boolean);
  const canApprove =
    Boolean(jrId) &&
    data.statusName !== "Draft" &&
    Boolean(currentApproval) &&
    (currentApproval?.jr_appr_emp_no === user.id || isAdmin);
  const canRequesterManageApproval =
    Boolean(jrId) &&
    submitted?.data.status === "WAIT_APPROVE" &&
    (canCurrentUserManageSubmittedJr(
      user,
      submitted.data.requesterId,
      submitted.data.creatorId,
      submitted.data.updaterId,
    ) || isAdmin);
  const roleNavigation =
    submitted && ["my-jr", "main"].includes(getValue(params.from))
      ? await getMyJrRoleNavigation({
          jrId,
          status: submitted.data.status,
          user,
          isAdmin,
          canDispatch: isAdmin || hasDispatcherRoleCode(roleAccess.roleCodes),
          canTechnician: hasTechnicianRoleCode(roleAccess.roleCodes),
          showAllAssignments: getValue(params.from) === "main",
        })
      : null;

  return (
    <main className="min-h-screen bg-[#0f1115] px-10 py-8 text-[#111827] print:bg-white print:px-0 print:py-0">
      <div className="no-print mx-auto mb-5 flex max-w-5xl items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-red-300">
            JR Online
          </p>
          <h1 className="text-2xl font-semibold text-white">
            {submitted ? "View JR Document" : "Preview Draft JR"}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {submitted ? (
            <DocumentHistoryDialog
              createdBy={data.preparedBy}
              createdAt={data.preparedAt}
              approvers={data.approverRows}
              logs={data.historyLogs}
            />
          ) : null}
          <PrintButton />
        </div>
      </div>

      {reminded ? (
        <div className="no-print mx-auto mb-5 max-w-5xl rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
          ส่งเมลย้ำผู้อนุมัติเรียบร้อยแล้ว และ token approval เก่าของรอบนี้ถูกยกเลิกแล้ว
        </div>
      ) : null}

      {approvalError === "remark" ? (
        <div className="no-print mx-auto mb-5 max-w-5xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          กรุณากรอกเหตุผลก่อนกด Revise หรือ Reject
        </div>
      ) : null}

      <div className="mx-auto grid max-w-[1111px] gap-2 lg:grid-cols-[210px_minmax(0,880px)] print:block">
        <JrSideActions
          jrId={jrId}
          canRequesterManageApproval={canRequesterManageApproval}
          returnHref={returnTarget.href}
          returnLabel={returnTarget.label}
          assignmentHref={roleNavigation?.assignmentHref}
          technicianHref={roleNavigation?.technicianHref}
        />

      <section className="jr-print-page relative isolate mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-300 bg-white px-8 py-7 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:px-0 print:py-0 print:shadow-none">
        <DocumentWatermark status={data.status} />

        <div className="print-compact-header relative z-10 mb-5 grid grid-cols-[1fr_auto_1fr] items-center gap-5 border-b-2 border-[#111827] pb-4">
          <div className="flex items-center">
            <Image
              src={withAppBasePath("/logo_scg.png")}
              alt="SCG Decor"
              width={170}
              height={60}
              className="h-auto w-[170px] object-contain print:w-[120px]"
              priority
            />
          </div>
          <h2 className="print-compact-title text-3xl font-bold text-[#111827]">
            {submitted ? "JR Document" : "Preview JR"}
          </h2>
          <div className="text-right text-sm">
            <div className="font-semibold text-slate-500">JR NO.</div>
            <div className="print-compact-jr-no text-xl font-bold text-[#7f1d1d]">{data.jrNo}</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">
              {data.statusName}
            </div>
          </div>
        </div>

        <div className="print-compact-body relative z-10 grid grid-cols-[1fr_300px] gap-6 print:grid-cols-[1fr_230px]">
          <div className="print-compact-list space-y-3 text-[15px] leading-tight">
            <PreviewLine
              label="ชื่อผู้แจ้งงาน"
              value={`${formatPersonDisplay(data.requesterName, data.requesterId)}`.trim()}
            />
            <PreviewLine label="รหัสเครื่องจักร" value={data.machineCode} />
            <PreviewLine label="ชื่อเครื่องจักร" value={data.machineName} />
            <PreviewLine label="รหัสปัญหา" value={data.problemCode} />
            <PreviewLine label="รายละเอียดปัญหา" value={data.problemDetail} />
            <PreviewLine label="แผนก/หน่วยงาน" value={data.requesterDepartment} />
            <PreviewLine label="วันที่ผู้ขอต้องการ" value={data.requestDate} />
            <PreviewLine label="ประเภทค่าใช้จ่าย" value={data.accountingCostType} />
            <PreviewLine
              label="Cost Center"
              value={data.requesterCostCenter}
              note={data.requesterCostCenterName}
            />
            <PreviewLine label="เลขที่งบประมาณ" value={data.budgetNo} />
            <PreviewLine
              label="Cost Element"
              value={data.costElement}
              note={data.costElementName}
            />
            <PreviewLine label="หน่วยงานผู้รับผิดชอบ" value={data.workType} />
            <AttachmentPreview
              attachmentNames={data.attachmentNames}
              attachments={data.attachments}
            />
            <PreviewLine
              label="Ranking"
              value={data.ranking}
              note={rankingLabels[data.ranking]}
            />
            <PreviewLine label="รายละเอียดงาน" value={data.workDetail} multiline />
            <div className="pt-4">
              <PreviewLine label="Operation status" value={data.operationStatus} />
            </div>
            {data.approverRows.length === 0 ? (
              <ApproverPreview approvers={approverList} />
            ) : null}
          </div>

          <aside className="print-compact-aside space-y-4 rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm leading-relaxed text-slate-600 print:bg-white">
            <CurrentStatusCard
              status={data.status}
              statusName={data.statusName}
              requester={data.preparedBy}
              approvers={data.approverRows}
              technicians={data.technicianRows}
              closedBy={data.cmmsClosedBy}
            />
            <ApprovalTimeline approvers={data.approverRows} />
          </aside>
        </div>

        <div className="relative z-10 mt-6 space-y-4">
          <TechnicianTimeline
            status={data.status}
            closedBy={data.cmmsClosedBy}
            closedAt={data.cmmsClosedAt}
          />
          <CmmsCloseDetail
            status={data.status}
            causes={data.cmmsDetailCauses}
            solvedDetail={data.cmmsSolvedDetail}
            other={data.cmmsDetailOther}
            budget={data.cmmsBudget}
          />
        </div>

        <div className="print-compact-signatures relative z-10 mt-7 grid grid-cols-3 gap-4 border-t border-slate-300 pt-5 text-center text-xs text-slate-500">
          <SignatureBox title="Requester" value={data.preparedBy} time={data.preparedAt} />
          <SignatureBox title="Approved" value={formatApprovedBy(data.approverRows)} time={formatApprovedAt(data.approverRows)} />
          <SignatureBox title="Received" value={formatReceivedBy(data.technicianRows)} time={formatReceivedAt(data.technicianRows)} />
        </div>
      </section>
      </div>

      <div className="no-print mx-auto mt-5 flex max-w-5xl justify-end gap-4">
        {canApprove ? (
          <ApprovalActions
            jrId={jrId}
            approverSeq={currentApproval?.jr_appr_seq ?? 1}
            approverName={approverList[(currentApproval?.jr_appr_seq ?? 1) - 1] ?? ""}
            intent={intent}
          />
        ) : null}
        {draftId ? (
          <Link
            href={`/create-jr?draftId=${encodeURIComponent(draftId)}`}
            className="flex h-11 w-40 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-sm font-semibold text-white shadow-md hover:bg-[#991b1b]"
          >
            <Edit3 size={18} />
            Edit Draft
          </Link>
        ) : null}
      </div>
    </main>
  );
}

async function getCurrentApproval(jrId: string) {
  const rows = await prisma.$queryRaw<CurrentApprovalRow[]>`
    SELECT TOP (1)
      jr_appr_seq,
      jr_appr_emp_no
    FROM dbo.jr_appr ap
    JOIN dbo.jr_req r
      ON r.jr_req_id = ap.jr_appr_req_id
    WHERE ap.jr_appr_req_id = ${jrId}
      AND ap.jr_appr_status = ${"WAIT"}
      AND r.jr_req_status = ${"WAIT_APPROVE"}
    ORDER BY jr_appr_seq ASC
  `;

  return rows[0] ?? null;
}

async function getSubmittedJr(jrId: string, user: SessionUser, isAdmin: boolean) {
  const identityValues = await getPreviewIdentityValues(user);
  const normalizedIdentityValues = getNormalizedIdentityValues(identityValues);
  const centerJrNoPrefixes = await getCenterJrNoPrefixes(user, isAdmin);
  const hasCenterPlantAccess = centerJrNoPrefixes.length > 0;
  const centerPrefixFilterValues = hasCenterPlantAccess
    ? centerJrNoPrefixes
    : ["__no_center_prefix__"];

  const rows = await prisma.$queryRaw<JrPreviewRow[]>`
    SELECT TOP (1)
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_need_dt, 23) AS jr_req_need_dt,
      r.jr_req_emp_no,
      COALESCE(requester.emp_scg_emp_id, r.jr_req_emp_no) AS jr_req_emp_display,
      r.jr_req_emp_name,
      r.jr_req_dept,
      r.jr_req_cc,
      cc.cc_desc_eng AS jr_req_cc_name,
      r.jr_req_mc_code,
      mc.tmm_mc_name AS jr_req_mc_name,
      r.jr_req_cost_type,
      r.jr_req_work_type,
      r.jr_req_rank,
      r.jr_req_budget_no,
      r.jr_req_ac_code,
      r.jr_req_ac_name,
      r.jr_req_detail,
      r.jr_req_op_status,
      r.jrb_cmms_detail_causes,
      r.jrb_cmms_solved_detail,
      r.jrb_cmms_detail_other,
      r.jrb_cmms_budget,
      r.jr_req_cr_by,
      CONVERT(varchar(16), r.jr_req_cr_dt, 120) AS jr_req_cr_dt,
      r.jr_req_upd_by,
      CONVERT(varchar(16), r.jr_req_upd_dt, 120) AS jr_req_upd_dt,
      NULLIF(LTRIM(RTRIM(CONCAT(
        COALESCE(updater.emp_th_firstname, updater.emp_en_firstname, ''),
        ' ',
        COALESCE(updater.emp_th_lastname, updater.emp_en_lastname, '')
      ))), '') AS jr_req_upd_name,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    LEFT JOIN dbo.emp_mstr requester
      ON requester.emp_person_num = r.jr_req_emp_no
      OR requester.emp_user_id = r.jr_req_emp_no
      OR requester.emp_scg_emp_id = r.jr_req_emp_no
    LEFT JOIN dbo.emp_mstr updater
      ON updater.emp_person_num = r.jr_req_upd_by
      OR updater.emp_user_id = r.jr_req_upd_by
      OR updater.emp_scg_emp_id = r.jr_req_upd_by
    OUTER APPLY (
      SELECT TOP (1)
        cc.cc_desc_eng
      FROM dbo.cc_mstr cc
      WHERE LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc))
        OR REPLACE(LTRIM(RTRIM(cc.cc_ctr)), '-', '') = REPLACE(LTRIM(RTRIM(r.jr_req_cc)), '-', '')
      ORDER BY
        CASE WHEN LTRIM(RTRIM(cc.cc_ctr)) = LTRIM(RTRIM(r.jr_req_cc)) THEN 0 ELSE 1 END,
        cc.cc_ctr ASC
    ) cc
    OUTER APPLY (
      SELECT TOP (1)
        mc.tmm_mc_name
      FROM dbo.tmm_mc_mstr mc
      WHERE LTRIM(RTRIM(mc.tmm_mc_code)) = LTRIM(RTRIM(r.jr_req_mc_code))
      ORDER BY mc.tmm_mc_code ASC
    ) mc
    WHERE r.jr_req_id = ${jrId}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (
        ${isAdmin ? 1 : 0} = 1
        OR r.jr_req_cr_by IN (${Prisma.join(identityValues)})
        OR r.jr_req_emp_no IN (${Prisma.join(identityValues)})
        OR EXISTS (
          SELECT 1
          FROM dbo.jr_appr ap
          WHERE ap.jr_appr_req_id = r.jr_req_id
            AND ap.jr_appr_emp_no IN (${Prisma.join(identityValues)})
        )
        OR EXISTS (
          SELECT 1
          FROM dbo.jr_assign a
          WHERE a.jr_asg_req_id = r.jr_req_id
            AND a.jr_asg_emp_no IN (${Prisma.join(identityValues)})
        )
        OR EXISTS (
          SELECT 1
          FROM dbo.jr_assign_team t
          WHERE t.jr_team_req_id = r.jr_req_id
            AND t.jr_team_emp_no IN (${Prisma.join(identityValues)})
            AND t.jr_team_status = ${"ACTIVE"}
        )
        OR EXISTS (
          SELECT 1
          FROM STRING_SPLIT(COALESCE(r.jr_req_whoCanRead, ''), ',') reader
          WHERE UPPER(LTRIM(RTRIM(reader.value))) IN (${Prisma.join(normalizedIdentityValues)})
        )
        OR (
          ${hasCenterPlantAccess ? 1 : 0} = 1
          AND LEFT(r.jr_req_no, CHARINDEX('-', r.jr_req_no + '-') - 1) IN (${Prisma.join(centerPrefixFilterValues)})
        )
      )
  `;
  const jr = rows[0];

  if (!jr) return null;

  const costCenterName = jr.jr_req_cc_name || await getCostCenterName(jr.jr_req_cc);
  const machineName = jr.jr_req_mc_name || await getMachineName(jr.jr_req_mc_code);
  const parsedWorkDetail = parseStoredWorkDetail(jr.jr_req_detail || "");

  const [attachments, approvers, technicians, historyLogs] = await Promise.all([
    prisma.$queryRaw<JrAttachmentRow[]>`
      SELECT
        CONVERT(varchar(30), jr_attach_id) AS jr_attach_id,
        jr_attach_org_name,
        jr_attach_type,
        CONVERT(varchar(30), jr_attach_size) AS jr_attach_size
      FROM dbo.jr_attach
      WHERE jr_attach_req_id = ${jrId}
      ORDER BY jr_attach_id ASC
    `,
    prisma.$queryRaw<JrApproverRow[]>`
      SELECT
        jr_appr_seq,
        jr_appr_emp_no,
        jr_appr_name,
        jr_appr_status,
        CONVERT(varchar(16), jr_appr_dt, 120) AS jr_appr_dt,
        jr_appr_remark
      FROM dbo.jr_appr
      WHERE jr_appr_req_id = ${jrId}
      ORDER BY jr_appr_seq ASC
    `,
    prisma.$queryRaw<JrTechnicianStampRow[]>`
      SELECT
        jr_asg_unit,
        jr_asg_emp_no,
        jr_asg_emp_name,
        jr_asg_status,
        CONVERT(varchar(16), jr_asg_accept_dt, 120) AS jr_asg_accept_dt
      FROM dbo.jr_assign
      WHERE jr_asg_req_id = ${jrId}
      ORDER BY jr_asg_unit ASC, jr_asg_id ASC
    `,
    prisma.$queryRaw<JrHistoryLogRow[]>`
      SELECT
        l.jr_log_action,
        l.jr_log_from,
        l.jr_log_to,
        l.jr_log_by,
        LTRIM(RTRIM(CONCAT(
          COALESCE(actor.emp_th_firstname, actor.emp_en_firstname, ''),
          ' ',
          COALESCE(actor.emp_th_lastname, actor.emp_en_lastname, '')
        ))) AS actor_name,
        CONVERT(varchar(16), l.jr_log_dt, 120) AS jr_log_dt,
        l.jr_log_remark
      FROM dbo.jr_log l
      LEFT JOIN dbo.emp_mstr actor
        ON actor.emp_person_num = l.jr_log_by
        OR actor.emp_user_id = l.jr_log_by
        OR actor.emp_scg_emp_id = l.jr_log_by
      WHERE l.jr_log_req_id = ${jrId}
      ORDER BY l.jr_log_dt ASC
    `,
  ]);

  return {
    data: {
      mode: "submitted",
      jrNo: jr.jr_req_no,
      requesterId: jr.jr_req_emp_display || jr.jr_req_emp_no || "",
      requesterName: jr.jr_req_emp_name || "",
      requesterDepartment: jr.jr_req_dept || "",
      requesterCostCenter: jr.jr_req_cc || "",
      requesterCostCenterName: costCenterName,
      machineCode: jr.jr_req_mc_code || "",
      machineName,
      problemCode: parsedWorkDetail.problemCode,
      problemDetail: parsedWorkDetail.problemDetail,
      requestDate: jr.jr_req_need_dt || "",
      accountingCostType: jr.jr_req_cost_type || "",
      budgetNo: jr.jr_req_budget_no || "",
      costElement: jr.jr_req_ac_code || "",
      costElementName: jr.jr_req_ac_name || "",
      workType: jr.jr_req_work_type || "",
      attachmentNames: attachments
        .map((attachment) => attachment.jr_attach_org_name)
        .join(", "),
      attachments,
      approvers: approvers
        .map((approver) =>
          `${formatPersonDisplay(approver.jr_appr_name, approver.jr_appr_emp_no)}`.trim(),
        )
        .filter(Boolean)
        .join(", "),
      ranking: jr.jr_req_rank || "",
      workDetail: parsedWorkDetail.workDetail,
      operationStatus: jr.jr_req_op_status || "",
      cmmsDetailCauses: jr.jrb_cmms_detail_causes || "",
      cmmsSolvedDetail: jr.jrb_cmms_solved_detail || "",
      cmmsDetailOther: jr.jrb_cmms_detail_other || "",
      cmmsBudget: jr.jrb_cmms_budget || "",
      status: jr.jr_req_status || "",
      statusName: jr.jr_status_name || jr.jr_req_status || "",
      creatorId: jr.jr_req_cr_by || "",
      updaterId: jr.jr_req_upd_by || "",
      preparedBy: `${formatPersonDisplay(jr.jr_req_emp_name, jr.jr_req_emp_display || jr.jr_req_emp_no)}`.trim(),
      preparedAt: jr.jr_req_cr_dt || "",
      approverRows: approvers,
      technicianRows: technicians,
      cmmsClosedBy:
        jr.jr_req_status === "CLOSED"
          ? `${jr.jr_req_upd_by || "-"} ${jr.jr_req_upd_name || ""}`.trim()
          : "",
      cmmsClosedAt: jr.jr_req_status === "CLOSED" ? jr.jr_req_upd_dt || "" : "",
      historyLogs,
    },
  };
}

async function getMachineName(machineCode: string | null | undefined) {
  const code = machineCode?.trim();

  if (!code) {
    return "";
  }

  const rows = await prisma.$queryRaw<Array<{ tmm_mc_name: string | null }>>`
    SELECT TOP (1)
      tmm_mc_name
    FROM dbo.tmm_mc_mstr
    WHERE LTRIM(RTRIM(tmm_mc_code)) = ${code}
    ORDER BY tmm_mc_code ASC
  `;

  return rows[0]?.tmm_mc_name ?? "";
}

async function getCostCenterName(costCenter: string | null | undefined) {
  const costCenterCode = costCenter?.trim();

  if (!costCenterCode) {
    return "";
  }

  const rows = await prisma.$queryRaw<Array<{ cc_desc_eng: string | null }>>`
    SELECT TOP (1)
      cc_desc_eng
    FROM dbo.cc_mstr
    WHERE LTRIM(RTRIM(cc_ctr)) = ${costCenterCode}
      OR REPLACE(LTRIM(RTRIM(cc_ctr)), '-', '') = REPLACE(${costCenterCode}, '-', '')
    ORDER BY
      CASE WHEN LTRIM(RTRIM(cc_ctr)) = ${costCenterCode} THEN 0 ELSE 1 END,
      cc_ctr ASC
  `;

  return rows[0]?.cc_desc_eng ?? "";
}

function parseStoredWorkDetail(value: string) {
  const lines = value.split(/\r?\n/);
  const firstLine = lines[0]?.trim() ?? "";
  const problemPrefix = "\u0e1b\u0e31\u0e0d\u0e2b\u0e32:";
  const isProblemLine =
    firstLine.startsWith(problemPrefix) ||
    firstLine.toLowerCase().startsWith("problem:");

  if (!isProblemLine) {
    return {
      problemCode: "",
      problemDetail: "",
      workDetail: value,
    };
  }

  const problemText = firstLine
    .replace(problemPrefix, "")
    .replace(/^problem:/i, "")
    .trim();
  const [problemCode = "", ...detailParts] = problemText.split(/\s+-\s+/);

  return {
    problemCode: problemCode.trim(),
    problemDetail: detailParts.join(" - ").trim(),
    workDetail: lines.slice(1).join("\n").trim(),
  };
}

function ApprovalActions({
  jrId,
  approverSeq,
  approverName,
  intent,
}: {
  jrId: string;
  approverSeq: number;
  approverName: string;
  intent: "approve" | "revise" | "reject" | "";
}) {
  const intentMessage = getIntentMessage(intent);

  return (
    <form
      action={withAppBasePath("/api/jr-approvals")}
      method="post"
      className="mr-auto w-full max-w-5xl rounded-xl border border-slate-300 bg-white shadow-2xl has-[:invalid]:border-red-500 has-[:invalid]:ring-4 has-[:invalid]:ring-red-200"
    >
      <input type="hidden" name="jrId" value={jrId} />
      <input type="hidden" name="returnTo" value="/approval-jr" />
      <div className="grid gap-0 lg:grid-cols-[220px_1fr_310px]">
        <div className="border-b border-slate-200 bg-[#181b22] px-5 py-4 text-white lg:border-b-0 lg:border-r lg:border-slate-700">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-red-300">
            Approval
          </div>
          <div className="mt-2 text-2xl font-bold">
            Step {approverSeq}
          </div>
          <div className="mt-1 truncate text-xs text-slate-400">
            {approverName || "Current approver"}
          </div>
          {intentMessage ? (
            <div className="mt-3 rounded-md bg-white/10 px-3 py-2 text-xs font-semibold text-white">
              {intentMessage}
            </div>
          ) : null}
        </div>

        <div className="px-5 py-4">
          <label className="block text-sm font-bold text-[#111827]">
            ความคิดเห็น
            <span className="ml-2 text-xs font-semibold text-slate-500">
              (Approve ไม่บังคับ, Revise/Reject บังคับ)
            </span>
          </label>
          <FormSpeechTextarea
            name="remark"
            rows={3}
            required
            className="w-full resize-none rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none invalid:border-red-600 invalid:ring-4 invalid:ring-red-100 focus:border-[#7f1d1d] focus:bg-white"
            placeholder="Approve ใส่หรือไม่ใส่ก็ได้, Revise/Reject กรุณาระบุเหตุผล"
          />
        </div>

        <div className="flex flex-col justify-center gap-2 border-t border-slate-200 px-5 py-4 lg:border-l lg:border-t-0">
          <button
            name="action"
            value="APPROVED"
            formNoValidate
            className={[
              "h-10 rounded-md px-4 text-sm font-bold text-white shadow-sm hover:bg-green-700",
              intent === "approve"
                ? "bg-green-600 ring-4 ring-green-200"
                : "bg-green-600",
            ].join(" ")}
          >
            Approve
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              name="action"
              value="REVISE"
              className={[
                "h-10 rounded-md px-4 text-sm font-bold text-white shadow-sm hover:bg-amber-600",
                intent === "revise"
                  ? "bg-amber-500 ring-4 ring-amber-200"
                  : "bg-amber-500",
              ].join(" ")}
            >
              Revise
            </button>
            <button
              name="action"
              value="REJECTED"
              className={[
                "h-10 rounded-md px-4 text-sm font-bold text-white shadow-sm hover:bg-[#991b1b]",
                intent === "reject"
                  ? "bg-[#7f1d1d] ring-4 ring-red-200"
                  : "bg-[#7f1d1d]",
              ].join(" ")}
            >
              Reject
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function JrSideActions({
  jrId,
  canRequesterManageApproval,
  returnHref,
  returnLabel,
  assignmentHref,
  technicianHref,
}: {
  jrId: string;
  canRequesterManageApproval: boolean;
  returnHref: string;
  returnLabel: string;
  assignmentHref?: string;
  technicianHref?: string;
}) {
  return (
    <div className="no-print h-fit rounded-2xl border border-white/10 bg-[#171a22] p-4 text-white shadow-2xl lg:sticky lg:top-8">
      <div className="mb-3">
        <div className="text-[11px] font-black uppercase tracking-[0.22em] text-red-300">
          Actions
        </div>
        <div className="mt-1 text-sm font-semibold text-slate-300">
          จัดการเอกสาร
        </div>
      </div>
      <div className="space-y-2">
        {canRequesterManageApproval ? (
          <>
            <form action={withAppBasePath("/api/jr-requests/remind-approval")} method="post">
              <input type="hidden" name="jrId" value={jrId} />
              <SubmitConfirmButton
                title="ยืนยันการส่งเมลย้ำ"
                message="ต้องการส่งเมลย้ำไปหาผู้อนุมัติปัจจุบันใช่หรือไม่? ระบบจะยกเลิก token ลิงก์เก่าและออก token ใหม่ให้ในเมลฉบับนี้"
                confirmLabel="ส่งเมลย้ำ"
                icon={<Mail size={16} />}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white shadow-md hover:bg-[#991b1b]"
              >
                Reminder
              </SubmitConfirmButton>
            </form>

            <form action={withAppBasePath("/api/jr-requests/recall")} method="post">
              <input type="hidden" name="jrId" value={jrId} />
              <SubmitConfirmButton
                title="ยืนยันการดึง JR กลับ"
                message="ต้องการดึง JR กลับมาแก้ไขใช่หรือไม่? เอกสารจะกลับเป็นสถานะ Revise, token ลิงก์ approval เก่าจะใช้งานไม่ได้ และระบบจะแจ้งเมลผู้เกี่ยวข้อง"
                confirmLabel="ดึงกลับ"
                icon={<RotateCcw size={16} />}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#111827] px-3 text-xs font-bold text-white shadow-md hover:bg-black"
              >
                ดึงกลับมาแก้ไข
              </SubmitConfirmButton>
            </form>
          </>
        ) : null}

        {assignmentHref ? (
          <Link
            href={assignmentHref}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white shadow-md hover:bg-[#991b1b]"
          >
            <Send size={16} />
            ไปหน้าจ่ายงาน
          </Link>
        ) : null}

        {technicianHref ? (
          <Link
            href={technicianHref}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-slate-700 px-3 text-xs font-bold text-white shadow-md hover:bg-slate-800"
          >
            <Wrench size={16} />
            ไปหน้างานช่าง
          </Link>
        ) : null}

        <Link
          href={returnHref}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-white px-3 text-xs font-bold text-[#111827] shadow-sm hover:bg-slate-100"
        >
          <ArrowLeftCircle size={16} />
          {returnLabel}
        </Link>
      </div>
    </div>
  );
}

function getApprovalIntent(value: string) {
  if (value === "approve" || value === "revise" || value === "reject") {
    return value;
  }

  return "";
}

function getIntentMessage(intent: "approve" | "revise" | "reject" | "") {
  switch (intent) {
    case "approve":
      return "คุณกด Approve จากอีเมล กรุณาตรวจสอบเอกสารแล้วกดยืนยัน";
    case "revise":
      return "คุณกด Revise จากอีเมล กรุณาตรวจสอบเอกสารแล้วกดยืนยัน";
    case "reject":
      return "คุณกด Reject จากอีเมล กรุณาตรวจสอบเอกสารแล้วกดยืนยัน";
    default:
      return "";
  }
}

function AttachmentPreview({
  attachmentNames,
  attachments,
}: {
  attachmentNames: string;
  attachments: JrAttachmentRow[];
}) {
  if (attachments.length === 0) {
    return <PreviewLine label="ไฟล์แนบ" value={attachmentNames} />;
  }

  return (
    <div className="print-compact-box rounded-md border border-slate-200 p-3">
      <div className="mb-2 flex items-center gap-2 font-semibold text-[#111827]">
        <Paperclip size={16} className="text-[#7f1d1d]" />
        ไฟล์แนบ
      </div>
      <div className="space-y-2">
        {attachments.map((attachment) => (
          <div
            key={attachment.jr_attach_id}
            className="print-compact-box grid items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 sm:grid-cols-[1fr_74px_74px]"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#111827]">
                {attachment.jr_attach_org_name}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {attachment.jr_attach_type || "application/octet-stream"} /{" "}
                {formatFileSize(attachment.jr_attach_size)}
              </div>
            </div>
            <a
              href={`${withAppBasePath("/api/attachments")}/${attachment.jr_attach_id}`}
              target="_blank"
              rel="noreferrer"
              className="no-print flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
            >
              <Eye size={14} />
              ดู
            </a>
            <a
              href={`${withAppBasePath("/api/attachments")}/${attachment.jr_attach_id}?download=1`}
              className="no-print flex h-8 items-center justify-center gap-1 rounded-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
            >
              <Download size={14} />
              โหลด
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreviewLine({
  label,
  value,
  note,
  multiline = false,
  mutedValue = false,
}: {
  label: string;
  value: string;
  note?: string;
  multiline?: boolean;
  mutedValue?: boolean;
}) {
  const displayValue = value || "-";

  if (multiline) {
    return (
      <div className="print-compact-box space-y-2 rounded-md border border-slate-200 p-3">
        <div>
          <span className="font-semibold text-[#111827]">{label} : </span>
          <span className="whitespace-pre-wrap font-semibold text-[#7f1d1d]">{displayValue}</span>
        </div>
        <div className="text-xs text-slate-500">
          (วัตถุประสงค์ / รายละเอียด / อาการ / หมายเหตุ)
        </div>
      </div>
    );
  }

  return (
    <div className="print-compact-line grid grid-cols-[170px_1fr] gap-3 border-b border-slate-200 pb-2">
      <span className="font-semibold text-[#111827]">{label}</span>
      <span className={mutedValue ? "text-slate-500" : "font-semibold text-[#7f1d1d]"}>
        {displayValue}
        {note ? <span className="ml-4 text-xs font-normal text-slate-500">{note}</span> : null}
      </span>
    </div>
  );
}

function CmmsCloseDetail({
  status,
  causes,
  solvedDetail,
  other,
  budget,
}: {
  status: string;
  causes: string;
  solvedDetail: string;
  other: string;
  budget: string;
}) {
  const hasCmmsDetail = Boolean(causes || solvedDetail || other || budget);

  if (status !== "CLOSED" && !hasCmmsDetail) {
    return null;
  }

  return (
    <div className="print-compact-box rounded-xl border border-green-200 bg-green-50/80 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-base font-bold text-green-800">รายละเอียดปิดงานจาก CMMS</div>
          <div className="text-xs font-semibold text-green-700">สถานะ: ปิดงาน</div>
        </div>
        <span className="rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
          CLOSED
        </span>
      </div>
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <CmmsCloseLine label="งบประมาณจากช่าง" value={budget} />
        <CmmsCloseLine label="สาเหตุการเสีย" value={causes} />
        <CmmsCloseLine label="วิธีแก้ไขปัญหา" value={solvedDetail} />
        <CmmsCloseLine label="หมายเหตุอื่นๆ" value={other} />
      </div>
    </div>
  );
}

function CmmsCloseLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-24 rounded-lg border border-green-100 bg-white/80 p-3 shadow-sm">
      <div className="text-xs font-bold uppercase tracking-[0.08em] text-green-700">{label}</div>
      <div className="mt-2 whitespace-pre-wrap font-semibold text-[#166534]">{value || "-"}</div>
    </div>
  );
}

function ApproverPreview({ approvers }: { approvers: string[] }) {
  return (
    <div className="print-compact-box rounded-md border border-slate-200 p-3">
      <div className="mb-2 font-semibold text-[#111827]">ผู้อนุมัติ</div>
      {approvers.length > 0 ? (
        <div className="space-y-1">
          {approvers.map((approver, index) => (
            <div key={`${approver}-${index}`} className="grid grid-cols-[70px_1fr] gap-3 text-sm">
              <span className="text-slate-500">คนที่ {index + 1}</span>
              <span className="font-semibold text-[#7f1d1d]">{approver}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="font-semibold text-[#7f1d1d]">-</div>
      )}
    </div>
  );
}

function CurrentStatusCard({
  status,
  statusName,
  requester,
  approvers,
  technicians,
  closedBy,
}: {
  status: string;
  statusName: string;
  requester: string;
  approvers: JrApproverRow[];
  technicians: JrTechnicianStampRow[];
  closedBy: string;
}) {
  const responsibility = getCurrentResponsibility({ status, requester, approvers, technicians, closedBy });

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-3">
      <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#7f1d1d]">
        Current Status
      </div>
      <div className="mt-2 text-lg font-bold text-[#111827]">{statusName}</div>
      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
          {responsibility.label}
        </div>
        <div className="mt-1 text-sm font-bold leading-5 text-[#7f1d1d]">{responsibility.value}</div>
      </div>
    </div>
  );
}

function getCurrentResponsibility({
  status,
  requester,
  approvers,
  technicians,
  closedBy,
}: {
  status: string;
  requester: string;
  approvers: JrApproverRow[];
  technicians: JrTechnicianStampRow[];
  closedBy: string;
}) {
  const waitApprover = approvers.find((approver) => approver.jr_appr_status === "WAIT");
  const waitingTechnicians = formatTechnicianNames(
    technicians.filter((technician) => technician.jr_asg_status === "ASSIGNED"),
  );
  const acceptedTechnicians = formatTechnicianNames(
    technicians.filter((technician) => technician.jr_asg_status === "ACCEPTED"),
  );

  switch (status) {
    case "WAIT_APPROVE":
      return {
        label: "รอการดำเนินการจาก",
        value: formatPersonDisplay(waitApprover?.jr_appr_name, waitApprover?.jr_appr_emp_no),
      };
    case "WAIT_ASSIGN":
    case "APPROVED":
    case "TEC_REJECT":
      return { label: "รอการดำเนินการจาก", value: "Center / Dispatcher" };
    case "WAIT_ACCEPT":
    case "ASSIGNED":
      return {
        label: "รอการตอบรับจาก",
        value: waitingTechnicians || "Center / Dispatcher",
      };
    case "ACCEPTED":
    case "IN_PROGRESS":
      return {
        label: "ผู้รับผิดชอบ",
        value: acceptedTechnicians || "ช่างผู้รับผิดชอบ",
      };
    case "REVISE":
      return { label: "รอการแก้ไขจาก", value: requester || "ผู้แจ้งงาน" };
    case "CLOSED":
      return { label: "ปิดงานโดย", value: closedBy || "CMMS" };
    case "REJECTED":
      return { label: "การดำเนินการ", value: "เอกสารถูกไม่อนุมัติ" };
    default:
      return { label: "ผู้รับผิดชอบ", value: requester || "ผู้แจ้งงาน" };
  }
}

function formatTechnicianNames(technicians: JrTechnicianStampRow[]) {
  return Array.from(
    new Set(
      technicians
        .map((technician) => formatPersonDisplay(technician.jr_asg_emp_name, technician.jr_asg_emp_no))
        .filter((name) => name !== "-"),
    ),
  ).join(", ");
}

function ApprovalTimeline({ approvers }: { approvers: JrApproverRow[] }) {
  if (approvers.length === 0) {
    return null;
  }

  return (
    <div className="print-compact-box rounded-lg border border-slate-200 bg-white p-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-[#7f1d1d]">
            Approval
          </div>
          <div className="mt-1 font-semibold text-[#111827]">Timeline ผู้อนุมัติ</div>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
          {approvers.length}
        </span>
      </div>
      <div className="space-y-3">
        {approvers.map((approver) => {
          const displayRemark = getDisplayApprovalRemark(approver.jr_appr_remark);

          return (
          <div
            key={`${approver.jr_appr_seq}-${approver.jr_appr_emp_no || ""}`}
            className="print-compact-box rounded-xl border border-slate-200 bg-white px-3.5 py-3.5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm font-bold text-slate-500">
                Step {approver.jr_appr_seq}
              </div>
              <span
                className={[
                  "shrink-0 rounded-full px-2.5 py-1 text-xs font-bold",
                  getApprovalStatusClass(approver.jr_appr_status),
                ].join(" ")}
              >
                {getApprovalStatusLabel(approver.jr_appr_status)}
              </span>
            </div>
            <div className="mt-3 space-y-2 min-w-0">
              <ApprovalTimelineField label="ชื่อ" value={approver.jr_appr_name || "-"} strong />
              <ApprovalTimelineField
                label="เวลากด"
                value={approver.jr_appr_dt || "ยังไม่มีเวลาบันทึก"}
              />
              <ApprovalTimelineField label="เหตุผล" value={displayRemark || "-"} multiline />
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

function ApprovalTimelineField({
  label,
  value,
  strong = false,
  multiline = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  multiline?: boolean;
}) {
  return (
    <div className="grid grid-cols-[58px_1fr] gap-2 text-xs">
      <div className="font-bold text-slate-400">{label}</div>
      <div
        className={[
          "min-w-0 rounded-md bg-slate-50 px-2 py-1 text-slate-600",
          strong ? "font-bold text-[#7f1d1d]" : "font-semibold",
          multiline ? "whitespace-pre-wrap leading-relaxed" : "truncate",
        ].join(" ")}
      >
        {value}
      </div>
    </div>
  );
}

function TechnicianTimeline({
  status,
  closedBy,
  closedAt,
}: {
  status: string;
  closedBy: string;
  closedAt: string;
}) {
  if (status !== "CLOSED" || !closedBy) {
    return null;
  }

  return (
    <div className="print-compact-box rounded-xl border border-green-200 bg-green-50/80 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-base font-bold text-green-800">Technician Timeline</div>
          <div className="text-xs font-semibold text-green-700">ช่างปิดงานจาก CMMS</div>
        </div>
        <span className="rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
          CLOSED
        </span>
      </div>
      <div className="rounded-lg border border-green-100 bg-white/80 p-3 shadow-sm">
        <div className="text-xs font-bold uppercase tracking-[0.08em] text-green-700">
          Closed By
        </div>
        <div className="mt-2 font-semibold text-[#166534]">{closedBy}</div>
        <div className="mt-1 text-xs text-slate-500">{closedAt || "-"}</div>
      </div>
    </div>
  );
}

function formatReceivedBy(technicians: JrTechnicianStampRow[]) {
  const firstTechnician = technicians.find((technician) => technician.jr_asg_status === "ACCEPTED");

  if (!firstTechnician) return "-";

  return `${formatPersonDisplay(firstTechnician.jr_asg_emp_name, firstTechnician.jr_asg_emp_no)}`.trim();
}

function formatReceivedAt(technicians: JrTechnicianStampRow[]) {
  return technicians.find((technician) => technician.jr_asg_status === "ACCEPTED")?.jr_asg_accept_dt || "";
}

function formatApprovedBy(approvers: JrApproverRow[]) {
  const approvedApprover = [...approvers]
    .reverse()
    .find((approver) => approver.jr_appr_status === "APPROVED");

  if (!approvedApprover) return "-";

  return `${formatPersonDisplay(approvedApprover.jr_appr_name, approvedApprover.jr_appr_emp_no)}`.trim();
}

function formatApprovedAt(approvers: JrApproverRow[]) {
  const approvedApprover = [...approvers]
    .reverse()
    .find((approver) => approver.jr_appr_status === "APPROVED");

  return approvedApprover?.jr_appr_dt || "";
}

function DocumentWatermark({ status }: { status: string }) {
  const watermark = getDocumentWatermark(status);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
    >
      <div
        className={[
          "select-none rounded-2xl border px-10 py-6 text-center font-black uppercase leading-none tracking-[0.18em]",
          "rotate-[-25deg] text-[clamp(3rem,8vw,7.5rem)] opacity-[0.08] mix-blend-multiply",
          "shadow-[0_0_70px_rgba(15,23,42,0.10)]",
          watermark.className,
        ].join(" ")}
      >
        {watermark.label}
      </div>
    </div>
  );
}

function getDocumentWatermark(status: string) {
  switch (status) {
    case "APPROVED":
    case "ASSIGNED":
    case "ACCEPTED":
    case "WAIT_ASSIGN":
    case "WAIT_ACCEPT":
    case "IN_PROGRESS":
    case "CLOSED":
      return {
        label: "APPROVED",
        className: "border-green-700 text-green-700",
      };
    case "REJECTED":
    case "REJECT":
    case "TEC_REJECT":
      return {
        label: "REJECTED",
        className: "border-red-700 text-red-700",
      };
    case "REVISE":
      return {
        label: "REVISE REQUIRED",
        className: "border-blue-700 text-blue-700",
      };
    case "WAIT_APPROVE":
    default:
      return {
        label: "PENDING APPROVAL",
        className: "border-amber-600 text-amber-600",
      };
  }
}

function getDisplayApprovalRemark(remark: string | null) {
  if (!remark || remark === "Approved via email token") {
    return "";
  }

  return remark;
}

function getApprovalStatusLabel(status: string | null) {
  switch (status) {
    case "APPROVED":
      return "อนุมัติแล้ว";
    case "REJECTED":
      return "ไม่อนุมัติ";
    case "REVISE":
      return "ส่งกลับแก้ไข";
    case "WAIT":
      return "รออนุมัติ";
    default:
      return status || "รออนุมัติ";
  }
}

function getApprovalStatusClass(status: string | null) {
  switch (status) {
    case "APPROVED":
      return "bg-green-100 text-green-700";
    case "REJECTED":
      return "bg-red-100 text-red-700";
    case "REVISE":
      return "bg-amber-100 text-amber-700";
    case "WAIT":
      return "bg-slate-200 text-slate-700";
    default:
      return "bg-slate-200 text-slate-700";
  }
}

function SignatureBox({
  title,
  value,
  time,
}: {
  title: string;
  value: string;
  time?: string;
}) {
  return (
    <div className="print-compact-signature overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2">
        <div className="print-compact-signature-title text-sm font-bold uppercase tracking-[0.16em] text-[#111827]">
          {title}
        </div>
      </div>

      <div className="print-compact-signature-pad h-20 px-5" />

      <div className="border-t border-slate-100 px-4 py-3">
        <div className="truncate text-sm font-medium text-slate-700">{value || "-"}</div>
        <div className="mt-1 min-h-5 truncate text-xs text-slate-400">{time || ""}</div>
      </div>
    </div>
  );
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function getPreviewReturnTarget(value: string, returnTo = "") {
  if (value === "technician") {
    return {
      href: isTechnicianReturnHref(returnTo) ? returnTo : "/technician-jr",
      label: "กลับหน้างานช่าง",
    } as const;
  }

  if (value === "center") {
    return {
      href: "/assigned-jr",
      label: "กลับหน้ามอบหมายงาน",
    } as const;
  }

  if (value === "my-jr") {
    return {
      href: isMyJrReturnHref(returnTo) ? returnTo : "/my-jr",
      label: "กลับ My JR",
    } as const;
  }

  if (value === "main") {
    return {
      href: isMainReturnHref(returnTo) ? returnTo : "/main",
      label: "กลับหน้า Calendar",
    } as const;
  }

  return {
    href: "/my-jr",
    label: "กลับ My JR",
  } as const;
}

function isMyJrReturnHref(value: string) {
  return value === "/my-jr" || value.startsWith("/my-jr?");
}

function isTechnicianReturnHref(value: string) {
  return value === "/technician-jr" || value.startsWith("/technician-jr?");
}

function isMainReturnHref(value: string) {
  return value === "/main" || value.startsWith("/main?");
}

function canCurrentUserManageSubmittedJr(
  user: SessionUser,
  requesterId: string,
  creatorId: string,
  updaterId: string,
) {
  const userValues = [user.id, user.username]
    .map((value) => value?.trim().toLowerCase())
    .filter((value): value is string => Boolean(value));
  const allowedValues = [requesterId, creatorId, updaterId]
    .map((value) => value?.trim().toLowerCase())
    .filter((value): value is string => Boolean(value));

  return userValues.some((value) => allowedValues.includes(value));
}

async function getMyJrRoleNavigation({
  jrId,
  status,
  user,
  isAdmin,
  canDispatch,
  canTechnician,
  showAllAssignments,
}: {
  jrId: string;
  status: string;
  user: SessionUser;
  isAdmin: boolean;
  canDispatch: boolean;
  canTechnician: boolean;
  showAllAssignments: boolean;
}) {
  const assignmentHref = canDispatch
    ? `/assigned-jr?queue=${getAssignmentQueueMode(status)}${showAllAssignments ? "&all=1" : ""}&jrId=${encodeURIComponent(jrId)}`
    : undefined;

  if (!canTechnician || isAdmin) {
    return { assignmentHref };
  }

  const identityValues = await getPreviewIdentityValues(user);
  const normalizedIdentityValues = new Set(
    identityValues.map((value) => value.trim().replace(/-/g, "").toLowerCase()),
  );
  const assignments = await getJrAssignments(jrId);
  const assignment = assignments.find((item) => {
    if (!["ASSIGNED", "ACCEPTED"].includes(item.jr_asg_status || "")) return false;

    return [item.jr_asg_emp_no, item.jr_asg_email]
      .filter(isNonEmptyString)
      .some((value) => normalizedIdentityValues.has(value.trim().replace(/-/g, "").toLowerCase()));
  });

  return {
    assignmentHref,
    technicianHref: assignment
      ? `/technician-jr?queue=${assignment.jr_asg_status === "ASSIGNED" ? "open" : "done"}&assignmentId=${encodeURIComponent(assignment.jr_asg_id)}`
      : undefined,
  };
}

function getAssignmentQueueMode(status: string) {
  return ["WAIT_ASSIGN", "APPROVED", "TEC_REJECT"].includes(status) ? "open" : "done";
}

async function getPreviewIdentityValues(user: SessionUser) {
  const baseValues = [user.id, user.username, user.email].filter(isNonEmptyString);

  if (baseValues.length === 0) {
    return ["__unknown_user__"];
  }

  const employeeRows = await prisma.$queryRaw<
    Array<{
      emp_person_num: string | null;
      emp_scg_emp_id: string | null;
      emp_user_id: string | null;
      emp_email_bus: string | null;
    }>
  >`
    SELECT TOP (1)
      emp_person_num,
      emp_scg_emp_id,
      emp_user_id,
      emp_email_bus
    FROM dbo.emp_mstr
    WHERE emp_person_num IN (${Prisma.join(baseValues)})
      OR emp_scg_emp_id IN (${Prisma.join(baseValues)})
      OR emp_user_id IN (${Prisma.join(baseValues)})
      OR emp_email_bus IN (${Prisma.join(baseValues)})
  `;
  const employee = employeeRows[0];

  return Array.from(
    new Set(
      [
        ...baseValues,
        employee?.emp_person_num,
        employee?.emp_scg_emp_id,
        employee?.emp_user_id,
        employee?.emp_email_bus,
      ]
        .filter(isNonEmptyString)
        .map((value) => value.trim()),
    ),
  );
}

function getNormalizedIdentityValues(values: string[]) {
  return Array.from(
    new Set(
      values
        .filter(isNonEmptyString)
        .flatMap((value) => {
          const trimmed = value.trim();

          return [trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()];
        }),
    ),
  ).filter(isNonEmptyString);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

async function getCenterJrNoPrefixes(user: SessionUser, isAdmin: boolean) {
  if (isAdmin) return [];

  const { roleCodes } = await getUserRoleAccess(user);
  const prefixes = new Set<string>();

  for (const roleCode of roleCodes) {
    for (const prefix of getCenterJrNoPrefixesFromRole(roleCode)) {
      prefixes.add(prefix);
    }
  }

  return Array.from(prefixes);
}

function getCenterJrNoPrefixesFromRole(roleCode: string) {
  const role = normalizeRole(roleCode);

  switch (role) {
    case "C_NE1":
      return ["NKIE", "NE1"];
    case "C_HK1":
      return ["HK", "HK1"];
    case "C_NK1":
      return ["NK1"];
    case "C_NK2":
      return ["NK2"];
    default:
      return [];
  }
}

function formatPersonDisplay(
  name: string | null | undefined,
  fallback: string | null | undefined = "",
) {
  const cleanName = name?.trim();
  if (cleanName) return cleanName;

  return fallback?.trim() || "-";
}

function getPreviewNextPath(params: Record<string, string | string[] | undefined>) {
  const nextParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item) nextParams.append(key, item);
      }
    } else if (value) {
      nextParams.set(key, value);
    }
  }

  const query = nextParams.toString();
  return query ? `/preview-jr?${query}` : "/preview-jr";
}

function formatFileSize(size: string) {
  const value = Number(size);

  if (!Number.isFinite(value) || value <= 0) {
    return "-";
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
