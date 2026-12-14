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
canned data in the documented response shapes (Jobs carry `"error": null`)
and injects failures. It covers the success flow, a Job that ends `failed`
and, for every request, no response, HTTP errors, malformed, empty, `null`,
non-object, missing-field and `error` bodies, plus unknown-outcome resends
(including an accepted 202 without a readable Job id) that must reuse the same
body and idempotency key. No network access or API key is needed.

The stub cannot catch a wrong assumption about the real response shape, so
after changing a request or a field check, also run the blocks once against
the real gateway with the cheapest image model and a small `approved_cap`.

Requirements: bash, jq (1.6 or later), Python 3. The runner puts the stub first
on `PATH`, so real curl is not called.

```bash
python3 test/run_tests.py body.md
```

It prints one `PASS`/`FAIL` line per case and exits non-zero on any failure.
Run it on an assembled catalog file too, before opening its PR.
