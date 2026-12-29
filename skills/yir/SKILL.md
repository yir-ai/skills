---
name: yir
description: "AI image generation, AI video generation, music, speech and 3D through Yir, the image & video API router: one API key for GPT Image, Nano Banana, Seedream, FLUX, Seedance, Veo, Kling, Wan and more. Use when the user asks to generate an image (text to image), edit or restyle an image from a local file or URL, make a video (text to video, image to video from a first frame or reference image), make a song, instrumental, cover or sound effect (AI music), read text aloud (text to speech, voiceover), make a 3D model (.glb) from text, one image or several views, produce a batch of images or clips for a page, deck or article, compare or pick image/video/audio models by price (cheap image or video API), check, download or cancel a Yir job by ID, or migrate fal (fal.ai) code to Yir. Requires YIR_API_KEY."
---

# Yir image, video, audio and 3D jobs

All calls go through one zero-dependency script (Node.js 18+). Run it from this skill's directory:

```sh
node scripts/yir.mjs --help
```

It reads `YIR_API_KEY` from the environment. If it is missing or rejected (`YIR_UNAUTHORIZED`), tell the user to create an API Key in the Yir Console at https://yir.ai and export it as `YIR_API_KEY`. Never print or write the key.

If the Yir MCP server is already connected (tools such as `list_models`, `quote` and `generate` from server `yir`) and `YIR_API_KEY` is not set, use those tools for single jobs instead of asking for a key (3D jobs use type `3d`): same workflow, quote first, tell the user the price, the official price and the saving, and pass the approved amount as `max_cost`. Use this script when files must be saved locally or for batches.

## Account API: analytics and settings

Use **Gateway Key** (`YIR_API_KEY`, `yir_sk_`) for generation commands. Use a separate **Account Key** (`YIR_ACCOUNT_API_KEY`, `yir_ak_`) for account commands. Create it in Console → API Keys → Account Key. Default permission is read only; settings writes need the explicit settings permission. The public Account API is not Yir's internal Admin API. Never use browser cookies or try internal administrator paths.

- Query: `node scripts/account.mjs analytics get --query '{"group_by":"model"}'`; specify `from`, `to` and `timezone` for comparisons. Explain returned coverage, missing samples and content rejection separately from execution failures.
- Inspect: `node scripts/account.mjs logs list --query '{"status":"failed","page_limit":20}'`; `node scripts/account.mjs routing list`; `node scripts/account.mjs webhooks list`.
- Change settings only when requested by the user. Read the target first and use its exact ID. Write the intended patch to a local JSON file, then run `node scripts/account.mjs routing update --id ID --json patch.json --write`. The flag is an execution safeguard, not a substitute for user authorization.
- Other supported resources: `alerts get|update` and `low-balance-alert get|update`. Webhooks support `list|get|create|update|delete|deliveries`. Routing supports `list|create|update|archive`.
- The account script does not retry writes. If a create result is uncertain, list resources before retrying. Never automatically raise budgets, create/reveal/rotate/revoke keys, change identity or initiate payments; these remain Console sign-in operations.
- Account data may be private. Summarize the requested findings; do not publish raw logs or keys. `YIR_ACCOUNT_BASE_URL` overrides only the Account API endpoint; gateway environment variables are not used. Like `YIR_BASE_URL` for generation, it must be `https://`; plain `http://` is accepted only for `localhost`, `127.0.0.1` or `[::1]`, because the key is sent to it.

## Workflow

