import * as THREE from "three";
import type { ResolvedTheme } from "@/lib/theme";
import { disposeObject } from "./dispose";
import { PANORAMA_WINDOW } from "./BoutiqueRoom";

const LAKE_LEVEL = -1.05;
/** Satu ulangan tekstur fasad = 4 m. */
const FACADE_TILE = 4;

export type WindowScenery = "alam" | "kota";

function makeFacadeTextures(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const size = 64;
  const paint = (lit: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D tidak tersedia untuk fasad gedung.");
    context.fillStyle = lit ? "#000000" : "#B9C2CC";
    context.fillRect(0, 0, size, size);
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        const on = (row * 7 + column * 3) % 5 < 3;
        if (lit) context.fillStyle = on ? "#FFD48A" : "#000000";
        else context.fillStyle = (row + column) % 3 === 0 ? "#6C8FAE" : "#56778F";
        context.fillRect(column * 16 + 3, row * 16 + 4, 10, 9);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return { map: paint(false), emissive: paint(true) };
}

/** Kotak gedung dengan UV dalam meter agar jendela tidak melar. */
function buildingGeometry(width: number, height: number, depth: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  // Urutan sisi BoxGeometry: +x, -x, +y, -y, +z, -z (masing-masing 4 vertex).
  const spans: Array<[number, number]> = [
    [depth, height],
    [depth, height],
    [width, depth],
    [width, depth],
    [width, height],
    [width, height],
  ];
  spans.forEach(([u, v], face) => {
    for (let vertex = 0; vertex < 4; vertex += 1) {
      const index = face * 4 + vertex;
      uv.setXY(index, (uv.getX(index) * u) / FACADE_TILE, (uv.getY(index) * v) / FACADE_TILE);
    }
  });
  uv.needsUpdate = true;
  return geometry;
}

function makeWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D tidak tersedia untuk permukaan danau.");
  context.fillStyle = "#808080";
  context.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 9) {
    context.strokeStyle = y % 18 === 4 ? "#9A9A9A" : "#707070";
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 0; x <= 128; x += 4) {
      const wave = Math.sin(x * 0.17 + y) * 1.5;
      if (x === 0) context.moveTo(x, y + wave);
      else context.lineTo(x, y + wave);
    }
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 16);
  texture.anisotropy = 4;
  return texture;
}

export class ScenicWindowView {
  readonly group = new THREE.Group();

