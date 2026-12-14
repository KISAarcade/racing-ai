"""Package E:\\KISA_racing_open into a clean Bilibili Toy zip archive (dist/kisa_racing_toy.zip)."""
import os
import zipfile

ROOT = r'E:\KISA_racing_open'
OUT_DIR = os.path.join(ROOT, 'dist')
OUT_ZIP = os.path.join(OUT_DIR, 'kisa_racing_toy.zip')

EXCLUDE_DIRS = {'dist', 'tools', '.git', '__pycache__'}
EXCLUDE_FILES = {'视频简介_车模作者CC署名文本.txt'}

os.makedirs(OUT_DIR, exist_ok=True)
count = 0
with zipfile.ZipFile(OUT_ZIP, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIRS]
        for fn in filenames:
            if fn in EXCLUDE_FILES:
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, ROOT).replace('\\', '/')
            zf.write(full, rel)
            count += 1

index_sz = os.path.getsize(os.path.join(ROOT, 'index.html'))
zip_sz = os.path.getsize(OUT_ZIP)
print(f'Packaged {count} files -> {OUT_ZIP}')
print(f'index.html size: {index_sz / 1024:.2f} KB (limit <= 1024 KB) -> {"OK" if index_sz <= 1024*1024 else "OVER"}')
print(f'zip size:        {zip_sz / (1024*1024):.2f} MB (limit <= 50 MB)   -> {"OK" if zip_sz <= 50*1024*1024 else "OVER"}')
