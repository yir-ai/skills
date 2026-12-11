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
# 4. Invalid submit responses never reach polling
for k in BAD:
    r, calls, out = run(f'submit:{k}')
    check(f'submit:{k} -> one submit, no polling', ops(calls).count('submit') == 1 and 'status' not in ops(calls) and 'job' not in ops(calls) and 'yir:' in r.stderr, r)
# 5. Unknown outcome: rerunning only the send block reuses body and key
for k in ['transport', 'http500']:
    r, calls, out = run(f'submit:{k}-once', order=(STEP1, QUOTE, PREP, SEND, SEND, WAIT))
    sub = [c for c in calls if c['op'] == 'submit']
    check(f'submit:{k} then resend -> same key and body, one Job, file saved', len(sub) == 2 and sub[0]['idem'] == sub[1]['idem'] and sub[0]['body'] == sub[1]['body'] and out == ['a.png'], r)
# 6. Polling / final read / download failures never resubmit
for k in BAD:
    if k in ('transport', 'http500', 'http500html'): continue  # retryable: covered by the -once cases below
    r, calls, out = run(f'status:{k}')
    check(f'status:{k} -> stops polling, no resubmit, no download', ops(calls).count('submit') == 1 and ops(calls).count('status') == 1 and out == [] and 'yir:' in r.stderr, r)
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
