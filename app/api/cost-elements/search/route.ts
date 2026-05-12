import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMssql } from "@prisma/adapter-mssql";
import { cookies } from "next/headers";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type CostElementRow = {
  ac_code: string | null;
  ac_desc_thai: string | null;
  ac_desc_eng_short: string | null;
};

const adapter = new PrismaMssql({
  server: process.env.DB_SERVER!,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME!,
  user: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  options: {
    encrypt: true,
    trustServerCertificate: true,
  },
});

const prisma = new PrismaClient({ adapter });

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ costElements: [] }, { status: 401 });
  }

  await verifySessionToken(token);

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const likeQuery = `${query ?? ""}%`;

  const rows = query
    ? await prisma.$queryRaw<CostElementRow[]>`
    SELECT TOP (20)
      ac_code,
      ac_desc_thai,
      ac_desc_eng_short
    FROM dbo.ac_mstr
    WHERE
      (ac_active = 1 OR ac_active IS NULL)
      AND ac_code LIKE ${likeQuery}
    ORDER BY ac_code ASC
  `
    : await prisma.$queryRaw<CostElementRow[]>`
    SELECT TOP (5)
      ac_code,
      ac_desc_thai,
      ac_desc_eng_short
    FROM dbo.ac_mstr
    WHERE
      (ac_active = 1 OR ac_active IS NULL)
    ORDER BY ac_code ASC
  `;

  return Response.json({
    costElements: rows.map((row) => ({
      code: row.ac_code ?? "",
      descriptionThai: row.ac_desc_thai ?? "",
      descriptionEnglishShort: row.ac_desc_eng_short ?? "",
    })),
  });
}
