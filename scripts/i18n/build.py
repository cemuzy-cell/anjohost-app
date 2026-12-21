# Junta scripts/i18n/es-*.json e en-*.json em src/lib/i18n-es.ts e src/lib/i18n-en.ts
import json, glob, os
os.chdir(os.path.join(os.path.dirname(__file__), '..', '..'))
for lang, nome in (('es', 'ES'), ('en', 'EN')):
    d = {}
    for f in sorted(glob.glob(f'scripts/i18n/{lang}-*.json')):
        d.update(json.load(open(f, encoding='utf8')))
    d = {k: v for k, v in d.items() if k != v}
    open(f'src/lib/i18n-{lang}.ts', 'w', encoding='utf8').write(
        f'// Traducoes pt -> {lang} da interface (chave = texto em portugues exatamente como aparece na tela).\n'
        f'// Gerado a partir de scripts/i18n/{lang}-*.json. Para acrescentar, edite os JSON e rode scripts/i18n/build.py.\n'
        f'export const {nome}: Record<string, string> = ' + json.dumps(d, ensure_ascii=False, indent=0) + ';\n')
    print(lang, len(d), 'traducoes')
