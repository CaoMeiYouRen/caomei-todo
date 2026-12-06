import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pkg from 'pngjs'

const { PNG } = pkg
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const background = [230, 57, 70, 255]
const foreground = [255, 255, 255, 255]

function distanceToSegment(px, py, start, end) {
    const [x1, y1] = start
    const [x2, y2] = end
    const dx = x2 - x1
    const dy = y2 - y1
    const lengthSquared = dx * dx + dy * dy
    if (lengthSquared === 0) {
        return Math.hypot(px - x1, py - y1)
    }
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared))
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function drawIcon(size) {
    const png = new PNG({ width: size, height: size })
    const stroke = size * 0.075
    const points = [
        [size * 0.29, size * 0.52],
        [size * 0.44, size * 0.67],
        [size * 0.74, size * 0.35],
    ]

    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const index = (size * y + x) * 4
            const edge = Math.min(x, y, size - 1 - x, size - 1 - y)
            const inBackground = edge >= 0
            const color = inBackground ? background : [0, 0, 0, 0]
            png.data[index] = color[0]
            png.data[index + 1] = color[1]
            png.data[index + 2] = color[2]
            png.data[index + 3] = color[3]

            const distance = Math.min(
                distanceToSegment(x, y, points[0], points[1]),
                distanceToSegment(x, y, points[1], points[2]),
            )
            if (distance <= stroke / 2) {
                png.data[index] = foreground[0]
                png.data[index + 1] = foreground[1]
                png.data[index + 2] = foreground[2]
                png.data[index + 3] = foreground[3]
            }
        }
    }
    return PNG.sync.write(png)
}

const outputs = [
    ['public/pwa-192x192.png', 192],
    ['public/pwa-512x512.png', 512],
    ['public/apple-touch-icon.png', 180],
    ['public/favicon-32x32.png', 32],
]

for (const [relativePath, size] of outputs) {
    writeFileSync(resolve(projectRoot, relativePath), drawIcon(size))
    console.info(`generated ${relativePath}`)
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="caomei-todo">
  <rect width="64" height="64" rx="12" fill="#e63946"/>
  <path d="M18 33.5 28 43 47 22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`
writeFileSync(resolve(projectRoot, 'public/favicon.svg'), svg)
console.info('generated public/favicon.svg')
