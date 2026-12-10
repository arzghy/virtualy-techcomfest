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


def quadratic_2d(p0: Vec2, p1: Vec2, p2: Vec2, steps: int = 10) -> list[Vec2]:
    """Sample the same quadratic silhouette segments used by the landing hero."""
    points: list[Vec2] = []
    for index in range(1, steps + 1):
        t = index / steps
        s = 1.0 - t
        points.append((
            s * s * p0[0] + 2 * s * t * p1[0] + t * t * p2[0],
            s * s * p0[1] + 2 * s * t * p1[1] + t * t * p2[1],
        ))
    return points


def polygon_area(outline: Sequence[Vec2]) -> float:
    return 0.5 * sum(
        outline[index][0] * outline[(index + 1) % len(outline)][1]
        - outline[(index + 1) % len(outline)][0] * outline[index][1]
        for index in range(len(outline))
    )


def triangulate_outline(outline: Sequence[Vec2]) -> list[tuple[int, int, int]]:
    """Ear-clip a simple CCW outline; garment necklines stay concave, not filled."""
    if len(outline) < 3:
        raise ValueError("Outline kain memerlukan minimal tiga titik")
    remaining = list(range(len(outline)))
    triangles: list[tuple[int, int, int]] = []

    def cross_2d(a: Vec2, b: Vec2, c: Vec2) -> float:
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def inside(point: Vec2, a: Vec2, b: Vec2, c: Vec2) -> bool:
        # Points on an ear's boundary are not obstacles; this also permits
        # collinear samples along the hero's straight sleeve and torso edges.
        return (
            cross_2d(a, b, point) > 1e-12
            and cross_2d(b, c, point) > 1e-12
            and cross_2d(c, a, point) > 1e-12
        )

    while len(remaining) > 3:
        clipped = False
        for position, current in enumerate(remaining):
            previous = remaining[position - 1]
            following = remaining[(position + 1) % len(remaining)]
            a, b, c = outline[previous], outline[current], outline[following]
            if cross_2d(a, b, c) <= 1e-12:
                continue
            if any(
                inside(outline[index], a, b, c)
                for index in remaining
                if index not in (previous, current, following)
            ):
                continue
            triangles.append((previous, current, following))
            del remaining[position]
            clipped = True
            break
        if not clipped:
            raise ValueError("Outline kain berpotongan atau memiliki orientasi tidak valid")
    triangles.append((remaining[0], remaining[1], remaining[2]))
    return triangles


def inset_outline(outline: Sequence[Vec2], distance: float) -> list[Vec2]:
    """Inset a CCW outline with bounded miters for a soft two-step fabric bevel."""
    if distance <= 0.0:
        return list(outline)
    result: list[Vec2] = []
    for index, point in enumerate(outline):
        previous = outline[index - 1]
        following = outline[(index + 1) % len(outline)]
        incoming = normalize((point[0] - previous[0], point[1] - previous[1], 0.0))
        outgoing = normalize((following[0] - point[0], following[1] - point[1], 0.0))
        normal_in = (-incoming[1], incoming[0])
        normal_out = (-outgoing[1], outgoing[0])
        bisector = normalize((normal_in[0] + normal_out[0], normal_in[1] + normal_out[1], 0.0))
        denominator = max(0.35, bisector[0] * normal_out[0] + bisector[1] * normal_out[1])
        travel = min(distance / denominator, distance * 2.5)
        result.append((point[0] + bisector[0] * travel, point[1] + bisector[1] * travel))
    return result


