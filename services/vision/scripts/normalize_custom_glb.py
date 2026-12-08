#!/usr/bin/env python3
"""Normalize a static custom GLB for Virtualy's apparel pipeline.

The input must use meter-independent static triangle geometry with +Y as up.
Its front is declared with ``--front`` (or root ``extras.front_axis``), then
rotated to +Z. Geometry is flattened into world space, scaled uniformly, and
translated so the hanger tip or sole pivot is exactly (0, 0, 0).

Valid TEXCOORD_0 values are copied without reprojection. Missing UVs on
``mat_fabric_primary`` receive a planar X/Y mapping by default; use
``--uv-missing reject`` to forbid that fallback. No Python packages are needed.

Examples (from the repository root):
    python services/vision/scripts/normalize_custom_glb.py input.glb output.glb --category kaos_pendek
    python services/vision/scripts/normalize_custom_glb.py shoe.glb shoe_normalized.glb --category sepatu --front=-Z --material-map Upper=mat_fabric_primary --material-map Rubber=mat_sole
    python services/vision/scripts/normalize_custom_glb.py input.glb output.glb --category jaket --pivot hanger --target-height 0.96

Unsupported glTF features are rejected explicitly. In particular, this tool
does not silently drop skins, morph targets, animations, sparse accessors,
textures/images, extensions, external buffers, secondary scenes, cameras, or
non-triangle geometry. Output must satisfy the same 2,000--10,000 triangle
budget as the built-in templates.
"""

from __future__ import annotations

import argparse
import copy
import json
import math
import os
import struct
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Sequence

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from glb_utils import (  # noqa: E402
    Primitive,
    Vec3,
    compute_vertex_normals,
    identity_matrix,
    iter_scene_nodes,
    material,
    normal_matrix,
    read_accessor,
    read_glb,
    transform_normal,
    transform_point,
    validate_glb,
    write_glb,
)

CATEGORY_HEIGHTS = {
    "kaos_pendek": 0.94,
    "kaos_panjang": 0.94,
    "celana_panjang": 1.12,
    "celana_pendek": 0.76,
    "sepatu": 0.25,
    "rok_panjang": 1.16,
    "rok_pendek": 0.75,
    "kemeja_pendek": 0.94,
    "kemeja_panjang": 0.94,
    "jaket": 0.96,
}
CANONICAL_SLOTS = (
    "mat_fabric_primary",
    "mat_fabric_secondary",
    "mat_hardware",
    "mat_sole",
    "mat_laces",
)
SUPPORTED_ATTRIBUTES = {"POSITION", "NORMAL", "TEXCOORD_0"}
FRONT_AXES = ("+Z", "-Z", "+X", "-X")


@dataclass
class SourcePrimitive:
    primitive: Primitive
    source_material: int | None
    is_hanger: bool
    label: str


def positive_float(value: str) -> float:
    number = float(value)
    if not math.isfinite(number) or number <= 0.0:
        raise argparse.ArgumentTypeError("nilai harus berupa angka positif yang finite")
    return number