  private readonly scene: THREE.Scene;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly lakeMaterial: THREE.MeshPhysicalMaterial;
  private readonly waterTexture: THREE.CanvasTexture;
  private readonly mountainMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly mountainGroup = new THREE.Group();
  private readonly cityGroup = new THREE.Group();
  private readonly cityMaterial: THREE.MeshStandardMaterial;
  private readonly cloudGroups: THREE.Group[] = [];
  private readonly stars: THREE.Points;
  private readonly starMaterial: THREE.PointsMaterial;
  private readonly sun: THREE.Mesh;
  private readonly sunMaterial: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = "scenic-window-view";
    scene.add(this.group);
    scene.fog = new THREE.Fog("#CFE4E8", 32, 175);

    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color("#79B9E7") },
        bottomColor: { value: new THREE.Color("#F6DDB6") },
        sunColor: { value: new THREE.Color("#FFF0C9") },
        sunPosition: { value: new THREE.Vector2(0.72, 0.69) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 sunColor;
        uniform vec2 sunPosition;
        varying vec2 vUv;
        void main() {
          float horizon = smoothstep(0.05, 0.92, vUv.y);
          vec3 sky = mix(bottomColor, topColor, horizon);
          float sunHalo = smoothstep(0.16, 0.0, distance(vUv, sunPosition));
          sky = mix(sky, sunColor, sunHalo * 0.34);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
      depthWrite: false,
      fog: false,
    });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(250, 140), this.skyMaterial);
    sky.position.set(0, 43, -155);
    sky.renderOrder = -10;
    this.group.add(sky);

    this.sunMaterial = new THREE.MeshBasicMaterial({ color: "#FFF0C4", fog: false });
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), this.sunMaterial);
    this.sun.position.set(39, 32, -142);
    this.group.add(this.sun);

    this.group.add(this.mountainGroup);
    this.createMountains();
    const facade = makeFacadeTextures();
    this.cityMaterial = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      map: facade.map,
      emissive: "#FFFFFF",
      emissiveMap: facade.emissive,
      emissiveIntensity: 0,
      roughness: 0.7,
      metalness: 0.15,
    });
    this.createCity();
    this.createTerrace();
    this.createTrees();
    this.createClouds();

    this.waterTexture = makeWaterTexture();
    this.lakeMaterial = new THREE.MeshPhysicalMaterial({
      color: "#6FABB9",
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.76,
      clearcoatRoughness: 0.16,
      bumpMap: this.waterTexture,
      bumpScale: 0.065,
      transparent: true,
      opacity: 0.96,
    });
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(150, 105, 48, 32), this.lakeMaterial);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(0, LAKE_LEVEL, -58);
    lake.receiveShadow = true;
    this.group.add(lake);

    const starGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(180 * 3);
    for (let index = 0; index < 180; index += 1) {
      const angle = index * 12.9898;
      positions[index * 3] = Math.sin(angle) * 105;
      positions[index * 3 + 1] = 10 + ((index * 37) % 62);
      positions[index * 3 + 2] = -125 - ((index * 19) % 20);
    }
    starGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: "#E6F1FF",
      size: 0.28,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeometry, this.starMaterial);
    this.group.add(this.stars);

    this.setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }

  private createMountains(): void {
    const layers = [
      { z: -62, base: -1.1, height: 14, color: "#647F78", width: 130, depth: 34, phase: 0.4 },
      { z: -91, base: -0.8, height: 25, color: "#829B9A", width: 170, depth: 42, phase: 1.9 },
      { z: -125, base: -0.4, height: 36, color: "#AABAB9", width: 210, depth: 48, phase: 3.4 },
    ];
    for (const layer of layers) {
      const geometry = new THREE.PlaneGeometry(layer.width, layer.depth, 72, 16);
      geometry.rotateX(-Math.PI / 2);
      const positions = geometry.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(positions.count * 3);
      const lowColor = new THREE.Color(layer.color);
      const highColor = lowColor.clone().lerp(new THREE.Color("#D6DDD8"), 0.38);
      const snowColor = new THREE.Color("#E7ECE8");

      for (let index = 0; index < positions.count; index += 1) {
        const x = positions.getX(index);
        const z = positions.getZ(index);
        const ridge =
          Math.abs(Math.sin(x * 0.075 + layer.phase)) * 0.52 +
          Math.abs(Math.sin(x * 0.16 + layer.phase * 1.7)) * 0.3 +
          Math.abs(Math.sin(x * 0.31 - layer.phase)) * 0.18;
        const crossSection = Math.max(0, 1 - Math.abs(z / (layer.depth * 0.5)));
        const envelope = crossSection ** 1.45;
        const detail = Math.sin(x * 0.43 + z * 0.37) * Math.cos(z * 0.29) * 0.38;
        const height = layer.base + (0.18 + ridge * 0.82) * layer.height * envelope + detail * envelope;
        positions.setY(index, height);

        const altitude = THREE.MathUtils.clamp((height - layer.base) / layer.height, 0, 1);
        const color = lowColor.clone().lerp(highColor, altitude * 0.72);
        if (layer.height > 20) {
          color.lerp(snowColor, THREE.MathUtils.smoothstep(altitude, 0.76, 0.94) * 0.82);
        }
        color.multiplyScalar(0.95 + Math.sin(x * 0.63 + z * 0.41) * 0.045);
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
      }
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.computeVertexNormals();

      const material = new THREE.MeshStandardMaterial({
        color: "#FFFFFF",
        vertexColors: true,
        roughness: 1,
        metalness: 0,
      });
      material.userData.dayColor = "#FFFFFF";
      this.mountainMaterials.push(material);
      const mountain = new THREE.Mesh(geometry, material);
      mountain.position.z = layer.z;
      mountain.receiveShadow = true;
      this.mountainGroup.add(mountain);
    }
  }

  /** Siluet kota untuk toko yang memilih pemandangan urban. */
  private createCity(): void {
    this.cityGroup.name = "city-skyline";
    this.cityGroup.visible = false;
    const rows = [
      { z: -58, count: 15, minHeight: 9, maxHeight: 22, spread: 120 },
      { z: -82, count: 17, minHeight: 16, maxHeight: 38, spread: 150 },
      { z: -108, count: 19, minHeight: 22, maxHeight: 52, spread: 190 },
    ];
    rows.forEach((row, rowIndex) => {
      for (let index = 0; index < row.count; index += 1) {
        const seed = Math.abs(Math.sin((index + 1) * 12.9898 + rowIndex * 78.233));
        const width = 6 + Math.round(seed * 5);
        const depth = 6 + Math.round((1 - seed) * 4);
        const height = row.minHeight + seed * (row.maxHeight - row.minHeight);
        const building = new THREE.Mesh(buildingGeometry(width, height, depth), this.cityMaterial);
        const x = -row.spread / 2 + (index + 0.5) * (row.spread / row.count) + (seed - 0.5) * 3;
        building.position.set(x, LAKE_LEVEL + height / 2, row.z - seed * 6);
        building.receiveShadow = true;
        this.cityGroup.add(building);
      }
    });
    this.group.add(this.cityGroup);
  }

  /** Ganti pemandangan jendela antara pegunungan dan kota. */
  setScenery(scenery: WindowScenery): void {
    const city = scenery === "kota";
    this.cityGroup.visible = city;
    this.mountainGroup.visible = !city;
  }

  private createTerrace(): void {
    const terraceZ = PANORAMA_WINDOW.z - 1.75;
    const railZ = PANORAMA_WINDOW.z - 3.42;
    const decorationZ = PANORAMA_WINDOW.z - 1.3;
    const stone = new THREE.MeshStandardMaterial({ color: "#C7C1B5", roughness: 0.92 });
    const iron = new THREE.MeshStandardMaterial({ color: "#3F4847", metalness: 0.55, roughness: 0.52 });
    const glass = new THREE.MeshStandardMaterial({
      color: "#D7EEF0",
      transparent: true,
      opacity: 0.22,
      roughness: 0.12,
      depthWrite: false,
    });
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(15, 0.18, 3.5), stone);
    terrace.position.set(0, -0.12, terraceZ);
    terrace.receiveShadow = true;
    this.group.add(terrace);
    const rail = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 0.85), glass);
    rail.position.set(0, 0.48, railZ);
    this.group.add(rail);
    const handrail = new THREE.Mesh(new THREE.BoxGeometry(13.7, 0.045, 0.055), iron);
    handrail.position.set(0, 0.92, railZ);
    this.group.add(handrail);
    for (const x of [-6.75, -3.375, 0, 3.375, 6.75]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.95, 0.055), iron);
      post.position.set(x, 0.45, railZ);
      this.group.add(post);
    }

    const potMaterial = new THREE.MeshStandardMaterial({ color: "#8D8271", roughness: 0.9 });
    const soilMaterial = new THREE.MeshStandardMaterial({ color: "#3B3026", roughness: 1 });
    const leafMaterials = ["#42694B", "#587D55", "#6B8D62"].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
    );
    const potProfile = [
      new THREE.Vector2(0.24, -0.29),
      new THREE.Vector2(0.29, -0.24),
      new THREE.Vector2(0.35, 0.25),
      new THREE.Vector2(0.34, 0.29),
    ];
    for (const x of [-5.6, 5.6]) {
      const pot = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 24), potMaterial);
      pot.position.set(x, 0.2, decorationZ);
      pot.castShadow = pot.receiveShadow = true;
      this.group.add(pot);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.027, 8, 24), potMaterial);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, 0.49, decorationZ);
      this.group.add(rim);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.025, 24), soilMaterial);
      soil.position.set(x, 0.475, decorationZ);
      this.group.add(soil);

      for (let index = 0; index < 12; index += 1) {
        const angle = index * 2.4;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.48, 8), leafMaterials[0]);
        stem.position.set(x + Math.cos(angle) * 0.07, 0.72, decorationZ + Math.sin(angle) * 0.07);
        stem.rotation.z = Math.cos(angle) * 0.28;
        stem.rotation.x = Math.sin(angle) * 0.28;
        this.group.add(stem);

        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), leafMaterials[index % 3]);
        leaf.position.set(
          x + Math.cos(angle) * 0.23,
          0.83 + (index % 4) * 0.09,
          decorationZ + Math.sin(angle) * 0.23,
        );
        leaf.scale.set(0.09, 0.025, 0.34);
        leaf.rotation.y = -angle + Math.PI / 2;
        leaf.rotation.z = 0.28 + (index % 3) * 0.12;
        leaf.castShadow = true;
        this.group.add(leaf);
      }
    }
  }

  private createTrees(): void {
    const treeCount = 33;
    const clustersPerTree = 4;
    const trunkGeometry = new THREE.CylinderGeometry(0.11, 0.2, 2.2, 12);
    const crownGeometry = new THREE.SphereGeometry(1, 16, 12);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: "#665442", roughness: 1 });
    const crownColors = ["#365F46", "#4C7452", "#628563"].map((color) => new THREE.Color(color));
    const crownMaterial = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.96 });
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treeCount);
    const crowns = new THREE.InstancedMesh(
      crownGeometry,
      crownMaterial,
      treeCount * clustersPerTree,
    );
    const transform = new THREE.Object3D();

    const shore = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.3, 17),
      new THREE.MeshStandardMaterial({ color: "#66705A", roughness: 1 }),
    );
    shore.position.set(0, LAKE_LEVEL - 0.18, -24);
    shore.receiveShadow = true;
    this.group.add(shore);
    const shoreline = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.08, 2.2),
      new THREE.MeshStandardMaterial({ color: "#B5AA87", roughness: 1 }),
    );
    shoreline.position.set(0, LAKE_LEVEL - 0.035, -15.8);
    this.group.add(shoreline);

    for (let index = 0; index < treeCount; index += 1) {
      const x = -47 + index * 3.05 + Math.sin(index * 2.1) * 0.65;
      const z = -18.2 - (index % 5) * 2.35;
      const scale = 0.72 + (index % 6) * 0.1;
      transform.position.set(x, LAKE_LEVEL + 1.1 * scale, z);
      transform.rotation.set(0, index * 0.7, 0);
      transform.scale.set(scale, scale, scale);
      transform.updateMatrix();
      trunks.setMatrixAt(index, transform.matrix);

      for (let cluster = 0; cluster < clustersPerTree; cluster += 1) {
        const angle = cluster * Math.PI * 0.5 + index * 0.83;
        const radius = cluster === 0 ? 0 : 0.54 * scale;
        const crownScale = scale * (cluster === 0 ? 1.02 : 0.78 + (index % 3) * 0.05);
        transform.position.set(
          x + Math.cos(angle) * radius,
          LAKE_LEVEL + (cluster === 0 ? 2.95 : 2.5) * scale,
          z + Math.sin(angle) * radius,
        );
        transform.rotation.set(index * 0.07, angle, cluster * 0.08);
        transform.scale.set(crownScale, crownScale * 0.84, crownScale * 0.94);
        transform.updateMatrix();
        const crownIndex = index * clustersPerTree + cluster;
        crowns.setMatrixAt(crownIndex, transform.matrix);
        crowns.setColorAt(crownIndex, crownColors[(index + cluster) % crownColors.length]);
      }
    }

    trunks.instanceMatrix.needsUpdate = true;
    trunks.castShadow = trunks.receiveShadow = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    crowns.castShadow = crowns.receiveShadow = true;
    this.group.add(trunks, crowns);
  }

  private createClouds(): void {
    const material = new THREE.MeshBasicMaterial({
      color: "#FFFFFF",
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      fog: false,
    });
    const geometry = new THREE.SphereGeometry(1, 12, 8);
    for (let index = 0; index < 5; index += 1) {
      const cloud = new THREE.Group();
      cloud.position.set(-52 + index * 26, 22 + (index % 3) * 7, -110 - index * 4);
      for (let part = 0; part < 4; part += 1) {
        const puff = new THREE.Mesh(geometry, material);
        puff.position.set(part * 2.1, Math.sin(part) * 0.7, 0);
        puff.scale.set(2.6, 0.8 + (part % 2) * 0.35, 0.75);
        cloud.add(puff);
      }
      cloud.userData.originX = cloud.position.x;
      this.cloudGroups.push(cloud);
      this.group.add(cloud);
    }
  }

  setTheme(theme: ResolvedTheme): void {
    const night = theme === "dark";
    this.cityMaterial.emissiveIntensity = night ? 1.3 : 0;
    this.cityMaterial.color.set(night ? "#56657A" : "#FFFFFF");
    const uniforms = this.skyMaterial.uniforms;
    uniforms.topColor.value.set(night ? "#071426" : "#79B9E7");
    uniforms.bottomColor.value.set(night ? "#1D3557" : "#F6DDB6");
    uniforms.sunColor.value.set(night ? "#AFC8E5" : "#FFF0C9");
    this.sunMaterial.color.set(night ? "#DCE9F4" : "#FFF0C4");
    this.sun.scale.setScalar(night ? 0.68 : 1);
    this.starMaterial.opacity = night ? 0.8 : 0;
    this.lakeMaterial.color.set(night ? "#18364D" : "#6FABB9");
    this.lakeMaterial.clearcoat = night ? 0.42 : 0.76;
    this.mountainMaterials.forEach((material, index) => {
      material.color.set(night ? ["#53687A", "#607388", "#6D7F91"][index] : material.userData.dayColor);
    });
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(night ? "#14283A" : "#CFE4E8");
    }
  }

  update(elapsed: number, reducedMotion: boolean): void {
    if (reducedMotion) return;
    this.waterTexture.offset.x = elapsed * 0.0025;
    this.waterTexture.offset.y = elapsed * 0.001;
    this.cloudGroups.forEach((cloud, index) => {
      cloud.position.x = cloud.userData.originX + Math.sin(elapsed * 0.018 + index) * 7;
    });
  }

  dispose(): void {
    disposeObject(this.group);
    this.scene.fog = null;
  }
}
