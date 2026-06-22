import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMssql } from "@prisma/adapter-mssql";
import { getMssqlConnectionConfig } from "@/lib/db-config";

function createFreshPrismaClient() {
  const adapter = new PrismaMssql(getMssqlConnectionConfig());

  return new PrismaClient({ adapter });
}

export async function withFreshDb<T>(run: (client: PrismaClient) => Promise<T>) {
  const client = createFreshPrismaClient();

  try {
    return await run(client);
  } finally {
    await client.$disconnect().catch(() => {});
  }
}
