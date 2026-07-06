/*
JR Online UAT role import
Database: uat_jr_online
Target table: dbo.jr_role_user

Source format: one user per row, role columns marked with 1.
Target format: one row per user per role.

Important:
- This script does NOT create new role codes.
- Users marked UT_NE1/UT_HK1/UT_NK1/UT_NK2 will get 4 separate UT role rows.
- This script does NOT add legacy TECHNICIAN automatically.
- Safe to re-run: MERGE reactivates existing user+role rows and inserts missing rows.
- This script does not disable old roles that are absent from the file.
- Name fallback: if dbo.emp_mstr has no matching employee name, jr_role_name uses the Name column from source.
- Email still comes from dbo.emp_mstr. If master data has no email/match, jr_role_email remains NULL.

Parsed summary:
- Users with at least one role: 117
- Role rows to merge: 177
- Users with no role in source: 1 (PARICHTE)
*/

USE [uat_jr_online];
GO

SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.jr_role_user', N'U') IS NULL
BEGIN
  THROW 50000, 'dbo.jr_role_user does not exist. Open the JR admin role page once or run app table setup first.', 1;
END

DECLARE @actor nvarchar(50) = N'BULK_IMPORT_UAT';

IF OBJECT_ID('tempdb..#source_roles') IS NOT NULL
BEGIN
  DROP TABLE #source_roles;
END

IF OBJECT_ID('tempdb..#normalized_roles') IS NOT NULL
BEGIN
  DROP TABLE #normalized_roles;
END

CREATE TABLE #source_roles (
  user_login nvarchar(255) NOT NULL,
  source_name nvarchar(255) NULL,
  role_code nvarchar(30) NOT NULL
);

