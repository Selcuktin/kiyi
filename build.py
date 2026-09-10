from pathlib import Path
r=Path(__file__).resolve().parent
scripts='\n'.join('<script>'+ (r/f).read_text(encoding='utf-8')+'</script>' for f in ['core.js','feedback.js','wasm.js','systems.js','dynamics.js','models.js','renderer.js','app.js'])
html=(r/'template.html').read_text(encoding='utf-8').replace('<!--SCRIPTS-->',scripts)
html=html.replace('<head>','<head>\n<!--\n'+(r/'LICENSE').read_text(encoding='utf-8')+'\n-->')
(r/'kiyi.html').write_text(html, encoding='utf-8')
print('kiyi.html built:',len(html.encode('utf-8')),'bytes')

