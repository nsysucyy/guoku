#!/usr/bin/env python3
"""楷體只留遊戲用得到的字。加了文字要重跑（npm run build 會檢查）。
原始字型：芫荽 Iansui（SIL OFL 1.1，照教育部標準字形），放在 tools/font-src/Iansui.ttf：
https://github.com/google/fonts/tree/main/ofl/iansui
不要換成霞鶩文楷 TC：它是舊字形，「清、即、為」會變成「淸、卽、爲」。"""
import glob, os, subprocess, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
text = ''.join(open(f, encoding='utf-8').read() for f in sorted(glob.glob(root + '/src/**/*.js', recursive=True)) + [root + '/src/index.html'])
chars = {c for c in text if ord(c) > 0x2000} | {chr(c) for c in range(0x20, 0x7f)}
if '--check' in sys.argv:
    from fontTools.ttLib import TTFont
    have = set(TTFont(root + '/src/fonts/kai.woff2').getBestCmap())
    miss = {c for c in chars if '\u4e00' <= c <= '\u9fff' and ord(c) not in have}
    if miss: sys.exit('字型缺字，請重跑 tools/font.py：' + ''.join(sorted(miss)))
    print('字型齊全'); sys.exit()
os.makedirs(root + '/src/fonts', exist_ok=True)
tmp = root + '/tools/font-src/chars.txt'
open(tmp, 'w', encoding='utf-8').write(''.join(sorted(chars)))
out = root + '/src/fonts/kai.woff2'
subprocess.run([sys.executable, '-m', 'fontTools.subset', root + '/tools/font-src/Iansui.ttf', '--text-file=' + tmp, '--flavor=woff2', '--output-file=' + out, '--layout-features=vert,vrt2,kern', '--no-hinting'], check=True)
print(out, os.path.getsize(out) // 1024, 'KB', len(chars), '字')
