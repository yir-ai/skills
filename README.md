# Yir Agent Skills & MCP Plugins

Official [Agent Skills](https://agentskills.io) and multi-client MCP plugin manifests for [Yir](https://yir.ai/?utm_source=github&utm_medium=repo&utm_campaign=skills), the image, video, audio & 3D API router.

This repository packages two complementary ways to use Yir from coding agents and AI clients:

1. **Hosted MCP Server (`https://gateway.yir.ai/mcp`)** — Streamable HTTP with OAuth 2.1 (no manual API key needed). Best for interactive single-job generation, quoting before you pay, and inline previews inside your agent or chat client.
2. **Local Agent Skill (`skills/yir`)** — Zero-dependency Node.js CLI for budgeted, resumable batch jobs, saving outputs straight into your repo with `.json` sidecars, account analytics/settings, and migrating fal.ai calls.

## Install as a Plugin / MCP Server

All plugin manifests in this repository point to the same hosted Streamable HTTP endpoint: `https://gateway.yir.ai/mcp` (also listed in the official MCP Registry as `ai.yir/mcp`).

### Claude Code

Install the plugin (bundles both the hosted Yir MCP server and the `yir` skill; updates with `/plugin marketplace update yir-ai`):

```sh
/plugin marketplace add yir-ai/skills
/plugin install yir@yir-ai
```

Or add the remote MCP server directly with an API key:

```sh
claude mcp add --transport http yir https://gateway.yir.ai/mcp --header "Authorization: Bearer $YIR_API_KEY"
```

### Codex

Install as a plugin (bundles both the hosted Yir MCP server and the `yir` skill):

```sh
codex plugin marketplace add yir-ai/skills
codex plugin add yir@yir-ai
codex mcp login yir
```

Or add the remote MCP server directly with OAuth:

```sh
codex mcp add yir --url https://gateway.yir.ai/mcp
codex mcp login yir
```

### Orca

This repository includes a declarative `orca-plugin.json` manifest (no local code execution) and is listed in the [Orca Community Plugin Directory](https://orca.dev/plugins/yir-ai/skills).

Install and enable it from the CLI, then sign in via OAuth under **Settings → MCP Servers**:

```sh
orca plugin install yir-ai/skills
orca plugin enable yir-ai.yir
```

### Cursor

- One-click MCP install: [Add Yir to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=yir&config=eyJ1cmwiOiJodHRwczovL2dhdGV3YXkueWlyLmFpL21jcCJ9)
- Plugin manifest: `.cursor-plugin/plugin.json` + `mcp.json`

### VS Code

- One-click MCP install: [Add Yir to VS Code](vscode:mcp/install?%7B%22name%22%3A%22yir%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fgateway.yir.ai%2Fmcp%22%7D)

### Gemini CLI

Install the extension (`gemini-extension.json`, uses Streamable HTTP `httpUrl` + OAuth):

```sh
gemini extensions install https://github.com/yir-ai/skills
```

Then run `/mcp auth yir` inside a Gemini CLI session to sign in.

### Antigravity

Install the plugin (`.antigravity-plugin/plugin.json` + `mcp_config.json` + `skills/yir`):

```sh
agy plugin install https://github.com/yir-ai/skills
```

### ChatGPT, Claude.ai & Gemini Web

Web chat clients connect to `https://gateway.yir.ai/mcp` via OAuth without a GitHub manifest. See the step-by-step setup guide at [yir.ai/mcp-server](https://yir.ai/mcp-server?utm_source=github&utm_medium=repo&utm_campaign=skills).

---

## Local Agent Skill (`skills/yir`)

The `yir` skill lets coding agents such as Claude Code and Codex generate images, edit images from local files, and generate videos, audio (music, sound effects and speech) and 3D models through one Yir API key. It lists models and prices, quotes a request, submits the job, waits for the result and saves the files locally. For pages, decks and articles that need many assets, it runs a whole plan as one budgeted, resumable batch.

### Requirements

- Node.js 18 or later. The bundled script has no dependencies.
- A Yir API key. Create one in the Yir Console at [yir.ai](https://yir.ai/?utm_source=github&utm_medium=repo&utm_campaign=skills), then set it in the environment your agent runs in:

```sh
export YIR_API_KEY="..."
```

Jobs are billed to your Yir wallet. Top up in the Console.

For account analytics and settings, create a separate **Account Key** in Console → API Keys and set `YIR_ACCOUNT_API_KEY`. The bundled `skills/yir/scripts/account.mjs` uses only the public **Account API**, never the internal Admin API. Account Keys default to read-only; settings changes require a key with settings permission and an explicit `--write` flag. Gateway generation continues to use `YIR_API_KEY`.

### Install Skill Only

Claude Code, Codex and other agents, with the [skills](https://github.com/vercel-labs/skills) CLI (on Windows add `--copy`):

```sh
npx skills add yir-ai/skills -a claude-code -a codex
```

Or copy `skills/yir` into your agent's skills directory.

Claude Code (personal, or `.claude/skills/` inside a project):

```sh
git clone https://github.com/yir-ai/skills.git
cp -r skills/skills/yir ~/.claude/skills/yir
```

Codex (personal, or `.agents/skills/` inside a repository):

```sh
cp -r skills/skills/yir ~/.agents/skills/yir
```

Other agents that support `SKILL.md` skills work the same way: point them at the `skills/yir` folder.

### Use

Ask your agent in plain language, for example:

- "Generate a 16:9 hero image of a lighthouse at dusk with Yir."
- "Use Yir to turn ./logo.png into a watercolor version."
- "Make a 5-second video from ./first-frame.png."
- "Make a calm lo-fi instrumental for the demo video with Yir."
- "Check Yir job 2106985418292465664 and download the result."
- "Make the hero, three feature images and a 5-second demo clip for this landing page with Yir, under $2."
- "Move the fal calls in this project to Yir and show me what changes."

You can also run the script directly:

```sh
node skills/yir/scripts/yir.mjs models --type image
node skills/yir/scripts/yir.mjs model openai/gpt-image-2
node skills/yir/scripts/yir.mjs quote image -m openai/gpt-image-2 --prompt "a lighthouse at dusk"
node skills/yir/scripts/yir.mjs image -m openai/gpt-image-2 --prompt "a lighthouse at dusk" -p aspect_ratio=16:9
node skills/yir/scripts/yir.mjs video -m bytedance/seedance-2.0-mini --prompt "waves at night" -p duration=5
node skills/yir/scripts/yir.mjs audio -m minimax/music-2.6 --prompt "warm indie pop, female vocal" --lyrics-file ./lyrics.txt
node skills/yir/scripts/yir.mjs audio -m elevenlabs/sound-effects-v2 --prompt "heavy wooden door creaking open" --duration 4
node skills/yir/scripts/yir.mjs job <id> --wait --download
node skills/yir/scripts/yir.mjs batch plan.json --dry-run --out ./assets
node skills/yir/scripts/yir.mjs batch plan.json --max-total 2.00 --out ./assets
node skills/yir/scripts/from-fal.mjs bytedance/seedance-2.5/image-to-video --json '{"prompt":"a boat","image_url":"https://example.com/a.png","duration":"5"}' --quote
```

Results are saved to `./yir-output` by default (`--out` to change), each with a `.json` sidecar recording the prompt, parameters, channel, Job ID and charge. See [SKILL.md](skills/yir/SKILL.md) for the batch plan format and audio models (`audio` was called `music` before; the old name still works) (MiniMax Music 2.6 and 3, ElevenLabs music and sound effects, and Suno v6 / v6 Wild / v6 Mini, which have no official API and is accessed unofficially through third-party channels). Run `--help` for all options.

## Links

- MCP Server guide: [yir.ai/mcp-server](https://yir.ai/mcp-server?utm_source=github&utm_medium=repo&utm_campaign=skills)
- Documentation: [yir.ai/docs](https://yir.ai/docs?utm_source=github&utm_medium=repo&utm_campaign=skills)
- SDKs: [yir-ai/sdk](https://github.com/yir-ai/sdk)
- Privacy Policy: [yir.ai/privacy](https://yir.ai/privacy)
- Terms of Service: [yir.ai/terms](https://yir.ai/terms)
- Support: [yir.ai/contact](https://yir.ai/contact)

## License

[MIT](LICENSE)
