import { pbkdf2Sync, randomBytes, randomInt } from "node:crypto";

const DEFAULT_USERNAME = "jrscan_admin";
const DEFAULT_EMP_NO = "0650-800728";
const DEFAULT_MAPPED_USERNAME = "PHONGPWI";
const DEFAULT_DISPLAY_NAME = "ITone Scan Admin";
const ITERATIONS = 310_000;
const KEY_LENGTH = 32;

const args = parseArgs(process.argv.slice(2));
const username = args.username || DEFAULT_USERNAME;
const password = args.password || generatePassword();
const empNo = args["emp-no"] || DEFAULT_EMP_NO;
const mappedUsername = args["mapped-username"] || DEFAULT_MAPPED_USERNAME;
const displayName = args.name || DEFAULT_DISPLAY_NAME;
const email = args.email || "";
const expiresAt = args["expires-at"] || "";
const hash = createPasswordHash(password);

console.log(`-- Local scan admin setup SQL`);
console.log(`-- Username: ${username}`);
console.log(`-- Password: ${password}`);
console.log(`-- Keep this password outside Git and disable the account after scan.`);
console.log("");
console.log(`IF OBJECT_ID(N'dbo.jr_local_user', N'U') IS NULL`);
console.log(`BEGIN`);
console.log(`  CREATE TABLE dbo.jr_local_user (`)
console.log(`    jr_local_user_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,`);
console.log(`    username nvarchar(100) NOT NULL,`);
console.log(`    password_hash nvarchar(255) NOT NULL,`);
console.log(`    mapped_emp_no nvarchar(50) NOT NULL,`);
console.log(`    mapped_username nvarchar(255) NOT NULL,`);
console.log(`    display_name nvarchar(255) NULL,`);
console.log(`    email nvarchar(255) NULL,`);
console.log(`    department nvarchar(255) NULL,`);
console.log(`    cost_center nvarchar(50) NULL,`);
console.log(`    company_code nvarchar(50) NULL,`);
console.log(`    status nvarchar(20) NOT NULL,`);
console.log(`    expires_at datetime2 NULL,`);
console.log(`    cr_by nvarchar(50) NULL,`);
console.log(`    cr_dt datetime2 NOT NULL,`);
console.log(`    upd_by nvarchar(50) NULL,`);
console.log(`    upd_dt datetime2 NOT NULL`);
console.log(`  );`);
console.log(``);
console.log(`  CREATE UNIQUE INDEX UX_jr_local_user_username`);
console.log(`    ON dbo.jr_local_user (username);`);
console.log(`END;`);
console.log("");
console.log(`IF OBJECT_ID(N'dbo.jr_role_user', N'U') IS NULL`);
console.log(`BEGIN`);
console.log(`  CREATE TABLE dbo.jr_role_user (`);
console.log(`    jr_role_id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY,`);
console.log(`    jr_role_emp_no nvarchar(50) NOT NULL,`);
console.log(`    jr_role_username nvarchar(255) NULL,`);
console.log(`    jr_role_name nvarchar(255) NULL,`);
console.log(`    jr_role_email nvarchar(255) NULL,`);
console.log(`    jr_role_role nvarchar(30) NOT NULL,`);
console.log(`    jr_role_status nvarchar(20) NOT NULL,`);
console.log(`    jr_role_cr_by nvarchar(50) NULL,`);
console.log(`    jr_role_cr_dt datetime2 NOT NULL,`);
console.log(`    jr_role_disabled_by nvarchar(50) NULL,`);
console.log(`    jr_role_disabled_dt datetime2 NULL,`);
console.log(`    jr_role_upd_by nvarchar(50) NULL,`);
console.log(`    jr_role_upd_dt datetime2 NOT NULL`);
console.log(`  );`);
console.log(``);
console.log(`  CREATE UNIQUE INDEX UX_jr_role_user_emp_role`);
console.log(`    ON dbo.jr_role_user (jr_role_emp_no, jr_role_role);`);
console.log(``);
console.log(`  CREATE INDEX IX_jr_role_user_status`);
console.log(`    ON dbo.jr_role_user (jr_role_status, jr_role_role);`);
console.log(`END;`);
console.log("");
console.log(`MERGE dbo.jr_local_user AS target`);
console.log(`USING (`);
console.log(`  SELECT ${sql(username)} AS username`);
console.log(`) AS source`);
console.log(`ON UPPER(LTRIM(RTRIM(target.username))) = UPPER(LTRIM(RTRIM(source.username)))`);
console.log(`WHEN MATCHED THEN`);
console.log(`  UPDATE SET`);
console.log(`    password_hash = ${sql(hash)},`);
console.log(`    mapped_emp_no = ${sql(empNo)},`);
console.log(`    mapped_username = ${sql(mappedUsername)},`);
console.log(`    display_name = ${sql(displayName)},`);
console.log(`    email = ${nullableSql(email)},`);
console.log(`    status = 'ACTIVE',`);
console.log(`    expires_at = ${expiresAt ? `CONVERT(datetime2, ${sql(expiresAt)}, 126)` : "NULL"},`);
console.log(`    upd_by = 'SYSTEM',`);
console.log(`    upd_dt = SYSDATETIME()`);
console.log(`WHEN NOT MATCHED THEN`);
console.log(`  INSERT (username, password_hash, mapped_emp_no, mapped_username, display_name, email, department, cost_center, company_code, status, expires_at, cr_by, cr_dt, upd_by, upd_dt)`);
console.log(`  VALUES (${sql(username)}, ${sql(hash)}, ${sql(empNo)}, ${sql(mappedUsername)}, ${sql(displayName)}, ${nullableSql(email)}, NULL, NULL, NULL, 'ACTIVE', ${expiresAt ? `CONVERT(datetime2, ${sql(expiresAt)}, 126)` : "NULL"}, 'SYSTEM', SYSDATETIME(), 'SYSTEM', SYSDATETIME());`);
console.log("");
console.log(`MERGE dbo.jr_role_user AS target`);
console.log(`USING (`);
console.log(`  SELECT ${sql(empNo)} AS jr_role_emp_no, 'ADMIN' AS jr_role_role`);
console.log(`) AS source`);
console.log(`ON target.jr_role_emp_no = source.jr_role_emp_no`);
console.log(`AND target.jr_role_role = source.jr_role_role`);
console.log(`WHEN MATCHED THEN`);
console.log(`  UPDATE SET`);
console.log(`    jr_role_username = ${sql(mappedUsername)},`);
console.log(`    jr_role_name = ${sql(displayName)},`);
console.log(`    jr_role_email = ${nullableSql(email)},`);
console.log(`    jr_role_status = 'ACTIVE',`);
console.log(`    jr_role_disabled_by = NULL,`);
console.log(`    jr_role_disabled_dt = NULL,`);
console.log(`    jr_role_upd_by = 'SYSTEM',`);
console.log(`    jr_role_upd_dt = SYSDATETIME()`);
console.log(`WHEN NOT MATCHED THEN`);
console.log(`  INSERT (jr_role_emp_no, jr_role_username, jr_role_name, jr_role_email, jr_role_role, jr_role_status, jr_role_cr_by, jr_role_cr_dt, jr_role_disabled_by, jr_role_disabled_dt, jr_role_upd_by, jr_role_upd_dt)`);
console.log(`  VALUES (${sql(empNo)}, ${sql(mappedUsername)}, ${sql(displayName)}, ${nullableSql(email)}, 'ADMIN', 'ACTIVE', 'SYSTEM', SYSDATETIME(), NULL, NULL, 'SYSTEM', SYSDATETIME());`);
console.log("");
console.log(`-- Disable after scan:`);
console.log(`-- UPDATE dbo.jr_local_user`);
console.log(`-- SET status = 'INACTIVE', upd_by = 'SYSTEM', upd_dt = SYSDATETIME()`);
console.log(`-- WHERE username = ${sql(username)};`);
console.log("");
console.log(`-- UPDATE dbo.jr_role_user`);
console.log(`-- SET jr_role_status = 'INACTIVE', jr_role_disabled_by = 'SYSTEM', jr_role_disabled_dt = SYSDATETIME(), jr_role_upd_by = 'SYSTEM', jr_role_upd_dt = SYSDATETIME()`);
console.log(`-- WHERE jr_role_emp_no = ${sql(empNo)} AND jr_role_role = 'ADMIN';`);

function createPasswordHash(value) {
  const salt = randomBytes(18).toString("base64url");
  const derivedKey = pbkdf2Sync(value, salt, ITERATIONS, KEY_LENGTH, "sha256");
  return `pbkdf2_sha256$${ITERATIONS}$${salt}$${KEY_LENGTH}$${derivedKey.toString("base64")}`;
}

function generatePassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^*-_+=";
  let value = "JrScan!";

  while (value.length < 22) {
    value += alphabet[randomInt(alphabet.length)];
  }

  return value;
}

function parseArgs(values) {
  const result = {};

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!value.startsWith("--")) continue;

    const key = value.slice(2);
    const next = values[index + 1];
    if (!next || next.startsWith("--")) {
      result[key] = "true";
    } else {
      result[key] = next;
      index += 1;
    }
  }

  return result;
}

function nullableSql(value) {
  return value ? sql(value) : "NULL";
}

function sql(value) {
  return `N'${String(value).replaceAll("'", "''")}'`;
}
