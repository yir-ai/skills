import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const script = fileURLToPath(new URL('./from-fal.mjs', import.meta.url));
const run = async (args, env) => {
  try { const { stdout } = await exec(process.execPath, [script, ...args], { env }); return { code: 0, out: JSON.parse(stdout) }; }
  catch (error) { return { code: error.code, out: error.stdout ? JSON.parse(error.stdout) : null, err: error.stderr }; }
};

test('Kling 2.6 pairs and Omni 1.2 video references preserve source constraints', async () => {
  const kling = 'fal-ai/kling-video/v2.6/pro/image-to-video';
  const omni = 'google/gemini-omni-flash/v1.2/reference-to-video';
  const convert = (endpoint, body) => run([endpoint, '--json', JSON.stringify({ prompt: 'Move', ...body })]);
  const pair = { start_image_url: 'https://example.com/a.jpg', end_image_url: 'https://example.com/b.jpg' };
  assert.notEqual((await convert(kling, pair)).code, 0);
  const { code, out } = await convert(kling, { ...pair, generate_audio: false });
  assert.equal(code, 0, JSON.stringify(out?.errors));
  assert.equal(out.request.parameters.generate_audio, false);
  assert.equal(out.request.parameters.resolution, '1080p');
  assert.deepEqual(out.request.input.references.map(r => r.role).sort(), ['first_frame', 'last_frame']);
  assert.notEqual((await convert(kling, { ...pair, generate_audio: true })).code, 0);
  const clips = { reference_video_urls: ['https://example.com/a.mp4', 'https://example.com/b.mp4'] };
  const video = await convert(omni, { ...clips, duration: 10 });
  assert.equal(video.code, 0, JSON.stringify(video.out?.errors));
  assert.deepEqual(video.out.request.input.references.map(r => r.role), ['reference_video', 'reference_video']);
  assert.notEqual((await convert(omni, { ...clips, duration: 11 })).code, 0);
});

test('Seedance 2.0 Fast and Mini keep fal auto even when the source omits the aspect ratio', async () => {
  for (const variant of ['fast', 'mini']) {
    for (const [mode, extra] of [['text', {}], ['image', { image_url: 'https://example.com/in.png' }], ['reference', { image_urls: ['https://example.com/in.png'], aspect_ratio: 'auto' }]]) {
      const endpoint = `bytedance/seedance-2.0/${variant}/${mode}-to-video`;
      const { code, out } = await run([endpoint, '--json', JSON.stringify({ prompt: 'A paper boat', duration: '5', ...extra })]);
      assert.equal(code, 0, JSON.stringify(out?.errors));
      assert.equal(out.request.parameters.aspect_ratio, 'auto');
      assert.equal(out.request.parameters.generate_audio, true);
    }
  }
});

test('reports Eldrin as the Eleven v3 default without silently replacing the fal voice', async () => {
  const endpoint = 'fal-ai/elevenlabs/tts/eleven-v3';
  const text = 'A quiet morning';
  const eldrin = '6WwXjDDEMyNmFG95zycZ';
  const omitted = await run([endpoint, '--json', JSON.stringify({ text })]);
  assert.notEqual(omitted.code, 0);
  assert.equal(omitted.out.errors[0].field, 'voice');
  assert.ok(omitted.out.report.some(r => r.action === 'yir_default' && r.detail.includes(eldrin)));
  const explicit = await run([endpoint, '--json', JSON.stringify({ text, voice: eldrin })]);
  assert.equal(explicit.code, 0);
  assert.equal(explicit.out.request.parameters.voice, eldrin);
});

