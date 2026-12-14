---
name: "Generate Media with Yir"
slug: "generate-media-with-yir"
description: "Generates images, videos, audio and 3D models through the Yir Standard API. Use when an agent needs one YIR_API_KEY for many media models, a price quote before each billable job, idempotent submission, bounded Job polling, and a credential-free HTTPS download."
verification: "listed"
source: "https://yir.ai/docs"
category: "Image & Creative Automation"
framework: "Multi-Framework"
---

# Generate Media with Yir

Use this skill when an agent needs hosted image, video, audio (music, sound effects, speech) or 3D
generation through Yir, an API router for long-running media jobs. One Yir API key covers many
models, including GPT Image, Nano Banana, Seedream, FLUX, Seedance, Veo, Kling and Wan. Each request
names a model; Yir picks one of the provider channels that serve it, falls back to another channel
if an attempt fails, and tracks everything in one Job. The workflow reads the selected model's
parameter contract, quotes the exact request, makes one explicitly approved generation call with an
`Idempotency-Key` and a `max_cost` cap, long-polls the Job, and downloads the result from a
short-lived signed URL without forwarding the API key. It does not guess model fields, bundle an SDK,
or run text chat requests.

## Installation

### Manual installation

```bash
git clone https://github.com/agentskillexchange/skills.git
mkdir -p ~/.agent-skills
cp -R skills/skills/generate-media-with-yir ~/.agent-skills/generate-media-with-yir
```

### Optional third-party installer

The `skills` npm package is maintained by Vercel Labs / third parties. If you use it, pin the
package version:

```bash
npm exec --package=skills@1.5.7 -- skills add agentskillexchange/skills --skill 'Generate Media with Yir'
```
