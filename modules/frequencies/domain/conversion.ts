export const etherFrequency = 1;
const frequencyNames = [
  "ĖTER",
  "LAÅR",
  "VATIØN",
  "KÕVAK",
  "HYÖXZ",
  "IØVANNY",
  "VĒLLEZIEL",
  "LÏZIR",
  "ÎĒKEVELLEZIEL",
  "QŮLZAR",
  "YØKKAVELL",
  "NØKKOTÆREMAROQÜINAMARISEŁSE",
  "DÆZELIUM",
  "OZUL",
  "ZHAYAPALL",
  "TEMPOREOM",
  "SHARON",
  "OQAFIL",
  "KUDALL",
  "KUDASZAI",
  "IZTARIKTOKURASZAI",
  "PARMŔA",
  "KRAZAVIARJ",
  "HŔANŔA",
  "SHŔAJŔA",
  "ZŔAMŔAJŔA",
  "HATA",
  "MAHATA",
  "MAHAZIAHATA",
  "HAMAHAZIAHADASH",
  "NEFELL",
  "MERAKI",
  "YÛGEN",
  "JAZBA",
  "JUZURUNUWATANZUKU",
  "NANKURUNUNḨAISHA",
  "N̄ANDERFEL",
  "YOZIAFEL",
  "KUNZANAMARIĞTARY",
  "PARANATRAL",
  "GURDIURFIRSHAYRÆ",
  "IORÓNOMAKATAKKIO",
  "HĀZSHEIEL",
  "UGUDAIK",
  "VEKEZIEL",
  "DAMAGES",
  "JARAKMA (?)",
  "REMILIEM (?)",
  "YEBAK",
  "DUQUNUNOLOT",
  "YADADĂMANELL",
  "OBADELL",
  "ZALAPZAKAZI",
  "SAIYANA̧HISCHELLQAP",
  "DOQOĞHAI",
  "QALLIQARIYA̧",
  "HĀLLAHAPTAMUNSHIAS",
  "QEVINSHINYRSK",
  "SHIUTAMAZIRA",
  "WEGGERNANTHANḨATTATORY",
  "URZALLAMAIKALIMA",
  "KANDAYḂLLAYIU",
  "ITATAMAMPOSPOLHO",
  "ADRASZTÆXIZ",
  "XŔIBRASJŔAQIZ",
  "FROPEXIO",
  "BANDARGARAFAIRK",
  "TSHEKDØZK",
  "ĞIŅGARAPZA (?)",
  "YŘÌQZ",
  "KUNDANAY",
  "DOWENĞNAM",
  "AZĀKCHINIM",
  "WENEGERUANTHAHADISHGALV",
  "JLȄYZQ",
  "PĀZKADJIM",
  "MIÇẼARUTH (?)",
  "LIKĪMI",
  "ZAYANMERJUNQEL",
  "SLŰJZK",
  "TÁMDARGAREKOW",
  "GANDARFGRÆREKORM",
  "HIZJANA",
  "CRĀQIMI",
  "SAYAȈNTIAZARYAGO",
  "TRȀWXZ",
  "BROMŮLLENKER",
  "ARKANZAJARITO",
  "LLÅṢSHANAY",
  "NŨARIAT",
  "XERSHEFFELL",
  "ZIARDALAF",
  "IZKALIYA",
  "OZARIMĀRUNKKATARILENONDRUNÍUQZABAHIMĀREN (?)",
  "NUMORFIQUA",
  "CUARA$ZAI",
  "DURMALÏZ",
  "TASHANÁWIRA",
  "XĨNAK (?)",
  "MAGRAÑO",
  "KIRÄYARAT",
  "WĪRZRUK",
  "FALKARIAZ",
  "NUMPRAYELL",
  "QIMONDARIAM",
  "YOURDANALL",
  "VUÃNKUAM",
  "HIKÃNA",
  "JUSHTRAKRA",
  "SŔUNAUQRE",
  "TENQANUARQRE",
  "NUNTRE",
  "TEQŨANDRÏMA",
  "MINQRIZAIRA",
  "WARKŨALAGA",
  "ĘZANDERLAYN",
  "KRANAVINISDILLI",
  "JENQÜTZUNÁ",
  "MORJOFUNZŎMFURZURA",
  "RĂTĂMONERIZĔ",
  "RADAMANTIOSTELLA",
  "ZANGUNGURAGUTAM",
  "YUGORKARAMANTĔSRÚYIROT",
  "VISTARDRAZAYBAIKÁL",
  "SHĬJENZŎHORANĂTA",
  "FORÛMAKAZAYQARUBURÚMTU",
  "IRUXIYAMAYLESGALMA",
  "HITARILARAYMINOR",
  "ŬNCERINCODE",
  "ULTRAMÅNJAZGAR",
  "GENDAFRIA",
  "WEYSHCAZ̧AMBĒLLIS",
  "ATASZAI",
  "RABATXOI",
  "BATHABBARAXOIS",
  "UMERESHEM",
  "AZGENUMERESHEM",
  "RĒMZERGER",
  "SHAMURUT",
  "GERSHAMURUT",
  "YHWHATASZAI",
  "YHWHRAB̧ATBATXOI",
  "YHWHAZGENUMERESHEM",
  "YHWHREMZERGERSHAMURŪT",
];

export const frequencyCount = frequencyNames.length;
export const frequencies = frequencyNames.map((name, index) => ({
  number: index + 1,
  name,
}));

export type Frequency = (typeof frequencies)[number];

export function frequencyLabel(frequency: Frequency) {
  return `${frequency.name} · ${frequency.number}`;
}

function searchText(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replaceAll("ø", "o").replaceAll("æ", "ae").replaceAll("ł", "l");
}

export function findFrequencies(query: string) {
  const term = searchText(query.trim());
  return frequencies.filter(frequency => searchText(frequencyLabel(frequency)).includes(term));
}

export function frequencyNumberForName(name: string): number | undefined {
  const key = searchText(name.trim().replace(/\s*\(\?\)$/, ""));
  const matches = frequencies.filter(frequency => searchText(frequency.name.replace(/\s*\(\?\)$/, "")) === key);
  return matches.length === 1 ? matches[0].number : undefined;
}

export function convertPercentage(input: string, from: Frequency, to: Frequency): number | null {
  const value = input.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return null;
  const amount = Number(value.replace(",", "."));
  const result = amount * 2 ** (from.number - to.number);
  return Number.isFinite(result) ? result : null;
}
