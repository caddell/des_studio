const CG=require('/home/user/des/v2/codegen.js');const {TEMPLATES}=require('/home/user/des/v2/templates.js');const fs=require('fs');
const rt=fs.readFileSync('/home/user/des/v2/runtime.py','utf8');
for(const k of ['aft','mmc']){const g=CG.gen(TEMPLATES(k),{date:'2026-12-21'});fs.writeFileSync(`/tmp/model_${k}.py`,g.header+'\n'+rt+'\n'+g.modelCode+'\n'+g.main+'\n');}