1. **Pick a model.** `node scripts/yir.mjs models --type image` (or `--type video`, `--type audio`, `--type 3d`) lists model IDs and input modes (`text`, `image`, `reference`, `multiview`). If the user named a model, use its ID as listed (`creator/model`).
2. **Check parameters and prices.** `node scripts/yir.mjs model <creator/model>` shows each parameter's allowed values and default, accepted reference roles, and listed prices per spec. Omitted required parameters are filled with the defaults.
   For images, keep the lowest resolution (usually the default `1K`): it is enough for web pages, articles, chat and drafts, and 2K/4K often cost 2–5× more. Go higher only when the user asks for it; if you think the use needs it (print, large displays, heavy cropping), quote it and confirm the price with the user first.
   Gemini 2.5 Flash Image, Gemini 3.1 Flash Lite Image, Qwen Image 2.1 and Seedream 5.5 accept `--param aspect_ratio=auto` for image edits. Omitting the ratio still selects `1:1`. Qwen picks the closest supported ratio to the first reference. Other models can choose a different crop. Seedream supports `auto` at 1K, 1.5K and 2K only.
   FLUX.2 Pro supports 3:2, 2:3 and 21:9 at 1MP. APIMart supports these ratios for generation and editing, plus auto for edits. Use 1–4 references for these four edit ratios. On fal use the three fixed ratios for generation only. FLUX Fast Schnell supports 1:1, 4:3, 3:4, 16:9 and 9:16 on fal. Seedream 5.0 Flash accepts `--param resolution=1.5K` on KIE, APIMart and fal.
   FLUX.2 Flex edits with `--param aspect_ratio=auto` use APIMart at 1MP with 1–8 reference images totaling at most 8 MP. Omit the ratio for square output. The 1MP output costs $0.05. One input adds $0.05 per MP rounded up, capped at 4 MP. A URL is initially estimated at 1 MP. Yir checks the size and budget after import. If dimensions cannot be read, re-encode the image or use a fixed ratio. Two or more inputs add $0.05 each. Quote first. When importing from fal, specify an explicit image size because fal's automatic size can change the output tier.
   GPT Image 2.5 Flare accepts `27:16`, `16:27`, `9:8` and `8:9` for generation and editing on KIE at `1K`. Omit `quality` or use `low` or `medium`.
   GPT Image 2.5 Flare and Sunburst, GPT Image 2.6 Flare and Sunburst, Qwen Image 2.1 and Seedream 5.5 accept `background` for text-to-image and editing. Use `--param background=transparent` for a cutout, `opaque` for a filled background or `auto` for the default (explicit `opaque`/`transparent` on GPT Image 2.5 runs at 1K only on KIE; on Qwen Image 2.1 it runs on KIE only). For a transparent PNG, omit `output_format`. Omit `background` for SVG and layer decomposition.
   When exact pixels are requested, inspect the live `size` rule and pass `--param size=WIDTHxHEIGHT`. Use the listed values or the inclusive per-side `pixel_size` bounds. Omit `resolution` and `aspect_ratio` so the Gateway derives both. For Qwen Image 3.0 Pro, one uploaded reference can use `--param aspect_ratio=auto` without `size` to keep its displayed dimensions if they fit the chosen tier (default 1K), otherwise scale proportionally. Use explicit pixels or a supported ratio for URLs and multiple images. Check the resolved size and cost in the quote. Never silently approximate a requested size or switch to a channel without exact-size support.
   Nano Banana 3 generation and editing accept `-p output_format=png` through 4K, and `-p output_format=jpeg` or `-p output_format=webp` through 8K. WebP uses fal or KIE. For transparency use PNG or KIE WebP through 4K. Omit the format for upscaling and layer decomposition. For GPT Image 2.6 still images at 2K or 4K, specify a ratio such as `-p aspect_ratio=16:9`. Use auto only at 1K.
   For Wan 3.0 or HappyWan (including Prime), REST quotes can use input.references[].duration_seconds for each URL reference video. Omit it for file_id. Keep output duration separate. Wan 3.0 input videos plus output must fit in 30 seconds. HappyWan requires at least 2 seconds per video, up to 45 seconds total input video. Edits follow the first video. Submission uses measured lengths.
   For Muse Video 2.0 text input omit task_type, use --prompt and --duration (4–30 seconds). For Muse video references, upload the clip, wait for ready, and use input.type=reference with role=reference_video and file_id. Omit duration_seconds with file_id. For a URL video reference, REST quotes can use duration_seconds. Submitted Jobs use the measured input length. Use parameters.task_type=extend for continuation.
   Seedance 2.0 Fast and Mini default to `16:9`. For automatic framing, set `aspect_ratio=auto`. Text input uses fal. With a first frame or visual references, APIMart also supports auto.
   For Seedance 2.5 Flash or 2.6 Flash edits, use one 4–30 second source video and set task_type=edit, duration=auto and aspect_ratio=auto in REST. Use task_type=reference for new clips. Seedance 2.5 resolution=480p creates a billed final video without a draft ID. Never substitute it for a draft request.
   Seedream 4.5 and Grok Imagine Image accept aspect_ratio=auto for edits only (default 1:1). Seedream 4.5 auto requires APIMart. Seedream 4.5 text supports 9:21. Grok Imagine Image supports 4:3 and 3:4 for text and edits.
   Check the live video contract before quoting. Grok Imagine Video 1.5 Lite upscales 720p to 1080p. The original Grok Imagine Video accepts 1080p for text only at 6, 10, 15 or 30 seconds. With 2–7 reference images use 480p or 720p and 1–10 seconds (default 8). Seedance 2.5, 2.5 Flash and 2.6 take `--param seed=0` (0–2147483647) on APIMart and on fal for reference input only. Wan 3.0 accepts the same range on APIMart, fal and direct Alibaba text generation. For Wan 3.0 at 21:9 use APIMart or direct Alibaba text generation. A fixed seed can still produce different results.
   For an explicit video frame rate, inspect optional `fps` and pass `--param fps=24` only when declared. Initially only the official Google route for `google/veo-3.1-generate-001` declares native 24 FPS. Unsupported rates/channels are rejected without interpolation or transcoding. Omit FPS to preserve existing behavior; the Gateway must have FPS support deployed.
   For first-frame (`image`) and reference (`reference`) video, omit `--prompt` only if `model <id>` shows `prompt optional` for that mode (`input_constraints[mode].prompt_optional`). Leave `prompt` out of batch jobs too, including the defaults. Text-only video always needs a prompt. The Gateway checks channel support.
   Read the parameter descriptions as well as allowed-value lists: valid values are not always valid in every combination. GPT Image 2 with `quality=high` requires an explicit `aspect_ratio` at 2K/4K; `auto` remains available at 1K. GPT Image 2.6 Flare and Sunburst require an explicit `aspect_ratio` at 2K/4K for every quality tier; use 1K for `auto`. HeyGen text-to-video at 1080p/2K supports only 16:9 or 9:16. Kling 4.0 image-to-video counts first, intermediate and last frames together: at 3–8 seconds use at most duration + 1 frames; at 9–30 seconds use at most 10. On a parameter error, follow the returned constraint; do not silently drop references or lower quality.
   GPT Image 2.6 Flare and Sunburst can also output animated GIF and vector SVG, one output per Job. GIF works from text or up to 16 reference images; SVG is text only. GIF: `-p output_format=gif`, `frame_count` 2–16 (default 9), `frame_duration_ms` 20–2000 (default 200) and `size` as the per-frame pixels, 512x512 (default) or 768x768 (at most 12 frames). All frames are generated on one sheet, so 2–8 frames cost the same; quote before changing the frame count. SVG: `-p output_format=svg`, 1K or 2K, an explicit `aspect_ratio` (default 1:1, not `auto`), no frame parameters or `size`. SVG has one channel and no failover. Its charge is the image plus the text model that writes the SVG; the quote allows for a complex picture, so a simple icon can cost about half the quote. Yir rejects an SVG containing scripts, event handlers, external references, animation or embedded HTML, and that failure is not charged.
