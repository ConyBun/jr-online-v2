import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = path.resolve("outputs/uat-checklist");
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();

const theme = {
  ink: "#171717",
  maroon: "#7F1D1D",
  maroon2: "#991B1B",
  section: "#FDE68A",
  softRed: "#FEE2E2",
  softGreen: "#DCFCE7",
  softBlue: "#DBEAFE",
  softGray: "#F3F4F6",
  border: "#D1D5DB",
  white: "#FFFFFF",
};

const groups = [
  {
    title: "1. เข้าใช้งานระบบและตรวจเมนู",
    owner: "ผู้ใช้งานทุกบทบาท",
    items: [
      ["UAT-001", "หน้า Login", "Login ด้วยรหัสพนักงานจริง", "เปิดเว็บ JR Online > กรอก Username/Password > กด Login", "เข้าเมนูหลักได้ เห็นชื่อผู้ใช้ถูกต้อง และเมนูตรงกับสิทธิ์"],
      ["UAT-002", "หน้า Login", "ลองกรอกรหัสผ่านผิด", "กรอก Username ถูก แต่ Password ผิด > กด Login", "ระบบไม่ให้เข้าใช้งาน และขึ้นข้อความแจ้งเตือนที่เข้าใจได้"],
      ["UAT-003", "เมนูหลัง Login", "ตรวจเมนูตามบทบาท", "Login เป็น ผู้แจ้งงาน / ผู้อนุมัติ / ผู้มอบหมาย / ช่าง / Admin ทีละคน", "แต่ละคนเห็นเฉพาะเมนูที่ตัวเองควรใช้"],
      ["UAT-004", "ออกจากระบบ", "Logout แล้วลองเปิดหน้าเดิม", "กด Logout > เปิดหน้า My JR หรือ Approval อีกครั้ง", "ระบบให้ Login ใหม่ ไม่ค้าง user เดิม"],
    ],
  },
  {
    title: "2. สร้างใบ JR และบันทึกร่าง",
    owner: "ผู้แจ้งงาน",
    items: [
      ["UAT-005", "Create JR", "เปิดหน้าสร้าง JR", "เข้าเมนูสร้าง JR", "ฟอร์มเปิดได้ ข้อมูลผู้แจ้งงานแสดงถูกต้อง"],
      ["UAT-006", "Create JR", "กรอกข้อมูลครบแล้วส่ง JR", "กรอกข้อมูลหลักให้ครบ > กด Submit", "ระบบออกเลข JR และสถานะเป็น รออนุมัติ"],
      ["UAT-007", "Create JR", "เว้นช่องบังคับแล้วลองส่ง", "ลบข้อมูลสำคัญ เช่น ผู้อนุมัติ/รายละเอียดงาน > กด Submit", "ระบบแจ้งว่าต้องกรอกช่องไหน และไม่สร้าง JR"],
      ["UAT-008", "Create JR", "ค้นหาเครื่องจักร/ปัญหา/Cost Element", "กดค้นหาแต่ละช่อง > เลือกรายการ", "ข้อมูล code/name แสดงถูกต้องและติดไปกับ JR"],
      ["UAT-009", "Draft", "บันทึก JR เป็น Draft", "กรอกข้อมูลบางส่วน > กด Save Draft", "ระบบบันทึกร่างได้ และกลับมาแก้ต่อได้"],
      ["UAT-010", "Draft", "ส่ง JR จาก Draft", "เปิด Draft > กรอกข้อมูลครบ > กด Submit", "Draft เปลี่ยนเป็น JR จริงและรออนุมัติ"],
      ["UAT-011", "Draft", "ลบ Draft ที่ไม่ใช้", "เปิดรายการ Draft > กดลบ", "Draft หายจากรายการ และไม่กระทบ JR อื่น"],
    ],
  },
  {
    title: "3. ไฟล์แนบและหน้า Preview JR",
    owner: "ผู้แจ้งงาน / ผู้เกี่ยวข้อง",
    items: [
      ["UAT-012", "ไฟล์แนบ", "แนบไฟล์ PDF/JPG/PNG", "แนบไฟล์ที่อนุญาต > กด Submit", "ไฟล์แนบติดไปกับ JR และเปิดดูได้"],
      ["UAT-013", "ไฟล์แนบ", "ลองแนบไฟล์ที่ไม่รองรับ", "แนบไฟล์ชนิดอื่น หรือไฟล์เปลี่ยนนามสกุลหลอก", "ระบบไม่รับไฟล์และแจ้งเตือนชัดเจน"],
      ["UAT-014", "ไฟล์แนบ", "เปิดไฟล์แนบด้วยคนที่เกี่ยวข้อง", "เปิด Preview JR > กดเปิดไฟล์แนบ", "เปิดไฟล์ได้ตามปกติ"],
      ["UAT-015", "ไฟล์แนบ", "ลองเปิดไฟล์แนบของ JR คนอื่น", "ใช้ user ที่ไม่เกี่ยวข้องเปิดลิงก์ไฟล์โดยตรง", "ระบบไม่ให้เปิดไฟล์"],
      ["UAT-016", "Preview JR", "ตรวจข้อมูลหน้า Preview", "เปิด JR ที่สร้างแล้ว", "เห็นข้อมูลผู้แจ้งงาน รายละเอียด ผู้อนุมัติ สถานะ และไฟล์แนบครบ"],
      ["UAT-017", "Preview JR", "พิมพ์หรือบันทึกหน้า JR", "เปิด Preview > กด Print", "ข้อมูลสำคัญไม่ถูกตัด อ่านได้ครบ"],
    ],
  },
  {
    title: "4. อนุมัติ / ส่งกลับแก้ไข / ไม่อนุมัติ",
    owner: "ผู้อนุมัติ / ผู้แจ้งงาน",
    items: [
      ["UAT-018", "Approval JR", "ผู้อนุมัติเห็นงานที่ต้องอนุมัติ", "Login เป็นผู้อนุมัติ > เข้าเมนู Approval JR", "เห็นเฉพาะ JR ที่ถึงคิวตัวเองอนุมัติ"],
      ["UAT-019", "Approval JR", "อนุมัติตามลำดับ", "ผู้อนุมัติคนที่ 1 กด Approve > ผู้อนุมัติถัดไปตรวจงาน", "ระบบส่งต่อให้ผู้อนุมัติลำดับถัดไปถูกต้อง"],
      ["UAT-020", "Approval JR", "อนุมัติครบทุกลำดับ", "ผู้อนุมัติคนสุดท้ายกด Approve", "JR เปลี่ยนเป็น รอมอบหมายงาน"],
      ["UAT-021", "Approval JR", "ส่งกลับให้แก้ไข", "กด Revise / ส่งกลับแก้ไข > กรอกเหตุผล", "JR กลับไปให้ผู้แจ้งงานแก้ไข และเห็นเหตุผล"],
      ["UAT-022", "My JR", "ผู้แจ้งงานแก้แล้วส่งใหม่", "เปิด JR ที่ถูกส่งกลับ > แก้ไข > กด Submit", "JR กลับไปสถานะรออนุมัติอีกครั้ง"],
      ["UAT-023", "Approval JR", "Reject / ไม่อนุมัติ", "กด Reject > กรอกเหตุผล", "JR จบ flow อนุมัติ และแสดงสถานะไม่อนุมัติ"],
      ["UAT-024", "Email", "อนุมัติจากลิงก์อีเมล", "เปิดอีเมล > กด Approve หรือ Open JR", "ลิงก์เปิดได้และเปลี่ยนสถานะถูกต้อง"],
      ["UAT-025", "Email", "ลองใช้ลิงก์อีเมลซ้ำ/ผิด", "เปิดลิงก์ที่เคยใช้แล้ว หรือ token ไม่ถูกต้อง", "ระบบไม่ให้ดำเนินการซ้ำ"],
    ],
  },
  {
    title: "5. มอบหมายงานและช่างรับงาน",
    owner: "ผู้มอบหมาย / ช่าง",
    items: [
      ["UAT-026", "Assigned JR", "เห็น JR ที่รอมอบหมาย", "Login เป็นผู้มอบหมาย > เข้าเมนู Assigned JR", "เห็น JR ที่อนุมัติครบแล้ว"],
      ["UAT-027", "Assigned JR", "มอบหมายงานให้ช่าง", "เลือกหน่วยงาน M/UT/ENG > เลือก Team/ช่าง > กด Assign", "JR เปลี่ยนเป็นรอช่างตอบรับ และส่งอีเมลหาช่าง"],
      ["UAT-028", "Assigned JR", "ลองมอบหมายข้าม Team", "Login เป็นผู้มอบหมายของ Team หนึ่ง > ลองเลือก Team อื่น", "ระบบไม่ให้มอบหมายข้าม Team ถ้าไม่มีสิทธิ์"],
      ["UAT-029", "Technician JR", "ช่างเห็นงานที่ถูกมอบหมาย", "Login เป็นช่างที่ถูก Assign", "เห็นงานที่ถูกมอบหมายให้ตัวเอง"],
      ["UAT-030", "Technician JR", "ช่างรับงาน", "เปิดงาน > กด Accept / รับงาน", "งานเปลี่ยนเป็นรับงานแล้ว"],
      ["UAT-031", "Technician JR", "ช่างปฏิเสธงาน", "เปิดงาน > กด Reject > กรอกเหตุผล", "JR กลับไปรอมอบหมายใหม่ และเห็นเหตุผล"],
      ["UAT-032", "Technician JR", "เพิ่มสมาชิกทีมช่าง", "เปิดงานที่รับแล้ว > เพิ่มรายชื่อทีมช่าง", "สมาชิกทีมถูกบันทึก และดู JR ที่เกี่ยวข้องได้"],
      ["UAT-033", "Email", "รับ/ปฏิเสธงานจากอีเมล", "เปิดอีเมลมอบหมายงาน > กด Accept หรือ Reject", "ลิงก์อีเมลทำงานถูกต้อง และป้องกันการใช้ซ้ำ"],
    ],
  },
  {
    title: "6. CMMS และการปิดงาน",
    owner: "IT / CMMS / ผู้เกี่ยวข้อง",
    items: [
      ["UAT-034", "CMMS", "ตรวจข้อมูลก่อนส่งเข้า CMMS", "หลังช่างรับงานครบ ตรวจข้อมูลที่ต้องส่งให้ CMMS", "ข้อมูล JR ถูกต้องตาม mapping ที่ตกลง"],
      ["UAT-035", "CMMS", "CMMS ส่งสถานะปิดงานกลับ", "ทดสอบ status sync กลับมาเป็นปิดงาน", "JR เปลี่ยนเป็นปิดงาน"],
      ["UAT-036", "My JR / Assigned / Preview", "ดู JR ที่ปิดงานแล้ว", "เปิดหน้าที่เกี่ยวข้องหลังปิดงาน", "ทุกหน้าจอแสดงสถานะปิดงานตรงกัน"],
    ],
  },
  {
    title: "7. Admin / ความปลอดภัย / หน้าจอ",
    owner: "Admin / IT / ผู้ใช้งานทุกบทบาท",
    items: [
      ["UAT-037", "Admin Users", "จัดการสิทธิ์ผู้ใช้", "เข้า Admin Users > เพิ่ม/แก้/ปิด role user", "สิทธิ์มีผลถูกต้อง และเมนูเปลี่ยนตาม role"],
      ["UAT-038", "Mail Test", "ทดสอบส่งอีเมล", "เข้า Mail Test > ส่งอีเมลทดสอบ", "ระบบส่งอีเมลได้ หรือแจ้งปัญหาชัดเจน"],
      ["UAT-039", "Security", "ลองเปิด JR ของคนอื่น", "นำ URL Preview JR ของคนอื่นมาเปิด", "ระบบไม่แสดงข้อมูลที่ไม่มีสิทธิ์"],
      ["UAT-040", "Security", "กรอกข้อความพิเศษในรายละเอียด", "กรอกข้อความคล้าย script ในช่องรายละเอียด/หมายเหตุ", "ระบบไม่ทำให้หน้าเว็บเสีย และไม่รัน script"],
      ["UAT-041", "หน้าจอ", "ทดสอบบน Chrome/Edge", "เปิดใช้งานบน Chrome และ Edge", "หน้าจอแสดงผลปกติ ปุ่มใช้งานได้"],
      ["UAT-042", "หน้าจอ", "ทดสอบจอเล็กหรือมือถือ", "ย่อหน้าจอหรือเปิดบนมือถือ/แท็บเล็ต", "ข้อความไม่ทับกัน ปุ่มกดได้ครบ"],
    ],
  },
];

