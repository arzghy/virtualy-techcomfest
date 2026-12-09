import * as THREE from 'three'

type DamaskColors = {
  base: string
  light: string
  shade: string
}

const TILE = 512

/** One symmetric damask medallion, drawn around (x, y). */
function drawMotif(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  for (const side of [1, -1]) {
    ctx.save()
    ctx.scale(side, 1)

    // outer scrolling leaf
    ctx.beginPath()
    ctx.moveTo(0, -96)
    ctx.bezierCurveTo(34, -78, 66, -46, 52, -8)
    ctx.bezierCurveTo(42, 18, 72, 44, 90, 26)
    ctx.bezierCurveTo(102, 10, 82, -8, 70, 6)
    ctx.lineWidth = 7
    ctx.stroke()

    // inner petal
    ctx.beginPath()
    ctx.moveTo(0, -58)
    ctx.bezierCurveTo(26, -36, 30, 2, 0, 34)
    ctx.closePath()
    ctx.fill()

    // lower acanthus leaf
    ctx.beginPath()
    ctx.moveTo(0, 44)
    ctx.bezierCurveTo(24, 52, 52, 74, 34, 104)
    ctx.bezierCurveTo(20, 86, 10, 70, 0, 76)
    ctx.closePath()
    ctx.fill()

    // side tendril and bud
    ctx.beginPath()
    ctx.moveTo(30, -30)
    ctx.quadraticCurveTo(72, -64, 62, -92)
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(62, -98, 7, 11, 0.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // central finial
  ctx.beginPath()
  ctx.ellipse(0, -112, 7, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(0, 4, 9, 20, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawRosette(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save()
  ctx.translate(x, y)
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2)
    ctx.beginPath()
    ctx.ellipse(0, -r, r * 0.38, r * 0.8, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function paintPattern(ctx: CanvasRenderingContext2D, fill: string, stroke: string) {
  ctx.fillStyle = fill
  ctx.strokeStyle = stroke
  ctx.lineCap = 'round'
  // half-drop lattice: wraps seamlessly on both axes
  const medallions: [number, number][] = [
    [TILE / 2, TILE / 2],
    [0, 0],
    [TILE, 0],
    [0, TILE],
    [TILE, TILE],
  ]
  for (const [x, y] of medallions) drawMotif(ctx, x, y, 1.05)
  const rosettes: [number, number][] = [
    [TILE / 2, 0],
    [TILE / 2, TILE],
    [0, TILE / 2],
    [TILE, TILE / 2],
  ]
  for (const [x, y] of rosettes) drawRosette(ctx, x, y, 16)
}

function canvas(size = TILE) {
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is unavailable')
  return { el, ctx }
}

/** Tone-on-tone damask wallpaper: a color map plus a matching bump map for the embossed weave. */
export function createDamaskTextures(colors: DamaskColors, anisotropy: number) {
  const color = canvas()
  color.ctx.fillStyle = colors.base
  color.ctx.fillRect(0, 0, TILE, TILE)

  // soft shade offset gives the motif a woven, slightly raised edge
  color.ctx.save()
  color.ctx.translate(2, 3)
  color.ctx.globalAlpha = 0.16
  paintPattern(color.ctx, colors.shade, colors.shade)
  color.ctx.restore()
  color.ctx.globalAlpha = 0.3
  paintPattern(color.ctx, colors.light, colors.light)
  color.ctx.globalAlpha = 1

  // faint fabric grain
  const grain = color.ctx.getImageData(0, 0, TILE, TILE)
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 7
    grain.data[i] += n
    grain.data[i + 1] += n
    grain.data[i + 2] += n
  }
  color.ctx.putImageData(grain, 0, 0)

  const bump = canvas()
  bump.ctx.fillStyle = '#000'
  bump.ctx.fillRect(0, 0, TILE, TILE)
  bump.ctx.filter = 'blur(1.5px)'
  paintPattern(bump.ctx, '#fff', '#fff')

  const map = new THREE.CanvasTexture(color.el)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.CanvasTexture(bump.el)
  for (const tex of [map, bumpMap]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = anisotropy
  }
  return { map, bumpMap }
}

/** Morning street seen through the boutique window. */
export function createWindowViewTexture(mode: 'day' | 'night' = 'day') {
  const night = mode === 'night'
  const w = 1024
  const h = 768
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')!
  let seed = night ? 7 : 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  // sky: soft sunrise haze by day, deep navy with a lit horizon at night
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  if (night) {
    sky.addColorStop(0, '#050A18')
    sky.addColorStop(0.6, '#13224A')
    sky.addColorStop(1, '#2B3F73')
  } else {
    sky.addColorStop(0, '#8FCDF3')
    sky.addColorStop(0.55, '#CFE8F1')
    sky.addColorStop(1, '#FBEBD6')
  }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  if (night) {
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`
      const r = rnd() < 0.1 ? 1.8 : 1
      ctx.fillRect(rnd() * w, rnd() * h * 0.55, r, r)
    }
  }
  // sun (low, warm) or moon
  const gx = w * 0.82
  const gy = h * (night ? 0.14 : 0.2)
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, w * (night ? 0.28 : 0.55))
  glow.addColorStop(0, night ? 'rgba(190,210,255,0.55)' : 'rgba(255,238,205,0.95)')
  glow.addColorStop(1, night ? 'rgba(190,210,255,0)' : 'rgba(255,238,205,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  if (night) {
    ctx.fillStyle = '#F3F6FF'
    ctx.beginPath()
    ctx.arc(gx, gy, 26, 0, Math.PI * 2)
    ctx.fill()
  }

  const windowsOn = (x: number, top: number, width: number, cols: number) => {
    const gap = width / cols
    for (let c = 0; c < cols; c++) {
      for (let row = top + 52; row < h - 30; row += 92) {
        const wx = x + c * gap + gap * 0.28
        if (night) {
          const lit = rnd() < 0.45
          ctx.fillStyle = lit ? `rgba(255,${190 + rnd() * 40},${110 + rnd() * 50},0.95)` : 'rgba(20,34,68,0.9)'
          ctx.fillRect(wx, row, gap * 0.44, 56)
        } else {
          ctx.fillStyle = 'rgba(111,168,232,0.55)'
          ctx.fillRect(wx, row, gap * 0.44, 56)
          ctx.fillStyle = 'rgba(255,255,255,0.7)'
          ctx.fillRect(x + c * gap + gap * 0.24, row + 58, gap * 0.52, 5)
        }
      }
    }
  }
  // stone facades across the street
  const facade = (x: number, top: number, width: number, tone: string, cols: number) => {
    ctx.fillStyle = tone
    ctx.fillRect(x, top, width, h - top)
    ctx.fillStyle = night ? 'rgba(0,0,0,0.18)' : 'rgba(29,53,87,0.06)'
    for (let row = top + 34; row < h; row += 26) ctx.fillRect(x, row, width, 2)
    windowsOn(x, top, width, cols)
  }
  facade(-20, 210, 300, night ? '#16264A' : '#F1EADF', 3)
  facade(560, 160, 520, night ? '#1B2D55' : '#F7F3EC', 5)

  // rounded corner tower
  ctx.fillStyle = night ? '#223664' : '#FFFFFF'
  ctx.beginPath()
  ctx.moveTo(280, h)
  ctx.lineTo(280, 150)
  ctx.quadraticCurveTo(420, 96, 560, 150)
  ctx.lineTo(560, h)
  ctx.fill()
  ctx.fillStyle = night ? 'rgba(0,0,0,0.25)' : 'rgba(29,53,87,0.07)'
  ctx.fillRect(280, 150, 40, h)
  for (let row = 200; row < h - 40; row += 96) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = night
        ? rnd() < 0.5
          ? 'rgba(255,205,130,0.95)'
          : 'rgba(20,34,68,0.9)'
        : 'rgba(111,168,232,0.5)'
      ctx.fillRect(330 + c * 58, row, 30, 60)
    }
    ctx.fillStyle = night ? 'rgba(10,18,40,0.6)' : 'rgba(207,239,242,0.9)'
    ctx.fillRect(300, row + 66, 240, 8)
  }

  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Vertical falloff used for the light washes under each floating shelf. */
export function createGlowTexture() {
  const w = 256
  const h = 128
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')!
  // elliptical falloff from the shelf edge, so no hard sides
  ctx.translate(w / 2, 0)
  ctx.scale(w / 2, h)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.4)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(-1, 0, 2, 1)
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Soft contact shadow blob. */
export function createContactShadowTexture() {
  const size = 128
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(29,53,87,0.45)')
  g.addColorStop(1, 'rgba(29,53,87,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Linear falloff used as fake ambient occlusion where walls meet floor and ceiling. */
export function createEdgeShadowTexture() {
  const el = document.createElement('canvas')
  el.width = 4
  el.height = 128
  const ctx = el.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, 'rgba(29,53,87,0.42)')
  g.addColorStop(0.35, 'rgba(29,53,87,0.14)')
  g.addColorStop(1, 'rgba(29,53,87,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 4, 128)
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Round, soft sprite for floating dust. */
export function createDotTexture() {
  const size = 32
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.4, 'rgba(255,255,255,0.5)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Tight pile noise; used as a bump map on carpet and rug. */
export function createPileTexture() {
  const size = 256
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')!
  const img = ctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      // fine random pile plus a faint woven row structure
      const v = 128 + (Math.random() - 0.5) * 120 + Math.sin(y * 1.6) * 18
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(el)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Ice-blue wool rug with a navy and cornflower double border. */
export function createRugTexture() {
  const scale = 0.75
  const baseW = 1024
  const baseH = 704
  const w = Math.round(baseW * scale)
  const h = Math.round(baseH * scale)
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')!
  ctx.save()
  ctx.scale(scale, scale)
  ctx.fillStyle = '#DCEFF1'
  ctx.fillRect(0, 0, baseW, baseH)

  // quiet diamond lattice in the field
  ctx.strokeStyle = 'rgba(111,168,232,0.22)'
  ctx.lineWidth = 3
  const step = 88
  for (let x = -baseH; x < baseW + baseH; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + baseH, baseH)
    ctx.moveTo(x, baseH)
    ctx.lineTo(x + baseH, 0)
    ctx.stroke()
  }

  const border = (inset: number, width: number, color: string) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.strokeRect(inset, inset, baseW - inset * 2, baseH - inset * 2)
  }
  border(22, 34, '#1D3557')
  border(58, 8, '#6FA8E8')
  border(78, 3, '#1D3557')
  ctx.restore()

  const img = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Plain-weave fabric: alternating warp and weft ridges, used as a cloth bump map. */
export function createWeaveTexture() {
  const size = 128
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const cell = 4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / cell)
      const cy = Math.floor(y / cell)
      const over = (cx + cy) % 2 === 0
      // each thread is rounded across its width, the one on top sits higher
      const across = over ? (x % cell) / (cell - 1) : (y % cell) / (cell - 1)
      const v = (over ? 170 : 110) + Math.sin(across * Math.PI) * 60 + (Math.random() - 0.5) * 30
      const i = (y * size + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(el)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Pebbled leather grain: soft cellular bumps, used as a bump map on bags and shoes. */
export function createGrainTexture() {
  const size = 128
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')!
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 400; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const r = 1 + Math.random() * 2
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(255,255,255,0.45)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(el)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}
