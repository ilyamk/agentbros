#!/usr/bin/env tsx
/**
 * Cost reporter — aggregates the per-project cost ledger into a markdown
 * summary suitable for the user-facing pipeline `Done` panel.
 *
 * Reads:
 *   public/projects/{id}/pipeline/cost-ledger.jsonl
 *
 * Writes:
 *   public/projects/{id}/pipeline/cost-report.md
 *
 * Emits the canonical script JSON envelope on stdout. Total USD and per-stage
 * breakdown are surfaced in metadata so an orchestrator can budget-gate.
 *
 * Usage:
 *   pnpm tsx --env-file=.env scripts/cost-report.ts --project <id>
 */

import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  parseArgs,
  runScript,
  emitProgress,
  CliErrorObject,
  validateProjectId,
  assertPathWithin,
} from "../src/lib/cli/index.js";
import { ledgerOperationId, readLedgerRows, readMoney, type Money } from "../src/lib/console/view/money.js";
import { projectPaths } from "../src/lib/console/view/files.js";
import { type CostEntry, totalUsd } from "../src/lib/cli/cost-log.js";
import { pipelineDir } from "../src/lib/pipeline/paths.js";
import { OperationStore } from "../src/lib/jobs/store.js";

const SPECS = [
  {
    name: "project",
    short: "p",
    required: true as const,
    description: "Project ID under public/projects/",
  },
  {
    name: "json-only",
    type: "boolean" as const,
    default: false,
    description: "Skip writing cost-report.md; just emit the JSON envelope",
  },
] as const;

interface Aggregate {
  totalUsd: number | null;
  unknownEntries: number;
  knownSubtotalUsd: number;
  totalEntries: number;
  byStage: Record<string, number | null>;
  byService: Record<string, number | null>;
  byModel: Record<string, { units: number; usd: number | null; count: number }>;
}

function aggregate(entries: CostEntry[]): Aggregate {
  const out: Aggregate = {
    totalUsd: totalUsd(entries),
    totalEntries: entries.length,
    unknownEntries: entries.filter((e) => (e.actualUsd ?? e.estimatedUsd) == null).length,
    knownSubtotalUsd: entries.reduce((sum, e) => sum + (e.actualUsd ?? e.estimatedUsd ?? 0), 0),
    byStage: Object.create(null),
    byService: Object.create(null),
    byModel: Object.create(null),
  };
  for (const e of entries) {
    const cost = e.actualUsd ?? e.estimatedUsd;
    const stage = e.stage ?? "unknown";
    const model = e.model ?? "unknown";
    const service = e.service ?? "unknown";
    out.byStage[stage] = cost == null || out.byStage[stage] === null ? null : (out.byStage[stage] ?? 0) + cost;
    out.byService[service] =
      cost == null || out.byService[service] === null ? null : (out.byService[service] ?? 0) + cost;
    if (!out.byModel[model]) {
      out.byModel[model] = { units: 0, usd: 0, count: 0 };
    }
    out.byModel[model].units += Number.isFinite(e.units) ? e.units! : 0;
    out.byModel[model].usd = cost == null || out.byModel[model].usd === null ? null : out.byModel[model].usd! + cost;
    out.byModel[model].count += 1;
  }
  return out;
}

function fmtUsd(v: number | null | undefined): string {
  if (v == null) return "Unknown";
  return `$${v.toFixed(4).replace(/\.?0+$/, "")}`;
}

type Pending = (ReturnType<OperationStore["pendingReconciliation"]>[number] & { estimateInTotalUsd?: number })[];

/**
 * Pending jobs whose estimate the ledger already holds (Higgsfield writes an estimate row at its result, actual null):
 * that amount is inside `totalUsd` as an estimate, so it is not added again as reserved-outside-the-total (2026-12-10).
 */
