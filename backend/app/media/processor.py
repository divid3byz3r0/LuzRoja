"""Server-side canonical photo processing.

Re-encodes uploaded photos to WebP, strips metadata, resizes to a safe maximum,
computes a server-side perceptual hash and applies a prominent Luz Roja
watermark (diagonal tiled text + corner badge). Runs in the media worker.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageDraw, ImageFont, ImageOps, UnidentifiedImageError

MAX_DIMENSION = 2048
MIN_DIMENSION = 64
WEBP_QUALITY = 85
WATERMARK_TEXT = "Luz Roja"
WATERMARK_DOMAIN = "luzroja.vip"

_FONT_CANDIDATES = (
    os.environ.get("MEDIA_WATERMARK_FONT", ""),
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
)


@dataclass(frozen=True)
class ProcessedPhoto:
    data: bytes
    perceptual_hash: str
    width: int
    height: int


def _load_font(size: int) -> ImageFont.ImageFont:
    for path in _FONT_CANDIDATES:
        if path and os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _make_stamp(text: str, font_size: int) -> Image.Image:
    font = _load_font(font_size)
    stroke_width = max(1, font_size // 18)
    probe = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    bbox = probe.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
    pad = max(4, font_size // 5)
    width = max(1, bbox[2] - bbox[0] + pad * 2)
    height = max(1, bbox[3] - bbox[1] + pad * 2)
    stamp = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(stamp)
    draw.text(
        (pad - bbox[0], pad - bbox[1]),
        text,
        font=font,
        fill=(255, 255, 255, 105),
        stroke_width=stroke_width,
        stroke_fill=(0, 0, 0, 80),
    )
    return stamp.rotate(28, expand=True, resample=Image.Resampling.BICUBIC)


def apply_watermark(img: Image.Image) -> Image.Image:
    base = img.convert("RGBA")
    width, height = base.size
    scale = max(width, height)
    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))

    # Repeated diagonal watermark pattern across the whole image.
    tile_font_size = max(20, int(scale * 0.048))
    stamp = _make_stamp(WATERMARK_TEXT, tile_font_size)
    spacing_x = stamp.width + max(18, int(scale * 0.06))
    spacing_y = max(stamp.height * 2, int(scale * 0.16))
    y = -stamp.height
    row = 0
    while y < height + stamp.height:
        x = -stamp.width if row % 2 == 0 else -stamp.width // 2
        while x < width + stamp.width:
            overlay.alpha_composite(stamp, (x, y))
            x += spacing_x
        y += spacing_y
        row += 1

    # Prominent corner badge.
    draw = ImageDraw.Draw(overlay)
    title_size = max(18, int(scale * 0.036))
    sub_size = max(11, int(scale * 0.020))
    title_font = _load_font(title_size)
    sub_font = _load_font(sub_size)
    title_bbox = probe_bbox = draw.textbbox((0, 0), WATERMARK_TEXT, font=title_font)
    sub_bbox = draw.textbbox((0, 0), WATERMARK_DOMAIN, font=sub_font)
    title_w = title_bbox[2] - title_bbox[0]
    title_h = title_bbox[3] - title_bbox[1]
    sub_w = sub_bbox[2] - sub_bbox[0]
    sub_h = sub_bbox[3] - sub_bbox[1]
    pad_x = max(10, int(scale * 0.018))
    pad_y = max(7, int(scale * 0.012))
    gap = max(2, int(scale * 0.004))
    badge_w = max(title_w, sub_w) + pad_x * 2
    badge_h = title_h + sub_h + gap + pad_y * 2
    margin = max(10, int(scale * 0.025))
    x0 = max(0, width - badge_w - margin)
    y0 = max(0, height - badge_h - margin)
    radius = max(6, int(scale * 0.012))
    outline = max(2, int(scale * 0.004))
    draw.rounded_rectangle(
        (x0, y0, x0 + badge_w, y0 + badge_h),
        radius=radius,
        fill=(10, 10, 10, 205),
        outline=(215, 38, 45, 240),
        width=outline,
    )
    draw.text(
        (x0 + pad_x - title_bbox[0], y0 + pad_y - title_bbox[1]),
        WATERMARK_TEXT,
        font=title_font,
        fill=(255, 255, 255, 245),
    )
    draw.text(
        (x0 + pad_x - sub_bbox[0], y0 + pad_y + title_h + gap - sub_bbox[1]),
        WATERMARK_DOMAIN,
        font=sub_font,
        fill=(255, 255, 255, 215),
    )

    return Image.alpha_composite(base, overlay).convert("RGB")


def average_hash(img: Image.Image) -> str:
    small = img.convert("L").resize((8, 8), Image.Resampling.LANCZOS)
    pixels = list(small.tobytes())
    avg = sum(pixels) / len(pixels)
    value = 0
    for pixel in pixels:
        value = (value << 1) | (1 if pixel >= avg else 0)
    return f"{value:016x}"


def process_photo_bytes(data: bytes) -> ProcessedPhoto:
    try:
        with Image.open(BytesIO(data)) as source:
            source.load()
            img = ImageOps.exif_transpose(source).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ValueError("Invalid or unreadable image") from exc
    except Exception as exc:  # DecompressionBombError and other Pillow errors
        if exc.__class__.__name__ == "DecompressionBombError":
            raise ValueError("Image dimensions are too large") from exc
        raise ValueError("Invalid image file") from exc

    width, height = img.size
    if min(width, height) < MIN_DIMENSION:
        raise ValueError(f"Image is too small (minimum {MIN_DIMENSION}px per side)")
    if max(width, height) > MAX_DIMENSION:
        img.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)

    img.info.clear()
    processed = apply_watermark(img)
    processed.info.clear()
    perceptual_hash = average_hash(processed)

    output = BytesIO()
    processed.save(output, format="WEBP", quality=WEBP_QUALITY, method=6)
    return ProcessedPhoto(
        data=output.getvalue(),
        perceptual_hash=perceptual_hash,
        width=processed.width,
        height=processed.height,
    )
