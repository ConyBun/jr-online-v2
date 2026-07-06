import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = path.resolve("outputs/uat-checklist");
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();

const palette = {
  ink: "#161A1D",
  maroon: "#8A1538",
  red: "#B91C1C",
  rose: "#FCE7F3",
  gray: "#F3F4F6",
  line: "#D1D5DB",
  green: "#DCFCE7",
  amber: "#FEF3C7",
  blue: "#E0F2FE",
  white: "#FFFFFF",
};

const cases = [
  ["AUTH-01", "Login & Session", "LDAP login success", "Requester/All", "Critical", "Login with valid LDAP user and verify user identity, department, and role-based menu.", "User reaches Main page; menu and profile are correct.", "Pass/Fail", "", "", ""],
  ["AUTH-02", "Login & Session", "Invalid credential handling", "Requester/All", "High", "Try wrong password and inactive/unknown user.", "System blocks access and shows safe error message.", "Pass/Fail", "", "", ""],
  ["AUTH-03", "Login & Session", "Logout and protected route", "Requester/All", "High", "Logout then open My JR, Approval, or Assigned URL directly.", "Session is cleared and user is redirected to login.", "Pass/Fail", "", "", ""],
  ["REQ-01", "Create JR", "Open create form", "Requester", "Critical", "Open Create JR and verify requester fields, lookup widgets, and required inputs.", "Form is usable and prefilled data is correct.", "Pass/Fail", "", "", ""],
  ["REQ-02", "Create JR", "Submit complete JR", "Requester", "Critical", "Create JR with requester, cost center, need date, work type, approver, ranking, work detail, and operation status.", "JR No. is generated; status becomes WAIT_APPROVE / 20 / 201.", "Pass/Fail", "", "", ""],
  ["REQ-03", "Create JR", "Required field validation", "Requester", "Critical", "Submit with missing required fields.", "System prevents submit and identifies missing fields.", "Pass/Fail", "", "", ""],
  ["REQ-04", "Create JR", "Master lookup correctness", "Requester", "High", "Search and select machine, problem, cost element, employee requester.", "Selected codes and names are saved and shown in preview/email.", "Pass/Fail", "", "", ""],
  ["REQ-05", "Create JR", "Budget no length", "Requester", "Medium", "Enter Budget No. longer than 12 characters.", "Validation blocks save/submit.", "Pass/Fail", "", "", ""],
  ["DRF-01", "Draft", "Save draft with partial data", "Requester", "Critical", "Save partial JR as draft and reopen from My JR.", "Draft data is restored with status DRAFT.", "Pass/Fail", "", "", ""],
  ["DRF-02", "Draft", "Submit draft", "Requester", "Critical", "Open saved draft, complete required fields, then submit.", "Draft converts to JR with new JR No. and WAIT_APPROVE status.", "Pass/Fail", "", "", ""],
  ["DRF-03", "Draft", "Delete draft", "Requester/Admin", "High", "Delete active draft from My JR.", "Draft disappears; temp attachment metadata is cleaned.", "Pass/Fail", "", "", ""],
  ["ATT-01", "Attachment", "Allowed files", "Requester", "Critical", "Upload PDF, JPG, PNG within size limits and submit.", "Files are accepted, moved to JR folder, and shown in preview.", "Pass/Fail", "", "", ""],
  ["ATT-02", "Attachment", "Disallowed or spoofed file", "Requester", "Critical", "Upload unsupported extension or mismatched signature.", "System rejects file and does not store it as JR attachment.", "Pass/Fail", "", "", ""],
  ["ATT-03", "Attachment", "Attachment authorization", "Unauthorized user", "Critical", "Open attachment URL using user unrelated to JR.", "System denies access.", "Pass/Fail", "", "", ""],
  ["MY-01", "My JR", "Requester list visibility", "Requester", "High", "Open My JR after draft, submit, revise, reject, closed cases.", "Only readable JR records are shown with correct status.", "Pass/Fail", "", "", ""],
  ["MY-02", "My JR", "Recall and reminder", "Requester", "Medium", "Use recall/remind approval actions when available.", "Status/email/log behavior is correct.", "Pass/Fail", "", "", ""],
  ["APR-01", "Approval", "Pending queue", "Approver", "Critical", "Login as current approver and open approval queue.", "Only current-step pending approvals are visible.", "Pass/Fail", "", "", ""],
  ["APR-02", "Approval", "Sequential approve", "Approver", "Critical", "Approve step 1, then approve final step.", "Next approver receives pending task; final approve moves JR to WAIT_ASSIGN / 30 / 301.", "Pass/Fail", "", "", ""],
  ["APR-03", "Approval", "Revise", "Approver", "Critical", "Return JR for revision with remark.", "JR changes to REVISE; requester can edit and resubmit.", "Pass/Fail", "", "", ""],
  ["APR-04", "Approval", "Reject", "Approver", "Critical", "Reject JR with remark.", "JR changes to REJECTED / 20 / 230 and approval flow ends.", "Pass/Fail", "", "", ""],
  ["APR-05", "Approval Email", "Email approve link", "Approver", "Critical", "Use approval email Approve/Open JR links.", "Token works once and updates status correctly.", "Pass/Fail", "", "", ""],
  ["APR-06", "Approval Email", "Invalid token", "Approver/Security", "High", "Open expired, wrong, or reused token.", "System blocks token and does not update JR.", "Pass/Fail", "", "", ""],
  ["REV-01", "Revise", "Requester resubmit", "Requester", "Critical", "Edit REVISE JR, optionally add attachment, then resubmit.", "Revision/log updates; approval sequence restarts.", "Pass/Fail", "", "", ""],
  ["ASN-01", "Assignment", "Dispatcher queue", "Dispatcher/Admin", "Critical", "Open assignment page after approval completes.", "WAIT_ASSIGN JR appears for authorized dispatcher/admin.", "Pass/Fail", "", "", ""],
  ["ASN-02", "Assignment", "Assign one or more units", "Dispatcher/Admin", "Critical", "Assign M/UT/ENG technicians with team code.", "jr_assign records are created; JR becomes WAIT_ACCEPT / 40 / 401.", "Pass/Fail", "", "", ""],
  ["ASN-03", "Assignment", "Team restriction", "Dispatcher", "High", "Dispatcher tries assigning technician outside allowed team.", "System denies cross-team assignment.", "Pass/Fail", "", "", ""],
  ["ASN-04", "Assignment", "Edit assignment detail", "Dispatcher/Admin", "Medium", "Edit work detail after approval/assignment.", "Detail changes are saved and audit log is recorded.", "Pass/Fail", "", "", ""],
  ["TEC-01", "Technician", "Assigned work visibility", "Technician", "Critical", "Login as assigned technician.", "Assigned JR appears in technician queue.", "Pass/Fail", "", "", ""],
  ["TEC-02", "Technician", "Accept assignment", "Technician", "Critical", "Accept assigned job.", "Assignment becomes ACCEPTED; JR becomes ACCEPTED / 40 / 410 after all assignments accepted.", "Pass/Fail", "", "", ""],
  ["TEC-03", "Technician", "Reject assignment", "Technician", "Critical", "Reject assigned job with reason.", "JR returns to WAIT_ASSIGN / 30 / 301 for reassignment.", "Pass/Fail", "", "", ""],
  ["TEC-04", "Technician", "Add team members", "Technician/Admin", "High", "Add active team members to accepted/assigned work.", "Team records are saved and who-can-read is updated.", "Pass/Fail", "", "", ""],
  ["TEC-05", "Assignment Email", "Accept/reject by email", "Technician", "High", "Use assignment email links.", "Action works with valid token; invalid token is rejected.", "Pass/Fail", "", "", ""],
  ["CMMS-01", "CMMS", "CMMS handoff readiness", "IT/CMMS", "Critical", "After technicians accept, verify integration data/mapping.", "JR data is available/sent according to CMMS mapping.", "Pass/Fail", "", "", ""],
  ["CMMS-02", "CMMS", "Closed sync", "IT/CMMS", "Critical", "Send closed status from CMMS/status-sync.", "JR status becomes CLOSED / 90 / 999.", "Pass/Fail", "", "", ""],
  ["CMMS-03", "CMMS", "Closed display", "Requester/Dispatcher", "High", "Open My JR, Assigned JR, and Preview after closed sync.", "Closed status is consistent across UI.", "Pass/Fail", "", "", ""],
  ["ADM-01", "Admin", "Role user management", "Admin", "Critical", "Add/edit/deactivate admin, dispatcher, technician roles.", "Role changes save correctly and affect menu/action visibility.", "Pass/Fail", "", "", ""],
  ["ADM-02", "Admin", "Mail test", "Admin", "Medium", "Send mail from admin mail-test page.", "SMTP success/failure is visible and understandable.", "Pass/Fail", "", "", ""],
  ["SEC-01", "Security", "Unauthorized JR access", "Unauthorized user", "Critical", "Open preview or API for unrelated JR.", "System blocks or hides protected information.", "Pass/Fail", "", "", ""],
  ["SEC-02", "Security", "Input safety", "All roles", "High", "Enter HTML/script in detail/remark fields.", "Content is displayed safely and not executed.", "Pass/Fail", "", "", ""],
  ["SEC-03", "Security", "Safe API errors", "IT/Admin", "High", "Send malformed API requests.", "Response format is consistent and stack traces are not exposed.", "Pass/Fail", "", "", ""],
  ["UI-01", "UI/UX", "Mobile and browser", "All roles", "Medium", "Test Chrome/Edge desktop and narrow/mobile viewport.", "No overlapping text; key buttons remain usable.", "Pass/Fail", "", "", ""],
  ["UI-02", "UI/UX", "Print/PDF preview", "All roles", "Medium", "Open preview and print.", "Important JR data is readable and not clipped.", "Pass/Fail", "", "", ""],
];