3. **Quote before every job and get the user's OK**: `node scripts/yir.mjs quote image|video|audio|3d <same options as the job>`. It creates no Job and charges nothing. Pass an explicit budget to the quote with `--max-cost` when known. Check `supply.available` and `expected_amount` (USD; it includes reference-image input charges, fall back to `price.amount` when absent). Before submitting, tell the user in one line the model and spec, the Yir price, and, when `vs_official` is present, the official price (prefix `≈` when `official_is_estimate`) and the saving in USD and percent, e.g. `GPT Image 2 · 1K 16:9: $0.0085 (official ≈ $0.032, you save $0.024 / 74%). Generate?`. When `vs_official` is null, say the official price is not available; never invent one. If `fallback.available` is false, mention the reason and any `minimum_budget` before confirming. This estimate assumes an unbilled first failure. An absent preview means unknown. Submit only after the user agrees, passing the approved amount as `--max-cost`. Never raise it or widen routing automatically. Skip the question only when the user has already approved a budget that covers this job; still mention the price and saving. Quote does not download URL references: with a URL reference video or audio, an available quote can have no amount (`complete_price_unavailable`). For the exact price, download the file and pass it as a local path, which the script uploads.
4. **Submit.** The script polls until the Job is terminal, downloads results to `--out` (default `./yir-output`) and prints a JSON summary with local `files[].path`, `charged_usd` and `final_provider`. Show the user the local paths.

Give results meaningful names with `--name` (e.g. `--name hero-desktop`). Generation and batch commands write a `<name>.json` sidecar with the prompt, parameters, references, channel, Job ID and charge, so the asset can be reproduced or credited later. `job <id> --download` can save the result again, but cannot reconstruct the original request: its sidecar has only the Job's own fields (model, channel, charge, files). Keep the sidecar next to the file.

## Many assets at once (pages, decks, articles)

When the user needs several images or clips, write a plan file and run it as one batch instead of calling `image`/`video` repeatedly:

```json
{
  "defaults": { "type": "image", "model": "openai/gpt-image-2", "params": { "resolution": "1K", "aspect_ratio": "16:9" } },
  "jobs": [
    { "name": "hero", "prompt": "..." },
    { "name": "feature-edit", "prompt": "...", "image": "./before.png" },
    { "name": "hero-mobile", "prompt": "...", "params": { "aspect_ratio": "9:16" } },
    { "name": "demo-clip", "type": "video", "model": "bytedance/seedance-2.0-mini", "prompt": "...", "refs": ["first_frame=./hero.png"], "params": { "duration": 5 } }
  ]
}
```

Each job takes `name` (required, unique, becomes the file name), `type` (`image`, `video`, `audio` or `3d`; 3D options go in `params`, e.g. `{"texture":"none"}`), `model`, `prompt`, `params` (merged over the defaults), `image`, `refs` (`role=path`), `lyrics` or `lyrics_file` (songs only), `duration` (same as `params.duration`), `routing` and `max_cost`. Local paths are relative to the plan file.

```sh
node scripts/yir.mjs batch plan.json --dry-run --out ./assets        # validate and quote every job; submits nothing
node scripts/yir.mjs batch plan.json --max-total 2.00 --out ./assets # run, at most 3 jobs in flight (--concurrency)
```

1. Always `--dry-run` first. It checks every job against the model contract and current supply and reports all problems at once; fix the plan until it passes. Tell the user the quoted total and, from `vs_official`, the official total and the saving (it covers `jobs_compared` of `jobs_total` jobs; say so when some have no official price), then get approval before running. An available route without an estimate is reported as pending (`quoted_total_usd: null`), never as free. It can be submitted without `--max-total`; with a total budget, provide an explicit per-job `max_cost` and let the Gateway enforce it. Missing estimates never allow the script to exceed an approved budget.
2. Run with `--max-total` set to the amount the user approved. The script settles earlier submitted jobs before admitting new ones, counts charges from failed attempts and retries, and reserves each new job’s cap before submission. With `--max-total`, each new job gets a server-side `max_cost`: its explicit `max_cost`, or its current quote if omitted. Set an explicit per-job `max_cost` for headroom; the sum of reserved caps and prior charges must fit the total. Unresolved older jobs block new submissions.
3. Re-running the same command resumes: finished jobs are skipped, submitted jobs are waited on instead of resubmitted, and skipped or interrupted jobs are submitted. State lives in `<out>/.yir-batch.json`; do not delete it while jobs are running. Failed jobs stay failed unless you pass `--retry-failed`. Download failures exit nonzero; re-running retries the download of the same Job without generating or charging again. Keep one batch process per output directory.
4. Look at the results before using them. Regenerate a weak one by changing its prompt and name (or `--retry-failed` after a failure); a job that already succeeded is never resubmitted.

## Commands

