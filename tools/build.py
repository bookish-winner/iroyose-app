# src/ から、ホーム画面に追加できるアプリ一式を docs/ に作る: pip install fonttools brotli && python3 tools/build.py
import sys,os,re,json,hashlib,shutil,subprocess,tempfile
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); src,fonts,out=root+'/src',root+'/tools/fonts',root+'/docs'; os.makedirs(out+'/fonts',exist_ok=True)
JS=['engine.js','com.js','skin.js','songs.js','sound.js','game.js']
for f in JS: shutil.copy(f'{src}/{f}',f'{out}/{f}')
CHECK=open(src+'/check.html').read(); assert '<!--fix-->' in CHECK # インストールできない端末で原因を見るページ。sw.js には入れない
for f in os.listdir(root+'/tools/icons'): shutil.copy(f'{root}/tools/icons/{f}',f'{out}/{f}')
open(out+'/.nojekyll','w').close()
h=open(src+'/index.html').read()
chars=''.join(sorted(set(h+''.join(open(f'{src}/{f}').read() for f in JS)+''.join(map(chr,range(0x20,0x7f)))+''.join(map(chr,range(0x3041,0x30ff)))+'！？…')))
tmp=tempfile.mkdtemp()+'/chars.txt'; open(tmp,'w').write(chars)
for n,o in [('dotgothic16_DotGothic16-Regular.ttf','DotGothic16.woff2'),('mplus1p_MPLUS1p-Bold.ttf','MPLUS1p-Bold.woff2')]:
    subprocess.run([sys.executable,'-m','fontTools.subset',f'{fonts}/{n}','--text-file='+tmp,'--flavor=woff2',f'--output-file={out}/fonts/{o}'],check=True)
shutil.copy(f'{fonts}/pressstart2p_PressStart2P-Regular.ttf',out+'/fonts/PressStart2P-Regular.ttf')
fix='''<script>/* 広告ブロックなどがアプリ情報の行を消す端末がある。消えていたら付け直す */(f => { f(); addEventListener('DOMContentLoaded', f); addEventListener('load', () => setTimeout(f, 500)); })(() => { if (!document.querySelector('link[rel=manifest]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l); } });</script>'''
for d,n in [('dotgothic16','DotGothic16'),('mplus1p','MPLUS1p'),('pressstart2p','PressStart2P')]: shutil.copy(f'{fonts}/{d}_OFL.txt',f'{out}/fonts/{n}-OFL.txt')
face=''.join('@font-face{font-family:"%s";font-weight:%s;font-display:swap;src:url(fonts/%s)}'%q for q in [('DotGothic16','400','DotGothic16.woff2'),('M PLUS 1p','700','MPLUS1p-Bold.woff2'),('Press Start 2P','400','PressStart2P-Regular.ttf')])
h,n=re.subn(r'<link rel="stylesheet" href="https://fonts[^>]*>','''<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="theme-color" content="#050509">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="いろよせ">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
'''+fix+'<style>'+face+'</style>',h); assert n==1
h,n=re.subn(r'<meta name="claude:search"[^>]*>','<meta name="description" content="パネルを横になぞって色をそろえるパズルゲーム"><meta name="robots" content="noindex">',h); assert n==1
a='<script src="game.js"></script>'; assert h.count(a)==1
h=h.replace(a,a+"\n<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});</script>")
open(out+'/index.html','w').write(h)
json.dump({'name':'いろよせ','short_name':'いろよせ','description':'パネルを横になぞって色をそろえるパズルゲーム','lang':'ja','start_url':'./','scope':'./','display':'standalone','background_color':'#050509','theme_color':'#050509','categories':['games'],'icons':[{'src':'icon-192.png','sizes':'192x192','type':'image/png'},{'src':'icon-512.png','sizes':'512x512','type':'image/png'},{'src':'icon-mask.png','sizes':'576x576','type':'image/png','purpose':'maskable'}]},open(out+'/manifest.webmanifest','w'),ensure_ascii=False,indent=1)
files=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','icon-mask.png',*JS,'fonts/DotGothic16.woff2','fonts/MPLUS1p-Bold.woff2','fonts/PressStart2P-Regular.ttf']
v=hashlib.sha256(b''.join(open(f'{out}/{f}','rb').read() for f in files)).hexdigest()[:10]
open(out+'/sw.js','w').write('''/* いろよせ — 電波がなくても遊べるように、全ファイルを端末に置く。中身が変わると VER も変わり、次に開いたとき新しくなる */
const VER = 'iroyose-%s', FILES = %s;
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(['./', ...FILES].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('iroyose-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VER).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
'''%(v,json.dumps(files)))
print('版',v,'合計KB',sum(os.path.getsize(os.path.join(d,f)) for d,_,fs in os.walk(out) for f in fs)//1024)
open(out+'/check.html','w').write(CHECK.replace('<!--fix-->',fix))
