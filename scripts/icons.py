from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1]/'frontend'/'public'
image = Image.new('RGBA',(1024,1024))
pen = ImageDraw.Draw(image)
pen.rounded_rectangle((0,0,1023,1023),radius=220,fill='#151d36')
pen.polygon([(512,188),(780,304),(780,488),(751,625),(677,743),
             (512,854),(347,743),(273,625),(244,488),(244,304)],fill='#647afa')
pen.line([(386,518),(476,608),(652,414)],fill='white',width=52,joint='curve')
for x,y in [(386,518),(652,414)]:
    pen.ellipse((x-26,y-26,x+26,y+26),fill='white')
for size in (192,512):
    image.resize((size,size),Image.Resampling.LANCZOS).save(out/f'icon-{size}.png')

