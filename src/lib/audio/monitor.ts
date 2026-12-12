import { existsSync } from "node:fs";
import path from "node:path";
import { assertPathWithin } from "../cli";
import { AudioMasterSchema } from "../../types/audio-master";
import { readLocalJson } from "./local-input";

export const monitorPath = (id: string) => "public/projects/" + id + "/music/monitor.wav.json";

/** Studio and next use the same project-bound mix. Render planning rechecks the media and effective inputs. */
export function monitorMaster(root: string, id: string) {
  const relative = monitorPath(id);
  const file = path.resolve(root, relative);
  if (!existsSync(file)) return undefined;
  assertPathWithin(path.resolve(root, "public/projects", id), file);
  const master = AudioMasterSchema.parse(readLocalJson(file));
  if (master.projectInputs?.projectId !== id || master.source !== "projects/" + id + "/music/monitor.wav")
    throw new Error("Rebuild the monitor with audio:mix --project " + id + " using this project's timeline.");
  return relative;
}