INSERT INTO #source_roles (user_login, source_name, role_code)
VALUES
  (N'ADISTHA', N'อดิศักดิ์ ทายาท', N'MTN_HK1'),
  (N'AKARADJU', N'อัครเดช จันโสม', N'MTN_NK1'),
  (N'AKEPONGA', N'เอกพงษ์ เอกศิริ', N'C_HK1'),
  (N'AMNANU', N'อำนาจ นุ้ยเพียร', N'MTN_HK1'),
  (N'AMNARTJ', N'อำนาจ แจ่มจันทร์', N'MTN_HK1'),
  (N'ANAJUCKY', N'อาณาจักร ยอดบุญ', N'MTN_NK2'),
  (N'ANUCPOO', N'อนุชา พูมลา', N'MTN_HK1'),
  (N'ANUWATHW', N'อนุวัฒน์ วีระเดช', N'MTN_HK1'),
  (N'APISAST', N'อภิศาสตร์ เนื่องขันตรี', N'UT_HK1'),
  (N'APISAST', N'อภิศาสตร์ เนื่องขันตรี', N'UT_NE1'),
  (N'APISAST', N'อภิศาสตร์ เนื่องขันตรี', N'UT_NK1'),
  (N'APISAST', N'อภิศาสตร์ เนื่องขันตรี', N'UT_NK2'),
  (N'APISITTA', N'อภิสิทธิ์ แถลงดี', N'MTN_NK1'),
  (N'BANDITMA', N'บัณฑิต มาชูวงศ์สกุล', N'C_ADMIN'),
  (N'CHAIMKHR', N'ชัยมงคล เครือศิริ', N'MTN_NK1'),
  (N'CHAINTON', N'ชัยณรงค์ ทองมูล', N'MTN_NK1'),
  (N'CHAIWUTA', N'ไชยวุฒ อรุณเพ็ง', N'MTN_NE1'),
  (N'CHAIYSIR', N'ชัยเชษฐ์ ศิริมา', N'C_NK1'),
  (N'CHANACPA', N'ชนะชล ปานรัตน์', N'MTN_HK1'),
  (N'CHANNARN', N'ชาญณรงค์ นะรัมย์', N'MTN_HK1'),
  (N'CHANONKU', N'ชานนท์ กุดศรี', N'C_NK2'),
  (N'CHATRESO', N'ชาตรี สุขพิบูลย์', N'ENG_HK1'),
  (N'CHATRESO', N'ชาตรี สุขพิบูลย์', N'ENG_NE1'),
  (N'CHATRESO', N'ชาตรี สุขพิบูลย์', N'ENG_NK1'),
  (N'CHATRESO', N'ชาตรี สุขพิบูลย์', N'ENG_NK2'),
  (N'CHIRASRU', N'จีรศักดิ์ รวมพล', N'MTN_NK2'),
  (N'CHITKOND', N'จิตกร ดีศรีจันทร์', N'MTN_NE1'),
  (N'DITTAPHK', N'ดิฐภัทร คงเมือง', N'C_NE1'),
  (N'EKKASITB', N'เอกสิทธิ์ บุญโสภณ', N'MTN_NE1'),
  (N'EKSAKPIA', N'เอกศักดิ์ เปี่ยมพืชนะ', N'MTN_NE1'),
  (N'EPHUMKHA', N'เอ พุ่มคำ', N'MTN_NK2'),
  (N'JAKAPONW', N'จักรพงษ์ วงศ์จันทรมณี', N'MTN_NK2'),
  (N'JAKKRISA', N'จักรกฤษ แสงเพลิง', N'C_ADMIN'),
  (N'JAKKRNUI', N'จักรกฤษณ์ นุ้ยแท่น', N'MTN_NK1'),
  (N'JARUPONG', N'จารุพงษ์ สีหนาท', N'UT_HK1'),
  (N'JARUPONG', N'จารุพงษ์ สีหนาท', N'UT_NE1'),
  (N'JARUPONG', N'จารุพงษ์ สีหนาท', N'UT_NK1'),
  (N'JARUPONG', N'จารุพงษ์ สีหนาท', N'UT_NK2'),
  (N'JATURONS', N'จตุรงค์ สุกใส', N'ENG_HK1'),
  (N'JATURONS', N'จตุรงค์ สุกใส', N'ENG_NE1'),
  (N'JATURONS', N'จตุรงค์ สุกใส', N'ENG_NK1'),
  (N'JATURONS', N'จตุรงค์ สุกใส', N'ENG_NK2'),
  (N'JATURPUN', N'จตุรงค์ พันธุวงษ์', N'MTN_HK1'),
  (N'JEERANEP', N'จีรเนตร พันนิทา', N'MTN_NK2'),
  (N'JEERASAS', N'จีระศักดิ์ ทรัพย์อุดม', N'MTN_HK1'),
  (N'JETSADKI', N'เจษฎาภรณ์ คิดดี', N'C_NE1'),
  (N'JIRASAKH', N'จิระศักดิ์ หอมเกษร', N'MTN_HK1'),
  (N'JIRASAKH', N'จิระศักดิ์ หอมเกษร', N'MTN_NE1'),
  (N'JIRASAKH', N'จิระศักดิ์ หอมเกษร', N'MTN_NK1'),
  (N'JIRASAKH', N'จิระศักดิ์ หอมเกษร', N'MTN_NK2'),
  (N'JIRAYUTS', N'จิรายุทธ แสงทองล้วน', N'MTN_NK2'),
  (N'KANNIKTA', N'กรรณณิกา แต้มมณี', N'UT_HK1'),
  (N'KANNIKTA', N'กรรณณิกา แต้มมณี', N'UT_NE1'),
  (N'KANNIKTA', N'กรรณณิกา แต้มมณี', N'UT_NK1'),
  (N'KANNIKTA', N'กรรณณิกา แต้มมณี', N'UT_NK2'),
  (N'KASMUG', N'เกษม มุกดาหาร', N'MTN_HK1'),
  (N'KHATHAWS', N'คฑาวุธ สุขแสง', N'ENG_NK2'),
  (N'KIATTPRO', N'เกียรติศักดิ์ พรทิตยกุล', N'MTN_HK1'),
  (N'KITTIJOU', N'กิตติจร อันโน', N'MTN_NK1'),
  (N'KLANAROJ', N'กล้าณรงค์ จันทร์งาม', N'ENG_HK1'),
  (N'KLANAROJ', N'กล้าณรงค์ จันทร์งาม', N'ENG_NE1'),
  (N'KLANAROJ', N'กล้าณรงค์ จันทร์งาม', N'ENG_NK1'),
  (N'KLANAROJ', N'กล้าณรงค์ จันทร์งาม', N'ENG_NK2'),
  (N'KRINGKAR', N'เกรียงไกร รุ่งสุรีย์', N'MTN_HK1'),
  (N'KRISANAS', N'กฤษณะ ศรีไพศาล', N'C_HK1'),
  (N'MAHUKKAS', N'มหัคฆพันธ์ สิบรัมย์', N'ENG_HK1'),
  (N'MAHUKKAS', N'มหัคฆพันธ์ สิบรัมย์', N'ENG_NE1'),
  (N'MAHUKKAS', N'มหัคฆพันธ์ สิบรัมย์', N'ENG_NK1'),
  (N'MAHUKKAS', N'มหัคฆพันธ์ สิบรัมย์', N'ENG_NK2'),
  (N'MANAMAHA', N'มนัส มหมนต์เจริญ', N'MTN_NK1'),
  (N'MARUTK', N'มารุต แก่นน้อย', N'MTN_HK1'),
  (N'NANTAPAC', N'นนทพัทธ์ แช่มช้อย', N'MTN_NK2'),
  (N'NANTHIWS', N'นันทิวัน สุริยา', N'UT_NK1'),
  (N'NATPHONC', N'ณัชพล ชัยชนะ', N'MTN_HK1'),
  (N'NATPHONC', N'ณัชพล ชัยชนะ', N'MTN_NE1'),
  (N'NATTAPIN', N'ณัฐพล พิณพาทย์', N'C_ADMIN'),
  (N'NATTATEA', N'ณัฐพล เทียนสิงห์', N'C_NK2'),
  (N'NATTATEA', N'ณัฐพล เทียนสิงห์', N'MTN_NK2'),
  (N'NAVATABM', N'นวเทพ มูลทา', N'MTN_NK1'),
  (N'NIPONNIM', N'นิพล นิ่มสุนทร', N'MTN_NK1'),
  (N'NIRANTAP', N'นิรันดร์ ตะเพียน', N'MTN_NK2'),
  (N'NIRMAN', N'ชุติเดช หมั่นเจริญลาภ', N'MTN_HK1'),
  (N'NIWACHAN', N'นิวัตน์ จั่นทอง', N'MTN_HK1'),
  (N'NIWACHAN', N'นิวัตน์ จั่นทอง', N'MTN_NE1'),
  (N'NIWACHAN', N'นิวัตน์ จั่นทอง', N'MTN_NK1'),
  (N'NIWACHAN', N'นิวัตน์ จั่นทอง', N'MTN_NK2'),
  (N'NONBURES', N'นนบุรี ศรีสุข', N'MTN_HK1'),
  (N'NONTHASR', N'นนทศักดิ์ รอดประเสริฐ', N'MTN_HK1'),
  (N'NUCHJART', N'นุชจรินทร์ เทียนไชย', N'C_NK1'),
  (N'NUTTAPUL', N'นรรถพล พลูหอม', N'C_ADMIN'),
  (N'NUTTAPUL', N'นรรถพล พลูหอม', N'C_NE1'),
  (N'ONGRADS', N'องอาจ ศิลาอ่อน', N'MTN_HK1'),
  (N'PANUPUNA', N'ภาณุพันธ์ เอี่ยมสอาด', N'MTN_NK1'),
  (N'PANUWASO', N'ภาณุวัฒน์ สนสง่า', N'MTN_HK1'),
  (N'PANUWISU', N'ภาณุ ไวสุภี', N'MTN_NK2'),
  (N'PATTASRI', N'พัฒนพงษ์ ศรีตรีเวช', N'MTN_HK1'),
  (N'PHAITHOI', N'ไพฑูรย์ เอี่ยมสอาด', N'ENG_HK1'),
  (N'PHAITHOI', N'ไพฑูรย์ เอี่ยมสอาด', N'ENG_NE1'),
  (N'PHAITHOI', N'ไพฑูรย์ เอี่ยมสอาด', N'ENG_NK1'),
  (N'PHAITHOI', N'ไพฑูรย์ เอี่ยมสอาด', N'ENG_NK2'),
  (N'PHATTNUM', N'พัทธรพันธ์ นุ่มทอง', N'MTN_NE1'),
  (N'PISARNJA', N'พิศาล เจริญสุข', N'MTN_NK1'),
  (N'PONGTHEM', N'พงษ์เทพ มีภู่', N'MTN_NK2'),
  (N'PRAPHATA', N'ประพันธ์ ตันตะยาภรณ์', N'C_HK1'),
  (N'PRAPUNKA', N'ประพันธุ์ ขาวก้านเหลือง', N'ENG_HK1'),
  (N'PRAPUNKA', N'ประพันธุ์ ขาวก้านเหลือง', N'ENG_NE1'),
  (N'PRAPUNKA', N'ประพันธุ์ ขาวก้านเหลือง', N'ENG_NK1'),
  (N'PRAPUNKA', N'ประพันธุ์ ขาวก้านเหลือง', N'ENG_NK2'),
  (N'PRASERPI', N'ประเสริฐ ปิ่นทอง', N'C_NE1'),
  (N'RUNGROTY', N'รุ่งโรจน์ ยอดสง่า', N'UT_NK1'),
  (N'SAKCHKAN', N'ศักดิ์ชัย การจุลศรี', N'MTN_HK1'),
  (N'SAKDASR', N'ศักดา ศรีวิราช', N'MTN_HK1'),
  (N'SAMANT', N'สมาน ทิพยชัย', N'MTN_HK1'),
  (N'SANTISUN', N'สันติ สุนทรประทุม', N'MTN_NK1'),
  (N'SARAWRAY', N'ศราวุฒิ ระย้าย้อย', N'MTN_HK1'),
  (N'SARAYUHO', N'ศรายุธ ห้อมล้อม', N'MTN_HK1'),
  (N'SATITMON', N'สาธิต มณฑาทิพย์', N'MTN_NK1'),
  (N'SEKSANNA', N'เสกสรรค์ เนาว์ประดิษฐ์', N'MTN_NK2'),
  (N'SIRICHAD', N'ศิริชัย ดิศร', N'MTN_HK1'),
  (N'SIRICHTU', N'ศิริชัย ตุ่นเจริญ', N'MTN_NE1'),
  (N'SIRIWAPI', N'ศิริวัตนชัย พิพัฒน์รชตกุล', N'MTN_HK1'),
  (N'SITTIPSU', N'สิทธิพงษ์ สุชาดา', N'MTN_HK1'),
  (N'SIWAKOKA', N'ศิวกรณ์ แก้วเกลี้ยง', N'ENG_HK1'),
  (N'SIWAKOKA', N'ศิวกรณ์ แก้วเกลี้ยง', N'ENG_NE1'),
  (N'SIWAKOKA', N'ศิวกรณ์ แก้วเกลี้ยง', N'ENG_NK1'),
  (N'SIWAKOKA', N'ศิวกรณ์ แก้วเกลี้ยง', N'ENG_NK2'),
  (N'SOMBATMO', N'สมบัตร หมอนอิง', N'C_NE1'),
  (N'SOMBOPUM', N'สมบูรณ์ พุ่มหริ่ง', N'UT_NK2'),
  (N'SOMJITWO', N'สมจิตร วงษาบุญโน', N'MTN_HK1'),
  (N'SOMJITWO', N'สมจิตร วงษาบุญโน', N'MTN_NE1'),
  (N'SOMJITWO', N'สมจิตร วงษาบุญโน', N'MTN_NK1'),
  (N'SOMJITWO', N'สมจิตร วงษาบุญโน', N'MTN_NK2'),
  (N'SOMKIETT', N'สมเกียรติ ทองอินทร์', N'MTN_HK1'),
  (N'SUCHATPE', N'สุชาติ เพ็งหนู', N'MTN_NK1'),
  (N'SUMPUOSA', N'สำเภา สัญชาติ', N'MTN_NK1'),
  (N'SUPASINP', N'ศุภสินธ์ พินไธสง', N'MTN_HK1'),
  (N'SUPHANKA', N'สุพรรณ แก้วแพงพันธ์', N'UT_HK1'),
  (N'SUPHANKA', N'สุพรรณ แก้วแพงพันธ์', N'UT_NE1'),
  (N'SUPHANKA', N'สุพรรณ แก้วแพงพันธ์', N'UT_NK1'),
  (N'SUPHANKA', N'สุพรรณ แก้วแพงพันธ์', N'UT_NK2'),
  (N'SURASSAE', N'สุรศักดิ์ แสงทอง', N'C_ADMIN'),
  (N'SURASSAE', N'สุรศักดิ์ แสงทอง', N'C_HK1'),
  (N'TADAMENW', N'ธาดา เม่นหวา', N'MTN_HK1'),
  (N'TANAPAN', N'ธนพนธ์ โพธิสารัตน์', N'UT_HK1'),
  (N'TANAPAN', N'ธนพนธ์ โพธิสารัตน์', N'UT_NE1'),
  (N'TANAPAN', N'ธนพนธ์ โพธิสารัตน์', N'UT_NK1'),
  (N'TANAPAN', N'ธนพนธ์ โพธิสารัตน์', N'UT_NK2'),
  (N'TANAPHPE', N'ธนพนธ์ เพ็งถา', N'MTN_NK2'),
  (N'TAWEEPHP', N'ทวีผล พานิชย์', N'C_ADMIN'),
  (N'TAWEEPHP', N'ทวีผล พานิชย์', N'C_NK1'),
  (N'TAWEEPHP', N'ทวีผล พานิชย์', N'C_NK2'),
  (N'TERAWUTS', N'ธีรวุฒิ สกุลบุญมา', N'ENG_HK1'),
  (N'TERAWUTS', N'ธีรวุฒิ สกุลบุญมา', N'ENG_NE1'),
  (N'TERAWUTS', N'ธีรวุฒิ สกุลบุญมา', N'ENG_NK1'),
  (N'TERAWUTS', N'ธีรวุฒิ สกุลบุญมา', N'ENG_NK2'),
  (N'THANKANN', N'ธนวัฒน์ กรรณจิตร', N'MTN_NK1'),
  (N'THEERAJD', N'ธีรเจต ด้วงเงิน', N'C_ADMIN'),
  (N'THITIPFU', N'กันตพงศ์ เฟื่องอาวรณ์', N'MTN_NK2'),
  (N'THOETSAW', N'เทอดศักดิ์ วงษ์ศรี', N'MTN_NE1'),
  (N'TOTSAPOB', N'ทศพล บัวสุข', N'MTN_HK1'),
  (N'WANCHASI', N'วันเฉลิม ศรีโสภา', N'MTN_NK2'),
  (N'WANCKUMA', N'วันชนะ กุมารี', N'MTN_HK1'),
  (N'WANCKUMA', N'วันชนะ กุมารี', N'MTN_NE1'),
  (N'WANCKUMA', N'วันชนะ กุมารี', N'MTN_NK1'),
  (N'WANCKUMA', N'วันชนะ กุมารี', N'MTN_NK2'),
  (N'WARANONT', N'วรานนท์ ต่อมแก้ว', N'MTN_HK1'),
  (N'WATTAINT', N'วัฒนา อินทองตั๋ง', N'MTN_HK1'),
  (N'WIRAIRAM', N'วิลัยรัตน์ มากบดี', N'C_NE1'),
  (N'WITHUNYY', N'วิฑูรย์ โยธาแกล้ว', N'MTN_NK1'),
  (N'WIWATKHE', N'วิวัติ เข้มสีขำ', N'MTN_NK2'),
  (N'WORAPITS', N'วรพิชชา ศรีแย้ม', N'ENG_HK1'),
  (N'WORAPITS', N'วรพิชชา ศรีแย้ม', N'ENG_NE1'),
  (N'WORAPITS', N'วรพิชชา ศรีแย้ม', N'ENG_NK1'),
  (N'WORAPITS', N'วรพิชชา ศรีแย้ม', N'ENG_NK2'),
  (N'WORAPONS', N'วรพล สุขขวัญ', N'MTN_HK1'),
  (N'YONGYUTH', N'ยงยุทธ เทพเทียมทัศ', N'MTN_HK1'),
  (N'YOTHIMAL', N'โยธิน มาเลิศ', N'MTN_NK2');

