import * as THREE from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import letters from './wordmark-outlines.json'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js'
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js'
import {
  dressGeometry,
  hangerGeometry,
  hatBox,
  hydrangeaVase,
  mannequin,
  bellPendant,
  maleMannequin,
  pantsGeometry,
  perfume,
  plant,
  pumpGeometry,
  shoes,
  topGeometry,
  type PropKit,
} from './props'
import {
  createContactShadowTexture,
  createDamaskTextures,
  createDotTexture,
  createEdgeShadowTexture,
  createPileTexture,
  createRugTexture,
  createGrainTexture,
  createWeaveTexture,
  createWindowViewTexture,
} from './textures'

/** Virtualy palette, shared by the UI and the 3D boutique. */
export const palette = {
  primary: '#4169E1',
  ice: '#CFEFF2',
  sky: '#8FCDF3',
  cornflower: '#6FA8E8',
  navy: '#1D3557',
  white: '#FFFFFF',
  canvas: '#F8FCFD',
  sand: '#E6DCCB',
} as const

export type ThemeMode = 'light' | 'dark'

type SceneOptions = {
  theme?: ThemeMode
  reducedMotion: boolean
  onError?: () => void
  onReady?: () => void
}

const ROOM = { halfWidth: 8, height: 4.6, back: -4, front: 9 }
const WALL_TILE = 0.78

/** Plane whose UVs are measured in world units, so wallpaper keeps the same scale on every surface. */
function worldPlane(w: number, h: number, x0 = 0, y0 = 0, tile = WALL_TILE) {
  const geo = new THREE.PlaneGeometry(w, h)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x0 + uv.getX(i) * w) / tile, (y0 + uv.getY(i) * h) / tile)
  }
  return geo
}

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Draped curtain: a plane folded with layered sine pleats. */
function curtainGeometry(w: number, h: number) {
  const geo = new THREE.PlaneGeometry(w, h, 40, 4)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const u = x / w + 0.5
    // pleats loosen slightly toward the floor
    const loosen = 1 + (0.5 - y / h) * 0.35
    pos.setZ(i, (Math.sin(u * Math.PI * 2 * 5) * 0.045 + Math.sin(u * Math.PI * 2 * 11) * 0.012) * loosen)
    uv.setXY(i, (u * w * 1.25) / WALL_TILE, (uv.getY(i) * h) / WALL_TILE)
  }
  geo.computeVertexNormals()
  return geo
}

/** Picture-frame moulding: four thin bars around a rectangle, as one geometry. */
function mouldingFrame(x0: number, y0: number, x1: number, y1: number, z: number, t = 0.035) {
  const w = x1 - x0
  const h = y1 - y0
  const parts = [
    new THREE.BoxGeometry(w, t, 0.022).translate(x0 + w / 2, y0, z),
    new THREE.BoxGeometry(w, t, 0.022).translate(x0 + w / 2, y1, z),
    new THREE.BoxGeometry(t, h, 0.022).translate(x0, y0 + h / 2, z),
    new THREE.BoxGeometry(t, h, 0.022).translate(x1, y0 + h / 2, z),
  ]
  return parts
}

/** Light-emitting color above 1.0, so the bloom pass picks it up. */
const hdr = (hex: string, intensity: number) => new THREE.Color(hex).multiplyScalar(intensity)

