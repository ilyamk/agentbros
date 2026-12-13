# The official Suno MCP

Checked 2026-12 against Suno's own pages ([suno.com/mcp](https://suno.com/mcp), [help.suno.com, Suno MCP](https://help.suno.com/en/categories/2817153-suno-mcp)).

## What it is

- **Endpoint:** `https://api.suno.com/mcp`.
- **Sign-in:** the user's Suno account, with no API key.
- **Plans:** every Suno plan, including Free. Some assistant apps allow custom connectors only on their own paid plans.
- **Capabilities:** it creates songs in conversation, takes uploaded audio, remixes, covers and extends songs from the library, and makes visuals (paid plans).
- **Where songs go:** to the user's Suno library.
- **Cost:** it spends the credits of the user's current Suno plan, as the website does.
- **Not published by Suno:**
  - the tool names and their parameters;
  - choosing the model, an instrumental switch, or the style, lyrics and exclude fields;
  - the length, stems, WAV and download behaviour;
  - credits per song and rate limits.

## Setup (the user's, never yours)

Claude Code (from Suno's help centre):

```text
claude mcp add --transport http suno https://api.suno.com/mcp
```

Then `/mcp` in a session to sign in. Other assistants: add `https://api.suno.com/mcp` as a custom MCP connection. Suno does not document Codex; use Codex's own way to add a remote MCP server.

Do not run these for the user. A configuration change and a sign-in are theirs; tell them the command and wait.

## Using it

1. **Discover.** List the tools whose names start with the `suno` server's prefix and read each schema. Map the design's fields onto them (`fields.style`, `fields.exclude`, `fields.lyrics`, instrumental, the model if offered). If a field has no home, say so: for example, a schema with no exclude field means the exclusions must go into the style as positives.
2. **Ask before you spend.** Show the user the three fields, the number of takes and that each uses their Suno credits. Proceed on their explicit yes only. Record it with `pnpm memory --add` as a decision in their words. These credits sit outside `budget/`, so the yes is the only control.
3. **Generate one batch.** Do not retry a failed or ambiguous call on your own: the song may already be in their library. Ask the user to check the library first.
4. **Get the audio.** If the tools return a file or a URL, save it to `public/projects/<id>/music/` with the song ID in the name. If they do not, ask the user to download from their library. A download counts against their plan's monthly limit and decides the rights.
5. **Measure:** `audio:map` and `music:suno --action check`, as in the skill.

## Not supported

Third-party APIs and MCP servers that wrap Suno (SunoAPI.org, KIE, AceDataCloud, SunoBoard and others) are not Suno's. They need another credential and act outside Suno's terms. Do not use them, and do not suggest them.
