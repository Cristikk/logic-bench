# Puts the parts in src/ together into index.html. Run it from this folder: python3 build.py
import base64,json,re
r=lambda f:open(f,encoding='utf8').read()
jobs=re.sub(r"if\(typeof module[^\n]*\n","",r('src/jobs.js'))+r('src/jobs2.js')
def table(name,f,note):
    d=json.load(open(f));rows=[]
    for k,v in d.items(): rows.append(" "+k+":{"+",".join(f"{a}:'{b}'" for a,b in v.items())+"}")
    return note+"\nconst "+name+"={\n"+",\n".join(rows)+"\n};\n"
refs=table('REF','src/solutions.json','/* one solution per wiring, shaped like the sentence; checked by an exhaustive search */')+table('SHORT','src/shortest.json','/* the shortest circuit, where that is a different one */')
# the fonts go inside the file, so it also works without internet (SIL Open Font License, see src/fonts)
face=lambda name,w,f:"@font-face{font-family:'%s';font-weight:%d;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}"%(name,w,base64.b64encode(open('src/fonts/'+f+'-latin-%d-normal.woff2'%w,'rb').read()).decode())
fonts=''.join([face('Barlow',w,'barlow') for w in(400,500,600,700)]+[face('Barlow Semi Condensed',w,'barlow-semi-condensed') for w in(600,700)]+[face('Bebas Neue',400,'bebas-neue')])
p=r('src/page.html')
for k,v in {'/*FONTS*/':fonts,'/*JOBS*/':jobs.strip(),'/*REFS*/':refs.strip(),'/*CORE*/':r('src/core.js').strip(),'/*BLOCKS*/':r('src/blocks.js').strip(),'/*UI2*/':r('src/ui2.js').strip(),'/*UI*/':r('src/ui.js').strip()}.items():
    assert k in p; p=p.replace(k,v)
open('index.html','w',encoding='utf8').write(p);print(len(p),'bytes')
