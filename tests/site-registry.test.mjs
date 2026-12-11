import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { siteForHostIn } from "../lib/sites.ts";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://registry.test";
process.env.SUPABASE_SECRET_KEY = "mock-registry-key";
const { activeSites, forgetSites, listPanelSites, resolveSiteRegistry, setSiteSwitches } = await import("../lib/site-registry.ts");

const legacySite = {
  id: "existente", name: "Existente", kind: "recetas", url: "https://existente.test", position: 3,
  options: {}, catalog_key: null, panel_icon: null, site_domains: [{ domain: "existente.test" }],
};
const appId = "matematrionica";
const localHost = `${appId}.localhost`;
const configuredApp = sites => sites.find(site => site.id === appId);

test("Matematrionica aparece apagada en el panel antes de tener fila y carga su icono desde el proyecto", () => {
  const sites = resolveSiteRegistry([legacySite]);
  const app = configuredApp(sites);
  assert.equal(app.inactive, true);
  assert.equal(app.panelIcon, "/matematrionica-icon.svg");
  assert.match(readFileSync(new URL(`../public${app.panelIcon}`, import.meta.url), "utf8"), /<svg /);
  assert.deepEqual(app.domains, ["matematrionica.vercel.app", localHost]);
  assert.equal(configuredApp(activeSites(sites)), undefined);
  assert.equal(configuredApp(resolveSiteRegistry([])).inactive, true);
});

test("se conservan los estados guardados y los dominios asignados a otros sitios", () => {
  const sites = resolveSiteRegistry([
    { ...legacySite, site_domains: [{ domain: localHost }] },
    { ...legacySite, id: appId, name: "Matematrionica", kind: "conversor", active: true, listed: false, panel_icon: "/icono-anterior.png", site_domains: [] },
  ]);
  const app = configuredApp(sites);
  assert.equal(app.inactive, undefined);
  assert.equal(app.unlisted, true);
  assert.equal(app.panelIcon, "/matematrionica-icon.svg");
  assert.deepEqual(app.domains, ["matematrionica.vercel.app"]);
  assert.equal(siteForHostIn(sites, localHost).id, legacySite.id);
});

test("el primer cambio inserta la fila y los siguientes conservan los demás ajustes", async context => {
  forgetSites();
  context.after(forgetSites);
  let row;
  const methods = [];
  context.mock.method(globalThis, "fetch", async (url, request) => {
    assert.equal(new URL(url).origin, "http://registry.test");
    methods.push(request.method ?? "GET");
    if (request.method === "POST") {
      assert.match(new Headers(request.headers).get("Prefer"), /resolution=ignore-duplicates/);
      row = { ...JSON.parse(request.body), options: {}, catalog_key: null, panel_icon: null, site_domains: [] };
      return Response.json([row], { status: 201 });
    }
    if (request.method === "PATCH") {
      if (!row) return Response.json([]);
      Object.assign(row, JSON.parse(request.body));
      return Response.json([row]);
    }
    return Response.json(row ? [legacySite, row] : [legacySite]);
  });

  assert.equal(configuredApp(await listPanelSites()).inactive, true);
  assert.equal(await setSiteSwitches(appId, { listed: false }), true);
  assert.equal(configuredApp(await listPanelSites()).unlisted, true);
  assert.equal(await setSiteSwitches(appId, { active: true }), true);
  const app = configuredApp(await listPanelSites());
  assert.equal(app.inactive, undefined);
  assert.equal(app.unlisted, true);
  assert.equal(siteForHostIn(activeSites([app]), localHost).id, appId);
  assert.deepEqual(methods, ["GET", "PATCH", "POST", "GET", "PATCH", "GET"]);
});

test("un alta simultánea aplica el ajuste que llegó después sin sobrescribir el resto", async context => {
  forgetSites();
  context.after(forgetSites);
  let row;
  context.mock.method(globalThis, "fetch", async (url, request) => {
    assert.equal(new URL(url).origin, "http://registry.test");
    if (request.method === "POST") {
      row = { active: true, listed: true };
      return Response.json([], { status: 201 });
    }
    if (!row) return Response.json([]);
    Object.assign(row, JSON.parse(request.body));
    return Response.json([row]);
  });
  assert.equal(await setSiteSwitches(appId, { listed: false }), true);
  assert.equal(row.active, true);
  assert.equal(row.listed, false);
});
