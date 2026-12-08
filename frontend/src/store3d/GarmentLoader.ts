import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  CATEGORY_BY_ID,
  DEFAULT_APPEARANCE,
  type GarmentAppearance,
  type GarmentCategoryId,
} from "./catalog";
import { disposeObject } from "./dispose";

export interface GarmentFit {
  maxWidth: number;
  maxHeight: number;
  maxDepth: number;
  allowUpscale?: boolean;
}

export interface GarmentInstance {
  readonly object: THREE.Group;
  readonly category: GarmentCategoryId;
  readonly dispose: () => void;
}

function createWovenNormalTexture(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = Math.cos((x / size) * Math.PI * 16) * 0.32 + Math.sin((y / size) * Math.PI * 32) * 0.06;
      const dy = Math.cos((y / size) * Math.PI * 16) * 0.32 + Math.sin((x / size) * Math.PI * 32) * 0.06;
      const normal = new THREE.Vector3(-dx, -dy, 1).normalize();
      const offset = (y * size + x) * 4;
      data[offset] = (normal.x * 0.5 + 0.5) * 255;
      data[offset + 1] = (normal.y * 0.5 + 0.5) * 255;
      data[offset + 2] = normal.z * 255;
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createWovenRoughnessTexture(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const weave = ((x % 8 < 4 ? 1 : 0) + (y % 8 < 4 ? 1 : 0)) * 8;
      const value = 204 + weave + Math.round(Math.sin(x * 0.4 + y * 0.3) * 5);
      const offset = (y * size + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function asFabricMaterial(
  source: THREE.Material,
  color: string,
  wovenNormal: THREE.Texture,
  wovenRoughness: THREE.Texture,
  pattern: THREE.Texture | null,
): THREE.MeshPhysicalMaterial {
  const standard = source as THREE.MeshStandardMaterial;
  const material = new THREE.MeshPhysicalMaterial({
    name: source.name,
    color: pattern ? "#FFFFFF" : color,
    map: pattern ?? standard.map ?? null,
    normalMap: wovenNormal,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: wovenRoughness,
    roughness: 0.85,
    metalness: 0.02,
    sheen: 0.45,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color("#FFFFFF"), 0.28),
    sheenRoughness: 0.65,
    side: source.side,
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
    vertexColors: source.vertexColors,
    aoMap: standard.aoMap ?? null,
    aoMapIntensity: standard.aoMapIntensity ?? 1,
  });
  material.userData.virtualyFabric = true;
  return material;
}

export class GarmentLoader {
  private readonly gltfLoader = new GLTFLoader();
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly cache = new Map<GarmentCategoryId, Promise<GLTF>>();
  private readonly instances = new Set<GarmentInstance>();
  private readonly wovenNormal = createWovenNormalTexture();
  private readonly wovenRoughness = createWovenRoughnessTexture();
  private disposed = false;

  async preload(categories: readonly GarmentCategoryId[] = Object.keys(CATEGORY_BY_ID) as GarmentCategoryId[]): Promise<void> {
    await Promise.all(categories.map((category) => this.loadTemplate(category)));
  }

  loadTemplate(category: GarmentCategoryId): Promise<GLTF> {
    if (this.disposed) return Promise.reject(new Error("GarmentLoader sudah dibersihkan."));
    const cached = this.cache.get(category);
    if (cached) return cached;

    const definition = CATEGORY_BY_ID[category];
    const request = this.gltfLoader
      .loadAsync(`/models/templates/${definition.file}`)
      .then((gltf) => {
        let hasFabric = false;
        gltf.scene.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          if (materials.some((material) => material.name === "mat_fabric_primary")) hasFabric = true;
        });
        if (!hasFabric) {
          throw new Error(`${definition.file} tidak memiliki material wajib mat_fabric_primary.`);
        }
        gltf.scene.name = `template-${category}`;
        return gltf;
      })
      .catch((error: unknown) => {
        this.cache.delete(category);
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Aset ${definition.file} belum dapat dimuat. Pastikan generator GLB sudah dijalankan dan file tersedia di public/models/templates/. Detail: ${reason}`,
        );
      });
    this.cache.set(category, request);
    return request;
  }

  async create(
    category: GarmentCategoryId,
    appearance: GarmentAppearance = DEFAULT_APPEARANCE,
    fit?: GarmentFit,
  ): Promise<GarmentInstance> {
    if (this.disposed) throw new Error("GarmentLoader sudah dibersihkan.");
    const template = await this.loadTemplate(category);
    if (this.disposed) throw new Error("Pemuatan dibatalkan karena loader sudah dibersihkan.");

    const object = cloneSkeleton(template.scene) as THREE.Group;
    object.name = `garment-${category}-${crypto.randomUUID?.() ?? Date.now()}`;
    const ownedMaterials = new Set<THREE.Material>();
    const ownedTextures = new Set<THREE.Texture>();
    let pattern: THREE.Texture | null = null;

    if (appearance.textureMode !== "plain" && appearance.patternTexture) {
      pattern = await this.textureLoader.loadAsync(appearance.patternTexture);
      pattern.colorSpace = THREE.SRGBColorSpace;
      pattern.wrapS = pattern.wrapT = appearance.textureMode === "front"
        ? THREE.ClampToEdgeWrapping
        : THREE.MirroredRepeatWrapping;
      const repeat = appearance.textureMode === "front"
        ? 1
        : THREE.MathUtils.clamp(appearance.patternRepeat ?? 2, 0.5, 8);
      pattern.repeat.set(repeat, repeat);
      pattern.anisotropy = 4;
      ownedTextures.add(pattern);
    }

    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material];
      const clonedMaterials = sourceMaterials.map((source) => {
        let clone: THREE.Material;
        if (source.name === "mat_fabric_primary") {
          clone = asFabricMaterial(source, appearance.primaryColor, this.wovenNormal, this.wovenRoughness, pattern);
        } else if (source.name === "mat_fabric_secondary") {
          clone = asFabricMaterial(source, appearance.secondaryColor, this.wovenNormal, this.wovenRoughness, null);
        } else {
          clone = source.clone();
        }
        ownedMaterials.add(clone);
        return clone;
      });
      child.material = Array.isArray(child.material) ? clonedMaterials : clonedMaterials[0];
    });

    if (fit) {
      const bounds = new THREE.Box3().setFromObject(object);
      const size = bounds.getSize(new THREE.Vector3());
      const factors = [
        fit.maxWidth / Math.max(size.x, 0.0001),
        fit.maxHeight / Math.max(size.y, 0.0001),
        fit.maxDepth / Math.max(size.z, 0.0001),
      ];
      if (!fit.allowUpscale) factors.push(1);
      const scale = Math.max(0.001, Math.min(...factors));
      object.scale.setScalar(scale);
    }

    let instanceDisposed = false;
    const instance: GarmentInstance = {
      object,
      category,
      dispose: () => {
        if (instanceDisposed) return;
        instanceDisposed = true;
        object.removeFromParent();
        object.clear();
        ownedTextures.forEach((texture) => texture.dispose());
        ownedMaterials.forEach((material) => material.dispose());
        ownedTextures.clear();
        ownedMaterials.clear();
        this.instances.delete(instance);
      },
    };
    this.instances.add(instance);
    return instance;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    [...this.instances].forEach((instance) => instance.dispose());
    for (const request of this.cache.values()) {
      void request.then((gltf) => disposeObject(gltf.scene)).catch(() => undefined);
    }
    this.cache.clear();
    this.wovenNormal.dispose();
    this.wovenRoughness.dispose();
  }
}
