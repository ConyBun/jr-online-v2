import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { acceptJrAssignment } from "@/lib/jr-assignment";
import { verifySessionToken } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    redirect("/login");
  }

  const user = await verifySessionToken(token);
  const formData = await request.formData();
  const assignmentId = getString(formData, "assignmentId");

  if (!assignmentId) {
    redirect("/technician-jr");
  }

  try {
    await acceptJrAssignment(assignmentId, user);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Accept failed";
    redirect(`/technician-jr?error=${encodeURIComponent(message)}`);
  }

  redirect("/technician-jr?accepted=1");
}

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}
