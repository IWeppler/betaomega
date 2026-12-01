// The panel's table of every app (site) with its two switches. Pure: shared by the API and the screen.

/** One row of the table. `active`: the public can reach it. `listed`: the apps page of the panel's host shows it (only while it is active). */
export type AppRow = { id: string; name: string; kind: string; kindLabel: string; url: string; panelIcon?: string; active: boolean; listed: boolean };

/** Which switch changes. */
export type AppSwitch = "active" | "listed";

export class AppValidationError extends Error {}

/** The body of a change: `{ id, active }` or `{ id, listed }`, one switch at a time. */
export function parseAppSwitch(value: unknown): { id: string; switch: AppSwitch; on: boolean } {
  const body = value as { id?: unknown; active?: unknown; listed?: unknown } | null;
  if (!body || typeof body.id !== "string" || !/^[a-z0-9][a-z0-9-]{1,38}$/.test(body.id)) throw new AppValidationError("Falta la aplicación.");
  const given = (["active", "listed"] as const).filter(key => body[key] !== undefined);
  if (given.length !== 1) throw new AppValidationError("Falta qué se prende o se apaga.");
  const on = body[given[0]];
  if (typeof on !== "boolean") throw new AppValidationError("Falta si se prende o se apaga.");
  return { id: body.id, switch: given[0], on };
}

/** What the notice says after a change. */
export function switchedMessage(name: string, which: AppSwitch, on: boolean) {
  if (which === "listed") return on ? `${name} aparece en la página de apps.` : `${name} ya no aparece en la página de apps; su sitio sigue funcionando.`;
  return on ? `${name} quedó publicada: ya se puede entrar.` : `${name} quedó apagada: el público ya no puede entrar.`;
}
