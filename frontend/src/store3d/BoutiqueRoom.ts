import * as THREE from "three";
import type { ResolvedTheme } from "@/lib/theme";
import { disposeObject } from "./dispose";
import { Cashier } from "./Cashier";

export const BOUTIQUE_DIMENSIONS = Object.freeze({ width: 14, depth: 11, height: 4.2 });
export const PANORAMA_WINDOW = Object.freeze({ width: 11, height: 3.6, z: -5.5 });

function canvasTexture(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D, width: number, height: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D tidak tersedia untuk material butik.");
  paint(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function createOakTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(512, 512, (context, width, height) => {
    context.fillStyle = "#CBB796";
    context.fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 64) {
      context.fillStyle = y % 128 === 0 ? "#D3C09F" : "#C6AF8C";
      context.fillRect(0, y + 1, width, 62);
      context.strokeStyle = "rgba(86, 65, 42, .2)";
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
      for (let line = 0; line < 9; line += 1) {
        const offset = y + 8 + line * 5;
        context.strokeStyle = `rgba(93, 68, 40, ${0.025 + (line % 3) * 0.012})`;
        context.beginPath();
        for (let x = 0; x <= width; x += 12) {
          const wave = Math.sin(x * 0.035 + line * 1.7 + y) * 1.8;
          if (x === 0) context.moveTo(x, offset + wave);
          else context.lineTo(x, offset + wave);
        }
        context.stroke();
      }
    }
  });
  texture.repeat.set(3.5, 5.5);
  return texture;
}

function createWeaveTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(128, 128, (context, width, height) => {
    context.fillStyle = "#D8D0BE";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgba(83, 76, 64, .12)";
    context.lineWidth = 1;
    for (let index = 0; index < width; index += 4) {
      context.beginPath();
      context.moveTo(index, 0);
      context.lineTo(index, height);
      context.stroke();
      context.beginPath();
      context.moveTo(0, index);
      context.lineTo(width, index);
      context.stroke();
    }
  });
  texture.repeat.set(5, 7);
  return texture;
}

export class BoutiqueRoom {
  readonly group = new THREE.Group();

  private readonly scene: THREE.Scene;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly spots: THREE.SpotLight[] = [];
  private readonly emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly collisionObjects: THREE.Object3D[] = [];
  private readonly cashier: Cashier;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = "boutique-room";
    scene.add(this.group);

