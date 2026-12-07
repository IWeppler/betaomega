import assert from "node:assert/strict";
import { test } from "node:test";
import {
  googleAuthorizationUrl, googleCookieValue, googleProfile, isPanelPath, centralOriginFor, readGoogleCookie, returnTarget, roleOf, safeLocalPath, sessionCookie, signInProblem,
  signInRoute, SIGN_IN_PATH, SIGN_UP_PATH, profileSitePath, signsUp,
} from "./index.ts";

const hosts = ["fropexio.vercel.app", "katawmgil.vercel.app", "fropexio.localhost"];

test("volver acepta una ruta del host central y una dirección de un sitio activo", () => {
  assert.equal(returnTarget("/ingresar?x=1", hosts), "/ingresar?x=1");
  assert.equal(returnTarget("https://fropexio.vercel.app/reservar?dia=2#turnos", hosts), "https://fropexio.vercel.app/reservar?dia=2#turnos");
  assert.equal(returnTarget("https://FROPEXIO.vercel.app/", hosts), "https://fropexio.vercel.app/");
  assert.equal(returnTarget("http://fropexio.localhost:3000/", hosts), "http://fropexio.localhost:3000/");
});

test("volver a cualquier otro lugar termina en la página de ingreso", () => {
  for (const volver of [
    undefined, "", "https://evil.example/", "//evil.example/x", "/\\evil.example", "https://fropexio.vercel.app.evil.example/",
    "http://fropexio.vercel.app/", "javascript:alert(1)", "https://user:pass@fropexio.vercel.app/", "https://evil.example/?https://fropexio.vercel.app",
    "fropexio.vercel.app/", `/${"a".repeat(1_001)}`, "/ruta con espacio",
  ]) assert.equal(returnTarget(volver, hosts), SIGN_IN_PATH, String(volver));
});

test("un sitio que ya no está activo no recibe a nadie", () => {
  assert.equal(returnTarget("https://fropexio.vercel.app/", ["katawmgil.vercel.app"]), SIGN_IN_PATH);
});

test("la cookie de sesión es del host, sin Domain, HttpOnly y Lax", () => {
  const cookie = sessionCookie("t", 60, true);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /; Secure$/);
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.doesNotMatch(sessionCookie("t", 60, false), /Secure/);
});

test("la cookie del inicio con Google guarda estado, verificador y destino, y rechaza lo malformado", () => {
  const state = "s".repeat(43);
  const verifier = "v".repeat(64);
  const target = "https://fropexio.vercel.app/a.b?c=d;e";
  assert.deepEqual(readGoogleCookie(googleCookieValue(state, verifier, target)), { state, verifier, target });
  assert.equal(readGoogleCookie(undefined), null);
  assert.equal(readGoogleCookie(`${state}.corto.${encodeURIComponent(target)}`), null);
  assert.equal(readGoogleCookie(`${state}.${verifier}.%E0%A4%A`), null);
});

test("la dirección de Google pide PKCE S256 y elegir cuenta", () => {
  const url = new URL(googleAuthorizationUrl({ clientId: "id", redirectUri: "https://betayomega.vercel.app/api/cuenta/google/vuelta", state: "st", challenge: "ch" }));
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("prompt"), "select_account");
  assert.equal(url.searchParams.get("state"), "st");
});

test("solo se acepta un correo verificado por Google", () => {
  const base = { sub: "1234567890", email: "Ana@Example.com", email_verified: true, name: "  Ana   Pérez " };
  assert.deepEqual(googleProfile(base), { sub: "1234567890", email: "ana@example.com", name: "Ana Pérez", picture: null });
  assert.equal(googleProfile({ ...base, picture: "https://lh3.googleusercontent.com/a/ACg8oc=s96-c" })?.picture, "https://lh3.googleusercontent.com/a/ACg8oc=s96-c");
  assert.equal(googleProfile({ ...base, picture: "https://example.com/yo.jpg" })?.picture, null, "solo fotos de Google");
  assert.equal(googleProfile({ ...base, picture: "javascript:alert(1)" })?.picture, null);
  assert.equal(googleProfile({ ...base, email_verified: false }), null);
  assert.equal(googleProfile({ ...base, email_verified: "true" }), null);
  assert.equal(googleProfile({ ...base, email: "sin-arroba" }), null);
  assert.equal(googleProfile({ ...base, sub: "" }), null);
  assert.equal(googleProfile(null), null);
  assert.equal(googleProfile({ ...base, name: undefined })?.name, "");
});

