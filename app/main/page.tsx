import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AppSidebar from "@/components/app-sidebar";
import MainMonthPicker from "@/components/main-month-picker";
import UserIdentityBlock from "@/components/user-identity-block";
import { prisma } from "@/lib/db";
import {
  getCenterPlantCodeFromRoles,
  getUserRoleAccess,
} from "@/lib/roles";
import { verifySessionToken } from "@/lib/session";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileText,
  ShieldAlert,
  Users,
} from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";

type MainPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type CreatedAttachment = {
  jr_attach_id: bigint;
  jr_attach_org_name: string;
  jr_attach_type: string | null;
  jr_attach_size: bigint;
};

type JrCalendarItem = {
  jr_req_id: string;
  jr_req_no: string;
  jr_req_date: string;
  jr_req_status: string;
  jr_status_name: string;
  jr_status_color: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_emp_name: string | null;
  jr_req_is_center_queue: number;
};

type DraftTaskItem = {
  jr_req_id: string;
  jr_req_date: string;
  jr_req_draft_data: string | null;
  jr_req_work_type: string | null;
  jr_req_mc_code: string | null;
  jr_req_emp_name: string | null;
};

type DailyTaskItem =
  | ({ kind: "draft" } & DraftTaskItem & {
      title: string;
      workType: string;
      machineCode: string;
      requesterName: string;
    })
  | ({ kind: "jr" } & JrCalendarItem);

const dayNames = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const AGENDA_PAGE_SIZE = 5;

const monthNames = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