const flat = groups.flatMap((group) =>
  group.items.map((item) => ({
    group: group.title,
    owner: group.owner,
    id: item[0],
    menu: item[1],
    topic: item[2],
    step: item[3],
    expected: item[4],
  })),
);

const resultOptions = "ผ่าน / ไม่ผ่าน / ติดปัญหา / ยังไม่ทดสอบ / ไม่เกี่ยวข้อง";

function title(sheet, text, sub, lastCol) {
  sheet.showGridLines = false;
  sheet.getRange(`A1:${lastCol}1`).merge();
  sheet.getRange("A1").values = [[text]];
  sheet.getRange("A1").format = {
    fill: theme.ink,
    font: { bold: true, color: theme.white, size: 16 },
    verticalAlignment: "middle",
  };
  sheet.getRange(`A2:${lastCol}2`).merge();
  sheet.getRange("A2").values = [[sub]];
  sheet.getRange("A2").format = {
    fill: theme.maroon,
    font: { color: theme.white, size: 10 },
    wrapText: true,
  };
}

function header(range) {
  range.format = {
    fill: theme.ink,
    font: { bold: true, color: theme.white, size: 10 },
    horizontalAlignment: "center",
    verticalAlignment: "middle",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: theme.border },
  };
}

function body(range) {
  range.format = {
    font: { color: theme.ink, size: 10 },
    verticalAlignment: "top",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: theme.border },
  };
}

