"""Dependency-free structural validation for generated transparent brand PNGs."""

from __future__ import annotations

from pathlib import Path
import struct
import unittest
import zlib


PROJECT_ROOT = Path(__file__).resolve().parents[2]
ASSET_DIRECTORY = PROJECT_ROOT / "public" / "assets" / "brand"
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
EXPECTED_DIMENSIONS = {
    "emma-badge-dark.png": (315, 330),
    "emma-badge-light.png": (315, 330),
    "emma-horizontal-dark.png": (830, 400),
    "emma-horizontal-light.png": (830, 405),
    "emma-icon-dark.png": (300, 360),
    "emma-icon-light.png": (300, 360),
    "emma-wordmark-dark.png": (510, 112),
    "emma-wordmark-light.png": (510, 112),
}
PRESENTATION_REGIONS = {
    # Deliberate alpha-only exclusions for board labels and dividers that fall
    # inside otherwise useful source-board crop rectangles.
    "emma-horizontal-light.png": ((0, 0, 200, 30), (320, 350, 830, 405)),
    "emma-horizontal-dark.png": ((0, 0, 200, 55), (300, 350, 830, 400)),
    "emma-icon-light.png": ((0, 0, 24, 360), (276, 0, 300, 360)),
    "emma-icon-dark.png": ((0, 0, 300, 40), (0, 0, 24, 360), (276, 0, 300, 360)),
    "emma-badge-dark.png": ((0, 0, 315, 40),),
}


def paeth(left: int, above: int, upper_left: int) -> int:
    prediction = left + above - upper_left
    left_distance = abs(prediction - left)
    above_distance = abs(prediction - above)
    upper_left_distance = abs(prediction - upper_left)
    if left_distance <= above_distance and left_distance <= upper_left_distance:
        return left
    if above_distance <= upper_left_distance:
        return above
    return upper_left


def read_rgba_png(path: Path) -> tuple[int, int, list[int]]:
    payload = path.read_bytes()
    if not payload.startswith(PNG_SIGNATURE):
        raise AssertionError(f"{path.name} is not a PNG file.")

    position = len(PNG_SIGNATURE)
    width = height = bit_depth = color_type = interlace = None
    data_parts: list[bytes] = []
    while position < len(payload):
        chunk_length = struct.unpack(">I", payload[position : position + 4])[0]
        chunk_type = payload[position + 4 : position + 8]
        chunk_data = payload[position + 8 : position + 8 + chunk_length]
        position += 12 + chunk_length
        if chunk_type == b"IHDR":
            width, height, bit_depth, color_type, _compression, _filter, interlace = struct.unpack(
                ">IIBBBBB", chunk_data
            )
        elif chunk_type == b"IDAT":
            data_parts.append(chunk_data)
        elif chunk_type == b"IEND":
            break

    if None in (width, height, bit_depth, color_type, interlace):
        raise AssertionError(f"{path.name} is missing PNG metadata.")
    if bit_depth != 8 or color_type != 6 or interlace != 0:
        raise AssertionError(
            f"{path.name} must be a non-interlaced 8-bit RGBA PNG, got "
            f"bit depth {bit_depth}, color type {color_type}, interlace {interlace}."
        )

    assert width is not None and height is not None
    row_size = width * 4
    decoded = zlib.decompress(b"".join(data_parts))
    if len(decoded) != height * (row_size + 1):
        raise AssertionError(f"{path.name} has an unexpected scanline length.")

    previous = bytearray(row_size)
    alpha: list[int] = []
    offset = 0
    for _ in range(height):
        filter_type = decoded[offset]
        offset += 1
        encoded = decoded[offset : offset + row_size]
        offset += row_size
        row = bytearray(row_size)
        for index, value in enumerate(encoded):
            left = row[index - 4] if index >= 4 else 0
            above = previous[index]
            upper_left = previous[index - 4] if index >= 4 else 0
            if filter_type == 0:
                row[index] = value
            elif filter_type == 1:
                row[index] = (value + left) & 0xFF
            elif filter_type == 2:
                row[index] = (value + above) & 0xFF
            elif filter_type == 3:
                row[index] = (value + ((left + above) // 2)) & 0xFF
            elif filter_type == 4:
                row[index] = (value + paeth(left, above, upper_left)) & 0xFF
            else:
                raise AssertionError(f"{path.name} has unsupported PNG filter {filter_type}.")
        alpha.extend(row[3::4])
        previous = row

    return width, height, alpha


class TestBrandAssets(unittest.TestCase):
    def test_expected_transparent_assets_exist_with_safe_alpha_bounds(self) -> None:
        self.assertEqual(
            {path.name for path in ASSET_DIRECTORY.glob("*.png")},
            set(EXPECTED_DIMENSIONS),
        )

        for filename, dimensions in EXPECTED_DIMENSIONS.items():
            with self.subTest(filename=filename):
                width, height, alpha = read_rgba_png(ASSET_DIRECTORY / filename)
                self.assertEqual((width, height), dimensions)
                self.assertIn(0, alpha)
                self.assertGreater(max(alpha), 0)
                self.assertEqual(alpha[0], 0)
                self.assertEqual(alpha[width - 1], 0)
                self.assertEqual(alpha[(height - 1) * width], 0)
                self.assertEqual(alpha[-1], 0)

                opaque_coordinates = [
                    (index % width, index // width) for index, value in enumerate(alpha) if value > 0
                ]
                self.assertTrue(opaque_coordinates)
                left = min(x for x, _ in opaque_coordinates)
                right = max(x for x, _ in opaque_coordinates)
                top = min(y for _, y in opaque_coordinates)
                bottom = max(y for _, y in opaque_coordinates)
                self.assertGreaterEqual(left, 8)
                self.assertGreaterEqual(top, 8)
                self.assertGreaterEqual(width - 1 - right, 8)
                self.assertGreaterEqual(height - 1 - bottom, 8)
                self.assertGreater(sum(value == 0 for value in alpha), len(alpha) // 10)

                for left, top, right, bottom in PRESENTATION_REGIONS.get(filename, ()):
                    with self.subTest(filename=filename, region=(left, top, right, bottom)):
                        region_alpha = [
                            alpha[y * width + x]
                            for y in range(top, bottom)
                            for x in range(left, right)
                        ]
                        self.assertTrue(
                            all(value == 0 for value in region_alpha),
                            "presentation-board label or divider region must be transparent",
                        )

    def test_asset_names_are_neutral_and_light_dark_pairs_are_complete(self) -> None:
        for filename in EXPECTED_DIMENSIONS:
            with self.subTest(filename=filename):
                self.assertRegex(filename, r"^emma-(badge|horizontal|icon|wordmark)-(light|dark)\.png$")

        for variant in ("badge", "horizontal", "icon", "wordmark"):
            self.assertIn(f"emma-{variant}-light.png", EXPECTED_DIMENSIONS)
            self.assertIn(f"emma-{variant}-dark.png", EXPECTED_DIMENSIONS)


if __name__ == "__main__":
    unittest.main()
