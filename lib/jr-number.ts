const JR_TIME_ZONE = "Asia/Bangkok";
const JR_PREVIEW_SEQUENCE = "00x";

export function getTodayJrNoPreview(plantCode?: string | null) {
  return formatJrNoPreview(getBangkokDateKey(), plantCode);
}

export function formatJrNo(dateKey: string, sequence: number, plantCode?: string | null) {
  return `${formatJrNoPrefix(plantCode)}${dateKey}-${String(sequence).padStart(3, "0")}`;
}

function formatJrNoPreview(dateKey: string, plantCode?: string | null) {
  return `${formatJrNoPrefix(plantCode)}${dateKey}-${JR_PREVIEW_SEQUENCE}`;
}

function formatJrNoPrefix(plantCode?: string | null) {
  const normalizedPlantCode = plantCode?.trim().toUpperCase();

  return normalizedPlantCode ? `${normalizedPlantCode}-` : "";
}

export function getBangkokDateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: JR_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}