function markLedgerEstimates(pending: ReturnType<OperationStore["pendingReconciliation"]>, raw: CostEntry[]): Pending {
  return pending.map((job) => {
    const estimate = raw
      .filter(
        (row) => ledgerOperationId(row) === job.operationId && row.actualUsd == null && (row.estimatedUsd ?? 0) > 0,
      )
      .reduce((sum, row) => sum + (row.estimatedUsd ?? 0), 0);
    return estimate > 0 ? { ...job, estimateInTotalUsd: estimate } : job;
  });
}

function buildMarkdown(
  projectId: string,
  agg: Aggregate,
  raw: CostEntry[],
  pending: Pending | null,
  money: Money,
): string {
  const lines: string[] = [];
  lines.push(`# Cost report — ${projectId}\n`);
  lines.push(
    "**Confirmed** " +
      fmtUsd(money.spentUsd) +
      " · **Reserved** " +
      fmtUsd(pending ? money.reservedUsd : null) +
      " · **Standalone estimates** " +
      fmtUsd(money.estimatedUsd ?? 0) +
      " · **Unknown prices** " +
      money.unknownPriced +
      "\n",
  );
  if (money.incomplete) lines.push("Some records could not be read. Totals may be incomplete.\n");
  lines.push("## Ledger only\n");
  lines.push(`**Combined recorded actual/estimated total:** ${fmtUsd(agg.totalUsd)}  `);
  lines.push(`**Known subtotal:** ${fmtUsd(agg.knownSubtotalUsd)}; **Unpriced entries:** ${agg.unknownEntries}  `);
  lines.push(`**Ledger entries:** ${agg.totalEntries}\n`);

  // Durable paid jobs (fal and others) write no ledger rows: a submitted job without a receipt is reserved, not spent.
  if (!pending)
    lines.push("The pending operation list could not be read. Check the operation store before reconciling.\n");
  if (pending?.length) {
    const outside = pending.filter((job) => job.estimateInTotalUsd === undefined);
    lines.push("## Reserved, awaiting a billing receipt\n");
    lines.push(
      `${fmtUsd(outside.reduce((sum, job) => sum + job.reservedUsd, 0))} reserved and unreconciled; not counted in the total above.${outside.length < pending.length ? " Jobs marked _estimate in total_ are counted above at their estimate, not their invoice." : ""} Reconcile each with the provider's receipt:\n`,
    );
    for (const job of pending)
      lines.push(
        `- \`${job.operationId}\` (\`${job.endpoint}\`): ${fmtUsd(job.reservedUsd)} reserved${job.estimateInTotalUsd !== undefined ? ` (_estimate in total_: ${fmtUsd(job.estimateInTotalUsd)})` : ""}. \`pnpm budget --project ${projectId} --operation-id ${job.operationId} --receipt <receipt.json>\``,
      );
    lines.push("");
  }

  if (agg.totalEntries === 0) {
    lines.push(
      money.incomplete
        ? "_No readable ledger rows._\n"
        : pending?.length
          ? "_No cost-ledger rows; see the reserved jobs above._\n"
          : "_No cost-ledger rows recorded for this project._\n",
    );
    return lines.join("\n");
  }

  lines.push("## By stage\n");
  lines.push("| Stage | Actual/estimated |");
  lines.push("|---|---|");
  for (const [stage, usd] of Object.entries(agg.byStage).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1))) {
    lines.push(`| ${stage} | ${fmtUsd(usd)} |`);
  }
  lines.push("");

  lines.push("## By service\n");
  lines.push("| Service | Actual/estimated |");
  lines.push("|---|---|");
  for (const [svc, usd] of Object.entries(agg.byService).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1))) {
    lines.push(`| ${svc} | ${fmtUsd(usd)} |`);
  }
  lines.push("");

  lines.push("## By model\n");
  lines.push("| Model | Calls | Units | Actual/estimated |");
  lines.push("|---|---|---|---|");
  const sortedModels = Object.entries(agg.byModel).sort((a, b) => (b[1].usd ?? -1) - (a[1].usd ?? -1));
  for (const [model, data] of sortedModels) {
    lines.push(`| \`${model}\` | ${data.count} | ${data.units.toFixed(1)} | ${fmtUsd(data.usd)} |`);
  }
  lines.push("");

  lines.push("## Detailed ledger (most recent first)\n");
  lines.push("| Time | Stage | Service / model | Asset | Units | Estimated | Actual |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const e of [...raw].reverse()) {
    const t = e.ts.split("T")[1]?.split(".")[0] ?? e.ts;
    lines.push(
      `| ${t} | ${e.stage ?? "-"} | ${e.service ?? "unknown"} / \`${e.model ?? "unknown"}\` | ${e.assetId ?? "-"} | ${e.units ?? "-"}${e.unitName ?? ""} | ${fmtUsd(e.estimatedUsd)} | ${e.actualUsd != null ? fmtUsd(e.actualUsd) : "-"} |`,
    );
  }
  lines.push("");

  lines.push("---");
  lines.push("");
  lines.push(
    "_Estimates use list-price heuristics from `src/lib/pricing.ts`. Actual provider invoices may differ — fal.ai endpoints flagged `disclosed: false` are best-effort estimates only._",
  );
  return lines.join("\n");
}

