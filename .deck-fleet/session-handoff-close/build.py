# -*- coding: utf-8 -*-
import re, json, sys
sys.path.insert(0, '/tmp/claude-0/s/164460117883/scratchpad')
import data, docs
OUT = '/home/user/agentic-user-skills/skills/session-handoff-close/'
NAME = 'session-handoff-close'
LEN = len('/' + NAME)

def sub(pat, rep, s, flags=re.S, n=1):
    out, k = re.subn(pat, lambda m: rep if isinstance(rep, str) else rep(m), s, flags=flags)
    assert k >= n, ('no match', pat[:60])
    return out

ICONS = [
  # hand over: arrow out of a tab
  '<rect x="4" y="7" width="16" height="18" rx="2"/><path d="M14 16h14m-5-5 5 5-5 5"/>',
  # verify: check in circle
  '<circle cx="16" cy="16" r="12"/><path d="m10.5 16.5 4 4 7-8"/>',
  # close: tab with x
  '<rect x="5" y="7" width="22" height="18" rx="2"/><path d="M12 13l8 8m0-8-8 8"/>',
  # report: bell / message
  '<path d="M5 8h22v13H15l-6 5v-5H5Z"/><path d="M10 13h12m-12 4h7"/>',
]

for L, lang in enumerate(['es', 'en']):
    s = open('/tmp/base/wo.%s.html' % lang, encoding='utf-8').read()
    t = lambda es, en: (es, en)[L]
    slides, phases = data.build(L)
    N = len(slides)

    s = sub(r'<title>.*?</title>', '<title>/%s · %s</title>' % (NAME, t('Cómo funciona', 'How it works')), s)
    s = sub(r'<h1>/wake-<span>on</span></h1>', '<h1 style="--len:%d">/session-handoff-<span>close</span></h1>' % LEN, s)
    s = sub(r'(</h1>\s*<p>)[^<]*(</p>)', lambda m: m.group(1) + t(
        'El agente cierra la pestaña del predecesor desde el sucesor, sin dejar sesiones duplicadas.',
        'The agent closes the predecessor tab from the successor, leaving no duplicate sessions.') + m.group(2), s)
    s = sub(r'<strong>/wake-on</strong>', '<strong>/%s</strong>' % NAME, s)
    s = sub(r'<div class="eyebrow path">[^<]*</div>', '<div class="eyebrow path">.agents/skills/%s/</div>' % NAME, s)
    folder = '<svg viewBox="0 0 24 24"><path d="M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z" /></svg>'
    filei = '<svg viewBox="0 0 24 24"><path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4" /></svg>'
    tree = ('<div class="tree">\n          <div>%s%s/</div>\n          <div>%sSKILL.md</div>\n          <div>%sLICENSE</div>\n'
            '          <div>%sreferences/<button id="browse" aria-haspopup="dialog">%s</button></div>\n          <div>%scanonical-patch.md</div>\n        </div>'
            % (folder, NAME, filei, filei, folder, t('Ver archivos ↗', 'See files ↗'), filei))
    s = sub(r'<div class="tree">.*?</div>\s*</div>\s*<p class="caption">', tree + '\n        <p class="caption">', s)
    files = ('<p>%s</p>\n      <ul>\n        <li>SKILL.md<span>%s</span></li>\n        <li>references/canonical-patch.md<span>%s</span></li>\n        <li>LICENSE<span>%s</span></li>\n      </ul>' % (
        t('El agente abre solo el archivo que necesita cada paso.', 'The agent opens only the file each step needs.'),
        t('La invariante, los pasos del predecesor y del sucesor, el respaldo y la tabla por plataforma', 'The invariant, the predecessor and successor steps, the fallback and the platform table'),
        t('El fragmento que cada skill session-handoff de proyecto incrusta', 'The snippet each project session-handoff skill embeds'),
        t('Licencia MIT de UPEX Galaxy', 'UPEX Galaxy MIT license')))
    s = sub(r'(<h3 id="filetitle">[^<]*</h3>.*?</div>\s*)<p>.*?</ul>', lambda m: m.group(1) + files, s)
    s = sub(r'aria-valuemax="\d+"', 'aria-valuemax="%d"' % N, s)
    s = sub(r'\d+ (diapositivas|slides)', lambda m: '%d %s' % (N, m.group(1)), s)

    # detail topics
    tpl = ''
    for (i, ph, les, len_, hes, hen) in docs.docs():
        tpl += '    <template id="doc%d" data-phase="%d" data-doc="%d" data-label="%s">%s\n    </template>\n' % (
            i, ph, i, (les, len_)[L], (hes, hen)[L])
    s = sub(r'    <template id="doc1".*</template>\n', lambda m: tpl, s)

    # script data
    block = 'const slides = ' + json.dumps(slides, ensure_ascii=False, indent=2) + ',\n        phases = ' + json.dumps(phases, ensure_ascii=False, indent=2) + ';\n'
    s = sub(r'const slides = \[.*?\n\];\n(?=      const opening)', lambda m: block, s)

    host = {'Claude Code': '/', 'Codex': '$', 'OpenCode': '/', 'Pi': '/skill:'}
    arg = t('cierra al predecesor term_7f2a', 'close predecessor term_7f2a')
    pr = ',\n'.join("        %s: '%s%s %s'" % (("'%s'" % k) if ' ' in k else k, v, NAME, arg) for k, v in host.items())
    s = sub(r'const prompts = \{.*?\n      \};', 'const prompts = {\n%s,\n      };' % pr, s)
    imp = ('const implicit = {\n        sentence: %s,\n        via: %s,\n      };' % (
        json.dumps(t('Cierra la sesión vieja term_7f2a ahora que el relevo ya arrancó', 'Close the old session term_7f2a now that the handoff is up and running'), ensure_ascii=False),
        json.dumps(t('El agente reconoce el pedido por la descripción de la skill. Otras skills también la activan así, por ejemplo cuando /session-rescue remite al cierre de la pestaña vieja.',
                     'The agent recognizes the request from the skill description. Other skills also trigger it this way, for example when /session-rescue points to closing the old tab.'), ensure_ascii=False)))
    s = sub(r'const implicit = \{.*?\n      \};', imp, s)
    s = sub(r"ticket\.textContent = 'demo/product#42';", "ticket.textContent = 'term_7f2a';", s)
    s = sub(r"const skill = '[^']*';", "const skill = 'Session handoff close';", s)
    s = sub(r"const title = '[^']*';", "const title = %s;" % json.dumps(t('De un handle a <span>una pestaña cerrada</span>', 'From a handle to <span>a closed tab</span>'), ensure_ascii=False), s)
    s = sub(r"const overview = '[^']*';", "const overview = %s;" % json.dumps(t(
        'El agente sigue estas fases en cada relevo: entrega el handle, verifica, cierra y avisa. No gasta nada en esperar.',
        'The agent follows these phases on every handoff: hand over the handle, verify, close and report.'), ensure_ascii=False), s)
    s = sub(r"const icons = \[.*?\n      \];", "const icons = [\n%s\n      ];" % ',\n'.join("        '%s'" % i for i in ICONS), s)
    s = sub(r"\$\('sample'\)\.textContent = '/wake-on　·　' \+ pad\(n \+ 1\) \+ ' / ' \+ slides\.length;",
            "$('sample').innerHTML = '<span class=\"nm\">/%s</span><span>　·　' + pad(n + 1) + ' / ' + slides.length + '</span>';" % NAME, s)
    s = sub(r"/CHANGES\|DEAD\|STALE\|NOT RUNNING\|WARNING/", "/CHANGES|DEAD|STALE|NOT RUNNING|WARNING|failed|not_found|error/", s)
    s = sub(r"/APPROVED\|MERGED\|ALIVE\|exit 0\|running/", "/APPROVED|MERGED|ALIVE|exit 0|running|closed/", s)
    s = sub(r"/\^\(bash \|gh \|WAKE_ON\)/", "/^(bash |gh |orca |printf |echo |head |tail |cat )/", s)

    css = '''
      /* session-handoff-close additions */
      h1 { font-size: min(6.4rem, calc(148vw / var(--len, 8))); }
      #sample { display: flex; min-width: 0; white-space: nowrap; }
      #sample .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
      .wire span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 46%; }
      #topic { max-width: 100%; min-width: 0; }
      .chip { white-space: nowrap; }
      #reader[open] { grid-template-columns: minmax(0, 1fr); }
      .refSelect, .refHead { min-width: 0; }
      @media (max-width: 960px) { .wire span { max-width: 56%; } }
      @media (max-width: 720px) {
        .wire span { max-width: 64%; }
        .titlebar strong, .titlebar small { flex: none; white-space: nowrap; }
        .titlebar span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
        header:has(#details:not([hidden])) #sample { margin-right: 0.9rem; }
      }
    '''
    s = sub(r'(\n    </style>)', lambda m: css + m.group(1), s)
    open(OUT + 'how-it-works.%s.html' % lang, 'w', encoding='utf-8').write(s)
    print(lang, N, len(s))