def parse_arguments(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("input", type=Path, help="GLB sumber; tidak diubah")
    parser.add_argument("output", type=Path, help="GLB hasil; harus berbeda dari input")
    parser.add_argument("--category", choices=tuple(CATEGORY_HEIGHTS), required=True)
    parser.add_argument(
        "--pivot",
        choices=("auto", "hanger", "sole"),
        default="auto",
        help="auto memilih sole untuk sepatu dan hanger untuk kategori lain",
    )
    parser.add_argument(
        "--front",
        choices=FRONT_AXES,
        help="Arah muka model sumber; bawaan: extras.front_axis root, lalu +Z",
    )
    sizing = parser.add_mutually_exclusive_group()
    sizing.add_argument(
        "--target-height",
        type=positive_float,
        help="Tinggi akhir dalam meter; bawaan mengikuti kategori",
    )
    sizing.add_argument(
        "--scale",
        type=positive_float,
        help="Pengali langsung ke meter, sebagai alternatif target tinggi",
    )
    parser.add_argument(
        "--material-map",
        action="append",
        default=[],
        metavar="SOURCE=SLOT",
        help=(
            "Petakan nama atau indeks material sumber ke slot kanonis; dapat diulang. "
            "Slot: " + ", ".join(CANONICAL_SLOTS)
        ),
    )
    parser.add_argument(
        "--uv-missing",
        choices=("planar", "reject"),
        default="planar",
        help="Tindakan untuk UV primary yang hilang; UV valid selalu dipertahankan",
    )
    parser.add_argument(
        "--allow-oversize",
        action="store_true",
        help="Tetap tulis hasil di atas 500 KB dengan peringatan eksplisit",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Izinkan mengganti output yang sudah ada; input tetap tidak dapat ditimpa",
    )
    return parser.parse_args(argv)


def root_extras(document: dict[str, Any]) -> dict[str, Any]:
    scenes = document.get("scenes", [])
    if not scenes:
        return {}
    scene_index = document.get("scene", 0)
    if not isinstance(scene_index, int) or not 0 <= scene_index < len(scenes):
        raise ValueError(f"Indeks scene default tidak valid: {scene_index}")
    roots = scenes[scene_index].get("nodes", [])
    if not roots:
        return {}
    nodes = document.get("nodes", [])
    root_index = roots[0]
    if not isinstance(root_index, int) or not 0 <= root_index < len(nodes):
        raise ValueError(f"Indeks root node tidak valid: {root_index}")
    extras = nodes[root_index].get("extras", {})
    return extras if isinstance(extras, dict) else {}


def contains_texture_reference(value: Any) -> bool:
    if isinstance(value, dict):
        for key, child in value.items():
            if key.endswith("Texture") or key in {"baseColorTexture", "metallicRoughnessTexture"}:
                return True
            if contains_texture_reference(child):
                return True
    elif isinstance(value, list):
        return any(contains_texture_reference(child) for child in value)
    return False


def reject_unsupported(document: dict[str, Any]) -> None:
    """Fail before conversion whenever writing would discard source features."""

    extensions = sorted(set(document.get("extensionsUsed", [])) | set(document.get("extensionsRequired", [])))
    if extensions or document.get("extensions"):
        names = ", ".join(extensions) if extensions else "extensions root tanpa nama"
        raise ValueError(f"Ekstensi glTF tidak didukung oleh normalizer ini: {names}")
    for key, label in (
        ("animations", "Animasi"),
        ("skins", "Skinning"),
        ("cameras", "Kamera"),
        ("images", "Gambar/tekstur"),
        ("textures", "Tekstur"),
    ):
        if document.get(key):
            raise ValueError(f"{label} tidak didukung; ekspor model statis tanpa fitur tersebut")
    if any(contains_texture_reference(item) for item in document.get("materials", [])):
        raise ValueError("Referensi tekstur material tidak didukung; hapus tekstur sebelum normalisasi")
    buffers = document.get("buffers", [])
    if len(buffers) != 1 or "uri" in buffers[0] or buffers[0].get("byteLength") is None:
        raise ValueError("Normalizer hanya menerima satu buffer BIN tertanam tanpa URI eksternal")
    scenes = document.get("scenes", [])
    if len(scenes) > 1:
        raise ValueError("Beberapa scene tidak didukung; sisakan satu scene default")
    for node in document.get("nodes", []):
        if "matrix" in node and any(key in node for key in ("translation", "rotation", "scale")):
            raise ValueError("Node tidak boleh mencampur matrix dengan translation/rotation/scale")
        if "weights" in node:
            raise ValueError("Morph weights pada node tidak didukung")
    for mesh in document.get("meshes", []):
        if "weights" in mesh:
            raise ValueError("Morph weights pada mesh tidak didukung")
        for primitive in mesh.get("primitives", []):
            if primitive.get("targets"):
                raise ValueError("Morph targets tidak didukung")
            unknown = set(primitive.get("attributes", {})) - SUPPORTED_ATTRIBUTES
            if unknown:
                raise ValueError("Atribut vertex tidak didukung: " + ", ".join(sorted(unknown)))


def checked_accessor(
    document: dict[str, Any],
    binary: bytes,
    index: Any,
    *,
    accessor_type: str,
    component_types: set[int],
    label: str,
) -> list[Any]:
    accessors = document.get("accessors", [])
    if not isinstance(index, int) or not 0 <= index < len(accessors):
        raise ValueError(f"Accessor {label} tidak valid: {index}")
    accessor = accessors[index]
    if accessor.get("type") != accessor_type:
        raise ValueError(f"Accessor {label} harus bertipe {accessor_type}")
    if accessor.get("componentType") not in component_types:
        raise ValueError(f"componentType {label} tidak didukung: {accessor.get('componentType')}")
    if label != "indices" and accessor.get("componentType") != 5126 and not accessor.get("normalized"):
        raise ValueError(f"Accessor integer {label} wajib normalized=true")
    return read_accessor(document, binary, index)


def determinant3(matrix: Sequence[float]) -> float:
    a, b, c = matrix[0], matrix[1], matrix[2]
    d, e, f = matrix[4], matrix[5], matrix[6]
    g, h, i = matrix[8], matrix[9], matrix[10]
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)


