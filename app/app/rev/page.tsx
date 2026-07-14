import { redirect } from "next/navigation";
import { withAppBasePath } from "@/lib/app-paths";

type LegacyReviseEmailPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LegacyReviseEmailPage({
  searchParams,
}: LegacyReviseEmailPageProps) {
  const params = new URLSearchParams();
  const resolvedSearchParams = (await searchParams) ?? {};

  for (const [key, value] of Object.entries(resolvedSearchParams)) {
    const firstValue = Array.isArray(value) ? value[0] : value;

    if (firstValue) {
      params.set(key, firstValue);
    }
  }

  params.set("action", "REVISE");

  redirect(withAppBasePath(`/email-approval?${params.toString()}`));
}
