#!/usr/bin/env python3
"""Section A — clause-by-clause diff of our KZ policy against the live KZ policy."""
import os,re,difflib,unicodedata,json
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..','..'))
L=os.path.join(ROOT,'docs/review_evidence/round6/logs/secA_live/policy_kz.txt')
O=os.path.join(ROOT,'docs/review_evidence/round6/logs/secA_ours/kz__policy__index.txt')
def clauses(path):
    d={}
    for line in open(path,encoding='utf8'):
        line=line.strip().replace(' ',' ')
        m=re.match(r'^(\d+(?:\.\d+)*)\.\s+(.*)$',line)
        if m: d[m.group(1)]=m.group(2)
    return d
def fold(s):
    s=unicodedata.normalize('NFKC',s).replace('i','і').replace('–','-').replace('—','-')
    return re.sub(r'\s+',' ',s).strip()
lc,oc=clauses(L),clauses(O)
same=diff=0; out=[]
for k in sorted(set(lc)&set(oc), key=lambda x:[int(p) for p in x.split('.')]):
    if fold(lc[k])==fold(oc[k]): same+=1; continue
    diff+=1
    out.append({'clause':k,'live':lc[k],'ours':oc[k]})
print('clauses matched in both:',len(set(lc)&set(oc)),' identical:',same,' differing:',diff)
print('only live:',sorted(set(lc)-set(oc)))
print('only ours:',sorted(set(oc)-set(lc)))
for r in out:
    print('-'*70); print('§'+r['clause']); print(' LIVE:',r['live']); print(' OURS:',r['ours'])
json.dump(out,open(os.path.join(ROOT,'docs/review_evidence/round6/logs/secA_policy_kz_diff.json'),'w',encoding='utf8'),ensure_ascii=False,indent=1)
