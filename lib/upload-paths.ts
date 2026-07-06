import path from "path";

const UPLOAD_ROOT_ENV_KEYS = ["JR_UPLOAD_ROOT", "UPLOAD_ROOT"] as const;

export function getUploadRoot() {
  const configuredRoot = UPLOAD_ROOT_ENV_KEYS
    .map((key) => process.env[key]?.trim())
    .find((value): value is string => Boolean(value));

  return path.resolve(configuredRoot || path.join(process.cwd(), "uploads"));
}

export function resolveUploadPath(storedPath: string) {
  const uploadRoot = getUploadRoot();
  const trimmedPath = storedPath.trim();

  if (!trimmedPath) {
    throw new Error("INVALID_ATTACHMENT_PATH");
  }

  if (!path.isAbsolute(trimmedPath)) {
    const relativePath = path.resolve(uploadRoot, trimmedPath);

    if (!isPathInside(uploadRoot, relativePath)) {
      throw new Error("INVALID_ATTACHMENT_PATH");
    }

    return relativePath;
  }

  const absolutePath = path.resolve(trimmedPath);

  if (isPathInside(uploadRoot, absolutePath)) {
    return absolutePath;
  }

  const rebasedPath = rebaseLegacyUploadPath(uploadRoot, trimmedPath);

  if (!rebasedPath || !isPathInside(uploadRoot, rebasedPath)) {
    throw new Error("INVALID_ATTACHMENT_PATH");
  }

  return rebasedPath;
}

export function toStoredUploadPath(filePath: string) {
  const uploadRoot = getUploadRoot();
  const resolvedPath = path.resolve(filePath);

  if (!isPathInside(uploadRoot, resolvedPath)) {
    throw new Error("INVALID_ATTACHMENT_PATH");
  }

  return path.relative(uploadRoot, resolvedPath);
}

export function isPathInside(root: string, target: string) {
  const relative = path.relative(root, target);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function rebaseLegacyUploadPath(uploadRoot: string, storedPath: string) {
  const parts = storedPath.split(/[\\/]+/);
  const uploadSegmentIndex = parts.findIndex((part) => part.toLowerCase() === "uploads");

  if (uploadSegmentIndex < 0 || uploadSegmentIndex === parts.length - 1) {
    return null;
  }

  return path.resolve(uploadRoot, ...parts.slice(uploadSegmentIndex + 1));
}
