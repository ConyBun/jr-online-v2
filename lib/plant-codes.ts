export const PLANT_OPTIONS = [
  { plantCode: "NKIE", teamCode: "NE1", label: "NKIE", companyCode: "0650" },
  { plantCode: "HK", teamCode: "HK1", label: "HK", companyCode: "0650" },
  { plantCode: "NK1", teamCode: "NK1", label: "NK1", companyCode: "0650" },
  { plantCode: "NK2", teamCode: "NK2", label: "NK2", companyCode: "0650" },
] as const;

export const PLANT_CODES = PLANT_OPTIONS.map((plant) => plant.plantCode);
export const TEAM_CODES = PLANT_OPTIONS.map((plant) => plant.teamCode);

export type PlantCode = (typeof PLANT_OPTIONS)[number]["plantCode"];

export function normalizePlantCode(value: unknown): PlantCode | null {
  const plantCode = typeof value === "string" ? value.trim().toUpperCase() : "";

  return isPlantCode(plantCode) ? plantCode : null;
}

export function mapPlantCodeToConfiguredTeamCode(value?: string | null) {
  const plantCode = value?.trim().toUpperCase();
  const option = PLANT_OPTIONS.find((plant) => plant.plantCode === plantCode);

  return option?.teamCode ?? "";
}

export function mapPlantCodeToConfiguredCompanyCode(value?: string | null) {
  const plantCode = value?.trim().toUpperCase();
  const option = PLANT_OPTIONS.find((plant) => plant.plantCode === plantCode);

  return option?.companyCode ?? null;
}

export function normalizeTeamCodeFromConfig(value?: string | null) {
  const teamCode = value?.trim().toUpperCase();
  const option = PLANT_OPTIONS.find(
    (plant) => plant.teamCode === teamCode || plant.plantCode === teamCode,
  );

  return option?.teamCode ?? (teamCode || "");
}

export function isKnownTeamCode(value?: string | null) {
  const teamCode = normalizeTeamCodeFromConfig(value);

  return (TEAM_CODES as readonly string[]).includes(teamCode);
}

function isPlantCode(value: string): value is PlantCode {
  return (PLANT_CODES as readonly string[]).includes(value);
}
