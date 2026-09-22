import { getAppBasePath } from "@/lib/app-paths";

export function getRequestBaseUrl(request: Request) {
  const requestUrl = new URL(request.url);
  const refererUrl = getRefererUrl(request.headers.get("referer"));
  const forwardedProto = getFirstHeaderValue(request.headers.get("x-forwarded-proto"));
  const forwardedHost = getFirstHeaderValue(request.headers.get("x-forwarded-host"));
  const requestHost = request.headers.get("host") || requestUrl.host;
  const host =
    forwardedHost ||
    (isLocalHost(requestHost) && refererUrl ? refererUrl.host : requestHost);
  const protocol = (
    forwardedProto ||
    (isLocalHost(requestHost) && refererUrl ? refererUrl.protocol : requestUrl.protocol).replace(/:$/, "") ||
    "http"
  ).replace(/:$/, "");
  // Deployment paths must not be inherited from a different environment's request.
  const prefix = getAppBasePath();

  return `${protocol}://${host}${prefix}`.replace(/\/+$/, "");
}

export function withRequestBasePath(_request: Request, path: string) {
  if (!path.startsWith("/") || path.startsWith("//")) {
    return path;
  }

  const requestBasePath = getAppBasePath();

  if (!requestBasePath || path === requestBasePath || path.startsWith(`${requestBasePath}/`)) {
    return path;
  }

  return `${requestBasePath}${path}`;
}

function getFirstHeaderValue(value: string | null) {
  return value?.split(",")[0]?.trim() || "";
}

function getRefererUrl(referer: string | null) {
  if (!referer) return null;

  try {
    return new URL(referer);
  } catch {
    return null;
  }
}

function isLocalHost(host: string) {
  const normalizedHost = host.toLowerCase();

  return (
    normalizedHost.startsWith("localhost") ||
    normalizedHost.startsWith("127.0.0.1") ||
    normalizedHost.startsWith("[::1]") ||
    normalizedHost.startsWith("::1")
  );
}
