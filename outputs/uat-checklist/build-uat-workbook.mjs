import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = path.resolve("outputs/uat-checklist");
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();
workbook.comments.setSelf({ displayName: "User" });

const COLORS = {
  maroon: "#7F1D1D",
  dark: "#111827",
  header: "#374151",
  light: "#F8FAFC",
  softRed: "#FEE2E2",
  softAmber: "#FEF3C7",
  softGreen: "#DCFCE7",
  softBlue: "#DBEAFE",
  border: "#CBD5E1",
  muted: "#64748B",
  white: "#FFFFFF",
};

const uatCases = [
  ["PRE-01", "Pre-UAT", "Critical", "IT/Admin", "ตรวจสอบ URL UAT และ APP_BASE_URL", "เปิด URL จากเครื่องใน LAN และตรวจสอบ link base ใน email", "เข้าเว็บได้จาก LAN และลิงก์ในอีเมลชี้ไป UAT URL ถูกต้อง", "APP_BASE_URL, firewall, allowedDevOrigins"],
  ["PRE-02", "Pre-UAT", "Critical", "IT/Admin", "ตรวจสอบ LDAP", "Login ด้วย user จริงอย่างน้อย 1 คนต่อบทบาท", "Login สำเร็จและข้อมูล user/department/cost center ถูกต้อง", "LDAP_URL, LDAP_BASE_DN, LDAP_DOMAIN"],
  ["PRE-03", "Pre-UAT", "Critical", "IT/Admin", "ตรวจสอบ SMTP", "ส่งอีเมลทดสอบหรือ submit JR ให้เกิด email", "อีเมลออกจริง ผู้รับเปิดลิงก์ได้", "SMTP_HOST, SMTP_PORT, SMTP_FROM"],
  ["PRE-04", "Pre-UAT", "High", "IT/Admin", "ตรวจสอบ uploads folder", "แนบไฟล์ PDF/JPG/PNG และ submit", "ไฟล์ถูกย้ายจาก uploads/tmp ไป uploads/jr ตาม JR No.", "สิทธิ์เขียน folder uploads"],
  ["PRE-05", "Pre-UAT", "High", "IT/Admin", "ตรวจสอบ role seed", "ตรวจ jr_role_user สำหรับ admin/dispatcher/technician", "แต่ละบทบาทเห็นเมนูและ action ตามสิทธิ์", "ADMIN, DISPATCHER, MTN/UT/ENG team roles"],

  ["AUTH-01", "Login & Session", "Critical", "Requester", "Login สำเร็จด้วย LDAP", "กรอก username/password ที่ถูกต้อง", "เข้า main page ได้และแสดงชื่อผู้ใช้ถูกต้อง", "ไม่ log password"],
  ["AUTH-02", "Login & Session", "High", "Requester", "Login ไม่สำเร็จ", "กรอกรหัสผิดหรือ user ไม่มีใน LDAP", "ระบบแจ้ง error และไม่สร้าง session", ""],
  ["AUTH-03", "Login & Session", "High", "Requester", "Logout", "กด logout แล้วกลับเข้า protected page", "session cookie ถูกล้างและถูกส่งไป login", ""],
  ["AUTH-04", "Login & Session", "Medium", "Requester", "Session หมดอายุ", "ปล่อย session หมดอายุแล้ว refresh", "ระบบให้ login ใหม่โดยไม่เกิด crash", ""],

  ["REQ-01", "Create JR", "Critical", "Requester", "เปิดหน้า Create JR", "เข้าเมนู Create JR", "ฟอร์มโหลดข้อมูล requester และ lookup พร้อมใช้งาน", "app/create-jr"],
  ["REQ-02", "Create JR", "Critical", "Requester", "กรอก JR ครบและ Submit", "กรอก requester, cost center, date, cost type, work type, approver, detail, operation status", "สร้าง JR No. ถูก format และสถานะเป็น WAIT_APPROVE / 20 / 201", "เลข JR ตาม plant + yyyy-mm-dd + running"],
  ["REQ-03", "Create JR", "High", "Requester", "Validate required fields", "เว้นช่องบังคับแล้ว submit", "ระบบแจ้งช่องที่ขาดและไม่สร้าง JR", "Breakdown ไม่บังคับ Ranking"],
  ["REQ-04", "Create JR", "High", "Requester", "Budget No. ยาวเกิน 12 ตัว", "กรอก Budget No. มากกว่า 12 ตัวแล้ว submit", "ระบบแจ้ง validation และไม่บันทึก", ""],
  ["REQ-05", "Create JR", "High", "Requester", "Machine lookup", "ค้นหารหัสเครื่องจักรและเลือก", "ค่า code/name แสดงถูกต้องและถูกบันทึกกับ JR", "mc_mstr"],
  ["REQ-06", "Create JR", "High", "Requester", "Problem lookup", "ค้นหา problem code/detail และเลือก", "ค่า problem code/detail ถูกบันทึกแยก field", "pbm_mstr"],
  ["REQ-07", "Create JR", "Medium", "Requester", "Cost element lookup", "ค้นหา Cost Element", "code/name ถูกเติมและแสดงใน preview/email", "ac_mstr"],
  ["REQ-08", "Create JR", "High", "Requester", "เลือก approver หลายลำดับ", "เพิ่ม approver 2-3 คนแล้ว submit", "jr_appr ถูกสร้างตาม seq และอนุมัติตามลำดับ", "jr_appr_seq"],
  ["REQ-09", "Create JR", "High", "Requester", "Preview JR", "เปิด preview หลัง submit", "ข้อมูล JR, approver, attachment, status แสดงครบ", "app/preview-jr"],
  ["REQ-10", "Create JR", "Medium", "Requester", "Mobile responsive form", "เปิด create/preview บนมือถือหรือ viewport แคบ", "ข้อความไม่ทับกัน ปุ่มกดได้ครบ", ""],

  ["DRAFT-01", "Draft", "Critical", "Requester", "Save Draft", "กรอกข้อมูลบางส่วนและกด Save Draft", "สถานะ DRAFT / 10 / 101 หรือบันทึกร่างถูกเก็บโดยไม่ออก JR No. จริง", "jr_req_draft_data"],
  ["DRAFT-02", "Draft", "High", "Requester", "เปิด Draft กลับมาแก้", "เข้า My JR และเปิด draft", "ข้อมูลเดิมรวม attachment metadata ถูก restore", ""],
  ["DRAFT-03", "Draft", "Critical", "Requester", "Submit จาก Draft", "เปิด draft กรอกข้อมูลครบแล้ว submit", "ได้ JR No. ใหม่และเปลี่ยนเป็น WAIT_APPROVE", ""],
  ["DRAFT-04", "Draft", "High", "Requester", "Delete Draft", "ลบ draft ที่ยังไม่ submit", "รายการหายจาก My JR และ temp attachment ถูกลบ", ""],
  ["DRAFT-05", "Draft", "High", "Admin", "Admin แก้ draft ของคนอื่น", "Admin เปิด draft ของ requester อื่นและ save", "บันทึกสำเร็จและมี audit log jr_draft_log", "เฉพาะเปิดใช้ admin role"],

  ["ATT-01", "Attachment", "Critical", "Requester", "แนบ PDF", "Upload PDF ที่ถูกต้องและ submit", "ไฟล์ผ่าน validation และเปิดดูได้", "ขนาดต่อไฟล์ <= 10 MB"],
  ["ATT-02", "Attachment", "High", "Requester", "แนบ JPG/PNG", "Upload รูปภาพ JPG/PNG", "preview/list แสดงชื่อไฟล์ และ submit ได้", "ตรวจ file signature"],
  ["ATT-03", "Attachment", "High", "Requester", "ปฏิเสธชนิดไฟล์ไม่อนุญาต", "Upload .exe/.xlsx/.txt หรือไฟล์ spoof extension", "ระบบไม่รับไฟล์และแจ้ง error", "Allowed: PDF/JPG/PNG"],
  ["ATT-04", "Attachment", "High", "Requester", "ขนาดไฟล์เกินกำหนด", "Upload ไฟล์ > 10 MB หรือรวม > 50 MB", "ระบบปฏิเสธและไม่ค้าง temp file ผิดปกติ", ""],
  ["ATT-05", "Attachment", "High", "Authorized viewer", "เปิดดู attachment หลัง submit", "Requester/approver/dispatcher/technician ที่เกี่ยวข้องเปิดไฟล์", "เปิดหรือดาวน์โหลดได้ตามสิทธิ์ JR", "attachment access based on JR authorization"],
  ["ATT-06", "Attachment", "Critical", "Unauthorized user", "ห้ามเปิด attachment ข้าม JR", "ใช้ user ที่ไม่เกี่ยวข้องเปิด attachment URL โดยตรง", "ระบบปฏิเสธด้วย 403/404", "security test"],

  ["MYJR-01", "My JR", "High", "Requester", "ดูรายการ JR ของตนเอง", "เข้า My JR หลังสร้าง draft/submitted/revise", "รายการแสดง JR ของตนเองพร้อมสถานะถูกต้อง", "app/my-jr"],
  ["MYJR-02", "My JR", "Medium", "Requester", "กรองเดือน/ค้นหา", "ใช้ month picker หรือ filter ที่มี", "รายการตรงช่วงวันที่และไม่แสดงข้อมูลผิดคน", ""],
  ["MYJR-03", "My JR", "High", "Requester", "Recall JR", "Recall JR ที่ยังรออนุมัติถ้าระบบเปิด action", "สถานะ/approval/email/log ถูกต้อง", "app/api/jr-requests/recall"],
  ["MYJR-04", "My JR", "Medium", "Requester", "Remind approver", "กด remind approval", "ส่ง email reminder สำเร็จและไม่ expose token", "app/api/jr-requests/remind-approval"],

  ["APPR-01", "Approval", "Critical", "Approver 1", "เห็นงานรออนุมัติ", "Login approver ลำดับแรก", "เห็นเฉพาะ JR ที่ตนเป็น current approver", "app/approval-jr"],
  ["APPR-02", "Approval", "Critical", "Approver 1", "Approve ลำดับแรก", "กด Approve พร้อม/ไม่พร้อม remark", "jr_appr step 1 = APPROVED และส่งต่อ approver ถัดไป", "ยังคง WAIT_APPROVE ถ้ามี next approver"],
  ["APPR-03", "Approval", "Critical", "Approver สุดท้าย", "Approve ครบทุกลำดับ", "Approver สุดท้ายกด Approve", "JR เปลี่ยนเป็น WAIT_ASSIGN / 30 / 301", ""],
  ["APPR-04", "Approval", "Critical", "Approver", "Revise", "กด Revise พร้อม remark", "JR เปลี่ยนเป็น REVISE และ requester แก้ไข/submit ใหม่ได้", ""],
  ["APPR-05", "Approval", "Critical", "Approver", "Reject", "กด Reject พร้อม remark", "JR เปลี่ยนเป็น REJECTED / 20 / 230 และ flow จบ", ""],
  ["APPR-06", "Approval", "High", "Unauthorized approver", "ห้ามอนุมัติแทนลำดับ", "Login user ที่ไม่ใช่ current approver แล้วเรียก action", "ระบบปฏิเสธ FORBIDDEN", "ยกเว้น admin override ที่ตั้งใจเปิด"],
  ["APPR-07", "Approval", "High", "Approver", "Completed approvals", "เข้า tab/history งานที่อนุมัติแล้ว", "แสดงรายการที่เคย approve/revise/reject พร้อมเวลา/remark", ""],
  ["APPR-08", "Approval Email", "Critical", "Approver", "Approve ผ่าน email link", "เปิด email แล้วกด Approve", "token ใช้งานได้ครั้งที่ควร และสถานะเปลี่ยนถูกต้อง", "email-approval"],
  ["APPR-09", "Approval Email", "High", "Approver", "Revise/Reject ผ่าน email link", "เปิด email แล้วกด Revise หรือ Reject", "ผลเหมือนหน้าเว็บและมี remark/confirmation", ""],
  ["APPR-10", "Approval Email", "Critical", "Security", "Token หมดอายุ/ใช้ซ้ำ/ผิด token", "เปิด link token ไม่ถูกต้องหรือเคยใช้แล้ว", "ระบบปฏิเสธ ไม่เปลี่ยนสถานะ และไม่ expose token", ""],

  ["REV-01", "Revise", "Critical", "Requester", "เปิด JR ที่ถูก Revise", "Requester เข้า My JR แล้วเปิดรายการ REVISE", "ฟอร์มแสดงข้อมูลเดิมและ remark ที่เกี่ยวข้อง", ""],
  ["REV-02", "Revise", "Critical", "Requester", "Save Revise", "แก้ข้อมูลบางส่วนแล้ว save โดยยังไม่ submit", "ข้อมูลถูกบันทึก สถานะยัง REVISE", ""],
  ["REV-03", "Revise", "Critical", "Requester", "Resubmit Revise", "แก้ข้อมูลและ submit ใหม่", "rev เพิ่มขึ้น, approver list ถูกสร้างใหม่, กลับ WAIT_APPROVE", ""],
  ["REV-04", "Revise", "High", "Requester", "เพิ่ม attachment ตอน revise", "แนบไฟล์เพิ่มแล้ว submit revise", "ไฟล์ใหม่ถูกผูกกับ JR No. เดิม", ""],

  ["ASSIGN-01", "Assignment", "Critical", "Dispatcher/Admin", "เห็น JR รอมอบหมาย", "Login dispatcher/admin หลัง approval ครบ", "เห็น JR WAIT_ASSIGN ใน Assigned/Assignment queue", "app/assigned-jr"],
  ["ASSIGN-02", "Assignment", "Critical", "Dispatcher/Admin", "Assign technician 1 หน่วยงาน", "เลือก unit/team/technician แล้วมอบหมาย", "jr_assign = ASSIGNED และ JR เป็น WAIT_ACCEPT / 40 / 401", "M/UT/ENG"],
  ["ASSIGN-03", "Assignment", "High", "Dispatcher/Admin", "Assign หลายหน่วยงาน", "มอบหมาย M, UT, ENG ตามที่เกี่ยวข้อง", "สร้าง/merge assignment แยก unit ไม่ซ้ำ", "unique per req/unit"],
  ["ASSIGN-04", "Assignment", "High", "Dispatcher", "จำกัดสิทธิ์ตาม team", "Dispatcher team NE1 ลอง assign team อื่น", "ระบบปฏิเสธข้าม team", "C_NE1/C_HK1/C_NK1/C_NK2"],
  ["ASSIGN-05", "Assignment", "High", "Dispatcher/Admin", "แก้รายละเอียดงานตอน assignment", "แก้ JR detail ในรายการที่อนุญาต", "บันทึก detail ใหม่และ jr_log EDIT_DETAIL", ""],
  ["ASSIGN-06", "Assignment Email", "High", "Technician", "Technician ได้อีเมลมอบหมาย", "หลัง assign ตรวจอีเมลช่าง", "มี Accept/Reject/Open JR links และข้อมูล JR ถูกต้อง", ""],
  ["ASSIGN-07", "Assignment", "Critical", "Unauthorized user", "ห้าม assign โดยไม่มี role", "Login requester ธรรมดาเรียก assign action", "ระบบปฏิเสธและไม่สร้าง assignment", ""],

  ["TECH-01", "Technician", "Critical", "Technician", "เห็นงานที่ถูก assign", "Login technician ที่ถูกมอบหมาย", "เห็น JR ใน Technician/Assigned list", "app/technician-jr"],
  ["TECH-02", "Technician", "Critical", "Technician", "Accept job", "กด Accept งานที่เป็น ASSIGNED", "assignment = ACCEPTED; ถ้าทุก assignment accepted JR = ACCEPTED / 40 / 410", ""],
  ["TECH-03", "Technician", "Critical", "Technician", "Reject job", "กด Reject พร้อมเหตุผล", "assignment = REJECTED และ JR กลับ WAIT_ASSIGN / 30 / 301", ""],
  ["TECH-04", "Technician", "High", "Technician", "Reject ต้องมีเหตุผล", "กด Reject โดยไม่กรอกเหตุผล", "ระบบแจ้ง validation และไม่เปลี่ยนสถานะ", "remark <= 1000"],
  ["TECH-05", "Technician", "High", "Technician", "เพิ่ม team member", "หลัง accept หรือก่อนตาม flow เพิ่มสมาชิกทีม", "jr_assign_team ถูกสร้าง ACTIVE และ whoCanRead เพิ่มสมาชิก", ""],
  ["TECH-06", "Technician Email", "High", "Technician", "Accept ผ่าน email assignment link", "เปิด email แล้วกด Accept", "ผลเหมือนหน้าเว็บและ token ถูกตรวจสอบ", "email-assignment"],
  ["TECH-07", "Technician Email", "High", "Technician", "Reject ผ่าน email assignment link", "เปิด email แล้วกด Reject พร้อมเหตุผล", "ผลเหมือนหน้าเว็บและแจ้ง dispatcher/requester", ""],
  ["TECH-08", "Technician", "Critical", "Unauthorized technician", "ห้ามรับงานของคนอื่น", "Technician อื่นเรียก accept/reject assignmentId", "ระบบปฏิเสธและไม่เปลี่ยนสถานะ", ""],

  ["CMMS-01", "CMMS", "Critical", "System/IT", "ส่งข้อมูลเข้า CMMS หลัง accept", "หลัง assignment accepted ครบ ตรวจข้อมูลฝั่ง CMMS หรือ table integration", "ข้อมูล JR ถูกส่ง/พร้อมส่งเข้า CMMS ตาม mapping", "ขึ้นกับ integration ที่เปิดใช้"],
  ["CMMS-02", "CMMS", "Critical", "System/IT", "รับสถานะปิดงานจาก CMMS", "เรียก status-sync ด้วยข้อมูลปิดงาน", "jr_req_status = CLOSED, seq = 90, seq_sup = 999", "app/api/cmms/status-sync"],
  ["CMMS-03", "CMMS", "High", "Requester/Dispatcher", "แสดง Closed ใน UI", "เปิด My JR/Assigned/Preview หลัง CMMS sync", "สถานะปิดงานแสดงถูกต้องทุกหน้า", ""],
  ["CMMS-04", "CMMS", "Medium", "IT/CMMS", "ยืนยันสถานะฝั่ง jrb_hist/jrp_hist", "ตรวจว่าฝั่ง CMMS ต้องการให้ JR Online update S_CLOSED หรือไม่", "ได้ข้อสรุป owner ของสถานะ CMMS", "pending discussion จาก README"],

  ["ADMIN-01", "Admin & Roles", "Critical", "Admin", "เปิด Admin Users", "Login admin เข้า /admin/users", "เห็นรายการ role user และจัดการได้ตามสิทธิ์", "app/admin/users"],
  ["ADMIN-02", "Admin & Roles", "High", "Admin", "เพิ่ม role user", "เพิ่ม dispatcher/technician role ใหม่", "บันทึกสำเร็จและ user ได้สิทธิ์หลัง login/refresh", "jr_role_user"],
  ["ADMIN-03", "Admin & Roles", "High", "Admin", "ปิด/แก้ role user", "แก้ role หรือ status", "เมนู/action เปลี่ยนตามสิทธิ์ใหม่และมี log", "jr_role_log"],
  ["ADMIN-04", "Admin & Roles", "Medium", "Admin", "Mail test page", "เปิด /admin/mail-test และส่งทดสอบ", "ส่งอีเมลได้หรือแจ้ง error ชัดเจน", ""],

  ["SEC-01", "Security", "Critical", "Security/IT", "JWT cookie security", "ตรวจ cookie หลัง login", "cookie ไม่ expose token ใน UI และ protected route ต้องมี session", ""],
  ["SEC-02", "Security", "Critical", "Unauthorized access to JR", "User ไม่เกี่ยวข้องเปิด preview JR ของคนอื่น", "ระบบปฏิเสธหรือไม่แสดงข้อมูลลับ", "jr_req_whoCanRead"],
  ["SEC-03", "Security", "High", "Input validation", "กรอก script/HTML ใน detail/remark", "ระบบไม่ execute script และแสดงผลปลอดภัย", "XSS check"],
  ["SEC-04", "Security", "High", "Error response", "ทำ API request ผิดรูปแบบ", "response เป็น { success:false,error } และไม่เห็น stack trace", ""],

  ["UI-01", "UI/UX", "High", "All roles", "เมนูตาม role", "Login requester/approver/dispatcher/technician/admin", "sidebar/menu แสดงเฉพาะที่ควรเห็น", ""],
  ["UI-02", "UI/UX", "Medium", "All roles", "Loading/error states", "จำลอง network ช้า/DB error ในหน้าหลัก", "มี loading/error ที่อ่านรู้เรื่อง ไม่ค้างจอว่าง", ""],
  ["UI-03", "UI/UX", "Medium", "All roles", "ภาษาไทยและคำแจ้งเตือน", "ทดสอบ submit/approve/reject/assign error", "ข้อความไทยสื่อสารชัดและ tone สอดคล้องกัน", ""],
  ["UI-04", "UI/UX", "Medium", "All roles", "Print/PDF preview", "เปิด preview และกด print", "หน้าพิมพ์/PDF อ่านครบ ไม่ตัดข้อมูลสำคัญ", ""],
  ["UI-05", "UI/UX", "Medium", "All roles", "Browser compatibility", "ทดสอบ Chrome/Edge บนจอสำนักงาน", "layout ใช้งานได้ ไม่มี overlap", ""],
];

