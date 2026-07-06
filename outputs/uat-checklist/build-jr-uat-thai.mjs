import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = path.resolve("outputs/uat-checklist");
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();

const color = {
  black: "#111827",
  maroon: "#8A1538",
  maroonSoft: "#FCE7F3",
  redSoft: "#FEE2E2",
  greenSoft: "#DCFCE7",
  amberSoft: "#FEF3C7",
  blueSoft: "#DBEAFE",
  gray: "#F3F4F6",
  line: "#D1D5DB",
  white: "#FFFFFF",
};

const groups = [
  {
    name: "1. การเข้าใช้งานและสิทธิ์เมนู",
    rows: [
      ["UAT-001", "หน้า Login", "ผู้ใช้งานทุกบทบาท", "เข้าสู่ระบบด้วยรหัสพนักงานจริง", "เปิดเว็บ JR Online > กรอก Username/Password > กด Login", "เข้าเมนูหลักได้ เห็นชื่อผู้ใช้ถูกต้อง และเมนูตรงกับสิทธิ์", "สูงมาก"],
      ["UAT-002", "หน้า Login", "ผู้ใช้งานทุกบทบาท", "ลองกรอกรหัสผ่านผิด", "กรอก Username ถูก แต่ Password ผิด > กด Login", "ระบบไม่ให้เข้าใช้งาน และขึ้นข้อความแจ้งเตือนที่เข้าใจได้", "สูง"],
      ["UAT-003", "เมนูหลัง Login", "ผู้ใช้งานทุกบทบาท", "ตรวจเมนูตามบทบาท", "Login เป็น ผู้แจ้งงาน / ผู้อนุมัติ / ผู้มอบหมาย / ช่าง / Admin ทีละคน", "แต่ละคนเห็นเฉพาะเมนูที่ตัวเองควรใช้ ไม่เห็นเมนูเกินสิทธิ์", "สูงมาก"],
      ["UAT-004", "ออกจากระบบ", "ผู้ใช้งานทุกบทบาท", "ออกจากระบบแล้วลองกลับเข้าเว็บ", "กด Logout > เปิดหน้า My JR หรือ Approval อีกครั้ง", "ระบบให้กลับไป Login ใหม่ ไม่ค้าง session เดิม", "สูง"],
    ],
  },
  {
    name: "2. สร้างใบ JR และบันทึกร่าง",
    rows: [
      ["UAT-005", "สร้าง JR", "ผู้แจ้งงาน", "เปิดหน้าสร้าง JR", "เข้าเมนู Create JR / สร้าง JR", "หน้าฟอร์มเปิดได้ ข้อมูลผู้แจ้งงานแสดงถูกต้อง ช่องกรอกใช้งานได้", "สูงมาก"],
      ["UAT-006", "สร้าง JR", "ผู้แจ้งงาน", "กรอกข้อมูลครบแล้วส่ง JR", "กรอกข้อมูลหลักให้ครบ เช่น ผู้แจ้งงาน, แผนก, Cost Center, วันที่ต้องการ, ประเภทงาน, ผู้อนุมัติ, รายละเอียดงาน > กด Submit", "ระบบออกเลข JR และสถานะเปลี่ยนเป็น รออนุมัติ", "สูงมาก"],
      ["UAT-007", "สร้าง JR", "ผู้แจ้งงาน", "เว้นช่องบังคับแล้วลองส่ง", "ลบข้อมูลช่องสำคัญ เช่น ผู้อนุมัติ หรือ รายละเอียดงาน > กด Submit", "ระบบแจ้งว่าต้องกรอกข้อมูลช่องไหน และไม่สร้าง JR", "สูงมาก"],
      ["UAT-008", "สร้าง JR", "ผู้แจ้งงาน", "ค้นหาเครื่องจักร / ปัญหา / Cost Element", "กดค้นหาแต่ละช่อง > เลือกรายการจากระบบ", "ข้อมูล code และชื่อรายการแสดงถูกต้อง และติดไปกับใบ JR", "สูง"],
      ["UAT-009", "บันทึกร่าง", "ผู้แจ้งงาน", "บันทึก JR เป็น Draft", "กรอกข้อมูลบางส่วน > กด Save Draft", "ระบบบันทึกร่างได้ ยังไม่ออกเลข JR จริง และกลับมาแก้ต่อได้", "สูง"],
      ["UAT-010", "บันทึกร่าง", "ผู้แจ้งงาน", "เปิด Draft กลับมาแก้ไข", "เข้า My JR > เปิดรายการ Draft ที่เคยบันทึกไว้", "ข้อมูลที่เคยกรอกไว้ยังอยู่ครบ สามารถแก้ไขต่อได้", "สูง"],
      ["UAT-011", "บันทึกร่าง", "ผู้แจ้งงาน", "ส่ง JR จาก Draft", "เปิด Draft > กรอกข้อมูลให้ครบ > กด Submit", "ระบบออกเลข JR และเปลี่ยนเป็นสถานะรออนุมัติ", "สูงมาก"],
      ["UAT-012", "บันทึกร่าง", "ผู้แจ้งงาน/Admin", "ลบ Draft ที่ไม่ใช้แล้ว", "เปิดรายการ Draft > กดลบ", "Draft หายจากรายการ และไม่กระทบ JR รายการอื่น", "กลาง"],
    ],
  },
  {
    name: "3. ไฟล์แนบและหน้า Preview",
    rows: [
      ["UAT-013", "ไฟล์แนบ", "ผู้แจ้งงาน", "แนบไฟล์ที่ระบบรองรับ", "แนบไฟล์ PDF / JPG / PNG แล้วกด Submit", "ไฟล์แนบติดไปกับ JR และเปิดดูได้", "สูงมาก"],
      ["UAT-014", "ไฟล์แนบ", "ผู้แจ้งงาน", "แนบไฟล์ที่ไม่รองรับ", "ลองแนบไฟล์ชนิดอื่น เช่น .exe, .txt หรือไฟล์ที่เปลี่ยนนามสกุลหลอก", "ระบบไม่รับไฟล์ และแจ้งเตือนชัดเจน", "สูงมาก"],
      ["UAT-015", "ไฟล์แนบ", "ผู้ใช้งานที่เกี่ยวข้อง", "เปิดดูไฟล์แนบ", "เปิดหน้า Preview JR > กดเปิดไฟล์แนบ", "ผู้ที่เกี่ยวข้องกับ JR เปิดไฟล์ได้", "สูง"],
      ["UAT-016", "ไฟล์แนบ", "ผู้ใช้งานที่ไม่เกี่ยวข้อง", "ลองเปิดไฟล์แนบของ JR คนอื่น", "ใช้ user ที่ไม่เกี่ยวข้องเปิดลิงก์ไฟล์แนบโดยตรง", "ระบบไม่ให้เปิดไฟล์", "สูงมาก"],
      ["UAT-017", "Preview JR", "ผู้ใช้งานที่เกี่ยวข้อง", "ตรวจหน้า Preview JR", "เปิด JR ที่สร้างแล้ว", "ข้อมูลผู้แจ้งงาน รายละเอียด ผู้อนุมัติ สถานะ และไฟล์แนบ แสดงครบ", "สูง"],
      ["UAT-018", "Preview JR", "ผู้ใช้งานที่เกี่ยวข้อง", "พิมพ์หรือบันทึกหน้า JR", "เปิด Preview > กด Print", "ข้อมูลสำคัญไม่ถูกตัด อ่านได้ครบ", "กลาง"],
    ],
  },
  {
    name: "4. My JR และการแก้ไขหลังถูกส่งกลับ",
    rows: [
      ["UAT-019", "My JR", "ผู้แจ้งงาน", "ดูรายการ JR ของตัวเอง", "เข้าเมนู My JR", "เห็น Draft / รออนุมัติ / ส่งกลับแก้ / ปิดงาน เฉพาะรายการที่เกี่ยวข้อง", "สูง"],
      ["UAT-020", "My JR", "ผู้แจ้งงาน", "ค้นหาหรือกรองรายการ", "ลองเลือกเดือน หรือค้นหาตามเลข JR ถ้ามีช่องให้กรอง", "รายการที่แสดงตรงกับเงื่อนไขที่เลือก", "กลาง"],
      ["UAT-021", "ส่งกลับแก้ไข", "ผู้แจ้งงาน", "เปิด JR ที่ผู้อนุมัติส่งกลับแก้", "เข้า My JR > เปิดรายการสถานะส่งกลับแก้ไข", "เห็นข้อมูลเดิมและสามารถแก้ไขได้", "สูงมาก"],
      ["UAT-022", "ส่งกลับแก้ไข", "ผู้แจ้งงาน", "แก้ไขแล้วส่งใหม่", "แก้ข้อมูลใน JR > กด Submit อีกครั้ง", "JR กลับไปสถานะรออนุมัติ และผู้อนุมัติได้รับงานใหม่", "สูงมาก"],
      ["UAT-023", "แจ้งเตือนอนุมัติ", "ผู้แจ้งงาน", "กดเตือนผู้อนุมัติ", "เปิด JR ที่ยังรออนุมัติ > กดปุ่มแจ้งเตือน ถ้ามี", "ระบบส่งอีเมลเตือน หรือแจ้งผลการส่งได้ชัดเจน", "กลาง"],
    ],
  },
  {
    name: "5. การอนุมัติ JR",
    rows: [
      ["UAT-024", "หน้ารออนุมัติ", "ผู้อนุมัติ", "เห็น JR ที่ต้องอนุมัติ", "Login เป็นผู้อนุมัติลำดับปัจจุบัน > เข้าเมนู Approval JR", "เห็นเฉพาะ JR ที่ถึงคิวตัวเองอนุมัติ", "สูงมาก"],
      ["UAT-025", "อนุมัติ", "ผู้อนุมัติ", "อนุมัติตามลำดับ", "ผู้อนุมัติคนที่ 1 กด Approve > ผู้อนุมัติคนถัดไป Login ตรวจ", "ระบบส่งต่อให้ผู้อนุมัติลำดับถัดไปถูกต้อง", "สูงมาก"],
      ["UAT-026", "อนุมัติ", "ผู้อนุมัติคนสุดท้าย", "อนุมัติครบทุกลำดับ", "ผู้อนุมัติคนสุดท้ายกด Approve", "JR เปลี่ยนเป็นสถานะรอมอบหมายงาน", "สูงมาก"],
      ["UAT-027", "ส่งกลับแก้ไข", "ผู้อนุมัติ", "ส่งกลับให้ผู้แจ้งงานแก้", "กด Revise / ส่งกลับแก้ไข > กรอกเหตุผล", "JR กลับไปให้ผู้แจ้งงานแก้ไข และเห็นเหตุผล", "สูงมาก"],
      ["UAT-028", "ไม่อนุมัติ", "ผู้อนุมัติ", "Reject JR", "กด Reject / ไม่อนุมัติ > กรอกเหตุผล", "JR จบ flow อนุมัติ และแสดงสถานะไม่อนุมัติ", "สูงมาก"],
      ["UAT-029", "อีเมลอนุมัติ", "ผู้อนุมัติ", "อนุมัติจากลิงก์ในอีเมล", "เปิดอีเมลที่ได้รับ > กด Approve หรือ Open JR", "ลิงก์เปิดได้ถูกระบบ และเปลี่ยนสถานะเหมือนทำหน้าเว็บ", "สูงมาก"],
      ["UAT-030", "อีเมลอนุมัติ", "ผู้อนุมัติ", "ลองใช้ลิงก์อีเมลซ้ำหรือผิด", "เปิดลิงก์ที่เคยใช้แล้ว หรือ token ไม่ถูกต้อง", "ระบบไม่ให้ดำเนินการซ้ำ และไม่เปลี่ยนสถานะ JR", "สูง"],
    ],
  },
  {
    name: "6. การมอบหมายงานและช่างรับงาน",
    rows: [
      ["UAT-031", "มอบหมายงาน", "ผู้มอบหมาย/Admin", "เห็น JR ที่รอมอบหมาย", "Login เป็นผู้มอบหมาย > เข้าเมนู Assigned JR", "เห็น JR ที่อนุมัติครบแล้วและรอมอบหมาย", "สูงมาก"],
      ["UAT-032", "มอบหมายงาน", "ผู้มอบหมาย/Admin", "มอบหมายงานให้ช่าง", "เลือกหน่วยงาน M / UT / ENG > เลือก Team > เลือกช่าง > กด Assign", "JR เปลี่ยนเป็นรอช่างตอบรับ และส่งอีเมลหาช่าง", "สูงมาก"],
      ["UAT-033", "มอบหมายงาน", "ผู้มอบหมาย", "ลองมอบหมายข้าม Team", "Login เป็นผู้มอบหมายของ Team หนึ่ง > ลองเลือก Team อื่น", "ระบบไม่ให้มอบหมายข้าม Team ถ้าไม่มีสิทธิ์", "สูง"],
      ["UAT-034", "งานช่าง", "ช่าง", "ช่างเห็นงานที่ถูกมอบหมาย", "Login เป็นช่างที่ถูก Assign > เข้าเมนู Technician JR", "เห็นงานที่ถูกมอบหมายให้ตัวเอง", "สูงมาก"],
      ["UAT-035", "งานช่าง", "ช่าง", "ช่างรับงาน", "เปิดงาน > กด Accept / รับงาน", "งานเปลี่ยนเป็นรับงานแล้ว ถ้าทุกหน่วยงานรับครบ JR เป็นสถานะรับงานแล้ว", "สูงมาก"],
      ["UAT-036", "งานช่าง", "ช่าง", "ช่างปฏิเสธงาน", "เปิดงาน > กด Reject / ไม่รับงาน > กรอกเหตุผล", "JR กลับไปรอมอบหมายใหม่ และผู้เกี่ยวข้องเห็นเหตุผล", "สูงมาก"],
      ["UAT-037", "ทีมช่าง", "ช่าง/Admin", "เพิ่มสมาชิกทีมช่าง", "เปิดงานที่รับแล้ว > เพิ่มรายชื่อทีมช่าง", "สมาชิกทีมถูกบันทึก และสามารถดู JR ที่เกี่ยวข้องได้", "สูง"],
      ["UAT-038", "อีเมลช่าง", "ช่าง", "รับหรือปฏิเสธงานจากอีเมล", "เปิดอีเมลมอบหมายงาน > กด Accept หรือ Reject", "ลิงก์อีเมลทำงานถูกต้อง และป้องกันการใช้ลิงก์ผิด/ซ้ำ", "สูง"],
    ],
  },
  {
    name: "7. CMMS และการปิดงาน",
    rows: [
      ["UAT-039", "CMMS", "IT/CMMS", "ตรวจข้อมูลก่อนส่งเข้า CMMS", "หลังช่างรับงานครบ ตรวจข้อมูลที่ต้องส่งให้ CMMS", "ข้อมูล JR ถูกต้องตาม mapping ที่ตกลงกับทีม CMMS", "สูงมาก"],
      ["UAT-040", "CMMS", "IT/CMMS", "CMMS ส่งสถานะปิดงานกลับ", "จำลองหรือทดสอบ status sync กลับมาเป็นปิดงาน", "JR เปลี่ยนเป็นปิดงาน และสถานะเป็น 90 / 999", "สูงมาก"],
      ["UAT-041", "CMMS", "ผู้แจ้งงาน/ผู้มอบหมาย", "ดู JR ที่ปิดงานแล้ว", "เปิด My JR / Assigned JR / Preview หลังปิดงาน", "ทุกหน้าจอแสดงสถานะปิดงานตรงกัน", "สูง"],
    ],
  },
  {
    name: "8. Admin, ความปลอดภัย และหน้าจอ",
    rows: [
      ["UAT-042", "Admin", "Admin", "จัดการสิทธิ์ผู้ใช้", "เข้า Admin Users > เพิ่ม/แก้/ปิด role user", "สิทธิ์มีผลถูกต้อง และเมนูเปลี่ยนตาม role", "สูงมาก"],
      ["UAT-043", "Admin", "Admin", "ทดสอบส่งอีเมล", "เข้า Mail Test > ส่งอีเมลทดสอบ", "ระบบส่งอีเมลได้ หรือแจ้งปัญหาชัดเจน", "กลาง"],
      ["UAT-044", "ความปลอดภัย", "ผู้ใช้ที่ไม่เกี่ยวข้อง", "ลองเปิด JR ของคนอื่น", "นำ URL Preview JR ของคนอื่นมาเปิด", "ระบบไม่แสดงข้อมูลที่ไม่มีสิทธิ์", "สูงมาก"],
      ["UAT-045", "ความปลอดภัย", "ผู้ใช้งานทุกบทบาท", "กรอกข้อความพิเศษในรายละเอียด", "กรอกเครื่องหมายหรือข้อความคล้าย script ในช่องรายละเอียด/หมายเหตุ", "ระบบไม่ทำให้หน้าเว็บเสีย และไม่รัน script", "สูง"],
      ["UAT-046", "หน้าจอ", "ผู้ใช้งานทุกบทบาท", "ทดสอบบน Chrome/Edge", "เปิดใช้งานบน Chrome และ Edge", "หน้าจอแสดงผลปกติ ปุ่มใช้งานได้", "กลาง"],
      ["UAT-047", "หน้าจอ", "ผู้ใช้งานทุกบทบาท", "ทดสอบจอเล็กหรือมือถือ", "ย่อหน้าจอหรือเปิดบนมือถือ/แท็บเล็ต", "ข้อความไม่ทับกัน ปุ่มกดได้ครบ", "กลาง"],
    ],
  },
];

