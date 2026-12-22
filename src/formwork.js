import * as T from 'three/webgpu'
import { canvasMap } from './materials.js'

export function seeded(seed) {
  return (a = 0, b = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return a + (b - a) * seed / 4294967296
  }
}

// Layer coarse washes, aggregate and fine grain into one repeating texture.
export function grain(ctx, size, random, layers) {
  const layer = document.createElement('canvas')
  for (const [w, h, alpha] of layers) {
    layer.width = w
    layer.height = h
    const c = layer.getContext('2d')
    const pixels = c.createImageData(w, h)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = random(0, 255)
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
      pixels.data[i + 3] = 255
    }
    c.putImageData(pixels, 0, 0)
    ctx.globalAlpha = alpha
    ctx.drawImage(layer, 0, 0, size, size)
  }
  ctx.globalAlpha = 1
}

// All four skies use the same paper. Only the painted layers rotate.
let paper
export function skyMap() {
  if (paper) return paper
  const map = canvasMap(1536, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    grain(ctx, size, seeded(847), [
      [8, 8, 0.09],
      [64, 64, 0.06],
      [1536, 1536, 0.08],
    ])
  })
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  paper = map
  return map
}

let boards
export function boardMarks() {
  if (boards) return boards
  const random = seeded(275)
  const map = canvasMap(1024, (ctx, size) => {
    ctx.fillStyle = '#f7f5f2'
    ctx.fillRect(0, 0, size, size)
    grain(ctx, size, random, [[6, 6, 0.18], [256, 14, 0.23], [32, 36, 0.13], [512, 512, 0.34]])
    for (let x = 0; x < size; x += 128) {
      ctx.fillStyle = 'rgba(39,28,26,.6)'
      ctx.fillRect(x, 0, 3, size)
      ctx.fillStyle = 'rgba(255,255,255,.8)'
      ctx.fillRect(x + 3, 0, 2, size)
      for (let y = 0; y < size; y += 256) {
        ctx.fillStyle = 'rgba(37,27,23,' + random(0.01, 0.13) + ')'
        ctx.fillRect(x, y, 128, 256)
        for (const [dy, fill] of [[4, '#f5eadd'], [0, '#494041']]) {
          ctx.fillStyle = fill
          ctx.beginPath()
          ctx.arc(x + 64, y + 64 + dy, 7, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  })
  map.anisotropy = 8
  boards = map
  return boards
}