test('keeps zero seeds and exact image tiers when migrating fal inputs', async () => {
  for (const [endpoint, input, expected] of [
    ['alibaba/wan-3.0/text-to-video', { duration: 5, seed: 0 }, { seed: 0 }],
    ['bytedance/seedance-2.6/reference-to-video', { duration: '5', seed: 0, image_urls: ['https://example.com/a.png'] }, { seed: 0 }],
    ['fal-ai/flux-2-pro', { image_size: { width: 1344, height: 576 } }, { resolution: '1MP', aspect_ratio: '21:9' }],
    ['fal-ai/flux-2-flex', {}, { resolution: '1MP', aspect_ratio: '4:3' }],
    ['fal-ai/flux-2-flex/edit', { image_urls: ['https://example.com/a.png'], image_size: 'portrait_16_9' }, { resolution: '1MP', aspect_ratio: '9:16' }],
    ['bytedance/seedream/v5/flash/text-to-image', { image_size: { width: 1920, height: 1080 } }, { resolution: '1.5K', aspect_ratio: '16:9' }],
  ]) {
    const { code, out } = await run([endpoint, '--json', JSON.stringify({ prompt: 'a boat', ...input })]);
    assert.equal(code, 0, endpoint);
    for (const [name, value] of Object.entries(expected)) assert.equal(out.request.parameters[name], value, endpoint);
  }
});

test('rejects uncertain FLUX edits and Seedream Flash sizes outside the 1.5K table', async () => {
  for (const [endpoint, input] of [
    ['fal-ai/flux-2-pro/edit', { image_urls: ['https://example.com/a.png'], image_size: 'auto' }],
    ['fal-ai/flux-2-flex/edit', { image_urls: ['https://example.com/a.png'], image_size: 'auto' }],
    ['fal-ai/flux-2-flex/edit', { image_urls: ['https://example.com/a.png'] }],
    ['bytedance/seedream/v5/flash/edit', { image_urls: ['https://example.com/a.png'], image_size: { width: 1536, height: 768 } }],
    ['bytedance/seedream/v5/flash/text-to-image', { image_size: { width: 1536, height: 1024 } }],
  ]) {
    const { code, out } = await run([endpoint, '--json', JSON.stringify({ prompt: 'a boat', ...input })]);
    assert.notEqual(code, 0, endpoint);
    assert.equal(out.errors[0].field, 'image_size');
  }
});

test('translates a fal request and writes fal defaults explicitly', async () => {
  const { code, out } = await run(['bytedance/seedance-2.5/image-to-video', '--json', JSON.stringify({ prompt: 'a boat', image_url: 'https://example.com/a.png', duration: '5' })]);
  assert.equal(code, 0);
  assert.equal(out.request.model, 'bytedance/seedance-2.5');
  assert.equal(out.request.parameters.generate_audio, true);
  assert.deepEqual(out.request.input.references, [{ role: 'first_frame', url: 'https://example.com/a.png' }]);
});

test('exits 1 with reasons when the request needs changes', async () => {
  const { code, out } = await run(['bytedance/seedance-2.5/text-to-video', '--json', '{"prompt":"a boat"}']);
  assert.equal(code, 1);
  assert.equal(out.errors[0].field, 'duration');
});

test('lists mapped endpoints and rejects bad usage', async () => {
  const { code, out } = await run(['--list']);
  assert.equal(code, 0);
  assert.ok(out.some(row => row.fal === 'fal-ai/nano-banana-2' && row.yir === 'google/nano-banana-2' && row.supported));
  assert.equal((await run(['fal-ai/nano-banana-2'])).code, 2);
});

test('preserves edit framing, short reference clips and the Grok endpoint resolution limits', async () => {
  const images = ['https://example.com/a.png', 'https://example.com/b.png'];
  const convert = (endpoint, body) => run([endpoint, '--json', JSON.stringify({ prompt: 'a river', ...body })]);
  const edit = await convert('xai/grok-imagine-image/edit', { image_urls: images.slice(0, 1), resolution: '2k' });
  assert.deepEqual(edit.out.request.parameters, { aspect_ratio: 'auto', resolution: '2K' });
  const nano = await convert('fal-ai/nano-banana/edit', { image_urls: images.slice(0, 1) });
  assert.equal(nano.out.request.parameters.aspect_ratio, 'auto');
  const reference = duration => convert('xai/grok-imagine-video/reference-to-video', { reference_image_urls: images, duration });
  assert.equal((await reference(1)).out.request.parameters.duration, 1);
  assert.equal((await reference(1.5)).code, 1);
  const video = { duration: 5, resolution: '1080p' };
  assert.equal((await convert('xai/grok-imagine-video/v1.5/lite/text-to-video', video)).out.request.parameters.resolution, '1080p');
  assert.equal((await convert('xai/grok-imagine-video/text-to-video', video)).code, 1);
});