const allRows = groups.flatMap((group) =>
  group.rows.map((row) => [group.name, ...row]),
);

function addTitle(sheet, title, subtitle, lastCol) {
  sheet.showGridLines = false;
  sheet.getRange(`A1:${lastCol}1`).merge();
  sheet.getRange("A1").values = [[title]];
  sheet.getRange("A1").format = {
    fill: color.black,
    font: { bold: true, color: color.white, size: 16 },
    verticalAlignment: "middle",
  };
  sheet.getRange(`A2:${lastCol}2`).merge();
  sheet.getRange("A2").values = [[subtitle]];
  sheet.getRange("A2").format = {
    fill: color.maroon,
    font: { color: color.white, size: 10 },
    wrapText: true,
  };
}

function styleHeader(range) {
  range.format = {
    fill: color.black,
    font: { bold: true, color: color.white, size: 10 },
    horizontalAlignment: "center",
    verticalAlignment: "middle",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: color.line },
  };
}

function styleBody(range) {
  range.format = {
    font: { color: color.black, size: 10 },
    verticalAlignment: "top",
    wrapText: true,
    borders: { preset: "all", style: "thin", color: color.line },
  };
}

const summary = workbook.worksheets.add("สรุปการทดสอบ");
addTitle(summary, "JR Online - สรุปแผน UAT", "ไฟล์นี้ออกแบบให้ User อ่านแล้วเข้าใจทันทีว่าต้องทดสอบหน้าไหน ทำอะไร และต้องเห็นผลอย่างไร", "J");
summary.getRange("A4:J4").values = [["หมวดทดสอบ", "จำนวนข้อ", "สูงมาก", "สูง", "กลาง", "ผ่าน", "ไม่ผ่าน", "ติดปัญหา", "% ผ่าน", "หมายเหตุ"]];
styleHeader(summary.getRange("A4:J4"));
const summaryRows = groups.map((group) => {
  const priorities = group.rows.map((row) => row[6]);
  return [
    group.name,
    group.rows.length,
    priorities.filter((value) => value === "สูงมาก").length,
    priorities.filter((value) => value === "สูง").length,
    priorities.filter((value) => value === "กลาง").length,
    0,
    0,
    0,
    "0%",
    "",
  ];
});
summaryRows.push([
  "รวมทั้งหมด",
  allRows.length,
  allRows.filter((row) => row[7] === "สูงมาก").length,
  allRows.filter((row) => row[7] === "สูง").length,
  allRows.filter((row) => row[7] === "กลาง").length,
  0,
  0,
  0,
  "0%",
  "",
]);
summary.getRangeByIndexes(4, 0, summaryRows.length, 10).values = summaryRows;
styleBody(summary.getRangeByIndexes(4, 0, summaryRows.length, 10));
summary.getRange(`A${summaryRows.length + 4}:J${summaryRows.length + 4}`).format = {
  fill: color.maroonSoft,
  font: { bold: true, color: color.black },
  borders: { preset: "all", style: "thin", color: color.line },
};
summary.getRange("A:A").format.columnWidth = 36;
summary.getRange("B:I").format.columnWidth = 12;
summary.getRange("J:J").format.columnWidth = 28;

