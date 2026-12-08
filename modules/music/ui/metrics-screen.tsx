"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState, PageHeader, useSite } from "@/platform/panel";
import { demoBySong, mostSaved, rankings, reportRanges, share, unheard, type MetricsReport, type Ranked, type ReportRange } from "../domain/metrics";
import { Button, Card, Choice, Notice } from "./controls";
import { DailyPlays, number, percent, RankTable, Stat, type Column } from "./metrics-parts";
import { useMusic } from "./use-music";

const heardColumns: Column<Ranked>[] = [
  { label: "Escuchas", value: row => number(row.plays) },
  { label: "Personas", value: row => number(row.listeners) },
];

/**
 * The panel's metrics of a music site for the last 7, 30 or 90 days: plays and listeners, the most heard songs, albums and categories, the most
 * saved, the songs nobody heard, and how the 20-second demo turns into accounts.
 */
export function MetricsScreen() {
  const site = useSite();
  const { catalog, error: catalogError, load: loadCatalog } = useMusic(site.id);
  const [days, setDays] = useState<ReportRange>(30);
  const [report, setReport] = useState<MetricsReport | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/sites/${site.id}/music/metrics?days=${days}`, { cache: "no-store" });
      const body = await response.json().catch(() => null) as { report?: MetricsReport; error?: string } | null;
      if (!response.ok || !body?.report) throw new Error(body?.error ?? "No se pudieron leer las métricas.");
      setReport(body.report);
      setError("");
    } catch (failure) { setError((failure as Error).message); }
  }, [site.id, days]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const views = useMemo(() => report && catalog ? {
    ranked: rankings(report, catalog),
    saved: mostSaved(report, catalog).map(row => ({ ...row, detail: "" })),
    silent: unheard(report, catalog),
    demo: demoBySong(report, catalog).map(row => ({ ...row, detail: "" })),
    allTime: new Map(report.tracks.map(row => [row.id, row.allTime])),
  } : null, [report, catalog]);

  const failure = error || catalogError;
  const period = `los últimos ${report?.days ?? days} días`;
  return <>
    <PageHeader title="Métricas" description="Qué se escucha, quién vuelve y cuánta gente se registra después de la demo. Una escucha cuenta a los 30 segundos." />
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Período">
      {reportRanges.map(range => <Choice key={range} pressed={days === range} onClick={() => setDays(range)}>Últimos {range} días</Choice>)}
    </div>
    {failure && <div className="mb-3 grid justify-items-start gap-2"><Notice>{failure}</Notice><Button onClick={() => { void load(); void loadCatalog(); }}>Reintentar</Button></div>}
    {!views && !failure && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {report && views && <div className="grid gap-6">
      <section className="grid gap-4" aria-labelledby="music-listening">
        <h2 id="music-listening" className="m-0 text-lg font-semibold text-ink">Escuchas</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Escuchas" value={number(report.totals.plays)} hint={`En ${period}.`} />
          <Stat label="Personas" value={number(report.totals.listeners)} hint="Distintas. Sin cuenta, cada conexión cuenta como una." />
          <Stat label="Con cuenta" value={number(report.totals.accounts)} hint="Cuentas que escucharon al menos una canción entera o más de 30 segundos." />
          <Stat label="Favoritas nuevas" value={number(report.totals.newFavorites)} hint={`${number(report.totals.favorites)} guardadas en total.`} />
        </div>
        <DailyPlays report={report} />
        <RankTable title="Canciones más escuchadas" hint={`«Personas»: cuántas distintas la escucharon. «Siempre»: escuchas desde el principio.`}
          rows={views.ranked.tracks} columns={[...heardColumns, { label: "Siempre", value: row => number(views.allTime.get(row.id) ?? 0) }]}
          empty={{ title: "Todavía sin escuchas", text: "Aparecen cuando alguien escucha una canción más de 30 segundos." }} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <RankTable title="Categorías" hint="Una canción en dos categorías suma en las dos." rows={views.ranked.categories} columns={heardColumns}
            empty={{ title: "Todavía sin escuchas", text: "Aparecen cuando se escucha una canción que tiene categoría." }} />
          <RankTable title="Álbumes" rows={views.ranked.albums} columns={heardColumns}
            empty={{ title: "Todavía sin escuchas", text: "Aparecen cuando se escucha una canción." }} />
          <RankTable title="Las más guardadas" hint="Favoritas de hoy, de todos los tiempos." rows={views.saved}
            columns={[{ label: "Favoritas", value: row => number(row.favorites) }]}
            empty={{ title: "Sin favoritas todavía", text: "Aparecen cuando alguien con cuenta toca el corazón de una canción." }} />
          <Card className="grid content-start gap-3" label="Sin escuchas">
            <div className="grid gap-0.5">
              <h3 className="m-0 text-base font-semibold text-ink">Sin escuchas en {period}</h3>
              <p className="m-0 text-sm text-muted">Publicadas que nadie escuchó: puede que la gente no las encuentre.</p>
            </div>
            {views.silent.length === 0
              ? <EmptyState title="Todas se escucharon" text="Cada canción publicada tuvo al menos una escucha en el período." />
              : <ul className="m-0 grid gap-1 pl-5 text-ink">{views.silent.slice(0, 30).map(track => <li key={track.id}>{track.title}</li>)}</ul>}
            {views.silent.length > 30 && <p className="m-0 text-sm text-muted">Y {views.silent.length - 30} más.</p>}
          </Card>
        </div>
      </section>

      <section className="grid gap-4" aria-labelledby="music-demo">
        <div className="grid gap-0.5">
          <h2 id="music-demo" className="m-0 text-lg font-semibold text-ink">Demo sin cuenta</h2>
          <p className="m-0 text-muted">Sin cuenta se escuchan 20 segundos y después aparece la invitación a registrarse. Cada persona cuenta una vez por canción y por día.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Demos" value={number(report.demo.demos)} hint="Personas sin cuenta que empezaron una canción." />
          <Stat label="Llegaron al final" value={number(report.demo.invites)} hint={`${percent(share(report.demo.invites, report.demo.demos))} de las demos: vieron la invitación.`} />
          <Stat label="Cuentas nuevas" value={number(report.demo.signups)} hint="Se registraron desde la invitación." />
          <Stat label="Ingresaron" value={number(report.demo.signins)} hint={`Ya tenían cuenta. En total, ${percent(share(report.demo.signups + report.demo.signins, report.demo.demos))} de las demos terminó con una cuenta.`} />
        </div>
        <RankTable title="La demo, canción por canción" hint="Qué canciones hacen que la gente quiera seguir escuchando." rows={views.demo}
          columns={[
            { label: "Demos", value: row => number(row.demos) },
            { label: "Al final", value: row => number(row.invites) },
            { label: "Con cuenta", value: row => number(row.accounts) },
            { label: "Conversión", value: row => percent(row.rate) },
          ]}
          empty={{ title: "Todavía sin demos", text: "Aparecen cuando alguien sin cuenta empieza a escuchar una canción." }} />
      </section>
    </div>}
  </>;
}
