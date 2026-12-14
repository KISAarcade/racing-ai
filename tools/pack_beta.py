# E:\KISA_racing_open\tools\pack_beta.py
# Builds BOTH:
#   1) dist/kisa_racing_toy.zip       (clean web bundle for Bilibili Toy / GitHub Pages)
#   2) dist/KISA_Racing_内测版.zip    (friend playtest zip with 1-click Windows installer & launcher)

import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'
DIST.mkdir(exist_ok=True)

WEB_FILES = [
    'index.html',
    'game.html',
    'README.md',
    'CREDITS.md',
    'LICENSE',
]
WEB_DIRS = ['css', 'js', 'assets', 'ai_codes']

BETA_EXTRA_FILES = [
    '1_一键安装(创建桌面图标).bat',
    '2_开始游戏.bat',
    '开始前必看.txt',
    'tools/local_server.ps1',
]

def iter_web_files():
    for f in WEB_FILES:
        p = ROOT / f
        if p.is_file():
            yield p, f
    for d in WEB_DIRS:
        dp = ROOT / d
        if not dp.is_dir():
            continue
        for p in sorted(dp.rglob('*')):
            if p.is_file():
                rel = p.relative_to(ROOT).as_posix()
                yield p, rel

def build_toy_zip():
    out = DIST / 'kisa_racing_toy.zip'
    cnt = 0
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for p, rel in iter_web_files():
            zf.write(p, rel)
            cnt += 1
    mb = out.stat().st_size / (1024 * 1024)
    print(f'[TOY]  Packaged {cnt} files -> {out} ({mb:.2f} MB)')

def build_beta_zip():
    out = DIST / 'KISA_Racing_内测版.zip'
    prefix = 'KISA_Racing_内测版/'
    cnt = 0
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for p, rel in iter_web_files():
            zf.write(p, prefix + rel)
            cnt += 1
        for f in BETA_EXTRA_FILES:
            p = ROOT / f
            if p.is_file():
                zf.write(p, prefix + f)
                cnt += 1
    mb = out.stat().st_size / (1024 * 1024)
    print(f'[BETA] Packaged {cnt} files -> {out} ({mb:.2f} MB)')

if __name__ == '__main__':
    build_toy_zip()
    build_beta_zip()
