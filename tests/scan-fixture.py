"""Generate a local image-only PDF fixture. Requires Pillow."""
from PIL import Image,ImageFont,ImageDraw
import sys
def sheets():
    title=ImageFont.truetype("arial.ttf",64)
    body=ImageFont.truetype("arial.ttf",37)
    for i in range(1,241):
        im=Image.effect_noise((1500,2100),10).point(lambda v:min(255,120+v))
        draw=ImageDraw.Draw(im)
        draw.text((80,90),f"Biyoloji   /   Sayfa {i}",fill=16,font=title)
        draw.text((80,236), "Fotosentez ve bitkilerde enerji dönüşümü",fill=10,font=body)
        for j in range(12):
            draw.text((80,380+j*123),f"{j+1}. Hücre zarından madde geçişi ve difüzyon",font=body,fill=24)
        yield im
pages=sheets()
next(pages).save(sys.argv[1],"PDF",save_all=True,append_images=pages,resolution=180,quality=78)
