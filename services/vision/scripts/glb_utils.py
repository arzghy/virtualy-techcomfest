#!/usr/bin/env python3
"""Small, dependency-free glTF 2.0/GLB toolkit used by Virtualy scripts.

The module intentionally supports static, indexed triangle meshes.  It does not
pretend to be a general purpose glTF implementation; unsupported input features
are rejected explicitly instead of being silently damaged.
"""

from __future__ import annotations

import json
import math
import struct
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Iterator, Sequence

Vec2 = tuple[float, float]
Vec3 = tuple[float, float, float]
Matrix4 = tuple[float, ...]

GLB_MAGIC = 0x46546C67
GLB_VERSION = 2
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942
ARRAY_BUFFER = 34962
ELEMENT_ARRAY_BUFFER = 34963
TRIANGLES = 4

COMPONENT_FORMATS: dict[int, tuple[str, int]] = {
    5120: ("b", 1),
    5121: ("B", 1),
    5122: ("h", 2),
    5123: ("H", 2),
    5125: ("I", 4),
    5126: ("f", 4),
}
TYPE_COUNTS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}


@dataclass
class Primitive:
    """One static glTF triangle primitive with per-vertex attributes."""

    part: str
    positions: list[Vec3]
    normals: list[Vec3] | None
    texcoords: list[Vec2] | None
    indices: list[int]
    material: int | None

    @property
    def triangle_count(self) -> int:
        return len(self.indices) // 3


def identity_matrix() -> Matrix4:
    return (
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    )


def matrix_multiply(a: Sequence[float], b: Sequence[float]) -> Matrix4:
    return tuple(
        sum(a[row * 4 + k] * b[k * 4 + column] for k in range(4))
        for row in range(4)
        for column in range(4)
    )


def quaternion_matrix(quaternion: Sequence[float]) -> Matrix4:
    x, y, z, w = (float(value) for value in quaternion)
    length = math.sqrt(x * x + y * y + z * z + w * w)
    if length <= 1e-12:
        return identity_matrix()
    x, y, z, w = x / length, y / length, z / length, w / length
    return (
        1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0.0,
        2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0.0,
        2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0.0,
        0.0, 0.0, 0.0, 1.0,
    )


def node_local_matrix(node: dict[str, Any]) -> Matrix4:
    if "matrix" in node:
        values = [float(value) for value in node["matrix"]]
        if len(values) != 16:
            raise ValueError("Node matrix harus berisi 16 angka")
        # glTF serializes matrices column-major; this toolkit uses row-major.
        return tuple(values[column * 4 + row] for row in range(4) for column in range(4))
    translation = list(node.get("translation", (0.0, 0.0, 0.0)))
    scale = list(node.get("scale", (1.0, 1.0, 1.0)))
    rotation = quaternion_matrix(node.get("rotation", (0.0, 0.0, 0.0, 1.0)))
    scaled = list(rotation)
    for row in range(3):
        for column in range(3):
            scaled[row * 4 + column] *= scale[column]
    for row in range(3):
        scaled[row * 4 + 3] = translation[row]
    return tuple(scaled)


def iter_scene_nodes(document: dict[str, Any]) -> Iterator[tuple[dict[str, Any], Matrix4]]:
    """Yield each reachable node instance and its world transform."""

    scenes = document.get("scenes", [])
    if not scenes:
        raise ValueError("GLB harus memiliki scene agar transformasi hierarki node dapat divalidasi")
    scene_index = document.get("scene", 0)
    if not 0 <= scene_index < len(scenes):
        raise ValueError(f"Indeks scene default tidak valid: {scene_index}")
    nodes = document.get("nodes", [])
    stack: list[tuple[int, Matrix4, frozenset[int]]] = [
        (index, identity_matrix(), frozenset())
        for index in reversed(scenes[scene_index].get("nodes", []))
    ]
    while stack:
        node_index, parent, ancestors = stack.pop()
        if not 0 <= node_index < len(nodes):
            raise ValueError(f"Indeks node tidak valid: {node_index}")
        if node_index in ancestors:
            raise ValueError("Graph node glTF mengandung siklus")
        node = nodes[node_index]
        world = matrix_multiply(parent, node_local_matrix(node))
        yield node, world
        next_ancestors = ancestors | {node_index}
        for child in reversed(node.get("children", [])):
            stack.append((child, world, next_ancestors))


