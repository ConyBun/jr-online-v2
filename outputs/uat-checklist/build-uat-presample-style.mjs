import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = path.resolve("outputs/uat-checklist");
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();

const C = {
  navy: "#17365D",
  blue: "#2F75B5",
  header: "#1F4E78",
  section: "#FFF2CC",
  passCol: "#C6EFCE",
  grid: "#BFBFBF",
  white: "#FFFFFF",
  teal: "#008080",
  purple: "#7030A0",
  brown: "#7F6000",
  black: "#000000",
};

const groups = [
  {
    title: "1. เข้าสู่ระบบและสิทธิ์ผู้ใช้ (Login / Role)",
    category: "1. Login & Role",
    rows: [
      ["TC-01", "Login ด้วย LDAP user ถูกต้อง", "1. เปิด URL ระบบ JR Online\n2. กรอก Username/Password ที่ถูกต้อง\n3. กด Login", "ทุก Role", "เข้าสู่หน้า Main ได้ แสดงชื่อผู้ใช้และเมนูตามสิทธิ์", ""],
      ["TC-02", "Login ด้วยรหัสผิด", "1. เปิดหน้า Login\n2. กรอก password ไม่ถูกต้อง\n3. กด Login", "ทุก Role", "ระบบไม่ให้เข้าใช้งาน และแสดงข้อความผิดพลาดโดยไม่เปิดเผยรายละเอียดระบบ", ""],
      ["TC-03", "ตรวจเมนูตามบทบาท", "1. Login ด้วย requester/approver/dispatcher/technician/admin\n2. ตรวจเมนูด้านข้างและปุ่ม action", "ทุก Role", "ผู้ใช้เห็นเฉพาะเมนูและ action ที่ตรงกับ role", "ตรวจ jr_role_user"],
      ["TC-04", "Logout และเข้า protected page ซ้ำ", "1. Login สำเร็จ\n2. กด Logout\n3. เปิด URL หน้า My JR หรือ Approval อีกครั้ง", "ทุก Role", "session ถูกล้าง และระบบพากลับหน้า Login", ""],
    ],
  },
  {
    title: "2. สร้างและบันทึก JR (Create / Draft)",
    category: "2. Create JR",
    rows: [
      ["TC-05", "เปิดหน้า Create JR", "1. Login เป็น requester\n2. เข้าเมนู Create JR\n3. ตรวจข้อมูล requester และฟอร์ม", "Requester", "ฟอร์มโหลดครบ มีข้อมูลผู้แจ้งงานและช่องกรอกพร้อมใช้งาน", ""],
      ["TC-06", "บันทึกร่าง JR", "1. กรอกข้อมูลบางส่วน\n2. กด Save Draft\n3. กลับไปเปิดจาก My JR", "Requester", "ระบบบันทึก Draft และเปิดกลับมาแก้ไขต่อได้", "สถานะ Draft"],
      ["TC-07", "Submit JR ข้อมูลครบ", "1. กรอก requester, cost center, วันที่, work type, approver, detail\n2. กด Submit\n3. ตรวจเลข JR", "Requester", "ระบบออก JR No. ถูกต้องและสถานะเป็น Wait Approve", "10/101 -> 20/201"],
      ["TC-08", "Validate ช่องบังคับ", "1. เว้นช่องบังคับ เช่น approver หรือ work detail\n2. กด Submit", "Requester", "ระบบแจ้งเตือนช่องที่ขาด และไม่สร้าง JR", ""],
      ["TC-09", "Budget No. เกิน 12 ตัว", "1. กรอก Budget No. มากกว่า 12 ตัว\n2. กด Submit", "Requester", "ระบบไม่บันทึกและแจ้ง validation ชัดเจน", ""],
      ["TC-10", "ค้นหา Machine / Problem / Cost Element", "1. ใช้ lookup ในฟอร์ม\n2. เลือกรายการจาก master\n3. Submit หรือ Preview", "Requester", "code/name/detail แสดงถูกต้องและถูกบันทึกกับ JR", "mc_mstr, pbm_mstr, ac_mstr"],
    ],
  },
  {
    title: "3. ไฟล์แนบและ Preview JR",
    category: "3. Attachment",
    rows: [
      ["TC-11", "แนบไฟล์ PDF/JPG/PNG", "1. Upload ไฟล์ที่อนุญาต\n2. Submit JR\n3. เปิด Preview JR", "Requester", "ไฟล์แนบแสดงในรายการและเปิดดูได้", "ต่อไฟล์ไม่เกิน 10 MB"],
      ["TC-12", "ปฏิเสธไฟล์ชนิดไม่อนุญาต", "1. Upload ไฟล์นามสกุลอื่นหรือไฟล์ปลอม\n2. ตรวจผล", "Requester", "ระบบปฏิเสธไฟล์และไม่ผูกไฟล์กับ JR", "ตรวจ file signature"],
      ["TC-13", "สิทธิ์เปิดไฟล์แนบ", "1. เปิด attachment ด้วย user ที่เกี่ยวข้อง\n2. เปิด attachment ด้วย user ที่ไม่เกี่ยวข้อง", "ทุก Role", "user ที่เกี่ยวข้องเปิดได้ ส่วน user ที่ไม่เกี่ยวข้องถูกปฏิเสธ", "Security"],
      ["TC-14", "Preview / Print JR", "1. เปิดหน้า Preview JR\n2. ตรวจข้อมูลทั้งหมด\n3. กด Print", "ทุก Role", "ข้อมูล JR, approver, status, attachment แสดงครบและพิมพ์ได้", ""],
    ],
  },
  {
    title: "4. My JR และการแก้ไขจาก Revise",
    category: "4. My JR / Revise",
    rows: [
      ["TC-15", "ดูรายการ My JR", "1. Login requester\n2. เข้า My JR\n3. ตรวจรายการ Draft/Submitted/Revise", "Requester", "แสดงเฉพาะ JR ที่เกี่ยวข้องกับผู้ใช้และสถานะถูกต้อง", ""],
      ["TC-16", "Recall / Remind Approval", "1. เปิด JR ที่รออนุมัติ\n2. ทดสอบ Recall หรือ Remind ตามปุ่มที่มี", "Requester", "ระบบเปลี่ยนสถานะหรือส่งอีเมลเตือนได้ถูกต้อง", "ถ้าเปิดใช้ action"],
      ["TC-17", "เปิด JR ที่ถูกส่งกลับแก้ไข", "1. Approver กด Revise\n2. Requester เปิดรายการที่สถานะ Revise", "Requester", "ฟอร์มแสดงข้อมูลเดิม สามารถแก้ไขต่อได้", ""],
      ["TC-18", "Resubmit หลังแก้ไข", "1. แก้ข้อมูล/เพิ่มไฟล์แนบ\n2. กด Submit อีกครั้ง", "Requester", "JR กลับไป Wait Approve และ revision/log ถูกบันทึก", ""],
    ],
  },
  {
    title: "5. อนุมัติ JR (Approval / Email Link)",
    category: "5. Approval",
    rows: [
      ["TC-19", "Approver เห็นงานที่ต้องอนุมัติ", "1. Login approver ลำดับแรก\n2. เข้า Approval JR", "Approver", "เห็นเฉพาะ JR ที่ตนเป็น current approver", ""],
      ["TC-20", "Approve ตามลำดับ", "1. Approver 1 กด Approve\n2. Approver 2 Login ตรวจรายการ\n3. Approver สุดท้ายกด Approve", "Approver", "อนุมัติเป็นลำดับ และเมื่อครบแล้ว JR เป็น Wait Assign", "20/201 -> 30/301"],
      ["TC-21", "Revise พร้อมเหตุผล", "1. Approver กด Revise\n2. กรอก remark\n3. ตรวจ My JR requester", "Approver", "JR เปลี่ยนเป็น Revise และ requester แก้ไขได้", ""],
      ["TC-22", "Reject พร้อมเหตุผล", "1. Approver กด Reject\n2. กรอก remark", "Approver", "JR เปลี่ยนเป็น Rejected และ flow อนุมัติจบ", "20/230"],
      ["TC-23", "Approve ผ่าน Email Link", "1. เปิดอีเมลอนุมัติ\n2. กด Approve/Open JR\n3. ตรวจสถานะ", "Approver", "ลิงก์ใช้งานได้และเปลี่ยนสถานะเหมือนหน้าเว็บ", "APP_BASE_URL"],
      ["TC-24", "Token ผิดหรือใช้ซ้ำ", "1. เปิด token ที่หมดอายุ/ผิด/เคยใช้แล้ว\n2. ตรวจผล", "Approver", "ระบบปฏิเสธ token และไม่เปลี่ยนสถานะ JR", "Security"],
    ],
  },
  {
    title: "6. มอบหมายงานและช่างรับงาน (Assignment / Technician)",
    category: "6. Assignment",
    rows: [
      ["TC-25", "Dispatcher เห็น JR รอมอบหมาย", "1. Login dispatcher/admin\n2. เข้า Assigned JR", "Dispatcher", "เห็น JR สถานะ Wait Assign ที่อนุมัติครบแล้ว", ""],
      ["TC-26", "Assign ช่างตาม Unit/Team", "1. เลือก M/UT/ENG\n2. เลือก Team และ Technician\n3. กด Assign", "Dispatcher", "สร้าง assignment และ JR เป็น Wait Accept", "40/401"],
      ["TC-27", "จำกัดสิทธิ์มอบหมายข้าม Team", "1. Login dispatcher team หนึ่ง\n2. ลอง assign ช่าง team อื่น", "Dispatcher", "ระบบปฏิเสธการมอบหมายข้าม team", "C_NE1/C_HK1/C_NK1/C_NK2"],
      ["TC-28", "Technician Accept", "1. Login technician ที่ถูก assign\n2. เปิดงาน\n3. กด Accept", "Technician", "assignment เป็น Accepted และเมื่อครบทุก unit JR เป็น Accepted", "40/410"],
      ["TC-29", "Technician Reject", "1. Login technician\n2. กด Reject พร้อมเหตุผล", "Technician", "JR กลับเป็น Wait Assign เพื่อให้ dispatcher มอบหมายใหม่", "30/301"],
      ["TC-30", "เพิ่มสมาชิกทีมช่าง", "1. Technician เปิดงานที่รับแล้ว\n2. เพิ่ม team member\n3. ตรวจ preview/whoCanRead", "Technician", "สมาชิกทีมถูกบันทึกและมีสิทธิ์อ่าน JR", ""],
      ["TC-31", "รับ/ปฏิเสธผ่าน Email Assignment", "1. เปิดอีเมลมอบหมายงาน\n2. กด Accept หรือ Reject\n3. ตรวจสถานะ", "Technician", "ลิงก์อีเมลทำงานถูกต้องและ token ปลอดภัย", ""],
    ],
  },
  {
    title: "7. CMMS และการปิดงาน",
    category: "7. CMMS",
    rows: [
      ["TC-32", "ส่งข้อมูลเข้า CMMS หลังรับงาน", "1. ให้ช่าง accept ครบ\n2. ตรวจข้อมูลฝั่ง integration/CMMS", "IT/CMMS", "ข้อมูล JR พร้อมส่งหรือถูกส่งไป CMMS ตาม mapping", "ขึ้นกับ integration ที่เปิดใช้"],
      ["TC-33", "CMMS ส่งสถานะ Closed กลับ", "1. เรียก status sync ด้วยข้อมูลปิดงาน\n2. เปิด JR ในระบบ", "IT/CMMS", "JR เปลี่ยนเป็น Closed seq 90 / seq sup 999", ""],
      ["TC-34", "แสดง Closed ทุกหน้าที่เกี่ยวข้อง", "1. เปิด My JR / Assigned / Preview\n2. ตรวจสถานะหลัง sync", "ทุก Role", "สถานะ Closed แสดงสอดคล้องกันทุกหน้า", ""],
    ],
  },
  {
    title: "8. Admin, Master Data และความปลอดภัย",
    category: "8. Admin / Security",
    rows: [
      ["TC-35", "Admin จัดการ Role User", "1. Login admin\n2. เปิด Admin Users\n3. เพิ่ม/แก้/ปิด role", "Admin", "บันทึก role ได้และสิทธิ์มีผลตามที่ตั้งค่า", "jr_role_user"],
      ["TC-36", "ทดสอบ SMTP จากหน้า Admin", "1. เปิด Mail Test\n2. ส่งอีเมลทดสอบ", "Admin", "ส่งอีเมลออกได้ หรือแจ้ง error ที่เข้าใจได้", ""],
      ["TC-37", "Unauthorized access JR", "1. ใช้ user ไม่เกี่ยวข้องเปิด URL preview JR โดยตรง\n2. ตรวจผล", "ทุก Role", "ระบบไม่แสดงข้อมูล JR ที่ไม่มีสิทธิ์", "jr_req_whoCanRead"],
      ["TC-38", "ป้องกัน script ในช่องกรอก", "1. กรอก HTML/script ใน detail หรือ remark\n2. เปิด preview/email", "ทุก Role", "ข้อความไม่ถูก execute และไม่ทำให้หน้าเว็บเสีย", "XSS"],
      ["TC-39", "Error response API", "1. เรียก API ด้วยข้อมูลผิดรูปแบบ\n2. ตรวจ response", "IT/Admin", "ระบบตอบ error แบบไม่เปิดเผย stack trace", ""],
      ["TC-40", "Responsive / Browser", "1. เปิด Chrome/Edge\n2. ทดสอบจอ desktop และ mobile width", "ทุก Role", "หน้าจออ่านง่าย ปุ่มไม่ทับกัน และใช้งานได้ครบ", ""],
    ],
  },
];

