#!/usr/bin/env python3
"""把 GitHub 提交单正文里的 json 参数块合并进 data/params_override.json。"""
import json, os, re, sys, datetime


def main():
    body_path = sys.argv[1] if len(sys.argv) > 1 else '-'
    issue_no = sys.argv[2] if len(sys.argv) > 2 else '?'
    body = sys.stdin.read() if body_path == '-' else open(body_path, encoding='utf-8', errors='replace').read()

    blocks = re.findall(r'```json\s*(.+?)```', body, re.S)
    if not blocks:
        print('NO_JSON_BLOCK')
        sys.exit(0)
    payload = None
    for b in blocks:
        try:
            payload = json.loads(b)
            break
        except Exception:
            continue
    if not isinstance(payload, dict):
        print('BAD_JSON')
        sys.exit(0)
    incoming = payload.get('params') or {}
    if not isinstance(incoming, dict) or not incoming:
        print('EMPTY_PARAMS')
        sys.exit(0)

    path = 'data/params_override.json'
    cur = {}
    if os.path.exists(path):
        try:
            cur = json.load(open(path, encoding='utf-8')) or {}
        except Exception:
            cur = {}
    merged = dict(cur.get('params') or {})
    changed = []
    for key, val in incoming.items():
        if not isinstance(val, dict):
            continue
        v = val.get('value')
        try:
            v = float(v) if v not in (None, '') else None
        except Exception:
            pass
        entry = {'value': v, 'state': val.get('state') or 'estimated',
                 'source': val.get('source') or ('GitHub submit #' + str(issue_no))}
        if merged.get(key) != entry:
            changed.append(key)
        merged[key] = entry
    if not changed:
        print('NO_CHANGE')
        sys.exit(0)
    ts = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime('%Y-%m-%dT%H:%M:%S+08:00')
    out = {'params': merged, 'updated_at': ts, 'reviewer': 'GitHub writeback issue #%s' % issue_no}
    os.makedirs('data', exist_ok=True)
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('APPLIED', ','.join(changed))


if __name__ == '__main__':
    main()
