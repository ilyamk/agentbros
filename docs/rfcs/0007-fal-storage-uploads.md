# RFC 0007: Upload large local references to fal storage

Status: implemented (2026-12-11): storage uploads landed in #111, the `rest.fal.ai` allow-list entry in #113; the dry-run report and docs land with this RFC.
Date: 2026-12-11
Owner: the maintainer (`@ilyamk`)
Builds on: [harness assets](../harness-assets.md), [src/lib jobs](../../src/lib/AGENTS.md)

## Summary

fal requests carry every local reference inline, as a base64 data URI in the request body. A request whose local files pass the 32 MiB inline limit in `src/lib/assets/provider-references.ts` is refused before any reservation. Near that limit the JSON body itself becomes the problem: base64 grows it by a third, and the fixed 30 s submit timeout does not cover a slow uplink.

This RFC sends large local references through fal's own storage instead. The bytes go up once, the request carries the returned `fal.media` URL, and the paid identity of the job does not change.

## 1. Evidence

A bespoke film needed its 30-second, 720p picture upscaled to 4K (`fal-ai/bytedance-upscaler/upscale/video`). The picture was a 28 MiB H.264 file after re-encoding; the first render, at 38.85 MiB, was refused with `Local references total 38.85 MiB, over the 32 MiB inline limit`. Video-to-video, upscale and long reference clips all hit this limit at ordinary lengths. With this change the 28 MiB file went up through storage and the job published.

## 2. Design

- **When to upload.** A reference over 10 MiB is uploaded. If the inline body still passes 10 MiB, references are uploaded largest first until it does not. `AGENTBROS_FAL_INLINE_MAX_BYTES` overrides the 10 MiB limit (a positive integer number of bytes). Small requests are unchanged.
- **How.** As fal's official client does: a POST to fal's storage initiate endpoint on `rest.fal.ai` (`storage_type=fal-cdn-v3`) with the fal key returns `{upload_url, file_url}`; the bytes are PUT to the signed `upload_url` without the key. The submit body carries `file_url`.
- **Identity stays inline.** The operation ID, quote and input hash are computed on the pre-upload input (content-addressed data URIs). Only the frozen submit body carries uploaded URLs.
- **Resume never re-uploads.** Each upload is persisted in the job's `uploads`, keyed by content sha256, before the body is frozen. A resumed job reuses the same `file_url` and cannot change its paid identity.
- **Checks before reservation.** The inline-limit override parses, and nothing marked for upload is over fal's 90 MiB single-part limit; both are checked before any budget reservation. Undecodable data URIs stay inline.
- **Timeouts.** The submit timeout grows with the body size; the PUT has its own size-scaled timeout (minimum 256 KiB/s, capped at 30 minutes).
- **Errors.** Thrown upload errors map to `TIMEOUT` or `NETWORK` with no signed URL in the message.
- **Dry run.** `generate:model --dry-run` reports the upload and inline split offline under `metadata.referenceTransport`.

## 3. Alternatives

- **Raise the inline limit.** Rejected: base64 bodies of 50–100 MB are slow, fragile on retry and still bounded.
- **A third-party host or the user's bucket.** Rejected: it adds a credential and a dependency, and fal reads its own storage fastest.
- **Multipart upload for files over 90 MiB.** Deferred: no current workflow needs it; such files are refused before reservation with a clear message.

## 4. Compatibility, costs and risks

- **No contract change** to the CLI envelope or the job schema beyond the optional `uploads` record and `metadata.referenceTransport`. Requests under 10 MiB behave as before.
- **Protected path.** `contrib/url-allowlist.json` must list `rest.fal.ai`, the storage host. It is a separate one-line change, because the instruction scan reads the allow-list from the base branch.
- **Cost.** fal storage uploads are not billed separately; no budget change.
- **Risk.** fal can change the storage endpoint; the module names its source (the official client) and the date it was checked, and a failure is a refused job, not a wrong charge.

## 5. Definition of done and verification

- `tests/fal-storage-uploads.test.ts`: split planning, upload, resume reuse, error mapping, timeouts and the before-reservation checks.
- `pnpm check` passes.
- A live run: a 28 MiB video submitted through storage upload publishes.
- `rest.fal.ai` is on the URL allow-list on main, and the pull request's context-budget check passes.