const test = workbook.worksheets.add("UAT User Test");
title(test, "UAT User Test - JR Online", "รายการทดสอบหลัก แยกหัวข้อชัดเจนให้ User อ่านแล้วรู้ว่าต้องทดสอบอะไร กดตรงไหน และต้องเห็นผลแบบไหน", "K");
test.getRange("A4:K4").values = [["หัวข้อการทดสอบ", "รหัส", "เมนู/หน้าจอ", "ใครทดสอบ", "ต้องทดสอบอะไร", "วิธีทดสอบแบบง่าย", "ผลที่ต้องเห็น", "ผลทดสอบ", "ชื่อผู้ทดสอบ", "วันที่ทดสอบ", "หมายเหตุ/หลักฐาน"]];
header(test.getRange("A4:K4"));

let row = 5;
for (const group of groups) {
  test.getRange(`A${row}:K${row}`).merge();
  test.getRange(`A${row}`).values = [[group.title]];
  test.getRange(`A${row}:K${row}`).format = {
    fill: theme.section,
    font: { bold: true, color: theme.ink, size: 11 },
    borders: { preset: "all", style: "thin", color: theme.border },
  };
  row += 1;

  for (const item of group.items) {
    test.getRange(`A${row}:K${row}`).values = [[group.title, item[0], item[1], group.owner, item[2], item[3], item[4], "ยังไม่ทดสอบ", "", "", ""]];
    body(test.getRange(`A${row}:K${row}`));
    test.getRange(`B${row}`).format.font = { bold: true, color: theme.maroon2, size: 10 };
    test.getRange(`H${row}`).format.fill = theme.softBlue;
    row += 1;
  }
}