const rows = [];
for (const group of groups) {
  rows.push({ section: group.title });
  for (const row of group.rows) {
    rows.push({ values: [row[0], group.category, row[1], row[2], row[3], row[4], "", row[5]] });
  }
}

const sheet = workbook.worksheets.add("UAT Test List");
sheet.showGridLines = false;
sheet.getRange("A1:H1").merge();
sheet.getRange("A1").values = [["UAT Test List - ระบบ JR Online"]];
sheet.getRange("A1").format = {
  fill: C.navy,
  font: { bold: true, color: C.white, size: 14 },
  verticalAlignment: "middle",
};
sheet.getRange("A2:H2").merge();
sheet.getRange("A2").values = [["JR Online  |  Flow: Create Request > Draft > Approval > Assignment > Technician > CMMS  |  วันที่ทดสอบ: __________________"]];
sheet.getRange("A2").format = {
  fill: C.blue,
  font: { color: C.white, size: 10 },
};
sheet.getRange("A4:B4").merge();
sheet.getRange("A4").values = [["สัญลักษณ์ Role:"]];
sheet.getRange("C4").values = [["Requester"]];
sheet.getRange("D4").values = [["ผู้แจ้งงาน / ผู้สร้าง JR"]];
sheet.getRange("E4").values = [["Approver"]];
sheet.getRange("F4").values = [["ผู้อนุมัติ"]];
sheet.getRange("G4").values = [["Dispatcher / Technician"]];
sheet.getRange("H4").values = [["ผู้มอบหมาย / ช่าง"]];
sheet.getRange("A4:H4").format = {
  font: { size: 9 },
  verticalAlignment: "middle",
  wrapText: true,
};
sheet.getRange("C4").format.font = { bold: true, color: C.teal, size: 9 };
sheet.getRange("E4").format.font = { bold: true, color: C.brown, size: 9 };
sheet.getRange("G4").format.font = { bold: true, color: C.purple, size: 9 };