const seedRows = [
  ["Requester", "ผู้แจ้งงานทั่วไป", "สร้าง/บันทึกร่าง/submit/ดู My JR", "ต้องมี emp_mstr พร้อม email/department/cost center"],
  ["Approver 1", "ผู้อนุมัติลำดับแรก", "อนุมัติ/ส่งแก้/ไม่อนุมัติ", "ต้องมี email เพื่อรับ approval link"],
  ["Approver 2", "ผู้อนุมัติลำดับถัดไป", "ทดสอบ sequential approval", "ใช้คนละ user กับ Approver 1"],
  ["Dispatcher", "ผู้มอบหมายงาน", "เห็น WAIT_ASSIGN และ assign technician", "role DISPATCHER หรือ C_* ตามทีม"],
  ["Technician M", "ช่าง Maintenance", "รับ/ปฏิเสธงาน เพิ่มทีม", "role MTN_NE1/HK1/NK1/NK2"],
  ["Technician UT", "ช่าง Utility", "รับ/ปฏิเสธงาน เพิ่มทีม", "role UT_NE1/HK1/NK1/NK2"],
  ["Technician ENG", "ช่าง Engineering", "รับ/ปฏิเสธงาน เพิ่มทีม", "role ENG_NE1/HK1/NK1/NK2"],
  ["Admin", "ผู้ดูแลระบบ", "admin users/mail test/override ที่อนุญาต", "role ADMIN หรือ JR_ADMIN_USERS"],
  ["Unauthorized user", "user ที่ไม่เกี่ยวข้อง", "negative security tests", "ไม่ควรเห็น JR/attachment/action ของคนอื่น"],
];