def is_hanger_node(node: dict[str, Any], mesh: dict[str, Any]) -> bool:
    extras = node.get("extras", {})
    if not isinstance(extras, dict):
        extras = {}
    names = (str(node.get("name", "")), str(mesh.get("name", "")))
    return bool(
        extras.get("is_hanger") is True
        or str(extras.get("part", "")).lower() == "hanger"
        or any(name.lower().startswith("hanger") for name in names)
    )


def load_static_primitives(document: dict[str, Any], binary: bytes) -> list[SourcePrimitive]:
    reject_unsupported(document)
    result: list[SourcePrimitive] = []
    meshes = document.get("meshes", [])
    for node, world in iter_scene_nodes(document):
        if "mesh" not in node:
            continue
        mesh_index = node["mesh"]
        if not isinstance(mesh_index, int) or not 0 <= mesh_index < len(meshes):
            raise ValueError(f"Mesh index tidak valid: {mesh_index}")
        mesh = meshes[mesh_index]
        for source_primitive in mesh.get("primitives", []):
            label = str(mesh.get("name") or node.get("name") or f"mesh_{mesh_index}")
            if source_primitive.get("mode", 4) != 4:
                raise ValueError(f"{label}: hanya primitive mode TRIANGLES (4) yang didukung")
            attributes = source_primitive.get("attributes", {})
            if "POSITION" not in attributes:
                raise ValueError(f"{label}: POSITION wajib ada")
            positions_raw = checked_accessor(
                document, binary, attributes["POSITION"],
                accessor_type="VEC3", component_types={5126}, label="POSITION",
            )
            if not positions_raw:
                raise ValueError(f"{label}: primitive kosong tidak didukung")
            positions = [transform_point(world, point) for point in positions_raw]
            if not all(math.isfinite(value) for point in positions for value in point):
                raise ValueError(f"{label}: POSITION mengandung NaN/Infinity")

            if "indices" in source_primitive:
                indices_raw = checked_accessor(
                    document, binary, source_primitive["indices"],
                    accessor_type="SCALAR", component_types={5121, 5123, 5125}, label="indices",
                )
                if not all(isinstance(index, int) for index in indices_raw):
                    raise ValueError(f"{label}: indices harus berupa integer tanpa normalized=true")
                indices = list(indices_raw)
            else:
                indices = list(range(len(positions)))
            if not indices or len(indices) % 3:
                raise ValueError(f"{label}: jumlah indices harus positif dan kelipatan tiga")
            if any(not 0 <= index < len(positions) for index in indices):
                raise ValueError(f"{label}: index vertex di luar rentang")
            if determinant3(world) < 0.0:
                for offset in range(0, len(indices), 3):
                    indices[offset], indices[offset + 2] = indices[offset + 2], indices[offset]

            normals: list[Vec3] | None = None
            if "NORMAL" in attributes:
                normals_raw = checked_accessor(
                    document, binary, attributes["NORMAL"],
                    accessor_type="VEC3", component_types={5126}, label="NORMAL",
                )
                if len(normals_raw) != len(positions):
                    raise ValueError(f"{label}: jumlah NORMAL dan POSITION berbeda")
                inverse_transpose = normal_matrix(world)
                normals = [transform_normal(inverse_transpose, normal) for normal in normals_raw]

            texcoords = None
            if "TEXCOORD_0" in attributes:
                uv_raw = checked_accessor(
                    document, binary, attributes["TEXCOORD_0"],
                    accessor_type="VEC2", component_types={5121, 5123, 5126}, label="TEXCOORD_0",
                )
                if len(uv_raw) != len(positions):
                    raise ValueError(f"{label}: jumlah TEXCOORD_0 dan POSITION berbeda")
                for u, v in uv_raw:
                    if not math.isfinite(u) or not math.isfinite(v):
                        raise ValueError(f"{label}: UV mengandung NaN/Infinity")
                    if not (-1e-5 <= u <= 1.00001 and -1e-5 <= v <= 1.00001):
                        raise ValueError(f"{label}: UV di luar [0..1]; perbaiki unwrap sumber lebih dulu")
                texcoords = [(float(u), float(v)) for u, v in uv_raw]

            material_index = source_primitive.get("material")
            material_count = len(document.get("materials", []))
            if material_index is not None and (
                not isinstance(material_index, int) or not 0 <= material_index < material_count
            ):
                raise ValueError(f"{label}: material index tidak valid: {material_index}")
            part = f"{'hanger' if is_hanger_node(node, mesh) else 'part'}_{len(result):04d}"
            result.append(SourcePrimitive(
                Primitive(part, positions, normals, texcoords, indices, material_index),
                material_index,
                is_hanger_node(node, mesh),
                label,
            ))
    if not result:
        raise ValueError("Scene default tidak memiliki mesh statis")
    return result


