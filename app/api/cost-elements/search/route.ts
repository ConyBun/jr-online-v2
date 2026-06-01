import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type CostElementRow = {
  ac_code: string | null;
  ac_desc_thai: string | null;
  ac_desc_eng_short: string | null;
};

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ costElements: [] }, { status: 401 });
  }

  await verifySessionToken(token);

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const fastMode = searchParams.get("fast") === "1";
  const page = getPositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(getPositiveInt(searchParams.get("pageSize"), query ? 20 : 5), 50);
  const fetchSize = fastMode ? pageSize + 1 : pageSize;
  const offset = (page - 1) * pageSize;
  const codeLikeQuery = `${query ?? ""}%`;
  const descriptionLikeQuery = `%${query ?? ""}%`;

  const rows = query
    ? await prisma.$queryRaw<CostElementRow[]>`
        SELECT
          ac_code,
          ac_desc_thai,
          ac_desc_eng_short
        FROM dbo.ac_mstr
        WHERE
          (ac_active = 1 OR ac_active IS NULL)
          AND (
            ac_code LIKE ${codeLikeQuery}
            OR ac_desc_thai LIKE ${descriptionLikeQuery}
            OR ac_desc_eng_short LIKE ${descriptionLikeQuery}
          )
        ORDER BY
          CASE WHEN ac_code LIKE ${codeLikeQuery} THEN 0 ELSE 1 END ASC,
          ac_code ASC,
          ac_desc_thai ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `
    : await prisma.$queryRaw<CostElementRow[]>`
        SELECT
          ac_code,
          ac_desc_thai,
          ac_desc_eng_short
        FROM dbo.ac_mstr
        WHERE
          (ac_active = 1 OR ac_active IS NULL)
        ORDER BY ac_code ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `;

  const hasNextPage = fastMode && rows.length > pageSize;
  const visibleRows = hasNextPage ? rows.slice(0, pageSize) : rows;
  const exactTotal = fastMode ? null : await getCostElementTotal(query, codeLikeQuery, descriptionLikeQuery);
  const total = exactTotal ?? offset + visibleRows.length + (hasNextPage ? 1 : 0);

  return Response.json({
    costElements: visibleRows.map((row) => ({
      code: row.ac_code ?? "",
      descriptionThai: row.ac_desc_thai ?? "",
      descriptionEnglishShort: row.ac_desc_eng_short ?? "",
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, fastMode ? page + (hasNextPage ? 1 : 0) : Math.ceil(total / pageSize)),
    },
  });
}

async function getCostElementTotal(
  query: string | undefined,
  codeLikeQuery: string,
  descriptionLikeQuery: string,
) {
  const countRows = query
    ? await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.ac_mstr
        WHERE
          (ac_active = 1 OR ac_active IS NULL)
          AND (
            ac_code LIKE ${codeLikeQuery}
            OR ac_desc_thai LIKE ${descriptionLikeQuery}
            OR ac_desc_eng_short LIKE ${descriptionLikeQuery}
          )
      `
    : await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.ac_mstr
        WHERE
          (ac_active = 1 OR ac_active IS NULL)
      `;

  return Number(countRows[0]?.total ?? 0);
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
