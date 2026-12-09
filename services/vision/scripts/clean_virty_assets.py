"""Clean and pixel-align Virty mascot WebP layers for Virtualy landing page.

Takes the cleaned solid-white Virty base image, removes its white background via
border flood-fill + anti-aliased color decontamination (protecting white chest
and face feathers), registers it onto the original 1851x1919 coordinate grid so
the waving wing and smiling eye overlays align pixel-for-pixel, preserves the
small shoulder pivot stub underneath the waving wing, and cleans dark fringe
remnants on the wing layer.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


def remove_white_background(rgb: np.ndarray) -> np.ndarray:
    """Convert pure-white exterior background to clean anti-aliased alpha RGBA."""
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.float32)
    g = rgb[:, :, 1].astype(np.float32)
    b = rgb[:, :, 2].astype(np.float32)

    # Exterior white pixels (high luminance, low saturation)
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    near_white = ((min_c >= 235) & ((max_c - min_c) <= 18)).astype(np.uint8)

    # Flood-fill from all 4 image edges so enclosed white chest/face feathers stay opaque
    ff_mask = np.zeros((h + 2, w + 2), np.uint8)
    bg = np.zeros((h, w), np.uint8)
    work = near_white.copy()
    for x in range(w):
        if work[0, x] == 1:
            cv2.floodFill(work, ff_mask, (x, 0), 2)
        if work[h - 1, x] == 1:
            cv2.floodFill(work, ff_mask, (x, h - 1), 2)
    for y in range(h):
        if work[y, 0] == 1:
            cv2.floodFill(work, ff_mask, (0, y), 2)
        if work[y, w - 1] == 1:
            cv2.floodFill(work, ff_mask, (w - 1, y), 2)
    bg[work == 2] = 1

    # Also clear tiny enclosed pure-white background holes in the crest/tail gaps
    # without touching the white face/chest/wing feathers:
    # Exterior flood-fill already reaches all open gaps; check 1-2px edge fringe.
    kernel3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    bg_dilated = cv2.dilate(bg, kernel3, iterations=2)
    edge_band = (bg_dilated == 1) & (bg == 0)

    alpha = np.where(bg == 1, 0.0, 1.0).astype(np.float32)

    # Soft anti-aliased alpha & white-fringe decontamination on the 2px boundary band
    dist_white = np.sqrt((255.0 - r) ** 2 + (255.0 - g) ** 2 + (255.0 - b) ** 2)
    edge_alpha = np.clip(dist_white / 95.0, 0.0, 1.0)
    alpha[edge_band] = edge_alpha[edge_band]

    out_rgb = rgb.astype(np.float32)
    decon_mask = edge_band & (alpha > 0.02) & (alpha < 0.99)
    for c in range(3):
        ch = out_rgb[:, :, c]
        ch[decon_mask] = np.clip(
            (ch[decon_mask] - 255.0 * (1.0 - alpha[decon_mask])) / alpha[decon_mask],
            0.0,
            255.0,
        )
        ch[alpha <= 0.02] = 0.0

    rgba = np.dstack([out_rgb, alpha * 255.0]).astype(np.uint8)
    return rgba


def bbox_from_alpha(rgba: np.ndarray, threshold: int = 32) -> tuple[int, int, int, int]:
    ys, xs = np.where(rgba[:, :, 3] > threshold)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def align_cleaned_to_original(orig_rgba: np.ndarray, clean_rgba: np.ndarray) -> np.ndarray:
    """Register clean_rgba onto orig_rgba's exact canvas (W x H) using bbox + ECC."""
    oh, ow = orig_rgba.shape[:2]

    # Mask out the right wing stub when computing original bbox so horizontal span matches
    orig_body = orig_rgba.copy()
    orig_body[int(oh * 0.40) : int(oh * 0.52), int(ow * 0.65) : int(ow * 0.76), 3] = 0

    ox0, oy0, ox1, oy1 = bbox_from_alpha(orig_body)
    cx0, cy0, cx1, cy1 = bbox_from_alpha(clean_rgba)

    inv_scale_x = (cx1 - cx0) / max(1, ox1 - ox0)
    inv_scale_y = (cy1 - cy0) / max(1, oy1 - oy0)
    inv_scale = 0.5 * (inv_scale_x + inv_scale_y)

    # Transform mapping original (destination) coords -> cleaned (source) coords
    tx = (cx0 + cx1) * 0.5 - inv_scale * (ox0 + ox1) * 0.5
    ty = (cy0 + cy1) * 0.5 - inv_scale * (oy0 + oy1) * 0.5
    warp = np.array([[inv_scale, 0.0, tx], [0.0, inv_scale, ty]], dtype=np.float32)

    # Prepare white-composited grayscale images for fine ECC refinement
    def to_gray_on_white(img_rgba: np.ndarray) -> np.ndarray:
        a = img_rgba[:, :, 3:4].astype(np.float32) / 255.0
        comp = img_rgba[:, :, :3].astype(np.float32) * a + 255.0 * (1.0 - a)
        return cv2.cvtColor(comp.astype(np.uint8), cv2.COLOR_RGB2GRAY)

    orig_gray = to_gray_on_white(orig_rgba)
    clean_gray = to_gray_on_white(clean_rgba)

    # Refine alignment on downscaled images focusing on head/beak/face/torso/wing (away from artifacts)
    ds = 0.25
    orig_small = cv2.resize(orig_gray, (0, 0), fx=ds, fy=ds, interpolation=cv2.INTER_AREA)
    clean_small = cv2.resize(clean_gray, (0, 0), fx=ds, fy=ds, interpolation=cv2.INTER_AREA)

    # Weight mask covering face, eye, beak, chest, left wing, and legs
    mask_small = np.zeros_like(orig_small, dtype=np.uint8)
    sh, sw = orig_small.shape
    mask_small[int(sh * 0.16) : int(sh * 0.90), int(sw * 0.10) : int(sw * 0.72)] = 255
    # Exclude the black crest/neck artifact band and the right wing stub from ECC matching
    mask_small[int(sh * 0.08) : int(sh * 0.46), int(sw * 0.34) : int(sw * 0.50)] = 0
    mask_small[int(sh * 0.40) : int(sh * 0.52), int(sw * 0.64) : int(sw * 0.78)] = 0

    warp_small = warp.copy()
    warp_small[0, 2] *= ds
    warp_small[1, 2] *= ds

    try:
        criteria = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 120, 1e-5)
        cc, refined = cv2.findTransformECC(
            orig_small,
            clean_small,
            warp_small,
            cv2.MOTION_AFFINE,
            criteria,
            mask_small,
            3,
        )
        refined[0, 2] /= ds
        refined[1, 2] /= ds
        warp = refined
        print(f"ECC alignment succeeded (correlation={cc:.4f})")
    except cv2.error as exc:
        print(f"ECC refinement skipped ({exc}); using bounding-box alignment.")

    # Warp in premultiplied-alpha space to prevent dark edge halos during interpolation
    clean_f = clean_rgba.astype(np.float32)
    alpha_src = clean_f[:, :, 3:4] / 255.0
    premult = np.concatenate([clean_f[:, :, :3] * alpha_src, clean_f[:, :, 3:4]], axis=2)
    warped = cv2.warpAffine(
        premult,
        warp,
        (ow, oh),
        flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0.0, 0.0, 0.0, 0.0),
    )
    a_w = np.clip(warped[:, :, 3:4] / 255.0, 0.0, 1.0)
    rgb_w = np.where(a_w > 1e-3, warped[:, :, :3] / np.maximum(a_w, 1e-3), 0.0)
    aligned = np.concatenate([np.clip(rgb_w, 0.0, 255.0), np.clip(warped[:, :, 3:4], 0.0, 255.0)], axis=2).astype(
        np.uint8
    )

    # Preserve the tiny blue shoulder stub under the waving wing so rotating the wing leaves no gap
    stub_y0, stub_y1 = int(oh * 0.41), int(oh * 0.51)
    stub_x0, stub_x1 = int(ow * 0.64), int(ow * 0.75)
    stub_patch = orig_rgba[stub_y0:stub_y1, stub_x0:stub_x1].copy()
    sr = stub_patch[:, :, 0].astype(np.int16)
    sb = stub_patch[:, :, 2].astype(np.int16)
    sa = stub_patch[:, :, 3]
    is_blue_stub = (sa > 30) & (sb - sr > 25)
    stub_patch[~is_blue_stub] = 0

    # Alpha-composite aligned bird OVER the tiny blue shoulder stub
    base_patch = aligned[stub_y0:stub_y1, stub_x0:stub_x1].astype(np.float32)
    under_patch = stub_patch.astype(np.float32)
    a_top = base_patch[:, :, 3:4] / 255.0
    a_bot = under_patch[:, :, 3:4] / 255.0
    a_out = a_top + a_bot * (1.0 - a_top)
    rgb_out = np.where(
        a_out > 1e-4,
        (base_patch[:, :, :3] * a_top + under_patch[:, :, :3] * a_bot * (1.0 - a_top)) / np.maximum(a_out, 1e-4),
        0.0,
    )
    aligned[stub_y0:stub_y1, stub_x0:stub_x1, :3] = np.clip(rgb_out, 0, 255).astype(np.uint8)
    aligned[stub_y0:stub_y1, stub_x0:stub_x1, 3] = np.clip(a_out[:, :, 0] * 255.0, 0, 255).astype(np.uint8)

    return aligned


