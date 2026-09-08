export type JrRequiredField = {
  name: string;
  label: string;
  when?: (formData: FormData) => boolean;
};

export const JR_FORM_VALIDATION_EVENT = "jr-form-validation-requested";

export const JR_REQUIRED_FIELDS: readonly JrRequiredField[] = [
  { name: "requesterId", label: "ผู้แจ้งงาน" },
  { name: "requesterName", label: "ชื่อผู้แจ้งงาน" },
  { name: "requesterDepartment", label: "แผนก/หน่วยงาน" },
  { name: "requesterCostCenter", label: "Cost Center" },
  { name: "requestDate", label: "วันที่ผู้ขอต้องการ" },
  { name: "accountingCostType", label: "ประเภทค่าใช้จ่ายทางบัญชี" },
  { name: "workType", label: "หน่วยงานผู้รับผิดชอบ" },
  {
    name: "ccRecipients",
    label: "งาน BD ต้องเพิ่มผู้บังคับบัญชาใน CC",
    when: (formData) => isBreakdownWorkType(
      getJrFormValue(formData, "workType"),
      getJrFormValue(formData, "targetUnit"),
    ),
  },
  {
    name: "approvers",
    label: "ผู้อนุมัติ",
    when: (formData) => !isBreakdownWorkType(
      getJrFormValue(formData, "workType"),
      getJrFormValue(formData, "targetUnit"),
    ),
  },
  {
    name: "ranking",
    label: "Ranking",
    when: (formData) => !isBreakdownWorkType(
      getJrFormValue(formData, "workType"),
      getJrFormValue(formData, "targetUnit"),
    ),
  },
  { name: "workDetail", label: "รายละเอียดงาน" },
  { name: "operationStatus", label: "Operation status" },
];

export function getMissingJrFields(formData: FormData) {
  const missingFields = JR_REQUIRED_FIELDS
    .filter((field) => (field.when ? field.when(formData) : true))
    .filter((field) => !getJrFormValue(formData, field.name));

  if (getJrFormValue(formData, "budgetNo").length > 12) {
    missingFields.push({
      name: "budgetNo",
      label: "เลขที่งบประมาณต้องไม่เกิน 12 ตัว",
    });
  }

  const accountingCostType = getJrFormValue(formData, "accountingCostType").toUpperCase();
  const budgetNo = getJrFormValue(formData, "budgetNo");
  const attachmentCount = Number(getJrFormValue(formData, "attachmentCount") || "0");

  if (accountingCostType === "CAPEX" && !budgetNo) {
    missingFields.push({
      name: "budgetNo",
      label: "CAPEX ต้องกรอกเลขที่งบประมาณ",
    });
  }

  if (accountingCostType === "CAPEX" && attachmentCount <= 0) {
    missingFields.push({
      name: "attachmentCount",
      label: "CAPEX ที่ระบุเลขที่งบประมาณต้องแนบไฟล์",
    });
  }

  return missingFields;
}

export function getJrFormValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isBreakdownWorkType(workType: string, targetUnit: string) {
  return workType.includes("Breakdown") ||
    workType.includes("(JRB)") ||
    (["UT", "ENG"].includes(targetUnit.toUpperCase()) && workType === "งานเร่งด่วน");
}
