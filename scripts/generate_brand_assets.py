"""Derive transparent runtime brand assets from the supplied presentation board.

This is an asset-build utility only. It never runs in the browser production
runtime. The manually bounded crops exclude board headings and dividers; the
soft matte removes the light or dark board field without a global threshold.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from PIL import Image


PROJECT_ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = PROJECT_ROOT / "project-input" / "branding" / "emma-branding-source.png"
OUTPUT_DIRECTORY = PROJECT_ROOT / "public" / "assets" / "brand"


@dataclass(frozen=True)
class AssetCrop:
    filename: str
    bounds: tuple[int, int, int, int]
    appearance: str
    erase_regions: tuple[tuple[int, int, int, int], ...] = ()


# Coordinates are measured from the supplied 1448 x 1086 source board. Each
# crop deliberately leaves transparent safety space around the finished mark.
ASSET_CROPS: tuple[AssetCrop, ...] = (
    AssetCrop(
        "emma-horizontal-light.png",
        (0, 30, 830, 435),
        "light",
        ((0, 0, 200, 30), (320, 350, 830, 405)),
    ),
    AssetCrop(
        "emma-wordmark-light.png",
        (320, 190, 830, 302),
        "light",
        ((0, 0, 20, 112),),
    ),
    AssetCrop(
        "emma-icon-light.png",
        (825, 50, 1125, 410),
        "light",
        ((0, 0, 24, 360), (276, 0, 300, 360)),
    ),
    AssetCrop("emma-badge-light.png", (1125, 70, 1440, 400), "light"),
    AssetCrop(
        "emma-horizontal-dark.png",
        (0, 570, 830, 970),
        "dark",
        ((0, 0, 200, 55), (300, 350, 830, 400)),
    ),
    AssetCrop(
        "emma-wordmark-dark.png",
        (320, 720, 830, 832),
        "dark",
        ((0, 0, 20, 112),),
    ),
    AssetCrop(
        "emma-icon-dark.png",
        (825, 590, 1125, 950),
        "dark",
        ((0, 0, 300, 40), (0, 0, 24, 360), (276, 0, 300, 360)),
    ),
    AssetCrop(
        "emma-badge-dark.png",
        (1125, 600, 1440, 930),
        "dark",
        ((0, 0, 315, 40),),
    ),
)


def clamp_byte(value: float) -> int:
    return max(0, min(255, round(value)))


def alpha_for_light_pixel(red: int, green: int, blue: int) -> int:
    """Preserve dark/silver/blue artwork while softly removing the pale board."""

    if min(red, green, blue) > 215 and max(red, green, blue) - min(red, green, blue) < 20:
        return 0

    darkness = 255 - min(red, green, blue)
    chroma = max(red, green, blue) - min(red, green, blue)
    blue_bias = max(0, blue - ((red + green) / 2))
    signal = max(darkness * 1.2, chroma * 1.45, blue_bias * 2.4)

    return clamp_byte((signal - 12) * 4.9)


def alpha_for_dark_pixel(red: int, green: int, blue: int) -> int:
    """Preserve silver and cyan artwork while softly removing the navy board."""

    if red < 52 and green < 88 and blue < 128:
        return 0

    brightness = max(red, green, blue)
    chroma = max(red, green, blue) - min(red, green, blue)
    cyan_bias = max(0, blue - red)
    signal = max((brightness - 62) * 1.7, (chroma - 58) * 2.5, (cyan_bias - 72) * 2.3)

    return clamp_byte((signal - 4) * 4.2)


def soften_background(crop: Image.Image, appearance: str) -> Image.Image:
    """Create an alpha matte and remove the known board colour from edge pixels."""

    source = crop.convert("RGB")
    background = (248, 249, 252) if appearance == "light" else (2, 20, 35)
    alpha_for_pixel = alpha_for_light_pixel if appearance == "light" else alpha_for_dark_pixel
    result = Image.new("RGBA", source.size)
    source_pixels = source.load()
    result_pixels = result.load()

    for y in range(source.height):
        for x in range(source.width):
            red, green, blue = source_pixels[x, y]
            alpha = alpha_for_pixel(red, green, blue)
            if alpha < 14:
                result_pixels[x, y] = (0, 0, 0, 0)
                continue

            opacity = alpha / 255
            # Unmatte semi-transparent anti-aliased edges against the board
            # field so no light or dark rectangular fringe survives.
            result_pixels[x, y] = (
                clamp_byte((red - background[0] * (1 - opacity)) / opacity),
                clamp_byte((green - background[1] * (1 - opacity)) / opacity),
                clamp_byte((blue - background[2] * (1 - opacity)) / opacity),
                alpha,
            )

    return result


def erase_presentation_content(image: Image.Image, regions: tuple[tuple[int, int, int, int], ...]) -> None:
    alpha = image.getchannel("A")
    for left, top, right, bottom in regions:
        alpha.paste(0, (left, top, right, bottom))
    image.putalpha(alpha)


def export_asset(source: Image.Image, asset: AssetCrop) -> None:
    crop = source.crop(asset.bounds)
    output = soften_background(crop, asset.appearance)
    erase_presentation_content(output, asset.erase_regions)
    output.save(OUTPUT_DIRECTORY / asset.filename, format="PNG", optimize=True)


def main() -> None:
    if not SOURCE_PATH.exists():
        raise FileNotFoundError(f"Brand source is missing: {SOURCE_PATH}")

    OUTPUT_DIRECTORY.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE_PATH) as source:
        if source.size != (1448, 1086):
            raise ValueError(f"Unexpected source-board dimensions: {source.size}")
        for asset in ASSET_CROPS:
            export_asset(source, asset)

    print(f"Generated {len(ASSET_CROPS)} transparent brand assets in {OUTPUT_DIRECTORY}")


if __name__ == "__main__":
    main()