test.freezePanes.freezeRows(4);
test.getRange("A:A").format.columnWidth = 34;
test.getRange("B:B").format.columnWidth = 11;
test.getRange("C:C").format.columnWidth = 18;
test.getRange("D:D").format.columnWidth = 22;
test.getRange("E:E").format.columnWidth = 32;
test.getRange("F:G").format.columnWidth = 46;
test.getRange("H:H").format.columnWidth = 15;
test.getRange("I:I").format.columnWidth = 18;
test.getRange("J:J").format.columnWidth = 14;
test.getRange("K:K").format.columnWidth = 30;
test.getRange(`J6:J${row}`).setNumberFormat("yyyy-mm-dd");

const summary = workbook.worksheets.add("Summary");
title(summary, "Summary - สรุปผล UAT JR Online", "สรุปจำนวนหัวข้อทดสอบและผลการทดสอบ ใช้คุยสถานะรวมก่อน sign-off", "J");
summary.getRange("A4:J4").values = [["หัวข้อการทดสอบ", "จำนวนข้อ", "ผ่าน", "ไม่ผ่าน", "ติดปัญหา", "ยังไม่ทดสอบ", "ไม่เกี่ยวข้อง", "% ผ่าน", "ผู้รับผิดชอบหลัก", "หมายเหตุ"]];
header(summary.getRange("A4:J4"));
const summaryRows = groups.map((group) => [group.title, group.items.length, 0, 0, 0, group.items.length, 0, "0%", group.owner, ""]);
summaryRows.push(["รวมทั้งหมด", flat.length, 0, 0, 0, flat.length, 0, "0%", "-", ""]);
summary.getRangeByIndexes(4, 0, summaryRows.length, 10).values = summaryRows;
body(summary.getRangeByIndexes(4, 0, summaryRows.length, 10));
summary.getRange(`A${summaryRows.length + 4}:J${summaryRows.length + 4}`).format = {
  fill: theme.softRed,
  font: { bold: true, color: theme.ink },
  borders: { preset: "all", style: "thin", color: theme.border },
};
summary.getRange("A:A").format.columnWidth = 36;
summary.getRange("B:H").format.columnWidth = 13;
summary.getRange("I:I").format.columnWidth = 26;
summary.getRange("J:J").format.columnWidth = 28;