def front_rotation(front: str) -> tuple[float, ...]:
    if front == "+Z":
        return identity_matrix()
    if front == "-Z":
        return (-1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 0.0, 0.0, 0.0, 1.0)
    if front == "+X":
        return (0.0, 0.0, -1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0)
    if front == "-X":
        return (0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0)
    raise ValueError(f"Arah muka tidak didukung: {front}")


def orient_primitives(primitives: Sequence[SourcePrimitive], front: str) -> None:
    rotation = front_rotation(front)
    for item in primitives:
        primitive = item.primitive
        primitive.positions = [transform_point(rotation, point) for point in primitive.positions]
        if primitive.normals is not None:
            primitive.normals = [transform_normal(rotation, normal) for normal in primitive.normals]


def bounds_for(primitives: Sequence[SourcePrimitive]) -> tuple[list[float], list[float]]:
    points = [point for item in primitives for point in item.primitive.positions]
    if not points:
        raise ValueError("Tidak ada vertex untuk menghitung bounds")
    minimum = [min(point[axis] for point in points) for axis in range(3)]
    maximum = [max(point[axis] for point in points) for axis in range(3)]
    return minimum, maximum


def parse_material_map(entries: Sequence[str], source_materials: Sequence[dict[str, Any]]) -> dict[int, str]:
    mapping: dict[int, str] = {}
    for entry in entries:
        source, separator, target = entry.partition("=")
        source = source.strip()
        target = target.strip()
        if not separator or not source or target not in CANONICAL_SLOTS:
            raise ValueError(f"--material-map tidak valid: {entry!r}")
        if source.isdigit():
            source_index = int(source)
            if not 0 <= source_index < len(source_materials):
                raise ValueError(f"Indeks material sumber di luar rentang: {source_index}")
        else:
            matches = [index for index, item in enumerate(source_materials) if item.get("name") == source]
            if len(matches) != 1:
                raise ValueError(f"Nama material sumber harus ada tepat satu kali: {source!r}")
            source_index = matches[0]
        if source_index in mapping and mapping[source_index] != target:
            raise ValueError(f"Material sumber {source!r} dipetakan ke lebih dari satu slot")
        mapping[source_index] = target
    return mapping