SELECT DISTINCT
  COALESCE(NULLIF(employee.emp_person_num, N''), source_roles.user_login) AS jr_role_emp_no,
  COALESCE(NULLIF(employee.emp_user_id, N''), source_roles.user_login) AS jr_role_username,
  COALESCE(
    NULLIF(LTRIM(RTRIM(CONCAT(
      COALESCE(employee.emp_th_firstname, employee.emp_en_firstname, N''),
      N' ',
      COALESCE(employee.emp_th_lastname, employee.emp_en_lastname, N'')
    ))), N''),
    NULLIF(source_roles.source_name, N''),
    source_roles.user_login
  ) AS jr_role_name,
  NULLIF(employee.emp_email_bus, N'') AS jr_role_email,
  source_roles.role_code AS jr_role_role
INTO #normalized_roles
FROM (
  SELECT DISTINCT
    UPPER(LTRIM(RTRIM(user_login))) AS user_login,
    NULLIF(LTRIM(RTRIM(source_name)), N'') AS source_name,
    UPPER(LTRIM(RTRIM(role_code))) AS role_code
  FROM #source_roles
) AS source_roles
OUTER APPLY (
  SELECT TOP (1)
    emp_person_num,
    emp_user_id,
    emp_email_bus,
    emp_th_firstname,
    emp_th_lastname,
    emp_en_firstname,
    emp_en_lastname
  FROM dbo.emp_mstr
  WHERE UPPER(LTRIM(RTRIM(COALESCE(emp_user_id, N'')))) = source_roles.user_login
     OR UPPER(LTRIM(RTRIM(COALESCE(emp_person_num, N'')))) = source_roles.user_login
     OR UPPER(LTRIM(RTRIM(COALESCE(emp_scg_emp_id, N'')))) = source_roles.user_login
  ORDER BY CASE WHEN UPPER(LTRIM(RTRIM(COALESCE(emp_user_id, N'')))) = source_roles.user_login THEN 0 ELSE 1 END
) AS employee;