const headers = [["TC#", "หมวดหมู่", "รายการทดสอบ", "ขั้นตอนการทดสอบ", "Role", "ผลที่คาดหวัง", "ผ่าน/ไม่ผ่าน", "หมายเหตุ"]];
sheet.getRange("A6:H6").values = headers;
sheet.getRange("A6:H6").format = {
  fill: C.header,
  font: { bold: true, color: C.white, size: 10 },
  horizontalAlignment: "center",
  verticalAlignment: "middle",
  wrapText: true,
  borders: { preset: "all", style: "thin", color: C.grid },
};

let r = 7;
for (const item of rows) {
  if (item.section) {
    sheet.getRange(`A${r}:H${r}`).merge();
    sheet.getRange(`A${r}`).values = [[item.section]];
    sheet.getRange(`A${r}:H${r}`).format = {
      fill: C.section,
      font: { bold: true, color: C.navy, size: 9 },
      borders: { preset: "all", style: "thin", color: C.grid },
    };
    r += 1;
    continue;
  }

  sheet.getRange(`A${r}:H${r}`).values = [item.values];
  sheet.getRange(`A${r}:H${r}`).format = {
    font: { size: 9, color: C.black },
    verticalAlignment: "top",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: C.grid },
  };
  sheet.getRange(`A${r}`).format.font = { bold: true, color: C.blue, size: 9 };
  sheet.getRange(`A${r}`).format.horizontalAlignment = "center";
  sheet.getRange(`E${r}`).format.font = { bold: true, color: roleColor(item.values[4]), size: 9 };
  sheet.getRange(`E${r}`).format.horizontalAlignment = "center";
  sheet.getRange(`G${r}`).format.fill = C.passCol;
  r += 1;
}

