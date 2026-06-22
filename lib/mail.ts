import nodemailer from "nodemailer";

type SendMailInput = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type MailResult =
  | { status: "sent"; messageId: string }
  | { status: "skipped"; reason: string };

export async function sendMail(
  input: SendMailInput
): Promise<MailResult> {
  const config = getSmtpConfig();

  if (!config) {
    return {
      status: "skipped",
      reason: "SMTP is not configured",
    };
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth:
      config.user && config.pass
        ? {
            user: config.user,
            pass: config.pass,
          }
        : undefined,
    tls: {
      rejectUnauthorized:
        config.rejectUnauthorized,
    },
  });

  const result = await transporter.sendMail({
    from: config.from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  return {
    status: "sent",
    messageId: result.messageId,
  };
}

export function getAppBaseUrl(
  requestOrigin?: string
) {
  return (
    normalizeBaseUrl(
      process.env.APP_BASE_URL
    ) ||
    normalizeBaseUrl(
      process.env.APP_FALLBACK_BASE_URL
    ) ||
    requestOrigin ||
    "http://localhost:3000"
  );
}

function getSmtpConfig() {
  const host =
    process.env.SMTP_HOST?.trim();

  const from =
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim();

  if (!host || !from) {
    return null;
  }

  const port = Number(
    process.env.SMTP_PORT || "25"
  );

  return {
    host,
    port,
    secure: getBooleanEnv(
      "SMTP_SECURE",
      port === 465
    ),
    user:
      process.env.SMTP_USER?.trim(),
    pass: process.env.SMTP_PASS,
    from,
    rejectUnauthorized:
      getBooleanEnv(
        "SMTP_REJECT_UNAUTHORIZED",
        true
      ),
  };
}

function getBooleanEnv(
  name: string,
  defaultValue: boolean
) {
  const value = process.env[name]
    ?.trim()
    .toLowerCase();

  if (
    value === "true" ||
    value === "1" ||
    value === "yes"
  ) {
    return true;
  }

  if (
    value === "false" ||
    value === "0" ||
    value === "no"
  ) {
    return false;
  }

  return defaultValue;
}

function normalizeBaseUrl(
  value: string | undefined
) {
  if (!value) {
    return "";
  }

  const firstUrl = value
    .split(",")
    .map((item) => item.trim())
    .find(Boolean);

  return (
    firstUrl?.replace(/\/+$/, "") ??
    ""
  );
}
