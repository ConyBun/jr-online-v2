import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd(), false);

const errors = [];
const requiredVariables = [
  "APP_BASE_URL",
  "DATABASE_URL",
  "DB_NAME",
  "DB_PASSWORD",
  "DB_PORT",
  "DB_SERVER",
  "DB_USER",
  "LDAP_DOMAIN",
  "LDAP_URL",
  "SESSION_SECRET",
  "SMTP_FROM",
  "SMTP_HOST",
  "SMTP_PORT",
];

for (const name of requiredVariables) {
  const value = process.env[name]?.trim() ?? "";

  if (!value) {
    errors.push(`${name} is required`);
  } else if (/replace-(me|with)/i.test(value)) {
    errors.push(`${name} still contains an example placeholder`);
  }
}

validateInteger("DB_PORT", 1, 65_535);
validateInteger("SMTP_PORT", 1, 65_535);
validateBoolean("DB_ENCRYPT", true);
validateBoolean("DB_TRUST_SERVER_CERTIFICATE", false);
validateBoolean("SMTP_REJECT_UNAUTHORIZED", true);
validateBoolean("SMTP_SECURE");
validateUrl("APP_BASE_URL", ["https:"]);
validateUrl("LDAP_URL", ["ldap:", "ldaps:"]);

const sessionSecret = process.env.SESSION_SECRET ?? "";

if (sessionSecret.length < 32) {
  errors.push("SESSION_SECRET must contain at least 32 characters");
}

const smtpUser = process.env.SMTP_USER?.trim() ?? "";
const smtpPass = process.env.SMTP_PASS ?? "";

if (Boolean(smtpUser) !== Boolean(smtpPass)) {
  errors.push("SMTP_USER and SMTP_PASS must be configured together");
}

if (errors.length > 0) {
  console.error("Production environment validation failed:");

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

console.log("Production environment validation passed");

function validateInteger(name, minimum, maximum) {
  const rawValue = process.env[name]?.trim();

  if (!rawValue) return;

  const value = Number(rawValue);

  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    errors.push(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
}

function validateBoolean(name, requiredValue) {
  const rawValue = process.env[name]?.trim().toLowerCase();

  if (!rawValue) {
    errors.push(`${name} is required`);
    return;
  }

  if (rawValue !== "true" && rawValue !== "false") {
    errors.push(`${name} must be true or false`);
    return;
  }

  if (typeof requiredValue === "boolean" && (rawValue === "true") !== requiredValue) {
    errors.push(`${name} must be ${requiredValue} in production`);
  }
}

function validateUrl(name, allowedProtocols) {
  const rawValue = process.env[name]?.trim();

  if (!rawValue) return;

  try {
    const value = new URL(rawValue);

    if (!allowedProtocols.includes(value.protocol)) {
      errors.push(`${name} must use ${allowedProtocols.join(" or ")}`);
    }
  } catch {
    errors.push(`${name} must be a valid absolute URL`);
  }
}