```sh
# Text to image
node scripts/yir.mjs image -m openai/gpt-image-2 --prompt "..." -p resolution=1K -p aspect_ratio=16:9

# Image edit / image-to-image: local file, https URL or an uploaded file_ id
node scripts/yir.mjs image -m openai/gpt-image-2 --prompt "make the sky stormy" --image ./photo.png

# Seedream 5.5 layer decomposition: one base image and transparent layers
node scripts/yir.mjs quote image -m bytedance/seedream-5.5 --image ./poster.png -p resolution=1K -p max_images=6
node scripts/yir.mjs image -m bytedance/seedream-5.5 --image ./poster.png -p resolution=1K -p max_images=6 --max-cost <approved-USD>

# Nano Banana 3 upscale: 1-14 images, one larger image each, no prompt (2K, 4K or 8K)
node scripts/yir.mjs image -m google/nano-banana-3 --upscale --image ./a.png --image ./b.png -p resolution=4K --max-cost <approved-USD>

# Nano Banana 3 cutout: edit with a transparent background; -p thinking_level=high for busy scenes
node scripts/yir.mjs image -m google/nano-banana-3 --prompt "keep only the red mug, everything else transparent" --image ./photo.png -p background=transparent -p thinking_level=high

# Animated GIF (text or reference images) or vector SVG (text only), GPT Image 2.6
node scripts/yir.mjs image -m openai/gpt-image-2.6-flare --prompt "..." -p output_format=gif -p frame_count=8 -p frame_duration_ms=120 -p quality=low
node scripts/yir.mjs image -m openai/gpt-image-2.6-flare --prompt "she waves, then returns to the first pose, seamless loop" --image ./photo.png -p output_format=gif -p frame_count=8 -p quality=low
node scripts/yir.mjs image -m openai/gpt-image-2.6-flare --prompt "..." -p output_format=svg -p resolution=1K -p aspect_ratio=1:1 -p quality=low

# Text to video
node scripts/yir.mjs video -m bytedance/seedance-2.0-mini --prompt "..." -p duration=5 -p resolution=480p

# Seedance 2.6 accepts 4–30 seconds at 720p, 1080p or 4K. Specify the ratio for text generation.
node scripts/yir.mjs video -m bytedance/seedance-2.6 --prompt "A sailboat rounds the headland" -p resolution=4K -p aspect_ratio=16:9 -p duration=5

# Native 4K (Seedance 2.5 via APIMart or KIE). Text and reference generation accept any listed aspect ratio; first-frame video uses auto.
node scripts/yir.mjs video -m bytedance/seedance-2.5 --prompt "A small boat on a calm lake" -p resolution=4K -p aspect_ratio=16:9 -p duration=4

# First-frame video, optional last frame
# For klingai/kling-2.6, omit resolution and generate_audio with a pair to get silent 1080p.
node scripts/yir.mjs video -m <model> --prompt "..." --ref first_frame=./start.png --ref last_frame=./end.png

# Gemini Omni 1.2 Flash on fal accepts up to 3 clips of up to 3 seconds each plus up to 6 images.
# For more than 10 seconds of output, use at most one clip.
node scripts/yir.mjs video -m google/gemini-omni-1.2-flash --prompt "Follow this camera movement" --ref reference_video=./move.mp4 --ref reference_image=./scene.jpg --duration 10

# Keyframes between the first and last frame (klingai/kling-4.0: up to 8, total frames <= duration + 1 below 9 s, else 10).
# Keyframes play in --ref order and may repeat a shot; the prompt names them @first_frame, @keyframe_1, @keyframe_2, @last_frame.
node scripts/yir.mjs video -m klingai/kling-4.0 --prompt "@first_frame walks out, crosses @keyframe_1, arrives at @last_frame" -p duration=10   --ref first_frame=./home.png --ref keyframe=./street.png --ref last_frame=./party.png

# First frame plus driving audio (lip sync and beat-matched motion, alibaba/wan-2.7); the audio is kept as the soundtrack
node scripts/yir.mjs video -m alibaba/wan-2.7 --prompt "she sings along to the song" --ref first_frame=./singer.png --ref reference_audio=./vocals.mp3 -p duration=5

# Reference video (roles reference_image / reference_video / reference_audio)
# Prompts name references by position within each role (@image1, @video1). Pass each file once:
# Yir drops a repeated reference (with a parameter_notices entry) unless the prompt numbers past it, then rejects.
# Kling 4.0 uses its own names: @image_1, @video_1, @first_frame, @keyframe_1, @last_frame; a misspelled name is rejected.
# Kling 4.0 supports 4K through KIE. For 10-bit HLG, set parameters.dynamic_range to hdr at 1080p or 4K and quote the exact request.
node scripts/yir.mjs video -m <model> --prompt "..." --ref reference_image=./character.png

# Preview upscaling a video without a prompt. A quote creates no Job.
node scripts/yir.mjs quote video -m bytedance/video-upscaler --ref reference_video=https://example.com/source.mp4 -p resolution=1080p

# Characters from photos (Kling 3.0): 2-4 photos per character, up to 3, named with @NAME in the prompt
node scripts/yir.mjs video -m klingai/kling-3.0 --prompt "@hero hands a coffee to @friend" -p aspect_ratio=16:9 \
  --ref reference_image@hero=./hero-front.png --ref reference_image@hero=./hero-side.png \
  --ref reference_image@friend=./friend-front.png --ref reference_image@friend=./friend-side.png

# Extend a clip with Seedance 2.6. Set duration to the length of the new segment.
node scripts/yir.mjs video -m bytedance/seedance-2.6 --prompt "Continue as the boat leaves the bay" --ref reference_video=./clip.mp4 -p task_type=extend -p duration=5

# Edit a video (Seedance 2.5 or 2.6): a 4-30 s clip; output length and aspect follow it
node scripts/yir.mjs video -m bytedance/seedance-2.5 --prompt "replace the man with a woman in a red coat" --ref reference_video=./clip.mp4 -p task_type=edit

# New video that copies a clip's motion (Seedance 2.5): describe the motion, not "replace" or "copy exactly",
# or the model may treat it as an edit and keep the original subject
node scripts/yir.mjs video -m bytedance/seedance-2.5 --prompt "the dog from @image1 trots down the stairs like the dog in @video1"   --ref reference_video=./walk.mp4 --ref reference_image=./dog.png -p task_type=reference -p duration=5 -p aspect_ratio=9:16

# Song with lyrics, instrumental, or lyrics written from the prompt (see Audio below)
node scripts/yir.mjs audio -m minimax/music-2.6 --prompt "warm indie pop, female vocal, summer evening" --lyrics-file ./lyrics.txt
node scripts/yir.mjs audio -m minimax/music-2.6 --prompt "calm lo-fi piano for a product demo" -p instrumental=true
node scripts/yir.mjs audio -m elevenlabs/music-v2.5 --prompt "upbeat synthwave, male vocal" -p lyrics_optimizer=true --duration 120

# With your own lyrics or a cover, use -p "title=Evening Tide" (1–80 characters).
# Suno music accepts -p style_weight=0.65 and -p audio_weight=0.3 (0–1, up to two decimals).
# For text input without your own lyrics, weighted requests require APIMart.
# Cover of an uploaded song (Suno): keeps the melody, restyles it per --prompt
node scripts/yir.mjs audio -m suno/suno-v6 --prompt "acoustic folk, soft female vocal" --ref reference_audio=./song.mp3 -p lyrics_optimizer=true

# Sound effect (1-22 s)
node scripts/yir.mjs audio -m elevenlabs/sound-effects-v2 --prompt "heavy wooden door creaking open" --duration 1.5 -p loop=true -p prompt_influence=0.6

# Text-to-speech: --prompt is the exact text to read; -p voice= picks a preset voice (see Speech below)
node scripts/yir.mjs audio -m minimax/speech-2.8-hd --prompt "清晨六点，城市还没有完全醒来。" -p "voice=Chinese (Mandarin)_News_Anchor"
# Read text in the voice of your recording (HeyGen Voice 1)
node scripts/yir.mjs audio -m heygen/heygen-voice-1 --prompt "Good morning. The city is still waking up." --ref reference_audio=./voice.wav
node scripts/yir.mjs audio -m elevenlabs/eleven-v3 --prompt "[whispers] The sea was finally quiet."

# 3D model (.glb) from text, from one picture, or from several views of the same object (see 3D below)
node scripts/yir.mjs 3d -m tripo/tripo-h3.1 --prompt "a weathered bronze fox statue on a round base" --texture standard
node scripts/yir.mjs 3d -m tripo/tripo-p2 --image ./product.png
node scripts/yir.mjs 3d -m hitem3d/hi3d-v3.0 --ref front_view=./front.png --ref back_view=./back.png --texture none

# Existing jobs
node scripts/yir.mjs job <id>                       # status, billing, result links
node scripts/yir.mjs job <id> --wait --download     # wait, then save results
node scripts/yir.mjs cancel <id>
```

