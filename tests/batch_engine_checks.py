import sys, json
sys.path.insert(0,'/home/user/des')
from engine import run_rep
# deterministic check: arrivals every 1 min, quorum a=5 b=8 T=3 -> timeout releases of 4 (oldest waited 3 => 4 arrived) 
for a,b,T in [(5,8,3),(3,8,''),(5,8,10)]:
  m={'nodes':[{'id':'s','type':'source','name':'A','interarrival':{'type':'constant','value':1},'firstAt':0,'maxArrivals':40},
   {'id':'q','type':'station','name':'Run','servers':1,'service':{'type':'constant','value':0.5},'batch':{'enabled':True,'min':a,'max':b,'timeout':T,'mode':'individual'},
    'breaks':{'enabled':True,'first':10,'every':0,'duration':5,'servers':1}},
   {'id':'k','type':'sink','name':'Out'}],'edges':[{'id':'e1','from':'s','to':'q'},{'id':'e2','from':'q','to':'k'}]}
  o=json.loads(run_rep(json.dumps(m),1,0,1000,0,True)); st=o['stations'][0]
  print(a,b,T,st['bsizes'],o['summary']['exited'],round(st['brk'],3))
