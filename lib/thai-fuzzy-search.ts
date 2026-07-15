const THAI_MARKS_AND_VOWELS = /[\u0e30-\u0e3a\u0e40-\u0e4e]/g;
const THAI_CONSONANT = /[\u0e01-\u0e2e]/;
const NON_SEARCH_CHARS = /[\s()[\]{}.,;:'"\\/|_+\-=~`!@#$%^&*<>?]+/g;

const THAI_INITIAL_GROUPS = [
  ["\u0e01", "\u0e02", "\u0e03", "\u0e04", "\u0e05", "\u0e06"],
  ["\u0e08", "\u0e09", "\u0e0a", "\u0e0c"],
  ["\u0e0b", "\u0e28", "\u0e29", "\u0e2a"],
  ["\u0e14", "\u0e0e"],
  ["\u0e15", "\u0e0f"],
  ["\u0e17", "\u0e18", "\u0e16", "\u0e10", "\u0e11", "\u0e12"],
  ["\u0e19", "\u0e13"],
  ["\u0e1a", "\u0e1b"],
  ["\u0e1c", "\u0e1e", "\u0e20", "\u0e1d", "\u0e1f"],
  ["\u0e23", "\u0e25", "\u0e2c"],
] as const;

const THAI_INITIAL_REPLACEMENTS = new Map<string, string>(
  THAI_INITIAL_GROUPS.flatMap((group) => group.map((character) => [character, group[0]])),
);

export function buildThaiInitialLikePattern(value: string) {
  const firstConsonant = Array.from(value).find((character) => THAI_CONSONANT.test(character));
  if (!firstConsonant) return null;

  const group = THAI_INITIAL_GROUPS.find((items) => items.some((item) => item === firstConsonant));
  if (!group) return `${firstConsonant}%`;

  return `[${group.join("")}]%`;
}

export function getThaiFuzzyScore(query: string, values: Array<string | null | undefined>) {
  const normalizedQuery = normalizeSearchText(query);
  const phoneticQuery = toThaiPhoneticKey(query);

  if (!normalizedQuery && !phoneticQuery) return 0;

  return values.reduce((bestScore, value) => {
    const normalizedValue = normalizeSearchText(value ?? "");
    const phoneticValue = toThaiPhoneticKey(value ?? "");

    if (!normalizedValue && !phoneticValue) return bestScore;

    let score = 0;

    if (normalizedQuery && normalizedValue.includes(normalizedQuery)) {
      score = Math.max(score, 100);
    }

    if (phoneticQuery && phoneticValue) {
      if (phoneticValue.startsWith(phoneticQuery) || phoneticQuery.startsWith(phoneticValue)) {
        score = Math.max(score, 82);
      }

      if (phoneticValue[0] === phoneticQuery[0]) {
        score = Math.max(score, 35);
      }

      const similarity = getSimilarity(phoneticQuery, phoneticValue);
      if (similarity >= 0.45) {
        score = Math.max(score, Math.round(similarity * 78));
      }
    }

    return Math.max(bestScore, score);
  }, 0);
}

function normalizeSearchText(value: string) {
  return value
    .toLocaleLowerCase("th-TH")
    .replace(THAI_MARKS_AND_VOWELS, "")
    .replace(NON_SEARCH_CHARS, "")
    .trim();
}

function toThaiPhoneticKey(value: string) {
  return Array.from(normalizeSearchText(value))
    .map((character) => THAI_INITIAL_REPLACEMENTS.get(character) ?? character)
    .join("");
}

function getSimilarity(left: string, right: string) {
  const maxLength = Math.max(left.length, right.length);
  if (maxLength === 0) return 1;

  const distance = getLevenshteinDistance(left, right);
  return 1 - distance / maxLength;
}

function getLevenshteinDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    const current = [leftIndex + 1];

    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      const insertCost = current[rightIndex] + 1;
      const deleteCost = previous[rightIndex + 1] + 1;
      const replaceCost = previous[rightIndex] + (left[leftIndex] === right[rightIndex] ? 0 : 1);
      current.push(Math.min(insertCost, deleteCost, replaceCost));
    }

    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
}