test("el aviso de la página de ingreso sale de una lista cerrada", () => {
  assert.equal(signInProblem("cancelado"), "cancelado");
  assert.equal(signInProblem("<script>"), null);
  assert.equal(signInProblem("toString"), null);
  assert.equal(signInProblem(undefined), null);
});

test("solo el rol admin abre el panel; cualquier otro valor es visitante", () => {
  assert.equal(roleOf("admin"), "admin");
  for (const value of ["visitor", "Admin", "", null, undefined, 1]) assert.equal(roleOf(value), "visitor");
});

test("una ruta del panel no es la portada ni la página de ingreso", () => {
  assert.equal(isPanelPath("/fropexio/agenda"), true);
  assert.equal(isPanelPath("/"), false);
  assert.equal(isPanelPath("/ingresar"), false);
  assert.equal(isPanelPath("/ingresar?volver=x"), false);
  assert.equal(isPanelPath("/perfil"), false);
  assert.equal(isPanelPath("https://fropexio.vercel.app/"), false);
});

const route = (over: Partial<Parameters<typeof signInRoute>[0]>) =>
  signInRoute({ admin: false, account: false, adminAccount: false, target: "/ingresar", panelHome: "/nekurel", notice: false, ...over });

test("ingresar manda a cada uno según su rol", () => {
  assert.deepEqual(route({ admin: true }), { kind: "redirect", to: "/nekurel" });
  assert.deepEqual(route({ admin: true, target: "/fropexio/agenda" }), { kind: "redirect", to: "/fropexio/agenda" });
  assert.deepEqual(route({ account: true, adminAccount: true }), { kind: "open-panel", to: "/nekurel" });
  assert.deepEqual(route({ account: true, target: "https://fropexio.vercel.app/x" }), { kind: "redirect", to: "/api/cuenta/traspaso?volver=https%3A%2F%2Ffropexio.vercel.app%2Fx" });
  assert.deepEqual(route({ account: true, target: "/" }), { kind: "redirect", to: "/" });
  assert.deepEqual(route({ account: true }), { kind: "redirect", to: "/perfil" });
  assert.deepEqual(route({}), { kind: "show" });
});

test("quien no administra y viene del panel ve su cuenta con un aviso, sin volver al panel", () => {
  assert.deepEqual(route({ account: true, target: "/fropexio/agenda" }), { kind: "show", notice: "no-panel" });
  assert.deepEqual(route({ target: "/fropexio/agenda" }), { kind: "show" });
});

test("un administrador que viene de un sitio vuelve al sitio, no al panel", () => {
  assert.deepEqual(route({ admin: true, account: true, target: "https://fropexio.vercel.app/" }), { kind: "redirect", to: "/api/cuenta/traspaso?volver=https%3A%2F%2Ffropexio.vercel.app%2F" });
});

test("con un aviso en la dirección, la página se muestra", () => {
  assert.deepEqual(route({ admin: true, notice: true }), { kind: "show" });
});

test("volver dentro del mismo host acepta solo rutas propias", () => {
  assert.equal(safeLocalPath("/enemigos?x=1#a"), "/enemigos?x=1#a");
  for (const value of [null, "", "//evil.example", "/\\evil.example", "https://evil.example/", "/con espacio"]) assert.equal(safeLocalPath(value), "/", String(value));
});

test("desde un sitio, el ingreso y el perfil están en el host del panel", () => {
  assert.equal(centralOriginFor("katawmgil.vercel.app", "betayomega.vercel.app,panel.localhost"), "https://betayomega.vercel.app");
  assert.equal(centralOriginFor("katawmgil.localhost:3000", "betayomega.vercel.app,panel.localhost"), "http://panel.localhost:3000");
  // Google only accepts http://localhost for local redirects, so a local panel may live there.
  assert.equal(centralOriginFor("katawmgil.localhost:3000", "betayomega.vercel.app,localhost"), "http://localhost:3000");
});

test("el perfil de cada app vive bajo /perfil y no es una página del panel", () => {
  assert.equal(profileSitePath("katawmgil"), "/perfil/katawmgil");
  assert.equal(isPanelPath("/perfil/katawmgil"), false);
  assert.deepEqual(route({ account: true, target: "/perfil/katawmgil" }), { kind: "redirect", to: "/perfil/katawmgil" });
});

test("registrarse abre /ingresar en el formulario de crear cuenta", () => {
  assert.equal(SIGN_UP_PATH, "/ingresar?modo=registro");
  assert.equal(signsUp("registro"), true);
  for (const value of [undefined, null, "", "ingreso", "Registro"]) assert.equal(signsUp(value), false, String(value));
});
