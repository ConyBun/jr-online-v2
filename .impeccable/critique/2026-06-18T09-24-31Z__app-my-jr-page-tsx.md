---
target: หน้า My JR
total_score: 25
p0_count: 0
p1_count: 3
timestamp: 2026-06-18T09-24-31Z
slug: app-my-jr-page-tsx
---
## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|---|---:|---|
| 1 | Visibility of System Status | 3 | สถานะและผลลัพธ์หลักมองเห็นได้ แต่ไอคอนสถานะสื่อความหมายผิดบางกรณี |
| 2 | Match System / Real World | 3 | คำศัพท์สอดคล้องงาน JR เป็นส่วนใหญ่ |
| 3 | User Control and Freedom | 2 | ล้างคำค้นหาได้ แต่ลบ Draft ไม่มี undo หรือ confirmation ที่ชัดเจน |
| 4 | Consistency and Standards | 3 | รูปแบบโดยรวมสอดคล้องระบบ แต่ภาษาไทยและอังกฤษยังปะปนในปุ่ม |
| 5 | Error Prevention | 2 | ป้องกัน Submit ที่ข้อมูลไม่ครบได้ดี แต่ Delete ยังเสี่ยงกดพลาด |
| 6 | Recognition Rather Than Recall | 3 | แอ็กชันและสถานะเห็นชัด ไม่ต้องจำเส้นทางมาก |
| 7 | Flexibility and Efficiency | 2 | ค้นหาและกรองได้ แต่ยังไม่มี sort, bulk action หรือทางลัดสำหรับผู้ใช้ประจำ |
| 8 | Aesthetic and Minimalist Design | 3 | ลำดับสายตาดีขึ้น แต่ summary รวมทั้งหมดเพิ่มข้อมูลไม่มาก |
| 9 | Error Recovery | 2 | มีข้อความสำเร็จ แต่ empty/error state ยังไม่แนะนำการแก้ไขในบริบท |
| 10 | Help and Documentation | 2 | มีเมนูคู่มือส่วนกลาง แต่ไม่มีคำช่วยในจุดตัดสินใจ |
| **Total** | | **25/40** | **Acceptable, พื้นฐานดีแต่ควรแก้จุดเสี่ยงก่อนปล่อย** |

## Anti-Patterns Verdict

ภาพรวมไม่ดูเป็นหน้า AI สำเร็จรูป โทน charcoal, maroon และ work surface สีขาวตรงกับ JR Online และไม่มี gradient text, glassmorphism หรือการ์ดโค้งเกินเหตุ ตัวตรวจ deterministic ไม่พบ anti-pattern ใน `app/my-jr/page.tsx` และ `components/my-jr-lists.tsx` (0 findings)

## Overall Impression

หน้าอ่านง่ายและมี hierarchy ชัดขึ้นมาก จุดที่ควรทำต่อไม่ใช่การเพิ่มลูกเล่น แต่คือทำให้ความหมายของสถานะแม่นยำ ลดความเสี่ยงจากแอ็กชัน และจัด responsive แบบโครงสร้างจริง

## What's Working

- แยก “งานที่ต้องทำต่อ” ออกจากเอกสารที่เกี่ยวข้อง ช่วยให้ผู้ใช้เห็นงานค้างเร็ว
- แถบค้นหาและเดือนอยู่ในกลุ่มเดียวกัน มีปุ่มล้างคำค้นหาและ focus state ที่เห็นได้
- สี maroon ใช้กับ primary action และสถานะสำคัญอย่างมีวินัย

## Priority Issues

### [P1] ไอคอนสถานะเป็นเครื่องหมายสำเร็จทุกสถานะ

**Why it matters:** `CheckCircle2` แสดงกับเอกสารทุกแถว รวมถึงสถานะรอ, revise หรือ reject ทำให้ผู้ใช้ตีความว่างานเสร็จแล้วทั้งที่ยังไม่เสร็จ

**Fix:** map ไอคอนตามกลุ่มสถานะ หรือใช้ไอคอนกลางที่ไม่สื่อว่าเสร็จ หากฐานข้อมูลมีเพียงสี ให้ใช้สีพร้อมข้อความโดยไม่ใส่ check icon

**Suggested command:** `$impeccable clarify`