runScript(async () => {
  const args = parseArgs(SPECS);
  const projectId = args.project as string;
  const jsonOnly = args["json-only"] as boolean;

  validateProjectId(projectId);
  const dir = pipelineDir(projectId);
  assertPathWithin(path.resolve("public/projects"), path.resolve(dir));
  if (!existsSync(dir)) {
    throw new CliErrorObject({
      code: "PROJECT_NOT_FOUND",
      message: `Pipeline dir not found: ${dir}`,
    });
  }

  emitProgress(`Reading ledger for ${projectId}…`);
  const paths = projectPaths(process.cwd(), projectId);
  const warnings: string[] = [];
  const entries = readLedgerRows(paths, warnings);
  const agg = aggregate(entries);
  if (warnings.length) agg.totalUsd = null;
  const { money, advisories } = readMoney(paths, { summary: true, ledgerRows: entries });
  warnings.push(...advisories);
  let pending: Pending | null = null;
  try {
    pending = markLedgerEstimates(new OperationStore(projectId).pendingReconciliation(), entries);
  } catch {
    warnings.push("Pending operations could not be read.");
  }
  if (warnings.length) money.incomplete = true;
  const reservedMicros = pending
    ?.filter((job) => job.estimateInTotalUsd === undefined)
    .reduce((sum, job) => sum + Math.round(job.reservedUsd * 1_000_000), 0);

  let outPath: string | undefined;
  if (!jsonOnly) {
    outPath = path.join(dir, "cost-report.md");
    writeFileSync(outPath, buildMarkdown(projectId, agg, entries, pending, money), { encoding: "utf-8" });
    emitProgress(`Wrote ${outPath}`);
  }

  return {
    outputs: outPath ? [outPath] : [],
    metadata: {
      projectId,
      confirmedUsd: money.spentUsd,
      standaloneEstimatedUsd: money.estimatedUsd ?? 0,
      reservedUsd: pending ? money.reservedUsd : null,
      unknownPriced: money.unknownPriced,
      incomplete: money.incomplete ?? false,
      ...(warnings.length ? { warnings } : {}),
      totalUsd: agg.totalUsd,
      totalEntries: agg.totalEntries,
      unknownEntries: agg.unknownEntries,
      knownSubtotalUsd: agg.knownSubtotalUsd,
      byStage: agg.byStage,
      byService: agg.byService,
      byModel: agg.byModel,
      // Durable jobs with a paid attempt and no receipt or release. `reservedUnreconciledUsd` sums those outside
      // totalUsd; one with `estimateInTotalUsd` is already inside totalUsd at its estimate.
      pendingReconciliation: pending,
      reservedUnreconciledUsd: reservedMicros === undefined ? null : reservedMicros / 1_000_000,
    },
  };
});