summary.getRange("A16:J16").values = [["เงื่อนไขก่อนเริ่ม UAT", "ผู้รับผิดชอบ", "ต้องเตรียมอะไร", "พร้อมหรือยัง", "หมายเหตุ", "", "ข้อมูลระบบ", "ค่าที่ใช้", "ตรวจแล้ว", "หมายเหตุ"]];
styleHeader(summary.getRange("A16:J16"));
summary.getRange("A17:J23").values = [
  ["URL ระบบ UAT เปิดได้", "IT", "เปิดเว็บจากเครื่อง User ได้", "ยังไม่ตรวจ", "", "", "APP_BASE_URL", "", "ยังไม่ตรวจ", ""],
  ["Login LDAP ใช้ได้", "IT", "User จริง Login ได้", "ยังไม่ตรวจ", "", "", "LDAP", "", "ยังไม่ตรวจ", ""],
  ["อีเมลส่งออกได้", "IT", "ส่งเมล Approve/Assign ได้", "ยังไม่ตรวจ", "", "", "SMTP", "", "ยังไม่ตรวจ", ""],
  ["ข้อมูล Master พร้อม", "IT/Business", "Employee, Cost Center, Machine, Problem, Cost Element", "ยังไม่ตรวจ", "", "", "Database", "", "ยังไม่ตรวจ", ""],
  ["สิทธิ์ User พร้อม", "Admin", "Requester, Approver, Dispatcher, Technician, Admin", "ยังไม่ตรวจ", "", "", "Role User", "", "ยังไม่ตรวจ", ""],
  ["Folder uploads พร้อม", "IT", "แนบไฟล์และเปิดไฟล์ได้", "ยังไม่ตรวจ", "", "", "uploads", "", "ยังไม่ตรวจ", ""],
  ["CMMS ตกลงวิธีทดสอบแล้ว", "IT/CMMS", "รู้ว่าจะทดสอบส่ง/รับสถานะอย่างไร", "ยังไม่ตรวจ", "", "", "CMMS", "", "ยังไม่ตรวจ", ""],
];
styleBody(summary.getRange("A17:J23"));

