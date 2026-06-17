import { SignJWT, jwtVerify } from "jose";

const secret = new TextEncoder().encode(process.env.SESSION_SECRET!);

export type SessionUser = {
  id: string;
  username: string;
  name: string;
  email: string | null;
  department: string | null;
  costCenter: string | null;
  companyCode: string | null;
  plantCode: string | null;
};

export async function createSessionToken(user: SessionUser) {
  return await new SignJWT(user)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secret);
}

export async function verifySessionToken(token: string) {
  const { payload } = await jwtVerify(token, secret);
  return payload as SessionUser;
}

export function getAuditUserId(user: Pick<SessionUser, "id" | "username">) {
  return user.username?.trim() || user.id;
}
