// Client-safe public entry: types and pure rules only. Server code goes through server.ts.
export { bySeverity, cleanStrategyList, excerptOf, matchesQuery, searchKeyOf, neighborsOf, psalmOf, publishedStrategies, severities, sortStrategies, strategySortKeys, severityInfo, solutionsOf, strategiesPath, StrategyValidationError } from "./domain/strategy";
export type { Severity, Solution, Strategy, StrategyList, StrategySort, StrategySortKey } from "./domain/strategy";