sheet.getRange("A:A").format.columnWidth = 8;
sheet.getRange("B:B").format.columnWidth = 18;
sheet.getRange("C:C").format.columnWidth = 30;
sheet.getRange("D:D").format.columnWidth = 44;
sheet.getRange("E:E").format.columnWidth = 16;
sheet.getRange("F:F").format.columnWidth = 40;
sheet.getRange("G:G").format.columnWidth = 14;
sheet.getRange("H:H").format.columnWidth = 24;
sheet.getRange("A1:H2").format.rowHeight = 24;
sheet.getRange("A6:H6").format.rowHeight = 26;
sheet.freezePanes.freezeRows(6);

const summary = workbook.worksheets.add("Summary");
summary.showGridLines = false;
summary.getRange("A1:F1").merge();
summary.getRange("A1").values = [["สรุปผลการทดสอบ UAT - JR Online"]];
summary.getRange("A1").format = {
  fill: C.navy,
  font: { bold: true, color: C.white, size: 14 },
};
summary.getRange("A2:F2").merge();
summary.getRange("A2").values = [["Test Date: _________________    Tester: _________________    Approved by: _________________"]];
summary.getRange("A2").format = { fill: C.blue, font: { color: C.white, size: 10 } };
summary.getRange("A4:F4").values = [["หมวดหมู่", "จำนวน TC", "ผ่าน", "ไม่ผ่าน", "% ผ่าน", "หมายเหตุ"]];
summary.getRange("A4:F4").format = {
  fill: C.header,
  font: { bold: true, color: C.white },
  horizontalAlignment: "center",
  borders: { preset: "all", style: "thin", color: C.grid },
};
const summaryRows = groups.map((g) => [g.category, g.rows.length, "", "", "-", ""]);
summaryRows.push(["รวม", groups.reduce((sum, g) => sum + g.rows.length, 0), 0, 0, "-", ""]);
summary.getRangeByIndexes(4, 0, summaryRows.length, 6).values = summaryRows;
summary.getRangeByIndexes(4, 0, summaryRows.length, 6).format = {
  font: { size: 10 },
  borders: { preset: "all", style: "thin", color: C.grid },
  wrapText: true,
};
summary.getRange(`A${summaryRows.length + 4}:F${summaryRows.length + 4}`).format = {
  fill: C.section,
  font: { bold: true },
  borders: { preset: "all", style: "thin", color: C.grid },
};
summary.getRange("A:A").format.columnWidth = 28;
summary.getRange("B:E").format.columnWidth = 12;
summary.getRange("F:F").format.columnWidth = 28;

