// ---------- boot ----------
(function(){let m=null;try{m=JSON.parse(localStorage.getItem('desstudio.model.v2'));}catch(e){}loadModel(m&&m.nodes?m:TEMPLATES('aft'));renderVerify();bootPython();})();