summary.getRange("A15:J15").values = [["คำอธิบายผลทดสอบ", "", "", "", "", "", "", "", "", ""]];
summary.getRange("A15:J15").merge();
summary.getRange("A15").format = { fill: theme.ink, font: { bold: true, color: theme.white, size: 11 } };
summary.getRange("A16:C20").values = [
  ["ผ่าน", "ทดสอบแล้วถูกต้อง", "ผลตรงตามที่ระบบควรเป็น"],
  ["ไม่ผ่าน", "เจอปัญหา", "ต้องบันทึกใน Feedback"],
  ["ติดปัญหา", "ทดสอบต่อไม่ได้", "เช่น user ไม่มีสิทธิ์ / master data ไม่พร้อม"],
  ["ยังไม่ทดสอบ", "ยังไม่ได้เริ่ม", "ค่าเริ่มต้น"],
  ["ไม่เกี่ยวข้อง", "ไม่อยู่ใน scope รอบนี้", "ใช้เฉพาะกรณีตกลงกันแล้ว"],
];
body(summary.getRange("A16:C20"));
summary.getRange("A:C").format.columnWidth = 26;

const feedback = workbook.worksheets.add("Feedback");
title(feedback, "Feedback - ปัญหาและข้อเสนอแนะจาก UAT", "ถ้าข้อไหนไม่ผ่านหรือติดปัญหา ให้บันทึกตรงนี้เพื่อให้ทีมตามแก้และ retest ได้ง่าย", "J");
feedback.getRange("A4:J4").values = [["วันที่พบ", "รหัสทดสอบ", "หัวข้อ/เมนู", "ผู้แจ้ง", "ผลทดสอบ", "รายละเอียดปัญหาหรือข้อเสนอแนะ", "ความเร่งด่วน", "ผู้รับผิดชอบ", "สถานะติดตาม", "หลักฐาน/รูป/เลข Ticket"]];
header(feedback.getRange("A4:J4"));
feedback.getRange("A5:J34").values = Array.from({ length: 30 }, () => ["", "", "", "", "", "", "", "", "เปิดใหม่", ""]);
body(feedback.getRange("A5:J34"));
feedback.getRange("A:A").format.columnWidth = 14;
feedback.getRange("B:B").format.columnWidth = 12;
feedback.getRange("C:E").format.columnWidth = 18;
feedback.getRange("F:F").format.columnWidth = 48;
feedback.getRange("G:I").format.columnWidth = 16;
feedback.getRange("J:J").format.columnWidth = 32;
feedback.getRange("A5:A34").setNumberFormat("yyyy-mm-dd");
feedback.getRange("A36:J36").merge();
feedback.getRange("A36").values = [[`ตัวเลือกผลทดสอบที่แนะนำ: ${resultOptions}`]];
feedback.getRange("A36").format = { fill: theme.softGreen, font: { bold: true, color: theme.ink }, wrapText: true };

for (const sheetName of ["UAT User Test", "Summary", "Feedback"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(path.join(outputDir, `3sheet-${sheetName.replace(/[^a-zA-Z0-9]+/g, "-")}.png`), new Uint8Array(await preview.arrayBuffer()));
}

console.log((await workbook.inspect({
  kind: "table",
  range: "UAT User Test!A1:K20",
  include: "values",
  tableMaxRows: 20,
  tableMaxCols: 11,
  maxChars: 7000,
})).ndjson);
console.log((await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  maxChars: 1000,
})).ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(path.join(outputDir, "JR_Online_UAT_3Sheets.xlsx"));
