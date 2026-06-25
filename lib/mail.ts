import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { getAppBasePath } from "@/lib/app-paths";

type SendMailInput = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type MailResult =
  | { status: "sent"; messageId: string }
  | { status: "skipped"; reason: string };

type SmtpTransportOptions = SMTPTransport.Options & {
  forceAuth?: boolean;
};

export async function sendMail(
  input: SendMailInput
): Promise<MailResult> {
  const config = getSmtpConfig();
  const debugEnabled = getBooleanEnv(
    "SMTP_DEBUG",
    false
  );

  if (debugEnabled) {
    console.log("[mail] config", {
      hasConfig: Boolean(config),
      host: config?.host,
      port: config?.port,
      secure: config?.secure,
      from: config?.from,
      rejectUnauthorized:
        config?.rejectUnauthorized,
      hasUser: Boolean(config?.user),
      hasPass: Boolean(config?.pass),
      to: input.to,
      subject: input.subject,
    });
  }

  if (!config) {
    if (debugEnabled) {
      console.log(
        "[mail] skipped: SMTP is not configured"
      );
    }

    return {
      status: "skipped",
      reason: "SMTP is not configured",
    };
  }

  const transportOptions: SmtpTransportOptions = {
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
    forceAuth: Boolean(
      config.user && config.pass
    ),
    logger: debugEnabled,
    debug: debugEnabled,
    tls: {
      rejectUnauthorized:
        config.rejectUnauthorized,
    },
  };

  const transporter = nodemailer.createTransport(
    transportOptions
  );

  try {
    if (debugEnabled) {
      console.log("[mail] sending", {
        from: config.from,
        to: input.to,
        subject: input.subject,
      });
    }

    const result = await transporter.sendMail({
      from: config.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      disableFileAccess: true,
      disableUrlAccess: true,
    });

    if (debugEnabled) {
      console.log("[mail] sent", {
        messageId: result.messageId,
        accepted: result.accepted,
        rejected: result.rejected,
        response: result.response,
      });
    }

    return {
      status: "sent",
      messageId: result.messageId,
    };
  } catch (error) {
    console.error("[mail] send failed", error);
    throw error;
  }
}

export function getAppBaseUrl(
  requestOrigin?: string
) {
  return withConfiguredBasePath(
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

function withConfiguredBasePath(baseUrl: string) {
  const basePath = getAppBasePath();

  if (!basePath) {
    return baseUrl;
  }

  try {
    const url = new URL(baseUrl);

    if (
      url.pathname === basePath ||
      url.pathname.startsWith(`${basePath}/`)
    ) {
      return url.toString().replace(/\/+$/, "");
    }

    url.pathname = `${basePath}${url.pathname === "/" ? "" : url.pathname}`;

    return url.toString().replace(/\/+$/, "");
  } catch {
    if (
      baseUrl === basePath ||
      baseUrl.includes(`${basePath}/`) ||
      baseUrl.endsWith(basePath)
    ) {
      return baseUrl.replace(/\/+$/, "");
    }

    return `${baseUrl.replace(/\/+$/, "")}${basePath}`;
  }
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
