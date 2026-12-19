# 封面后期：火苗泛光、暗部偏冷、四角压暗、胶片颗粒，再题上“寿灯 · 祠堂十日”。
# 用法：python cover_post.py 原图.png 输出.png [横版|方版]
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
MODE = sys.argv[3] if len(sys.argv) > 3 else '横版'
FONTS = '/System/Library/AssetsV2/com_apple_MobileAsset_Font8'
def find_font(name):
    for root, _, files in os.walk(FONTS):
        for f in files:
            if f == name: return os.path.join(root, f)
    raise SystemExit('找不到字体 ' + name)
TITLE_FONT = find_font('Libian.ttc')      # 隶变：像牌位、匾额上的字
SUB_FONT = find_font('Kaiti.ttc')

im = Image.open(SRC).convert('RGB'); W, H = im.size
a = np.asarray(im).astype(np.float32) / 255.0

# 泛光：只取最亮的火苗，两层模糊叠回去
lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
hi = np.clip((lum - 0.72) / 0.28, 0, 1)[..., None] * a
hi_im = Image.fromarray((hi * 255).astype(np.uint8))
b1 = np.asarray(hi_im.filter(ImageFilter.GaussianBlur(W * 0.006))).astype(np.float32) / 255
b2 = np.asarray(hi_im.filter(ImageFilter.GaussianBlur(W * 0.03))).astype(np.float32) / 255
a = a + b1 * 0.9 + b2 * np.array([1.0, 0.6, 0.3], np.float32) * 1.4

# 暗部偏一点冷青，亮部保持暖
sh = np.clip(1 - lum / 0.35, 0, 1)[..., None]
a = a + sh * np.array([-0.006, 0.002, 0.012], np.float32)

# 四角压暗
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.sqrt(((xx - W * 0.45) / (W * 0.62)) ** 2 + ((yy - H * 0.48) / (H * 0.7)) ** 2)
a = a * (1 - 0.55 * np.clip(r - 0.45, 0, 1) ** 1.4)[..., None]

# 颗粒
rng = np.random.default_rng(7)
a = a + rng.normal(0, 0.012, (H, W, 1)).astype(np.float32)
a = np.clip(a, 0, 1)
out = Image.fromarray((a * 255).astype(np.uint8))

# ---------------- 题字：竖排，右边“寿灯”，左边小字“祠堂十日”，底下一方小印
def vertical(draw_img, text, font_path, size, x, y, color, spacing=1.06, alpha=235):
    layer = Image.new('L', draw_img.size, 0); d = ImageDraw.Draw(layer)
    f = ImageFont.truetype(font_path, size)
    for i, ch in enumerate(text):
        bb = d.textbbox((0, 0), ch, font=f)
        d.text((x - (bb[2] - bb[0]) / 2 - bb[0], y + i * size * spacing - bb[1]), ch, font=f, fill=alpha)
    # 像写在旧墙上：笔画边缘有点毛，个别地方掉色
    tex = np.asarray(layer).astype(np.float32) / 255
    n = rng.random((draw_img.size[1] // 2 + 1, draw_img.size[0] // 2 + 1)).astype(np.float32)
    n = np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize(draw_img.size, Image.BILINEAR).filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    tex = tex * np.clip(0.8 + n * 0.3, 0, 1)
    m = Image.fromarray((np.clip(tex, 0, 1) * 255).astype(np.uint8))
    glow = m.filter(ImageFilter.GaussianBlur(size * 0.08))
    base = draw_img.convert('RGB')
    base = Image.composite(Image.new('RGB', base.size, tuple(int(c * 0.35) for c in color)), base, glow.point(lambda v: v * 0.35))
    return Image.composite(Image.new('RGB', base.size, color), base, m)

def seal(img, ch, x, y, s):
    lay = Image.new('L', img.size, 0); d = ImageDraw.Draw(lay)
    d.rounded_rectangle((x, y, x + s, y + s), radius=s * 0.08, fill=200)
    f = ImageFont.truetype(TITLE_FONT, int(s * 0.78)); bb = d.textbbox((0, 0), ch, font=f)
    d.text((x + (s - (bb[2] - bb[0])) / 2 - bb[0], y + (s - (bb[3] - bb[1])) / 2 - bb[1]), ch, font=f, fill=0)
    n = (rng.random(img.size[::-1]) > 0.18).astype(np.float32)       # 印泥不匀
    m = Image.fromarray((np.asarray(lay).astype(np.float32) * n).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    return Image.composite(Image.new('RGB', img.size, (122, 22, 14)), img, m)

PAPER = (214, 200, 172)
if MODE == '横版':
    S = int(H * 0.165)
    out = vertical(out, '寿灯', TITLE_FONT, S, W * 0.83, H * 0.15, PAPER)
    s2 = int(H * 0.042)
    out = vertical(out, '祠堂十日', SUB_FONT, s2, W * 0.745, H * 0.2, (190, 176, 150), spacing=1.25, alpha=210)
    out = seal(out, "沈", int(W * 0.745 - s2 * 0.6), int(H * 0.2 + s2 * 1.25 * 4 + s2 * 0.4), int(s2 * 1.2))
elif MODE == '无字':   # 游戏标题页的背景：不题字（标题页自己有字）
    pass
else:   # 方版：把画面裁成正方形（蜡烛和影子居中），题字放右上
    S = int(H * 0.15)
    out = vertical(out, '寿灯', TITLE_FONT, S, W * 0.86, H * 0.1, PAPER)
out.save(OUT, quality=95)
print('封面', OUT, out.size)