test('keeps Seedream auto sizes within the source endpoint tiers', async () => {
  const edit = (endpoint, image_size) => run([endpoint, '--json', JSON.stringify({ prompt: 'a river', image_urls: ['https://example.com/a.png'], image_size })]);
  const v55 = 'bytedance/seedream/v5.5/edit';
  const v45 = 'fal-ai/bytedance/seedream/v4.5/edit';
  assert.deepEqual((await edit(v55)).out.request.parameters, { aspect_ratio: 'auto', background: 'auto', resolution: '2K' });
  assert.deepEqual((await edit(v55, 'auto_1.5K')).out.request.parameters, { aspect_ratio: 'auto', background: 'auto', resolution: '1.5K' });
  assert.deepEqual((await edit(v45, 'auto_4K')).out.request.parameters, { aspect_ratio: 'auto', resolution: '4K' });
  for (const [endpoint, size] of [[v55, 'auto_3K'], [v55, 'auto_4K'], [v45, 'auto'], ['alibaba/qwen-image-2.1/edit', 'auto_1K']]) {
    const result = await edit(endpoint, size);
    assert.equal(result.code, 1);
    assert.equal(result.out.request, undefined);
    assert.ok(result.out.errors.some(e => e.field === 'image_size'));
  }
});

test('sound effects require an explicit duration and preserve fal controls', async () => {
  for (const [endpoint, max] of [['fal-ai/elevenlabs/sound-effects/v2', 22], ['elevenlabs/sound-effects/v3', 30]]) {
    const convert = body => run([endpoint, '--json', JSON.stringify({ text: 'Rain', ...body })]);
    const { code, out } = await convert({ duration_seconds: 1.001, loop: true, prompt_influence: 0 });
    assert.equal(code, 0, JSON.stringify(out?.errors));
    assert.deepEqual(out.request.parameters, { duration: 1.001, loop: true, prompt_influence: 0 });
    assert.deepEqual((await convert({ duration_seconds: max })).out.request.parameters, { duration: max, loop: false, prompt_influence: 0.3 });
    for (const input of [{}, { duration_seconds: max + 0.001 }, { duration_seconds: 0.5001 }, { duration_seconds: 5, prompt_influence: 1.1 }, { duration_seconds: 5, loop: 'true' }, { duration_seconds: 5, text: ' ' }]) {
      const bad = await convert(input);
      assert.equal(bad.code, 1);
      assert.equal(bad.out.request, undefined);
    }
  }
});

