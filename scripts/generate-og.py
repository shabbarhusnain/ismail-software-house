from PIL import Image, ImageDraw, ImageFont
import os

W, H = 1200, 630
img = Image.new("RGB", (W, H), (8, 17, 32))
draw = ImageDraw.Draw(img)

# Soft gradient-style bands
for y in range(H):
    r = int(8 + (16 - 8) * (y / H))
    g = int(17 + (35 - 17) * (y / H))
    b = int(32 + (66 - 32) * (y / H))
    draw.line([(0, y), (W, y)], fill=(r, g, b))

# Subtle geometric accent arcs
draw.ellipse([820, -140, 1460, 500], outline=(34, 211, 238), width=2)
draw.ellipse([900, 180, 1400, 680], outline=(59, 130, 246), width=2)

# Brand badge
draw.rounded_rectangle([84, 88, 168, 172], radius=18, fill=(17, 30, 51), outline=(56, 189, 248), width=2)

def load_font(size, bold=False):
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()

font_mark = load_font(28, bold=True)
font_kicker = load_font(22, bold=True)
font_title = load_font(62, bold=True)
font_sub = load_font(28, bold=False)
font_foot = load_font(22, bold=False)

draw.text((104, 114), "{ }", fill=(56, 189, 248), font=font_mark)
draw.text((196, 116), "ISMAIL SOFTWARE HOUSE", fill=(125, 211, 252), font=font_kicker)
draw.text((84, 226), "Websites, Web Apps", fill=(238, 244, 252), font=font_title)
draw.text((84, 302), "& Custom Software", fill=(56, 189, 248), font=font_title)
draw.text((84, 408), "Built for local businesses in Pakistan and online clients.", fill=(180, 198, 222), font=font_sub)

# Accent rule & footer
draw.rectangle([84, 518, 220, 523], fill=(34, 211, 238))
draw.text((84, 542), "Bhowana, Chiniot, Pakistan  •  Book a free consultation", fill=(148, 168, 196), font=font_foot)

os.makedirs("public", exist_ok=True)
img.save("public/og.png", "PNG", optimize=True)
print("Generated public/og.png (1200x630)")