Options: `-p key=value` (repeatable), `--image` (reference_image for image jobs, first_frame for video jobs), `--ref role=src` (repeatable), `--lyrics TEXT` / `--lyrics-file PATH` (songs), `--texture`, `--pbr`, `--face-limit N`, `--topology` (3D), `--duration SEC` (same as `-p duration=SEC`), `--max-cost USD` (caps the Job's total charge), `--out DIR`, `--name STEM`, `--no-wait`, `--timeout SEC` (default 600 image, 1800 video, 900 music, 1800 3d), `--routing JSON`.

**MiniMax H3 Highspeed and Lite:** `minimax/minimax-h3-highspeed` and `minimax/minimax-h3-lite` accept text or first/last frames for 4–15 seconds of video with native audio. Use `-p resolution=480p` or `-p resolution=768P`. For a first-frame quote, pass `--ref first_frame=./start.png` and optionally `--ref last_frame=./end.png`; the output follows the first frame's aspect ratio. Check the live model contract before using a new operation if the Gateway is on an older release.

## Audio

`audio` runs music, sound-effect and text-to-speech models (the `/v1/audio` endpoints). `music` is its old name and still works, as do `--type music`, `quote music` and batch `type: "music"`. It runs music and sound-effect models from a text prompt (style, mood, scene, or the sound) and optional lyrics (lines separated by newlines, tags such as `[Verse]` and `[Chorus]` allowed). Prompt and lyrics limits are per model. Only a Suno cover and HeyGen Voice 1 take a reference file (below). Pick one of three forms; the script rejects other combinations before sending anything, and the API rejects forms a model does not offer:

- **Song with your lyrics:** `--lyrics-file ./lyrics.txt` (or `--lyrics "..."` for short text). Vocal music needs lyrics.
- **Instrumental:** `-p instrumental=true`, no lyrics.
- **Lyrics written for you:** `-p lyrics_optimizer=true`, no lyrics; Yir writes them from the prompt for a small extra charge shown in the quote.

Models (check `model <id>` or `quote audio` for current prices):

- `minimax/music-2.6`: all three forms; the model picks the length. About $0.15 per track, plus $0.01 when lyrics are written for you.
- `minimax/music-3`: your own lyrics required, no instrumental or written lyrics; song ends with the lyrics, up to 300 s. Quoted at the 300 s cap ($0.60), charged for the actual length; delivers WAV.
- `elevenlabs/music-v2`, `elevenlabs/music-v2.5`: no custom lyrics; use `-p lyrics_optimizer=true` or `-p instrumental=true`. `--duration` 30, 60, 120, 180, 240 or 300 (default 60); $0.60 per started minute (60 s = $0.60, 300 s = $3.00).
- `elevenlabs/sound-effects-v2` and `elevenlabs/sound-effects-v3`: `--duration` 0.5–22 s (v2) or 0.5–30 s (v3), up to three decimal places, default 5. Use `-p loop=true` for seamless loops and `-p prompt_influence=0.6` for prompt adherence (0–1, default 0.3). No lyrics. WaveSpeed rounds up to whole seconds at $0.003 per billed second.
- `suno/suno-v6`, `suno/suno-v6-wild` (experimental), `suno/suno-v6-mini` (efficient, may return shorter tracks): all three forms; every request makes two tracks (`n` is 2), about $0.05-0.06 per request. Suno has no official API; Yir accesses it unofficially through third-party channels. Say so when the user picks it.

**Cover of an uploaded song (Suno):** add `--ref reference_audio=./song.mp3` (local mp3/wav, uploaded first, or an https URL). Exactly one source song, up to 8 minutes; the cover keeps its melody and `--prompt` describes the new style. Lyrics follow the same three forms: new lyrics with `--lyrics`/`--lyrics-file`, `-p lyrics_optimizer=true`, or `-p instrumental=true`. Same price as a new Suno request, two tracks. HeyGen Voice 1 also takes `--ref`, as the voice to read in (see Speech); other audio models reject it.

## Speech

Text-to-speech models also run through `audio`. `--prompt` is the exact text to read aloud; there are no lyrics, switches or `--duration`. `-p voice=ID` picks a preset voice of that model (omit it for the model default); the voice does not change the price. Billing is per character of the text, spaces, punctuation and audio tags included, so quote long scripts first.

- `minimax/speech-2.8-hd`: strong Chinese, up to 10000 characters, $0.0001 per character ($0.10 per 1000). Voices are MiniMax system voice IDs such as `Chinese (Mandarin)_News_Anchor`, `Chinese (Mandarin)_Gentleman`, `Chinese (Mandarin)_Sweet_Lady`; default `English_expressive_narrator`.
- `elevenlabs/eleven-v3` supports expressive multilingual speech up to 5,000 characters at $0.0001 per character. Audio tags such as `[whispers]` and `[laughs]` steer delivery and are billed but not spoken. Omit `voice` to use Yir’s default, Eldrin (`6WwXjDDEMyNmFG95zycZ`).

- `heygen/heygen-voice-1`: about 40 languages, up to 5000 characters, $0.00003 per character ($0.03 per 1000); `heygen/heygen-voice-1-turbo` is faster at $0.000004 per character. 24 preset voice names such as `Nadine` or `Gareth`, default `Jonah`; delivers WAV.

A wrong voice ID fails the Job without a charge; HeyGen names are checked before the Job is created.

**Read in the voice of a recording (HeyGen Voice 1 and Turbo):** add `--ref reference_audio=./voice.wav` (local mp3/wav, uploaded first, or an https URL) and no `-p voice=`. Use one recording of a single speaker; about a minute of clear speech works best and only the first 3 minutes are used. Same price as a preset voice. No voice is stored and there is no voice ID, so pass the recording each time. Before the first use, ask the user to confirm they have the right to use that voice; do not clone a voice without that.

There is no tempo or key control. Each delivered track is saved with its type's extension (`.mp3`, or `.wav` for Music 3); two tracks save as `<name>-1` and `<name>-2`. The measured length is `files[].duration_ms` in the summary and `durations` in the sidecar, which also records the lyrics. Tell the user the length.

## 3D

`3d` makes one textured or untextured mesh per Job and saves it as `.glb` (opens in Blender, three.js or any glTF viewer). Pick one input form; the script checks it against the model contract and rejects other combinations before quoting:

- **Text-to-3D:** `--prompt "..."` describing one object.
- **Image-to-3D:** `--image PATH|URL` (same as `--ref reference_image=...`), exactly one picture, no prompt. One object on a plain background, filling most of the frame, works best.
- **Multiview:** `--ref front_view=...` plus at least one of `left_view`, `back_view`, `right_view` (each at most once), no prompt. Only models that list `multiview` under `models --type 3d`.

Options (omit them for the model defaults; `model <id>` shows the allowed values): `--texture none|standard|hd` (`none` is a bare mesh), `--pbr` (metallic, roughness and normal maps on top of base color; needs a texture; `-p pbr=false` turns off a default of true), `--face-limit N` (target face count within the model range), `--topology triangle|quad`. Texture and PBR can change the price, so quote the exact options.

- `tripo/tripo-h3.1`: text and image; texture none/standard/hd, PBR on by default. About $0.10-0.30 from text and $0.20-0.40 from an image, by texture.
- `tripo/tripo-p2`: text and image; texture none/standard/hd, PBR on by default, up to 50,000 faces. $1.00 untextured, $1.10 standard, $1.20 hd.
- `hitem3d/hi3d-v3.0`: image and multiview (no text); texture none/standard, PBR on by default, 100,000-5,000,000 faces. $1.80 for the mesh, plus $0.20 for texture and $0.10 for PBR ($2.10 with the defaults).
- `meshy/meshy-7.1`: text, image and multiview; texture none/standard, quad topology available. $0.80 untextured, $1.20 textured.

The summary and sidecar record the delivered face count (`faces`). When the model delivers more than asked (a texture or PBR maps you turned off), the file is still delivered and `parameter_notices` says so; tell the user.

Routing: do not pass `--routing` unless the user asks; Yir picks the channel and fails over by itself. When asked, keys are `only` (list of providers), `variants`, `preference` (`cost` default, or `speed`), `fallback` (boolean), `fidelity` and `accelerate` (boolean), e.g. `--routing '{"preference":"speed"}'`. Do not use `only` to save money: channels outside it cannot take over, so the Job fails when the listed channels fail. To cap spend, use `--max-cost` with headroom over the quote; keep `only` for tests or when the user requires a specific channel.

`fidelity` sets how faithful the channel must be to the official model: `genuine` (the default unless the API Key's routing profile sets another) skips channels known to upscale or alter the output, `original` keeps only channels that return the model's native output, `any` applies no filter. Use `{"fidelity":"original"}` when the user says the results will be published or shown as what the model produces (showcases, landing pages, comparisons), and tell them it may cost more or leave fewer channels. If every channel is excluded, generation fails with `YIR_FIDELITY_EXCLUDED`; relax to `genuine`. Each delivered file also carries `fidelity.grade` (`original`, `app`, `equivalent`, `altered` or `unverified`), copied into the sidecar; before presenting a result as the model's own output, check that it is `original`.

`accelerate` is on by default: when an image attempt stalls well past its channel's usual completion time and another eligible channel remains, Yir cuts it off and retries there (if the stalled upstream still bills, that cost is charged and counts toward `--max-cost`). Leave it alone; pass `{"accelerate":false}` only when the user must stay on one slow channel.

## Migrating code from fal

Use this when the user wants existing fal code moved to Yir: `fal_client.subscribe`/`submit` (Python), `fal.subscribe`/`fal.queue.submit` from `@fal-ai/client`, or HTTP calls to `queue.fal.run`/`fal.run`.

1. **Find every fal call.** Note each call's endpoint ID (such as `bytedance/seedance-2.5/image-to-video`) and the request body (`arguments`/`input`). `node scripts/from-fal.mjs --list` shows which fal endpoints map to a Yir model.
2. **Translate each call:** `node scripts/from-fal.mjs <endpoint> --json '<body>' --quote` (or `--file body.json`). When the body is built from variables, translate a representative literal and every value the code can pass (for example each `duration` a UI offers). The script never guesses: it prints the Yir request plus a per-field report, and `--quote` asks Yir for the price without creating a Job.
   For Kling 2.6 with both start and end images, set `generate_audio=false` explicitly when importing from fal. Its default is audio on.
   For ElevenLabs Sound Effects v2 and v3, set `duration_seconds` explicitly. fal chooses the length when you omit it, while Yir defaults to 5 seconds. The converter keeps fractional seconds (up to three decimals), `loop` and `prompt_influence`. It preserves the fal defaults of `false` and `0.3` when the controls are absent.
   For MiniMax Speech 2.8 HD, translate the original body as written. The converter accepts the explicit combination `voice_setting.voice_id: "English_expressive_narrator"` and `output_format: "url"`. If the original uses another voice or hex delivery (including fal defaults), show the rejected settings to the user and get approval before changing them and requesting a new quote. Speech quotes use `/v1/audio/quotes`.
3. **Read the report before rewriting.**
   - `filled_default`: fal applied a default the code never set, so the Yir request sets it explicitly to keep the output the same (for example Seedance audio on, which Yir would otherwise leave off). Keep these values in the rewritten code.
   - `split`: `num_images` above 1 becomes that many Yir Jobs, each with its own idempotency key.
   - `yir_default`: a Yir parameter fal does not have; Yir's default applies.
   - `errors`: needs a decision; never work around one silently. Typical cases: fal's automatic duration (pick explicit seconds), fal-only options such as `seed`, `negative_prompt` or safety toggles (Yir accepts only their defaults), and sizes with no exact Yir tier (set `resolution`/`aspect_ratio` from `node scripts/yir.mjs model <id>`).
   - An endpoint missing from `--list`, or listed with `supported: false`, has no Yir equivalent yet. Leave that call on fal and say so.
4. **Confirm with the user first.** Show one row per call site: fal endpoint, Yir model, what changes (from the report and errors) and the quoted price per Job. Edit code only after the user agrees.
5. **Rewrite.** Send the translated `request` to `POST /v1/images/generations`, `/v1/videos/generations`, or `/v1/audio/generations` on `https://gateway.yir.ai` with `Authorization: Bearer $YIR_API_KEY`. Poll the returned Job at `/v1/jobs/{id}` or receive it by Webhook (see https://yir.ai/docs). Replace the fal key with `YIR_API_KEY`. Inputs uploaded with `fal.storage.upload` become a public HTTPS `url` or a Yir `file_id`. Results arrive as short-lived signed URLs in `result.files`. Download or store them right away.
6. **Verify.** Quote every rewritten call. Run one real Job per model only if the user approves the cost.

## What to expect

- **Async jobs.** Images usually take tens of seconds; videos and audio take minutes, videos sometimes longer. If the wait times out (exit code 3), the command is interrupted, or the submit failed with a network error, the Job keeps running: re-run the exact same command (same options and `--out`) and it resumes the same Job instead of creating another. `job <id> --wait --download` also works when you have the ID. Until the Job finishes, `<out>/.yir-pending/` holds the request; once it finishes, the same command asks for a new generation.
- **Status** is one of `queued`, `running`, `delivering`, `succeeded`, `failed`, `cancelled`.
- **Retired models or specifications.** Retirement stops new jobs; it does not cancel accepted jobs or invalidate their original idempotency keys. Resume the exact command or batch state before quoting replacement work. Do not change the model, parameters, routing or key for an uncertain submission. New requests can receive `YIR_INVALID_REQUEST` with `retryable: false` and `details[].reason: retired`; do not retry that as a transient outage. The current model list omits retired models. `GET /v1/models?view=contract` preserves all historical public contracts and aliases; `GET /v1/models/{creator}/{model}?view=contract` returns one, with optional `lifecycle` / `specification_lifecycles`. Select a replacement explicitly, check its contract and quote it as a new job. Never silently substitute another model.
- **Billing.** A terminal result can still have `billing.status: pending`; `charged_usd` is the amount charged so far, final only at `settled`. Download results immediately and use `job <id>` to recheck fees; do not call a pending zero charge free. Missing billing status is unconfirmed. Batch caps remain reserved until settlement. New requests omit `billing_mode`; retries preserve the original request and idempotency key, including legacy fields. Delayed settlement sends an independent `job.billing_settled` webhook with a new event ID. Yir may fail over to another channel; an attempt the upstream billed is charged even if it failed or was replaced. Use `--max-cost` on routes with reliable estimates to cap spending. Prices can change between runs, so re-quote and leave headroom over the quote.
- **Result links** are short-lived signed URLs; the script downloads them right away. Re-run `job <id> --download` to fetch again while the result is still available.
- **Input files** are uploaded temporarily for the Job; the script logs the `file_...` ID so it can be reused for a follow-up request. It declares each file's type from its bytes, so a PNG saved as `.jpg` still uploads (as `image/png`).

## Errors

For file-upload replay errors: a failed upload returns non-retryable `400 YIR_INVALID_REQUEST`; an expired file returns `410 YIR_FILE_EXPIRED`. Create a new upload with a new idempotency key. Keep the same key for transient errors (`retryable: true`), including planning in progress.

API failures print `{"error": {code, message, action, retryable, request_id, doc_url}, "hint": ...}` and exit 1; local failures (upload, download, files) print `error: ...` to stderr and exit 1. A Job that succeeded but saved no result file (the result expired or was removed) also exits 1, with a `message` in the summary; do not resubmit without asking, since that bills a new Job. Usage and configuration errors (a missing `YIR_API_KEY`, an unexpected extra argument, an invalid `--timeout`) exit 2 with a message naming the problem. `batch` differs: plan problems found while quoting (including API errors on a quote) are listed on stderr and exit 2 before anything is submitted; once jobs run, each job's failure is in `jobs[].error` of the stdout summary and the batch exits 1 (3 if a job is still running).

`doc_url` (also on a failed Job's `error`) links to the docs entry that explains the error and how to fix it; for a parameter error it is the model's page. When the cause or the fix is unclear, fetch it before changing the request or asking the user.

- `YIR_INSUFFICIENT_BALANCE` or action `add_funds`: ask the user to top up in the Yir Console at https://yir.ai. Do not retry.
- `YIR_SPEND_LIMIT_EXCEEDED`: the API Key's monthly limit is reached; the user can raise it in the Console.
- `YIR_ACCOUNT_RESTRICTED`: reserved and not currently returned; content safety rejections fail only that Job. If it appears, do not retry; show the user the message.
- `YIR_BUDGET_EXCEEDED`: the current price exceeds `--max-cost`; the message names the lowest current estimate. Quote again and tell the user the old cap and the new price, then let them choose: raise `--max-cost`, or pick a cheaper model or spec. Do not raise the cap or relax `fidelity` on your own.
- `YIR_INVALID_REQUEST`, `YIR_MODEL_NOT_FOUND`: `details` names the field, and `doc_url` points to the model's page for a parameter error; re-check with `models` / `model <id>`.
- `YIR_FIDELITY_EXCLUDED`: no channel meets the requested `fidelity`; use `genuine`, or another model.
- `YIR_CONTENT_REJECTED`: the prompt or input was refused; ask the user to change it. With action `fix_request`, the message names a routing setting (such as `fidelity`) that ruled out channels that might accept it: tell the user, and relax it only if they agree.
- `YIR_INPUT_REJECTED` means the provider rejected the parameters or input files. Check `error.provider_error.message` and fix the input before resubmitting. If ElevenLabs cannot find a voice, show the user any `error.suggested_voice` ID and explain that it sounds different. Get their confirmation before changing `parameters.voice`. Never silently substitute or drop a requested voice.
- `YIR_NO_EXECUTABLE_ROUTE` with `Retry-After`: every channel that can run this request is temporarily down. Do not retry immediately or in a loop; wait at least the `Retry-After` seconds (the hint names them), or offer the user another model.
- `YIR_NO_EXECUTABLE_ROUTE` on a failed Job with action `fix_request`: the channels allowed by the routing settings all failed, and the message names the setting (`routing.only`, `variants`, `fidelity` or the API Key's Routing Profile) that kept Yir from other channels. Tell the user and relax it only if they agree; otherwise retry later.
- `YIR_NO_EXECUTABLE_ROUTE`, `YIR_TEMPORARILY_UNAVAILABLE`, `YIR_RATE_LIMITED`: try other parameters or another model, or retry later.
- `YIR_EXECUTION_FAILED`, `YIR_OUTCOME_TIMEOUT`, `YIR_RESULT_DELIVERY_FAILED`: the Job failed after trying the available channels; retry once if `retryable` is true, otherwise report the code and `request_id`.