test('quotes each translated operation on its own route', async t => {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) body += chunk;
    requests.push({ method: req.method, path: req.url, body: JSON.parse(body) });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ supply: { available: true }, expected_amount: '0.000500' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const env = { ...process.env, YIR_API_KEY: 'fixture-key', YIR_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  const voice = 'English_expressive_narrator';
  const speech = { prompt: 'Hello', voice_setting: { voice_id: voice }, output_format: 'url' };
  for (const [endpoint, body] of [
    ['meta/muse-image/text-to-image', { prompt: 'A red balloon', aspect_ratio: '1:1' }],
    ['bytedance/seedance-2.5/image-to-video', { prompt: 'a boat', image_url: 'https://example.com/a.png', duration: '5' }],
    ['google/lyria-4', { prompt: 'An acoustic folk guitar melody' }],
    ['fal-ai/minimax/speech-2.8-hd', speech],
    ['elevenlabs/sound-effects/v3', { text: 'Rain', duration_seconds: 0.5, loop: true, prompt_influence: 0.8 }],
  ]) {
    const { code, out } = await run([endpoint, '--json', JSON.stringify(body), '--quote'], env);
    assert.equal(code, 0, JSON.stringify(out));
    assert.deepEqual(out.quote, { available: true, expected_amount_usd: '0.000500', per_job: true });
  }
  assert.deepEqual(requests.map(({ method, path }) => [method, path]), [
    ['POST', '/v1/images/quotes'], ['POST', '/v1/videos/quotes'], ['POST', '/v1/audio/quotes'],
    ['POST', '/v1/audio/quotes'], ['POST', '/v1/audio/quotes'],
  ]);
  assert.deepEqual(requests[2].body, { model: 'google/lyria-4', input: { type: 'text', prompt: 'An acoustic folk guitar melody' }, parameters: {} });
  assert.deepEqual(requests[3].body, { model: 'minimax/speech-2.8-hd', input: { type: 'text', prompt: 'Hello' }, parameters: { voice } });
  assert.deepEqual(requests[4].body, { model: 'elevenlabs/sound-effects-v3', input: { type: 'text', prompt: 'Rain' }, parameters: { duration: 0.5, loop: true, prompt_influence: 0.8 } });
  const invalid = await run(['elevenlabs/sound-effects/v3', '--json', '{"text":"Rain"}', '--quote'], env);
  assert.equal(invalid.code, 1);
  assert.equal(invalid.out.errors[0].field, 'duration_seconds');

  const { code, out } = await run(['fal-ai/minimax/speech-2.8-hd', '--json', JSON.stringify({ ...speech, voice_setting: undefined }), '--quote'], env);
  assert.equal(code, 1);
  assert.equal(out.errors[0].field, 'voice_setting');
  assert.equal(requests.length, 5);
  const bg = await run(['openai/gpt-image-2.5/flare/text-to-image', '--json', JSON.stringify({ prompt: 'a ceramic mug', background: 'transparent' })]);
  assert.equal(bg.code, 0, JSON.stringify(bg.out));
  assert.equal(bg.out.request.parameters.background, 'transparent');
});