const envRows = [
  ["Server", "Node.js/Git ติดตั้ง", "รัน npm install/build/start ได้", ""],
  ["Network", "LAN access", "เครื่อง UAT อื่นเข้า URL ได้", "เปิด port 3000 หรือ reverse proxy 80/443"],
  ["Database", "SQL Server connection", "DATABASE_URL เชื่อมต่อและสิทธิ์ SELECT/INSERT/UPDATE พร้อม", "JR_Online + master tables"],
  ["LDAP", "LDAP connection", "Login user จริงได้", "LDAP_URL/BASE_DN/DOMAIN"],
  ["SMTP", "SMTP connection", "ส่งอีเมลออกได้", "SMTP_HOST/PORT/USER/PASS/FROM"],
  ["Storage", "uploads folder", "process เขียน uploads/tmp และ uploads/jr ได้", "ตรวจ permission"],
  ["Config", "APP_BASE_URL", "อีเมล link เปิดกลับ UAT ถูก host/port", "สำคัญมาก"],
  ["Roles", "jr_role_user", "role admin/dispatcher/technician ครบ", "ใช้ import script/SQL ที่เตรียมไว้"],
  ["Data", "master data", "emp_mstr, cc_mstr, ac_mstr, mc_mstr, pbm_mstr มีข้อมูลทดสอบ", ""],
  ["Backup", "DB backup", "มี backup ก่อนเริ่ม UAT", "เผื่อ reset test data"],
];

