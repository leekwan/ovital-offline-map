#!/usr/bin/env python3
"""
生成单文件内联版 ovital-offline.html
将 leaflet.css、leaflet.js、app.js 全部嵌入到 HTML 中，便于手机下载后拷到离线电脑使用。
"""
import re
from pathlib import Path

ROOT = Path('/workspace/ovital-web')
html = (ROOT / 'index.html').read_text(encoding='utf-8')

css = (ROOT / 'leaflet.css').read_text(encoding='utf-8')
js = (ROOT / 'leaflet.js').read_text(encoding='utf-8')
jszip = (ROOT / 'jszip.min.js').read_text(encoding='utf-8')
app = (ROOT / 'app.js').read_text(encoding='utf-8')

# 删除 leaflet.css 中引用 images/ 的 background-image（单文件无法带图片，但本界面不依赖默认图标）
css = re.sub(r'background-image:\s*url\(images/[^)]+\);?', 'background-image:none;', css)

html = html.replace('<link rel="stylesheet" href="leaflet.css" />', f'<style>{css}</style>')
html = html.replace('<script src="leaflet.js"></script>', f'<script>{js}</script>')
html = html.replace('<script src="jszip.min.js"></script>', f'<script>{jszip}</script>') if '<script src="jszip.min.js"></script>' in html else html
html = html.replace('<script src="app.js"></script>', f'<script>{app}</script>')

out = Path('/workspace/ovital-offline.html')
out.write_text(html, encoding='utf-8')
print(f'生成单文件：{out} 大小 {out.stat().st_size/1024:.1f} KB')
