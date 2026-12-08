#!/usr/bin/env python3
"""Generate Virtualy's ten apparel templates and the Virty mascot as real GLBs.

Default mode uses Blender's glTF exporter when Blender is available.  The
``python`` backend uses the same procedural meshes and a dependency-free GLB
writer.  No downloaded assets, placeholder files, or third-party Python
packages are required.

Examples (from the repository root):
    python services/vision/scripts/generate_glb_templates.py
    python services/vision/scripts/generate_glb_templates.py --backend python
    python services/vision/scripts/generate_glb_templates.py --validate-only
"""

from __future__ import annotations

import argparse
import glob
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Sequence

# Allow running this file directly, without installing the vision package.
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from glb_utils import (  # noqa: E402
    Primitive,
    Vec2,
    Vec3,
    compute_vertex_normals,
    material,
    reports_to_json,
    validate_glb,
    write_glb,
)

TAU = 2.0 * math.pi
GENERATOR_VERSION = "1.0.0"

TEMPLATE_FILENAMES = (
    "01_kaos_lengan_pendek.glb",
    "02_kaos_lengan_panjang.glb",
    "03_celana_panjang.glb",
    "04_celana_pendek.glb",
    "05_sepatu.glb",
    "06_rok_panjang.glb",
    "07_rok_pendek.glb",
    "08_kemeja_lengan_pendek.glb",
    "09_kemeja_lengan_panjang.glb",
    "10_jaket.glb",
)


@dataclass
class Face:
    indices: tuple[int, int, int]
    material: int
    part: str


