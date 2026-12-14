/**
 * Read routes of the motion library (RFC 0004 WP15, US21), behind the console's session rules (already checked):
 *
 * - `GET /api/library` — the trimmed catalogue ({@link LibraryResponseSchema}); 404 `LIBRARY_NOT_FOUND` without one.
 * - `GET|HEAD /library/preview/<block id>` — the block's preview still (an `<img>`: the cookie authenticates it),
 *   resolved only through the catalogue entry, confined to `docs/library/previews/`; a symlink anywhere on the path
 *   (the folder or any parent below the real-pathed library root, or the file itself) is refused.
 * - `GET|HEAD /library/motion/<block id>/<format>/<clip-or-poster>` reads a verified local format's preview media.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { badRequest, notFound, sendJson } from "../../local-server/errors";
import path from "node:path";
import { FormatSchema } from "../../../types/console";
import { assertRealDirectory, openRegularFile } from "../../local-server/paths";
import { serveOpenFile } from "../../local-server/range";
import { LIBRARY_BLOCK_ID, type LibraryReader } from "../library";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
};

/** Whether a path is a library route (the cookie is accepted on `/library/…`, like media). */
export const isLibraryPath = (segments: readonly string[]) =>
  (segments[0] === "api" && segments[1] === "library") || segments[0] === "library";

export function handleLibrary(
  req: IncomingMessage,
  res: ServerResponse,
  segments: readonly string[],
  query: URLSearchParams,
  library: LibraryReader,
): boolean {
  const method = req.method ?? "GET";
  if (segments[0] === "api" && segments[1] === "library" && segments.length === 2 && method === "GET") {
    if (query.size) throw badRequest("The library takes no query");
    const catalogue = library.read();
    if (!catalogue)
      throw notFound("The motion library catalogue is missing (pnpm library:catalogue).", "LIBRARY_NOT_FOUND");
    sendJson(res, 200, catalogue.response);
    return true;
  }
  if (segments[0] !== "library" || (method !== "GET" && method !== "HEAD")) return false;
  const kind = segments[1];
  if (!(kind === "preview" && segments.length === 3) && !(kind === "motion" && segments.length === 5)) return false;
  if (query.size) throw badRequest("A preview takes no query");
  const id = segments[2] ?? "";
  if (!LIBRARY_BLOCK_ID.test(id)) throw badRequest("Invalid block id");
  const catalogue = library.read();
  let file: string | undefined;
  if (kind === "motion") {
    const format = FormatSchema.safeParse(segments[3]);
    const part = segments[4];
    if (!format.success || (part !== "clip" && part !== "poster")) throw badRequest("Invalid motion preview variant");
    file = catalogue?.motion.get(id)?.get(format.data)?.[part];
  } else file = catalogue?.previews.get(id);
  if (!file) throw notFound(`No preview for ${id}`, "FILE_NOT_FOUND");
  // Every directory component is real (realpath equals the path), and O_NOFOLLOW refuses a symlinked file.
  assertRealDirectory(path.dirname(file), "Previews folder");
  const opened = openRegularFile(file);
  const extension = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  serveOpenFile(req, res, {
    fd: opened.fd,
    size: opened.size,
    contentType: TYPES[extension] ?? "application/octet-stream",
  });
  return true;
}
