import "server-only";

// Server public entry: the build fails if a client component imports this file.
export { getStrategies, putStrategies } from "./api/strategies";
export { publicStrategies } from "./data/strategies";
export type { PublicStrategies } from "./data/strategies";
