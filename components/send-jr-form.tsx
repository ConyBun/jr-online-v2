import { Send } from "lucide-react";
import { withAppBasePath } from "@/lib/app-paths";

type SendJrFormProps = {
  data: Record<string, string>;
  draftId?: string;
};

const fields = [
  "requesterId",
  "requesterName",
  "requesterDepartment",
  "requesterCostCenter",
  "machineCode",
  "problemCode",
  "problemDetail",
  "requestDate",
  "accountingCostType",
  "budgetNo",
  "costElement",
  "costElementName",
  "workType",
  "approvers",
  "ranking",
  "workDetail",
  "operationStatus",
  "attachmentTempIds",
];

export default function SendJrForm({ data, draftId = "" }: SendJrFormProps) {
  return (
    <form action={withAppBasePath("/api/jr-requests")} method="post">
      <input type="hidden" name="draftId" value={draftId} />
      {fields.map((field) => (
        <input key={field} type="hidden" name={field} value={data[field] ?? ""} />
      ))}
      <button
        type="submit"
        className="flex h-12 w-48 items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-lg font-semibold text-white shadow-md hover:bg-[#991b1b]"
      >
        Send (ส่ง)
        <Send size={21} />
      </button>
    </form>
  );
}