const checklist = workbook.worksheets.add("รายการทดสอบ");
addTitle(checklist, "รายการทดสอบ UAT สำหรับ JR Online", "ใช้หน้านี้เป็น checklist หลัก: อ่านคอลัมน์ 'ต้องทดสอบอะไร' และ 'วิธีทดสอบแบบง่าย' แล้วกรอกผลในช่องผลทดสอบ", "L");
checklist.getRange("A4:L4").values = [[
  "กลุ่มงาน",
  "รหัส",
  "หน้าหรือเมนู",
  "ใครทดสอบ",
  "ต้องทดสอบอะไร",
  "วิธีทดสอบแบบง่าย",
  "ผลที่ควรเห็น",
  "ความสำคัญ",
  "ผลทดสอบ",
  "ชื่อผู้ทดสอบ",
  "หลักฐาน/เลขปัญหา",
  "หมายเหตุ",
]];
styleHeader(checklist.getRange("A4:L4"));
checklist.getRangeByIndexes(4, 0, allRows.length, 12).values = allRows.map((row) => [
  row[0],
  row[1],
  row[2],
  row[3],
  row[4],
  row[5],
  row[6],
  row[7],
  "ยังไม่ทดสอบ",
  "",
  "",
  "",
]);
styleBody(checklist.getRangeByIndexes(4, 0, allRows.length, 12));
checklist.freezePanes.freezeRows(4);
checklist.getRange("A:A").format.columnWidth = 34;
checklist.getRange("B:B").format.columnWidth = 11;
checklist.getRange("C:C").format.columnWidth = 18;
checklist.getRange("D:D").format.columnWidth = 20;
checklist.getRange("E:E").format.columnWidth = 30;
checklist.getRange("F:G").format.columnWidth = 46;
checklist.getRange("H:I").format.columnWidth = 14;
checklist.getRange("J:J").format.columnWidth = 16;
checklist.getRange("K:L").format.columnWidth = 24;
checklist.getRange(`I5:I${allRows.length + 4}`).format.fill = color.blueSoft;

