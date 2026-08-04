import {
  GET as getEmployeeLookupPreferences,
  POST as saveEmployeeLookupPreference,
} from "@/app/api/cc-favorites/route";

export const runtime = "nodejs";

export async function GET() {
  return getEmployeeLookupPreferences();
}

export async function POST(request: Request) {
  return saveEmployeeLookupPreference(request);
}
