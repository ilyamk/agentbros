import { useEffect, useState } from "react";
import type { StudioPage } from "@contract";
import { useI18n } from "@/i18n";
import { useConsole, useConsoleStore } from "@/store/context";
import { projectHref } from "@/lib/router";
import { DecisionCard } from "@/components/decision-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MediaSlot } from "@/media";
import { JobsTable } from "@/panels/generic/money";

type Scope = "attention" | "materials" | "operations";

export function Catalogue({
  scope,
  project,
  revision,
  target,
}: {
  scope: Scope;
  project?: string;
  revision?: number;
  target?: string;
}) {
  const { d } = useI18n();
  const { client } = useConsoleStore();
  const home = useConsole((s) => s.home.data);
  const [search, setSearch] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const cursor = history.at(-1);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState<StudioPage>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const title = scope === "attention" ? d.home.waiting : scope === "operations" ? d.money.jobs : d.studio.materials;
  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    setLoading(true);
    const timer = setTimeout(
      () => {
        if (!client.catalogue) {
          setFailed(true);
          setLoading(false);
          return;
        }
        void client
          .catalogue(scope, scope === "attention" ? undefined : project, target ?? search, cursor, abort.signal)
          .then((result) => {
            if (abort.signal.aborted) return;
            setPage((previous) => (previous?.reset && !cursor ? { ...result, reset: true } : result));
            setLoading(false);
            if (result.reset) setHistory([]);
          })
          .catch(() => {
            if (!abort.signal.aborted) {
              setFailed(true);
              setLoading(false);
            }
          });
      },
      search ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [client, scope, project, target, search, cursor, retry, revision, home]);
  const name = (id: string) => home?.projects.find((p) => p.id === id)?.title ?? id;
  const items =
    page?.items.filter(
      (row) => !target || (row.kind === "decision" && row.decision.id === target && row.project === project),
    ) ?? [];
  const Heading = project ? "h2" : "h1";
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-busy={loading}>
      {!target ? (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <Heading className={project ? "text-lg font-semibold" : "text-3xl font-bold"}>
              {title} {page ? <span className="text-muted-foreground tabular-nums">{page.total}</span> : null}
            </Heading>
            <Input
              className="max-w-md"
              type="search"
              maxLength={256}
              value={search}
              placeholder={d.studio.search}
              aria-label={d.studio.search}
              onChange={(e) => {
                setSearch(e.target.value);
                setHistory([]);
                setPage(undefined);
              }}
            />
          </header>
          {scope === "materials" ? (
            <p className="text-sm text-muted-foreground">
              {d.studio.reuse} · <code>pnpm asset:import --help</code>
            </p>
          ) : null}
        </>
      ) : null}
      {failed ? (
        <p role="alert">
          {d.studio.stale} <Button onClick={() => setRetry((n) => n + 1)}>{d.app.retry}</Button>
        </p>
      ) : null}
      {page?.incomplete.length ? (
        <p role="status" className="text-status-waiting">
          {d.studio.partial} {page.incomplete.map(name).join(", ")}
        </p>
      ) : null}
      {page?.reset ? <p role="status">{d.studio.reset}</p> : null}
      {loading ? <p role="status">{d.app.loading}</p> : null}
      {!loading && !failed && !items.length ? <p role="status">{target ? d.studio.expired : d.studio.empty}</p> : null}
      {scope === "operations" && items.length ? (
        <JobsTable jobs={items.flatMap((row) => (row.kind === "operation" ? [row.job] : []))} />
      ) : null}
      <div className={scope === "materials" ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-4"}>
        {items.map((row) => {
          if (row.kind === "operation") return null;
          if (row.kind === "review")
            return (
              <a
                key={row.project}
                className="rounded-xl border bg-card p-4 hover:border-primary"
                href={projectHref(row.project) + "/step/" + encodeURIComponent(row.step)}
              >
                <span className="text-status-waiting">{d.studio.manual}</span> · {name(row.project)} · {row.title}
              </a>
            );
          if (row.kind === "decision")
            return (
              <fieldset className="min-w-0" disabled={loading || failed} key={row.project + ":" + row.decision.id}>
                <DecisionCard className="studio-review" decision={row.decision} />
              </fieldset>
            );
          const { item } = row;
          return (
            <article
              key={row.project + ":" + item.id}
              className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3"
            >
              <MediaSlot
                project={row.project}
                media={item.media}
                variant={item.media.kind === "audio" ? "inline" : "thumb"}
              />
              <div className="min-w-0 text-sm">
                <h3 className="break-words font-semibold">{item.media.label ?? item.media.path}</h3>
                <p className="text-xs break-all text-muted-foreground">
                  {[d.mediaTab.album[item.album], item.tool, item.generation, item.media.path, ...(item.aliases ?? [])]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <a
                href={projectHref(row.project, "media")}
                className="mt-auto text-sm font-medium text-link hover:underline"
              >
                {d.studio.source} · {name(row.project)}
              </a>
            </article>
          );
        })}
      </div>
      {!target && (cursor || page?.next) ? (
        <div className="flex gap-2">
          <Button variant="outline" disabled={!cursor || loading} onClick={() => setHistory((h) => h.slice(0, -1))}>
            {d.studio.previous}
          </Button>
          <Button
            variant="outline"
            disabled={!page?.next || loading}
            onClick={() => {
              if (page?.next) setHistory((h) => [...h, page.next!]);
            }}
          >
            {d.studio.next}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
