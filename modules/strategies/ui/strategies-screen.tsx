"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState, PageHeader, Paged, SearchBox, SideSheet, usePanel, useSite } from "@/platform/panel";
import { offerUndo } from "@/shared/ui/undo";
import { blankStrategy, cleanStrategyList, psalmOf, severityInfo, solutionsOf, sortStrategies, type Strategy, type StrategyList, type StrategySort, type StrategySortKey } from "../domain/strategy";
import { Button, Notice } from "./controls";
import { StrategyForm } from "./strategy-form";
import { StrategyTable } from "./strategy-table";
import { request, useStrategies } from "./use-strategies";

const overwriteWarning = "Atención: otra persona había guardado cambios mientras editabas y se reemplazaron por los tuyos.";

const searchText =(text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** The panel section of a strategy site: a sortable table, a search, and each strategy's form in the side sheet. */
export function StrategiesScreen() {
  const site = useSite();
  const { flushRef } = usePanel();
  const { url, list, setList, solutions, votes, error, load } = useStrategies(site.id);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<StrategySort>({ key: "name", ascending: true });
  const [editing, setEditing] = useState<{ strategy: Strategy; isNew: boolean } | null>(null);

  /**
   * Saves the whole list. The last save wins: if somebody saved after this screen read the list, their changes are replaced and the notice says so.
   * Deshacer saves back the list this screen had before.
   */
  const save = async (next: StrategyList, message: string) => {
    const previous = list;
    const put = async (body: StrategyList) => {
      const data = await request<{ overwrote?: boolean }>(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { stored: cleanStrategyList(data), overwrote: data.overwrote === true };
    };
    const { stored, overwrote } = await put(next);
    setList(stored);
    const said = overwrote ? `${message} ${overwriteWarning}` : message;
    if (previous) offerUndo(said, async () => {
      const undone = await put({ ...previous, revision: stored.revision });
      setList(undone.stored);
      return undone.overwrote ? `Se deshizo el cambio. ${overwriteWarning}` : undefined;
    });
  };

  const voicesOf = (strategy: Strategy) => solutionsOf(strategy, solutions?.solutions ?? []);
  const firstPsalm = (strategy: Strategy) => psalmOf(voicesOf(strategy)[0] ?? null);
  // A header pressed again reverses its order; a new one starts ascending.
  const changeSort = (key: StrategySortKey) => setSort(current => ({ key, ascending: current.key === key ? !current.ascending : true }));
  const query = searchText(filter.trim());
  // The search also finds the psalms: "salmo 26" or the voice's name.
  const searchable = (s: Strategy) => searchText([s.name, s.description, severityInfo[s.severity].label, ...voicesOf(s).flatMap(v => [v.name, `salmo ${psalmOf(v) ?? ""}`])].join(" "));
  const rows = sortStrategies((list?.strategies ?? []).filter(s => !query || searchable(s).includes(query)), sort, firstPsalm);
  const published = list?.strategies.filter(s => s.published).length ?? 0;
  return <>
    <PageHeader
      title="Estrategias"
      description={list ? `${list.strategies.length} en total, ${published} publicadas. Las que están en borrador no se ven en el sitio.` : undefined}
      actions={list && <Button variant="primary" onClick={() => setEditing({ strategy: blankStrategy(crypto.randomUUID()), isNew: true })}><Plus size={18} aria-hidden="true" />Nueva estrategia</Button>}
    />
    {error && <div className="mb-3 grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
    {list && !solutions && <div className="mb-3"><Notice tone="warn">No pudimos leer las voces sagradas para elegir la solución. Podés editar igual; para publicar, recargá más tarde.</Notice></div>}
    {!list && !error && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {list && (list.strategies.length === 0
      ? <EmptyState title="Todavía no hay estrategias" text="Creá la primera con el botón Nueva estrategia." />
      : <section className="grid gap-3" aria-label="Lista de estrategias">
        <SearchBox value={filter} onChange={setFilter} label="Buscar por nombre, descripción, dificultad o salmo" />
        {rows.length === 0 && <EmptyState title="No encontramos esa estrategia" text="Probá con otra palabra." />}
        {rows.length > 0 && <Paged rows={rows} resetKey={`${filter}|${sort.key}|${sort.ascending}`}>{shown =>
          <StrategyTable rows={shown} sort={sort} onSort={changeSort} solutionsOf={voicesOf} votes={votes} selected={editing?.strategy.id} onOpen={strategy => setEditing({ strategy, isNew: false })} />}</Paged>}
      </section>)}
    {/* The same side sheet as the other lists. A click outside or Escape asks the open form first (save, discard or keep editing). */}
    <SideSheet onClose={() => void flushRef.current().then(ok => { if (ok) setEditing(null); })}>
      {list && editing && <StrategyForm key={editing.strategy.id} siteId={site.id} list={list} strategy={editing.strategy} isNew={editing.isNew} solutions={solutions} save={save} onDone={() => setEditing(null)} />}
    </SideSheet>
  </>;
}