def infer_material_slot(source_index: int | None, source_materials: Sequence[dict[str, Any]]) -> str | None:
    if source_index is None:
        return "mat_fabric_primary"
    name = str(source_materials[source_index].get("name", ""))
    if name in CANONICAL_SLOTS:
        return name
    lowered = name.lower().replace("-", "_").replace(" ", "_")
    for slot, tokens in (
        ("mat_hardware", ("hardware", "metal", "button", "zipper", "hanger", "buckle", "eyelet", "clip")),
        ("mat_sole", ("outsole", "midsole", "sole", "rubber")),
        ("mat_laces", ("shoelace", "laces", "lace")),
        ("mat_fabric_secondary", ("secondary", "waistband", "collar", "cuff", "tongue", "rib")),
        ("mat_fabric_primary", ("fabric", "primary", "cloth", "upper", "garment")),
    ):
        if any(token in lowered for token in tokens):
            return slot
    return None


def assign_materials(
    primitives: Sequence[SourcePrimitive],
    source_materials: Sequence[dict[str, Any]],
    explicit: dict[int, str],
    category: str,
    warnings: list[str],
) -> list[dict[str, Any]]:
    used_sources = sorted({item.source_material for item in primitives if item.source_material is not None})
    source_slots: dict[int, str] = {}
    unresolved: list[str] = []
    for source_index in used_sources:
        slot = explicit.get(source_index) or infer_material_slot(source_index, source_materials)
        if slot is None and len(used_sources) == 1:
            slot = "mat_fabric_primary"
        if slot is None:
            name = source_materials[source_index].get("name", "<tanpa nama>")
            unresolved.append(f"{source_index}:{name}")
        else:
            source_slots[source_index] = slot
    if unresolved:
        raise ValueError(
            "Material berikut ambigu: " + ", ".join(unresolved)
            + ". Tentukan --material-map nama-atau-indeks=slot untuk setiap material."
        )

    grouped: dict[str, list[int | None]] = {}
    for item in primitives:
        slot = "mat_fabric_primary" if item.source_material is None else source_slots[item.source_material]
        grouped.setdefault(slot, []).append(item.source_material)
    for slot, sources in grouped.items():
        if len(set(sources)) > 1:
            warnings.append(f"Beberapa material sumber digabung ke {slot}; properti material pertama dipakai")

    required = {"mat_fabric_primary", "mat_hardware"}
    if category == "sepatu":
        required.update({"mat_sole", "mat_laces"})
    slots = [slot for slot in CANONICAL_SLOTS if slot in grouped or slot in required]
    if "mat_fabric_primary" not in grouped:
        raise ValueError("Tidak ada primitive yang dipetakan ke mat_fabric_primary")
    output: list[dict[str, Any]] = []
    slot_indices = {slot: index for index, slot in enumerate(slots)}
    defaults = {
        "mat_fabric_primary": material("mat_fabric_primary", "#FFFFFF"),
        "mat_fabric_secondary": material("mat_fabric_secondary", "#E8E8E8", roughness=0.86, metallic=0.01),
        "mat_hardware": material("mat_hardware", "#8C7762", roughness=0.48, metallic=0.35, double_sided=False),
        "mat_sole": material("mat_sole", "#F4F1EA", roughness=0.90, metallic=0.0),
        "mat_laces": material("mat_laces", "#ECEAE5", roughness=0.88, metallic=0.0),
    }
    for slot in slots:
        sources = grouped.get(slot, [])
        first = sources[0] if sources else None
        item = copy.deepcopy(source_materials[first]) if first is not None else copy.deepcopy(defaults[slot])
        item["name"] = slot
        if slot == "mat_fabric_primary":
            item["pbrMetallicRoughness"] = {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.02,
                "roughnessFactor": 0.82,
            }
        output.append(item)
        if not sources:
            warnings.append(f"Slot {slot} dibuat sebagai cadangan dan tidak dipakai primitive")
    for item in primitives:
        slot = "mat_fabric_primary" if item.source_material is None else source_slots[item.source_material]
        item.primitive.material = slot_indices[slot]
    return output


