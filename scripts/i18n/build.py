# Junta scripts/i18n/es-*.json em src/lib/i18n-es.ts
import json, glob, os
os.chdir(os.path.join(os.path.dirname(__file__), '..', '..'))
d = {}
for f in sorted(glob.glob('scripts/i18n/es-*.json')):
    d.update(json.load(open(f, encoding='utf8')))
d = {k: v for k, v in d.items() if k != v}
open('src/lib/i18n-es.ts', 'w', encoding='utf8').write(
    '// Traducoes pt -> es da interface (chave = texto em portugues exatamente como aparece na tela).\n'
    '// Gerado a partir de scripts/i18n/es-*.json. Para acrescentar, edite os JSON e rode scripts/i18n/build.py.\n'
    'export const ES: Record<string, string> = ' + json.dumps(d, ensure_ascii=False, indent=0) + ';\n')
print(len(d), 'traducoes')