const roles = [
  ["Requester", "สร้าง JR, Draft, Submit, My JR, Revise", "มีข้อมูล emp_mstr, cost center, email"],
  ["Approver", "อนุมัติ, Revise, Reject, Email approval", "ต้องถูกใส่ใน approval sequence"],
  ["Dispatcher", "มอบหมายงานให้ M/UT/ENG ตาม team", "role DISPATCHER หรือ C_*"],
  ["Technician", "Accept/Reject งาน, เพิ่มทีม", "role MTN_*, UT_*, ENG_*"],
  ["Admin", "จัดการ role, mail test, override ที่อนุญาต", "JR_ADMIN_USERS หรือ role ADMIN"],
  ["Unauthorized user", "negative security tests", "ไม่ควรเห็น JR/attachment ที่ไม่เกี่ยวข้อง"],
];

const statuses = [
  ["DRAFT", 10, 101, "ร่าง"],
  ["WAIT_APPROVE", 20, 201, "รออนุมัติ"],
  ["REVISE", 20, 220, "ส่งกลับแก้ไข"],
  ["REJECTED", 20, 230, "ไม่อนุมัติ"],
  ["WAIT_ASSIGN", 30, 301, "รอมอบหมาย"],
  ["WAIT_ACCEPT", 40, 401, "รอช่างตอบรับ"],
  ["ACCEPTED", 40, 410, "รับงานแล้ว"],
  ["CLOSED", 90, 999, "ปิดงานจาก CMMS"],
];