class MeshBuilder:
    """Procedural triangle mesh with explicit UVs and material/part assignment."""

    def __init__(self) -> None:
        self.positions: list[Vec3] = []
        self.uvs: list[Vec2] = []
        self.groups: list[str] = []
        self.faces: list[Face] = []
        self.materials: list[dict[str, Any]] = []
        self.material_indices: dict[str, int] = {}
        self.part_order: list[str] = []

    def add_material(self, name: str, color: str, **kwargs: Any) -> int:
        index = len(self.materials)
        self.material_indices[name] = index
        self.materials.append(material(name, color, **kwargs))
        return index

    def vertex(self, position: Vec3, uv: Vec2, group: str) -> int:
        index = len(self.positions)
        self.positions.append(tuple(float(value) for value in position))
        self.uvs.append(uv)
        self.groups.append(group)
        return index

    def triangle(self, a: int, b: int, c: int, material_index: int, part: str) -> None:
        if part not in self.part_order:
            self.part_order.append(part)
        self.faces.append(Face((a, b, c), material_index, part))

    def surface(
        self,
        part: str,
        material_index: int,
        group: str,
        nu: int,
        nv: int,
        function: Callable[[float, float], Vec3],
        *,
        flip: bool = False,
        skip: Callable[[float, float], bool] | None = None,
        uv_function: Callable[[float, float], Vec2] | None = None,
    ) -> None:
        grid: list[list[int]] = []
        for row in range(nv + 1):
            v = row / nv
            indices: list[int] = []
            for column in range(nu + 1):
                u = column / nu
                uv = uv_function(u, v) if uv_function else (u, v)
                indices.append(self.vertex(function(u, v), uv, group))
            grid.append(indices)
        for row in range(nv):
            for column in range(nu):
                u = (column + 0.5) / nu
                v = (row + 0.5) / nv
                if skip and skip(u, v):
                    continue
                a, b = grid[row][column], grid[row][column + 1]
                c, d = grid[row + 1][column + 1], grid[row + 1][column]
                if flip:
                    self.triangle(a, c, b, material_index, part)
                    self.triangle(a, d, c, material_index, part)
                else:
                    self.triangle(a, b, c, material_index, part)
                    self.triangle(a, c, d, material_index, part)

    def ellipsoid(
        self,
        part: str,
        material_index: int,
        center: Vec3,
        radii: Vec3,
        *,
        segments: int = 24,
        rings: int = 12,
        rotation: Vec3 = (0.0, 0.0, 0.0),
    ) -> None:
        group = f"{part}_{len(self.positions)}"
        rx, ry, rz = radii

        def place(point: Vec3) -> Vec3:
            rotated = rotate_euler(point, rotation)
            return (center[0] + rotated[0], center[1] + rotated[1], center[2] + rotated[2])

        top = self.vertex(place((0.0, ry, 0.0)), (0.5, 0.0), group)
        latitude_rings: list[list[int]] = []
        for ring in range(1, rings):
            latitude = math.pi * ring / rings
            row: list[int] = []
            for segment in range(segments + 1):
                u = segment / segments
                theta = TAU * u
                point = (
                    rx * math.sin(latitude) * math.sin(theta),
                    ry * math.cos(latitude),
                    rz * math.sin(latitude) * math.cos(theta),
                )
                row.append(self.vertex(place(point), (u, ring / rings), group))
            latitude_rings.append(row)
        bottom = self.vertex(place((0.0, -ry, 0.0)), (0.5, 1.0), group)
        first = latitude_rings[0]
        for segment in range(segments):
            self.triangle(top, first[segment], first[segment + 1], material_index, part)
        for ring in range(len(latitude_rings) - 1):
            upper, lower = latitude_rings[ring], latitude_rings[ring + 1]
            for segment in range(segments):
                a, b = upper[segment], upper[segment + 1]
                c, d = lower[segment + 1], lower[segment]
                self.triangle(a, c, b, material_index, part)
                self.triangle(a, d, c, material_index, part)
        last = latitude_rings[-1]
        for segment in range(segments):
            self.triangle(bottom, last[segment + 1], last[segment], material_index, part)

    def tube(
        self,
        part: str,
        material_index: int,
        path: Sequence[Vec3],
        radius: float | Sequence[float],
        *,
        sides: int = 8,
        aspect: float = 1.0,
    ) -> None:
        if len(path) < 2:
            raise ValueError(f"Tube {part} memerlukan minimal dua titik")
        group = f"{part}_{len(self.positions)}"
        rows: list[list[int]] = []
        for index, center in enumerate(path):
            previous = path[max(0, index - 1)]
            following = path[min(len(path) - 1, index + 1)]
            tangent = normalize(subtract(following, previous))
            reference = (0.0, 0.0, 1.0) if abs(dot(tangent, (0.0, 0.0, 1.0))) < 0.95 else (0.0, 1.0, 0.0)
            side = normalize(cross(tangent, reference))
            up = normalize(cross(side, tangent))
            current_radius = radius[index] if isinstance(radius, Sequence) else radius
            row: list[int] = []
            for segment in range(sides + 1):
                u = segment / sides
                theta = TAU * u
                point = add(
                    center,
                    add(
                        scale(side, current_radius * math.cos(theta)),
                        scale(up, current_radius * aspect * math.sin(theta)),
                    ),
                )
                row.append(self.vertex(point, (u, index / (len(path) - 1)), group))
            rows.append(row)
        for index in range(len(rows) - 1):
            for segment in range(sides):
                a, b = rows[index][segment], rows[index][segment + 1]
                c, d = rows[index + 1][segment + 1], rows[index + 1][segment]
                self.triangle(a, c, b, material_index, part)
                self.triangle(a, d, c, material_index, part)

    def torus(
        self,
        part: str,
        material_index: int,
        center: Vec3,
        radii: Vec2,
        tube_radius: float,
        *,
        segments: int = 32,
        sides: int = 8,
    ) -> None:
        path = [
            (
                center[0] + radii[0] * math.sin(TAU * index / segments),
                center[1],
                center[2] + radii[1] * math.cos(TAU * index / segments),
            )
            for index in range(segments + 1)
        ]
        self.tube(part, material_index, path, tube_radius, sides=sides)

    def box(
        self,
        part: str,
        material_index: int,
        center: Vec3,
        dimensions: Vec3,
    ) -> None:
        cx, cy, cz = center
        hx, hy, hz = (value * 0.5 for value in dimensions)
        faces = (
            (((-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)), (0.0, 0.0, 1.0)),
            (((hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)), (0.0, 0.0, -1.0)),
            (((hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)), (1.0, 0.0, 0.0)),
            (((-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)), (-1.0, 0.0, 0.0)),
            (((-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)), (0.0, 1.0, 0.0)),
            (((-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)), (0.0, -1.0, 0.0)),
        )
        for face_index, (corners, _) in enumerate(faces):
            group = f"{part}_face_{face_index}_{len(self.positions)}"
            indices = [
                self.vertex((cx + x, cy + y, cz + z), uv, group)
                for (x, y, z), uv in zip(corners, ((0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)))
            ]
            self.triangle(indices[0], indices[1], indices[2], material_index, part)
            self.triangle(indices[0], indices[2], indices[3], material_index, part)

    def translate(self, offset: Vec3) -> None:
        self.positions = [add(point, offset) for point in self.positions]

    def center_bottom(self) -> None:
        min_x = min(point[0] for point in self.positions)
        max_x = max(point[0] for point in self.positions)
        min_y = min(point[1] for point in self.positions)
        min_z = min(point[2] for point in self.positions)
        max_z = max(point[2] for point in self.positions)
        self.translate((-(min_x + max_x) * 0.5, -min_y, -(min_z + max_z) * 0.5))

    def hanger_tip_to_origin(self) -> None:
        # X/Z are deliberately not recentered: the modeled hook tip is at X=Z=0.
        self.translate((0.0, -max(point[1] for point in self.positions), 0.0))

    def primitives(self) -> list[Primitive]:
        normals = compute_vertex_normals(self.positions, [index for face in self.faces for index in face.indices])
        grouped: dict[tuple[str, int], list[Face]] = {}
        for face in self.faces:
            grouped.setdefault((face.part, face.material), []).append(face)
        result: list[Primitive] = []
        for part in self.part_order:
            for (face_part, material_index), faces in grouped.items():
                if face_part != part:
                    continue
                remap: dict[int, int] = {}
                positions: list[Vec3] = []
                part_normals: list[Vec3] = []
                uvs: list[Vec2] = []
                indices: list[int] = []

                def local_index(original: int) -> int:
                    if original not in remap:
                        remap[original] = len(positions)
                        positions.append(self.positions[original])
                        part_normals.append(normals[original])
                        uvs.append(self.uvs[original])
                    return remap[original]

                for face in faces:
                    indices.extend(local_index(index) for index in face.indices)
                result.append(Primitive(part, positions, part_normals, uvs, indices, material_index))
        return result


# ---- Vector helpers -------------------------------------------------------