const statusRows = [
  ["DRAFT", "ร่าง", 10, 101, "กำลังสร้างเอกสาร ยังไม่ submit"],
  ["SAVE_DRAFT", "บันทึกร่าง", 10, 110, "บันทึกเอกสารร่าง"],
  ["WAIT_APPROVE", "รออนุมัติ", 20, 201, "รอ approver ตามลำดับ"],
  ["APPROVED", "อนุมัติแล้ว", 20, 210, "สถานะ approval step"],
  ["REVISE", "ส่งกลับแก้ไข", 20, 220, "requester ต้องแก้และ resubmit"],
  ["REJECTED", "ไม่อนุมัติ", 20, 230, "จบ flow approval"],
  ["WAIT_ASSIGN", "รอมอบหมาย", 30, 301, "approval ครบ รอ dispatcher/admin assign"],
  ["WAIT_ACCEPT", "รอช่างตอบรับ", 40, 401, "assign แล้ว รอ technician accept/reject"],
  ["ACCEPTED", "รับงานแล้ว", 40, 410, "technician รับงานครบ"],
  ["TEC_REJECT", "ช่างปฏิเสธงาน", 40, 420, "สถานะย่อยจาก assignment reject"],
  ["IN_PROGRESS", "กำลังดำเนินการ", 50, 501, "สถานะรองรับงานกำลังทำ"],
  ["CANCELLED", "ยกเลิกงาน", 80, 888, "ยกเลิกงาน"],
  ["CLOSED", "ปิดงาน", 90, 999, "ปิดจาก CMMS"],
];

