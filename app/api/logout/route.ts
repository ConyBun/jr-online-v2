import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withAppBasePath } from "@/lib/app-paths";

export async function POST() {
  const cookieStore = await cookies();

  // ลบ session cookie
  cookieStore.set("session", "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });

  // กลับไปหน้า login
  redirect(withAppBasePath("/login"));
}