def add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def subtract(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def scale(vector: Vec3, amount: float) -> Vec3:
    return (vector[0] * amount, vector[1] * amount, vector[2] * amount)


def dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def normalize(vector: Vec3) -> Vec3:
    length = math.sqrt(dot(vector, vector))
    return scale(vector, 1.0 / length) if length > 1e-15 else (0.0, 0.0, 1.0)


def rotate_euler(point: Vec3, rotation: Vec3) -> Vec3:
    x, y, z = point
    rx, ry, rz = rotation
    y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
    x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
    x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
    return (x, y, z)


def cubic_bezier(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, steps: int) -> list[Vec3]:
    points: list[Vec3] = []
    for index in range(steps + 1):
        t = index / steps
        s = 1.0 - t
        points.append(tuple(
            s ** 3 * p0[axis] + 3 * s * s * t * p1[axis] + 3 * s * t * t * p2[axis] + t ** 3 * p3[axis]
            for axis in range(3)
        ))
    return points


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


# ---- Reusable apparel construction ---------------------------------------


def apparel_materials(builder: MeshBuilder, *, shoes: bool = False) -> dict[str, int]:
    result = {
        "primary": builder.add_material("mat_fabric_primary", "#FFFFFF", roughness=0.82, metallic=0.02),
        "secondary": builder.add_material("mat_fabric_secondary", "#E8E8E8", roughness=0.86, metallic=0.01),
        "hardware": builder.add_material("mat_hardware", "#8C7762", roughness=0.48, metallic=0.35, double_sided=False),
    }
    if shoes:
        result["sole"] = builder.add_material("mat_sole", "#F4F1EA", roughness=0.90, metallic=0.0)
        result["laces"] = builder.add_material("mat_laces", "#ECEAE5", roughness=0.88, metallic=0.0)
    return result


def add_hanger(builder: MeshBuilder, hardware: int, *, clips: bool) -> None:
    # A sampled circular hook with its upper center exactly on X=Z=0.
    hook_path: list[Vec3] = [(0.0, -0.16, 0.0), (0.0, -0.14, 0.0)]
    for index in range(1, 33):
        angle = -math.pi / 2.0 - (TAU - 0.65) * index / 32.0
        hook_path.append((0.04 * math.cos(angle), -0.10 + 0.04 * math.sin(angle), 0.0))
    builder.tube("hanger_hook", hardware, hook_path, 0.0055, sides=8)
    if clips:
        builder.tube(
            "hanger_body", hardware,
            [(-0.205, -0.235, 0.0), (-0.12, -0.225, 0.0), (0.0, -0.22, 0.0), (0.12, -0.225, 0.0), (0.205, -0.235, 0.0)],
            0.009, sides=10, aspect=0.80,
        )
        builder.tube("hanger_hook_mount", hardware, [(0.0, -0.16, 0.0), (0.0, -0.22, 0.0)], 0.006, sides=8)
        for side, label in ((-1.0, "left"), (1.0, "right")):
            builder.box(f"hanger_clip_{label}", hardware, (side * 0.135, -0.267, 0.0), (0.022, 0.065, 0.018))
            builder.ellipsoid(f"hanger_clip_{label}_hinge", hardware, (side * 0.135, -0.239, 0.0), (0.014, 0.009, 0.011), segments=10, rings=6)
    else:
        builder.tube(
            "hanger_body", hardware,
            [(-0.235, -0.305, 0.0), (-0.18, -0.255, 0.0), (0.0, -0.17, 0.0), (0.18, -0.255, 0.0), (0.235, -0.305, 0.0)],
            0.011, sides=10, aspect=0.72,
        )
        builder.tube("hanger_crossbar", hardware, [(-0.22, -0.302, 0.0), (0.22, -0.302, 0.0)], 0.006, sides=8)


def neck_height(theta: float) -> float:
    return -0.29 - 0.025 * math.cos(theta)


def shoulder_height(theta: float) -> float:
    return -0.36 + 0.025 * abs(math.sin(theta))


def add_neck_band(
    builder: MeshBuilder,
    part: str,
    material_index: int,
    *,
    height: float,
    rx: float = 0.078,
    rz: float = 0.061,
) -> None:
    def band(u: float, v: float) -> Vec3:
        theta = TAU * u
        top = neck_height(theta) + height * 0.55
        bottom = neck_height(theta) - height * 0.45
        return (rx * math.sin(theta), lerp(top, bottom, v), rz * math.cos(theta))

    builder.surface(part, material_index, part, 48, 4, band, flip=True)


def add_top(
    builder: MeshBuilder,
    *,
    long_sleeves: bool,
    style: str,
) -> None:
    slots = apparel_materials(builder)
    primary, secondary, hardware = slots["primary"], slots["secondary"], slots["hardware"]
    jacket = style == "jaket"
    shirt = style == "kemeja"
    add_hanger(builder, hardware, clips=False)
    bottom = -0.96 if jacket else -0.94
    chest_rx = 0.245 if jacket else 0.225
    hem_rx = 0.235 if jacket else 0.215
    chest_rz = 0.130 if jacket else 0.105
    hem_rz = 0.120 if jacket else 0.092

    def torso(u: float, v: float) -> Vec3:
        theta = TAU * u
        y = lerp(shoulder_height(theta), bottom, v)
        rx = lerp(chest_rx, hem_rx, v) - 0.010 * math.sin(math.pi * v)
        rz = lerp(chest_rz, hem_rz, v) - 0.005 * math.sin(math.pi * v)
        folds = 1.0 + (0.018 if jacket else 0.012) * math.sin(10.0 * theta + 2.5 * v) * math.sin(math.pi * v)
        chest = 0.007 * math.sin(math.pi * v) * max(0.0, math.cos(theta))
        return (rx * math.sin(theta) * folds, y, rz * math.cos(theta) * folds + chest)

    builder.surface("torso", primary, "torso", 48, 20, torso, flip=True)

    def yoke(u: float, v: float) -> Vec3:
        theta = TAU * u
        smooth = v * v * (3.0 - 2.0 * v)
        rx = lerp(chest_rx, 0.075, smooth)
        rz = lerp(chest_rz, 0.058, smooth)
        y = lerp(shoulder_height(theta), neck_height(theta), smooth)
        return (rx * math.sin(theta), y, rz * math.cos(theta))

    builder.surface("shoulder_yoke", primary, "shoulder_yoke", 48, 5, yoke, flip=True)

    sleeve_end_y = -0.80 if long_sleeves or jacket else -0.53
    sleeve_end_x = 0.405 if long_sleeves or jacket else 0.355
    for side, label in ((-1.0, "left"), (1.0, "right")):
        path: list[Vec3] = []
        radii: list[float] = []
        for index in range(14):
            t = index / 13.0
            path.append((
                side * lerp(0.205, sleeve_end_x, t),
                lerp(-0.345, sleeve_end_y, t) - 0.018 * math.sin(math.pi * t),
                0.004 * math.sin(math.pi * t),
            ))
            radii.append(lerp(0.088 if jacket else 0.082, 0.061 if long_sleeves or jacket else 0.071, t))
        builder.tube(f"sleeve_{label}", primary, path, radii, sides=32, aspect=1.05)
        if long_sleeves or jacket:
            end = path[-1]
            cuff_path = [end, (end[0] + side * 0.006, end[1] - 0.018, end[2]), (end[0] + side * 0.010, end[1] - 0.038, end[2])]
            builder.tube(f"cuff_{label}", secondary, cuff_path, radii[-1] * 1.02, sides=32, aspect=1.05)
            if shirt:
                builder.ellipsoid(f"cuff_button_{label}", hardware, (end[0], end[1] - 0.018, 0.064), (0.006, 0.006, 0.003), segments=10, rings=6)

    def hem(u: float, v: float) -> Vec3:
        theta = TAU * u
        return (
            (hem_rx + 0.003) * math.sin(theta),
            bottom + lerp(0.035, -0.006, v),
            (hem_rz + 0.003) * math.cos(theta),
        )

    builder.surface("waist_rib" if jacket else "hem", secondary if jacket else primary, "hem", 48, 3, hem, flip=True)

    if shirt:
        add_neck_band(builder, "collar_stand", secondary, height=0.040, rx=0.080, rz=0.063)
        for side, label in ((-1.0, "left"), (1.0, "right")):
            def collar(u: float, v: float, side: float = side) -> Vec3:
                top_inner = (side * 0.050, -0.292, 0.067)
                top_outer = (side * 0.145, -0.325, 0.060)
                bottom_outer = (side * 0.125, -0.385, 0.105)
                bottom_inner = (side * 0.035, -0.410, 0.125)
                a = tuple(lerp(top_inner[axis], top_outer[axis], u) for axis in range(3))
                b = tuple(lerp(bottom_inner[axis], bottom_outer[axis], u) for axis in range(3))
                return tuple(lerp(a[axis], b[axis], v) for axis in range(3))

            builder.surface(f"collar_leaf_{label}", secondary, f"collar_leaf_{label}", 8, 6, collar, flip=side < 0)

        def placket(u: float, v: float) -> Vec3:
            return (lerp(-0.018, 0.018, u), lerp(-0.375, bottom + 0.035, v), chest_rz * 0.98 + 0.008)

        builder.surface("front_placket", secondary, "front_placket", 4, 20, placket, flip=True)
        for index in range(6):
            builder.ellipsoid(
                f"button_{index + 1}", hardware,
                (0.0, -0.435 - index * (abs(bottom) - 0.48) / 5.0, chest_rz + 0.013),
                (0.0065, 0.0065, 0.0032), segments=10, rings=6,
            )

        def pocket(u: float, v: float) -> Vec3:
            width = 0.083 * (1.0 - 0.16 * v ** 4)
            x = -0.105 + (u - 0.5) * width
            y = -0.455 - 0.090 * v - 0.012 * (1.0 - abs(2.0 * u - 1.0)) * v ** 5
            z = chest_rz + 0.006 - 0.015 * abs(x)
            return (x, y, z)

        builder.surface("chest_pocket", primary, "chest_pocket", 10, 10, pocket, flip=True)
        builder.tube("pocket_topstitch", secondary, [(-0.145, -0.455, 0.112), (-0.065, -0.455, 0.112)], 0.0018, sides=6)
    elif jacket:
        add_neck_band(builder, "stand_collar", secondary, height=0.072, rx=0.088, rz=0.071)
        builder.ellipsoid("hood_light", primary, (0.0, -0.295, -0.072), (0.108, 0.105, 0.052), segments=24, rings=12)
        zipper_path = [(0.0, lerp(-0.38, bottom + 0.035, index / 16.0), chest_rz + 0.015) for index in range(17)]
        builder.tube("zipper_tape", secondary, zipper_path, 0.007, sides=8, aspect=0.35)
        builder.tube("zipper_teeth_center", hardware, [(x, y, z + 0.006) for x, y, z in zipper_path], 0.0024, sides=6)
        for index in range(15):
            builder.box(f"zipper_tooth_{index + 1}", hardware, (0.0, -0.405 - index * 0.033, chest_rz + 0.023), (0.014, 0.004, 0.004))
        builder.ellipsoid("zipper_pull", hardware, (0.012, -0.405, chest_rz + 0.030), (0.009, 0.017, 0.003), segments=12, rings=8)
        for side, label in ((-1.0, "left"), (1.0, "right")):
            def pocket(u: float, v: float, side: float = side) -> Vec3:
                return (side * lerp(0.075, 0.165, u), lerp(-0.73, -0.79, v), chest_rz * 0.90 + 0.009)

            builder.surface(f"pocket_welt_{label}", secondary, f"pocket_welt_{label}", 8, 4, pocket, flip=side < 0)
    else:
        add_neck_band(builder, "crew_neck_rib", secondary, height=0.030)


def add_pants(builder: MeshBuilder, *, long: bool) -> None:
    slots = apparel_materials(builder)
    primary, secondary, hardware = slots["primary"], slots["secondary"], slots["hardware"]
    add_hanger(builder, hardware, clips=True)
    bottom = -1.12 if long else -0.76

    def hips(u: float, v: float) -> Vec3:
        theta = TAU * u
        y = lerp(-0.285, -0.465, v)
        rx = lerp(0.176, 0.195, math.sin(v * math.pi * 0.65))
        rz = lerp(0.087, 0.102, v)
        return (rx * math.sin(theta), y, rz * math.cos(theta))

    builder.surface("trouser_hips", primary, "trouser_hips", 48, 10, hips, flip=True)

    def waistband(u: float, v: float) -> Vec3:
        theta = TAU * u
        return (0.179 * math.sin(theta), lerp(-0.278, -0.337, v), 0.091 * math.cos(theta))

    builder.surface("waistband", secondary, "waistband", 48, 4, waistband, flip=True)
    for side, label in ((-1.0, "left"), (1.0, "right")):
        def leg(u: float, v: float, side: float = side) -> Vec3:
            theta = TAU * u
            center_x = side * lerp(0.092, 0.113, v)
            rx = lerp(0.108, 0.083 if long else 0.098, v)
            rz = lerp(0.098, 0.078 if long else 0.089, v)
            crease = 1.0 + 0.014 * math.cos(6.0 * theta) * math.sin(math.pi * v)
            y = lerp(-0.405, bottom, v)
            return (center_x + rx * math.sin(theta) * crease, y, rz * math.cos(theta) * crease)

        builder.surface(f"leg_{label}", primary, f"leg_{label}", 40, 22 if long else 16, leg, flip=True)

        def leg_hem(u: float, v: float, side: float = side) -> Vec3:
            theta = TAU * u
            center_x = side * 0.113
            rx = 0.084 if long else 0.099
            rz = 0.079 if long else 0.090
            return (center_x + rx * math.sin(theta), bottom + lerp(0.026, -0.004, v), rz * math.cos(theta))

        builder.surface(f"leg_hem_{label}", secondary, f"leg_hem_{label}", 40, 3, leg_hem, flip=True)
    for index in range(5):
        theta = TAU * index / 5.0
        x, z = 0.181 * math.sin(theta), 0.094 * math.cos(theta)
        builder.tube(f"belt_loop_{index + 1}", secondary, [(x, -0.278, z), (x, -0.335, z)], 0.003, sides=6)


def add_skirt(builder: MeshBuilder, *, long: bool) -> None:
    slots = apparel_materials(builder)
    primary, secondary, hardware = slots["primary"], slots["secondary"], slots["hardware"]
    add_hanger(builder, hardware, clips=True)
    bottom = -1.16 if long else -0.75
    hem_rx, hem_rz = (0.34, 0.165) if long else (0.275, 0.135)
    rings = 26 if long else 20
    pleats = 12 if long else 10

    def skirt(u: float, v: float) -> Vec3:
        theta = TAU * u
        eased = v ** 0.85
        rx = lerp(0.172, hem_rx, eased)
        rz = lerp(0.087, hem_rz, eased)
        pleat = 1.0 + (0.025 if long else 0.035) * math.cos(pleats * theta) * (0.25 + 0.75 * v)
        soft_fold = 0.005 * math.sin(3.0 * theta + v * 2.0) * math.sin(math.pi * v)
        return (rx * math.sin(theta) * pleat, lerp(-0.29, bottom, v) + soft_fold, rz * math.cos(theta) * pleat)

    builder.surface("skirt_a_line", primary, "skirt_a_line", 64, rings, skirt, flip=True)

    def waistband(u: float, v: float) -> Vec3:
        theta = TAU * u
        return (0.175 * math.sin(theta), lerp(-0.278, -0.337, v), 0.091 * math.cos(theta))

    builder.surface("waistband", secondary, "waistband", 64, 4, waistband, flip=True)

    def hem(u: float, v: float) -> Vec3:
        theta = TAU * u
        pleat = 1.0 + (0.025 if long else 0.035) * math.cos(pleats * theta)
        return ((hem_rx + 0.001) * math.sin(theta) * pleat, bottom + lerp(0.022, -0.003, v), (hem_rz + 0.001) * math.cos(theta) * pleat)

    builder.surface("skirt_hem", primary, "skirt_hem", 64, 3, hem, flip=True)


def add_shoes(builder: MeshBuilder) -> None:
    slots = apparel_materials(builder, shoes=True)
    primary = slots["primary"]
    secondary = slots["secondary"]
    hardware = slots["hardware"]
    sole = slots["sole"]
    laces = slots["laces"]
    for side, label in ((-1.0, "left"), (1.0, "right")):
        cx = side * 0.135
        builder.ellipsoid(f"sole_{label}", sole, (cx, 0.030, 0.005), (0.066, 0.026, 0.152), segments=40, rings=12)
        builder.torus(f"sole_sidewall_{label}", sole, (cx, 0.041, 0.005), (0.063, 0.147), 0.006, segments=40, sides=8)

        def upper(u: float, v: float, cx: float = cx) -> Vec3:
            theta = math.pi * u
            z = lerp(-0.137, 0.151, v)
            width = 0.058 + 0.006 * math.sin(math.pi * v) - 0.006 * v ** 5
            instep = 0.060 + 0.074 * math.exp(-((z + 0.070) / 0.060) ** 2) + 0.012 * (1.0 - v)
            base = 0.045
            return (cx + width * math.cos(theta), base + instep * math.sin(theta), z)

        def opening(u: float, v: float) -> bool:
            return 0.08 < v < 0.34 and 0.27 < u < 0.73

        builder.surface(f"upper_{label}", primary, f"upper_{label}", 32, 26, upper, skip=opening)
        builder.ellipsoid(f"tongue_{label}", secondary, (cx, 0.132, -0.005), (0.037, 0.012, 0.079), segments=16, rings=8, rotation=(0.12, 0.0, 0.0))
        builder.torus(f"ankle_collar_{label}", secondary, (cx, 0.137, -0.077), (0.044, 0.047), 0.008, segments=32, sides=8)
        builder.ellipsoid(f"heel_counter_{label}", secondary, (cx, 0.088, -0.135), (0.056, 0.048, 0.013), segments=16, rings=8)
        for lace_index in range(5):
            z = -0.015 + lace_index * 0.023
            y = 0.135 - lace_index * 0.007
            path = [
                (cx + lerp(-0.038, 0.038, index / 4.0), y + 0.006 * math.sin(math.pi * index / 4.0), z)
                for index in range(5)
            ]
            builder.tube(f"lace_{label}_{lace_index + 1}", laces, path, 0.0024, sides=6)
            for eyelet_side in (-1.0, 1.0):
                builder.ellipsoid(
                    f"eyelet_{label}_{lace_index + 1}_{'a' if eyelet_side < 0 else 'b'}",
                    hardware,
                    (cx + eyelet_side * 0.040, y - 0.002, z),
                    (0.0042, 0.0022, 0.0042), segments=8, rings=6,
                )


def add_virty(builder: MeshBuilder) -> None:
    white = builder.add_material("mat_virty_white", "#FFFFFF", roughness=0.72, metallic=0.0)
    primary = builder.add_material("mat_virty_primary", "#4169E1", roughness=0.64, metallic=0.02)
    sky = builder.add_material("mat_virty_sky", "#8FCDF3", roughness=0.68, metallic=0.01)
    navy = builder.add_material("mat_virty_navy", "#1D3557", roughness=0.28, metallic=0.03)
    beak = builder.add_material("mat_virty_beak", "#F4A261", roughness=0.62, metallic=0.0)
    builder.ellipsoid("body_white", white, (0.0, 0.325, 0.0), (0.180, 0.220, 0.150), segments=32, rings=16)
    builder.ellipsoid("head_white", white, (0.0, 0.605, 0.015), (0.160, 0.150, 0.145), segments=32, rings=16)
    for side, label in ((-1.0, "left"), (1.0, "right")):
        builder.ellipsoid(f"wing_white_{label}", white, (side * 0.166, 0.355, 0.005), (0.064, 0.140, 0.072), segments=24, rings=12, rotation=(0.0, 0.0, side * -0.28))
        builder.ellipsoid(f"wing_tip_sky_{label}", sky, (side * 0.190, 0.285, 0.018), (0.047, 0.080, 0.057), segments=20, rings=10, rotation=(0.0, 0.0, side * -0.25))
        builder.ellipsoid(f"wing_edge_primary_{label}", primary, (side * 0.202, 0.245, 0.015), (0.030, 0.050, 0.041), segments=16, rings=8)
        builder.ellipsoid(f"eye_navy_{label}", navy, (side * 0.060, 0.635, 0.143), (0.030, 0.036, 0.017), segments=16, rings=10)
        builder.ellipsoid(f"eye_highlight_{label}", white, (side * 0.052, 0.648, 0.158), (0.009, 0.011, 0.005), segments=8, rings=6)
        builder.ellipsoid(f"cheek_sky_{label}", sky, (side * 0.098, 0.575, 0.137), (0.024, 0.013, 0.008), segments=12, rings=8)
        builder.tube(f"leg_{label}", beak, [(side * 0.060, 0.145, 0.005), (side * 0.060, 0.055, 0.020)], 0.009, sides=8)
        builder.ellipsoid(f"foot_{label}", beak, (side * 0.060, 0.035, 0.047), (0.042, 0.020, 0.060), segments=12, rings=8)
    builder.tube("beak_warm", beak, [(0.0, 0.580, 0.145), (0.0, 0.575, 0.190), (0.0, 0.570, 0.235)], [0.036, 0.025, 0.002], sides=24, aspect=0.70)
    for index, (x, y, angle) in enumerate(((-0.030, 0.758, -0.30), (0.0, 0.780, 0.0), (0.030, 0.758, 0.30))):
        builder.ellipsoid(f"crest_primary_{index + 1}", primary, (x, y, 0.010), (0.022, 0.061, 0.025), segments=12, rings=8, rotation=(0.0, 0.0, angle))
    for index, (x, angle) in enumerate(((-0.050, -0.35), (0.0, 0.0), (0.050, 0.35))):
        builder.ellipsoid(f"tail_sky_{index + 1}", sky, (x, 0.230, -0.145), (0.035, 0.095, 0.028), segments=16, rings=10, rotation=(0.55, 0.0, angle))
    builder.torus("scarf_primary", primary, (0.0, 0.485, 0.020), (0.112, 0.105), 0.018, segments=40, sides=8)

    def scarf_tail(u: float, v: float) -> Vec3:
        return (0.060 + (u - 0.5) * 0.050 + 0.025 * v, lerp(0.475, 0.355, v), 0.128 + 0.010 * math.sin(math.pi * v))

    builder.surface("scarf_tail_primary", primary, "scarf_tail_primary", 8, 8, scarf_tail, flip=True)
    builder.ellipsoid("scarf_tag_sky", sky, (0.105, 0.390, 0.139), (0.022, 0.028, 0.006), segments=12, rings=8)


@dataclass
class Asset:
    filename: str
    builder: MeshBuilder
    extras: dict[str, Any]


def asset_extras(category: str, pivot: str, builder: MeshBuilder) -> dict[str, Any]:
    return {
        "name": category,
        "category": category,
        "units": "meter",
        "up_axis": "+Y",
        "front_axis": "+Z",
        "pivot": pivot,
        "generator_version": GENERATOR_VERSION,
        "triangle_count": len(builder.faces),
        "hanger_node_prefix": "hanger",
        "dynamic_materials": ["mat_fabric_primary", "mat_fabric_secondary"],
    }


def build_assets() -> list[Asset]:
    assets: list[Asset] = []

    def add(filename: str, category: str, pivot: str, build: Callable[[MeshBuilder], None]) -> None:
        builder = MeshBuilder()
        build(builder)
        if pivot == "hanger":
            builder.hanger_tip_to_origin()
        else:
            builder.center_bottom()
        if not 2000 <= len(builder.faces) <= 10000:
            raise ValueError(f"{filename}: {len(builder.faces)} triangle, di luar anggaran 2.000–10.000")
        assets.append(Asset(filename, builder, asset_extras(category, pivot, builder)))

    add("01_kaos_lengan_pendek.glb", "kaos_pendek", "hanger", lambda b: add_top(b, long_sleeves=False, style="kaos"))
    add("02_kaos_lengan_panjang.glb", "kaos_panjang", "hanger", lambda b: add_top(b, long_sleeves=True, style="kaos"))
    add("03_celana_panjang.glb", "celana_panjang", "hanger", lambda b: add_pants(b, long=True))
    add("04_celana_pendek.glb", "celana_pendek", "hanger", lambda b: add_pants(b, long=False))
    add("05_sepatu.glb", "sepatu", "sole", add_shoes)
    add("06_rok_panjang.glb", "rok_panjang", "hanger", lambda b: add_skirt(b, long=True))
    add("07_rok_pendek.glb", "rok_pendek", "hanger", lambda b: add_skirt(b, long=False))
    add("08_kemeja_lengan_pendek.glb", "kemeja_pendek", "hanger", lambda b: add_top(b, long_sleeves=False, style="kemeja"))
    add("09_kemeja_lengan_panjang.glb", "kemeja_panjang", "hanger", lambda b: add_top(b, long_sleeves=True, style="kemeja"))
    add("10_jaket.glb", "jaket", "hanger", lambda b: add_top(b, long_sleeves=True, style="jaket"))

    mascot = MeshBuilder()
    add_virty(mascot)
    mascot.center_bottom()
    if not 2000 <= len(mascot.faces) <= 10000:
        raise ValueError(f"virty_mascot.glb: {len(mascot.faces)} triangle di luar anggaran")
    mascot_extras = asset_extras("virty_mascot", "sole", mascot)
    mascot_extras["dynamic_materials"] = []
    mascot_extras["palette"] = {"body": "#FFFFFF", "primary": "#4169E1", "secondary": "#8FCDF3"}
    assets.append(Asset("virty_mascot.glb", mascot, mascot_extras))
    return assets


def find_blender(explicit: str | None = None) -> str | None:
    if explicit:
        candidate = shutil.which(explicit) or (explicit if Path(explicit).is_file() else None)
        if not candidate:
            raise FileNotFoundError(f"Blender tidak ditemukan: {explicit}")
        return candidate
    discovered = shutil.which("blender")
    if discovered:
        return discovered
    if os.name == "nt":
        patterns = (
            r"C:\Program Files\Blender Foundation\Blender*\blender.exe",
            r"C:\Program Files (x86)\Blender Foundation\Blender*\blender.exe",
        )
        for pattern in patterns:
            matches = sorted(glob.glob(pattern), reverse=True)
            if matches:
                return matches[0]
    return None


def export_python(assets: Sequence[Asset], destinations: dict[str, Path]) -> None:
    for asset in assets:
        write_glb(destinations[asset.filename], asset.builder.primitives(), asset.builder.materials, asset.extras)


def export_blender_worker(payload_path: Path) -> None:
    """Executed inside Blender; coordinates are converted Y-up -> Blender Z-up."""

    import bpy  # type: ignore[import-not-found]

    payload = json.loads(payload_path.read_text(encoding="utf-8"))
    for model in payload["models"]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        materials: list[Any] = []
        for source in model["materials"]:
            pbr = source.get("pbrMetallicRoughness", {})
            item = bpy.data.materials.new(source.get("name", "material"))
            item.use_nodes = True
            color = pbr.get("baseColorFactor", [1.0, 1.0, 1.0, 1.0])
            item.diffuse_color = color
            shader = item.node_tree.nodes.get("Principled BSDF")
            if shader:
                shader.inputs["Base Color"].default_value = color
                shader.inputs["Metallic"].default_value = pbr.get("metallicFactor", 0.0)
                shader.inputs["Roughness"].default_value = pbr.get("roughnessFactor", 0.82)
            item.use_backface_culling = not source.get("doubleSided", True)
            materials.append(item)

        root = bpy.data.objects.new(model["extras"].get("category", "VirtualyAsset"), None)
        bpy.context.collection.objects.link(root)
        for key, value in model["extras"].items():
            if isinstance(value, (str, int, float, bool)):
                root[key] = value
        created: list[Any] = [root]
        for index, source in enumerate(model["primitives"]):
            # Blender (X, Y, Z) = glTF (X, -Z, Y), reversed by export_yup=True.
            vertices = [(p[0], -p[2], p[1]) for p in source["positions"]]
            faces = [tuple(source["indices"][offset:offset + 3]) for offset in range(0, len(source["indices"]), 3)]
            mesh = bpy.data.meshes.new(f"{source['part']}_mesh_{index}")
            mesh.from_pydata(vertices, [], faces)
            mesh.update()
            for item in materials:
                mesh.materials.append(item)
            uv_layer = mesh.uv_layers.new(name="TEXCOORD_0")
            for polygon in mesh.polygons:
                polygon.use_smooth = True
                polygon.material_index = source["material"] if source["material"] is not None else 0
                for loop_index in polygon.loop_indices:
                    vertex_index = mesh.loops[loop_index].vertex_index
                    uv_layer.data[loop_index].uv = source["texcoords"][vertex_index]
            obj = bpy.data.objects.new(source["part"], mesh)
            bpy.context.collection.objects.link(obj)
            obj.parent = root
            obj["part"] = "hanger" if source["part"].startswith("hanger") else source["part"]
            obj["is_hanger"] = source["part"].startswith("hanger")
            created.append(obj)
        bpy.ops.object.select_all(action="DESELECT")
        for obj in created:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = root
        bpy.ops.export_scene.gltf(
            filepath=model["output"],
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_extras=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_animations=False,
            export_cameras=False,
            export_lights=False,
        )


def export_via_blender(blender: str, assets: Sequence[Asset], destinations: dict[str, Path], scratch: Path) -> None:
    models: list[dict[str, Any]] = []
    for asset in assets:
        primitives = asset.builder.primitives()
        models.append({
            "output": str(destinations[asset.filename]),
            "materials": asset.builder.materials,
            "extras": asset.extras,
            "primitives": [
                {
                    "part": item.part,
                    "positions": item.positions,
                    "texcoords": item.texcoords,
                    "indices": item.indices,
                    "material": item.material,
                }
                for item in primitives
            ],
        })
    payload_path = scratch / "blender_payload.json"
    payload_path.write_text(json.dumps({"models": models}, separators=(",", ":")), encoding="utf-8")
    command = [
        blender,
        "--background",
        "--factory-startup",
        "--python",
        str(Path(__file__).resolve()),
        "--",
        "--backend",
        "blender-worker",
        "--payload",
        str(payload_path),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=600, check=False)
    if result.returncode != 0:
        raise RuntimeError(
            "Blender gagal mengekspor GLB.\n"
            f"stdout:\n{result.stdout}\n"
            f"stderr:\n{result.stderr}"
        )


def repository_root() -> Path:
    return Path(__file__).resolve().parents[3]


def parse_arguments(argv: Sequence[str] | None = None) -> argparse.Namespace:
    root = repository_root()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--backend", choices=("auto", "python", "blender", "blender-worker"), default="auto", help=argparse.SUPPRESS if "--backend blender-worker" in (argv or sys.argv) else "Backend ekspor; auto memilih Blender bila tersedia")
    parser.add_argument("--blender", help="Lokasi executable Blender opsional")
    parser.add_argument("--template-dir", type=Path, default=root / "frontend" / "public" / "models" / "templates")
    parser.add_argument("--mascot-path", type=Path, default=root / "frontend" / "public" / "models" / "virty_mascot.glb")
    parser.add_argument("--validate-only", action="store_true", help="Hanya validasi 11 GLB yang sudah ada")
    parser.add_argument("--force", action="store_true", help="Izinkan mengganti GLB tujuan yang sudah ada")
    parser.add_argument("--payload", type=Path, help=argparse.SUPPRESS)
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_arguments(argv)
    if args.backend == "blender-worker":
        if not args.payload:
            raise ValueError("--payload wajib untuk blender-worker")
        export_blender_worker(args.payload)
        return 0

    template_dir = args.template_dir.resolve()
    mascot_path = args.mascot_path.resolve()
    destinations = {filename: template_dir / filename for filename in TEMPLATE_FILENAMES}
    destinations["virty_mascot.glb"] = mascot_path
    if args.validate_only:
        reports: list[dict[str, Any]] = []
        for path in destinations.values():
            try:
                reports.append(validate_glb(path))
            except (OSError, ValueError) as error:
                reports.append({
                    "file": str(path),
                    "valid": False,
                    "errors": [str(error)],
                    "warnings": [],
                })
        print(reports_to_json(reports))
        return 0 if all(report["valid"] for report in reports) else 1

    if not args.force:
        existing = [str(path) for path in destinations.values() if path.exists()]
        if existing:
            raise FileExistsError("GLB tujuan sudah ada; gunakan --force untuk penggantian eksplisit: " + ", ".join(existing))

    backend = args.backend
    blender = find_blender(args.blender) if backend in ("auto", "blender") else None
    if backend == "blender" and not blender:
        raise RuntimeError("Backend Blender diminta tetapi executable tidak ditemukan")
    if backend == "auto":
        backend = "blender" if blender else "python"

    assets = build_assets()
    template_dir.mkdir(parents=True, exist_ok=True)
    mascot_path.parent.mkdir(parents=True, exist_ok=True)
    scratch_parent = mascot_path.parent
    with tempfile.TemporaryDirectory(prefix=".virtualy_glb_", dir=scratch_parent) as temporary:
        scratch = Path(temporary)
        temporary_destinations = {filename: scratch / filename for filename in destinations}
        if backend == "blender":
            export_via_blender(blender or "", assets, temporary_destinations, scratch)
        else:
            export_python(assets, temporary_destinations)
        reports: list[dict[str, Any]] = []
        for filename, temporary_path in temporary_destinations.items():
            report = validate_glb(temporary_path)
            report["file"] = str(destinations[filename])
            reports.append(report)
        if not all(report["valid"] for report in reports):
            print(reports_to_json(reports), file=sys.stderr)
            raise RuntimeError("Validasi GLB gagal; tidak ada file sementara yang dipromosikan ke tujuan")
        for filename, temporary_path in temporary_destinations.items():
            os.replace(temporary_path, destinations[filename])

    print(json.dumps({"backend": backend, "blender": blender, "assets": reports}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