const data = workbook.worksheets.add("ข้อมูลที่ต้องเตรียม");
addTitle(data, "ข้อมูลที่ต้องเตรียมก่อนให้ User ทดสอบ", "หน้านี้ช่วยให้ทีมเตรียม user และข้อมูลตั้งต้นให้ครบ ไม่ต้องเดาเองตอนเริ่ม UAT", "H");
data.getRange("A4:D4").values = [["ประเภทข้อมูล", "ใช้สำหรับทดสอบ", "ตัวอย่างที่ควรมี", "หมายเหตุ"]];
styleHeader(data.getRange("A4:D4"));
data.getRange("A5:D15").values = [
  ["ผู้แจ้งงาน", "สร้าง JR, Save Draft, Submit, My JR", "พนักงานจริง 1-2 คน มีแผนกและ Cost Center", ""],
  ["ผู้อนุมัติ", "Approve, Revise, Reject, Email link", "อย่างน้อย 2 คน เพื่อทดสอบอนุมัติหลายลำดับ", "ต้องมีอีเมล"],
  ["ผู้มอบหมายงาน", "Assign งานให้ช่าง", "Dispatcher ของแต่ละ Team ที่ต้องทดสอบ", ""],
  ["ช่าง M", "รับ/ปฏิเสธงาน Maintenance", "ช่างที่มี role MTN_*", ""],
  ["ช่าง UT", "รับ/ปฏิเสธงาน Utility", "ช่างที่มี role UT_*", ""],
  ["ช่าง ENG", "รับ/ปฏิเสธงาน Engineering", "ช่างที่มี role ENG_*", ""],
  ["Admin", "จัดการ Role และ Mail Test", "Admin อย่างน้อย 1 คน", ""],
  ["Machine Master", "ค้นหาเครื่องจักร", "มีรหัสเครื่องจักรที่ User รู้จัก", ""],
  ["Problem Master", "เลือกปัญหา", "มีรหัสปัญหาที่ใช้จริง", ""],
  ["Cost Element", "ค่าใช้จ่าย/บัญชี", "มีข้อมูล code/name ที่ใช้จริง", ""],
  ["ไฟล์ทดสอบ", "แนบไฟล์", "PDF, JPG, PNG และไฟล์ที่ไม่ควรผ่าน", "ใช้ไฟล์ไม่เกิน limit"],
];
styleBody(data.getRange("A5:D15"));
data.getRange("F4:H4").values = [["สถานะผลทดสอบ", "ใช้เมื่อ", "คำอธิบาย"]];
styleHeader(data.getRange("F4:H4"));
data.getRange("F5:H9").values = [
  ["ผ่าน", "ทดสอบแล้วถูกต้อง", "ผลตรงตามที่ควรเห็น"],
  ["ไม่ผ่าน", "เจอปัญหา", "ต้องเปิด defect หรือแจ้งทีมแก้"],
  ["ติดปัญหา", "ทดสอบต่อไม่ได้", "เช่น user ไม่มีสิทธิ์, master data ไม่พร้อม"],
  ["ยังไม่ทดสอบ", "ยังไม่ได้เริ่ม", "ค่าเริ่มต้นใน checklist"],
  ["ไม่เกี่ยวข้อง", "ไม่ต้องทดสอบในรอบนี้", "ใช้เมื่อ scope ไม่รวมข้อนั้น"],
];
styleBody(data.getRange("F5:H9"));
data.getRange("A:H").format.columnWidth = 24;
data.getRange("B:C").format.columnWidth = 38;
data.getRange("G:H").format.columnWidth = 28;

