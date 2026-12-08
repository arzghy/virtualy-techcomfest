from __future__ import annotations

import base64
import io
import warnings
from typing import Literal

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from sklearn.cluster import KMeans

ExtractionMode = Literal["auto", "plain", "pattern", "front"]
ResolvedMode = Literal["plain", "pattern", "front"]

MAX_IMAGE_DIMENSION = 4096
MAX_IMAGE_PIXELS = 16_000_000
TILE_SIZE = 512
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}


class GarmentExtractionError(ValueError):
    def __init__(self, code: str, message: str, status_code: int = 422) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _decode_image(payload: bytes) -> Image.Image:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(payload)) as opened:
                if opened.format not in ALLOWED_IMAGE_FORMATS:
                    raise GarmentExtractionError(
                        "unsupported_image_format",
                        "Only JPEG, PNG, and WebP images are supported.",
                        415,
                    )

                width, height = opened.size
                if (
                    width > MAX_IMAGE_DIMENSION
                    or height > MAX_IMAGE_DIMENSION
                    or width * height > MAX_IMAGE_PIXELS
                ):
                    raise GarmentExtractionError(
                        "image_dimensions_exceeded",
                        (
                            f"Image dimensions must be at most {MAX_IMAGE_DIMENSION}px per side "
                            f"and {MAX_IMAGE_PIXELS:,} pixels in total."
                        ),
                        413,
                    )
                if width < 8 or height < 8:
                    raise GarmentExtractionError(
                        "image_too_small", "Image must be at least 8x8 pixels.", 422
                    )

                opened.seek(0)
                image = ImageOps.exif_transpose(opened).convert("RGBA")
                image.load()
    except GarmentExtractionError:
        raise
    except (Image.DecompressionBombWarning, Image.DecompressionBombError) as exc:
        raise GarmentExtractionError(
            "image_too_large",
            f"Image exceeds the {MAX_IMAGE_PIXELS:,}-pixel safety limit.",
            413,
        ) from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise GarmentExtractionError(
            "invalid_image",
            "The uploaded file is not a readable JPEG, PNG, or WebP image.",
            400,
        ) from exc

    return image


