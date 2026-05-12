import { Client } from "ldapts";

type CachedPhoto = {
  bytes: Buffer;
  contentType: string;
  expiresAt: number;
};

const PHOTO_CACHE_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_PHOTO_CACHE_ITEMS = 500;
const MAX_PHOTO_BYTES = 256 * 1024;
const photoCache = new Map<string, CachedPhoto>();

export function cacheUserPhoto(username: string, bytes: Buffer, contentType = "image/jpeg") {
  if (bytes.byteLength > MAX_PHOTO_BYTES) {
    console.log(`[ldap-photo] skipped oversized photo for ${username}`);
    return;
  }

  pruneExpiredPhotos();

  while (photoCache.size >= MAX_PHOTO_CACHE_ITEMS) {
    const oldestKey = photoCache.keys().next().value;

    if (!oldestKey) break;

    photoCache.delete(oldestKey);
  }

  photoCache.set(username.toLowerCase(), {
    bytes,
    contentType,
    expiresAt: Date.now() + PHOTO_CACHE_TTL_MS,
  });
}

export function getCachedUserPhoto(username: string) {
  const cached = photoCache.get(username.toLowerCase());

  if (!cached) return null;

  if (cached.expiresAt <= Date.now()) {
    photoCache.delete(username.toLowerCase());
    return null;
  }

  return cached;
}

function pruneExpiredPhotos() {
  const now = Date.now();

  for (const [username, cached] of photoCache.entries()) {
    if (cached.expiresAt <= now) {
      photoCache.delete(username);
    }
  }
}

export async function fetchLdapUserPhoto(ldap: Client, username: string) {
  const baseDN = process.env.LDAP_BASE_DN ?? await getDefaultNamingContext(ldap);

  if (!baseDN) return null;

  const result = await ldap.search(baseDN, {
    scope: "sub",
    sizeLimit: 1,
    filter: `(sAMAccountName=${escapeLdapFilterValue(username)})`,
    attributes: ["thumbnailPhoto", "jpegPhoto"],
    explicitBufferAttributes: ["thumbnailPhoto", "jpegPhoto"],
  });

  const entry = result.searchEntries[0];
  const photo = entry?.thumbnailPhoto ?? entry?.jpegPhoto;

  if (!photo) return null;

  if (Buffer.isBuffer(photo)) return photo;
  if (Array.isArray(photo) && Buffer.isBuffer(photo[0])) return photo[0];

  return null;
}

async function getDefaultNamingContext(ldap: Client) {
  const result = await ldap.search("", {
    scope: "base",
    attributes: ["defaultNamingContext"],
  });

  const defaultNamingContext = result.searchEntries[0]?.defaultNamingContext;

  if (typeof defaultNamingContext === "string") return defaultNamingContext;
  if (Array.isArray(defaultNamingContext) && typeof defaultNamingContext[0] === "string") {
    return defaultNamingContext[0];
  }

  return null;
}

function escapeLdapFilterValue(value: string) {
  return value.replace(/[\0()*\\]/g, (char) => {
    const hex = char.charCodeAt(0).toString(16).padStart(2, "0");
    return `\\${hex}`;
  });
}