function setTitle(sheet, title, subtitle, lastCol = "H") {
  sheet.showGridLines = false;
  sheet.getRange(`A1:${lastCol}1`).merge();
  sheet.getRange("A1").values = [[title]];
  sheet.getRange("A1").format = {
    fill: COLORS.dark,
    font: { bold: true, color: COLORS.white, size: 16 },
    horizontalAlignment: "left",
  };
  sheet.getRange(`A2:${lastCol}2`).merge();
  sheet.getRange("A2").values = [[subtitle]];
  sheet.getRange("A2").format = {
    fill: COLORS.light,
    font: { color: COLORS.muted, size: 10 },
    wrapText: true,
  };
  sheet.getRange(`A1:${lastCol}2`).format.borders = { preset: "outside", style: "thin", color: COLORS.border };
}

function styleHeader(range) {
  range.format = {
    fill: COLORS.maroon,
    font: { bold: true, color: COLORS.white },
    horizontalAlignment: "center",
    verticalAlignment: "middle",
    wrapText: true,
  };
}

function styleBody(range) {
  range.format = {
    fill: COLORS.white,
    font: { color: COLORS.dark, size: 10 },
    verticalAlignment: "top",
    wrapText: true,
  };
  range.format.borders = {
    insideHorizontal: { style: "thin", color: "#E2E8F0" },
    insideVertical: { style: "thin", color: "#E2E8F0" },
    top: { style: "thin", color: COLORS.border },
    bottom: { style: "thin", color: COLORS.border },
    left: { style: "thin", color: COLORS.border },
    right: { style: "thin", color: COLORS.border },
  };
}

