import {
  GET as getEmployeeLookupPreferences,
  POST as saveEmployeeLookupPreference,
} from "@/app/api/employee-lookup-preferences/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return getEmployeeLookupPreferences();
}

export async function POST(request: Request) {
  return saveEmployeeLookupPreference(request);
}
