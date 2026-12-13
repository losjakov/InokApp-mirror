#!/usr/bin/env python3
"""backup_rules.py - cloud_49 (A-232 (1), SPEC T1): the Android backup rules against what the device REALLY holds.

  python3 -I scripts/backup_rules.py check <ls-listing.txt>   -> the rules' included names that the device does NOT hold (the main
                                                                   database and the Preferences file must exist; -journal / -wal / -shm
                                                                   may be absent - SQLite makes them only while writing); exit 1 if any
  python3 -I scripts/backup_rules.py tar <backup.tar>          -> the files inside a LocalTransport full backup, one per line, + a verdict
                                                                   line: every file is an included one (exit 1 otherwise)
  python3 -I scripts/backup_rules.py --self-test

The listing = `ls -la` of databases/ shared_prefs/ files/ ... with «== <dir>» headers (scripts/emu_backup.sh writes it).
Both rule files (backup_rules.xml for Android 8-11, data_extraction_rules.xml cloud-backup AND device-transfer for 12+) must name the SAME
set - a drift between them is a failure here, before any device run.
"""
import io
import os
import sys
import tarfile
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'xml')
DIRS = {'database': 'databases', 'sharedpref': 'shared_prefs', 'file': 'files', 'root': '', 'external': 'external'}
OPTIONAL = ('-journal', '-wal', '-shm')


def includes(xml_text):
    """{section: set of 'dir/name'} for <full-backup-content> (section '') or <data-extraction-rules> (cloud-backup / device-transfer)."""
    root = ET.fromstring(xml_text)
    out = {}
    secs = [('', root)] if root.tag == 'full-backup-content' else [(s.tag, s) for s in root]
    for name, sec in secs:
        out[name] = {f"{DIRS[i.get('domain')]}/{i.get('path')}" for i in sec.findall('include')}
    return out


def rule_sets():
    with open(os.path.join(RES, 'backup_rules.xml'), encoding='utf-8') as f:
        old = includes(f.read())
    with open(os.path.join(RES, 'data_extraction_rules.xml'), encoding='utf-8') as f:
        new = includes(f.read())
    return old, new


def one_set(old, new):
    """the single include set all three sections share; a ValueError names the drift"""
    sets = {'backup_rules': old.get(''), 'cloud-backup': new.get('cloud-backup'), 'device-transfer': new.get('device-transfer')}
    if any(v is None or not v for v in sets.values()):
        raise ValueError(f'a section is missing or empty: {sorted(k for k, v in sets.items() if not v)}')
    first = sets['backup_rules']
    for k, v in sets.items():
        if v != first:
            raise ValueError(f'{k} differs from backup_rules: {sorted(v ^ first)}')
    return first


def listing(text):
    """'dir/name' of every file in an `ls -la` listing with «== <dir>» headers"""
    have, cur = set(), ''
    for line in text.splitlines():
        if line.startswith('== '):
            cur = line[3:].strip().strip('/')
            continue
        parts = line.split()
        if len(parts) >= 8 and line[:1] in '-l':
            have.add(f'{cur}/{parts[-1]}')
    return have


def check(rules, have):
    """the included names the device lacks (optional SQLite side files skipped)"""
    return sorted(r for r in rules if r not in have and not r.endswith(OPTIONAL))


def tar_names(data):
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        return [m.name for m in t.getmembers() if m.isfile()]


def tar_verdict(names, rules):
    """files of the backup that are NOT one of the included names (Android's tar puts them under apps/<pkg>/{db,sp,f}/ + _manifest, + _meta on API 34)"""
    short = {'db': 'databases', 'sp': 'shared_prefs', 'f': 'files', 'r': ''}
    bad = []
    for n in names:
        p = n.split('/')
        if len(p) >= 3 and p[0] == 'apps' and p[-1] not in ('_manifest', '_meta'):  # Backup Manager's own entries (API 34 adds _meta)
            rel = f"{short.get(p[2], p[2])}/{'/'.join(p[3:])}"
            if rel not in rules:
                bad.append(n)
    return bad


def self_test():
    old, new = rule_sets()
    rules = one_set(old, new)
    assert 'databases/inok_userSQLite.db' in rules and 'shared_prefs/CapacitorStorage.xml' in rules, rules
    assert not any(r.startswith('databases/inokSQLite') for r in rules), 'the directory db must never be included'
    # a drift between the files is red
    try:
        one_set(old, {**new, 'device-transfer': new['cloud-backup'] - {'shared_prefs/CapacitorStorage.xml'}})
        raise AssertionError('drift not caught')
    except ValueError:
        pass
    ls = '== databases\n-rw-rw---- 1 u0 u0 4096 2026-12-13 10:00 inokSQLite.db\n-rw-rw---- 1 u0 u0 8192 2026-12-13 10:00 inok_userSQLite.db\n' \
         '== shared_prefs\n-rw-rw---- 1 u0 u0 300 2026-12-13 10:00 CapacitorStorage.xml\n'
    assert check(rules, listing(ls)) == [], check(rules, listing(ls))
    assert check(rules, listing(ls.replace('inok_userSQLite.db', 'inok_user.db'))) == ['databases/inok_userSQLite.db']
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w') as t:
        for n in ['apps/info.inok.app/_manifest', 'apps/info.inok.app/_meta', 'apps/info.inok.app/db/inok_userSQLite.db', 'apps/info.inok.app/sp/CapacitorStorage.xml']:
            ti = tarfile.TarInfo(n); ti.size = 1; t.addfile(ti, io.BytesIO(b'x'))
    assert tar_verdict(tar_names(buf.getvalue()), rules) == []
    assert tar_verdict(['apps/info.inok.app/db/inokSQLite.db'], rules) == ['apps/info.inok.app/db/inokSQLite.db']
    print(f'backup_rules self-test: PASS ({len(rules)} included names, the three sections equal, drift / wrong name / foreign file RED)')


def main(argv):
    if argv[:1] == ['--self-test']:
        self_test()
        return 0
    rules = one_set(*rule_sets())
    if argv[:1] == ['check'] and len(argv) == 2:
        with open(argv[1], encoding='utf-8', errors='replace') as f:
            miss = check(rules, listing(f.read()))
        print(f"rules vs device: {'ok' if not miss else 'MISSING ' + ' '.join(miss)} (included: {' '.join(sorted(rules))})")
        return 1 if miss else 0
    if argv[:1] == ['tar'] and len(argv) == 2:
        with open(argv[1], 'rb') as f:
            data = f.read()
        try:
            names = tar_names(data)
        except tarfile.TarError as e:
            print(f'backup files: not readable as tar ({len(data)} b: {e}) - the size line stands, the list is not proved')
            return 3
        for n in names:
            print(n)
        bad = tar_verdict(names, rules)
        print(f"backup files: {len(names)}; not included by the rules: {'none' if not bad else ' '.join(bad)}")
        return 1 if bad else 0
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
