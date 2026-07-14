import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type CostCenterRow = {
  cc_ctr: string | null;
  cc_desc_eng: string | null;
};

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ costCenters: [] }, { status: 401 });
  }

  await verifySessionToken(token);

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const fastMode = searchParams.get("fast") === "1";
  const page = getPositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(getPositiveInt(searchParams.get("pageSize"), query ? 50 : 100), 500);
  const fetchSize = fastMode ? pageSize + 1 : pageSize;
  const offset = (page - 1) * pageSize;
  const codeLikeQuery = `${query ?? ""}%`;
  const descriptionLikeQuery = `%${query ?? ""}%`;

  const rows = query
    ? await prisma.$queryRaw<CostCenterRow[]>`
        SELECT
          cc_ctr,
          cc_desc_eng
        FROM dbo.cc_mstr
        WHERE
          cc_ctr IS NOT NULL
          AND LTRIM(RTRIM(cc_ctr)) <> ''
          AND (
            cc_ctr LIKE ${codeLikeQuery}
            OR cc_desc_eng LIKE ${descriptionLikeQuery}
          )
        ORDER BY
          CASE WHEN cc_ctr LIKE ${codeLikeQuery} THEN 0 ELSE 1 END ASC,
          cc_ctr ASC,
          cc_desc_eng ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `
    : await prisma.$queryRaw<CostCenterRow[]>`
        SELECT
          cc_ctr,
          cc_desc_eng
        FROM dbo.cc_mstr
        WHERE cc_ctr IS NOT NULL
          AND LTRIM(RTRIM(cc_ctr)) <> ''
        ORDER BY cc_ctr ASC, cc_desc_eng ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `;

  const hasNextPage = fastMode && rows.length > pageSize;
  const visibleRows = hasNextPage ? rows.slice(0, pageSize) : rows;
  const exactTotal = fastMode ? null : await getCostCenterTotal(query, codeLikeQuery, descriptionLikeQuery);
  const total = exactTotal ?? offset + visibleRows.length + (hasNextPage ? 1 : 0);

  return Response.json({
    costCenters: visibleRows.map((row) => ({
      code: row.cc_ctr ?? "",
      name: row.cc_desc_eng ?? "",
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, fastMode ? page + (hasNextPage ? 1 : 0) : Math.ceil(total / pageSize)),
    },
  });
}

async function getCostCenterTotal(
  query: string | undefined,
  codeLikeQuery: string,
  descriptionLikeQuery: string,
) {
  const countRows = query
    ? await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.cc_mstr
        WHERE
          cc_ctr IS NOT NULL
          AND LTRIM(RTRIM(cc_ctr)) <> ''
          AND (
            cc_ctr LIKE ${codeLikeQuery}
            OR cc_desc_eng LIKE ${descriptionLikeQuery}
          )
      `
    : await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.cc_mstr
        WHERE cc_ctr IS NOT NULL
          AND LTRIM(RTRIM(cc_ctr)) <> ''
      `;

  return Number(countRows[0]?.total ?? 0);
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