def _corner_references(rgb: np.ndarray) -> np.ndarray:
    height, width = rgb.shape[:2]
    patch_size = max(2, min(height, width) // 20)
    patches = (
        rgb[:patch_size, :patch_size],
        rgb[:patch_size, -patch_size:],
        rgb[-patch_size:, :patch_size],
        rgb[-patch_size:, -patch_size:],
    )
    references = np.stack(
        [np.median(patch.reshape(-1, 3), axis=0) for patch in patches]
    ).astype(np.uint8)
    return cv2.cvtColor(references.reshape(1, -1, 3), cv2.COLOR_RGB2LAB).reshape(
        -1, 3
    )


def _flood_fill_background(rgba: np.ndarray) -> np.ndarray:
    """Return a soft foreground mask using border seeds and corner chroma distance."""
    rgb = np.ascontiguousarray(rgba[:, :, :3])
    height, width = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    references = _corner_references(rgb).astype(np.float32)

    alpha = rgba[:, :, 3]
    fill_mask = np.zeros((height + 2, width + 2), dtype=np.uint8)
    # Transparent pixels are known background and must not connect to opaque
    # fabric that happens to share the same RGB values.
    fill_mask[1:-1, 1:-1] = np.where(alpha < 250, 255, 0).astype(np.uint8)
    flags = (
        8
        | (255 << 8)
        | cv2.FLOODFILL_MASK_ONLY
        | cv2.FLOODFILL_FIXED_RANGE
    )
    tolerance = (22, 22, 22)
    step = max(1, min(height, width) // 64)
    seed_points = {
        (0, 0),
        (width - 1, 0),
        (0, height - 1),
        (width - 1, height - 1),
    }
    seed_points.update((x, 0) for x in range(0, width, step))
    seed_points.update((x, height - 1) for x in range(0, width, step))
    seed_points.update((0, y) for y in range(0, height, step))
    seed_points.update((width - 1, y) for y in range(0, height, step))

    for x, y in seed_points:
        if alpha[y, x] < 250 or fill_mask[y + 1, x + 1]:
            continue
        distance_to_corner = np.min(
            np.linalg.norm(references - lab[y, x], axis=1)
        )
        if distance_to_corner > 40:
            continue
        cv2.floodFill(
            rgb,
            fill_mask,
            (x, y),
            (0, 0, 0),
            tolerance,
            tolerance,
            flags,
        )

    foreground = (fill_mask[1:-1, 1:-1] == 0).astype(np.uint8) * 255
    kernel = np.ones((3, 3), dtype=np.uint8)
    foreground = cv2.morphologyEx(foreground, cv2.MORPH_CLOSE, kernel)
    return cv2.GaussianBlur(foreground, (3, 3), 0)


def _isolate_garment(rgba: np.ndarray) -> tuple[np.ndarray, bool]:
    alpha = rgba[:, :, 3]
    has_transparency = np.any(alpha < 250)
    foreground = _flood_fill_background(rgba)
    background_removed = True
    if has_transparency:
        soft_visible = (alpha > 0) & (alpha < 250)
        foreground[soft_visible] = 255
        foreground = np.minimum(alpha, foreground)

    # A full-frame fabric close-up has no observable background. Keeping it is
    # more useful than rejecting it just because every corner is garment fabric.
    if (
        not has_transparency
        and np.count_nonzero(foreground > 16) < rgba.shape[0] * rgba.shape[1] * 0.01
    ):
        foreground = alpha.copy()
        background_removed = False

    if not np.any(foreground > 16):
        raise GarmentExtractionError(
            "no_garment_detected",
            "No opaque garment pixels were found after background isolation.",
        )

    isolated = rgba.copy()
    isolated[:, :, 3] = foreground
    return isolated, background_removed


def _foreground_box(isolated: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(isolated[:, :, 3] > 128)
    if len(xs) == 0:
        raise GarmentExtractionError(
            "no_garment_detected", "The garment foreground is empty."
        )
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    return x0, y0, x1 - x0, y1 - y0


def _hex_color(rgb: np.ndarray | tuple[int, int, int]) -> str:
    values = np.clip(np.rint(rgb), 0, 255).astype(np.uint8)
    return "#" + "".join(f"{int(channel):02X}" for channel in values)


def _extract_colors(isolated: np.ndarray) -> tuple[
    tuple[int, int, int], str, str, list[dict[str, float | str]]
]:
    pixels = isolated.reshape(-1, 4)
    pixels = pixels[pixels[:, 3] >= 128, :3]
    if len(pixels) == 0:
        raise GarmentExtractionError(
            "no_garment_detected", "No visible pixels are available for color extraction."
        )

    maximum = pixels.max(axis=1)
    minimum = pixels.min(axis=1)
    filtered = pixels[(maximum >= 18) & (minimum <= 248)]
    if len(filtered) >= max(32, len(pixels) // 20):
        pixels = filtered

    rng = np.random.default_rng(42)
    if len(pixels) > 12_000:
        pixels = pixels[rng.choice(len(pixels), 12_000, replace=False)]

    unique_colors = np.unique(pixels, axis=0)
    cluster_count = min(3, len(unique_colors))
    primary_rgb = np.median(pixels, axis=0)
    palette: list[dict[str, float | str]] = []

    if cluster_count > 1:
        model = KMeans(n_clusters=cluster_count, n_init=10, random_state=42)
        labels = model.fit_predict(pixels)
        counts = np.bincount(labels, minlength=cluster_count)
        order = np.argsort(-counts, kind="stable")
        primary_rgb = model.cluster_centers_[order[0]]
        palette = [
            {
                "color": _hex_color(model.cluster_centers_[index]),
                "weight": round(float(counts[index] / len(pixels)), 4),
            }
            for index in order
        ]
        secondary_rgb = model.cluster_centers_[order[1]]
        secondary_weight = counts[order[1]] / len(pixels)
        if (
            secondary_weight < 0.04
            or np.linalg.norm(primary_rgb - secondary_rgb) < 32
        ):
            secondary_rgb = primary_rgb * 0.85
    else:
        palette = [{"color": _hex_color(primary_rgb), "weight": 1.0}]
        secondary_rgb = primary_rgb * 0.85

    return (
        tuple(np.clip(np.rint(primary_rgb), 0, 255).astype(int)),
        _hex_color(primary_rgb),
        _hex_color(secondary_rgb),
        palette,
    )


def _center_crop(
    isolated: np.ndarray, box: tuple[int, int, int, int]
) -> np.ndarray:
    x, y, width, height = box
    crop_width = min(width, max(16, int(round(width * 0.45))))
    crop_height = min(height, max(16, int(round(height * 0.45))))
    left = x + (width - crop_width) // 2
    top = y + (height - crop_height) // 2
    return isolated[top : top + crop_height, left : left + crop_width].copy()


def _analyze_pattern(crop: np.ndarray, primary_rgb: tuple[int, int, int]) -> dict[str, float]:
    foreground = crop[:, :, 3] > 128
    if not np.any(foreground):
        return {"colorDeviation": 0.0, "edgeDensity": 0.0}

    rgb = crop[:, :, :3]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    color_deviation = float(np.mean(np.std(lab[foreground], axis=0)))

    composited = np.empty_like(rgb)
    composited[:] = primary_rgb
    alpha = crop[:, :, 3:4].astype(np.float32) / 255.0
    composited = np.rint(rgb * alpha + composited * (1.0 - alpha)).astype(np.uint8)
    gray = cv2.cvtColor(composited, cv2.COLOR_RGB2GRAY)
    edges = cv2.Canny(gray, 50, 150)
    edge_density = float(np.count_nonzero(edges[foreground]) / np.count_nonzero(foreground))
    return {
        "colorDeviation": round(color_deviation, 6),
        "edgeDensity": round(edge_density, 6),
    }


def _png_data_url(image: Image.Image) -> str:
    output = io.BytesIO()
    image.save(output, format="PNG", optimize=True)
    encoded = base64.b64encode(output.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def _seamless_tile(crop: np.ndarray, primary_rgb: tuple[int, int, int]) -> str:
    patch = Image.new("RGBA", (crop.shape[1], crop.shape[0]), primary_rgb + (255,))
    patch.alpha_composite(Image.fromarray(crop, mode="RGBA"))
    width, height = patch.size

    mirrored = Image.new("RGB", (width * 2, height * 2))
    rgb_patch = patch.convert("RGB")
    mirrored.paste(rgb_patch, (0, 0))
    mirrored.paste(ImageOps.mirror(rgb_patch), (width, 0))
    mirrored.paste(ImageOps.flip(rgb_patch), (0, height))
    mirrored.paste(ImageOps.flip(ImageOps.mirror(rgb_patch)), (width, height))
    tile = mirrored.resize((TILE_SIZE, TILE_SIZE), Image.Resampling.LANCZOS)
    return _png_data_url(tile)


def _front_texture(
    isolated: np.ndarray,
    box: tuple[int, int, int, int],
    primary_rgb: tuple[int, int, int],
) -> str:
    x, y, width, height = box
    garment = Image.fromarray(isolated[y : y + height, x : x + width], mode="RGBA")
    garment.thumbnail((TILE_SIZE, TILE_SIZE), Image.Resampling.LANCZOS)
    texture = Image.new("RGBA", (TILE_SIZE, TILE_SIZE), primary_rgb + (255,))
    position = ((TILE_SIZE - garment.width) // 2, (TILE_SIZE - garment.height) // 2)
    texture.alpha_composite(garment, position)
    return _png_data_url(texture.convert("RGB"))


def extract_garment(payload: bytes, requested_mode: ExtractionMode) -> dict:
    image = _decode_image(payload)
    source_width, source_height = image.size
    isolated, background_removed = _isolate_garment(np.asarray(image))
    box = _foreground_box(isolated)
    primary_rgb, primary_color, secondary_color, palette = _extract_colors(isolated)
    crop = _center_crop(isolated, box)
    analysis = _analyze_pattern(crop, primary_rgb)

    resolved_mode: ResolvedMode
    if requested_mode == "auto":
        resolved_mode = (
            "pattern"
            if analysis["colorDeviation"] >= 15 or analysis["edgeDensity"] >= 0.055
            else "plain"
        )
    else:
        resolved_mode = requested_mode

    texture: str | None = None
    if resolved_mode == "pattern":
        texture = _seamless_tile(crop, primary_rgb)
    elif resolved_mode == "front":
        texture = _front_texture(isolated, box, primary_rgb)

    return {
        "primary_color": primary_color,
        "secondary_color": secondary_color,
        "palette": palette,
        "requested_mode": requested_mode,
        "texture_mode": resolved_mode,
        "pattern_texture": texture,
        "texture_width": TILE_SIZE if texture else None,
        "texture_height": TILE_SIZE if texture else None,
        "source_width": source_width,
        "source_height": source_height,
        "background_removed": background_removed,
        "foreground": {
            "x": box[0],
            "y": box[1],
            "width": box[2],
            "height": box[3],
        },
        "analysis": analysis,
    }