def planar_uv(
    positions: Sequence[Vec3],
    bounds: tuple[float, float, float, float] | None = None,
) -> list[tuple[float, float]]:
    if bounds is None:
        min_x = min(point[0] for point in positions)
        max_x = max(point[0] for point in positions)
        min_y = min(point[1] for point in positions)
        max_y = max(point[1] for point in positions)
    else:
        min_x, max_x, min_y, max_y = bounds
    width = max(max_x - min_x, 1e-12)
    height = max(max_y - min_y, 1e-12)
    return [((point[0] - min_x) / width, (max_y - point[1]) / height) for point in positions]


def normalize(args: argparse.Namespace) -> dict[str, Any]:
    source = args.input.resolve()
    output = args.output.resolve()
    if source == output:
        raise ValueError("Normalisasi in-place tidak didukung; pilih path output lain")
    if output.exists() and not args.force:
        raise FileExistsError(f"Output sudah ada: {output}; gunakan --force hanya setelah memeriksanya")
    document, binary = read_glb(source)
    extras = root_extras(document)
    front = args.front or str(extras.get("front_axis", "+Z"))
    if front not in FRONT_AXES:
        raise ValueError(f"extras.front_axis tidak dikenal: {front}; tentukan --front secara eksplisit")
    pivot = args.pivot
    if pivot == "auto":
        pivot = "sole" if args.category == "sepatu" else "hanger"

    primitives = load_static_primitives(document, binary)
    orient_primitives(primitives, front)
    warnings: list[str] = []
    materials = assign_materials(primitives, document.get("materials", []), parse_material_map(args.material_map, document.get("materials", [])), args.category, warnings)

    minimum, maximum = bounds_for(primitives)
    source_height = maximum[1] - minimum[1]
    if source_height <= 1e-12:
        raise ValueError("Tinggi model sumber nol; skala tidak dapat ditentukan")
    target_height = args.target_height if args.target_height is not None else CATEGORY_HEIGHTS[args.category]
    scale_factor = args.scale if args.scale is not None else target_height / source_height

    pivot_primitives = primitives
    hanger_detected = False
    if pivot == "hanger":
        hanger_primitives = [item for item in primitives if item.is_hanger]
        hanger_detected = bool(hanger_primitives)
        if hanger_detected:
            pivot_primitives = hanger_primitives
        else:
            warnings.append("Node hanger tidak ditemukan; pivot memakai titik tertinggi seluruh model")
    if pivot == "sole":
        sole_material_index = next(
            index for index, item in enumerate(materials) if item["name"] == "mat_sole"
        )
        sole_primitives = [
            item for item in primitives if item.primitive.material == sole_material_index
        ]
        if sole_primitives:
            pivot_primitives = sole_primitives
        else:
            warnings.append("Primitive sol tidak ditemukan; pivot memakai titik terbawah seluruh model")

    pivot_min, pivot_max = bounds_for(pivot_primitives)
    if pivot == "hanger":
        top_y = pivot_max[1]
        tolerance = max(1e-9, source_height * 1e-6)
        top_points = [
            point
            for item in pivot_primitives
            for point in item.primitive.positions
            if abs(point[1] - top_y) <= tolerance
        ]
        pivot_point = (
            sum(point[0] for point in top_points) / len(top_points),
            top_y,
            sum(point[2] for point in top_points) / len(top_points),
        )
    else:
        pivot_point = (
            (pivot_min[0] + pivot_max[0]) * 0.5,
            pivot_min[1],
            (pivot_min[2] + pivot_max[2]) * 0.5,
        )

    uv_preserved = 0
    uv_generated = 0
    primary_material_index = next(index for index, item in enumerate(materials) if item["name"] == "mat_fabric_primary")
    for item in primitives:
        primitive = item.primitive
        primitive.positions = [
            tuple((point[axis] - pivot_point[axis]) * scale_factor for axis in range(3))
            for point in primitive.positions
        ]

    primary_positions = [
        point
        for item in primitives
        if item.primitive.material == primary_material_index
        for point in item.primitive.positions
    ]
    primary_uv_bounds = (
        min(point[0] for point in primary_positions),
        max(point[0] for point in primary_positions),
        min(point[1] for point in primary_positions),
        max(point[1] for point in primary_positions),
    )
    for item in primitives:
        primitive = item.primitive
        if primitive.material == primary_material_index:
            if primitive.texcoords is None:
                if args.uv_missing == "reject":
                    raise ValueError(f"{item.label}: mat_fabric_primary tidak memiliki TEXCOORD_0")
                primitive.texcoords = planar_uv(primitive.positions, primary_uv_bounds)
                uv_generated += len(primitive.positions)
            else:
                uv_preserved += len(primitive.positions)
        if primitive.normals is None:
            primitive.normals = compute_vertex_normals(primitive.positions, primitive.indices)

    final_min, final_max = bounds_for(primitives)
    output.parent.mkdir(parents=True, exist_ok=True)
    result_extras = {
        "name": args.category,
        "category": args.category,
        "units": "meter",
        "up_axis": "+Y",
        "front_axis": "+Z",
        "pivot": pivot,
        "source_front_axis": front,
        "scale_to_meter": scale_factor,
        "source_height": source_height,
        "hanger_detected": hanger_detected,
        "hanger_node_prefix": "hanger",
        "dynamic_materials": [
            slot for slot in ("mat_fabric_primary", "mat_fabric_secondary")
            if any(item["name"] == slot for item in materials)
        ],
        "normalizer_version": "1.0.0",
    }
    with tempfile.TemporaryDirectory(prefix=".virtualy_normalize_", dir=output.parent) as temporary:
        temporary_output = Path(temporary) / output.name
        write_glb(
            temporary_output,
            [item.primitive for item in primitives],
            materials,
            result_extras,
            generator="Virtualy static custom GLB normalizer 1.0",
        )
        report = validate_glb(
            temporary_output,
            strict_budget=True,
            strict_size=not args.allow_oversize,
        )
        if not report["valid"]:
            raise ValueError("Validasi output gagal: " + "; ".join(report["errors"]))
        if args.allow_oversize and report["size_bytes"] >= 500 * 1024:
            warnings.append(f"Output {report['size_bytes']} byte melebihi 500 KB karena --allow-oversize")
        os.replace(temporary_output, output)

    report["file"] = str(output)
    report["warnings"].extend(warnings)
    report["normalization"] = {
        "input": str(source),
        "category": args.category,
        "source_front_axis": front,
        "front_axis": "+Z",
        "pivot": pivot,
        "scale_factor": scale_factor,
        "target_height_m": target_height if args.scale is None else None,
        "source_bounds": {"min": minimum, "max": maximum},
        "final_bounds": {"min": final_min, "max": final_max},
        "hanger_detected": hanger_detected,
        "primary_uv_vertices_preserved": uv_preserved,
        "primary_uv_vertices_generated": uv_generated,
    }
    return report


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_arguments(argv)
    report = normalize(args)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValueError, RuntimeError, OSError, KeyError, IndexError, struct.error) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
