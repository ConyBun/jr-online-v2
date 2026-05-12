const JR_TIME_ZONE = "Asia/Bangkok";
const JR_PREVIEW_SEQUENCE = "00x";

export function getTodayJrNoPreview() {
  return `${getBangkokDateKey()}-${JR_PREVIEW_SEQUENCE}`;
}

export function formatJrNo(dateKey: string, sequence: number) {
  return `${dateKey}-${String(sequence).padStart(3, "0")}`;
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