def transform_point(matrix: Sequence[float], point: Sequence[float]) -> Vec3:
    x, y, z = point
    return (
        matrix[0] * x + matrix[1] * y + matrix[2] * z + matrix[3],
        matrix[4] * x + matrix[5] * y + matrix[6] * z + matrix[7],
        matrix[8] * x + matrix[9] * y + matrix[10] * z + matrix[11],
    )


def normal_matrix(matrix: Sequence[float]) -> tuple[float, ...]:
    """Inverse-transpose of the upper-left 3x3, stored row-major."""

    a, b, c = matrix[0], matrix[1], matrix[2]
    d, e, f = matrix[4], matrix[5], matrix[6]
    g, h, i = matrix[8], matrix[9], matrix[10]
    determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
    if abs(determinant) <= 1e-15:
        raise ValueError("Transformasi node memiliki skala nol; normal tidak dapat dihitung")
    inverse = (
        (e * i - f * h) / determinant, (c * h - b * i) / determinant, (b * f - c * e) / determinant,
        (f * g - d * i) / determinant, (a * i - c * g) / determinant, (c * d - a * f) / determinant,
        (d * h - e * g) / determinant, (b * g - a * h) / determinant, (a * e - b * d) / determinant,
    )
    return (
        inverse[0], inverse[3], inverse[6],
        inverse[1], inverse[4], inverse[7],
        inverse[2], inverse[5], inverse[8],
    )


def transform_normal(matrix: Sequence[float], normal: Sequence[float]) -> Vec3:
    x, y, z = normal
    nx = matrix[0] * x + matrix[1] * y + matrix[2] * z
    ny = matrix[3] * x + matrix[4] * y + matrix[5] * z
    nz = matrix[6] * x + matrix[7] * y + matrix[8] * z
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    if length <= 1e-15:
        return (0.0, 0.0, 1.0)
    return (nx / length, ny / length, nz / length)


def srgb_channel_to_linear(value: float) -> float:
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def color_factor(hex_color: str) -> list[float]:
    value = hex_color.lstrip("#")
    if len(value) != 6:
        raise ValueError(f"Warna harus berformat #RRGGBB: {hex_color}")
    channels = [int(value[index:index + 2], 16) / 255.0 for index in (0, 2, 4)]
    return [srgb_channel_to_linear(channel) for channel in channels] + [1.0]


def material(
    name: str,
    hex_color: str,
    *,
    roughness: float = 0.82,
    metallic: float = 0.02,
    double_sided: bool = True,
) -> dict[str, Any]:
    return {
        "name": name,
        "pbrMetallicRoughness": {
            "baseColorFactor": color_factor(hex_color),
            "metallicFactor": metallic,
            "roughnessFactor": roughness,
        },
        "doubleSided": double_sided,
    }


def _align4(data: bytearray, fill: int = 0) -> None:
    while len(data) % 4:
        data.append(fill)


def _accessor_values(data: Sequence[float] | Sequence[int], components: int) -> Iterator[float | int]:
    for value in data:
        if components == 1:
            yield value  # type: ignore[misc]
        else:
            yield from value  # type: ignore[misc]


