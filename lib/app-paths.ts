const PRODUCTION_BASE_PATH = "/jronline";

export function getAppBasePath() {
  return process.env.NODE_ENV === "production" ? PRODUCTION_BASE_PATH : "";
}

export function withAppBasePath(path: `/${string}`) {
  const basePath = getAppBasePath();

  if (!basePath || path === basePath || path.startsWith(`${basePath}/`)) {
    return path;
  }

  return `${basePath}${path}`;
}