MERGE dbo.jr_role_user AS target
USING #normalized_roles AS source
ON target.jr_role_emp_no = source.jr_role_emp_no
  AND target.jr_role_role = source.jr_role_role
WHEN MATCHED THEN
  UPDATE SET
    jr_role_username = source.jr_role_username,
    jr_role_name = source.jr_role_name,
    jr_role_email = source.jr_role_email,
    jr_role_status = N'ACTIVE',
    jr_role_disabled_by = NULL,
    jr_role_disabled_dt = NULL,
    jr_role_upd_by = @actor,
    jr_role_upd_dt = SYSDATETIME()
WHEN NOT MATCHED THEN
  INSERT (
    jr_role_emp_no,
    jr_role_username,
    jr_role_name,
    jr_role_email,
    jr_role_role,
    jr_role_status,
    jr_role_cr_by,
    jr_role_cr_dt,
    jr_role_disabled_by,
    jr_role_disabled_dt,
    jr_role_upd_by,
    jr_role_upd_dt
  )
  VALUES (
    source.jr_role_emp_no,
    source.jr_role_username,
    source.jr_role_name,
    source.jr_role_email,
    source.jr_role_role,
    N'ACTIVE',
    @actor,
    SYSDATETIME(),
    NULL,
    NULL,
    @actor,
    SYSDATETIME()
  );

