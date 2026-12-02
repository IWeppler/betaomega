// Client-safe public entry: types and pure rules only. Server code goes through server.ts.
export { AppValidationError, parseAppSwitch, switchedMessage } from "./domain/apps";
export type { AppRow } from "./domain/apps";
