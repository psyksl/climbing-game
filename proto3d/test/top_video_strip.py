# 영상의 장면을 0.2초마다(6장마다) 뽑아 띠 그림으로: python3 vstrip.py <장면 폴더> <출력.jpg> <방향 b|q> [줄마다 장수 12] [크기 0.5] [시작 장 0]
import sys, glob, os
from PIL import Image, ImageDraw
d, out, v = sys.argv[1], sys.argv[2], sys.argv[3]; per = int(sys.argv[4]) if len(sys.argv) > 4 else 12; k = float(sys.argv[5]) if len(sys.argv) > 5 else 0.5; f0 = int(sys.argv[6]) if len(sys.argv) > 6 else 0
fs = sorted(glob.glob(os.path.join(d, v + '[0-9]*.jpg')))[f0::6]; ims = [Image.open(f) for f in fs]; W, H = ims[0].size; w, h = int(W * k), int(H * k)
# 가운데 60%만(옆의 빈 자리를 덜어 사람을 크게)
cx0, cx1 = int(W * 0.2), int(W * 0.8); cw = int((cx1 - cx0) * k); rows = (len(ims) + per - 1) // per
sheet = Image.new('RGB', (cw * per, (h + 14) * rows), 'white'); dr = ImageDraw.Draw(sheet)
for i, im in enumerate(ims):
    r, c = divmod(i, per); t = (f0 + i * 6) / 30 - 1.0
    sheet.paste(im.crop((cx0, 0, cx1, H)).resize((cw, h)), (c * cw, r * (h + 14) + 14)); dr.text((c * cw + 3, r * (h + 14) + 1), ('W %+.1fs' % t), fill='black')
sheet.save(out, quality=85); print(out, sheet.size, len(ims))
