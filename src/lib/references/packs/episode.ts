/**
 * Whole-episode packs (RFC 0006 G4, 2026-12-10): every declared episode entity names an approved, pinned card
 * revision, and each requirement key it claims is one of that revision's references or voice samples, or was made
 * from one (provenance ancestry, e.g. a flattened or cropped derivative). The compiler checks the windows, markers
 * and speech; this check needs the project, so refs:pack prepare runs it before anything is written.
 */
import { CliErrorObject } from "../../cli";
import { resolveEntityReferences } from "../../entities/service";
import type { AssetRecord } from "../../../types/assets";
import type { ReferencePackSpec } from "../../../types/references";
import { assetAncestry } from "./media";

export function checkEpisodeEntities(
  projectId: string,
  spec: ReferencePackSpec,
  registry: AssetRecord[],
  rootDir = process.cwd(),
): void {
  if (!spec.episode) return;
  const byKey = new Map(spec.attachments.map((a) => [a.requirementKey, a]));
  for (const declared of spec.episode.entities) {
    const { kind, entityId, revision } = declared.entity;
    const who = `${kind} ${entityId}@${revision}`;
    let card;
    try {
      card = resolveEntityReferences(projectId, declared.entity, rootDir).card;
    } catch (error) {
      throw new CliErrorObject({
        code: "STAGE_INCOMPLETE",
        message: `Episode entity ${declared.key} pins ${who}, which is not an approved, unchanged card revision: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
    const owned = new Set([
      ...card.references.map((reference) => reference.assetId),
      ...(card.kind === "character" ? (card.voice?.sampleAssetIds ?? []) : []),
    ]);
    for (const key of declared.requirementKeys) {
      const attachment = byKey.get(key);
      if (!attachment) continue; // The compiler names a missing key.
      if (!assetAncestry(attachment.source.assetId, registry).some((asset) => owned.has(asset.id)))
        throw new CliErrorObject({
          code: "VALIDATION",
          message: `Attachment ${key} is declared as episode entity ${declared.key} but is not a reference of ${who} or derived from one; attach that revision's reference or declare the right entity.`,
          details: { requirementKey: key, entity: declared.key },
        });
    }
  }
}
