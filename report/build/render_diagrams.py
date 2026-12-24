"""Renders report/figures/*.mmd and usecase.py to SVG and PNG (Mermaid from jsDelivr, Playwright)."""
import io, pathlib, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
F = pathlib.Path(__file__).resolve().parents[1] / 'figures'; sys.path.insert(0, str(F))
from usecase import SVG
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from schema_summary import SVG as ERD
HTML = '''<body style="margin:0;background:#fff"><div id="c" style="display:inline-block;padding:20px;background:#fff"></div><script type="module">
import m from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
const w={useMaxWidth:false};
m.initialize({startOnLoad:false,theme:'neutral',fontFamily:'Arial',securityLevel:'loose',themeVariables:{fontSize:'18px',noteBkgColor:'#f1edf8',noteTextColor:'#111',noteBorderColor:'#999'},flowchart:{htmlLabels:true,...w},state:w,sequence:{mirrorActors:false,...w},er:{fontSize:20,...w}});
window.draw=async s=>{const {svg}=await m.render('g'+Date.now(),s);document.getElementById('c').innerHTML=svg;return svg};window.ready=1</script>'''
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(device_scale_factor=2, viewport={'width': 1600, 'height': 1200})
    pg.set_content(HTML); pg.wait_for_function('window.ready', timeout=60000)
    def save(name, svg):
        (F / f'{name}.svg').write_text(svg, encoding='utf-8')
        im = Image.open(io.BytesIO(pg.locator('#c').screenshot())).convert('RGB')
        im = im.crop(ImageChops.difference(im, Image.new('RGB', im.size, 'white')).getbbox())
        im.thumbnail((2600, 2600)); im.save(F / f'{name}.png', optimize=True); print(name, im.size)
    pg.evaluate("s=>{document.getElementById('c').innerHTML=s}", SVG); save('use-case', SVG)
    pg.evaluate("s=>{document.getElementById('c').innerHTML=s}", ERD); save('erd', ERD)
    for f in sorted(F.glob('*.mmd')): save(f.stem, pg.evaluate('s=>draw(s)', f.read_text(encoding='utf-8')))
    b.close()
