from __future__ import annotations

from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from image_processing import (
    ExtractionMode,
    GarmentExtractionError,
    extract_garment,
)

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class PaletteColor(CamelModel):
    color: str
    weight: float


class ForegroundBox(CamelModel):
    x: int
    y: int
    width: int
    height: int


class PatternAnalysis(CamelModel):
    color_deviation: float
    edge_density: float


class GarmentExtractionResponse(CamelModel):
    primary_color: str
    secondary_color: str
    palette: list[PaletteColor]
    requested_mode: ExtractionMode
    texture_mode: Literal["plain", "pattern", "front"]
    pattern_texture: str | None
    texture_width: int | None
    texture_height: int | None
    source_width: int
    source_height: int
    background_removed: bool
    foreground: ForegroundBox
    analysis: PatternAnalysis


app = FastAPI(
    title="Virtualy Vision Service",
    version="1.0.0",
    description="Garment background, color, and fabric texture extraction.",
)


@app.post(
    "/vision/extract-garment",
    response_model=GarmentExtractionResponse,
    responses={
        400: {"description": "The image cannot be decoded."},
        413: {"description": "The upload or image dimensions exceed the limits."},
        415: {"description": "The image media type is unsupported."},
        422: {"description": "The mode is invalid or no garment foreground is visible."},
    },
)
async def extract_garment_endpoint(
    file: UploadFile = File(..., description="JPEG, PNG, or WebP; maximum 10 MiB."),
    mode: ExtractionMode = Form(default="auto"),
) -> dict:
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail={
                "code": "unsupported_media_type",
                "message": "Content-Type must be image/jpeg, image/png, or image/webp.",
            },
        )

    payload = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail={
                "code": "upload_too_large",
                "message": "Upload exceeds the 10 MiB limit.",
            },
        )
    if not payload:
        raise HTTPException(
            status_code=400,
            detail={"code": "empty_upload", "message": "The uploaded file is empty."},
        )

    try:
        return await run_in_threadpool(extract_garment, payload, mode)
    except GarmentExtractionError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": exc.message},
        ) from exc