def extrude_fabric_panel(
    builder: MeshBuilder,
    part: str,
    material_index: int,
    outline: Sequence[Vec2],
    *,
    folds: float,
    depth: float,
    flare: float,
) -> None:
    """Create the hero's soft extruded cloth silhouette with UVs and shared normals."""
    points = list(outline)
    if polygon_area(points) < 0.0:
        points.reverse()
    triangles = triangulate_outline(points)
    min_x = min(point[0] for point in points)
    max_x = max(point[0] for point in points)
    min_y = min(point[1] for point in points)
    max_y = max(point[1] for point in points)
    width = max(max_x - min_x, 1e-9)
    height = max(max_y - min_y, 1e-9)
    start = len(builder.positions)

    # Equivalent to the hero's 28 mm extrusion, 20 mm bevel thickness and
    # 14 mm bevel size. Two bevel steps keep the edge soft at POV distance.
    rings = (
        (-0.034, 0.0),
        (-0.027, 0.007),
        (-0.014, 0.014),
        (0.014, 0.014),
        (0.027, 0.007),
        (0.034, 0.0),
    )
    ring_indices: list[list[int]] = []
    for z, inset in rings:
        ring = inset_outline(points, inset)
        ring_indices.append([
            builder.vertex(
                (x, y, z),
                ((x - min_x) / width, (max_y - y) / height),
                part,
            )
            for x, y in ring
        ])

    for ring_index in range(len(ring_indices) - 1):
        back = ring_indices[ring_index]
        front = ring_indices[ring_index + 1]
        for index in range(len(points)):
            following = (index + 1) % len(points)
            builder.triangle(back[index], back[following], front[following], material_index, part)
            builder.triangle(back[index], front[following], front[index], material_index, part)

    back_center = ring_indices[2]
    front_center = ring_indices[3]
    for a, b, c in triangles:
        builder.triangle(back_center[c], back_center[b], back_center[a], material_index, part)
        builder.triangle(front_center[a], front_center[b], front_center[c], material_index, part)

    # Match displaceCloth() in frontend/src/components/landing/props.ts.
    for index in range(start, len(builder.positions)):
        x, y, z = builder.positions[index]
        drop = max(0.0, min((max_y - y) / height, 1.6))
        builder.positions[index] = (
            x * (1.0 + drop * flare),
            y,
            z + math.sin(x * folds + y * 4.0) * depth * drop
            + math.sin(x * folds * 2.3) * depth * 0.25,
        )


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


def add_hanger(builder: MeshBuilder, hardware: int, *, clips: bool, bar: bool = False) -> None:
    """Hero hanger geometry, with optional trouser bar or legacy skirt clips."""
    if clips:
        # Long wire hook with a straight mount, as shipped for trousers/skirts.
        hook_path: list[Vec3] = [(0.0, -0.16, 0.0), (0.0, -0.14, 0.0)]
        for index in range(1, 33):
            angle = -math.pi / 2.0 - (TAU - 0.65) * index / 32.0
            hook_path.append((0.04 * math.cos(angle), -0.10 + 0.04 * math.sin(angle), 0.0))
        builder.tube("hanger_hook", hardware, hook_path, 0.0055, sides=8)
        builder.tube(
            "hanger_body", hardware,
            [(-0.205, -0.235, 0.0), (-0.12, -0.225, 0.0), (0.0, -0.22, 0.0), (0.12, -0.225, 0.0), (0.205, -0.235, 0.0)],
            0.009, sides=10, aspect=0.80,
        )
        builder.tube("hanger_hook_mount", hardware, [(0.0, -0.16, 0.0), (0.0, -0.22, 0.0)], 0.006, sides=8)
        for side, label in ((-1.0, "left"), (1.0, "right")):
            builder.box(f"hanger_clip_{label}", hardware, (side * 0.135, -0.267, 0.0), (0.022, 0.065, 0.018))
            builder.ellipsoid(f"hanger_clip_{label}_hinge", hardware, (side * 0.135, -0.239, 0.0), (0.014, 0.009, 0.011), segments=10, rings=6)
        return

    # Hero hook: 0.022 m ring over the rail plus the 0.03 m neck, both centred on
    # X=Z=0. hanger_tip_to_origin() then lifts the ring's outer surface to Y=0.
    hook_path: list[Vec3] = []
    for index in range(25):
        angle = (math.pi * 1.3) * index / 24.0
        hook_path.append((0.022 * math.cos(angle), 0.022 * math.sin(angle), 0.0))
    builder.tube("hanger_hook", hardware, hook_path, 0.0035, sides=8)
    builder.tube("hanger_hook_mount", hardware, [(0.0, -0.005, 0.0), (0.0, -0.035, 0.0)], 0.003, sides=8)

    # Wooden shoulders for tops, thin wire for the hero's trouser hanger.
    arc = 0.85
    shoulder_path: list[Vec3] = []
    for index in range(19):
        angle = math.pi / 2.0 - arc / 2.0 + arc * index / 18.0
        shoulder_path.append((0.5 * math.cos(angle), -0.525 + 0.5 * math.sin(angle), 0.0))
    shoulder_radius = 0.005 if bar else 0.011
    builder.tube("hanger_body", hardware, shoulder_path, shoulder_radius, sides=10)
    if bar:
        builder.tube(
            "hanger_bar",
            hardware,
            [(-0.205, -0.07, 0.0), (0.205, -0.07, 0.0)],
            0.005,
            sides=10,
        )