const overview = workbook.worksheets.add("ภาพรวม");
setTitle(overview, "JR Online UAT Checklist", "ไฟล์นี้สรุป scope ที่ควรทดสอบสำหรับ UAT: environment, role, main JR workflow, security, CMMS และ UI/UX", "H");
overview.getRange("A4:H4").values = [["รายการสรุป", "จำนวน", "สูตร/คำอธิบาย", "", "ผล UAT", "จำนวน", "สูตร/คำอธิบาย", "หมายเหตุ"]];
styleHeader(overview.getRange("A4:H4"));
overview.getRange("A5:C14").values = [
  ["จำนวน Test Case ทั้งหมด", null, "นับจากชีต UAT_Cases"],
  ["Critical", null, "priority = Critical"],
  ["High", null, "priority = High"],
  ["Medium", null, "priority = Medium"],
  ["Pre-UAT", null, "รายการเตรียมระบบก่อน user test"],
  ["Core Workflow", null, "Create/Draft/Approval/Assignment/Technician"],
  ["Security", null, "สิทธิ์, token, attachment, error response"],
  ["CMMS", null, "integration/closed status"],
  ["Admin & Roles", null, "role management"],
  ["UI/UX", null, "responsive, print, browser"],
];
overview.getRange("B5:B14").values = [[80], [32], [37], [11], [5], [38], [4], [4], [4], [5]];
overview.getRange("E5:G10").values = [
  ["Pass", null, "ผู้ทดสอบกรอกผลในชีต UAT_Cases"],
  ["Fail", null, ""],
  ["Blocked", null, ""],
  ["Not Run", null, ""],
  ["N/A", null, ""],
  ["Progress", null, "Pass / (Pass+Fail+Blocked+Not Run)"],
];
overview.getRange("F5:F10").values = [[0], [0], [0], [80], [0], [0]];
overview.getRange("F10").format.numberFormat = "0%";
styleBody(overview.getRange("A5:H14"));
overview.getRange("A16:H16").values = [["UAT Flow หลัก", "Requester", "Draft", "Approval", "Assignment", "Technician", "CMMS", "Closed"]];
styleHeader(overview.getRange("A16:H16"));
overview.getRange("A17:H18").values = [
  ["Happy path", "สร้าง JR", "Submit", "Approve ครบ", "Assign", "Accept", "ส่ง/รับสถานะ", "CLOSED"],
  ["Exception path", "Save/Delete Draft", "Revise/Resubmit หรือ Reject", "Reject/Token invalid", "แก้ detail / assign ใหม่", "Reject + เพิ่มทีม", "sync fail/confirm owner", "แสดงสถานะถูกต้อง"],
];
styleBody(overview.getRange("A17:H18"));
overview.getRange("A20:H20").values = [["คำแนะนำการใช้ไฟล์", "กรอก Tester, Result, Evidence/Bug ID และ Remark ในชีต UAT_Cases", "", "", "", "", "", ""]];
overview.getRange("A20:H20").merge(true);
overview.getRange("A20:H20").format = { fill: COLORS.softBlue, font: { bold: true, color: COLORS.dark }, wrapText: true };
overview.getRange("A:D").format.columnWidth = 20;
overview.getRange("E:H").format.columnWidth = 18;
overview.getRange("A2:H2").format.rowHeight = 34;

