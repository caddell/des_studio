// ---------- config ----------
const QS = new URLSearchParams(location.search);
const PYODIDE_BASE = QS.get('pyodide') || 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/';
const SIMPY_WHEEL_B64 = '__SIMPY_B64__';
const SERIES = ['--s1','--s2','--s3','--s4','--s5','--s6','--s7','--s8'].map(v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim());
const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const SIZE = {source:[150,58], station:[160,80], delay:[140,74], custom:[160,70], sink:[118,54]};
const VERSION = '__VERSION__';
function poolSize(p){const c=Math.max(1,Math.round(+p.count||1)),per=Math.min(c,10),rows=Math.ceil(Math.min(c,40)/10);return [Math.max(150,per*14+28),58+rows*14];}
const STARTER_CODE = 'def step(s):\n    """Describe what happens here."""\n    yield env.timeout(rng.uniform(1, 2))   # rng = this block\'s random stream\n    return next_block(s)\n';
const DIST_PARAMS = {exponential:['mean'], normal:['mean','sd'], triangular:['min','mode','max'], uniform:['min','max'], lognormal:['mean','sd'], constant:['value']};
let model = null, sel = null, results = null, anim = null, uid = 1;

function toast(m,ms=2600){const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("on"),ms);}
function el(tag, attrs={}, parent){const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e;}
function h(tag, attrs={}, html=''){const e=document.createElement(tag);for(const k in attrs){if(k==='class')e.className=attrs[k];else e.setAttribute(k,attrs[k]);}if(html)e.innerHTML=html;return e;}
function nid(p){return p+(uid++).toString(36)+Math.random().toString(36).slice(2,5);}
function fmt(x,d=2){if(x==null||isNaN(x))return '-';const v=Number(x);return (Math.abs(v)<0.5*10**-d?0:v).toFixed(d);}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}

// ---------- distributions ----------
function distLabel(d){if(!d)return '';const p=DIST_PARAMS[d.type]||[];const ab={exponential:'Exp',normal:'N',triangular:'Tri',uniform:'U',lognormal:'LogN',constant:'Const'}[d.type];return ab+'('+p.map(k=>+(+d[k]).toFixed(2)).join(', ')+')';}
function distMoments(d){const g=k=>+d[k]||0;switch(d.type){
  case 'exponential':return [g('mean'),g('mean')];
  case 'normal':return [g('mean'),g('sd')];
  case 'triangular':{const a=g('min'),c=g('mode'),b=g('max');return [(a+b+c)/3,Math.sqrt((a*a+b*b+c*c-a*b-a*c-b*c)/18)];}
  case 'uniform':{const a=g('min'),b=g('max');return [(a+b)/2,(b-a)/Math.sqrt(12)];}
  case 'lognormal':return [g('mean'),g('sd')];
  default:return [g('value'),0];}}
function gauss(){let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function sampleJS(d){const g=k=>+d[k]||0;switch(d.type){
  case 'exponential':return -g('mean')*Math.log(1-Math.random());
  case 'normal':return Math.max(0,g('mean')+g('sd')*gauss());
  case 'triangular':{const a=g('min'),c=g('mode'),b=g('max'),u=Math.random(),F=(c-a)/((b-a)||1);return u<F?a+Math.sqrt(u*(b-a)*(c-a)):b-Math.sqrt((1-u)*(b-a)*(b-c));}
  case 'uniform':return g('min')+(g('max')-g('min'))*Math.random();
  case 'lognormal':{const m=g('mean'),s=g('sd');if(m<=0)return 0;const s2=Math.log(1+s*s/(m*m));return Math.exp(Math.log(m)-s2/2+Math.sqrt(s2)*gauss());}
  default:return g('value');}}
function defaultDist(type, mean=5){return {exponential:{type,mean},normal:{type,mean,sd:+(mean*0.2).toFixed(2)},triangular:{type,min:+(mean*0.6).toFixed(2),mode:mean,max:+(mean*1.6).toFixed(2)},uniform:{type,min:+(mean*0.5).toFixed(2),max:+(mean*1.5).toFixed(2)},lognormal:{type,mean,sd:+(mean*0.4).toFixed(2)},constant:{type,value:mean}}[type];}
function drawHist(cv,d){const W=cv.width=cv.clientWidth*2||520,H=cv.height=112,c=cv.getContext('2d');c.clearRect(0,0,W,H);
  if(d.type==='constant'){c.fillStyle='#c9a227';c.fillRect(W/2-3,10,6,H-20);return;}
  const xs=[];for(let i=0;i<4000;i++)xs.push(sampleJS(d));xs.sort((a,b)=>a-b);const lo=xs[40],hi=xs[3960]||1;const nb=40,bins=new Array(nb).fill(0);
  for(const x of xs){const b=Math.floor((x-lo)/((hi-lo)||1)*nb);if(b>=0&&b<nb)bins[b]++;}const mx=Math.max(...bins)||1;const bw=W/nb;
  c.fillStyle='rgba(20,20,20,.78)';bins.forEach((v,i)=>{const hh=(v/mx)*(H-14);c.fillRect(i*bw+1,H-hh-2,bw-2,hh);});
  c.fillStyle='#8b8d91';c.font='20px system-ui';c.fillText(fmt(lo,1),4,20);const t=fmt(hi,1);c.fillText(t,W-c.measureText(t).width-4,20);}