def neck_height(theta: float) -> float:
    # Follows the hero neckline: the front centre dips to -0.04, the back sits higher.
    return -0.030 - 0.010 * math.cos(theta)


def add_neck_band(
    builder: MeshBuilder,
    part: str,
    material_index: int,
    *,
    height: float,
    rx: float = 0.068,
    rz: float = 0.036,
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
    bottom = -0.695
    y_offset = 0.0
    y_scale = (abs(bottom) + y_offset) / 0.695
    width_scale = 1.08 if jacket else 1.0
    sleeve_end = -0.70 if jacket else (-0.64 if long_sleeves else -0.36)

    # Hero torso and neckline from topGeometry(). Short sleeves now finish
    # above the elbow instead of reaching the hero's original -0.50 m line;
    # long-sleeve variants keep their category-specific lengths.
    hero: list[Vec2] = [(-0.06, 0.0), (-0.19, -0.03)]
    hero.extend(quadratic_2d(hero[-1], (-0.24, -0.05), (-0.27, -0.12)))
    hero.extend([(-0.30, sleeve_end), (-0.25, sleeve_end - 0.01), (-0.225, -0.24), (-0.225, -0.68)])
    hero.extend(quadratic_2d(hero[-1], (0.0, -0.71), (0.225, -0.68)))
    hero.extend([(0.225, -0.24), (0.25, sleeve_end - 0.01), (0.30, sleeve_end), (0.27, -0.12)])
    hero.extend(quadratic_2d(hero[-1], (0.24, -0.05), (0.19, -0.03)))
    hero.append((0.06, 0.0))
    hero.extend(quadratic_2d(hero[-1], (0.0, -0.08), (-0.06, 0.0)))
    outline = [(x * width_scale, y_offset + y * y_scale) for x, y in hero[:-1]]
    extrude_fabric_panel(
        builder,
        "hero_cloth_silhouette",
        primary,
        outline,
        folds=38.0,
        depth=0.011 if jacket else 0.008,
        flare=0.03 if jacket else 0.04,
    )

    def front_z(x: float, y: float) -> float:
        drop = max(0.0, min((y_offset - y) / abs(bottom + y_offset), 1.0))
        return 0.026 + math.sin(x * 38.0 + y * 4.0) * 0.003 * drop

    if long_sleeves or jacket:
        cuff_y = y_offset + sleeve_end * y_scale
        for side, label in ((-1.0, "left"), (1.0, "right")):
            def cuff(u: float, v: float, side: float = side, cuff_y: float = cuff_y) -> Vec3:
                x = side * width_scale * lerp(0.247, 0.303, u)
                y = cuff_y + lerp(0.018, -0.026, v)
                return (x, y, front_z(x, y) + 0.004)

            builder.surface(f"cuff_{label}", secondary, f"cuff_{label}", 8, 4, cuff, flip=side < 0)
            if shirt:
                builder.ellipsoid(
                    f"cuff_button_{label}", hardware,
                    (side * 0.275 * width_scale, cuff_y - 0.004, 0.039),
                    (0.005, 0.005, 0.0025), segments=10, rings=6,
                )

    def hem(u: float, v: float) -> Vec3:
        x = lerp(-0.225, 0.225, u) * width_scale * 1.03
        curved_bottom = bottom + 0.015 * y_scale * (2.0 * u - 1.0) ** 2
        y = curved_bottom + lerp(0.004, 0.036, v)
        return (x, y, front_z(x, y) + 0.003)

    builder.surface(
        "waist_rib" if jacket else "hem",
        secondary if jacket else primary,
        "hem",
        40,
        4,
        hem,
        flip=True,
    )

    if shirt:
        add_neck_band(builder, "collar_stand", secondary, height=0.040, rx=0.072, rz=0.038)
        for side, label in ((-1.0, "left"), (1.0, "right")):
            def collar(u: float, v: float, side: float = side) -> Vec3:
                top_inner = (side * 0.045, -0.0175, 0.040)
                top_outer = (side * 0.132, -0.018, 0.038)
                bottom_outer = (side * 0.115, -0.073, 0.046)
                bottom_inner = (side * 0.032, -0.098, 0.052)
                a = tuple(lerp(top_inner[axis], top_outer[axis], u) for axis in range(3))
                b = tuple(lerp(bottom_inner[axis], bottom_outer[axis], u) for axis in range(3))
                return tuple(lerp(a[axis], b[axis], v) for axis in range(3))

            builder.surface(f"collar_leaf_{label}", secondary, f"collar_leaf_{label}", 8, 6, collar, flip=side < 0)

        def placket(u: float, v: float) -> Vec3:
            x = lerp(-0.016, 0.016, u)
            y = lerp(-0.065, bottom + 0.035, v)
            return (x, y, front_z(x, y) + 0.006)

        builder.surface("front_placket", secondary, "front_placket", 4, 20, placket, flip=True)
        for index in range(6):
            y = lerp(-0.10, bottom + 0.10, index / 5.0)
            builder.ellipsoid(
                f"button_{index + 1}", hardware,
                (0.0, y, front_z(0.0, y) + 0.012),
                (0.0055, 0.0055, 0.0028), segments=10, rings=6,
            )

        def pocket(u: float, v: float) -> Vec3:
            width = 0.078 * (1.0 - 0.16 * v ** 4)
            x = -0.105 + (u - 0.5) * width
            y = -0.148 - 0.085 * v - 0.010 * (1.0 - abs(2.0 * u - 1.0)) * v ** 5
            return (x, y, front_z(x, y) + 0.005)

        builder.surface("chest_pocket", primary, "chest_pocket", 10, 10, pocket, flip=True)
        builder.tube(
            "pocket_topstitch", secondary,
            [(-0.144, -0.148, 0.034), (-0.066, -0.148, 0.034)],
            0.0016,
            sides=6,
        )
    elif jacket:
        add_neck_band(builder, "stand_collar", secondary, height=0.065, rx=0.078, rz=0.043)
        builder.ellipsoid("hood_light", primary, (0.0, -0.130, -0.052), (0.100, 0.090, 0.040), segments=24, rings=12)
        zipper_path = [
            (0.0, lerp(-0.065, bottom + 0.035, index / 16.0), 0.037)
            for index in range(17)
        ]
        builder.tube("zipper_tape", secondary, zipper_path, 0.006, sides=8, aspect=0.35)
        builder.tube("zipper_teeth_center", hardware, [(x, y, z + 0.005) for x, y, z in zipper_path], 0.0022, sides=6)
        for index in range(15):
            builder.box(
                f"zipper_tooth_{index + 1}", hardware,
                (0.0, -0.085 - index * 0.033, 0.045),
                (0.012, 0.0035, 0.0035),
            )
        builder.ellipsoid("zipper_pull", hardware, (0.011, -0.085, 0.049), (0.008, 0.015, 0.0028), segments=12, rings=8)
        for side, label in ((-1.0, "left"), (1.0, "right")):
            def pocket(u: float, v: float, side: float = side) -> Vec3:
                x = side * lerp(0.075, 0.160, u)
                y = lerp(-0.52, -0.58, v)
                return (x, y, front_z(x, y) + 0.005)

            builder.surface(f"pocket_welt_{label}", secondary, f"pocket_welt_{label}", 8, 4, pocket, flip=side < 0)
    else:
        add_neck_band(builder, "crew_neck_rib", secondary, height=0.030)


def add_pants(builder: MeshBuilder, *, long: bool) -> None:
    slots = apparel_materials(builder)
    primary, secondary, hardware = slots["primary"], slots["secondary"], slots["hardware"]
    add_hanger(builder, hardware, clips=False, bar=True)

    # Direct port of pantsGeometry(): one softly folded panel, a curved top,
    # and the shallow centre split. Vertical scaling preserves the previous
    # long/short try-on lengths after the hook is normalized to Y=0.
    hero_top = -0.06
    hero_bottom = -0.63
    bottom = -1.044 if long else -0.684
    x_scale = 1.12
    y_scale = (bottom - hero_top) / (hero_bottom - hero_top)
    hero: list[Vec2] = [(-0.17, hero_top)]
    hero.extend(quadratic_2d(hero[-1], (0.0, -0.075), (0.17, hero_top), steps=20))
    hero.extend([(0.16, -0.62), (0.02, -0.63), (0.0, -0.58), (-0.02, -0.63), (-0.16, -0.62)])
    outline = [(x * x_scale, hero_top + (y - hero_top) * y_scale) for x, y in hero]
    extrude_fabric_panel(
        builder,
        "hero_trouser_panel",
        primary,
        outline,
        folds=24.0,
        depth=0.01,
        flare=0.02,
    )

    height = abs(bottom - hero_top)

    def cloth_point(x: float, y: float, z_offset: float = 0.0) -> Vec3:
        drop = max(0.0, min((hero_top - y) / height, 1.6))
        return (
            x * (1.0 + drop * 0.02),
            y,
            0.014
            + math.sin(x * 24.0 + y * 4.0) * 0.01 * drop
            + math.sin(x * 24.0 * 2.3) * 0.0025
            + z_offset,
        )

    def waistband(u: float, v: float) -> Vec3:
        x = lerp(-0.153 * x_scale, 0.153 * x_scale, u)
        curved_top = hero_top - 0.0075 * y_scale * (1.0 - (2.0 * u - 1.0) ** 2)
        return cloth_point(x, curved_top - 0.034 * v, 0.002)

    builder.surface("folded_waistband", secondary, "folded_waistband", 48, 4, waistband, flip=True)
    for side, label in ((-1.0, "left"), (1.0, "right")):
        crease_path = [
            cloth_point(
                side * 0.083 * x_scale,
                lerp(hero_top - 0.13 * y_scale, bottom + 0.045 * y_scale, index / 24.0),
                0.0015,
            )
            for index in range(25)
        ]
        builder.tube(f"pressed_crease_{label}", secondary, crease_path, 0.0018, sides=6)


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


def extrude_shoe_profile(
    builder: MeshBuilder,
    part: str,
    material_index: int,
    outline: Sequence[Vec2],
    transform: Callable[[Vec3], Vec3],
) -> None:
    """Extrude the hero pump profile with its 50 mm depth and soft bevel."""
    points = list(outline)
    if polygon_area(points) < 0.0:
        points.reverse()
    triangles = triangulate_outline(points)
    min_x = min(point[0] for point in points)
    max_x = max(point[0] for point in points)
    min_y = min(point[1] for point in points)
    max_y = max(point[1] for point in points)
    width = max(max_x - min_x, 1e-9)
    height = max(max_y - min_y, 1e-9)
    rings = (
        (-0.035, 0.0),
        (-0.030, 0.003),
        (-0.025, 0.006),
        (0.025, 0.006),
        (0.030, 0.003),
        (0.035, 0.0),
    )
    ring_indices: list[list[int]] = []
    for z, inset in rings:
        ring = inset_outline(points, inset)
        ring_indices.append([
            builder.vertex(
                transform((x, y, z)),
                ((x - min_x) / width, (max_y - y) / height),
                part,
            )
            for x, y in ring
        ])

    for ring_index in range(len(ring_indices) - 1):
        back = ring_indices[ring_index]
        front = ring_indices[ring_index + 1]
        for index in range(len(points)):
            following = (index + 1) % len(points)
            builder.triangle(back[index], back[following], front[following], material_index, part)
            builder.triangle(back[index], front[following], front[index], material_index, part)

    back_center = ring_indices[2]
    front_center = ring_indices[3]
    for a, b, c in triangles:
        builder.triangle(back_center[c], back_center[b], back_center[a], material_index, part)
        builder.triangle(front_center[a], front_center[b], front_center[c], material_index, part)


def add_shoes(builder: MeshBuilder) -> None:
    slots = apparel_materials(builder, shoes=True)
    primary = slots["primary"]
    sole = slots["sole"]

    # Direct port of pumpGeometry() from the landing hero. The original X
    # length becomes glTF Z, with the toe at +Z and the high heel at -Z.
    hero: list[Vec2] = [(0.0, 0.012)]
    hero.extend(quadratic_2d(hero[-1], (0.0, 0.0), (0.02, 0.0), steps=12))
    hero.append((0.10, 0.0))
    hero.extend(quadratic_2d(hero[-1], (0.16, 0.0), (0.20, 0.062), steps=12))
    hero.extend([(0.206, 0.006), (0.218, 0.0), (0.236, 0.075), (0.240, 0.112)])
    hero.extend(quadratic_2d(hero[-1], (0.17, 0.084), (0.11, 0.058), steps=12))
    hero.extend(quadratic_2d(hero[-1], (0.05, 0.048), (0.015, 0.034), steps=12))
    hero.extend(quadratic_2d(hero[-1], (0.0, 0.03), (0.0, 0.012), steps=12)[:-1])

    sole_path: list[Vec2] = [(0.0, 0.012)]
    sole_path.extend(quadratic_2d(sole_path[-1], (0.0, 0.0), (0.02, 0.0), steps=12))
    sole_path.append((0.10, 0.0))
    sole_path.extend(quadratic_2d(sole_path[-1], (0.16, 0.0), (0.20, 0.062), steps=12))
    sole_path.extend([(0.206, 0.006), (0.218, 0.0)])

    for side, label in ((-1.0, "left"), (1.0, "right")):
        cx = side * 0.075
        angle = -side * 0.12

        def place(point: Vec3, cx: float = cx, angle: float = angle) -> Vec3:
            x, y, z = point
            local = (z, y, (0.12 - x) * 1.2)
            rotated = rotate_euler(local, (0.0, angle, 0.0))
            return (cx + rotated[0], rotated[1], rotated[2])

        extrude_shoe_profile(builder, f"pump_upper_{label}", primary, hero, place)

        def outsole(u: float, v: float) -> Vec3:
            position = u * (len(sole_path) - 1)
            index = min(int(position), len(sole_path) - 2)
            t = position - index
            x = lerp(sole_path[index][0], sole_path[index + 1][0], t)
            y = lerp(sole_path[index][1], sole_path[index + 1][1], t)
            return place((x, y - 0.002, lerp(-0.035, 0.035, v)))

        builder.surface(f"pump_outsole_{label}", sole, f"pump_outsole_{label}", 36, 6, outsole)
        for edge, edge_label in ((-0.035, "inner"), (0.035, "outer")):
            path = [place((x, y - 0.001, edge)) for x, y in sole_path]
            builder.tube(f"pump_welt_{label}_{edge_label}", sole, path, 0.0025, sides=6)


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