INSERT INTO dbo.jr_role_log (
  jr_role_log_action,
  jr_role_log_emp_no,
  jr_role_log_username,
  jr_role_log_name,
  jr_role_log_from_role,
  jr_role_log_to_role,
  jr_role_log_by,
  jr_role_log_dt,
  jr_role_log_remark
)
SELECT
  N'SAVE',
  normalized_roles.jr_role_emp_no,
  normalized_roles.jr_role_username,
  normalized_roles.jr_role_name,
  NULL,
  normalized_roles.jr_role_role,
  @actor,
  SYSDATETIME(),
  N'Bulk import UAT role matrix'
FROM #normalized_roles AS normalized_roles;

SELECT jr_role_role, COUNT(1) AS active_total
FROM dbo.jr_role_user
WHERE jr_role_status = N'ACTIVE'
GROUP BY jr_role_role
ORDER BY jr_role_role;

SELECT
  jr_role_emp_no,
  jr_role_username,
  jr_role_name,
  jr_role_email,
  jr_role_role
FROM dbo.jr_role_user
WHERE jr_role_status = N'ACTIVE'
  AND (
    jr_role_email IS NULL
    OR LTRIM(RTRIM(jr_role_email)) = N''
  )
ORDER BY jr_role_emp_no, jr_role_role;

COMMIT TRANSACTION;