function title(sheet, text, subtitle, lastCol) {
  sheet.showGridLines = false;
  sheet.getRange(`A1:${lastCol}1`).merge();
  sheet.getRange("A1").values = [[text]];
  sheet.getRange("A1").format = { fill: palette.ink, font: { bold: true, color: palette.white, size: 16 } };
  sheet.getRange(`A2:${lastCol}2`).merge();
  sheet.getRange("A2").values = [[subtitle]];
  sheet.getRange("A2").format = { fill: palette.maroon, font: { color: palette.white, size: 10 }, wrapText: true };
}

function header(range) {
  range.format = {
    fill: palette.ink,
    font: { bold: true, color: palette.white, size: 10 },
    horizontalAlignment: "center",
    verticalAlignment: "middle",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: palette.line },
  };
}

function body(range) {
  range.format = {
    font: { size: 10, color: palette.ink },
    verticalAlignment: "top",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: palette.line },
  };
}

const dash = workbook.worksheets.add("Dashboard");
title(dash, "JR Online UAT Control Dashboard", "ออกแบบใหม่สำหรับ JR Online: สรุป scope, readiness, execution status และประเด็นที่ต้องตามก่อน sign-off", "J");
dash.getRange("A4:J4").values = [["UAT Scope", "Total", "Critical", "High", "Medium", "Ready?", "Pass", "Fail", "Blocked", "Progress"]];
header(dash.getRange("A4:J4"));
dash.getRange("A5:J12").values = [
  ["Login & Session", 3, 1, 2, 0, "No", 0, 0, 0, "0%"],
  ["Create / Draft / Attachment", 11, 7, 3, 1, "No", 0, 0, 0, "0%"],
  ["Approval / Revise", 7, 6, 1, 0, "No", 0, 0, 0, "0%"],
  ["Assignment / Technician", 9, 6, 2, 1, "No", 0, 0, 0, "0%"],
  ["CMMS", 3, 2, 1, 0, "No", 0, 0, 0, "0%"],
  ["Admin / Security", 5, 2, 2, 1, "No", 0, 0, 0, "0%"],
  ["UI / Reporting", 2, 0, 0, 2, "No", 0, 0, 0, "0%"],
  ["Grand Total", cases.length, 24, 11, 7, "No", 0, 0, 0, "0%"],
];
body(dash.getRange("A5:J12"));
dash.getRange("A12:J12").format = { fill: palette.rose, font: { bold: true, color: palette.ink }, borders: { preset: "all", style: "thin", color: palette.line } };
dash.getRange("A14:J14").values = [["Sign-off Gate", "Owner", "Required Evidence", "Status", "Remark", "", "UAT Environment", "Value", "Checked", "Remark"]];
header(dash.getRange("A14:J14"));
dash.getRange("A15:J21").values = [
  ["Environment ready", "IT", "URL, DB, LDAP, SMTP, uploads", "Open", "", "", "APP_BASE_URL", "", "No", ""],
  ["Master data ready", "IT/Business", "Employee, machine, problem, cost element", "Open", "", "", "LDAP", "", "No", ""],
  ["Role users ready", "IT/Admin", "Requester, approver, dispatcher, technician, admin", "Open", "", "", "SMTP", "", "No", ""],
  ["Happy path passed", "Business", "Create > approve > assign > accept", "Open", "", "", "Database", "", "No", ""],
  ["Security checks passed", "IT", "Unauthorized JR/attachment/token tests", "Open", "", "", "uploads", "", "No", ""],
  ["CMMS checks passed", "IT/CMMS", "Closed sync / mapping confirmation", "Open", "", "", "CMMS", "", "No", ""],
  ["Business sign-off", "Business Owner", "No critical open defects", "Open", "", "", "UAT users", "", "No", ""],
];
body(dash.getRange("A15:J21"));
dash.getRange("A:J").format.columnWidth = 16;
dash.getRange("C:C").format.columnWidth = 34;
dash.getRange("E:E").format.columnWidth = 22;

