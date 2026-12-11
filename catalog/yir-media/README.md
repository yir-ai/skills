# yir-media catalog source

This folder is the single source for the instruction-only `yir-media` skill
(curl + jq) listed in three third-party catalogs. It is not a skill of this
repository and is not part of the plugin marketplace; the bundled-script skill
is [`skills/yir`](../../skills/yir).

| Catalog | File in that repository | Built from |
| --- | --- | --- |
| [agentskillexchange/skills](https://github.com/agentskillexchange/skills) | `skills/generate-media-with-yir/SKILL.md` | `targets/agentskillexchange.md` + `body.md` from `## When to Use` on |
| [sickn33/agentic-awesome-skills](https://github.com/sickn33/agentic-awesome-skills) | `skills/yir-media/SKILL.md` (source only; plugin mirrors are generated there) | `targets/sickn33.md` + `body.md` |
| [davepoon/buildwithclaude](https://github.com/davepoon/buildwithclaude) | `plugins/all-skills/skills/yir-media/SKILL.md` | `targets/buildwithclaude.md` + `body.md`, with `## When to Use` renamed `## When to Use This Skill` |

`targets/` holds each catalog's own header: front matter, and for
agentskillexchange its title, intro and installation section. Join a header
and the body with one blank line between them.

## Changing the skill

1. Edit `body.md` (or a header in `targets/`) here first.
2. Run the tests below.
3. Commit here, then open one PR per catalog that copies the assembled file
   over the file listed above. Follow each catalog's contribution rules
   (sickn33 needs its PR template and `npm run pr:preflight`).

## Tests

`test/run_tests.py` extracts the five bash blocks under "How It Works" and runs
them in bash against `test/curl`, a curl stub that answers the gateway from
canned data and injects failures. It covers the success flow and, for every
request, no response, HTTP errors, malformed, empty, `null`, non-object,
missing-field and `error` bodies, plus an unknown-outcome resend that must
reuse the same idempotency key. No network access or API key is needed.

Requirements: bash, jq (1.6 or later), Python 3. The runner puts the stub first
on `PATH`, so real curl is not called.

```bash
python3 test/run_tests.py body.md
```

It prints one `PASS`/`FAIL` line per case and exits non-zero on any failure.
Run it on an assembled catalog file too, before opening its PR.
