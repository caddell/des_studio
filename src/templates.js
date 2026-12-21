// ---------- templates ----------
function tri(a,b,c){return {type:'triangular',min:a,mode:b,max:c};}
function TEMPLATES(k){
  if(k==='blank') return {name:'Untitled model',settings:{reps:5,seed:12345,runLength:480,warmup:0,clockStart:'08:00'},nodes:[],edges:[]};
  if(k==='mmc'){
    return {name:'M/M/3 queue',settings:{reps:10,seed:2024,runLength:10000,warmup:1000,clockStart:'00:00'},
      nodes:[{id:'src',type:'source',name:'Poisson arrivals',x:260,y:400,interarrival:{type:'exponential',mean:1},batch:1,maxArrivals:'',firstAt:'',types:[{name:'Customer',p:1}]},
             {id:'srv',type:'station',name:'3 servers',x:700,y:400,servers:3,service:{type:'exponential',mean:2.5},queueCap:'',pFail:0,maxAttempts:1,breaks:{enabled:false,first:60,every:120,duration:10,servers:1,stagger:0}},
             {id:'out',type:'sink',name:'Depart',x:1120,y:400}],
      edges:[{id:'e1',from:'src',to:'srv',p:1,cond:'any',travel:{type:'constant',value:0}},{id:'e2',from:'srv',to:'out',p:1,cond:'any',travel:{type:'constant',value:0}}]};
  }
  const walk={type:'uniform',min:0.5,max:1.5};
  const S=(id,name,x,y,servers,service,extra={})=>Object.assign({id,type:'station',name,x,y,servers,service,queueCap:'',pFail:0,maxAttempts:1,breaks:{enabled:false,first:90,every:90,duration:10,servers:1,stagger:0}},extra);
  const D=(id,name,x,y,delay)=>({id,type:'delay',name,x,y,delay});
  const E=(from,to,o={})=>Object.assign({id:'e_'+from+'_'+to,from,to,p:1,cond:'any',travel:walk},o);
  return {name:'AFT test site (128 soldiers, 8 heats)',
    settings:{reps:10,seed:12345,runLength:720,warmup:0,clockStart:'06:30'},
    nodes:[
      {id:'heats',type:'source',name:'Heats arrive',x:90,y:125,interarrival:{type:'constant',value:15},batch:16,maxArrivals:128,firstAt:0,types:[{name:'Standard',p:0.92},{name:'Profiled',p:0.08}]},
      S('checkin','Check-in & brief',270,125,2,tri(0.3,0.5,1.0)),
      D('prep','Prep drill warm-up',450,125,{type:'uniform',min:8,max:12}),
      S('mdl','3RM Deadlift (MDL)',639,125,6,tri(2.5,3.5,5.0),{pFail:0.10,maxAttempts:2,breaks:{enabled:true,first:90,every:90,duration:10,servers:1,stagger:12}}),
      D('r1','Rest',828,125,tri(4,5,7)),
      S('hrp','Hand-release push-up',1017,125,8,tri(2.2,2.5,3.0),{staff:{pool:'graders',units:1,until:''}}),
      D('r2','Rest',1215,268,tri(4,5,7)),
      S('sdc','Sprint-drag-carry',1017,422,4,tri(2.0,2.6,3.8),{queueCap:2}),
      S('sdc2','SDC overflow lanes',1017,664,2,tri(2.0,2.6,3.8)),
      D('r3','Rest',828,422,tri(4,5,7)),
      S('plk','Plank (PLK)',639,422,10,tri(1.5,3.0,4.5),{staff:{pool:'graders',units:1,until:''}}),
      D('r4','Rest before run',450,422,tri(8,10,12)),
      S('run','2-mile run (mass start)',270,356,2,{type:'normal',mean:17,sd:2.5},{batch:{enabled:true,min:12,max:40,timeout:10,mode:'individual'}}),
      S('alt','Alternate aerobic',270,576,4,{type:'normal',mean:28,sd:3}),
      {id:'done',type:'sink',name:'Test complete',x:90,y:640},
      {id:'dnf',type:'sink',name:'Did not finish',x:639,y:664},
      {id:'score',type:'custom',name:'Scorecard',x:90,y:466,code:'def step(s):\n    """Score the test and log time on site."""\n    s.attr["result"] = "NO-GO" if s.nogo else "GO"\n    record("Time on site (min)", env.now - s.arrive)\n    return next_block(s)\n'}
    ],
    pools:[{id:'graders',name:'Graders',count:6,x:828,y:272,breaks:{enabled:false,first:120,every:120,duration:15,servers:1,stagger:0}}],
    edges:[
      E('heats','checkin',{travel:{type:'constant',value:0}}),E('checkin','prep'),E('prep','mdl'),E('mdl','r1'),E('r1','hrp'),E('hrp','r2'),E('r2','sdc'),
      E('sdc','sdc2',{cond:'balk'}),E('sdc','r3',{p:0.985}),E('sdc','dnf',{p:0.015}),E('sdc2','r3'),
      E('r3','plk'),E('plk','r4'),E('r4','run',{cond:'type',ctype:'Standard'}),E('r4','alt',{cond:'type',ctype:'Profiled'}),
      E('run','score'),E('alt','score'),E('score','done',{travel:{type:'constant',value:0}})
    ]};
}

if(typeof module!=='undefined')module.exports={TEMPLATES};