const matrix = workbook.worksheets.add("Test Matrix");
title(matrix, "JR Online UAT Test Matrix", "รายการทดสอบออกแบบใหม่ตาม flow JR Online พร้อมช่องกรอกผล, tester, evidence และ defect reference", "K");
matrix.getRange("A4:K4").values = [["Case ID", "Module", "Scenario", "Role", "Priority", "Business Risk", "Acceptance Criteria", "Result", "Tester", "Evidence / Defect Ref", "Remark"]];
header(matrix.getRange("A4:K4"));
matrix.getRangeByIndexes(4, 0, cases.length, 11).values = cases;
body(matrix.getRangeByIndexes(4, 0, cases.length, 11));
matrix.freezePanes.freezeRows(4);
matrix.getRange("A:A").format.columnWidth = 11;
matrix.getRange("B:B").format.columnWidth = 20;
matrix.getRange("C:C").format.columnWidth = 28;
matrix.getRange("D:D").format.columnWidth = 18;
matrix.getRange("E:E").format.columnWidth = 12;
matrix.getRange("F:G").format.columnWidth = 44;
matrix.getRange("H:H").format.columnWidth = 13;
matrix.getRange("I:I").format.columnWidth = 16;
matrix.getRange("J:K").format.columnWidth = 24;
matrix.getRange(`H5:H${cases.length + 4}`).format.fill = palette.blue;

