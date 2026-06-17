import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMssql } from "@prisma/adapter-mssql";

function createFreshPrismaClient() {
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