def clean_wing_fringe(wing_rgba: np.ndarray) -> np.ndarray:
    """Remove faint dark grey/brown bg-removal remnants along the outer wing edges."""
    out = wing_rgba.copy()
    r = out[:, :, 0].astype(np.int16)
    g = out[:, :, 1].astype(np.int16)
    b = out[:, :, 2].astype(np.int16)
    a = out[:, :, 3]

    # Blue wing feathers always have strong blue dominance; bg remnants are dark neutral/brown
    dark_neutral = (a > 0) & (np.maximum(np.maximum(r, g), b) < 125) & ((b - r) < 25)
    # Only strip dark neutral pixels within 14px of transparent background
    trans = (a < 20).astype(np.uint8)
    near_trans = cv2.dilate(trans, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))) > 0
    out[dark_neutral & near_trans] = 0
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--orig-base",
        type=Path,
        default=Path(r"d:\landing-virtualy\src\assets\vivi-base.webp"),
    )
    parser.add_argument(
        "--orig-wing",
        type=Path,
        default=Path(r"d:\landing-virtualy\src\assets\vivi-wing.webp"),
    )
    parser.add_argument(
        "--cleaned-base",
        type=Path,
        default=Path(
            r"C:\Users\Faza Izzaturrafi\.gemini\antigravity\brain\c78982ae-0e29-41d8-a87c-c442e2966581\vivi_base_cleaned_1796787737319.jpg"
        ),
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path(r"d:\virtualy\frontend\public\images\landing"),
    )
    args = parser.parse_args()

    orig_base = np.array(Image.open(args.orig_base).convert("RGBA"))
    clean_rgb = np.array(Image.open(args.cleaned_base).convert("RGB"))
    orig_wing = np.array(Image.open(args.orig_wing).convert("RGBA"))

    clean_rgba = remove_white_background(clean_rgb)
    aligned_base = align_cleaned_to_original(orig_base, clean_rgba)
    cleaned_wing = clean_wing_fringe(orig_wing)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    out_base = args.out_dir / "vivi-base.webp"
    out_wing = args.out_dir / "vivi-wing.webp"

    Image.fromarray(aligned_base, "RGBA").save(out_base, format="WEBP", lossless=False, quality=95, method=6)
    Image.fromarray(cleaned_wing, "RGBA").save(out_wing, format="WEBP", lossless=False, quality=95, method=6)
    print(f"Saved cleaned Virty assets:\n  - {out_base}\n  - {out_wing}")


if __name__ == "__main__":
    main()
