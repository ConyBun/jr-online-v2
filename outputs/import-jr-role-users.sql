/*
Import JR role users from matrix export.
- Safe to re-run: MERGE updates existing user+role to ACTIVE, inserts missing rows.
- Uses dbo.emp_mstr to enrich emp no, username, name, and email when available.
- Review against UAT first before PRD.
*/

SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.jr_role_user', N'U') IS NULL
BEGIN
  THROW 50000, 'dbo.jr_role_user does not exist. Open the JR admin role page once or run app table setup first.', 1;
END;

DECLARE @actor nvarchar(50) = N'BULK_IMPORT_UAT';

WITH source_roles AS (
  SELECT DISTINCT
    UPPER(LTRIM(RTRIM(v.user_login))) AS user_login,
    UPPER(LTRIM(RTRIM(v.role_code))) AS role_code
  FROM (VALUES
    (N'ADISTHA', N'MTN_HK1'),
    (N'AKARADJU', N'MTN_NK1'),
    (N'AKEPONGA', N'C_HK1'),
    (N'AMNANU', N'MTN_HK1'),
    (N'AMNARTJ', N'MTN_HK1'),
    (N'ANAJUCKY', N'MTN_NK2'),
    (N'ANUCPOO', N'MTN_HK1'),
    (N'ANUWATHW', N'MTN_HK1'),
    (N'APISAST', N'UT_HK1'),
    (N'APISAST', N'UT_NE1'),
    (N'APISAST', N'UT_NK1'),
    (N'APISAST', N'UT_NK2'),
    (N'APISITTA', N'MTN_NK1'),
    (N'BANDITMA', N'C_ADMIN'),
    (N'CHAIMKHR', N'MTN_NK1'),
    (N'CHAINTON', N'MTN_NK1'),
    (N'CHAIWUTA', N'MTN_NE1'),
    (N'CHAIYSIR', N'C_NK1'),
    (N'CHANACPA', N'MTN_HK1'),
    (N'CHANNARN', N'MTN_HK1'),
    (N'CHANONKU', N'C_NK2'),
    (N'CHATRESO', N'ENG_HK1'),
    (N'CHATRESO', N'ENG_NE1'),
    (N'CHATRESO', N'ENG_NK1'),
    (N'CHATRESO', N'ENG_NK2'),
    (N'CHIRASRU', N'MTN_NK2'),
    (N'CHITKOND', N'MTN_NE1'),
    (N'DITTAPHK', N'C_NE1'),
    (N'EKKASITB', N'MTN_NE1'),
    (N'EKSAKPIA', N'MTN_NE1'),
    (N'EPHUMKHA', N'MTN_NK2'),
    (N'JAKAPONW', N'MTN_NK2'),
    (N'JAKKRISA', N'C_ADMIN'),
    (N'JAKKRNUI', N'MTN_NK1'),
    (N'JARUPONG', N'UT_HK1'),
    (N'JARUPONG', N'UT_NE1'),
    (N'JARUPONG', N'UT_NK1'),
    (N'JARUPONG', N'UT_NK2'),
    (N'JATURONS', N'ENG_HK1'),
    (N'JATURONS', N'ENG_NE1'),
    (N'JATURONS', N'ENG_NK1'),
    (N'JATURONS', N'ENG_NK2'),
    (N'JATURPUN', N'MTN_HK1'),
    (N'JEERANEP', N'MTN_NK2'),
    (N'JEERASAS', N'MTN_HK1'),
    (N'JETSADKI', N'C_NE1'),
    (N'JIRASAKH', N'MTN_HK1'),
    (N'JIRASAKH', N'MTN_NE1'),
    (N'JIRASAKH', N'MTN_NK1'),
    (N'JIRASAKH', N'MTN_NK2'),
    (N'JIRAYUTS', N'MTN_NK2'),
    (N'KANNIKTA', N'UT_HK1'),
    (N'KANNIKTA', N'UT_NE1'),
    (N'KANNIKTA', N'UT_NK1'),
    (N'KANNIKTA', N'UT_NK2'),
    (N'KASMUG', N'MTN_HK1'),
    (N'KHATHAWS', N'ENG_NK2'),
    (N'KIATTPRO', N'MTN_HK1'),
    (N'KITTIJOU', N'MTN_NK1'),
    (N'KLANAROJ', N'ENG_HK1'),
    (N'KLANAROJ', N'ENG_NE1'),
    (N'KLANAROJ', N'ENG_NK1'),
    (N'KLANAROJ', N'ENG_NK2'),
    (N'KRINGKAR', N'MTN_HK1'),
    (N'KRISANAS', N'C_HK1'),
    (N'MAHUKKAS', N'ENG_HK1'),
    (N'MAHUKKAS', N'ENG_NE1'),
    (N'MAHUKKAS', N'ENG_NK1'),
    (N'MAHUKKAS', N'ENG_NK2'),
    (N'MANAMAHA', N'MTN_NK1'),
    (N'MARUTK', N'MTN_HK1'),
    (N'NANTAPAC', N'MTN_NK2'),
    (N'NANTHIWS', N'UT_NK1'),
    (N'NATPHONC', N'MTN_HK1'),
    (N'NATPHONC', N'MTN_NE1'),
    (N'NATTAPIN', N'C_ADMIN'),
    (N'NATTATEA', N'C_NK2'),
    (N'NATTATEA', N'MTN_NK2'),
    (N'NAVATABM', N'MTN_NK1'),
    (N'NIPONNIM', N'MTN_NK1'),
    (N'NIRANTAP', N'MTN_NK2'),
    (N'NIRMAN', N'MTN_HK1'),
    (N'NIWACHAN', N'MTN_HK1'),
    (N'NIWACHAN', N'MTN_NE1'),
    (N'NIWACHAN', N'MTN_NK1'),
    (N'NIWACHAN', N'MTN_NK2'),
    (N'NONBURES', N'MTN_HK1'),
    (N'NONTHASR', N'MTN_HK1'),
    (N'NUCHJART', N'C_NK1'),
    (N'NUTTAPUL', N'C_ADMIN'),
    (N'NUTTAPUL', N'C_NE1'),
    (N'ONGRADS', N'MTN_HK1'),
    (N'PANUPUNA', N'MTN_NK1'),
    (N'PANUWASO', N'MTN_HK1'),
    (N'PANUWISU', N'MTN_NK2'),
    (N'PATTASRI', N'MTN_HK1'),
    (N'PHAITHOI', N'ENG_HK1'),
    (N'PHAITHOI', N'ENG_NE1'),
    (N'PHAITHOI', N'ENG_NK1'),
    (N'PHAITHOI', N'ENG_NK2'),
    (N'PHATTNUM', N'MTN_NE1'),
    (N'PISARNJA', N'MTN_NK1'),
    (N'PONGTHEM', N'MTN_NK2'),
    (N'PRAPHATA', N'C_HK1'),
    (N'PRAPUNKA', N'ENG_HK1'),
    (N'PRAPUNKA', N'ENG_NE1'),
    (N'PRAPUNKA', N'ENG_NK1'),
    (N'PRAPUNKA', N'ENG_NK2'),
    (N'PRASERPI', N'C_NE1'),
    (N'RUNGROTY', N'UT_NK1'),
    (N'SAKCHKAN', N'MTN_HK1'),
    (N'SAKDASR', N'MTN_HK1'),
    (N'SAMANT', N'MTN_HK1'),
    (N'SANTISUN', N'MTN_NK1'),
    (N'SARAWRAY', N'MTN_HK1'),
    (N'SARAYUHO', N'MTN_HK1'),
    (N'SATITMON', N'MTN_NK1'),
    (N'SEKSANNA', N'MTN_NK2'),
    (N'SIRICHAD', N'MTN_HK1'),
    (N'SIRICHTU', N'MTN_NE1'),
    (N'SIRIWAPI', N'MTN_HK1'),
    (N'SITTIPSU', N'MTN_HK1'),
    (N'SIWAKOKA', N'ENG_HK1'),
    (N'SIWAKOKA', N'ENG_NE1'),
    (N'SIWAKOKA', N'ENG_NK1'),
    (N'SIWAKOKA', N'ENG_NK2'),
    (N'SOMBATMO', N'C_NE1'),
    (N'SOMBOPUM', N'UT_NK2'),
    (N'SOMJITWO', N'MTN_HK1'),
    (N'SOMJITWO', N'MTN_NE1'),
    (N'SOMJITWO', N'MTN_NK1'),
    (N'SOMJITWO', N'MTN_NK2'),
    (N'SOMKIETT', N'MTN_HK1'),
    (N'SUCHATPE', N'MTN_NK1'),
    (N'SUMPUOSA', N'MTN_NK1'),
    (N'SUPASINP', N'MTN_HK1'),
    (N'SUPHANKA', N'UT_HK1'),
    (N'SUPHANKA', N'UT_NE1'),
    (N'SUPHANKA', N'UT_NK1'),
    (N'SUPHANKA', N'UT_NK2'),
    (N'SURASSAE', N'C_ADMIN'),
    (N'SURASSAE', N'C_HK1'),
    (N'TADAMENW', N'MTN_HK1'),
    (N'TANAPAN', N'UT_HK1'),
    (N'TANAPAN', N'UT_NE1'),
    (N'TANAPAN', N'UT_NK1'),
    (N'TANAPAN', N'UT_NK2'),
    (N'TANAPHPE', N'MTN_NK2'),
    (N'TAWEEPHP', N'C_ADMIN'),
    (N'TAWEEPHP', N'C_NK1'),
    (N'TAWEEPHP', N'C_NK2'),
    (N'TERAWUTS', N'ENG_HK1'),
    (N'TERAWUTS', N'ENG_NE1'),
    (N'TERAWUTS', N'ENG_NK1'),
    (N'TERAWUTS', N'ENG_NK2'),
    (N'THANKANN', N'MTN_NK1'),
    (N'THEERAJD', N'C_ADMIN'),
    (N'THITIPFU', N'MTN_NK2'),
    (N'THOETSAW', N'MTN_NE1'),
    (N'TOTSAPOB', N'MTN_HK1'),
    (N'WANCHASI', N'MTN_NK2'),
    (N'WANCKUMA', N'MTN_HK1'),
    (N'WANCKUMA', N'MTN_NE1'),
    (N'WANCKUMA', N'MTN_NK1'),
    (N'WANCKUMA', N'MTN_NK2'),
    (N'WARANONT', N'MTN_HK1'),
    (N'WATTAINT', N'MTN_HK1'),
    (N'WIRAIRAM', N'C_NE1'),
    (N'WITHUNYY', N'MTN_NK1'),
    (N'WIWATKHE', N'MTN_NK2'),
    (N'WORAPITS', N'ENG_HK1'),
    (N'WORAPITS', N'ENG_NE1'),
    (N'WORAPITS', N'ENG_NK1'),
    (N'WORAPITS', N'ENG_NK2'),
    (N'WORAPONS', N'MTN_HK1'),
    (N'YONGYUTH', N'MTN_HK1'),
    (N'YOTHIMAL', N'MTN_NK2')
  ) AS v(user_login, role_code)
), normalized AS (
  SELECT
    COALESCE(NULLIF(employee.emp_person_num, N''), source_roles.user_login) AS jr_role_emp_no,
    COALESCE(NULLIF(employee.emp_user_id, N''), source_roles.user_login) AS jr_role_username,
    NULLIF(LTRIM(RTRIM(CONCAT(
      COALESCE(employee.emp_th_firstname, employee.emp_en_firstname, N''),
      N' ',
      COALESCE(employee.emp_th_lastname, employee.emp_en_lastname, N'')
    ))), N'') AS jr_role_name,
    NULLIF(employee.emp_email_bus, N'') AS jr_role_email,
    source_roles.role_code AS jr_role_role
  FROM source_roles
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
  ) employee
)
MERGE dbo.jr_role_user AS target
USING normalized AS source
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
  normalized.jr_role_emp_no,
  normalized.jr_role_username,
  normalized.jr_role_name,
  NULL,
  normalized.jr_role_role,
  @actor,
  SYSDATETIME(),
  N'Bulk import role matrix'
FROM normalized;

SELECT jr_role_role, COUNT(1) AS total
FROM dbo.jr_role_user
WHERE jr_role_status = N'ACTIVE'
GROUP BY jr_role_role
ORDER BY jr_role_role;

COMMIT TRANSACTION;
