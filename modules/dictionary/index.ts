// Client-safe public entry: types and pure rules only. Server code goes through server.ts.
export { byWord, cleanEntries, cleanEntryInput, DictionaryValidationError, displayWord, entryLimits, entryName, filterEntries, isDraft, isRequested, isWordKind, kindCounts, searchKey, wordKindIds, wordKindLabel, wordKinds } from "./domain/entry";
export type { Entry, EntryFilter, EntryInput, WordKind } from "./domain/entry";
export { buildIndex, meaningKeys, missingWords, resultText, translate } from "./domain/translate";
export type { Direction, Piece, TranslationIndex } from "./domain/translate";
export { importTemplate, maxImportRows, parseKind, planCounts, planImport, rowsToSend } from "./domain/bulk";
export type { ImportPlan, PlanCounts, PlanRow } from "./domain/bulk";