const cases = workbook.worksheets.add("UAT_Cases");
setTitle(cases, "UAT Cases", "กรอกผล UAT ในคอลัมน์ Result / Tester / Evidence / Remark ได้โดยตรง", "M");
const caseHeaders = ["Test ID", "Area", "Priority", "Role", "สิ่งที่ต้องทดสอบ", "ขั้นตอน", "Expected Result", "Note/Dependency", "Result", "Tester", "Test Date", "Evidence/Bug ID", "Remark"];
cases.getRange("A4:M4").values = [caseHeaders];
styleHeader(cases.getRange("A4:M4"));
cases.getRangeByIndexes(4, 0, uatCases.length, 8).values = uatCases;
cases.getRangeByIndexes(4, 8, uatCases.length, 5).values = Array.from({ length: uatCases.length }, () => ["Not Run", "", null, "", ""]);
styleBody(cases.getRangeByIndexes(4, 0, uatCases.length, 13));
cases.getRange("A4:M4").format.rowHeight = 30;
cases.freezePanes.freezeRows(4);
cases.getRange(`K5:K${uatCases.length + 4}`).setNumberFormat("yyyy-mm-dd");
cases.getRange("A:A").format.columnWidth = 11;
cases.getRange("B:B").format.columnWidth = 18;
cases.getRange("C:C").format.columnWidth = 12;
cases.getRange("D:D").format.columnWidth = 18;
cases.getRange("E:E").format.columnWidth = 30;
cases.getRange("F:F").format.columnWidth = 42;
cases.getRange("G:G").format.columnWidth = 42;
cases.getRange("H:H").format.columnWidth = 30;
cases.getRange("I:I").format.columnWidth = 12;
cases.getRange("J:J").format.columnWidth = 16;
cases.getRange("K:K").format.columnWidth = 13;
cases.getRange("L:L").format.columnWidth = 18;
cases.getRange("M:M").format.columnWidth = 28;

