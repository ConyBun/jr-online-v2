import { prisma } from "@/lib/db";

export async function ensureJrReferenceColumns() {
  await prisma.$executeRaw`
    IF OBJECT_ID(N'dbo.jr_appr', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_appr', 'jr_appr_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_appr
      ADD jr_appr_req_no NVARCHAR(50) NULL
    END

    IF OBJECT_ID(N'dbo.jr_appr', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_appr', 'jr_appr_email') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_appr
      ADD jr_appr_email NVARCHAR(255) NULL
    END

    IF OBJECT_ID(N'dbo.jr_attach', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_attach', 'jr_attach_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_attach
      ADD jr_attach_req_no NVARCHAR(50) NULL
    END

    IF OBJECT_ID(N'dbo.jr_log', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_log', 'jr_log_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_log
      ADD jr_log_req_no NVARCHAR(50) NULL
    END

    IF OBJECT_ID(N'dbo.jr_assign', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_assign', 'jr_asg_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_assign
      ADD jr_asg_req_no NVARCHAR(50) NULL
    END

    IF OBJECT_ID(N'dbo.jr_assign_team', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_assign_team', 'jr_team_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_assign_team
      ADD jr_team_req_no NVARCHAR(50) NULL
    END

    IF OBJECT_ID(N'dbo.jr_appr_token', N'U') IS NOT NULL
      AND COL_LENGTH('dbo.jr_appr_token', 'jr_tok_req_no') IS NULL
    BEGIN
      ALTER TABLE dbo.jr_appr_token
      ADD jr_tok_req_no NVARCHAR(50) NULL
    END
  `;
}