    const oakTexture = createOakTexture();
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: "#E2D2B8",
      map: oakTexture,
      roughness: 0.58,
      metalness: 0.01,
    });
    const ivory = new THREE.MeshStandardMaterial({ color: "#F6F3EC", roughness: 0.91 });
    const ceilingMaterial = new THREE.MeshStandardMaterial({ color: "#FAF8F2", roughness: 0.96 });
    const iron = new THREE.MeshStandardMaterial({ color: "#242827", roughness: 0.48, metalness: 0.72 });
    const oak = new THREE.MeshStandardMaterial({ color: "#B99B70", roughness: 0.66, metalness: 0.01 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), floorMaterial);
    floor.name = "oak-floor";
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), ceilingMaterial);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 4.2;
    ceiling.receiveShadow = true;
    this.group.add(ceiling);

    const wallGeometry = new THREE.BoxGeometry(0.18, 4.2, 11);
    for (const x of [-7.02, 7.02]) {
      const wall = new THREE.Mesh(wallGeometry, ivory);
      wall.position.set(x, 2.1, 0);
      wall.receiveShadow = true;
      this.group.add(wall);
    }

    const entranceWall = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 0.16), ivory);
    entranceWall.position.set(0, 2.1, 5.56);
    entranceWall.receiveShadow = true;
    this.group.add(entranceWall);

    // The rear wall is built around an actual 11 x 3.6 m opening at Z = -5.5.
    for (const x of [-6.25, 6.25]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.2, 0.2), ivory);
      pier.position.set(x, 2.1, -5.5);
      pier.receiveShadow = true;
      this.group.add(pier);
    }
    const sillWall = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 0.2), ivory);
    sillWall.position.set(0, 0.15, -5.5);
    this.group.add(sillWall);
    const header = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 0.2), ivory);
    header.position.set(0, 4.05, -5.5);
    this.group.add(header);

    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: "#D9F0F2",
      roughness: 0.08,
      metalness: 0,
      transmission: 0.72,
      thickness: 0.025,
      ior: 1.45,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.6), glassMaterial);
    glass.name = "panorama-window-11x3.6";
    glass.position.set(0, 2.1, -5.51);
    this.group.add(glass);

    const horizontalFrame = new THREE.BoxGeometry(11.12, 0.055, 0.09);
    for (const y of [0.3, 3.9]) {
      const frame = new THREE.Mesh(horizontalFrame, iron);
      frame.position.set(0, y, -5.46);
      frame.castShadow = true;
      this.group.add(frame);
    }
    for (let index = 0; index <= 4; index += 1) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 3.65, 0.09), iron);
      frame.position.set(-5.5 + index * 2.75, 2.1, -5.46);
      frame.castShadow = true;
      this.group.add(frame);
    }

    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 4.1),
      new THREE.MeshStandardMaterial({
        color: "#DDD5C4",
        map: createWeaveTexture(),
        roughness: 1,
        metalness: 0,
      }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, 0.15);
    rug.receiveShadow = true;
    this.group.add(rug);

    this.addTrackLighting(iron);
    this.addCashierDesk(oak, iron);
    this.cashier = new Cashier(new THREE.Vector3(4.85, 0, 4.9));
    this.group.add(this.cashier.group);
    this.collisionObjects.push(this.cashier.group);
    this.addFittingRooms(oak, iron);
    this.addIndoorPlant(new THREE.Vector3(-6.25, 0, -4.65), oak);

    this.hemisphere = new THREE.HemisphereLight("#D8EEFF", "#8D775B", 1.35);
    this.scene.add(this.hemisphere);
    this.ambient = new THREE.AmbientLight("#FFF7E9", 0.25);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight("#FFE2AC", 3.1);
    this.sun.position.set(-4.5, 8.5, -9);
    this.sun.target.position.set(1.5, 0, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -10;
    this.sun.shadow.camera.right = 10;
    this.sun.shadow.camera.top = 10;
    this.sun.shadow.camera.bottom = -10;
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 32;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun, this.sun.target);

    for (const x of [-4.8, 0, 4.8]) {
      for (const z of [-2.4, 1.7]) {
        const spot = new THREE.SpotLight("#FFE5BC", 22, 8, 0.55, 0.78, 2);
        spot.position.set(x, 3.92, z);
        spot.target.position.set(x * 0.9, 0.7, z - 0.2);
        this.scene.add(spot, spot.target);
        this.spots.push(spot);
      }
    }

    this.setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }

  private addTrackLighting(iron: THREE.Material): void {
    const led = new THREE.MeshStandardMaterial({
      color: "#F4E9D4",
      emissive: "#FFE1A8",
      emissiveIntensity: 0.2,
      roughness: 0.45,
    });
    this.emissiveMaterials.push(led);

    for (const x of [-4.8, 0, 4.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 8.5), iron);
      rail.position.set(x, 4.08, 0);
      this.group.add(rail);
      for (const z of [-2.4, 1.7]) {
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.2, 16), iron);
        housing.position.set(x, 3.98, z);
        this.group.add(housing);
        const diffuser = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), led);
        diffuser.rotation.x = Math.PI / 2;
        diffuser.position.set(x, 3.87, z);
        this.group.add(diffuser);
      }
    }
  }

  private addCashierDesk(oak: THREE.Material, iron: THREE.Material): void {
    const desk = new THREE.Group();
    desk.name = "cashier-desk";
    desk.position.set(4.85, 0, 4.35);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.92, 0.72), oak);
    body.position.y = 0.46;
    body.castShadow = body.receiveShadow = true;
    desk.add(body);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.06, 0.84), iron);
    top.position.y = 0.95;
    top.castShadow = true;
    desk.add(top);
    this.group.add(desk);
    this.collisionObjects.push(desk);
  }

  private addFittingRooms(oak: THREE.Material, iron: THREE.Material): void {
    const fittingRooms = new THREE.Group();
    fittingRooms.name = "two-booth-fitting-room";
    fittingRooms.position.set(-3.9, 0, -4.55);

    const wallMaterial = new THREE.MeshStandardMaterial({ color: "#DDD5C9", roughness: 0.88 });
    const curtainMaterial = new THREE.MeshStandardMaterial({
      color: "#91A7BB",
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const cushionMaterial = new THREE.MeshStandardMaterial({ color: "#1D3557", roughness: 0.9 });

    // Each wall is a separate collider so both entrances remain open.
    const sideWallGeometry = new THREE.BoxGeometry(0.08, 2.35, 1.5);
    for (const x of [-1.4, 0, 1.4]) {
      const wall = new THREE.Mesh(sideWallGeometry, wallMaterial);
      wall.position.set(x, 1.175, 0);
      wall.castShadow = wall.receiveShadow = true;
      fittingRooms.add(wall);
      this.collisionObjects.push(wall);
    }

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.88, 2.35, 0.08), oak);
    backWall.position.set(0, 1.175, -0.75);
    backWall.castShadow = backWall.receiveShadow = true;
    fittingRooms.add(backWall);
    this.collisionObjects.push(backWall);

    const header = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.28, 0.1), oak);
    header.position.set(0, 2.21, 0.75);
    header.castShadow = true;
    fittingRooms.add(header);

    const labelCanvas = document.createElement("canvas");
    labelCanvas.width = 1024;
    labelCanvas.height = 192;
    const labelContext = labelCanvas.getContext("2d");
    if (!labelContext) throw new Error("Canvas 2D tidak tersedia untuk label fitting room.");
    labelContext.fillStyle = "#1D3557";
    labelContext.fillRect(0, 0, labelCanvas.width, labelCanvas.height);
    labelContext.fillStyle = "#FFFFFF";
    labelContext.font = "600 72px Poppins, sans-serif";
    labelContext.textAlign = "center";
    labelContext.textBaseline = "middle";
    labelContext.fillText("FITTING ROOM", 512, 96, 920);
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    labelTexture.colorSpace = THREE.SRGBColorSpace;
    labelTexture.anisotropy = 4;
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.24),
      new THREE.MeshBasicMaterial({ map: labelTexture }),
    );
    label.position.set(0, 2.21, 0.806);
    fittingRooms.add(label);

    const curtainGeometry = new THREE.PlaneGeometry(0.42, 1.82, 12, 16);
    const curtainPositions = curtainGeometry.attributes.position;
    for (let index = 0; index < curtainPositions.count; index += 1) {
      const x = curtainPositions.getX(index);
      const fold = ((x / 0.42) + 0.5) * Math.PI * 8;
      curtainPositions.setZ(index, Math.sin(fold) * 0.024);
    }
    curtainGeometry.computeVertexNormals();

    for (const side of [-1, 1]) {
      const boothCenter = side * 0.7;
      const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.28, 10), iron);
      curtainRod.rotation.z = Math.PI / 2;
      curtainRod.position.set(boothCenter, 2.045, 0.775);
      fittingRooms.add(curtainRod);

      const curtain = new THREE.Mesh(curtainGeometry, curtainMaterial);
      curtain.name = side < 0 ? "fitting-room-curtain-1" : "fitting-room-curtain-2";
      curtain.position.set(side * 1.14, 1.11, 0.775);
      curtain.castShadow = curtain.receiveShadow = true;
      fittingRooms.add(curtain);

      const bench = new THREE.Group();
      bench.name = side < 0 ? "fitting-room-bench-1" : "fitting-room-bench-2";
      bench.position.set(boothCenter, 0, -0.47);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.34), oak);
      seat.position.y = 0.43;
      seat.castShadow = seat.receiveShadow = true;
      bench.add(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.3), cushionMaterial);
      cushion.position.y = 0.495;
      cushion.castShadow = true;
      bench.add(cushion);
      for (const legX of [-0.27, 0.27]) {
        for (const legZ of [-0.11, 0.11]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.39, 0.055), iron);
          leg.position.set(legX, 0.195, legZ);
          leg.castShadow = true;
          bench.add(leg);
        }
      }
      fittingRooms.add(bench);
      this.collisionObjects.push(bench);
    }

    this.group.add(fittingRooms);
  }

  private addIndoorPlant(position: THREE.Vector3, potMaterial: THREE.Material): void {
    const plant = new THREE.Group();
    plant.position.copy(position);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.21, 0.48, 20), potMaterial);
    pot.position.y = 0.24;
    pot.castShadow = true;
    plant.add(pot);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: "#71604A", roughness: 1 });
    const leafMaterial = new THREE.MeshStandardMaterial({ color: "#536F55", roughness: 0.9 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.5, 10), trunkMaterial);
    trunk.position.y = 1.05;
    plant.add(trunk);
    for (let index = 0; index < 13; index += 1) {
      const angle = index * 2.4;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 8), leafMaterial);
      leaf.scale.set(0.65, 0.18, 1.35);
      leaf.rotation.y = angle;
      leaf.rotation.z = 0.35;
      leaf.position.set(Math.cos(angle) * 0.28, 1.25 + (index % 5) * 0.16, Math.sin(angle) * 0.28);
      leaf.castShadow = true;
      plant.add(leaf);
    }
    this.group.add(plant);
  }

  getCollisionBoxes(): THREE.Box3[] {
    this.group.updateMatrixWorld(true);
    return this.collisionObjects.map((object) => new THREE.Box3().setFromObject(object));
  }

  update(playerPosition: THREE.Vector3, delta: number): void {
    this.cashier.update(playerPosition, delta);
  }

  setTheme(theme: ResolvedTheme): void {
    const night = theme === "dark";
    this.sun.color.set(night ? "#A9C7EA" : "#FFE2AC");
    this.sun.intensity = night ? 0.22 : 3.1;
    this.sun.position.set(night ? 5 : -4.5, night ? 10 : 8.5, -9);
    this.hemisphere.color.set(night ? "#334B6B" : "#D8EEFF");
    this.hemisphere.groundColor.set(night ? "#1C2838" : "#8D775B");
    this.hemisphere.intensity = night ? 1.05 : 1.35;
    this.ambient.intensity = night ? 0.52 : 0.25;
    this.spots.forEach((spot, index) => {
      const x = [-4.8, 0, 4.8][Math.floor(index / 2)];
      const z = [-2.4, 1.7][index % 2];
      spot.position.set(x, 3.92, z);
      if (night) {
        spot.target.position.set(x * 1.12, 1.05, z + (z < 0 ? -0.35 : 0.35));
      } else {
        spot.target.position.set(x * 0.9, 0.7, z - 0.2);
      }
      spot.color.set(night ? "#FFF1DC" : "#FFE5BC");
      spot.intensity = night ? 190 : 22;
      spot.distance = night ? 11 : 8;
      spot.angle = night ? 0.86 : 0.55;
      spot.penumbra = night ? 0.75 : 0.78;
      spot.target.updateMatrixWorld();
    });
    this.emissiveMaterials.forEach((material) => {
      material.emissiveIntensity = night ? 2.6 : 0.2;
    });
  }

  dispose(): void {
    this.cashier.dispose();
    disposeObject(this.group);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.mapPass?.dispose();
    this.sun.removeFromParent();
    this.sun.target.removeFromParent();
    this.hemisphere.removeFromParent();
    this.ambient.removeFromParent();
    this.spots.forEach((spot) => {
      spot.removeFromParent();
      spot.target.removeFromParent();
      spot.dispose();
    });
    this.sun.dispose();
    this.hemisphere.dispose();
    this.ambient.dispose();
    this.spots.length = 0;
    this.emissiveMaterials.length = 0;
    this.collisionObjects.length = 0;
  }
}
