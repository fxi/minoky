import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function canvasMap(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export function stoneMap() {
  return canvasMap(512, (ctx, size) => {
    ctx.fillStyle = '#eee'
    ctx.fillRect(0, 0, size, size)
    // Fine aggregate over several scales of mottling.
    for (const n of [8, 32, 128, 512]) {
      const layer = document.createElement('canvas')
      layer.width = layer.height = n
      const c = layer.getContext('2d')
      const image = c.createImageData(n, n)
      for (let i = 0; i < image.data.length; i += 4) {
        const b = Math.random() * 125 + 130
        image.data.set([b, b, b, 255], i)
      }
      c.putImageData(image, 0, 0)
      ctx.globalAlpha = n === 512 ? 0.36 : 0.12
      ctx.drawImage(layer, 0, 0, size, size)
    }
  })
}

export function gradient(ctx, size, stops) {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  stops.forEach(([at, color]) => g.addColorStop(at, color))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
}

export const glowMap = canvasMap(128, (ctx, size) =>
  gradient(ctx, size, [
    [0, '#fff'],
    [0.23, '#ffffff99'],
    [0.55, '#ffffff39'],
    [1, '#ffffff00'],
  ])
)
export function flat(map, size, opacity, color = 0xffffff) {
  const material = new T.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(size, size), material)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
export function halo(parent, position, size, color, intensity) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      opacity: intensity,
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    })
  )
  sprite.position.set(...position)
  sprite.scale.setScalar(size)
  parent.add(sprite)
  return sprite
}

// Build a real aperture with a semicircular intrados across the full depth.
export function arch(width, height, opening, spring, depth, segments = 24) {
  const r = opening / 2,
    w = width / 2
  const shape = new T.Shape()
  shape.moveTo(-w, 0)
  shape.lineTo(-r, 0)
  shape.lineTo(-r, spring)
  shape.absarc(0, spring, r, Math.PI, 0, true)
  shape.lineTo(r, 0)
  shape.lineTo(w, 0)
  shape.lineTo(w, height)
  shape.lineTo(-w, height)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: segments,
  }).translate(0, 0, -depth / 2)
}

const wall = ['#3b3a3c', '#232124', '#7a787e']
// Bake face lighting, vertical falloff and world-space stone UVs once. All
// stationary pieces then share one draw call, including the arch interiors.
export function masonry(root, map = stoneMap(), brightness = 1, shade) {
  const material = new T.MeshBasicMaterial({ vertexColors: true, map })
  const pieces = []
  function place(geo, x, y, z, palette = wall, moving = false) {
    if (geo.index) geo = geo.toNonIndexed()
    const { position, normal, uv } = geo.attributes
    const colors = []
    const [front, side, top] = palette.map((h) => new T.Color(h))
    for (let i = 0; i < position.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(position, i)
      const n = new T.Vector3().fromBufferAttribute(normal, i)
      const up = n.y > 0.6
      const color = up ? top.clone() : side.clone().lerp(front, Math.abs(n.z))
      if (n.y < -0.05) color.multiplyScalar(0.52)
      if (shade) shade(color, v, n, palette, x, y, z)
      colors.push(color.r * brightness, color.g * brightness, color.b * brightness)
      const u = Math.abs(n.x) > 0.5 ? v.z + z : v.x + x
      uv.setXY(i, u / 3.12, (Math.abs(n.y) > 0.6 ? v.z + z : v.y + y) / 3.12)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    if (moving) {
      const obj = new T.Mesh(geo, material)
      obj.position.set(x, y, z)
      root.add(obj)
      return obj
    }
    pieces.push(geo.translate(x, y, z))
  }
  function block(x, y, z, w, h, d, palette, moving) {
    return place(new T.BoxGeometry(w, h, d), x, y, z, palette, moving)
  }
  function finish() {
    root.add(new T.Mesh(mergeGeometries(pieces), material))
    pieces.forEach((g) => g.dispose())
  }
  return { place, block, finish }
}

// Grip meshes have their own geometry but often share a material with
// the building. Tint only the grip, preserving its baked light and shade.
export function gripFeedback(grip) {
  const graphite = new T.Color(0x555459)
  const tint = []
  grip.traverse((mesh) => {
    if (!mesh.isMesh) return
    const colors = mesh.geometry.attributes.color
    if (colors) {
      const base = colors.array.slice()
      const neutral = base.map((v) => 0.055 + 0.03 * v)
      tint.push((t) => {
        for (let i = 0; i < base.length; i++)
          colors.array[i] = base[i] + (neutral[i] - base[i]) * t
        colors.needsUpdate = true
      })
    } else {
      const base = mesh.material.color.clone()
      tint.push((t) => mesh.material.color.copy(base).lerp(graphite, t))
    }
  })
  let last = 0
  return (latch) => {
    const depth = Math.round((latch?.depth ?? 0) * 100) / 100
    if (last !== depth) {
      for (const update of tint) update(depth)
      last = depth
    }
    return depth + 0.42 * Math.sin(Math.PI * (latch?.press ?? 0))
  }
}