const status = workbook.worksheets.add("status");
status.showGridLines = false;
status.getRange("A1:A2").values = [["ผ่าน"], ["ไม่ผ่าน"]];
status.getRange("A1:A2").format = {
  borders: { preset: "all", style: "thin", color: C.grid },
  font: { size: 10 },
};
status.getRange("A:A").format.columnWidth = 14;

for (const name of ["UAT Test List", "Summary", "status"]) {
  const preview = await workbook.render({ sheetName: name, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(path.join(outputDir, `presample-style-${name.replace(/\\W+/g, "-")}.png`), new Uint8Array(await preview.arrayBuffer()));
}

console.log((await workbook.inspect({
  kind: "table",
  range: "UAT Test List!A1:H20",
  include: "values",
  tableMaxRows: 20,
  tableMaxCols: 8,
  maxChars: 5000,
})).ndjson);
console.log((await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  maxChars: 1000,
})).ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(path.join(outputDir, "JR_Online_UAT_TestList_SampleStyle.xlsx"));

function roleColor(role) {
  if (role.includes("Requester")) return C.teal;
  if (role.includes("Approver")) return C.brown;
  if (role.includes("Dispatcher") || role.includes("Technician")) return C.purple;
  if (role.includes("Admin")) return C.brown;
  return C.purple;
}
