import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const script = fileURLToPath(new URL('./yir.mjs', import.meta.url));

// A mock gateway that records every request (URL and Authorization header) and answers a minimal job flow.
// RESULT=expired|empty makes a succeeded Job deliver no downloadable file.
async function gateway(t) {
  const dir = await mkdtemp(join(tmpdir(), 'yir-hardening-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const mock = join(dir, 'mock.mjs');
  const calls = join(dir, 'calls');
  await writeFile(mock, `
  import {appendFile} from 'node:fs/promises';
  globalThis.fetch = async (url, opts={}) => {
    const u = new URL(url); const p = u.pathname;
    await appendFile(process.env.CALLS, JSON.stringify({url: String(url), auth: opts.headers?.Authorization ?? null, idem: opts.headers?.['Idempotency-Key'] ?? null})+'\\n');
    let data;
    if (p === '/v1/models') data = {models: []};
    else if (p.includes('/models/')) data = {operations:[{operation:'generate_image',input_modes:['text'],parameters:[]}]};
    else if (p.endsWith('/generations') && process.env.SUBMIT_ERROR) return new Response(JSON.stringify({error:{code:process.env.SUBMIT_ERROR, message:'mock rejection', action:'contact_support', retryable:false}}), {status:403});
    else if (p.endsWith('/generations')) data = {id:'7', status:'queued'};
    else if (p.endsWith('/status')) data = {status:'succeeded'};
    else if (p.startsWith('/v1/jobs/')) {
      const result = process.env.RESULT === 'expired' ? {availability:'expired'} : process.env.RESULT === 'empty' ? {availability:'available', files:[]} : {availability:'available', files:[{url:'https://mock/asset', media_type:'image/png'}]};
      data = {id:p.split('/').at(-1), status:'succeeded', billing:{status:'settled', total_charged_by_yir:'0.01'}, result};
    }
    else if (p === '/asset') return new Response('png');
    else throw Error('unexpected '+p);
    return new Response(JSON.stringify(data));
  };`);
  const run = async (args, env = {}) => {
    let r;
    try { r = await exec(process.execPath, ['--import', pathToFileURL(mock).href, script, ...args], { env: { ...process.env, YIR_API_KEY: 'yir_sk_mock', YIR_BASE_URL: 'https://mock', CALLS: calls, ...env } }); r.code = 0; }
    catch (e) { r = e; }
    const sent = (await readFile(calls, 'utf8').catch(() => '')).trim();
    await rm(calls, { force: true });
    return { ...r, calls: sent ? sent.split('\n').map(JSON.parse) : [] };
  };
  return { dir, run };
}

test('YIR_BASE_URL must be https; plain http only for localhost, 127.0.0.1 or [::1]', async t => {
  const g = await gateway(t);
  for (const base of ['http://example.com', 'http://gateway.yir.ai', 'http://10.0.0.5:8080', 'ftp://mock', 'not a url', 'https://user:pw@mock', 'https://mock?x=1', 'https://mock/prefix?', 'https://mock/prefix#', 'https://user:SECRET@[invalid']) {
    for (const args of [['models'], ['image', '-m', 'test/image', '--prompt', 'cat', '--out', g.dir], ['job', '7'], ['quote', 'image', '-m', 'test/image', '--prompt', 'cat']]) {
      const r = await g.run(args, { YIR_BASE_URL: base });
      assert.equal(r.code, 2, `${base} ${args[0]}`);
      assert.match(r.stderr, /YIR_BASE_URL/);
      assert.doesNotMatch(r.stderr, /SECRET|user:pw/, 'credentials in the base URL are never echoed');
      assert.deepEqual(r.calls, [], `${base} ${args[0]} must send nothing`);
    }
  }
  assert.match((await g.run(['models'], { YIR_BASE_URL: 'http://example.com' })).stderr, /must use https:\/\/.*got http:\/\/example\.com/);
  for (const base of ['https://mock', 'http://localhost:8787', 'http://127.0.0.1:8787', 'http://[::1]:8787', 'HTTP://LOCALHOST']) {
    const r = await g.run(['models'], { YIR_BASE_URL: base });
    assert.equal(r.code, 0, `${base}: ${r.stderr}`);
    assert.equal(r.calls.length, 1);
    assert.equal(r.calls[0].auth, 'Bearer yir_sk_mock');
  }
});

test('--timeout must be finite, positive and at most 24 hours', async t => {
  const g = await gateway(t);
  for (const value of ['Infinity', '-Infinity', '1e309', '86401', '0', '-5', 'abc', 'NaN']) {
    const r = await g.run(['job', '7', '--wait', `--timeout=${value}`]);
    assert.equal(r.code, 2, value);
    assert.match(r.stderr, /--timeout must be a positive number of seconds, at most 86400/);
    assert.deepEqual(r.calls, [], value);
  }
  const ok = await g.run(['job', '7', '--wait', '--timeout', '86400', '--out', g.dir]);
  assert.equal(ok.code, 0, ok.stderr);
});

test('extra positional arguments are a usage error before any request', async t => {
  const g = await gateway(t);
  for (const [args, extra] of [
    [['image', '-m', 'test/image', '--prompt', 'a', 'red', 'fox'], 'red'],
    [['video', '-m', 'test/video', 'oops', '--prompt', 'waves'], 'oops'],
    [['audio', '-m', 'test/music', '--prompt', 'lofi', 'extra'], 'extra'],
    [['3d', '-m', 'test/mesh', '--prompt', 'chair', 'extra'], 'extra'],
    [['models', 'image'], 'image'],
    [['model', 'test/image', 'extra'], 'extra'],
    [['quote', 'image', 'extra', '-m', 'test/image', '--prompt', 'cat'], 'extra'],
    [['job', '7', '8'], '8'],
    [['cancel', '7', '8'], '8'],
    [['batch', 'plan.json', 'more.json'], 'more.json'],
  ]) {
    const r = await g.run(args);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.stderr, new RegExp(`unexpected argument "${extra.replace('.', '\\.')}" for ${args[0]}`));
    assert.deepEqual(r.calls, [], args.join(' '));
  }
});

test('a succeeded Job that saves no result file exits 1 with the reason', async t => {
  const g = await gateway(t);
  for (const result of ['expired', 'empty']) {
    const out = join(g.dir, result);
    const r = await g.run(['image', '-m', 'test/image', '--prompt', 'cat', '--out', out], { RESULT: result });
    assert.equal(r.code, 1, result);
    const summary = JSON.parse(r.stdout);
    assert.equal(summary.status, 'succeeded');
    assert.equal(summary.id, '7');
    assert.deepEqual(summary.files, []);
    assert.match(summary.message, /no result file was saved/);
    assert.match(summary.message, result === 'expired' ? /availability is expired with 0 file/ : /availability is available with 0 file/);
    assert.match(r.stderr, /error: Job succeeded but no result file was saved/);
    // The Job is terminal, so its pending record is gone and nothing was written as a result.
    assert.deepEqual((await readdir(out).catch(() => [])).filter(n => n !== '.yir-pending'), []);
    assert.deepEqual(await readdir(join(out, '.yir-pending')).catch(() => []), []);
    const job = await g.run(['job', '7', '--download', '--out', out], { RESULT: result });
    assert.equal(job.code, 1);
    assert.match(JSON.parse(job.stdout).message, /no result file was saved/);
  }
  const ok = await g.run(['image', '-m', 'test/image', '--prompt', 'cat', '--out', join(g.dir, 'ok'), '--name', 'cat']);
  assert.equal(ok.code, 0, ok.stderr);
  const summary = JSON.parse(ok.stdout);
  assert.equal(summary.message, undefined);
  assert.match(summary.files[0].path, /cat\.png$/);
});

test('a damaged pending record stops the command instead of submitting a second paid Job', async t => {
  const g = await gateway(t);
  const out = join(g.dir, 'pending');
  const args = ['image', '-m', 'test/image', '--prompt', 'cat', '--out', out, '--no-wait'];
  const first = await g.run(args);
  assert.equal(first.code, 0, first.stderr);
  // The record is written through a temporary file and renamed, so only the final record remains.
  const names = await readdir(join(out, '.yir-pending'));
  assert.equal(names.length, 1);
  assert.match(names[0], /^[0-9a-f]{32}\.json$/);
  const record = join(out, '.yir-pending', names[0]);
  assert.equal(JSON.parse(await readFile(record, 'utf8')).job_id, '7');
  await writeFile(record, '{"idempotency_key": "abc", "bo');
  const again = await g.run(args);
  assert.equal(again.code, 2);
  assert.match(again.stderr, /cannot read pending record .*it may belong to a submitted Job/);
  assert.deepEqual(again.calls.filter(c => c.url.endsWith('/generations')), [], 'no second submit');
  assert.equal(await readFile(record, 'utf8'), '{"idempotency_key": "abc", "bo', 'the damaged record is kept for inspection');
});

test('concurrent runs of the same command share one Idempotency-Key and never collide on the pending record', async t => {
  const g = await gateway(t);
  const out = join(g.dir, 'concurrent');
  const args = ['image', '-m', 'test/image', '--prompt', 'cat', '--out', out, '--no-wait'];
  // All runs log to one file the runner does not clear, so every request is kept.
  const calls = join(g.dir, 'concurrent-calls');
  const runs = await Promise.all(Array.from({ length: 6 }, () => g.run(args, { CALLS: calls })));
  for (const r of runs) {
    assert.equal(r.code, 0, r.stderr);
    assert.doesNotMatch(r.stderr ?? '', /ENOENT|EPERM|EACCES|EBUSY|rename|cannot read/, r.stderr);
  }
  const names = await readdir(join(out, '.yir-pending')).catch(() => []);
  assert.deepEqual(names.filter(n => n.endsWith('.tmp')), [], 'no temporary file is left behind');
  // Whichever run saved its record first, every submit carries that one Idempotency-Key, so the gateway makes one Job.
  const submits = (await readFile(calls, 'utf8')).trim().split('\n').map(JSON.parse).filter(c => c.url.endsWith('/generations'));
  assert.ok(submits.length >= 1);
  assert.equal(new Set(submits.map(c => c.idem)).size, 1, 'all submits share one Idempotency-Key');
});

test('YIR_ACCOUNT_RESTRICTED hint matches SKILL.md: reserved, do not retry', async t => {
  const g = await gateway(t);
  const r = await g.run(['image', '-m', 'test/image', '--prompt', 'cat', '--out', join(g.dir, 'restricted')], { SUBMIT_ERROR: 'YIR_ACCOUNT_RESTRICTED' });
  assert.equal(r.code, 1);
  const out = JSON.parse(r.stdout);
  assert.equal(out.error.code, 'YIR_ACCOUNT_RESTRICTED');
  assert.match(out.hint, /^Reserved and not currently returned; content safety rejections fail only that Job\. Do not retry/);
  assert.doesNotMatch(out.hint, /paused/);
  const skill = await readFile(fileURLToPath(new URL('../SKILL.md', import.meta.url)), 'utf8');
  assert.match(skill, /`YIR_ACCOUNT_RESTRICTED`: reserved and not currently returned; content safety rejections fail only that Job/);
});

test('help states which commands write a full sidecar and how failures are reported', async () => {
  const { stdout } = await exec(process.execPath, [script, '--help']);
  assert.match(stdout, /Generation and batch commands write a <name>\.json sidecar/);
  assert.match(stdout, /`job <id> --download` saves the result again, but its sidecar has only the Job's own/);
  assert.match(stdout, /API failures print \{"error"/);
  assert.match(stdout, /local failures \(upload,\s+download, files\) print "error: \.\.\." on stderr/);
});
