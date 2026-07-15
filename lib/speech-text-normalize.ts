const DIGIT_WORDS = new Map<string, string>([
  ["\u0e28\u0e39\u0e19\u0e22\u0e4c", "0"],
  ["\u0e2a\u0e39\u0e19", "0"],
  ["\u0e28\u0e39\u0e19", "0"],
  ["\u0e2b\u0e19\u0e36\u0e48\u0e07", "1"],
  ["\u0e19\u0e36\u0e07", "1"],
  ["\u0e40\u0e2d\u0e47\u0e14", "1"],
  ["\u0e2a\u0e2d\u0e07", "2"],
  ["\u0e2a\u0e32\u0e21", "3"],
  ["\u0e2a\u0e35\u0e48", "4"],
  ["\u0e2a\u0e35", "4"],
  ["\u0e2b\u0e49\u0e32", "5"],
  ["\u0e2e\u0e48\u0e32", "5"],
  ["\u0e2b\u0e01", "6"],
  ["\u0e40\u0e08\u0e47\u0e14", "7"],
  ["\u0e40\u0e08\u0e14", "7"],
  ["\u0e41\u0e1b\u0e14", "8"],
  ["\u0e40\u0e01\u0e49\u0e32", "9"],
  ["\u0e01\u0e49\u0e32\u0e27", "9"],
]);

const DASH_WORDS = new Set(["\u0e02\u0e35\u0e14", "\u0e41\u0e14\u0e0a", "dash", "hyphen"]);
const LETTER_WORDS = new Map<string, string>([
  ["\u0e40\u0e2d", "A"],
  ["\u0e1a\u0e35", "B"],
  ["\u0e0b\u0e35", "C"],
  ["\u0e14\u0e35", "D"],
  ["\u0e2d\u0e35", "E"],
  ["\u0e40\u0e2d\u0e1f", "F"],
  ["\u0e08\u0e35", "G"],
  ["\u0e40\u0e2d\u0e0a", "H"],
  ["\u0e44\u0e2d", "I"],
  ["\u0e40\u0e08", "J"],
  ["\u0e40\u0e04", "K"],
  ["\u0e41\u0e04", "K"],
  ["\u0e41\u0e2d\u0e25", "L"],
  ["\u0e40\u0e2d\u0e47\u0e21", "M"],
  ["\u0e40\u0e2d\u0e47\u0e19", "N"],
  ["\u0e40\u0e2d\u0e19", "N"],
  ["\u0e42\u0e2d", "O"],
  ["\u0e1e\u0e35", "P"],
  ["\u0e04\u0e34\u0e27", "Q"],
  ["\u0e2d\u0e32\u0e23\u0e4c", "R"],
  ["\u0e40\u0e2d\u0e2a", "S"],
  ["\u0e17\u0e35", "T"],
  ["\u0e22\u0e39", "U"],
  ["\u0e27\u0e35", "V"],
  ["\u0e14\u0e31\u0e1a\u0e40\u0e1a\u0e34\u0e25\u0e22\u0e39", "W"],
  ["\u0e40\u0e2d\u0e47\u0e01\u0e0b\u0e4c", "X"],
  ["\u0e27\u0e32\u0e22", "Y"],
  ["\u0e41\u0e0b\u0e14", "Z"],
]);
const PHRASE_REPLACEMENTS = new Map<string, string>([
  ["\u0e40\u0e2d\u0e47\u0e19\u0e40\u0e04\u0e44\u0e2d\u0e2d\u0e35", "NKIE"],
  ["\u0e40\u0e2d\u0e47\u0e19\u0e40\u0e04", "NK"],
  ["\u0e40\u0e2d\u0e47\u0e19\u0e2d\u0e35", "NE"],
  ["\u0e40\u0e2d\u0e47\u0e19\u0e2d\u0e35\u0e2b\u0e19\u0e36\u0e48\u0e07", "NE1"],
  ["\u0e40\u0e2d\u0e0a\u0e40\u0e04", "HK"],
  ["\u0e40\u0e2d\u0e0a\u0e40\u0e04\u0e2b\u0e19\u0e36\u0e48\u0e07", "HK1"],
]);
const THAI_DIGITS = "\u0e50\u0e51\u0e52\u0e53\u0e54\u0e55\u0e56\u0e57\u0e58\u0e59";
const TEN_DIGIT_EMPLOYEE_NUMBER = /^(\d{4})(\d{6})$/;

export function normalizeSpeechText(text: string) {
  const tokens = applyPhraseReplacements(text).trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "";

  const normalizedTokens = tokens.map((token) => {
    const cleanToken = token.trim();
    const digit = DIGIT_WORDS.get(cleanToken);
    if (digit) return digit;
    const letter = LETTER_WORDS.get(cleanToken.toLocaleLowerCase("th-TH"));
    if (letter) return letter;
    if (DASH_WORDS.has(cleanToken.toLocaleLowerCase("th-TH"))) return "-";
    return normalizeThaiDigits(cleanToken);
  });

  const normalizedText = normalizedTokens
    .join(" ")
    .replace(/\s*-\s*/g, "-")
    .replace(/(?<=[A-Z])\s+(?=[A-Z0-9-])/g, "")
    .replace(/(?<=[0-9])\s+(?=[A-Z])/g, "")
    .replace(/(?<=[0-9])\s+(?=[0-9-])/g, "")
    .replace(/(?<=-)\s+(?=[0-9])/g, "");

  return formatEmployeeNumber(normalizedText);
}

function applyPhraseReplacements(value: string) {
  return Array.from(PHRASE_REPLACEMENTS.entries()).reduce(
    (currentValue, [phrase, replacement]) => currentValue.replaceAll(phrase, replacement),
    value,
  );
}

function normalizeThaiDigits(value: string) {
  return value.replace(/[\u0e50-\u0e59]/g, (digit) => String(THAI_DIGITS.indexOf(digit)));
}

function formatEmployeeNumber(value: string) {
  const compactValue = value.replace(/\s+/g, "");
  const match = compactValue.match(TEN_DIGIT_EMPLOYEE_NUMBER);
  if (!match) return value;

  return `${match[1]}-${match[2]}`;
}
