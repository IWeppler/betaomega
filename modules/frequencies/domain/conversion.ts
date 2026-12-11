export const frequencyCount = 144;
export const etherFrequency = 1;
const frequencyNames: readonly string[] = [
  "Éter",
  "Laar",
  "Vation",
  "Kovak",
  "Hyoxz",
  "Iovanny",
  "Velleziel",
  "Iekevelleziel",
];

export const frequencies = Array.from({ length: frequencyCount }, (_, index) => ({
  number: index + 1,
  name: frequencyNames[index] ?? null,
}));

export type Frequency = (typeof frequencies)[number];

export function frequencyLabel(frequency: Frequency) {
  return frequency.name ? `${frequency.name} · ${frequency.number}` : `Frecuencia ${frequency.number}`;
}

export function findFrequencies(query: string) {
  const term = query.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return frequencies.filter(frequency =>
    frequencyLabel(frequency).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().includes(term),
  );
}

export function convertPercentage(input: string, from: Frequency, to: Frequency): number | null {
  const value = input.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return null;
  const amount = Number(value.replace(",", "."));
  const result = amount * 2 ** (from.number - to.number);
  return Number.isFinite(result) ? result : null;
}