export default async function MainPage({ searchParams }: MainPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) redirect("/login");

  const user = await verifySessionToken(token);
  const { isAdmin, roleCodes } = await getUserRoleAccess(user);
  const centerQueuePlantCode = getCenterQueuePlantCode(user.plantCode, roleCodes);
  const params = (await searchParams) ?? {};
  const accessDenied = getValue(params.accessDenied);
  const createdJrNo = getValue(params.createdJrNo);
  const currentDate = getBangkokDateKey();
  const calendarMonth = normalizeMonth(getValue(params.month), createdJrNo, currentDate);
  const selectedDate = normalizeDate(
    getValue(params.selectedDate),
    createdJrNo,
    calendarMonth,
    currentDate,
  );
  const agendaPage = getPositiveInt(getValue(params.agendaPage), 1);
  const monthInfo = getMonthInfo(calendarMonth);
  const [calendarItems, draftTasks, createdAttachments] = await Promise.all([
    getCalendarItems(
      monthInfo.startDate,
      monthInfo.endDate,
      user.id,
      isAdmin,
      centerQueuePlantCode,
    ),
    getDraftTasks(selectedDate, user.id, user.username, isAdmin),
    createdJrNo
      ? getCreatedAttachments(createdJrNo, user.id, user.companyCode, isAdmin)
      : Promise.resolve([]),
  ]);
  const itemsByDate = groupByDate(calendarItems);
  const selectedItems = itemsByDate.get(selectedDate) ?? [];
  const selectedTasks: DailyTaskItem[] = [
    ...draftTasks.map((draft) => {
      const data = parseDraftTaskData(draft);

      return {
        kind: "draft" as const,
        ...draft,
        title: "Draft JR",
        workType: data.workType || "ยังไม่เลือกประเภทงาน",
        machineCode: data.machineCode || "-",
        requesterName: data.requesterName || (user.name as string) || "-",
      };
    }),
    ...selectedItems.map((item) => ({ kind: "jr" as const, ...item })),
  ];
  const agendaPageInfo = paginate(selectedTasks, agendaPage, AGENDA_PAGE_SIZE);
  const previousMonth = shiftMonth(calendarMonth, -1);
  const nextMonth = shiftMonth(calendarMonth, 1);

  return (
    <main className="min-h-screen bg-[#0f1115] flex">
      <AppSidebar active="home" />

      <section className="flex-1 bg-[#f4f4f5] p-8">
        <header className="mb-6 flex flex-col gap-5 rounded-xl border border-slate-200 bg-[#181b22] p-5 shadow-xl lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">JR Online</h1>
            <p className="text-slate-400 text-sm">Job Request Management</p>
          </div>

          <UserIdentityBlock
            name={user.name as string}
            username={user.username as string}
            department={user.department}
            plantCode={user.plantCode}
            role="home"
          />
        </header>

        {accessDenied ? <AccessDeniedNotice area={accessDenied} /> : null}

        {createdJrNo ? (
          <section className="mb-6 rounded-xl border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-800 shadow-sm">
            <div className="font-semibold">
              บันทึก JR เรียบร้อยแล้ว เลขที่เอกสาร: {createdJrNo}
            </div>
            {createdAttachments.length > 0 ? (
              <div className="mt-3 rounded-md border border-green-200 bg-white/70 p-3">
                <div className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-green-700">
                  ไฟล์แนบที่บันทึกแล้ว
                </div>
                <div className="space-y-2">
                  {createdAttachments.map((attachment) => (
                    <div
                      key={attachment.jr_attach_id.toString()}
                      className="grid gap-2 rounded-md border border-green-100 bg-white px-3 py-2 sm:grid-cols-[1fr_92px_92px]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#111827]">
                          {attachment.jr_attach_org_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {attachment.jr_attach_type ||
                            "application/octet-stream"}{" "}
                          / {formatFileSize(attachment.jr_attach_size)}
                        </div>
                      </div>
                      <a
                        href={`${withAppBasePath("/api/attachments")}/${attachment.jr_attach_id.toString()}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#111827] text-xs font-semibold text-white hover:bg-black"
                      >
                        <Eye size={14} />
                        ดู
                      </a>
                      <a
                        href={`${withAppBasePath("/api/attachments")}/${attachment.jr_attach_id.toString()}?download=1`}
                        className="flex h-8 items-center justify-center gap-1 rounded-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
                      >
                        <Download size={14} />
                        โหลด
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7f1d1d]">
                  <CalendarDays size={16} />
                  JR Calendar
                </div>
                <h2 className="mt-1 text-3xl font-bold text-[#111827]">
                  {monthNames[monthInfo.month - 1]} {monthInfo.year}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  มุมมองเอกสาร JR แบบปฏิทิน กดวันที่เพื่อดูรายละเอียด
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <MainMonthPicker month={calendarMonth} />
                <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 p-1">
                  <Link
                    href={`/main?month=${previousMonth}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[#111827] hover:bg-white hover:shadow-sm"
                    aria-label="เดือนก่อนหน้า"
                  >
                    <ChevronLeft size={18} />
                  </Link>
                  <Link
                    href={`/main?month=${getBangkokMonthKey()}&selectedDate=${currentDate}&agendaPage=1`}
                    className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#111827] shadow-sm hover:bg-[#111827] hover:text-white"
                  >
                    วันนี้
                  </Link>
                  <Link
                    href={`/main?month=${nextMonth}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[#111827] hover:bg-white hover:shadow-sm"
                    aria-label="เดือนถัดไป"
                  >
                    <ChevronRight size={18} />
                  </Link>
                </div>
              </div>
            </div>

            <div className="mb-2 grid grid-cols-7 gap-2">
              {dayNames.map((day) => (
                <div
                  key={day}
                  className="px-2 py-2 text-center text-xs font-bold uppercase tracking-[0.12em] text-slate-400"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {monthInfo.cells.map((cell) => {
                const dayItems = cell.dateKey
                  ? itemsByDate.get(cell.dateKey) ?? []
                  : [];
                const isSelected = cell.dateKey === selectedDate;
                const isToday = cell.dateKey === currentDate;

                return cell.dateKey ? (
                  <div
                    key={cell.key}
                    className={[
                      "group relative min-h-[148px] rounded-2xl border p-3 text-left transition",
                      "border-slate-200 bg-[#fbfbfc] hover:-translate-y-0.5 hover:border-[#7f1d1d]/40 hover:bg-white hover:shadow-md",
                      isSelected
                        ? "border-[#7f1d1d] bg-white shadow-lg shadow-red-950/10"
                        : "",
                      isToday ? "bg-red-50/60" : "",
                    ].join(" ")}
                  >
                    <Link
                      href={`/main?month=${calendarMonth}&selectedDate=${cell.dateKey}&agendaPage=1`}
                      className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2"
                      aria-label={`ดูรายการ JR วันที่ ${cell.dateKey}`}
                    />
                    <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
                      <span
                        className={[
                          "flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold",
                          isToday
                            ? "bg-[#7f1d1d] text-white"
                            : "text-[#111827]",
                        ].join(" ")}
                      >
                        {cell.day}
                      </span>
                      {dayItems.length > 0 ? (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#7f1d1d] shadow-sm ring-1 ring-red-100">
                          {dayItems.length} JR
                        </span>
                      ) : null}
                    </div>
                    <div className="relative z-10 space-y-1.5">
                      {dayItems.slice(0, 3).map((item) => (
                        <Link
                          key={item.jr_req_id}
                          href={getCalendarItemHref(item)}
                          className={[
                            "block rounded-lg border px-2.5 py-1.5 shadow-sm transition hover:ring-2 hover:ring-[#7f1d1d]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d]",
                            getEventClass(item.jr_status_color),
                          ].join(" ")}
                        >
                          <div className="truncate text-[11px] font-bold">
                            {item.jr_req_no}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] opacity-80">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                            <span className="truncate">
                              {item.jr_req_work_type || item.jr_status_name}
                            </span>
                          </div>
                        </Link>
                      ))}
                      {dayItems.length > 3 ? (
                        <div className="rounded-lg bg-white/80 px-2 py-1 text-[11px] font-semibold text-[#7f1d1d] ring-1 ring-slate-100">
                          +{dayItems.length - 3} รายการ
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div
                    key={cell.key}
                    className="min-h-[148px] rounded-2xl border border-dashed border-slate-100 bg-slate-50/70"
                  />
                );
              })}
            </div>
          </div>

          <aside className="rounded-2xl border border-slate-200 bg-[#181b22] p-5 text-white shadow-sm">
            <div className="mb-4">
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-red-300">
                Daily Agenda
              </div>
              <h3 className="mt-1 text-xl font-bold text-white">
                {formatThaiDate(selectedDate)}
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                ทั้งหมด {selectedTasks.length} รายการ
              </p>
            </div>

            {selectedTasks.length > 0 ? (
              <div className="space-y-3">
                {agendaPageInfo.items.map((item) => (
                  <article
                    key={`${item.kind}-${item.jr_req_id}`}
                    className="rounded-xl border border-white/10 bg-white/[0.06] p-4"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-base font-bold text-white">
                          {item.kind === "draft" ? item.title : item.jr_req_no}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          {item.kind === "draft" ? (
                            <ClipboardList size={13} />
                          ) : (
                            <FileText size={13} />
                          )}
                          {item.kind === "draft"
                            ? item.workType
                            : item.jr_req_work_type || "-"}
                        </div>
                      </div>
                      <span
                        className={[
                          "shrink-0 rounded-full px-2.5 py-1 text-xs font-bold",
                          item.kind === "draft"
                            ? "bg-amber-100 text-amber-800"
                            : getStatusClass(item.jr_status_color),
                        ].join(" ")}
                      >
                        {item.kind === "draft" ? "Draft" : item.jr_status_name}
                      </span>
                    </div>

                    <dl className="space-y-2 text-sm">
                      {item.kind === "jr" && item.jr_req_is_center_queue === 1 ? (
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-400">คิวงาน</dt>
                          <dd className="text-right font-semibold text-amber-200">
                            รอมอบหมาย ({centerQueuePlantCode})
                          </dd>
                        </div>
                      ) : null}
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-400">รหัสเครื่องจักร</dt>
                        <dd className="text-right font-semibold text-white">
                          {item.kind === "draft"
                            ? item.machineCode
                            : item.jr_req_mc_code || "-"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-400">ผู้แจ้งงาน</dt>
                        <dd className="text-right font-semibold text-white">
                          {item.kind === "draft"
                            ? item.requesterName
                            : item.jr_req_emp_name || "-"}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4">
                      {item.kind === "jr" && isAssignmentNavigationStatus(item.jr_req_status) ? (
                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            href={getAssignmentHref(item)}
                            className="flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#7f1d1d] text-xs font-bold text-white shadow-sm hover:bg-[#991b1b]"
                          >
                            <Users size={14} />
                            จ่ายงาน
                          </Link>
                          <Link
                            href={getPreviewJrHref(
                              item,
                              getCalendarReturnHref(calendarMonth, selectedDate, agendaPageInfo.page),
                            )}
                            className="flex h-9 items-center justify-center gap-1.5 rounded-md bg-white text-xs font-bold text-[#111827] shadow-sm hover:bg-slate-100"
                          >
                            <Eye size={14} />
                            View JR
                          </Link>
                        </div>
                      ) : (
                        <Link
                          href={getTaskHref(item, calendarMonth, selectedDate, agendaPageInfo.page)}
                          className={[
                            "flex h-9 items-center justify-center gap-2 rounded-md text-xs font-bold shadow-sm",
                            item.kind === "draft"
                              ? "bg-white text-[#111827] hover:bg-slate-100"
                              : "bg-[#7f1d1d] text-white hover:bg-[#991b1b]",
                          ].join(" ")}
                        >
                          {item.kind === "draft" ? (
                            <><ClipboardList size={14} />ไป My JR</>
                          ) : item.jr_req_status === "REVISE" ? (
                            <><Edit3 size={14} />Edit JR</>
                          ) : (
                            <><Eye size={14} />Preview JR</>
                          )}
                        </Link>
                      )}
                    </div>
                  </article>
                ))}
                <DailyAgendaPager
                  month={calendarMonth}
                  selectedDate={selectedDate}
                  page={agendaPageInfo.page}
                  totalPages={agendaPageInfo.totalPages}
                  total={selectedTasks.length}
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.04] px-4 py-8 text-center">
                <FileText className="mx-auto mb-3 text-slate-500" size={34} />
                <div className="font-semibold text-white">
                  ยังไม่มี JR ในวันนี้
                </div>
                <p className="mt-1 text-sm text-slate-400">
                  เมื่อมีการบันทึก JR รายการจะมาแสดงในช่องวันที่นี้
                </p>
              </div>
            )}
          </aside>
        </section>
      </section>
    </main>
  );
}

function getTaskHref(
  item: DailyTaskItem,
  month: string,
  selectedDate: string,
  agendaPage: number,
) {
  if (item.kind === "draft") {
    return `/my-jr?month=${selectedDate.slice(0, 7)}&scope=mine`;
  }

  if (item.jr_req_status === "REVISE") {
    return `/create-jr?jrId=${encodeURIComponent(item.jr_req_id)}`;
  }

  return getPreviewJrHref(item, getCalendarReturnHref(month, selectedDate, agendaPage));
}

function getCalendarItemHref(item: JrCalendarItem) {
  if (isAssignmentNavigationStatus(item.jr_req_status)) {
    return getAssignmentHref(item);
  }

  if (item.jr_req_status === "REVISE") {
    return `/create-jr?jrId=${encodeURIComponent(item.jr_req_id)}`;
  }

  return getPreviewJrHref(
    item,
    getCalendarReturnHref(item.jr_req_date.slice(0, 7), item.jr_req_date, 1),
  );
}

function getAssignmentHref(item: JrCalendarItem) {
  return `/assigned-jr?queue=open&all=1&jrId=${encodeURIComponent(item.jr_req_id)}`;
}

function getPreviewJrHref(item: JrCalendarItem, returnTo = "") {
  const returnToQuery = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : "";

  return `/preview-jr?jrId=${encodeURIComponent(item.jr_req_id)}&from=main${returnToQuery}`;
}

function getCalendarReturnHref(month: string, selectedDate: string, agendaPage: number) {
  return `/main?month=${encodeURIComponent(month)}&selectedDate=${encodeURIComponent(selectedDate)}&agendaPage=${agendaPage}`;
}

function isAssignmentNavigationStatus(status: string) {
  return status === "WAIT_ASSIGN" || status === "TEC_REJECT";
}

function DailyAgendaPager({
  month,
  selectedDate,
  page,
  totalPages,
  total,
}: {
  month: string;
  selectedDate: string;
  page: number;
  totalPages: number;
  total: number;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const pages = getVisiblePages(page, safeTotalPages);

  if (total <= AGENDA_PAGE_SIZE) return null;

  return (
    <div className="border-t border-white/10 pt-3 text-xs font-semibold text-slate-300">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="whitespace-nowrap">
          Page {page} / {safeTotalPages}
        </span>
        <span className="whitespace-nowrap text-[11px] text-slate-500">
          {total} items
        </span>
      </div>
      <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-1">
        <DailyAgendaPageLink
          href={getDailyAgendaPageHref(month, selectedDate, 1)}
          disabled={page <= 1}
        >
          {"<<"}
        </DailyAgendaPageLink>
        <DailyAgendaPageLink
          href={getDailyAgendaPageHref(month, selectedDate, page - 1)}
          disabled={page <= 1}
        >
          {"<"}
        </DailyAgendaPageLink>
        {pages.map((item, index) =>
          item === "dots" ? (
            <span key={`dots-${index}`} className="px-1 text-slate-500">
              ...
            </span>
          ) : (
            <DailyAgendaPageLink
              key={item}
              href={getDailyAgendaPageHref(month, selectedDate, item)}
              active={item === page}
            >
              {item}
            </DailyAgendaPageLink>
          ),
        )}
        <DailyAgendaPageLink
          href={getDailyAgendaPageHref(month, selectedDate, page + 1)}
          disabled={page >= safeTotalPages}
        >
          {">"}
        </DailyAgendaPageLink>
        <DailyAgendaPageLink
          href={getDailyAgendaPageHref(month, selectedDate, safeTotalPages)}
          disabled={page >= safeTotalPages}
        >
          {">>"}
        </DailyAgendaPageLink>
      </div>
    </div>
  );
}

function AccessDeniedNotice({ area }: { area: string }) {
  const areaLabel = area === "assignment" ? "มอบหมายงาน" : "งานช่าง";

  return (
    <section
      role="alert"
      className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-950"
    >
      <ShieldAlert className="mt-0.5 shrink-0" size={22} aria-hidden="true" />
      <div>
        <p className="font-bold">ไม่มีสิทธิ์เข้าเมนู{areaLabel}</p>
        <p className="mt-1 text-sm">
          บัญชีนี้ยังไม่มี Role ที่กำหนดสำหรับเมนูดังกล่าว กรุณาติดต่อผู้ดูแลระบบหากคุณควรได้รับสิทธิ์
        </p>
      </div>
    </section>
  );
}

function DailyAgendaPageLink({
  href,
  active = false,
  disabled = false,
  children,
}: {
  href: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className="flex h-8 min-w-8 shrink-0 cursor-not-allowed items-center justify-center rounded-md border border-white/10 bg-white/5 px-2 text-xs font-bold text-slate-500 opacity-50">
        {children}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={[
        "flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md border px-2 text-xs font-bold transition",
        active
          ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
          : "border-white/10 bg-white/10 text-white hover:bg-white/20",
      ].join(" ")}
    >
      {children}
    </Link>
  );
}

function getDailyAgendaPageHref(month: string, selectedDate: string, page: number) {
  const params = new URLSearchParams({
    month,
    selectedDate,
    agendaPage: Math.max(1, page).toString(),
  });

  return `/main?${params.toString()}`;
}

async function getCalendarItems(
  startDate: string,
  endDate: string,
  userId: string,
  isAdmin: boolean,
  centerQueuePlantCode: string | null,
) {
  const centerQueueJrPrefix = centerQueuePlantCode
    ? `${centerQueuePlantCode}-%`
    : "__NO_CENTER_QUEUE__";

  return await prisma.$queryRaw<JrCalendarItem[]>`
    SELECT
      CONVERT(varchar(30), r.jr_req_id) AS jr_req_id,
      r.jr_req_no,
      CONVERT(varchar(10), r.jr_req_cr_dt, 23) AS jr_req_date,
      r.jr_req_status,
      COALESCE(s.jr_status_name, r.jr_req_status) AS jr_status_name,
      s.jr_status_color,
      r.jr_req_work_type,
      r.jr_req_mc_code,
      r.jr_req_emp_name,
      CASE
        WHEN ${centerQueuePlantCode ? 1 : 0} = 1
          AND r.jr_req_emp_no <> ${userId}
          AND r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
          AND r.jr_req_no LIKE ${centerQueueJrPrefix}
        THEN 1
        ELSE 0
      END AS jr_req_is_center_queue
    FROM dbo.jr_req r
    LEFT JOIN dbo.jr_status s
      ON s.jr_status_code = r.jr_req_status
    WHERE r.jr_req_cr_dt >= ${startDate}
      AND r.jr_req_cr_dt < ${endDate}
      AND r.jr_req_status <> ${"DRAFT"}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (
        ${isAdmin ? 1 : 0} = 1
        OR r.jr_req_emp_no = ${userId}
        OR (
          ${centerQueuePlantCode ? 1 : 0} = 1
          AND r.jr_req_status IN (${"WAIT_ASSIGN"}, ${"APPROVED"}, ${"TEC_REJECT"})
          AND r.jr_req_no LIKE ${centerQueueJrPrefix}
        )
      )
    ORDER BY r.jr_req_cr_dt DESC, r.jr_req_id DESC
  `;
}

function getCenterQueuePlantCode(
  plantCode: string | null | undefined,
  roleCodes: readonly string[],
) {
  return getCenterPlantCodeFromRoles(roleCodes, plantCode);
}

async function getCreatedAttachments(
  jrNo: string,
  userId: string,
  companyCode: string | null,
  isAdmin: boolean,
) {
  return await prisma.$queryRaw<CreatedAttachment[]>`
    SELECT
      a.jr_attach_id,
      a.jr_attach_org_name,
      a.jr_attach_type,
      a.jr_attach_size
    FROM dbo.jr_attach a
    JOIN dbo.jr_req r ON r.jr_req_id = a.jr_attach_req_id
    WHERE r.jr_req_no = ${jrNo}
      AND ISNULL(r.jr_req_is_active, 1) = 1
      AND (
        ${isAdmin ? 1 : 0} = 1
        OR r.jr_req_emp_no = ${userId}
        OR r.jr_req_com_code = ${companyCode}
        OR EXISTS (
          SELECT 1
          FROM dbo.jr_appr ap
          WHERE ap.jr_appr_req_id = r.jr_req_id
            AND ap.jr_appr_emp_no = ${userId}
        )
      )
    ORDER BY a.jr_attach_id ASC
  `;
}

async function getDraftTasks(
  selectedDate: string,
  userId: string,
  username: string,
  isAdmin: boolean,
) {
  return await prisma.$queryRaw<DraftTaskItem[]>`
    SELECT
      CONVERT(varchar(30), jr_req_id) AS jr_req_id,
      CONVERT(varchar(10), jr_req_upd_dt, 23) AS jr_req_date,
      jr_req_draft_data,
      jr_req_work_type,
      jr_req_mc_code,
      jr_req_emp_name
    FROM dbo.jr_req
    WHERE jr_req_status = ${"DRAFT"}
      AND ISNULL(jr_req_is_active, 1) = 1
      AND jr_req_upd_dt >= ${selectedDate}
      AND jr_req_upd_dt < DATEADD(day, 1, CONVERT(date, ${selectedDate}))
      AND (
        jr_req_emp_no = ${userId}
        OR jr_req_cr_by = ${userId}
        OR jr_req_cr_by = ${username}
        OR ${isAdmin ? 1 : 0} = 1
      )
    ORDER BY jr_req_upd_dt DESC
  `;
}

function getMonthInfo(monthKey: string) {
  const [yearText, monthText] = monthKey.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const leadingCells = firstDay.getDay();
  const totalCells = Math.ceil((leadingCells + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: totalCells }, (_, index) => {
    const day = index - leadingCells + 1;

    if (day < 1 || day > daysInMonth) {
      return {
        key: `blank-${index}`,
        dateKey: "",
        day: "",
      };
    }

    return {
      key: `${monthKey}-${pad2(day)}`,
      dateKey: `${monthKey}-${pad2(day)}`,
      day: day.toString(),
    };
  });

  return {
    year,
    month,
    startDate: `${monthKey}-01`,
    endDate: shiftMonth(monthKey, 1) + "-01",
    cells,
  };
}

function parseDraftTaskData(draft: DraftTaskItem) {
  try {
    const data = draft.jr_req_draft_data ? JSON.parse(draft.jr_req_draft_data) as Partial<{
      workType: string;
      machineCode: string;
      requesterName: string;
    }> : {};

    return {
      workType: data.workType ?? draft.jr_req_work_type ?? "",
      machineCode: data.machineCode ?? draft.jr_req_mc_code ?? "",
      requesterName: data.requesterName ?? draft.jr_req_emp_name ?? "",
    };
  } catch {
    return {
      workType: draft.jr_req_work_type ?? "",
      machineCode: draft.jr_req_mc_code ?? "",
      requesterName: draft.jr_req_emp_name ?? "",
    };
  }
}

function groupByDate(items: JrCalendarItem[]) {
  const map = new Map<string, JrCalendarItem[]>();

  for (const item of items) {
    const list = map.get(item.jr_req_date) ?? [];
    list.push(item);
    map.set(item.jr_req_date, list);
  }

  return map;
}

function normalizeMonth(value: string, createdJrNo: string, currentDate: string) {
  if (/^\d{4}-\d{2}$/.test(value)) {
    return value;
  }

  if (/^\d{4}-\d{2}-\d{2}-\d{3}$/.test(createdJrNo)) {
    return createdJrNo.slice(0, 7);
  }

  return currentDate.slice(0, 7);
}

function normalizeDate(
  value: string,
  createdJrNo: string,
  monthKey: string,
  currentDate: string,
) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  if (/^\d{4}-\d{2}-\d{2}-\d{3}$/.test(createdJrNo)) {
    return createdJrNo.slice(0, 10);
  }

  if (currentDate.startsWith(monthKey)) {
    return currentDate;
  }

  return `${monthKey}-01`;
}

function shiftMonth(monthKey: string, offset: number) {
  const [yearText, monthText] = monthKey.split("-");
  const date = new Date(Number(yearText), Number(monthText) - 1 + offset, 1);

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function getBangkokDateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";

  return `${year}-${month}-${day}`;
}

function getBangkokMonthKey() {
  return getBangkokDateKey().slice(0, 7);
}

function formatThaiDate(dateKey: string) {
  const [yearText, monthText, dayText] = dateKey.split("-");
  const monthIndex = Number(monthText) - 1;

  return `${Number(dayText)} ${monthNames[monthIndex]} ${Number(yearText) + 543}`;
}

function getStatusClass(color: string | null) {
  switch (color) {
    case "gray":
    case "slate":
      return "bg-slate-200 text-slate-800";
    case "zinc":
      return "bg-zinc-200 text-zinc-800";
    case "green":
      return "bg-green-100 text-green-800";
    case "emerald":
      return "bg-emerald-100 text-emerald-800";
    case "teal":
      return "bg-teal-100 text-teal-800";
    case "red":
      return "bg-red-100 text-red-800";
    case "rose":
      return "bg-rose-100 text-rose-800";
    case "blue":
      return "bg-blue-100 text-blue-800";
    case "amber":
      return "bg-amber-100 text-amber-800";
    case "orange":
      return "bg-orange-100 text-orange-800";
    case "yellow":
      return "bg-yellow-100 text-yellow-800";
    case "purple":
      return "bg-purple-100 text-purple-800";
    default:
      return "bg-slate-200 text-slate-800";
  }
}

function getEventClass(color: string | null) {
  switch (color) {
    case "gray":
    case "slate":
      return "border-slate-200 bg-slate-50 text-slate-900";
    case "zinc":
      return "border-zinc-200 bg-zinc-50 text-zinc-900";
    case "green":
      return "border-green-200 bg-green-50 text-green-900";
    case "emerald":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "teal":
      return "border-teal-200 bg-teal-50 text-teal-900";
    case "red":
      return "border-red-200 bg-red-50 text-red-900";
    case "rose":
      return "border-rose-200 bg-rose-50 text-rose-900";
    case "blue":
      return "border-blue-200 bg-blue-50 text-blue-900";
    case "amber":
      return "border-amber-200 bg-amber-50 text-amber-900";
    case "orange":
      return "border-orange-200 bg-orange-50 text-orange-900";
    case "yellow":
      return "border-yellow-200 bg-yellow-50 text-yellow-900";
    case "purple":
      return "border-purple-200 bg-purple-50 text-purple-900";
    default:
      return "border-slate-200 bg-white text-slate-900";
  }
}

function formatFileSize(size: bigint) {
  const value = Number(size);

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function paginate<T>(items: T[], requestedPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(requestedPage, 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    page,
    totalPages,
    items: items.slice(start, start + pageSize),
  };
}

function getVisiblePages(page: number, totalPages: number) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);

  for (let item = start; item <= end; item += 1) {
    pages.add(item);
  }

  const sortedPages = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | "dots"> = [];

  for (const item of sortedPages) {
    const previous = result[result.length - 1];

    if (typeof previous === "number" && item - previous > 1) {
      result.push("dots");
    }

    result.push(item);
  }

  return result;
}

function getPositiveInt(value: string, fallback: number) {
  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function getValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function pad2(value: number) {
  return value.toString().padStart(2, "0");
}
