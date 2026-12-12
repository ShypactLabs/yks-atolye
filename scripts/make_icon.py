from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1] / 'resources'
root.mkdir(exist_ok=True)
s = 4
image = Image.new('RGBA', (256*s, 256*s), (0, 0, 0, 0))
d = ImageDraw.Draw(image)
def box(coords, fill, radius):
    d.rounded_rectangle(tuple(round(v*s) for v in coords), radius=radius*s, fill=fill)
box((8, 8, 248, 248), '#7560cb', 54)
box((21, 21, 235, 235), '#7e69d0', 44)
for points in [[(57,75),(91,75),(124,90),(124,185),(91,171),(57,171)], [(132,90),(165,75),(199,75),(199,171),(165,171),(132,185)]]:
    d.polygon([(x*s,y*s) for x,y in points],fill='#ffffff')
d.line([(128*s,91*s),(128*s,184*s)],fill='#cbbff2',width=3*s)
for y in [108,125,142]:
    d.line([(70*s,y*s),(105*s,(y+9)*s)],fill='#b9a9e5',width=3*s)
d.line([(154*s,149*s),(178*s,119*s)],fill='#7560cb',width=8*s)
d.ellipse((150*s,145*s,158*s,153*s),fill='#7560cb')
image.resize((256,256), Image.Resampling.LANCZOS).save(root / 'icon.ico', sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
image.resize((256,256), Image.Resampling.LANCZOS).save(root / 'icon.png')