### [P1] ลบ Draft ได้จากปุ่มตรงโดยไม่มี confirmation

**Why it matters:** เป็น destructive action ที่อยู่ติดกับ Preview, Edit และ Submit ผู้ใช้จอสัมผัสหรือผู้สูงอายุมีโอกาสกดผิดและสูญเสียงาน

**Fix:** ใช้ confirmation component เดิมของระบบ ระบุชื่อ Draft/JR และผลของการลบให้ชัด ก่อนส่ง form

**Suggested command:** `$impeccable harden`

### [P1] label ความสัมพันธ์อาจระบุ “ผู้สร้าง” ผิดคน

**Why it matters:** query แยก `is_creator` และ `is_requester` แต่ `getRelationLabels()` ใช้ `is_requester` เพื่อเพิ่ม label ผู้สร้าง และไม่ใช้ `is_creator` ทำให้ audit context ผิดได้

**Fix:** map ผู้สร้างจาก `is_creator`; เพิ่ม label ผู้แจ้งจาก `is_requester` หากสองบทบาทนี้มีความหมายต่างกันในธุรกิจ

**Suggested command:** `$impeccable harden`

### [P2] Mobile ยังเป็น desktop table ที่ต้องเลื่อนแนวนอน

**Why it matters:** ตาราง Draft กว้างขั้นต่ำ 980px และ submitted 1120px ผู้ใช้มือถือมองเลข JR พร้อมสถานะและปุ่มจัดการพร้อมกันไม่ได้

**Fix:** ต่ำกว่า `md` แสดงเป็น compact list row หรือ card ที่เรียง JR No., status, รายการ, วันที่ และ primary action; คงตารางไว้สำหรับ desktop

**Suggested command:** `$impeccable adapt`

### [P2] ตัวเลือกเดือนใช้ interactive wrapper ซ้อน input

**Why it matters:** `div role="button" tabIndex=0` ครอบ `<input type="month">` ทำให้ keyboard และ screen reader พบสอง interactive targets สำหรับงานเดียวกัน

**Fix:** ใช้ native input เพียงตัวเดียว ให้ label และ focus style อยู่บน input โดยตรง

**Suggested command:** `$impeccable audit`

## Persona Red Flags

**Alex (Power User):** ค้นหาได้เร็ว แต่ยัง sort ตาม status/date ไม่ได้ และ Draft หนึ่งแถวมี 4 แอ็กชันโดยไม่มี prioritization หรือ overflow menu

**Sam (Accessibility):** month picker มี nested interactive controls; ลิงก์และปุ่มในแถวบางส่วนมี hover แต่ไม่มี focus-visible ที่กำหนด; ไอคอน check สื่อสถานะผิดสำหรับผู้ที่อาศัย icon+text

**Casey (Mobile):** ต้องเลื่อนตารางแนวนอน 980-1120px และปุ่มแอ็กชันแต่ละปุ่มสูง 36px ต่ำกว่าเป้าหมาย touch 44px

## Minor Observations

- Empty state ควรมีแอ็กชัน “สร้าง JR ใหม่”, “ล้างคำค้นหา” หรือ “ดูทุกเดือน” ตามสาเหตุที่ว่าง
- ปุ่ม `Hide/Show`, `Preview/Edit/Delete/Submit/View` ควรเลือกภาษาให้สอดคล้องกับผลิตภัณฑ์และผู้ใช้ไทย
- Summary “รายการทั้งหมด” เป็นผลบวกของสองช่องก่อนหน้า จึงมีคุณค่าเชิงตัดสินใจต่ำกว่าสรุป “รอแก้ไข” หรือ “รออนุมัติ”

## Questions to Consider

- ผู้ใช้เปิด My JR เพื่อ “ทำงานที่ค้าง” หรือ “ค้นหาเอกสารย้อนหลัง” มากกว่ากัน เพราะสองเป้าหมายนี้ควรกำหนดลำดับข้อมูลต่างกัน
- สถานะใดต้องการแอ็กชันจากผู้ใช้คนนี้จริง ควรแยกเป็น filter ด่วนหรือไม่
- บนมือถือ จำเป็นต้องเห็นทุกคอลัมน์หรือควรเน้น JR No., status และ next action เท่านั้น
