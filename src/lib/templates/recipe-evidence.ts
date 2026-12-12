import path from "node:path";
import { z } from "zod";
import type { ProjectConfig } from "../../types/video";
import { hashFile } from "../assets/registry";
import { CliErrorObject } from "../cli";
import type { ChapterInspectionInputs } from "../longform/inspection-inputs";
import { readWorkflowEvidence, workflowEvidenceExists } from "../workflows/local-evidence";
import { RecipeBindingSchema, type RecipeBinding } from "./editorial";

const receiptSchema = z.object({
  editorial: z.object({ bindings: z.array(RecipeBindingSchema) }).optional(),
  placeholders: z.array(z.string()).optional(),
});

const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;

export const externalRecipeSource = (source: string) => /^[a-z][a-z0-9+.-]*:|^\/\//iu.test(source);

/** Validate editorial locks against the actual render sources. Reads are captured when inspecting a cached render. */
export function verifyRecipeEvidence(
  project: ProjectConfig,
  projectDir: string,
  rootDir: string,
  validatePublicAsset: (source: string, rootDir: string) => void,
  inspection?: ChapterInspectionInputs,
): RecipeBinding[] | undefined {
  const receipt = path.join(projectDir, "pipeline", "recipe.json");
  if (!workflowEvidenceExists(receipt)) {
    inspection?.absent(receipt, projectDir);
    return undefined;
  }
  let recorded: z.infer<typeof receiptSchema>;
  try {
    const input = inspection
      ? inspection.read(receipt, projectDir, MAX_RECEIPT_BYTES)
      : readWorkflowEvidence(receipt, projectDir, MAX_RECEIPT_BYTES);
    recorded = receiptSchema.parse(JSON.parse(input.text));
  } catch {
    throw new CliErrorObject({ code: "VALIDATION", message: "Invalid project recipe receipt." });
  }
  if (!recorded.editorial) return undefined;

  const scenes = new Map(project.scenes.map((scene) => [scene.id, scene]));
  for (const { beat, evidence, source, sourceSha256 } of recorded.editorial.bindings) {
    if (!evidence) continue;
    const changed = () =>
      new CliErrorObject({
        code: "VALIDATION",
        message: `Locked evidence changed on ${beat}. Review a new evidence revision.`,
      });
    if (!source || !sourceSha256 || externalRecipeSource(source) || scenes.get(beat)?.imageUrl !== source)
      throw changed();
    validatePublicAsset(source, rootDir);
    const file = path.resolve(rootDir, "public", source);
    if ((inspection ? inspection.hash(file, rootDir) : hashFile(file)) !== sourceSha256) throw changed();
  }

  return recorded.editorial.bindings.map((binding) => {
    if (binding.source !== undefined) return binding;
    // Original receipts listed generated paths once for the draft rather than on the individual bindings.
    const draftPath = `projects/${path.basename(projectDir)}/assets/animatic/${binding.beat}.svg`;
    const placeholder =
      (binding.placeholder === undefined || binding.placeholder === draftPath) &&
      recorded.placeholders?.includes(draftPath)
        ? draftPath
        : undefined;
    return { ...binding, placeholder };
  });
}