const issue = workbook.worksheets.add("บันทึกปัญหา");
addTitle(issue, "บันทึกปัญหาระหว่าง UAT", "ถ้าข้อไหนไม่ผ่าน ให้บันทึกปัญหาที่นี่เพื่อใช้ตามแก้และ Retest", "I");
issue.getRange("A4:I4").values = [["วันที่พบ", "รหัสทดสอบ", "ผู้พบปัญหา", "หน้าจอ", "อธิบายปัญหา", "ความรุนแรง", "ผู้รับผิดชอบ", "สถานะแก้ไข", "หมายเหตุ/หลักฐาน"]];
styleHeader(issue.getRange("A4:I4"));
issue.getRange("A5:I34").values = Array.from({ length: 30 }, () => ["", "", "", "", "", "", "", "เปิดใหม่", ""]);
styleBody(issue.getRange("A5:I34"));
issue.getRange("A:A").format.columnWidth = 14;
issue.getRange("B:D").format.columnWidth = 18;
issue.getRange("E:E").format.columnWidth = 46;
issue.getRange("F:H").format.columnWidth = 16;
issue.getRange("I:I").format.columnWidth = 34;

const status = workbook.worksheets.add("สถานะ JR");
addTitle(status, "สถานะ JR ที่ต้องตรวจระหว่าง UAT", "ใช้เทียบหลังทำ action สำคัญ เช่น Submit, Approve, Assign, Accept, Closed", "F");
status.getRange("A4:F4").values = [["จังหวะที่ทดสอบ", "สถานะที่ควรได้", "Seq", "Seq Sup", "คำอธิบายที่ User เห็น", "หมายเหตุ"]];
styleHeader(status.getRange("A4:F4"));
status.getRange("A5:F13").values = [
  ["บันทึกร่าง", "DRAFT", 10, 101, "ร่าง", "ยังไม่ส่งอนุมัติ"],
  ["Submit JR", "WAIT_APPROVE", 20, 201, "รออนุมัติ", "ผู้อนุมัติลำดับแรกต้องเห็น"],
  ["ผู้อนุมัติส่งกลับ", "REVISE", 20, 220, "ส่งกลับแก้ไข", "ผู้แจ้งงานต้องแก้ได้"],
  ["ผู้อนุมัติ Reject", "REJECTED", 20, 230, "ไม่อนุมัติ", "Flow จบ"],
  ["อนุมัติครบ", "WAIT_ASSIGN", 30, 301, "รอมอบหมาย", "Dispatcher/Admin ต้องเห็น"],
  ["มอบหมายงานแล้ว", "WAIT_ACCEPT", 40, 401, "รอช่างตอบรับ", "ช่างต้องเห็นงาน"],
  ["ช่างรับงานครบ", "ACCEPTED", 40, 410, "รับงานแล้ว", "พร้อมส่ง/เชื่อม CMMS"],
  ["ช่างปฏิเสธ", "WAIT_ASSIGN", 30, 301, "รอมอบหมาย", "กลับไปให้มอบหมายใหม่"],
  ["CMMS ปิดงาน", "CLOSED", 90, 999, "ปิดงาน", "ทุกหน้าต้องแสดงปิดงาน"],
];
styleBody(status.getRange("A5:F13"));
status.getRange("A:F").format.columnWidth = 22;
status.getRange("E:F").format.columnWidth = 34;

for (const sheetName of ["สรุปการทดสอบ", "รายการทดสอบ", "ข้อมูลที่ต้องเตรียม", "บันทึกปัญหา", "สถานะ JR"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(path.join(outputDir, `thai-${sheetName}.png`), new Uint8Array(await preview.arrayBuffer()));
}

console.log((await workbook.inspect({
  kind: "table",
  range: "รายการทดสอบ!A1:L18",
  include: "values",
  tableMaxRows: 18,
  tableMaxCols: 12,
  maxChars: 7000,
})).ndjson);

console.log((await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  maxChars: 1000,
})).ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(path.join(outputDir, "JR_Online_UAT_Thai_UserFriendly.xlsx"));