test('--quote sends the API Key only over https, or plain http to localhost', async t => {
  let requests = 0;
  const server = createServer((req, res) => { requests++; res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"supply":{"available":true},"expected_amount":"0.01"}'); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const body = JSON.stringify({ prompt: 'A red balloon', aspect_ratio: '1:1' });
  for (const base of ['http://example.invalid', `http://127.0.0.2:${server.address().port}`, 'not a url', 'https://user:pw@example.invalid', 'https://example.invalid/v?', 'https://example.invalid/v#']) {
    const { code, err } = await run(['meta/muse-image/text-to-image', '--json', body, '--quote'], { ...process.env, YIR_API_KEY: 'fixture-key', YIR_BASE_URL: base });
    assert.equal(code, 2, base);
    assert.match(err, /YIR_BASE_URL/);
  }
  assert.equal(requests, 0);
  // Without --quote nothing is sent, so the base URL is not checked.
  assert.equal((await run(['meta/muse-image/text-to-image', '--json', body], { ...process.env, YIR_BASE_URL: 'http://example.invalid' })).code, 0);
  const { code } = await run(['meta/muse-image/text-to-image', '--json', body, '--quote'], { ...process.env, YIR_API_KEY: 'fixture-key', YIR_BASE_URL: `http://localhost:${server.address().port}` });
  assert.equal(code, 0);
  assert.equal(requests, 1);
});

test('imports FLUX 3.1 Video Fast, Klein 4B and Recraft V4.1 using their own model IDs', async () => {
  for (const [endpoint, model, input, parameters] of [
    ['blackforestlabs/flux-3.1/fast/text-to-video', 'bfl/flux-3.1-video-fast', { duration: 6, resolution: '2160p' }, { duration: 6, resolution: '4K', aspect_ratio: 'auto' }],
    ['fal-ai/flux-2/klein/4b', 'bfl/flux-2-klein-4b', { seed: 0 }, { size: '1024x768', seed: 0 }],
    ['fal-ai/recraft/v4.1/text-to-image', 'recraft/recraft-v4.1', {}, { size: '1024x1024' }],
  ]) {
    const { code, out } = await run([endpoint, '--json', JSON.stringify({ prompt: 'a sailboat', ...input })]);
    assert.equal(code, 0);
    assert.equal(out.request.model, model);
    assert.deepEqual(out.request.parameters, parameters);
  }
  const unsupported = await run(['fal-ai/flux-2/klein/4b', '--json', JSON.stringify({ prompt: 'a sailboat', image_size: { width: 512, height: 384 } })]);
  assert.equal(unsupported.code, 1);
  assert.equal(unsupported.out.errors[0].field, 'image_size');
  const edit = await run(['fal-ai/flux-2/klein/4b/edit', '--json', JSON.stringify({ prompt: 'a sailboat', image_urls: ['https://example.com/boat.png'] })]);
  assert.equal(edit.code, 1);
  assert.equal(edit.out.errors[0].field, 'image_size');
});

test('Seedance 2.6 keeps the reference default and follows the clip on edits', async () => {
  for (const task of [undefined, 'editing', 'extension']) {
    const { code, out } = await run(['bytedance/seedance-2.6/reference-to-video', '--json', JSON.stringify({
      prompt: 'a boat at sea', video_urls: ['https://example.com/a.mp4'], task, duration: '5', resolution: '4k',
    })]);
    assert.equal(code, 0);
    assert.equal(out.request.model, 'bytedance/seedance-2.6');
    assert.equal(out.request.parameters.task_type, task === 'editing' ? 'edit' : task === 'extension' ? 'extend' : 'reference');
    assert.equal(out.request.parameters.duration, task === 'editing' ? 'auto' : 5);
    assert.equal(out.request.parameters.resolution, '4K');
  }
});

test('imports Muse text ratios and MAI edit canvases without overriding automatic edits', async () => {
  for (const [endpoint, input, expected] of [
    ['meta/muse-image/text-to-image', { aspect_ratio: '9:16' }, { aspect_ratio: '9:16' }],
    ['meta/muse-image/text-to-image', {}, { aspect_ratio: 'auto' }],
    ['meta/muse-image/edit', { image_urls: ['https://example.com/a.png'], aspect_ratio: '9:21' }, { aspect_ratio: '9:21' }],
    ['microsoft/mai-image-2.7/edit', { image_urls: ['https://example.com/a.png'], image_size: 'landscape_3_2' }, { aspect_ratio: '3:2', resolution: '1K' }],
    ['microsoft/mai-image-2.7/edit', { image_urls: ['https://example.com/a.png'] }, {}],
    ['microsoft/mai-image-2.7/flash/edit', { image_urls: ['https://example.com/a.png'], image_size: 'landscape_16_9', resolution: '2K' }, { aspect_ratio: '16:9', resolution: '2K' }],
    ['microsoft/mai-image-2.7/edit', { image_urls: ['https://example.com/a.png'], image_size: { width: 1440, height: 2560 } }, { size: '1440x2560' }],
  ]) {
    const { code, out } = await run([endpoint, '--json', JSON.stringify({ prompt: 'a boat', ...input })]);
    assert.equal(code, 0, endpoint);
    assert.deepEqual(out.request.parameters, expected, endpoint);
  }
});

test('rejects automatic resolution with a fixed MAI preset before quoting', async () => {
  for (const endpoint of ['microsoft/mai-image-2.7/edit', 'microsoft/mai-image-2.7/flash/edit']) {
    const { code, out } = await run([endpoint, '--json', JSON.stringify({ prompt: 'a boat', image_urls: ['https://example.com/a.png'], image_size: 'landscape_16_9', resolution: 'auto' })]);
    assert.equal(code, 1, endpoint);
    assert.ok(out.errors.some(error => error.field === 'resolution'));
  }
});
