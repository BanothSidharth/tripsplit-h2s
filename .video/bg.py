from PIL import Image, ImageDraw, ImageFilter
import random, math

W, H = 1920, 1080
PX, PY, PW, PH = 150, 50, 478, 980   # phone frame rect

img = Image.new("RGB", (W, H), (10, 7, 6))
px = img.load()
for y in range(H):
    for x in range(W):
        t = (x / W) * 0.6 + (y / H) * 0.4
        r = int(22 + 26 * t)
        g = int(11 + 9 * t)
        b = int(9 + 34 * t)
        px[x, y] = (r, g, b)

# warm ember glow top-left, violet bottom-right
glow = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([-420, -520, 900, 620], fill=(120, 38, 12))
gd.ellipse([1250, 520, 2300, 1500], fill=(52, 24, 96))
glow = glow.filter(ImageFilter.GaussianBlur(180))
img = Image.blend(img, Image.blend(img, glow, 0.0), 0.0)
img = Image.composite(Image.blend(img, glow, 0.55), img, Image.new("L", (W, H), 255))

# faint grid
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gdr = ImageDraw.Draw(grid)
for x in range(0, W, 74):
    gdr.line([(x, 0), (x, H)], fill=(255, 240, 230, 8), width=1)
for y in range(0, H, 74):
    gdr.line([(0, y), (W, y)], fill=(255, 240, 230, 8), width=1)
img = Image.alpha_composite(img.convert("RGBA"), grid).convert("RGB")

# grain
noise = Image.effect_noise((W, H), 14).convert("L")
img = Image.composite(Image.new("RGB", (W, H), (255, 255, 255)), img, noise.point(lambda v: int(v * 0.035)))

# phone shadow + bezel
shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle([PX - 26, PY + 22, PX + PW + 26, PY + PH + 44], radius=64, fill=(0, 0, 0, 150))
shadow = shadow.filter(ImageFilter.GaussianBlur(46))
img = Image.alpha_composite(img.convert("RGBA"), shadow)

bezel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
bd = ImageDraw.Draw(bezel)
bd.rounded_rectangle([PX - 12, PY - 12, PX + PW + 12, PY + PH + 12], radius=52, fill=(16, 14, 14, 255))
bd.rounded_rectangle([PX - 12, PY - 12, PX + PW + 12, PY + PH + 12], radius=52, outline=(70, 60, 56, 160), width=2)
img = Image.alpha_composite(img, bezel)

img.convert("RGB").save("bg.png", quality=95)
print("bg.png", img.size)
