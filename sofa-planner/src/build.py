import json,sys,os
d=os.path.dirname(os.path.abspath(__file__))
t=open(os.path.join(d,'template.html')).read()
c=open(os.path.join(d,'..','catalog.json')).read()
open(os.path.join(d,'..','index.html'),'w').write(t.replace('/*CATALOG*/null',c))
