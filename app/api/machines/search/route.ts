import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

type MachineRow = {
  tmm_mc_code: string | null;
  tmm_mc_name: string | null;
  tmm_mc_loc: string | null;
  tmm_mc_model: string | null;
};

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return Response.json({ machines: [] }, { status: 401 });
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
  const nameLikeQuery = `%${query ?? ""}%`;

  const rows = query
    ? await prisma.$queryRaw<MachineRow[]>`
        SELECT
          tmm_mc_code,
          tmm_mc_name,
          tmm_mc_loc,
          tmm_mc_model
        FROM dbo.tmm_mc_mstr
        WHERE
          tmm_mc_code LIKE ${codeLikeQuery}
          OR tmm_mc_name LIKE ${nameLikeQuery}
        ORDER BY
          CASE WHEN tmm_mc_code LIKE ${codeLikeQuery} THEN 0 ELSE 1 END ASC,
          tmm_mc_code ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `
    : await prisma.$queryRaw<MachineRow[]>`
        SELECT
          tmm_mc_code,
          tmm_mc_name,
          tmm_mc_loc,
          tmm_mc_model
        FROM dbo.tmm_mc_mstr
        ORDER BY tmm_mc_code ASC
        OFFSET ${offset} ROWS FETCH NEXT ${fetchSize} ROWS ONLY
      `;

  const hasNextPage = fastMode && rows.length > pageSize;
  const visibleRows = hasNextPage ? rows.slice(0, pageSize) : rows;
  const exactTotal = fastMode ? null : await getMachineTotal(query, codeLikeQuery, nameLikeQuery);
  const total = exactTotal ?? offset + visibleRows.length + (hasNextPage ? 1 : 0);

  return Response.json({
    machines: visibleRows.map((row) => ({
      code: row.tmm_mc_code ?? "",
      name: row.tmm_mc_name ?? "",
      location: row.tmm_mc_loc ?? "",
      model: row.tmm_mc_model ?? "",
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, fastMode ? page + (hasNextPage ? 1 : 0) : Math.ceil(total / pageSize)),
    },
  });
}

async function getMachineTotal(
  query: string | undefined,
  codeLikeQuery: string,
  nameLikeQuery: string,
) {
  const countRows = query
    ? await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.tmm_mc_mstr
        WHERE
          tmm_mc_code LIKE ${codeLikeQuery}
          OR tmm_mc_name LIKE ${nameLikeQuery}
      `
    : await prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(1) AS total
        FROM dbo.tmm_mc_mstr
      `;

  return Number(countRows[0]?.total ?? 0);
}

function getPositiveInt(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
