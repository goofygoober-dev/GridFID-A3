import os
d=os.path.dirname(os.path.abspath(__file__))
root=os.path.join(d,'..')
t=open(os.path.join(d,'template.html')).read()
c=open(os.path.join(root,'catalog.json')).read()
body=t.replace('/*CATALOG*/null',c)
# index.html: page content only (the Claude artifact host adds the document skeleton)
open(os.path.join(root,'index.html'),'w').write(body)
# standalone.html: full document for Railway / opening locally
head=('<!doctype html>\n<html lang="en-AU">\n<head>\n<meta charset="utf-8">\n'
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
      '<style>[hidden]{display:none!important}body{margin:0}img{max-width:100%}</style>\n')
open(os.path.join(root,'standalone.html'),'w').write(head+body.replace('<div class="app">','</head>\n<body>\n<div class="app">',1)+'\n</body>\n</html>\n')
