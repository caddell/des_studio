"""Build dist/DES_Studio.html: inline runtime.py, all JS and the SimPy wheel into shell.html."""
import base64, pathlib, re
ROOT = pathlib.Path(__file__).parent
SRC = ROOT / "src"
ORDER = ['a_core.js','templates.js','codegen.js','b_editor.js','c_inspector.js',
         'd_engine.js','e_anim.js','f_results.js','g_validate.js','h_boot.js']
VERSION = (ROOT / "VERSION").read_text().strip()
js = ''.join((SRC / f).read_text() + '\n' for f in ORDER)
rt = (SRC / "runtime.py").read_text()
whl = base64.b64encode(next((ROOT / "vendor").glob("simpy-*.whl")).read_bytes()).decode()
assert '</script>' not in rt and '</script>' not in js
out = ((SRC / "shell.html").read_text().replace('__VERSION__', VERSION)
       .replace('/*__RUNTIME__*/', rt)
       .replace('/*__JS__*/', js.replace('__SIMPY_B64__', whl).replace('__VERSION__', VERSION)))
(ROOT / "dist").mkdir(exist_ok=True)
(ROOT / "dist" / "DES_Studio.html").write_text(out)
print(f"DES Studio {VERSION}: {len(out):,} bytes")