const seed = workbook.worksheets.add("ข้อมูลตั้งต้น");
setTitle(seed, "ข้อมูลตั้งต้นสำหรับ UAT", "เตรียม user, role และ master data ก่อนเริ่มทดสอบ เพื่อให้ flow ครบตั้งแต่ requester ถึง CMMS", "D");
seed.getRange("A4:D4").values = [["กลุ่มข้อมูล", "ตัวอย่าง/บทบาท", "ใช้ทดสอบ", "หมายเหตุ"]];
styleHeader(seed.getRange("A4:D4"));
seed.getRangeByIndexes(4, 0, seedRows.length, 4).values = seedRows;
styleBody(seed.getRangeByIndexes(4, 0, seedRows.length, 4));
seed.getRange("A16:D16").values = [["Master Data ที่ควรมี", "ตาราง", "ใช้กับหน้าจอ", "หมายเหตุ"]];
styleHeader(seed.getRange("A16:D16"));
seed.getRange("A17:D21").values = [
  ["Employee", "emp_mstr", "Login/requester/approver/email identity", "ควรมี email, manager, department, cost center"],
  ["Cost Center", "cc_mstr", "requester cost center", ""],
  ["Cost Element", "ac_mstr", "cost element lookup", ""],
  ["Machine", "mc_mstr", "machine lookup", ""],
  ["Problem", "pbm_mstr", "problem lookup", ""],
];
styleBody(seed.getRange("A17:D21"));
seed.getRange("A:D").format.columnWidth = 28;

const env = workbook.worksheets.add("Environment");
setTitle(env, "Environment & Deployment Checklist", "รายการตรวจระบบก่อนเปิดให้ user UAT", "D");
env.getRange("A4:D4").values = [["หมวด", "สิ่งที่ต้องตรวจ", "Expected", "หมายเหตุ"]];
styleHeader(env.getRange("A4:D4"));
env.getRangeByIndexes(4, 0, envRows.length, 4).values = envRows;
styleBody(env.getRangeByIndexes(4, 0, envRows.length, 4));
env.getRange("A:D").format.columnWidth = 30;

const status = workbook.worksheets.add("สถานะ JR");
setTitle(status, "JR Status Mapping", "ใช้ตรวจผลหลังแต่ละ action ว่าสถานะหลักและสถานะย่อยถูกต้อง", "E");
status.getRange("A4:E4").values = [["Code", "ชื่อไทย", "Seq", "Seq Sup", "ใช้เมื่อ"]];
styleHeader(status.getRange("A4:E4"));
status.getRangeByIndexes(4, 0, statusRows.length, 5).values = statusRows;
styleBody(status.getRangeByIndexes(4, 0, statusRows.length, 5));
status.getRange("A:A").format.columnWidth = 18;
status.getRange("B:B").format.columnWidth = 22;
status.getRange("C:D").format.columnWidth = 12;
status.getRange("E:E").format.columnWidth = 48;

const evidence = workbook.worksheets.add("Evidence Log");
setTitle(evidence, "Evidence / Bug Log", "ใช้บันทึกรายละเอียด bug หรือหลักฐานเพิ่มเติมที่โยงกับ Test ID", "H");
evidence.getRange("A4:H4").values = [["Test ID", "วันที่พบ", "ผู้ทดสอบ", "Result", "รายละเอียด", "Evidence path/link", "Bug ID", "สถานะติดตาม"]];
styleHeader(evidence.getRange("A4:H4"));
evidence.getRange("A5:H35").values = Array.from({ length: 31 }, () => ["", null, "", "", "", "", "", "Open"]);
styleBody(evidence.getRange("A5:H35"));
evidence.getRange("B5:B35").setNumberFormat("yyyy-mm-dd");
evidence.getRange("A:H").format.columnWidth = 22;
evidence.getRange("E:F").format.columnWidth = 38;

for (const sheetName of ["ภาพรวม", "UAT_Cases", "ข้อมูลตั้งต้น", "Environment", "สถานะ JR", "Evidence Log"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(path.join(outputDir, `${sheetName}.png`), new Uint8Array(await preview.arrayBuffer()));
}

const summary = await workbook.inspect({
  kind: "table",
  range: "ภาพรวม!A4:H20",
  include: "values,formulas",
  tableMaxRows: 20,
  tableMaxCols: 8,
  maxChars: 6000,
});
console.log(summary.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 300 },
  summary: "final formula error scan",
  maxChars: 2000,
});
console.log(errors.ndjson);

const output = await SpreadsheetFile.exportXlsx(workbook);
const outputPath = path.join(outputDir, "JR_Online_UAT_Checklist.xlsx");
await output.save(outputPath);
console.log(outputPath);
