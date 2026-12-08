import base64
import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import image_processing
import main

client = TestClient(main.app)


def png_bytes(rgba: np.ndarray) -> bytes:
    output = io.BytesIO()
    Image.fromarray(rgba, mode="RGBA").save(output, format="PNG")
    return output.getvalue()


def solid_garment() -> bytes:
    image = np.full((240, 240, 4), (255, 255, 255, 255), dtype=np.uint8)
    image[30:210, 40:200] = (255, 0, 0, 255)
    return png_bytes(image)


def post_image(payload: bytes, mode: str = "auto", content_type: str = "image/png"):
    return client.post(
        "/vision/extract-garment",
        files={"file": ("garment.png", payload, content_type)},
        data={"mode": mode},
    )


def test_plain_mode_removes_corner_background_and_extracts_colors():
    response = post_image(solid_garment(), "plain")

    assert response.status_code == 200
    result = response.json()
    assert result["primaryColor"] == "#FF0000"
    assert result["secondaryColor"] == "#D90000"
    assert result["requestedMode"] == "plain"
    assert result["textureMode"] == "plain"
    assert result["patternTexture"] is None
    assert result["textureWidth"] is None
    assert result["backgroundRemoved"] is True
    assert result["foreground"] == {"x": 40, "y": 30, "width": 160, "height": 180}
    assert result["palette"][0]["color"] == "#FF0000"


def test_auto_detects_pattern_and_returns_512px_seamless_tile():
    image = np.full((240, 240, 4), (255, 255, 255, 255), dtype=np.uint8)
    garment = image[20:220, 45:195]
    garment[:, :, :] = (210, 20, 30, 255)
    garment[:, ::24, :] = (20, 40, 220, 255)
    garment[:, 12::24, :] = (20, 40, 220, 255)

    response = post_image(png_bytes(image), "auto")

    assert response.status_code == 200
    result = response.json()
    assert result["textureMode"] == "pattern"
    assert result["textureWidth"] == 512
    assert result["textureHeight"] == 512
    assert result["patternTexture"].startswith("data:image/png;base64,")
    tile_bytes = base64.b64decode(result["patternTexture"].split(",", 1)[1])
    with Image.open(io.BytesIO(tile_bytes)) as tile:
        assert tile.size == (512, 512)
        pixels = np.asarray(tile).astype(np.int16)
        assert np.abs(pixels[:, 0] - pixels[:, -1]).mean() <= 2
        assert np.abs(pixels[0, :] - pixels[-1, :]).mean() <= 2


def test_auto_detects_a_solid_garment_as_plain():
    response = post_image(solid_garment(), "auto")

    assert response.status_code == 200
    assert response.json()["textureMode"] == "plain"
    assert response.json()["patternTexture"] is None


def test_transparent_png_is_used_directly():
    image = np.zeros((100, 120, 4), dtype=np.uint8)
    image[10:90, 25:95] = (20, 190, 80, 255)

    response = post_image(png_bytes(image), "plain")

    assert response.status_code == 200
    result = response.json()
    assert result["primaryColor"] == "#14BE50"
    assert result["foreground"] == {"x": 25, "y": 10, "width": 70, "height": 80}


def test_white_garment_survives_transparent_white_background():
    image = np.zeros((100, 120, 4), dtype=np.uint8)
    image[:, :, :3] = 255
    image[10:90, 25:95] = (255, 255, 255, 255)

    response = post_image(png_bytes(image), "plain")

    assert response.status_code == 200
    result = response.json()
    assert result["primaryColor"] == "#FFFFFF"
    assert result["foreground"] == {"x": 25, "y": 10, "width": 70, "height": 80}


def test_soft_alpha_pixel_does_not_disable_background_isolation():
    image = np.full((240, 240, 4), (255, 255, 255, 255), dtype=np.uint8)
    image[30:210, 40:200] = (255, 0, 0, 255)
    image[100, 100] = (255, 0, 0, 200)

    response = post_image(png_bytes(image), "plain")

    assert response.status_code == 200
    result = response.json()
    assert result["primaryColor"] == "#FF0000"
    assert result["backgroundRemoved"] is True
    assert result["foreground"] == {"x": 40, "y": 30, "width": 160, "height": 180}


def test_semitransparent_garment_is_not_treated_as_background():
    image = np.zeros((100, 120, 4), dtype=np.uint8)
    image[10:90, 25:95] = (20, 190, 80, 200)

    response = post_image(png_bytes(image), "plain")

    assert response.status_code == 200
    result = response.json()
    assert result["primaryColor"] == "#14BE50"
    assert result["foreground"] == {"x": 25, "y": 10, "width": 70, "height": 80}


def test_front_mode_returns_full_garment_projection():
    response = post_image(solid_garment(), "front")

    assert response.status_code == 200
    result = response.json()
    assert result["textureMode"] == "front"
    assert result["patternTexture"] is not None
    assert result["textureWidth"] == 512


def test_pattern_can_be_forced_for_a_solid_garment():
    response = post_image(solid_garment(), "pattern")

    assert response.status_code == 200
    assert response.json()["textureMode"] == "pattern"
    assert response.json()["patternTexture"] is not None


def test_rejects_unsupported_media_type():
    response = post_image(b"not an image", content_type="image/gif")

    assert response.status_code == 415
    assert response.json()["detail"]["code"] == "unsupported_media_type"


def test_rejects_invalid_image():
    response = post_image(b"not an image")

    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "invalid_image"


def test_deferred_decode_failure_is_a_bad_request(monkeypatch: pytest.MonkeyPatch):
    def fail_transpose(_image: Image.Image) -> Image.Image:
        raise SyntaxError("Malformed deferred metadata")

    monkeypatch.setattr(image_processing.ImageOps, "exif_transpose", fail_transpose)

    response = post_image(solid_garment())

    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "invalid_image"


def test_rejects_invalid_mode():
    response = post_image(solid_garment(), "solid")

    assert response.status_code == 422


def test_rejects_upload_over_configured_limit(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(main, "MAX_UPLOAD_BYTES", 32)

    response = post_image(b"x" * 33)

    assert response.status_code == 413
    assert response.json()["detail"]["code"] == "upload_too_large"


def test_rejects_excessive_dimensions():
    payload = png_bytes(np.zeros((1, 4097, 4), dtype=np.uint8))

    response = post_image(payload)

    assert response.status_code == 413
    assert response.json()["detail"]["code"] == "image_dimensions_exceeded"


def test_rejects_fully_transparent_image():
    response = post_image(png_bytes(np.zeros((64, 64, 4), dtype=np.uint8)))

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "no_garment_detected"
