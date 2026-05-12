import { cookies } from "next/headers";
import { verifySessionToken } from "@/lib/session";
import { getCachedUserPhoto } from "@/lib/ldap-photo";

export const runtime = "nodejs";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return new Response(null, { status: 401 });
  }

  try {
    const user = await verifySessionToken(token);
    const photo = getCachedUserPhoto(user.username);

    if (!photo) {
      return new Response(null, { status: 204 });
    }

    return new Response(new Uint8Array(photo.bytes), {
      headers: {
        "Cache-Control": "private, max-age=300",
        "Content-Type": photo.contentType,
      },
    });
  } catch {
    return new Response(null, { status: 401 });
  }
}