const log = workbook.worksheets.add("Execution Log");
title(log, "UAT Execution Log", "ใช้บันทึกรอบทดสอบจริง หลักฐาน และ defect ที่ต้อง retest", "I");
log.getRange("A4:I4").values = [["Run Date", "Case ID", "Tester", "Result", "Evidence Path", "Defect ID", "Severity", "Retest Date", "Close Remark"]];
header(log.getRange("A4:I4"));
log.getRange("A5:I34").values = Array.from({ length: 30 }, () => ["", "", "", "", "", "", "", "", ""]);
body(log.getRange("A5:I34"));
log.getRange("A:A").format.columnWidth = 14;
log.getRange("B:B").format.columnWidth = 12;
log.getRange("C:D").format.columnWidth = 16;
log.getRange("E:F").format.columnWidth = 28;
log.getRange("G:I").format.columnWidth = 16;

const data = workbook.worksheets.add("Test Data & Roles");
title(data, "UAT Test Data & Role Preparation", "ข้อมูลตั้งต้นที่ต้องเตรียมก่อนเริ่ม UAT เพื่อให้ flow ครบทุกบทบาท", "G");
data.getRange("A4:C4").values = [["Role / Data", "ใช้ทดสอบ", "หมายเหตุ"]];
header(data.getRange("A4:C4"));
data.getRangeByIndexes(4, 0, roles.length, 3).values = roles;
body(data.getRangeByIndexes(4, 0, roles.length, 3));
data.getRange("E4:G4").values = [["Master / Config", "Expected", "Remark"]];
header(data.getRange("E4:G4"));
data.getRange("E5:G14").values = [
  ["emp_mstr", "Requester/approver/technician identities and emails", ""],
  ["cc_mstr", "Cost center lookup", ""],
  ["mc_mstr", "Machine lookup", ""],
  ["pbm_mstr", "Problem lookup", ""],
  ["ac_mstr", "Cost element lookup", ""],
  ["jr_role_user", "Admin/dispatcher/technician roles", ""],
  ["APP_BASE_URL", "Email links point to UAT URL", ""],
  ["SMTP", "Approval and assignment email can be sent", ""],
  ["uploads", "Server process can write temp and JR files", ""],
  ["CMMS", "Closed status sync or mapping is agreed", ""],
];
body(data.getRange("E5:G14"));
data.getRange("A:G").format.columnWidth = 24;
data.getRange("B:B").format.columnWidth = 42;
data.getRange("F:F").format.columnWidth = 42;

const st = workbook.worksheets.add("Status Map");
title(st, "JR Status Map For UAT Verification", "ใช้ตรวจสถานะหลัง action สำคัญในแต่ละ flow", "E");
st.getRange("A4:E4").values = [["Status Code", "Seq", "Seq Sup", "Thai Label", "UAT Checkpoint"]];
header(st.getRange("A4:E4"));
st.getRangeByIndexes(4, 0, statuses.length, 4).values = statuses;
st.getRangeByIndexes(4, 4, statuses.length, 1).values = [
  ["หลังบันทึกร่าง"],
  ["หลัง Submit หรือ Resubmit"],
  ["หลัง Approver ส่งกลับแก้"],
  ["หลัง Approver Reject"],
  ["หลังอนุมัติครบ หรือช่าง Reject"],
  ["หลัง Dispatcher Assign"],
  ["หลัง Technician Accept ครบ"],
  ["หลัง CMMS ปิดงาน"],
];
body(st.getRangeByIndexes(4, 0, statuses.length, 5));
st.getRange("A:E").format.columnWidth = 20;
st.getRange("E:E").format.columnWidth = 34;

for (const name of ["Dashboard", "Test Matrix", "Execution Log", "Test Data & Roles", "Status Map"]) {
  const preview = await workbook.render({ sheetName: name, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(path.join(outputDir, `original-${name.replace(/[^a-zA-Z0-9]+/g, "-")}.png`), new Uint8Array(await preview.arrayBuffer()));
}

console.log((await workbook.inspect({
  kind: "table",
  range: "Test Matrix!A1:K18",
  include: "values",
  tableMaxRows: 18,
  tableMaxCols: 11,
  maxChars: 6000,
})).ndjson);
console.log((await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  maxChars: 1000,
})).ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(path.join(outputDir, "JR_Online_UAT_Workbook.xlsx"));
