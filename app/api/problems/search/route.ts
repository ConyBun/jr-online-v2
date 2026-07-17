import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { mapPlantCodeToCmmsPlantCode } from "@/lib/plant-codes";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type ProblemRow = {
  pbm_code: string | null;
  pbm_detail: string | null;
};

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ problems: [] }, { status: 401 });
  }

  const user = await verifySessionToken(token);

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const fastMode = searchParams.get("fast") === "1";
  const page = getPositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(getPositiveInt(searchParams.get("pageSize"), query ? 20 : 5), 50);
  const fetchSize = fastMode ? pageSize + 1 : pageSize;
  const offset = (page - 1) * pageSize;
  const codeLikeQuery = `${query ?? ""}%`;
  const detailLikeQuery = `%${query ?? ""}%`;
  const plantFilter = mapProblemPlant(user.plantCode);

  const rows = query
    ? await prisma.$queryRaw<ProblemRow[]>`
        SELECT
          pbm_code,
          pbm_detail
        FROM dbo.pbm_mstr
        WHERE
          (${plantFilter} IS NULL OR LTRIM(RTRIM(pbm_plant)) = ${plantFilter})
          AND ISNULL(pbm_active, 1) = 1
          AND (
            pbm_code LIKE ${codeLikeQuery}
            OR pbm_detail LIKE ${detailLikeQuery}
            OR pbm_keyword LIKE ${detailLikeQuery}
          )
        ORDER BY
          CASE WHEN pbm_code LIKE ${codeLikeQuery} THEN 0 ELSE 1 END ASC,
          pbm_code ASC,
          pbm_detail ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `
    : await prisma.$queryRaw<ProblemRow[]>`
        SELECT
          pbm_code,
          pbm_detail
        FROM dbo.pbm_mstr
        WHERE
          (${plantFilter} IS NULL OR LTRIM(RTRIM(pbm_plant)) = ${plantFilter})
          AND ISNULL(pbm_active, 1) = 1
        ORDER BY pbm_code ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `;

  const hasNextPage = fastMode && rows.length > pageSize;
  const visibleRows = hasNextPage ? rows.slice(0, pageSize) : rows;
  const exactTotal = fastMode
    ? null
    : await getProblemTotal(query, codeLikeQuery, detailLikeQuery, plantFilter);
  const total = exactTotal ?? offset + visibleRows.length + (hasNextPage ? 1 : 0);

  return Response.json({
    problems: visibleRows.map((row) => ({
      code: row.pbm_code ?? "",
      detail: row.pbm_detail ?? "",
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, fastMode ? page + (hasNextPage ? 1 : 0) : Math.ceil(total / pageSize)),
    },
  });
}

async function getProblemTotal(
  query: string | undefined,
  codeLikeQuery: string,
  detailLikeQuery: string,
  plantFilter: string | null,
) {
  const countRows = query
    ? await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.pbm_mstr
        WHERE
          (${plantFilter} IS NULL OR LTRIM(RTRIM(pbm_plant)) = ${plantFilter})
          AND ISNULL(pbm_active, 1) = 1
          AND (
            pbm_code LIKE ${codeLikeQuery}
            OR pbm_detail LIKE ${detailLikeQuery}
            OR pbm_keyword LIKE ${detailLikeQuery}
          )
      `
    : await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.pbm_mstr
        WHERE
          (${plantFilter} IS NULL OR LTRIM(RTRIM(pbm_plant)) = ${plantFilter})
          AND ISNULL(pbm_active, 1) = 1
      `;

  return Number(countRows[0]?.total ?? 0);
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function mapProblemPlant(plantCode: string | null | undefined) {
  const normalizedPlant = plantCode?.trim().toUpperCase();

  if (!normalizedPlant || normalizedPlant === "SCG") return null;

  return mapPlantCodeToCmmsPlantCode(normalizedPlant) || normalizedPlant;
}