def write_glb(
    path: str | Path,
    primitives: Sequence[Primitive],
    materials: Sequence[dict[str, Any]],
    extras: dict[str, Any],
    *,
    generator: str = "Virtualy procedural GLB toolkit 1.0",
) -> None:
    """Write a complete binary glTF 2.0 file, with one named mesh per part."""

    destination = Path(path)
    if not primitives:
        raise ValueError("Tidak ada primitive untuk ditulis")
    for item in primitives:
        if len(item.indices) % 3:
            raise ValueError(f"Primitive {item.part} bukan daftar segitiga")
        if item.normals is not None and len(item.normals) != len(item.positions):
            raise ValueError(f"Jumlah normal tidak cocok pada {item.part}")
        if item.texcoords is not None and len(item.texcoords) != len(item.positions):
            raise ValueError(f"Jumlah UV tidak cocok pada {item.part}")

    binary = bytearray()
    buffer_views: list[dict[str, Any]] = []
    accessors: list[dict[str, Any]] = []

    def add_accessor(
        values: Sequence[Any],
        accessor_type: str,
        component_type: int,
        *,
        target: int,
        include_bounds: bool = False,
    ) -> int:
        components = TYPE_COUNTS[accessor_type]
        fmt, component_size = COMPONENT_FORMATS[component_type]
        flat = list(_accessor_values(values, components))
        expected = len(values) * components
        if len(flat) != expected:
            raise ValueError("Data accessor tidak berbentuk array vektor yang konsisten")
        _align4(binary)
        offset = len(binary)
        binary.extend(struct.pack("<" + fmt * len(flat), *flat))
        view_index = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": len(binary) - offset,
            "target": target,
        })
        result: dict[str, Any] = {
            "bufferView": view_index,
            "componentType": component_type,
            "count": len(values),
            "type": accessor_type,
        }
        if include_bounds:
            result["min"] = [min(vector[axis] for vector in values) for axis in range(components)]
            result["max"] = [max(vector[axis] for vector in values) for axis in range(components)]
        accessor_index = len(accessors)
        accessors.append(result)
        return accessor_index

    grouped: dict[str, list[Primitive]] = {}
    part_order: list[str] = []
    for item in primitives:
        if item.part not in grouped:
            grouped[item.part] = []
            part_order.append(item.part)
        grouped[item.part].append(item)

    meshes: list[dict[str, Any]] = []
    nodes: list[dict[str, Any]] = []
    child_indices: list[int] = []
    for part_name in part_order:
        gltf_primitives: list[dict[str, Any]] = []
        part_extras: dict[str, Any] = {}
        for item in grouped[part_name]:
            position_accessor = add_accessor(item.positions, "VEC3", 5126, target=ARRAY_BUFFER, include_bounds=True)
            attributes: dict[str, int] = {"POSITION": position_accessor}
            if item.normals is not None:
                attributes["NORMAL"] = add_accessor(item.normals, "VEC3", 5126, target=ARRAY_BUFFER)
            if item.texcoords is not None:
                attributes["TEXCOORD_0"] = add_accessor(item.texcoords, "VEC2", 5126, target=ARRAY_BUFFER)
            max_index = max(item.indices, default=0)
            index_type = 5123 if max_index <= 65535 else 5125
            index_accessor = add_accessor(item.indices, "SCALAR", index_type, target=ELEMENT_ARRAY_BUFFER)
            primitive: dict[str, Any] = {
                "attributes": attributes,
                "indices": index_accessor,
                "mode": TRIANGLES,
            }
            if item.material is not None:
                if not 0 <= item.material < len(materials):
                    raise ValueError(f"Material index {item.material} di luar rentang")
                primitive["material"] = item.material
            gltf_primitives.append(primitive)
        mesh_index = len(meshes)
        meshes.append({"name": part_name, "primitives": gltf_primitives})
        if part_name.startswith("hanger"):
            part_extras = {"is_hanger": True, "part": "hanger"}
        node_index = len(nodes)
        nodes.append({
            "name": part_name,
            "mesh": mesh_index,
            "extras": part_extras,
        })
        child_indices.append(node_index)

    root_index = len(nodes)
    nodes.append({
        "name": str(extras.get("category", extras.get("name", "VirtualyAsset"))),
        "children": child_indices,
        "extras": extras,
    })
    _align4(binary)
    document: dict[str, Any] = {
        "asset": {"version": "2.0", "generator": generator},
        "scene": 0,
        "scenes": [{"name": str(extras.get("name", "Virtualy")), "nodes": [root_index]}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": list(materials),
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }
    pack_glb(destination, document, bytes(binary))


def pack_glb(path: str | Path, document: dict[str, Any], binary: bytes) -> None:
    json_bytes = bytearray(json.dumps(document, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    _align4(json_bytes, 0x20)
    bin_bytes = bytearray(binary)
    _align4(bin_bytes)
    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    payload = bytearray(struct.pack("<III", GLB_MAGIC, GLB_VERSION, total_length))
    payload.extend(struct.pack("<II", len(json_bytes), JSON_CHUNK))
    payload.extend(json_bytes)
    payload.extend(struct.pack("<II", len(bin_bytes), BIN_CHUNK))
    payload.extend(bin_bytes)
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(payload)


def read_glb(path: str | Path) -> tuple[dict[str, Any], bytes]:
    data = Path(path).read_bytes()
    if len(data) < 20:
        raise ValueError("File terlalu kecil untuk menjadi GLB")
    magic, version, declared_length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        raise ValueError("Magic GLB tidak ditemukan; berikan file .glb biner, bukan .gltf JSON")
    if version != GLB_VERSION:
        raise ValueError(f"Versi GLB {version} tidak didukung; hanya glTF 2.0")
    if declared_length != len(data):
        raise ValueError(f"Panjang GLB tidak konsisten: header={declared_length}, aktual={len(data)}")
    offset = 12
    document: dict[str, Any] | None = None
    binary: bytes | None = None
    while offset < len(data):
        if offset + 8 > len(data):
            raise ValueError("Header chunk GLB terpotong")
        chunk_length, chunk_type = struct.unpack_from("<II", data, offset)
        offset += 8
        end = offset + chunk_length
        if end > len(data):
            raise ValueError("Isi chunk GLB terpotong")
        chunk = data[offset:end]
        if chunk_type == JSON_CHUNK:
            if document is not None:
                raise ValueError("GLB memiliki lebih dari satu chunk JSON")
            document = json.loads(chunk.decode("utf-8"))
        elif chunk_type == BIN_CHUNK:
            if binary is not None:
                raise ValueError("GLB memiliki lebih dari satu chunk BIN")
            binary = bytes(chunk)
        offset = end
    if document is None or binary is None:
        raise ValueError("GLB wajib memiliki chunk JSON dan BIN")
    if document.get("asset", {}).get("version") != "2.0":
        raise ValueError("Asset bukan glTF 2.0")
    return document, binary


def read_accessor(
    document: dict[str, Any],
    binary: bytes,
    accessor_index: int,
) -> list[Any]:
    accessors = document.get("accessors", [])
    if not 0 <= accessor_index < len(accessors):
        raise ValueError(f"Accessor index tidak valid: {accessor_index}")
    accessor = accessors[accessor_index]
    if "sparse" in accessor:
        raise ValueError("Sparse accessor belum didukung oleh normalizer statis ini")
    if "bufferView" not in accessor:
        raise ValueError("Accessor tanpa bufferView tidak didukung")
    views = document.get("bufferViews", [])
    view_index = accessor["bufferView"]
    if not isinstance(view_index, int) or not 0 <= view_index < len(views):
        raise ValueError(f"bufferView index tidak valid: {view_index}")
    view = views[view_index]
    if view.get("buffer", 0) != 0:
        raise ValueError("Buffer eksternal tidak didukung; tanamkan seluruh buffer ke GLB")
    component_type = accessor["componentType"]
    if component_type not in COMPONENT_FORMATS:
        raise ValueError(f"componentType tidak didukung: {component_type}")
    fmt, component_size = COMPONENT_FORMATS[component_type]
    accessor_type = accessor["type"]
    if accessor_type not in TYPE_COUNTS:
        raise ValueError(f"Tipe accessor tidak didukung: {accessor_type}")
    components = TYPE_COUNTS[accessor_type]
    count = int(accessor["count"])
    view_offset = int(view.get("byteOffset", 0))
    view_length = int(view["byteLength"])
    accessor_offset = int(accessor.get("byteOffset", 0))
    if count < 0 or view_offset < 0 or view_length < 0 or accessor_offset < 0:
        raise ValueError("Count dan offset accessor/bufferView tidak boleh negatif")
    view_end = view_offset + view_length
    if view_end > len(binary):
        raise ValueError("bufferView membaca melewati akhir chunk BIN")
    start = view_offset + accessor_offset
    stride = int(view.get("byteStride", components * component_size))
    element_size = components * component_size
    if stride < element_size:
        raise ValueError("byteStride lebih kecil daripada ukuran elemen")
    if count and start + (count - 1) * stride + element_size > view_end:
        raise ValueError("Accessor membaca melewati akhir bufferView")
    result: list[Any] = []
    for index in range(count):
        offset = start + index * stride
        end = offset + element_size
        if end > len(binary):
            raise ValueError("Accessor membaca melewati akhir chunk BIN")
        values = struct.unpack_from("<" + fmt * components, binary, offset)
        if accessor.get("normalized") and component_type != 5126:
            maximum = float((1 << (component_size * 8 - (1 if component_type in (5120, 5122) else 0))) - 1)
            values = tuple(max(-1.0, value / maximum) if component_type in (5120, 5122) else value / maximum for value in values)
        result.append(values[0] if components == 1 else tuple(float(v) for v in values))
    return result


def compute_vertex_normals(positions: Sequence[Vec3], indices: Sequence[int]) -> list[Vec3]:
    """Area-weighted smooth normals, shared by quantized position across UV seams."""

    accum: dict[tuple[int, int, int], list[float]] = {}
    for offset in range(0, len(indices), 3):
        ia, ib, ic = indices[offset:offset + 3]
        a, b, c = positions[ia], positions[ib], positions[ic]
        ab = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        ac = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
        cross = (
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0],
        )
        for vertex_index in (ia, ib, ic):
            point = positions[vertex_index]
            key = tuple(round(value * 1_000_000) for value in point)
            slot = accum.setdefault(key, [0.0, 0.0, 0.0])
            for axis in range(3):
                slot[axis] += cross[axis]
    normals: list[Vec3] = []
    for point in positions:
        key = tuple(round(value * 1_000_000) for value in point)
        x, y, z = accum.get(key, [0.0, 0.0, 0.0])
        length = math.sqrt(x * x + y * y + z * z)
        normals.append((x / length, y / length, z / length) if length > 1e-15 else (0.0, 0.0, 1.0))
    return normals


def cylindrical_uv(positions: Sequence[Vec3]) -> list[Vec2]:
    if not positions:
        return []
    min_y = min(point[1] for point in positions)
    max_y = max(point[1] for point in positions)
    height = max(max_y - min_y, 1e-9)
    return [
        ((math.atan2(point[0], point[2]) / (2.0 * math.pi) + 0.5) % 1.0, (max_y - point[1]) / height)
        for point in positions
    ]


def validate_glb(
    path: str | Path,
    *,
    strict_budget: bool = True,
    strict_size: bool = True,
) -> dict[str, Any]:
    """Validate geometry, material slots, UVs, scale metadata, and binary size."""

    source = Path(path)
    errors: list[str] = []
    warnings: list[str] = []
    document, binary = read_glb(source)
    material_names = [item.get("name", "") for item in document.get("materials", [])]
    for item in document.get("materials", []):
        if item.get("name") != "mat_fabric_primary":
            continue
        pbr = item.get("pbrMetallicRoughness", {})
        base_color = pbr.get("baseColorFactor", [1.0, 1.0, 1.0, 1.0])
        if len(base_color) < 3 or any(abs(value - 1.0) > 1e-6 for value in base_color[:3]):
            errors.append("mat_fabric_primary harus memiliki baseColorFactor putih")
    triangles = 0
    vertices = 0
    bounds_min = [math.inf, math.inf, math.inf]
    bounds_max = [-math.inf, -math.inf, -math.inf]
    primary_uv_min = [math.inf, math.inf]
    primary_uv_max = [-math.inf, -math.inf]
    primary_primitive_count = 0
    all_points: list[Vec3] = []
    hanger_points: list[Vec3] = []
    sole_points: list[Vec3] = []

    meshes = document.get("meshes", [])
    for node, world in iter_scene_nodes(document):
        if "mesh" not in node:
            continue
        mesh_index = node["mesh"]
        if not isinstance(mesh_index, int) or not 0 <= mesh_index < len(meshes):
            errors.append(f"Mesh index tidak valid: {mesh_index}")
            continue
        mesh = meshes[mesh_index]
        node_extras = node.get("extras") or {}
        is_hanger_node = (
            bool(node_extras.get("is_hanger"))
            or str(node.get("name", "")).startswith("hanger")
            or str(mesh.get("name", "")).startswith("hanger")
        )
        for primitive in mesh.get("primitives", []):
            if primitive.get("mode", TRIANGLES) != TRIANGLES:
                errors.append(f"{mesh.get('name', node.get('name', 'mesh'))}: mode bukan TRIANGLES")
                continue
            attributes = primitive.get("attributes", {})
            if "POSITION" not in attributes:
                errors.append(f"{mesh.get('name', 'mesh')}: POSITION tidak ada")
                continue
            material_index = primitive.get("material")
            material_name = ""
            if material_index is not None:
                if isinstance(material_index, int) and 0 <= material_index < len(material_names):
                    material_name = material_names[material_index]
                else:
                    errors.append(f"{mesh.get('name', 'mesh')}: material index tidak valid: {material_index}")
            positions = read_accessor(document, binary, attributes["POSITION"])
            indices = (
                read_accessor(document, binary, primitive["indices"])
                if "indices" in primitive else list(range(len(positions)))
            )
            if not indices or len(indices) % 3:
                errors.append(f"{mesh.get('name', 'mesh')}: jumlah index harus positif dan kelipatan tiga")
            if any(not isinstance(index, int) or not 0 <= index < len(positions) for index in indices):
                errors.append(f"{mesh.get('name', 'mesh')}: index vertex di luar rentang")
            triangles += len(indices) // 3
            vertices += len(positions)
            if "NORMAL" in attributes:
                normals = read_accessor(document, binary, attributes["NORMAL"])
                if len(normals) != len(positions):
                    errors.append(f"{mesh.get('name', 'mesh')}: jumlah NORMAL dan POSITION berbeda")
                if any(not all(math.isfinite(value) for value in normal) for normal in normals):
                    errors.append(f"{mesh.get('name', 'mesh')}: NORMAL mengandung NaN/Infinity")
            for position in positions:
                if not all(math.isfinite(value) for value in position):
                    errors.append(f"{mesh.get('name', 'mesh')}: POSITION mengandung NaN/Infinity")
                    break
                transformed = transform_point(world, position)
                all_points.append(transformed)
                if is_hanger_node:
                    hanger_points.append(transformed)
                if material_name == "mat_sole":
                    sole_points.append(transformed)
                for axis in range(3):
                    bounds_min[axis] = min(bounds_min[axis], transformed[axis])
                    bounds_max[axis] = max(bounds_max[axis], transformed[axis])
            if material_name == "mat_fabric_primary":
                primary_primitive_count += 1
                if "TEXCOORD_0" not in attributes:
                    errors.append(f"{mesh.get('name', 'mesh')}: mat_fabric_primary tidak memiliki TEXCOORD_0")
                else:
                    uvs = read_accessor(document, binary, attributes["TEXCOORD_0"])
                    if len(uvs) != len(positions):
                        errors.append(f"{mesh.get('name', 'mesh')}: jumlah UV dan POSITION berbeda")
                    for u, v in uvs:
                        if not math.isfinite(u) or not math.isfinite(v) or not (-1e-5 <= u <= 1.00001 and -1e-5 <= v <= 1.00001):
                            errors.append(f"{mesh.get('name', 'mesh')}: UV primary di luar [0..1] atau tidak finite")
                            break
                        primary_uv_min[0] = min(primary_uv_min[0], u)
                        primary_uv_min[1] = min(primary_uv_min[1], v)
                        primary_uv_max[0] = max(primary_uv_max[0], u)
                        primary_uv_max[1] = max(primary_uv_max[1], v)
                if "NORMAL" not in attributes:
                    errors.append(f"{mesh.get('name', 'mesh')}: mat_fabric_primary tidak memiliki NORMAL")

    root_extras: dict[str, Any] = {}
    scenes = document.get("scenes", [])
    if scenes:
        scene = scenes[document.get("scene", 0)]
        roots = scene.get("nodes", [])
        if roots:
            root_extras = document.get("nodes", [])[roots[0]].get("extras", {})
    category = str(root_extras.get("category", ""))
    is_mascot = category == "virty_mascot" or source.name == "virty_mascot.glb"
    required = {"mat_virty_white", "mat_virty_primary", "mat_virty_sky"} if is_mascot else {"mat_fabric_primary", "mat_hardware"}
    if category == "sepatu" or source.name == "05_sepatu.glb":
        required.update({"mat_sole", "mat_laces"})
    missing = sorted(required - set(material_names))
    if missing:
        errors.append("Material wajib tidak ada: " + ", ".join(missing))
    if not is_mascot and primary_primitive_count == 0:
        errors.append("Tidak ada primitive yang memakai mat_fabric_primary")
    if strict_budget and not 2000 <= triangles <= 10000:
        errors.append(f"Jumlah triangle {triangles} di luar 2.000–10.000")
    size = source.stat().st_size
    if strict_size and size >= 500 * 1024:
        errors.append(f"Ukuran {size} byte melebihi batas 500 KB")
    if not math.isfinite(bounds_min[0]):
        errors.append("Tidak ada posisi vertex yang dapat divalidasi")
        bounds = None
    else:
        bounds = {"min": bounds_min, "max": bounds_max}
        dimensions = [bounds_max[axis] - bounds_min[axis] for axis in range(3)]
        if not 0.05 <= dimensions[1] <= 2.5:
            errors.append(f"Tinggi model {dimensions[1]:.4f} m tidak masuk akal")
        pivot = root_extras.get("pivot")
        if pivot in {"hanger", "sole"}:
            pivot_points = (hanger_points if pivot == "hanger" else sole_points) or all_points
            pivot_min = [min(point[axis] for point in pivot_points) for axis in range(3)]
            pivot_max = [max(point[axis] for point in pivot_points) for axis in range(3)]
            center_x = (pivot_min[0] + pivot_max[0]) * 0.5
            center_z = (pivot_min[2] + pivot_max[2]) * 0.5
            if abs(center_x) > 1e-4 or abs(center_z) > 1e-4:
                errors.append(
                    f"Pivot {pivot}: pusat X/Z=({center_x:.6f}, {center_z:.6f}), bukan (0, 0)"
                )
            if pivot == "hanger" and (abs(pivot_max[1]) > 1e-4 or abs(bounds_max[1]) > 1e-4):
                peak_y = pivot_max[1] if abs(pivot_max[1]) > 1e-4 else bounds_max[1]
                errors.append(f"Pivot hanger: titik tertinggi Y={peak_y:.6f}, bukan 0")
            if pivot == "sole" and (abs(pivot_min[1]) > 1e-4 or abs(bounds_min[1]) > 1e-4):
                sole_y = pivot_min[1] if abs(pivot_min[1]) > 1e-4 else bounds_min[1]
                errors.append(f"Pivot sole: titik terbawah Y={sole_y:.6f}, bukan 0")

    report = {
        "file": str(source),
        "valid": not errors,
        "errors": errors,
        "warnings": warnings,
        "size_bytes": size,
        "triangles": triangles,
        "vertices": vertices,
        "materials": material_names,
        "bounds": bounds,
        "primary_uv": (
            {"min": primary_uv_min, "max": primary_uv_max}
            if math.isfinite(primary_uv_min[0]) else None
        ),
    }
    return report


def reports_to_json(reports: Iterable[dict[str, Any]]) -> str:
    return json.dumps(list(reports), indent=2, ensure_ascii=False)
