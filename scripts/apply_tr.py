import json,re,html,sys
sys.path.insert(0,'scripts')
from tr_data import INH,CS
strip=lambda h: re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>','',h))).strip()
P='data/curriculum.json'
D=json.load(open(P))
by={l['id']:l for l in D['lessons']}
HINT='راجع هذا الجزء من الدرس قبل المحاولة مرة أخرى.'
for lid,T in (('css/inheritance',INH),('ai/client-side',CS)):
    l=by[lid]; l['title']=T['title']; l['language']='ar'
    for i,s in enumerate(l['sections']):
        t,blocks=T['sections'][i]; s['title']=t
        for j,h in blocks.items():
            b=s['blocks'][j]
            if b['type'] in('paragraph','callout','list','table'):
                b['html']=h; b['text']=strip(h)
            else: raise Exception((lid,i,j,b['type']))
    for q in l['questions']:
        k=q['id'].split(lid+':',1)[1]
        tr=T['questions'].get(k)
        if tr:
            q['prompt']=tr['prompt']
            if 'options' in tr: q['options']=tr['options']
            if 'explanation' in tr: q['explanation']=tr['explanation']
            elif lid=='ai/client-side':
                ans={int(a) for a in q['answer']}
                q['explanation']='\n'.join(o+': '+('أحسنت، إجابتك صحيحة.' if n in ans else 'إجابة غير صحيحة.') for n,o in enumerate(q['options']))
            q['hints']=[HINT]
        elif q['type']=='fill-blank':
            sec=[s for s in l['sections'] if s['id']==q['sectionId']][0]
            term=q['answer'][0]
            for b in sec['blocks']:
                t=b.get('text','')
                if b['type']=='paragraph' and term in t and re.search(r'[\u0600-\u06ff]',t):
                    q['prompt']='أكمل العبارة التالية من الدرس باستخدام المصطلح نفسه:\n'+t.replace(term,'_____',1)
                    q['explanation']=t; q['hints']=['ابحث عن المصطلح في هذا الجزء من الدرس.']; break
            else: print('no cloze match',q['id'])
json.dump
open(P,'w').write(json.dumps(D,ensure_ascii=False,indent=2)+'\n')
