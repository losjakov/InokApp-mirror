#!/usr/bin/env python3
"""webview_provider.py - cloud_53: the system's list of WebView packages (framework-res.apk, res/xml/config_webview_packages.xml) with the image's
own WebView replaced by `new`; everything else byte for byte (the resource table keeps its place and alignment). Used by
scripts/emu_engine25.sh inside a throw-away emulator only.
  python3 -I scripts/webview_provider.py <framework-res.apk> <out.apk> <new package>
"""
import struct
import sys
import zipfile
import zlib

ENTRY = 'res/xml/config_webview_packages.xml'
STOCK = ('com.android.webview', 'com.google.android.webview')  # AOSP's image, the google_apis image


def rename(body, new):
    """The first stock name in the binary XML's string pool becomes `new`, in place: the length prefix changes, a shorter name is padded."""
    for old in STOCK:
        for enc, pre in (('utf-8', lambda s: bytes([len(s), len(s)])), ('utf-16-le', lambda s: struct.pack('<H', len(s)))):
            a, b = pre(old) + old.encode(enc), pre(new) + new.encode(enc)
            if a in body and len(b) <= len(a):
                return old, body.replace(a, b + bytes(len(a) - len(b)), 1)
    raise SystemExit(f'{ENTRY} names none of {STOCK}')


def patch(src, dst, new):
    with zipfile.ZipFile(src) as z:
        body, cd, was = z.read(ENTRY), z.start_dir, z.getinfo(ENTRY).compress_size
    old, changed = rename(body, new)
    raw = open(src, 'rb').read()
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    data = c.compress(changed) + c.flush()
    crc, name = zlib.crc32(changed), ENTRY.encode()
    # the new entry stands where the central directory began, the directory after it; no other entry moves
    local = struct.pack('<4sHHHHHIIIHH', b'PK\3\4', 20, 0, 8, 0, 0x3A21, crc, len(data), len(changed), len(name), 0) + name + data
    d = bytearray(raw[cd:])
    at = 0
    while d[at:at + 4] == b'PK\1\2':
        n, x, k = struct.unpack('<HHH', d[at + 28:at + 34])
        if bytes(d[at + 46:at + 46 + n]) == name:
            struct.pack_into('<HHH', d, at + 6, 20, 0, 8)
            struct.pack_into('<III', d, at + 16, crc, len(data), len(changed))
            struct.pack_into('<I', d, at + 42, cd)
        at += 46 + n + x + k
    end = d.rindex(b'PK\5\6')
    struct.pack_into('<I', d, end + 16, cd + len(local))
    with open(dst, 'wb') as h:
        h.write(raw[:cd] + local + bytes(d))
    with zipfile.ZipFile(dst) as z:
        if z.testzip() is not None or z.read(ENTRY) != changed:
            raise SystemExit('the patched archive does not read back')
    return old, new, was, len(data)


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    print('provider list patched: %s -> %s (%d -> %d bytes)' % patch(*sys.argv[1:]))
