import json, os, re
SRC = r'E:\KISA_racing_open\ai_codes\season1'
OUT = r'E:\KISA_racing_open\js\season1.js'
# team order must match TEAMS_CONFIG: claude, deepseek, gpt, gemini, grok, doubao
files = {
    'claude':   ['1Claude v1.txt', '2Claude.txt', '3Claude.txt'],
    'deepseek': ['1Deepseek.txt', '2Deepseek.txt', '3Deepseek.txt'],
    'gpt':      ['1GPT v1.txt', '2GPT.txt', '3GPT.txt'],
    'gemini':   ['1Gemini v1.txt', '2Gemini.txt', '2Gemini.txt'],  # Gemini kept its v2 code ("保持原代码")
    'grok':     ['1Grok v1.txt', '2Grok.txt', '3Grok.txt'],
    'doubao':   ['1豆包 v1.txt', '2豆包.txt', '3豆包.txt'],
}
models = {
    'claude': 'Claude Opus 5.5 (超高)', 'deepseek': 'DeepSeek V4 Pro (Max)', 'gpt': 'GPT-6.2 Astra (极高)',
    'gemini': 'Gemini 4 Carbon (High)', 'grok': 'Grok-4.7 (High)', 'doubao': 'doubao-seed-2-1-pro (Enabled)',
}
def load(fn):
    raw = open(os.path.join(SRC, fn), encoding='utf-8-sig', errors='ignore').read()
    i, j = raw.find('{'), raw.rfind('}')
    return json.loads(raw[i:j + 1])
season = {'id': 'season1', 'name': '第一届 AI 竞速之王', 'teams': {}}
for tid, fl in files.items():
    vers = []
    for v, fn in enumerate(fl, 1):
        d = load(fn)
        vers.append({'version': v, 'file': fn, 'principalQuote': d.get('principalQuote'), 'scriptNotes': d.get('scriptNotes'),
                     'cars': d.get('cars'), 'script': d.get('script')})
    season['teams'][tid] = {'model': models[tid], 'versions': vers}
js = ('// Auto-generated from ai_codes/season1/*.txt (the exact code each AI handed in for Season 1).\n'
      '// versions[2] = the final v3 used in the Season 1 Grand Prix and the 1000-race stats (Gemini kept its v2).\n'
      'window.KISA_SEASON1 = ' + json.dumps(season, ensure_ascii=False, indent=1) + ';\n')
open(OUT, 'w', encoding='utf-8').write(js)
print('wrote', OUT, len(js))
for tid, t in season['teams'].items():
    print(tid, [(v['version'], len(v['script'] or ''), [c['skill'] for c in (v['cars'] or [])]) for v in t['versions']])
