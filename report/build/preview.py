"""Contact sheets of the PDF for a visual check. Usage: preview.py OUT_DIR"""
import pathlib, sys, pymupdf
from PIL import Image
d = pymupdf.open(pathlib.Path(__file__).with_name('Mouna-AI-Project-I-Report.pdf')); ims = []
for p in d: x = p.get_pixmap(dpi=75); ims.append(Image.frombytes('RGB', (x.width, x.height), x.samples))
for s in range(0, len(ims), 8):
    c = Image.new('RGB', (4 * 885, 2 * 885), '#888')
    for i, im in enumerate(ims[s:s + 8]): c.paste(im, ((i % 4) * 885 + 5, (i // 4) * 885 + 3))
    c.save(pathlib.Path(sys.argv[1]) / f'pg{s // 8}.png')
print(len(ims))
