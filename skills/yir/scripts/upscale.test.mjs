import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const script = fileURLToPath(new URL('./yir.mjs', import.meta.url));

// Upscale: 1-14 images, one output each, no prompt; the request uses input.type "upscale".
test('--upscale quotes an upscale request without a prompt', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'yir-upscale-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const mock = join(dir, 'mock.mjs');
  const body = join(dir, 'body.json');
  await writeFile(mock, `
  import {writeFile} from 'node:fs/promises';
  globalThis.fetch = async (url, opts={}) => {
    const p = new URL(url).pathname;
    let data;
    if (p.includes('/models/')) data = {operations:[{operation:'generate_image',input_modes:['text','image']},{operation:'generate_image',input_modes:['upscale'],parameters:[{name:'resolution',type:'string',required:true,default:'2K',values:['2K','4K','8K']}]}]};
    else if (p.endsWith('/quotes')) { await writeFile(process.env.BODY, opts.body); data = {model:'google/nano-banana-3',operation:'generate_image',input_mode:'upscale',parameters:{resolution:'4K'},estimated_cost:'0.28'}; }
    else throw Error('unexpected '+p);
    return new Response(JSON.stringify(data));
  };`);
  const run = args => exec(process.execPath, ['--import', pathToFileURL(mock).href, script, ...args], { env: { ...process.env, YIR_API_KEY: 'mock', YIR_BASE_URL: 'https://mock', BODY: body } });
  const a = 'https://example.com/a.png', b = 'https://example.com/b.png';
  await run(['quote', 'image', '-m', 'google/nano-banana-3', '--upscale', '--image', a, '--image', b, '-p', 'resolution=4K']);
  const sent = JSON.parse(await readFile(body, 'utf8'));
  assert.equal(sent.input.type, 'upscale');
  assert.equal(sent.input.prompt, undefined);
  assert.deepEqual(sent.input.references.map(r => r.role), ['reference_image', 'reference_image']);
  assert.deepEqual(sent.parameters, { resolution: '4K' });
  for (const [args, message] of [
    [['--prompt', 'sharper', '--image', a], /takes no --prompt/],
    [[], /1-14 images/],
    [Array.from({ length: 15 }, (_, i) => ['--image', `https://example.com/${i}.png`]).flat(), /1-14 images/],
  ]) {
    await assert.rejects(run(['quote', 'image', '-m', 'google/nano-banana-3', '--upscale', ...args]), e => message.test(e.stderr));
  }
});