export function createBoutiqueScene(container: HTMLElement, { reducedMotion, onReady, onError, theme = 'light' }: SceneOptions) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  // Neutral tone mapping keeps the brand blues close to their hex values.
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.96
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Each shadow-casting light manages its own autoUpdate=false cache, so spot shadows
  // render once and theme transitions only update the moving sun/moon directional light.
  renderer.shadowMap.autoUpdate = true
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(palette.ice)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envTarget = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 128 })
  scene.environment = envTarget.texture
  scene.environmentIntensity = 0.4
  room.dispose()
  pmrem.dispose()

  // ---------- textures ----------
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
  const wallTex = createDamaskTextures({ base: palette.sky, light: palette.ice, shade: palette.cornflower }, anisotropy)
  // Generate only the active mode's window texture on startup; build the opposite lazily on a theme change.
  let windowTex: THREE.CanvasTexture | null = theme === 'light' ? createWindowViewTexture('day') : null
  let windowNightTex: THREE.CanvasTexture | null = theme === 'dark' ? createWindowViewTexture('night') : null
  const blobTex = createContactShadowTexture()
  const edgeTex = createEdgeShadowTexture()
  const dotTex = createDotTexture()
  const rugTex = createRugTexture()
  rugTex.anisotropy = anisotropy
  const weaveTex = createWeaveTexture()
  weaveTex.repeat.set(28, 28)
  const grainTex = createGrainTexture()
  grainTex.repeat.set(5, 5)
  const pileTex = createPileTexture()
  pileTex.repeat.set(26, 20)
  const rugPile = pileTex.clone()
  rugPile.repeat.set(14, 10)
  const textures: THREE.Texture[] = [
    wallTex.map,
    wallTex.bumpMap,
    blobTex,
    edgeTex,
    dotTex,
    rugTex,
    pileTex,
    rugPile,
    weaveTex,
    grainTex,
  ]
  if (windowTex) textures.push(windowTex)
  if (windowNightTex) textures.push(windowNightTex)

  // ---------- materials ----------
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 1.1,
    color: '#E4EEF3',
    roughness: 0.92,
  })
  const curtainMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.8,
    color: '#EAF8FB',
    roughness: 0.85,
    side: THREE.DoubleSide,
  })
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.8,
    color: '#DCE8EF',
    roughness: 0.95,
  })
  const floorMat = new THREE.MeshStandardMaterial({ color: '#D3D1C7', roughness: 0.97, bumpMap: pileTex, bumpScale: 0.6 })
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1, bumpMap: rugPile, bumpScale: 0.9 })
  const rugEdgeMat = new THREE.MeshStandardMaterial({ color: palette.navy, roughness: 1 })
  // White and near-white surfaces use Lambert: purely diffuse, no specular highlight or reflection.
  const isWhite = (hex: string) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l > 0.9
  const matte = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) =>
    new THREE.MeshLambertMaterial({ color, ...extra })
  const trimMat = matte('#EEF4F6')
  // Crown keeps the floor color exactly and does not react to nearby ceiling lights.
  const crownMat = new THREE.MeshBasicMaterial({ color: '#D3D1C7' })
  const crownNight = new THREE.Color('#2A3342')
  const crownDay = new THREE.Color('#D3D1C7')
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#F4F8FB', metalness: 1, roughness: 0.22 })
  // satin steel without any specular or environment reflection
  const steelMat = new THREE.MeshLambertMaterial({ color: '#AEB7BF' })
  const frameMat = new THREE.MeshLambertMaterial({ color: palette.navy })
  const shelfMat = matte('#EEF4F6')
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6E5240', roughness: 0.55 })
  const ceramicMat = matte('#F0F4F5')
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3A3029', roughness: 1 })
  const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide })
  const cavityMat = new THREE.MeshStandardMaterial({ color: '#DDE6EC', metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide })
  const lensMat = new THREE.MeshBasicMaterial({ color: hdr('#FFF4E4', 2.6) })
  // bell pendants: painted metal shades with a glowing white interior
  const paint = (color: string) =>
    isWhite(color)
      ? matte('#EEF2F3', { side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.42, side: THREE.DoubleSide })
  const shadeInnerMat = new THREE.MeshBasicMaterial({ color: hdr('#FFF4E6', 1.35), side: THREE.DoubleSide })
  const diffuserMat = new THREE.MeshBasicMaterial({ color: hdr('#FFF6EA', 3.2), side: THREE.DoubleSide })
  const strapMat = new THREE.MeshStandardMaterial({ color: '#A8693F', roughness: 0.55 })
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#DDF4F3',
    metalness: 0,
    roughness: 0.04,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    clearcoat: 1,
  })
  const bottleMat = new THREE.MeshPhysicalMaterial({
    color: '#BFE6EE',
    roughness: 0.05,
    transparent: true,
    opacity: 0.6,
    clearcoat: 1,
  })
  const velvetMat = new THREE.MeshPhysicalMaterial({
    color: palette.cornflower,
    bumpMap: weaveTex,
    bumpScale: 0.6,
    roughness: 0.92,
    sheen: 1,
    sheenColor: new THREE.Color(palette.ice),
    sheenRoughness: 0.55,
  })
  // hanging garments: diffuse cloth, so white shirts never pick up a glossy sheen
  const fabricMat = new THREE.MeshLambertMaterial()
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.6 })
  const edgeMat = new THREE.MeshBasicMaterial({
    map: edgeTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })

  const colorMats = new Map<string, THREE.Material>()
  const cached = (key: string, make: () => THREE.Material) => {
    if (!colorMats.has(key)) colorMats.set(key, make())
    return colorMats.get(key)!
  }
  // pebbled grain on leather; white leather stays matte
  const leather = (color: string) =>
    cached(`leather-${color}`, () =>
      isWhite(color)
        ? matte('#EEF2F3', { bumpMap: grainTex, bumpScale: 0.5 })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.48, bumpMap: grainTex, bumpScale: 0.5 }),
    )
  // plain-weave texture on every fabric
  const cloth = (color: string) =>
    cached(`cloth-${color}`, () =>
      isWhite(color)
        ? matte('#EEF2F3', { bumpMap: weaveTex, bumpScale: 0.8 })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.92, bumpMap: weaveTex, bumpScale: 0.8 }),
    )

  const rand = rng(7)
  const kit: PropKit = {
    chrome: chromeMat,
    wood: woodMat,
    ceramic: ceramicMat,
    glass: bottleMat,
    leaf: leafMat,
    soil: soilMat,
    cloth,
    leather,
    rand,
  }

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, cast = true) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  const place = <T extends THREE.Object3D>(obj: T, x: number, y: number, z: number, ry = 0, s = 1) => {
    obj.position.set(x, y, z)
    obj.rotation.y = ry
    obj.scale.setScalar(s)
    scene.add(obj)
    return obj
  }
  const blob = (x: number, z: number, w: number, d: number, opacity = 0.6) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), opacity === 0.6 ? blobMat : blobMat.clone())
    ;(m.material as THREE.MeshBasicMaterial).opacity = opacity
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.008, z)
    scene.add(m)
  }

  // ---------- shell ----------
  const { halfWidth: hw, height: H, back: B, front: F } = ROOM
  const depth = F - B
  const backWall = (x0: number, x1: number, y0: number, y1: number) =>
    add(worldPlane(x1 - x0, y1 - y0, x0 + hw, y0), wallMat, (x0 + x1) / 2, (y0 + y1) / 2, B, false)
  backWall(-hw, -3.6, 0, H)
  backWall(-3.6, 3.6, 0, H)
  backWall(3.6, hw, 0, 0.7)
  backWall(3.6, hw, 4.0, H)

  const leftWall = add(worldPlane(depth, H), wallMat, -hw, H / 2, B + depth / 2, false)
  leftWall.rotation.y = Math.PI / 2
  const rightWall = add(worldPlane(depth, H), wallMat, hw, H / 2, B + depth / 2, false)
  rightWall.rotation.y = -Math.PI / 2

  // Invisible occluders just outside the shell: they stop sun and moon light everywhere except
  // through the window opening, without making the visible walls shadow themselves.
  const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
  const occluder = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(geo, occluderMat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, 0)
    m.castShadow = true
    m.frustumCulled = false
    m.renderOrder = -10
    scene.add(m)
  }
  const OFF = 0.07
  for (const [x0, x1, y0, y1] of [
    [-hw, -3.6, 0, H],
    [-3.6, 3.6, 0, H],
    [3.6, hw, 0, 0.7],
    [3.6, hw, 4.0, H],
  ]) {
    occluder(new THREE.PlaneGeometry(x1 - x0 + 0.3, y1 - y0 + 0.3), (x0 + x1) / 2, (y0 + y1) / 2, B - OFF)
  }
  occluder(new THREE.PlaneGeometry(hw * 2 + 0.3, depth + 0.3), 0, H + OFF, B + depth / 2, 0, Math.PI / 2)
  occluder(new THREE.PlaneGeometry(depth + 0.3, H + 0.3), hw + OFF, H / 2, B + depth / 2, Math.PI / 2)
  occluder(new THREE.PlaneGeometry(depth + 0.3, H + 0.3), -hw - OFF, H / 2, B + depth / 2, Math.PI / 2)

  const floor = add(new THREE.PlaneGeometry(hw * 2, depth), floorMat, 0, 0, B + depth / 2, false)
  floor.rotation.x = -Math.PI / 2
  const ceiling = add(worldPlane(hw * 2, depth, 0, 0, 1.6), ceilingMat, 0, H, B + depth / 2, false)
  ceiling.rotation.x = Math.PI / 2

  // ---------- architectural trim ----------
  const trim: THREE.BufferGeometry[] = []
  const crown: THREE.BufferGeometry[] = []
  // skirting and a stepped crown along the back wall
  trim.push(new THREE.BoxGeometry(hw * 2, 0.14, 0.024).translate(0, 0.07, B + 0.012))
  trim.push(new THREE.BoxGeometry(hw * 2, 0.02, 0.036).translate(0, 0.15, B + 0.018))
  crown.push(new THREE.BoxGeometry(hw * 2, 0.07, 0.05).translate(0, H - 0.035, B + 0.025))
  crown.push(new THREE.BoxGeometry(hw * 2, 0.035, 0.11).translate(0, H - 0.09, B + 0.055))
  crown.push(new THREE.BoxGeometry(hw * 2, 0.025, 0.14).translate(0, H - 0.12, B + 0.07))
  // boiserie panels: lower wainscot under the shelves, tall panels behind the left rack
  for (const [x0, x1] of [
    [-2.62, -0.95],
    [-0.85, 0.85],
    [0.95, 2.62],
  ]) {
    trim.push(...mouldingFrame(x0, 0.32, x1, 1.08, B + 0.011))
    trim.push(...mouldingFrame(x0 + 0.09, 0.41, x1 - 0.09, 0.99, B + 0.011, 0.018))
  }
  for (const [x0, x1] of [
    [-7.7, -5.85],
    [-5.65, -3.85],
  ]) {
    trim.push(...mouldingFrame(x0, 0.32, x1, 1.0, B + 0.011))
    trim.push(...mouldingFrame(x0, 1.22, x1, 4.12, B + 0.011))
  }
  trim.push(...mouldingFrame(3.85, 0.22, 7.75, 0.58, B + 0.011))
  // window sill
  trim.push(new THREE.BoxGeometry(4.55, 0.05, 0.3).translate(5.8, 0.72, B + 0.12))
  const trimMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(trim)!, trimMat)
  trim.forEach((g) => g.dispose())
  trimMesh.castShadow = true
  trimMesh.receiveShadow = true
  scene.add(trimMesh)

  const crownMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(crown)!, crownMat)
  crown.forEach((g) => g.dispose())
  crownMesh.castShadow = true
  crownMesh.receiveShadow = true
  scene.add(crownMesh)

  // fake ambient occlusion where the back wall meets the floor
  const floorAO = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 0.8), edgeMat)
  floorAO.rotation.x = -Math.PI / 2
  floorAO.position.set(0, 0.004, B + 0.4)
  const wallAO = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 0.6), edgeMat)
  wallAO.rotation.z = Math.PI
  wallAO.position.set(0, 0.3, B + 0.026)
  scene.add(floorAO, wallAO)

  // ---------- recessed downlights ----------
  const downlightPositions: [number, number][] = []
  for (let x = -6.6; x <= 6.6; x += 1.65) for (let z = -3.2; z <= 4.5; z += 1.55) downlightPositions.push([x, z])
  const n = downlightPositions.length
  const lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(0.05, 16), lensMat, n)
  const cans = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.078, 0.06, 0.05, 16, 1, true), cavityMat, n)
  const trims = new THREE.InstancedMesh(new THREE.RingGeometry(0.075, 0.098, 20), chromeMat, n)
  const o = new THREE.Object3D()
  downlightPositions.forEach(([x, z], i) => {
    o.rotation.set(Math.PI / 2, 0, 0)
    o.position.set(x, H - 0.045, z)
    o.updateMatrix()
    lenses.setMatrixAt(i, o.matrix)
    o.position.set(x, H - 0.003, z)
    o.updateMatrix()
    trims.setMatrixAt(i, o.matrix)
    o.rotation.set(0, 0, 0)
    o.position.set(x, H - 0.025, z)
    o.updateMatrix()
    cans.setMatrixAt(i, o.matrix)
  })
  scene.add(lenses, cans, trims)

  // ---------- curtains and window ----------
  for (const x of [-3.28, 3.28]) {
    const curtain = add(curtainGeometry(0.9, H - 0.16), curtainMat, x, (H - 0.16) / 2, B + 0.16)
    curtain.castShadow = false
    add(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 12), chromeMat, x, H - 0.17, B + 0.16, false).rotation.z =
      Math.PI / 2
  }

  const viewMat = new THREE.MeshBasicMaterial({ map: windowTex, color: hdr('#FFFFFF', 1.08) })
  const view = new THREE.Mesh(new THREE.PlaneGeometry(10, 7), viewMat)
  view.position.set(6.2, 2.5, B - 3.2)
  view.visible = Boolean(windowTex)
  scene.add(view)
  const nightViewMat = new THREE.MeshBasicMaterial({
    map: windowNightTex,
    color: hdr('#FFFFFF', 1.05),
    transparent: true,
    opacity: theme === 'dark' ? 1 : 0,
    depthWrite: false,
  })
  const nightView = new THREE.Mesh(new THREE.PlaneGeometry(10, 7), nightViewMat)
  nightView.position.set(6.2, 2.5, B - 3.19)
  nightView.visible = Boolean(windowNightTex) && theme === 'dark'
  scene.add(nightView)
  const ensureDayWindow = () => {
    if (windowTex) return
    windowTex = createWindowViewTexture('day')
    textures.push(windowTex)
    viewMat.map = windowTex
    viewMat.needsUpdate = true
  }
  const ensureNightWindow = () => {
    if (windowNightTex) return
    windowNightTex = createWindowViewTexture('night')
    textures.push(windowNightTex)
    nightViewMat.map = windowNightTex
    nightViewMat.needsUpdate = true
  }
  const mullion = (w: number, h: number, x: number, y: number) =>
    add(new THREE.BoxGeometry(w, h, 0.12), frameMat, x, y, B, true)
  for (const x of [3.66, 5.1, 6.54, 7.95]) mullion(0.09, 3.3, x, 2.35)
  for (const y of [0.7, 3.08, 4.0]) mullion(4.4, 0.08, 5.8, y)
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.3), glassMat)
  pane.position.set(5.8, 2.35, B + 0.01)
  scene.add(pane)

  // ---------- floating shelves on the damask bay ----------
  const shelf = (x: number, y: number, w: number) => {
    add(new RoundedBoxGeometry(w, 0.045, 0.3, 2, 0.01), shelfMat, x, y, B + 0.15)
  }
  const bagBody = new RoundedBoxGeometry(0.3, 0.22, 0.13, 3, 0.03)
  const bagHandle = new THREE.TorusGeometry(0.075, 0.009, 8, 24, Math.PI)
  const clasp = new THREE.BoxGeometry(0.05, 0.03, 0.01)
  const flap = new RoundedBoxGeometry(0.305, 0.09, 0.012, 2, 0.005)
  const bag = (x: number, y: number, z: number, color: string, scale = 1, ry = 0) => {
    const group = new THREE.Group()
    const body = new THREE.Mesh(bagBody, leather(color))
    body.position.y = 0.11
    const lid = new THREE.Mesh(flap, leather(color))
    lid.position.set(0, 0.17, 0.068)
    lid.rotation.x = -0.08
    const handle = new THREE.Mesh(bagHandle, leather(color))
    handle.position.y = 0.22
    const metal = new THREE.Mesh(clasp, chromeMat)
    metal.position.set(0, 0.13, 0.078)
    for (const m of [body, lid, handle, metal]) {
      m.castShadow = true
      group.add(m)
    }
    return place(group, x, y, z, ry, scale)
  }
  const foldGeo = new RoundedBoxGeometry(0.44, 0.05, 0.32, 3, 0.02)
  const flapGeo = new RoundedBoxGeometry(0.43, 0.024, 0.2, 3, 0.011)
  const rollGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.43, 16).rotateZ(Math.PI / 2)
  const folded = (x: number, y: number, z: number, colors: string[], ry = 0) => {
    colors.forEach((color, i) => {
      const piece = new THREE.Group()
      const mat = cloth(color)
      const base = new THREE.Mesh(foldGeo, mat)
      base.position.y = 0.025
      // folded-over half sits on top, set back from the front edge
      const flap = new THREE.Mesh(flapGeo, mat)
      flap.position.set(0, 0.058, -0.045)
      const roll = new THREE.Mesh(rollGeo, mat)
      roll.position.set(0, 0.034, 0.152)
      for (const m of [base, flap, roll]) {
        m.castShadow = true
        m.receiveShadow = true
        piece.add(m)
      }
      place(piece, x + (i % 2) * 0.012, y + i * 0.07, z, ry + (i % 2 ? 0.03 : -0.02))
    })
  }
  const pump = pumpGeometry()

  const SZ = B + 0.16
  shelf(0, 2.95, 2.1)
  bag(-0.55, 2.975, SZ, palette.white)
  place(hatBox(kit, palette.navy, palette.white), 0.02, 2.975, SZ, 0, 0.8)
  bag(0.55, 2.975, SZ, palette.primary)
  shelf(-1.75, 2.42, 1.0)
  folded(-1.95, 2.445, SZ, [palette.sand, palette.white])
  place(perfume(kit, true), -1.5, 2.445, SZ)
  place(perfume(kit), -1.4, 2.445, SZ + 0.04)
  shelf(1.75, 2.42, 1.0)
  bag(1.6, 2.445, SZ, palette.navy, 0.8, -0.2)
  place(perfume(kit, true), 2.02, 2.445, SZ)
  shelf(-1.75, 1.5, 1.0)
  bag(-1.95, 1.525, SZ, palette.navy, 0.7, 0.15)
  place(shoes(kit, pump, palette.navy), -1.48, 1.525, SZ)
  shelf(0, 1.5, 2.1)
  bag(-0.55, 1.525, SZ, palette.navy, 0.9)
  place(shoes(kit, pump, palette.primary), 0.02, 1.525, SZ)
  bag(0.55, 1.525, SZ, palette.cornflower, 0.9)
  shelf(1.75, 1.5, 1.0)
  folded(1.55, 1.525, SZ, [palette.sky])
  place(hatBox(kit, palette.ice, palette.navy), 2.02, 1.525, SZ, 0, 0.62)

  // ---------- clothing racks ----------
  type Kind = 'top' | 'dress' | 'pants'
  type Hanging = {
    p: THREE.Vector3
    q: THREE.Quaternion
    s: THREE.Vector3
    phase: number
    kind: Kind
    hanger: 'wood' | 'wire' | 'bar'
    color: THREE.Color
  }
  const hanging: Hanging[] = []
  const rackMat = new THREE.MeshStandardMaterial({ color: '#23272D', metalness: 0.55, roughness: 0.38 })
  const hangerWoodMat = new THREE.MeshStandardMaterial({ color: '#B4875E', roughness: 0.5 })

  const fillRail = (
    x0: number,
    x1: number,
    z: number,
    railY: number,
    side: 1 | -1,
    pick: () => Kind,
    colors: string[],
    hanger: Hanging['hanger'],
    lengths: [number, number],
  ) => {
    const e = new THREE.Euler()
    for (let x = x0 + 0.16; x < x1 - 0.1; x += 0.1 + rand() * 0.035) {
      e.set(0, side * (Math.PI / 2 - 0.5) + (rand() - 0.5) * 0.2, 0)
      hanging.push({
        p: new THREE.Vector3(x, railY - 0.02, z + (rand() - 0.5) * 0.04),
        q: new THREE.Quaternion().setFromEuler(e),
        s: new THREE.Vector3(1, lengths[0] + rand() * (lengths[1] - lengths[0]), 1),
        phase: rand() * Math.PI * 2,
        kind: pick(),
        hanger,
        color: new THREE.Color(colors[Math.floor(rand() * colors.length)]),
      })
    }
  }

  /** Two-tier black steel garment rack: square uprights, sled base, upper and lower rails. */
  const doubleRack = (x0: number, x1: number, z: number) => {
    const w = x1 - x0
    const cx = (x0 + x1) / 2
    const t = 0.034
    const parts: THREE.BufferGeometry[] = []
    for (const x of [x0, x1]) {
      parts.push(new THREE.BoxGeometry(t, 2.02, t).translate(x, 1.07, z))
      parts.push(new THREE.BoxGeometry(0.075, 0.05, 0.52).translate(x, 0.045, z))
      for (const dz of [-0.23, 0.23]) parts.push(new THREE.CylinderGeometry(0.022, 0.026, 0.02, 12).translate(x, 0.01, z + dz))
    }
    for (const dz of [-0.2, 0.2]) parts.push(new THREE.BoxGeometry(w, 0.035, 0.034).translate(cx, 0.06, z + dz))
    parts.push(new THREE.BoxGeometry(w + t, t, t).translate(cx, 2.07, z))
    for (const y of [1.95, 1.08]) {
      parts.push(new THREE.CylinderGeometry(0.015, 0.015, w, 14).rotateZ(Math.PI / 2).translate(cx, y, z))
      // clamp collars where the rails meet the uprights
      for (const x of [x0 + 0.03, x1 - 0.03]) {
        parts.push(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 14).rotateZ(Math.PI / 2).translate(x, y, z))
      }
    }
    const frame = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts)!, rackMat)
    parts.forEach((g) => g.dispose())
    frame.castShadow = true
    frame.receiveShadow = true
    scene.add(frame)
    blob(cx, z, w + 0.5, 1.0, 0.5)

    fillRail(x0, x1, z, 1.95, 1, () => 'top', [palette.white, palette.ice, palette.sky, palette.sand, palette.navy, palette.cornflower, '#B9C3CC'], 'wood', [0.95, 1.12])
    fillRail(x0, x1, z, 1.08, 1, () => 'pants', [palette.navy, palette.sand, '#3A4150', '#8A7F70', palette.navy, '#C9BBA6'], 'bar', [0.95, 1.05])
  }
  doubleRack(-7.45, -5.8, B + 0.8)
  doubleRack(-5.55, -3.9, B + 0.8)

  // right-hand chrome rail in front of the window
  const rail = add(new THREE.CylinderGeometry(0.016, 0.016, 3.11, 12), steelMat, 5.775, 1.82, B + 1.0)
  rail.rotation.z = Math.PI / 2
  for (const x of [4.25, 7.3]) {
    add(new THREE.CylinderGeometry(0.016, 0.016, 1.82, 12), steelMat, x, 0.91, B + 1.0)
    add(new RoundedBoxGeometry(0.06, 0.025, 0.62, 2, 0.008), steelMat, x, 0.0125, B + 1.0)
    add(new THREE.SphereGeometry(0.024, 16, 12), steelMat, x, 1.82, B + 1.0)
    blob(x, B + 1.0, 0.5, 0.9, 0.45)
  }
  fillRail(4.25, 7.3, B + 1.0, 1.82, -1, () => (rand() < 0.38 ? 'dress' : 'top'), [palette.primary, palette.white, palette.sky, palette.ice, palette.cornflower], 'wire', [0.95, 1.3])

  const byKind = (k: Kind) => hanging.filter((h) => h.kind === k)
  const byHanger = (k: Hanging['hanger']) => hanging.filter((h) => h.hanger === k)
  const clothMeshes: Record<Kind, THREE.InstancedMesh> = {
    top: new THREE.InstancedMesh(topGeometry(), fabricMat, byKind('top').length),
    dress: new THREE.InstancedMesh(dressGeometry(), fabricMat, byKind('dress').length),
    pants: new THREE.InstancedMesh(pantsGeometry(), fabricMat, byKind('pants').length),
  }
  const hangerMeshes: Record<Hanging['hanger'], THREE.InstancedMesh> = {
    wood: new THREE.InstancedMesh(hangerGeometry(0.011), hangerWoodMat, byHanger('wood').length),
    wire: new THREE.InstancedMesh(hangerGeometry(), steelMat, byHanger('wire').length),
    bar: new THREE.InstancedMesh(hangerGeometry(0.005, true), steelMat, byHanger('bar').length),
  }
  for (const k of ['top', 'dress', 'pants'] as const) {
    const m = clothMeshes[k]
    m.castShadow = true
    m.receiveShadow = true
    byKind(k).forEach((h, i) => m.setColorAt(i, h.color))
    scene.add(m)
  }
  for (const k of ['wood', 'wire', 'bar'] as const) scene.add(hangerMeshes[k])

  const swing = new THREE.Quaternion()
  const swingAxis = new THREE.Vector3(0, 0, 1)
  const tmpQ = new THREE.Quaternion()
  const tmpM = new THREE.Matrix4()
  const unit = new THREE.Vector3(1, 1, 1)
  const clothIndex = { top: 0, dress: 0, pants: 0 }
  const hangerIndex = { wood: 0, wire: 0, bar: 0 }
  const animatedInstancedMeshes = [...Object.values(clothMeshes), ...Object.values(hangerMeshes)]
  const updateGarments = (t: number) => {
    clothIndex.top = clothIndex.dress = clothIndex.pants = 0
    hangerIndex.wood = hangerIndex.wire = hangerIndex.bar = 0
    for (const h of hanging) {
      // tiny pendulum around the rail: cloth settling in moving air
      swing.setFromAxisAngle(swingAxis, Math.sin(t * 0.7 + h.phase) * 0.018 + Math.sin(t * 1.9 + h.phase) * 0.006)
      tmpQ.copy(h.q).multiply(swing)
      tmpM.compose(h.p, tmpQ, h.s)
      clothMeshes[h.kind].setMatrixAt(clothIndex[h.kind]++, tmpM)
      tmpM.compose(h.p, tmpQ, unit)
      hangerMeshes[h.hanger].setMatrixAt(hangerIndex[h.hanger]++, tmpM)
    }
    for (const m of animatedInstancedMeshes) m.instanceMatrix.needsUpdate = true
  }
  updateGarments(0)
  for (const m of animatedInstancedMeshes) m.computeBoundingSphere()

  // ---------- rug and glass vitrine ----------
  const VW = 3.8
  const VD = 1.5
  const VZ = 0.3
  const VX = 0
  const rug = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.014, 4.4), [
    rugEdgeMat,
    rugEdgeMat,
    rugMat,
    rugEdgeMat,
    rugEdgeMat,
    rugEdgeMat,
  ])
  rug.position.set(VX, 0.007, VZ - 0.3)
  rug.receiveShadow = true
  scene.add(rug)

  const levels = [0.08, 0.52, 1.0]
  const bars: THREE.BufferGeometry[] = []
  for (const x of [-VW / 2, 0, VW / 2]) {
    for (const z of [VZ - VD / 2, VZ + VD / 2]) bars.push(new THREE.BoxGeometry(0.03, 0.98, 0.03).translate(VX + x, 0.51, z))
    for (const y of levels) bars.push(new THREE.BoxGeometry(0.03, 0.03, VD).translate(VX + x, y, VZ))
  }
  for (const y of levels) {
    for (const z of [VZ - VD / 2, VZ + VD / 2]) bars.push(new THREE.BoxGeometry(VW, 0.03, 0.03).translate(VX, y, z))
  }
  // levelling feet
  for (const x of [-VW / 2, 0, VW / 2]) {
    for (const z of [VZ - VD / 2, VZ + VD / 2]) bars.push(new THREE.CylinderGeometry(0.022, 0.026, 0.02, 16).translate(VX + x, 0.024, z))
  }
  const frame = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(bars)!, chromeMat)
  bars.forEach((g) => g.dispose())
  frame.castShadow = true
  scene.add(frame)
  const slab = new THREE.BoxGeometry(VW, 0.016, VD)
  for (const y of levels) {
    const glass = new THREE.Mesh(slab, glassMat)
    glass.position.set(VX, y + 0.012, VZ)
    glass.renderOrder = 2
    scene.add(glass)
  }
  blob(VX, VZ, VW + 1.4, VD + 1.2, 0.55)
  folded(VX - 1.1, 0.54, VZ, [palette.navy, palette.navy])
  folded(VX, 0.54, VZ, [palette.primary, palette.primary], 0.04)
  folded(VX + 1.1, 0.54, VZ, [palette.navy, palette.cornflower])
  folded(VX - 1.1, 0.1, VZ, [palette.white])
  place(shoes(kit, pump, palette.navy), VX, 0.1, VZ)
  folded(VX + 1.1, 0.1, VZ, [palette.sky])
  add(new RoundedBoxGeometry(0.8, 0.025, 0.44, 2, 0.01), chromeMat, VX + 1.25, 1.03, VZ + 0.15)
  folded(VX + 1.25, 1.04, VZ + 0.15, [palette.cornflower], 0.1)
  bag(VX - 1.3, 1.02, VZ, palette.white, 0.95, 0.35)
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 28), chromeMat, VX, 1.026, VZ - 0.1)
  place(perfume(kit, true), VX - 0.06, 1.032, VZ - 0.12)
  place(perfume(kit), VX + 0.07, 1.032, VZ - 0.06)
  place(perfume(kit), VX + 0.02, 1.032, VZ - 0.2, 0.4)

  // ---------- mannequins, plinths and plant ----------
  place(mannequin(kit, palette.primary, palette.sand), -2.45, 0, -1.8, 0.45)
  place(maleMannequin(kit, '#F4F8FB', palette.navy, '#3B2A20', '#6E5240'), 2.45, 0, -1.8, -0.45)
  blob(-2.45, -1.8, 1.2, 1.2, 0.55)
  blob(2.45, -1.8, 1.2, 1.2, 0.55)

  const plinth = (x: number, z: number, r: number, h: number) => {
    add(new THREE.CylinderGeometry(r, r, h, 32), trimMat, x, h / 2, z)
    add(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.018, 32), trimMat, x, h + 0.009, z)
    blob(x, z, r * 4, r * 4, 0.5)
    return h + 0.018
  }
  const p1 = plinth(-1.3, -3.15, 0.21, 0.46)
  place(hatBox(kit, palette.navy, palette.white), -1.3, p1, -3.15, 0.3, 0.9)
  const p2 = plinth(-0.78, -2.92, 0.17, 0.3)
  place(shoes(kit, pump, palette.ice), -0.78, p2, -2.92)
  const p3 = plinth(1.2, -3.1, 0.2, 0.55)
  place(hydrangeaVase(kit, [palette.sky, palette.ice, palette.cornflower, palette.white, palette.sky]), 1.2, p3, -3.1)

  place(plant(kit), 3.78, 0, -3.15, 0.6, 1.05)
  blob(3.78, -3.15, 1.3, 1.3, 0.55)

  // ---------- velvet ottomans ----------
  const ottomanGeo = new RoundedBoxGeometry(1.05, 0.44, 0.78, 4, 0.09)
  const legGeo = new THREE.CylinderGeometry(0.02, 0.016, 0.06, 12)
  const tuftGeo = new THREE.SphereGeometry(0.018, 12, 8)
  for (const [x, ry] of [
    [-2.85, 0.08],
    [2.85, -0.06],
  ]) {
    const group = new THREE.Group()
    const seat = new THREE.Mesh(ottomanGeo, velvetMat)
    seat.position.y = 0.28
    group.add(seat)
    // deep-buttoned top
    for (const bx of [-0.3, 0, 0.3]) {
      for (const bz of [-0.18, 0.18]) {
        const button = new THREE.Mesh(tuftGeo, velvetMat)
        button.position.set(bx + (bz > 0 ? 0.15 : 0) - 0.075, 0.5, bz)
        button.scale.y = 0.5
        group.add(button)
      }
    }
    for (const [lx, lz] of [
      [-0.44, -0.3],
      [0.44, -0.3],
      [-0.44, 0.3],
      [0.44, 0.3],
    ]) {
      const leg = new THREE.Mesh(legGeo, woodMat)
      leg.position.set(lx, 0.03, lz)
      group.add(leg)
    }
    group.traverse((m) => {
      m.castShadow = true
      m.receiveShadow = true
    })
    place(group, x, 0, 3.7, ry)
    blob(x, 3.7, 1.7, 1.4)
  }

  // ---------- bell pendants over the vitrine ----------
  const pendants: THREE.Group[] = []
  const pendantDrop = 0.78
  ;[
    [-1.2, palette.navy],
    [0, palette.white],
    [1.2, '#AFC1CF'],
  ].forEach(([x, color]) => {
    const p = bellPendant(kit, pendantDrop, {
      shade: paint(color as string),
      inner: shadeInnerMat,
      diffuser: diffuserMat,
      strap: strapMat,
    })
    p.position.set(VX + (x as number), H, VZ)
    scene.add(p)
    pendants.push(p)
  })

  // ---------- dust drifting through the window light ----------
  const DUST = 170
  const dustBase = new Float32Array(DUST * 3)
  const dustPos = new Float32Array(DUST * 3)
  for (let i = 0; i < DUST; i++) {
    dustBase[i * 3] = 2.6 + rand() * 4.4
    dustBase[i * 3 + 1] = 0.3 + rand() * 3.4
    dustBase[i * 3 + 2] = B + 0.3 + rand() * 3.2
  }
  dustPos.set(dustBase)
  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
  const dustMat = new THREE.PointsMaterial({
    map: dotTex,
    color: hdr('#FFF3DC', 1.4),
    size: 0.022,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const dust = new THREE.Points(dustGeo, dustMat)
  dust.frustumCulled = false
  scene.add(dust)
  const updateDust = (t: number) => {
    for (let i = 0; i < DUST; i++) {
      const k = i * 3
      const ph = i * 1.37
      dustPos[k] = dustBase[k] + Math.sin(t * 0.13 + ph) * 0.18
      // slow upward drift that wraps, plus a lazy wobble
      dustPos[k + 1] = 0.3 + ((dustBase[k + 1] - 0.3 + t * 0.025 * (0.5 + (i % 5) * 0.15)) % 3.4)
      dustPos[k + 2] = dustBase[k + 2] + Math.cos(t * 0.11 + ph) * 0.15
    }
    dustGeo.attributes.position.needsUpdate = true
  }

  // ---------- light ----------
  RectAreaLightUniformsLib.init()
  const daylight = new THREE.RectAreaLight('#F2FBFF', 4.5, 4.4, 3.3)
  daylight.position.set(5.8, 2.35, B + 0.05)
  daylight.lookAt(5.8, 2.35, 2)
  scene.add(daylight)

  const hemi = new THREE.HemisphereLight('#EAF6FF', '#E7E2D8', 0.42)
  scene.add(hemi)

  // Sun (morning) or moon (night): one directional light that enters through the window.
  // The invisible occluders block it everywhere else, so it paints a window-shaped patch
  // with the mullion shadows, and every object it hits casts a real shadow.
  const key = new THREE.DirectionalLight('#FFD9A6', 3)
  key.target.position.set(1.5, 0, 1.5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -9.5, right: 9.5, top: 8, bottom: -7, near: 1, far: 38 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.02
  key.shadow.bias = -0.0002
  key.shadow.radius = 1.6
  key.shadow.intensity = 0.95
  key.shadow.autoUpdate = false
  key.shadow.needsUpdate = true
  scene.add(key, key.target)

  const lamps: { light: THREE.SpotLight; base: number }[] = []
  /** Spot shadows are rendered once on startup and cached permanently via shadow.autoUpdate = false. */
  const castSpotShadow = (s: THREE.SpotLight, far: number) => {
    s.castShadow = true
    s.shadow.mapSize.set(512, 512)
    s.shadow.camera.near = 0.3
    s.shadow.camera.far = far
    s.shadow.bias = -0.0004
    s.shadow.normalBias = 0.02
    s.shadow.radius = 3
    s.shadow.intensity = 0.8
    s.shadow.autoUpdate = false
    s.shadow.needsUpdate = true
  }
  const spot = (x: number, z: number, tx: number, ty: number, tz: number, intensity: number, angle = 0.6) => {
    const s = new THREE.SpotLight('#FFF6EC', intensity, 0, angle, 1, 2)
    s.position.set(x, H - 0.05, z)
    s.target.position.set(tx, ty, tz)
    scene.add(s, s.target)
    lamps.push({ light: s, base: intensity })
    return s
  }
  // wall washers: shelf objects throw soft shadows onto the damask
  for (const x of [-1.6, 0, 1.6]) {
    const washer = spot(x, B + 1.1, x, 1.5, B, 13)
    if (x === 0) castSpotShadow(washer, 6)
  }
  spot(-2.45, -1.0, -2.45, 1.0, -1.8, 9, 0.42)
  spot(2.45, -1.0, 2.45, 1.0, -1.8, 9, 0.42)
  spot(-5.5, B + 2.1, -5.5, 1.2, B + 0.7, 15)

  // Real light behind the ceiling downlights, used at night so the room is lit by its lamps
  // and not just by glowing dots. Four broad soft cones cover the room with half the shader cost.
  const downSpots: THREE.SpotLight[] = []
  for (const x of [-3.5, 3.5]) {
    for (const z of [-0.2, 3.0]) {
      const d = new THREE.SpotLight('#FFE6C8', 0, 0, 1.18, 1, 2)
      d.position.set(x, H - 0.06, z)
      d.target.position.set(x, 0, z - 0.4)
      scene.add(d, d.target)
      downSpots.push(d)
    }
  }

  // each bell shade throws a warm cone down onto the vitrine
  for (const x of [-1.2, 0, 1.2]) {
    const cone = new THREE.SpotLight('#FFE2BC', 7, 0, 0.62, 0.9, 2)
    cone.position.set(VX + x, H - pendantDrop - 0.32, VZ)
    cone.target.position.set(VX + x, 0, VZ)
    if (x === 0) castSpotShadow(cone, 4)
    scene.add(cone, cone.target)
    lamps.push({ light: cone, base: 7 })
  }

  // ---------- static batching & transform freezing ----------
  // Merge static opaque meshes sharing a material + shadow flags into single draw calls,
  // then freeze static object matrices so Three.js skips recomposing them every frame.
  scene.updateMatrixWorld(true)
  const dynamicObjects = new Set<THREE.Object3D>([key])
  for (const p of pendants) {
    p.traverse((obj) => dynamicObjects.add(obj))
  }
  type Batch = {
    material: THREE.Material
    castShadow: boolean
    receiveShadow: boolean
    hasUv: boolean
    meshes: THREE.Mesh[]
  }
  const batches = new Map<string, Batch>()
  scene.traverse((obj) => {
    if (dynamicObjects.has(obj)) return
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) return
    if (Array.isArray(mesh.material)) return
    const mat = mesh.material
    if (mat.transparent || !mat.colorWrite) return
    if (mesh === view || mesh === nightView) return
    const hasUv = Boolean(mesh.geometry.attributes.uv)
    const keyId = `${mat.uuid}:${mesh.castShadow ? 1 : 0}:${mesh.receiveShadow ? 1 : 0}:${hasUv ? 1 : 0}`
    let batch = batches.get(keyId)
    if (!batch) {
      batch = { material: mat, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, hasUv, meshes: [] }
      batches.set(keyId, batch)
    }
    batch.meshes.push(mesh)
  })
  const replacedGeos = new Set<THREE.BufferGeometry>()
  for (const batch of batches.values()) {
    if (batch.meshes.length < 2) continue
    const baked: THREE.BufferGeometry[] = []
    for (const mesh of batch.meshes) {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && !(batch.hasUv && attrName === 'uv')) {
          g.deleteAttribute(attrName)
        }
      }
      if (!g.attributes.normal) g.computeVertexNormals()
      g.applyMatrix4(mesh.matrixWorld)
      baked.push(g)
    }
    const mergedGeo = BufferGeometryUtils.mergeGeometries(baked, false)
    baked.forEach((g) => g.dispose())
    if (!mergedGeo) continue
    const mergedMesh = new THREE.Mesh(mergedGeo, batch.material)
    mergedMesh.castShadow = batch.castShadow
    mergedMesh.receiveShadow = batch.receiveShadow
    scene.add(mergedMesh)
    for (const mesh of batch.meshes) {
      replacedGeos.add(mesh.geometry)
      mesh.parent?.remove(mesh)
    }
  }
  const activeGeos = new Set<THREE.BufferGeometry>()
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) activeGeos.add(mesh.geometry)
  })
  for (const g of replacedGeos) {
    if (!activeGeos.has(g)) g.dispose()
  }
  scene.updateMatrixWorld(true)
  scene.traverse((obj) => {
    if (obj === scene || dynamicObjects.has(obj)) return
    obj.matrixAutoUpdate = false
  })

  // Extrude the local Bitter Bold outlines in font coordinates (Y up).
  const sign = new THREE.Group()
  const artwork = letters.map(({ x, path }) => `<path transform="translate(${x} 0)" d="${path}"/>`).join('')
  const paths = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg">${artwork}</svg>`).paths
  const faces = [palette.white, palette.sky].map(color => new THREE.MeshStandardMaterial({
    color, roughness: 0.48, emissive: color, emissiveIntensity: 0.16,
  }))
  paths.forEach((path, index) => {
    const geometry = new THREE.ExtrudeGeometry(SVGLoader.createShapes(path), {
      depth: 38, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 1, curveSegments: 5,
    })
    const letter = new THREE.Mesh(geometry, faces[Number(index === paths.length - 1)])
    letter.castShadow = letter.receiveShadow = true
    sign.add(letter)
  })
  sign.scale.setScalar(0.00060)
  const center = new THREE.Box3().setFromObject(sign).getCenter(new THREE.Vector3())
  sign.position.set(-center.x, 3.60 - center.y, B + 0.006)
  scene.add(sign)
  // ---------- camera and pointer parallax ----------
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 60)
  const rest = new THREE.Vector3(0, 1.75, 7.8)
  const lookBase = new THREE.Vector3(0, 1.6, B)
  const look = new THREE.Vector3().copy(lookBase)
  camera.position.copy(rest)
  camera.lookAt(look)

  // ---------- post: bloom on light sources, a gentle lens vignette ----------
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }),
  )
  composer.addPass(new RenderPass(scene, camera))
  // tight radius: a halo around each lamp, not a haze over the whole room
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.28, 2.2)
  // Taper each separable Gaussian tail near zero so bright point lamps produce round halos instead of square boxes.
  for (const mat of bloom.separableBlurMaterials) {
    const coeffs = mat.uniforms.gaussianCoefficients?.value as number[] | undefined
    if (!coeffs?.length) continue
    const sigma = Math.max(0.85, (coeffs.length - 1) / 2.4)
    for (let i = 0; i < coeffs.length; i++) {
      coeffs[i] = Math.exp((-0.5 * i * i) / (sigma * sigma))
    }
  }
  composer.addPass(bloom)
  const vignette = new ShaderPass(VignetteShader)
  // VignetteShader mixes toward (1 - darkness): darkness 1 darkens to black instead of lifting to grey
  vignette.uniforms.offset.value = 0.62
  vignette.uniforms.darkness.value = 1
  composer.addPass(vignette)
  composer.addPass(new OutputPass())

  const pointerTarget = new THREE.Vector2()
  const pointerSmooth = new THREE.Vector2()
  let pointerActive = false
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const rect = container.getBoundingClientRect()
    pointerTarget.set(
      THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
      THREE.MathUtils.clamp(-((event.clientY - rect.top) / rect.height) * 2 + 1, -1, 1),
    )
    pointerActive = true
  }
  const resetPointer = () => {
    pointerActive = false
    pointerTarget.set(0, 0)
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('blur', resetPointer)
  document.addEventListener('mouseleave', resetPointer)

  let width = 0
  let height = 0
  const resize = () => {
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h || (width === w && height === h)) return
    width = w
    height = h
    const aspect = w / h
    camera.aspect = aspect
    // Move closer on every viewport. On portrait screens, raise both the
    // camera and its target so the wall occupies more of the vertical frame.
    if (aspect < 0.8) {
      camera.fov = 58
      rest.set(0, 2.15, 7)
      lookBase.set(0, 2.25, B)
    } else if (aspect < 1.3) {
      camera.fov = 50
      rest.set(0, 1.9, 6.8)
      lookBase.set(0, 1.85, B)
    } else {
      camera.fov = 40
      rest.set(0, 1.75, 6.4)
      lookBase.set(0, 1.6, B)
    }
    camera.updateProjectionMatrix()
    const pixelRatio = Math.min(window.devicePixelRatio, 1.25, Math.sqrt(720000 / (w * h)))
    renderer.setPixelRatio(pixelRatio)
    composer.setPixelRatio(pixelRatio)
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
    // The halo is already blurred, so it needs fewer pixels than the room.
    bloom.setSize(Math.max(1, Math.round(w * pixelRatio / 2)), Math.max(1, Math.round(h * pixelRatio / 2)))
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)
  resize()

  const timer = new THREE.Timer()
  timer.connect(document)
  const amp = reducedMotion ? 0.15 : 0.45
  const goalPos = new THREE.Vector3()
  const goalLook = new THREE.Vector3()

  // ---------- morning / night ----------
  type Look = {
    bg: string; exposure: number; env: number
    hemiSky: string; hemiGround: string; hemi: number
    rectColor: string; rect: number
    sunColor: string; sun: number; sunDir: [number, number, number]
    lamp: number; lens: number; diffuser: number; inner: number
    bloom: number; vignette: number; dust: number; night: number
  }
  const looks: Record<ThemeMode, Look> = {
    light: {
      bg: '#CFE6F2', exposure: 0.98, env: 0.38,
      hemiSky: '#EAF4FF', hemiGround: '#E7E2D8', hemi: 0.55,
      rectColor: '#EAF4FF', rect: 4.5,
      sunColor: '#FFD29A', sun: 5.5, sunDir: [6, 4.2, -9],
      lamp: 0.5, lens: 2.0, diffuser: 2.4, inner: 1.0,
      bloom: 0.2, vignette: 0.62, dust: 0.85, night: 0,
    },
    dark: {
      bg: '#0D1829', exposure: 1.15, env: 0.1,
      hemiSky: '#4A63B0', hemiGround: '#16243F', hemi: 0.5,
      rectColor: '#6F8FE0', rect: 1.2,
      sunColor: '#9DB8FF', sun: 0.8, sunDir: [3, 7, -9],
      lamp: 1.4, lens: 4.6, diffuser: 4.8, inner: 2.2,
      bloom: 0.6, vignette: 0.5, dust: 0.12, night: 1,
    },
  }
  const L = looks.light
  const D = looks.dark
  const mixN = (a: number, b: number, t: number) => a + (b - a) * t
  const cA = new THREE.Color()
  const cB = new THREE.Color()
  const mixC = (target: THREE.Color, a: string, b: string, t: number) =>
    target.copy(cA.set(a)).lerp(cB.set(b), t)
  let blend = theme === 'dark' ? 1 : 0
  let blendGoal = blend
  let appliedBlend = -1
  let lastKeyShadowBlend = blend

  const applyBlend = (t: number) => {
    appliedBlend = t
    mixC(scene.background as THREE.Color, L.bg, D.bg, t)
    renderer.toneMappingExposure = mixN(L.exposure, D.exposure, t)
    scene.environmentIntensity = mixN(L.env, D.env, t)
    mixC(hemi.color, L.hemiSky, D.hemiSky, t)
    mixC(hemi.groundColor!, L.hemiGround, D.hemiGround, t)
    hemi.intensity = mixN(L.hemi, D.hemi, t)
    mixC(daylight.color, L.rectColor, D.rectColor, t)
    daylight.intensity = mixN(L.rect, D.rect, t)
    mixC(key.color, L.sunColor, D.sunColor, t)
    key.intensity = mixN(L.sun, D.sun, t)
    key.position.set(
      key.target.position.x + mixN(L.sunDir[0], D.sunDir[0], t) * 2,
      key.target.position.y + mixN(L.sunDir[1], D.sunDir[1], t) * 2,
      key.target.position.z + mixN(L.sunDir[2], D.sunDir[2], t) * 2,
    )
    const lampK = mixN(L.lamp, D.lamp, t)
    for (const l of lamps) l.light.intensity = l.base * lampK
    for (const d of downSpots) {
      d.visible = t > 0
      d.intensity = 22 * t
    }
    lensMat.color.copy(hdr('#FFF4E4', mixN(L.lens, D.lens, t)))
    diffuserMat.color.copy(hdr('#FFF6EA', mixN(L.diffuser, D.diffuser, t)))
    shadeInnerMat.color.copy(hdr('#FFF4E6', mixN(L.inner, D.inner, t)))
    bloom.strength = mixN(L.bloom, D.bloom, t)
    vignette.uniforms.offset.value = mixN(L.vignette, D.vignette, t)
    dustMat.opacity = 0.55 * mixN(L.dust, D.dust, t)
    if (t < 1) ensureDayWindow()
    if (t > 0) ensureNightWindow()
    view.visible = t < 1
    nightView.visible = t > 0
    nightViewMat.opacity = t
    crownMat.color.copy(crownDay).lerp(crownNight, t)
    // Only redraw the moving sun/moon shadow map (throttled during smooth fades); spot shadows stay cached.
    if (Math.abs(t - lastKeyShadowBlend) >= 0.05 || t === blendGoal) {
      key.shadow.needsUpdate = true
      lastKeyShadowBlend = t
    }
  }
  applyBlend(blend)

  const frameLoop = () => {
    timer.update()
    // A short cap prevents a visible camera jump after a dropped/background frame.
    const dt = Math.min(timer.getDelta(), 0.05)
    const t = timer.getElapsed()
    if (blend !== blendGoal) {
      blend = reducedMotion
        ? blendGoal
        : THREE.MathUtils.damp(blend, blendGoal, 2.6, dt)
      if (Math.abs(blend - blendGoal) < 0.002) blend = blendGoal
    }
    if (blend !== appliedBlend) applyBlend(blend)
    // Smooth the event-driven pointer first, then ease the camera toward it.
    // This avoids tiny discontinuities caused by irregular pointer event timing.
    const targetX = pointerActive ? pointerTarget.x : 0
    const targetY = pointerActive ? pointerTarget.y : 0
    const pointerDamping = reducedMotion ? 4 : 8
    pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, targetX, pointerDamping, dt)
    pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, targetY, pointerDamping, dt)
    const px = pointerSmooth.x
    const py = pointerSmooth.y
    goalPos.set(rest.x + px * 1.1 * amp, rest.y + py * 0.4 * amp, rest.z - Math.abs(px) * 0.15 * amp)
    goalLook.set(lookBase.x + px * 1.5 * amp, lookBase.y + py * 0.55 * amp, lookBase.z)
    camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, 4.2, dt)
    camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, 4.2, dt)
    camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, 3.6, dt)
    look.x = THREE.MathUtils.damp(look.x, goalLook.x, 5, dt)
    look.y = THREE.MathUtils.damp(look.y, goalLook.y, 5, dt)
    camera.lookAt(look)

    if (!reducedMotion) {
      updateGarments(t)
      updateDust(t)
      pendants.forEach((p, i) => {
        p.rotation.x = Math.sin(t * 0.55 + i * 1.7) * 0.006
        p.rotation.z = Math.sin(t * 0.43 + i * 2.3) * 0.008
      })
    }
    composer.render(dt)
  }

  // Only render while the hero is on screen.
  let visible = true
  let interactive = false
  let started = false
  let disposed = false
  const sync = () => renderer.setAnimationLoop(started && interactive && visible ? frameLoop : null)
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  io.observe(container)

  // Submit the actual postprocessing chain once, then wait without blocking the
  // main thread until the GPU has finished it. Keep this frame behind the door.
  const gl = renderer.getContext() as WebGL2RenderingContext
  let fence: WebGLSync | null = null
  let warmupFrame = 0
  const checkFirstFrame = () => {
    if (disposed) return
    const status = fence ? gl.clientWaitSync(fence, 0, 0) : gl.ALREADY_SIGNALED
    if (status === gl.TIMEOUT_EXPIRED) {
      warmupFrame = requestAnimationFrame(checkFirstFrame)
      return
    }
    if (fence) gl.deleteSync(fence)
    fence = null
    if (status === gl.WAIT_FAILED || gl.isContextLost()) {
      onError?.()
      return
    }
    started = true
    onReady?.()
    sync()
  }

  // Compile the same linear-color variants that RenderPass uses for the room.
  // Compiling against the screen instead would compile a second set on first draw.
  renderer.setRenderTarget(composer.readBuffer)
  const compiled = renderer.compileAsync(scene, camera)
  renderer.setRenderTarget(null)
  compiled.then(() => {
    if (disposed) return
    camera.position.copy(rest)
    look.copy(lookBase)
    frameLoop()
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    warmupFrame = requestAnimationFrame(checkFirstFrame)
  }).catch(() => { if (!disposed) onError?.() })

  return {
    startInteraction() {
      interactive = true
      sync()
    },
    setTheme(mode: ThemeMode) {
      if (mode === 'dark') ensureNightWindow()
      else ensureDayWindow()
      blendGoal = mode === 'dark' ? 1 : 0
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(warmupFrame)
      if (fence) gl.deleteSync(fence)
      renderer.setAnimationLoop(null)
      io.disconnect()
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('blur', resetPointer)
      document.removeEventListener('mouseleave', resetPointer)
      timer.dispose()
      const geometries = new Set<THREE.BufferGeometry>()
      const materials = new Set<THREE.Material>()
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        if (mesh.geometry) geometries.add(mesh.geometry)
        if (mesh.material) for (const m of [mesh.material].flat()) materials.add(m)
        if ('dispose' in obj && typeof obj.dispose === 'function') (obj as THREE.InstancedMesh).dispose()
      })
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
      bloom.dispose()
      vignette.dispose()
      composer.dispose()
      envTarget.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
