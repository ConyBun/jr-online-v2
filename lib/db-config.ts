export function getMssqlConnectionConfig() {
  return {
    server: process.env.DB_SERVER!,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME!,
    user: process.env.DB_USER!,
    password: process.env.DB_PASSWORD!,
    options: {
      encrypt: getBooleanEnv("DB_ENCRYPT", true),
      trustServerCertificate: getBooleanEnv(
        "DB_TRUST_SERVER_CERTIFICATE",
        process.env.NODE_ENV !== "production",
      ),
    },
  };
}

function getBooleanEnv(name: string, defaultValue: boolean) {
  const value = process.env[name]?.trim().toLowerCase();

  if (value === "true" || value === "1" || value === "yes") return true;
  if (value === "false" || value === "0" || value === "no") return false;

  return defaultValue;
}
