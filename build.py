import shutil
from pathlib import Path

r = Path(__file__).resolve().parent
scripts = '\n'.join(
    '<script>' + (r / f).read_text(encoding='utf-8') + '</script>'
    for f in [
        'core.js',
        'feedback.js',
        'wasm.js',
        'systems.js',
        'dynamics.js',
        'models.js',
        'renderer.js',
        'multiplayer.js',
        'app.js',
    ]
)
html = (r / 'template.html').read_text(encoding='utf-8').replace('<!--SCRIPTS-->', scripts)
html = html.replace('<head>', '<head>\n<!--\n' + (r / 'LICENSE').read_text(encoding='utf-8') + '\n-->')

# Local standalone single-file build keeps strict offline connect-src 'none'
(r / 'kiyi.html').write_text(html, encoding='utf-8')
(r / 'index.html').write_text(html, encoding='utf-8')

# Live Cloudflare Pages deploy build permits same-origin /api/signal/* WebRTC matchmaking only
deploy_html = html.replace("connect-src 'none'", "connect-src 'self'", 1)
for p in [r / 'deploy/kiyi.html', r / 'deploy/index.html', r / 'deploy/dist/index.html']:
    if p.parent.exists():
        p.write_text(deploy_html, encoding='utf-8')

for static_name in ['sw.js', 'manifest.json', 'icon.svg']:
    src = r / static_name
    dst = r / 'deploy' / static_name
    if src.exists() and dst.parent.exists():
        shutil.copy2(src, dst)

print('kiyi.html & index.html built and synced to deploy/ targets:', len(html.encode('utf-8')), 'bytes')
