#!/usr/bin/env python3
"""Run the SKILL.md bash blocks against the curl stub. Usage: run_tests.py SKILL.md"""
import json, os, re, subprocess, sys, tempfile, shutil
here = os.path.dirname(os.path.abspath(__file__))
text = open(sys.argv[1], encoding='utf-8').read()
how = text[text.index('## How It Works'):text.index('### 5. Report')]
blocks = re.findall(r'```bash\n(.*?)```', how, re.S)
assert len(blocks) == 5, len(blocks)
STEP1, QUOTE, PREP, SEND, WAIT = blocks

def run(fault='', order=(STEP1, QUOTE, PREP, SEND, WAIT)):
    d = tempfile.mkdtemp(); state = os.path.join(d, 'state'); os.mkdir(state)
    script = '\n'.join(order)
    env = dict(os.environ, PATH=here + ':' + os.environ['PATH'], YIR_API_KEY='yir_sk_mock', STUB_STATE=state, YIR_FAULT=fault, TMPDIR=d)
    r = subprocess.run(['bash', '-c', script], cwd=d, env=env, capture_output=True, text=True, timeout=120)
    calls = [json.loads(l) for l in open(os.path.join(state, 'calls.jsonl'))] if os.path.exists(os.path.join(state, 'calls.jsonl')) else []
    out = os.listdir(os.path.join(d, 'yir-output')) if os.path.isdir(os.path.join(d, 'yir-output')) else []
    shutil.rmtree(d)
    return r, calls, out

def ops(calls): return [c['op'] for c in calls]
failures = []
def check(name, cond, r):
    print(('PASS ' if cond else 'FAIL ') + name)
    if not cond: failures.append(name); print(r.stderr[-1200:])

# 1. Success flow
r, calls, out = run()
sub = [c for c in calls if c['op'] == 'submit']
check('success: seven requests in order', ops(calls) == ['models', 'contract', 'quote', 'submit', 'status', 'job', 'download'], r)
check('success: one submit with Idempotency-Key and max_cost', len(sub) == 1 and sub[0]['idem'] and sub[0]['body'].get('max_cost') == '0.05', r)
check('success: gateway calls carry the key, download does not', all(c['auth'] for c in calls if c['op'] != 'download') and not [c for c in calls if c['op'] == 'download'][0]['auth'], r)
check('success: file saved, no yir: errors', out == ['a.png'] and 'yir:' not in r.stderr, r)
check('success: documented Job envelopes carry "error": null and are accepted', '"error": null' in r.stdout and 'Submitted Job 123' in r.stdout, r)

BAD = ['transport', 'http500', 'http404', 'http500html', 'malformed', 'empty', 'null', 'array', 'missing', 'error200']
# 2. Model list / contract failures never reach quote or submit
for op in ['models', 'contract']:
    for k in BAD:
        r, calls, out = run(f'{op}:{k}')
        stop = 'quote' not in ops(calls) if op == 'contract' else True
        check(f'{op}:{k} -> no submit, message', 'submit' not in ops(calls) and stop and 'yir:' in r.stderr, r)
# 3. Quote failures never reach submit
for k in BAD + ['unavailable']:
    r, calls, out = run(f'quote:{k}')
    check(f'quote:{k} -> no submit', 'submit' not in ops(calls) and 'yir:' in r.stderr, r)
# 4. Invalid submit responses never reach polling; only a documented 4xx rejection is not an unknown outcome
for k in BAD:
    r, calls, out = run(f'submit:{k}')
    unknown = k != 'http404'
    check(f'submit:{k} -> one submit, no polling, ' + ('unknown outcome' if unknown else 'rejection'),
          ops(calls).count('submit') == 1 and 'status' not in ops(calls) and 'job' not in ops(calls) and 'yir:' in r.stderr
          and (('submission outcome unknown' in r.stderr) == unknown), r)
# 5. Unknown outcome (no response, 5xx, or an accepted 202 that cannot be read): rerunning only the send
#    block reuses the same body and key, gets one logical Job and never raises max_cost
for k in ['transport', 'http500', 'empty', 'malformed', 'missing', 'null']:
    r, calls, out = run(f'submit:{k}-once', order=(STEP1, QUOTE, PREP, SEND, SEND, WAIT))
    sub = [c for c in calls if c['op'] == 'submit']
    check(f'submit:{k} then resend -> same key and body, cap unchanged, one Job, file saved',
          len(sub) == 2 and sub[0]['idem'] == sub[1]['idem'] and sub[0]['body'] == sub[1]['body']
          and all(c['body'].get('max_cost') == '0.05' for c in sub) and ops(calls).count('job') == 1 and out == ['a.png'], r)
# 5b. A Job that ends "failed" (HTTP 200, error object) reaches the caller with its error, charge and Job ID
r, calls, out = run('status:failedjob,job:failedjob')
check('terminal failed Job -> reported with error, charge and id; no resubmit, no download',
      ops(calls).count('submit') == 1 and 'download' not in ops(calls) and out == [] and 'yir:' not in r.stderr
      and '"YIR_PROVIDER_FAILED"' in r.stdout and '"charged": "0.01"' in r.stdout and '"id": "123"' in r.stdout, r)
# 6. Polling / final read / download failures never resubmit
for k in BAD:
    # no response, 5xx and unreadable 2xx bodies are retried up to 5 times in a row; other failures stop at once
    tries = 5 if k in ('transport', 'http500', 'http500html', 'malformed', 'empty', 'null', 'array') else 1
    r, calls, out = run(f'status:{k}')
    check(f'status:{k} -> stops after {tries} poll(s), no resubmit, no download', ops(calls).count('submit') == 1 and ops(calls).count('status') == tries and out == [] and 'yir:' in r.stderr and 'do not resubmit' in r.stderr, r)
for k in ['transport', 'http500', 'http500html']:
    r, calls, out = run(f'status:{k}-once')
    check(f'status:{k} once -> polls again, one submit, file saved', ops(calls).count('submit') == 1 and ops(calls).count('status') == 2 and out == ['a.png'], r)
for k in BAD:
    r, calls, out = run(f'job:{k}')
    check(f'job:{k} -> no resubmit, no download', ops(calls).count('submit') == 1 and 'download' not in ops(calls) and 'yir:' in r.stderr, r)
r, calls, out = run('download:http403')
check('download:http403 -> message, no resubmit', ops(calls).count('submit') == 1 and out == [] and 'do not resubmit' in r.stderr, r)
print(f'\n{len(failures)} failed' if failures else '\nall passed')
sys.exit(1 if failures else 0)
