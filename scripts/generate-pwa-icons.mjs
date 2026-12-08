import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const brandDir = resolve(projectRoot, 'assets/brand')
const publicDir = resolve(projectRoot, 'public')
const markPath = resolve(brandDir, 'mark-transparent.png')
const maskableMarkPath = resolve(brandDir, 'mark-maskable.png')
const faviconSvgPath = resolve(brandDir, 'favicon.svg')
const logoSvgPath = resolve(brandDir, 'logo.svg')

const CREAM = '#f7efe3'
const DARK = '#0e1013'
const BRAND_RED = '#e63946'
const WARM_SHADOW = '#50322a'

async function renderPlate({ size, output, background, contentRatio, mode, source = markPath }) {
    const target = Math.round(size * contentRatio)
    const mark = await sharp(source)
        .trim()
        .resize({ width: target, height: target, fit: 'inside' })
        .png()
        .toBuffer()
    const meta = await sharp(mark).metadata()
    const left = Math.round((size - meta.width) / 2)
    const top = Math.round((size - meta.height) / 2)
    const base64 = mark.toString('base64')
    const filter = mode === 'glow'
        ? `<filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
             <feDropShadow dx="0" dy="0" stdDeviation="${size * 0.045}" flood-color="${BRAND_RED}" flood-opacity="0.35" />
           </filter>`
        : `<filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
             <feDropShadow dx="0" dy="${size * 0.012}" stdDeviation="${size * 0.025}" flood-color="${WARM_SHADOW}" flood-opacity="0.22" />
           </filter>`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
        <rect width="${size}" height="${size}" fill="${background}" />
        <defs>${filter}</defs>
        <image href="data:image/png;base64,${base64}" x="${left}" y="${top}" width="${meta.width}" height="${meta.height}" filter="url(#shadow)" />
    </svg>`
    await sharp(Buffer.from(svg)).png().toFile(output)
    console.info(`generated ${output}`)
}

async function renderSquareMark(size, output) {
    const mark = await sharp(markPath)
        .trim()
        .resize({ width: size, height: size, fit: 'inside' })
        .png()
        .toBuffer()
    const meta = await sharp(mark).metadata()
    await sharp({
        create: {
            width: size,
            height: size,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
    })
        .composite([{ input: mark, left: Math.round((size - meta.width) / 2), top: Math.round((size - meta.height) / 2) }])
        .png()
        .toFile(output)
    console.info(`generated ${output}`)
}

async function renderFavicon(size, output) {
    await sharp(faviconSvgPath, { density: 384 }).resize(size, size).png().toFile(output)
    console.info(`generated ${output}`)
}

function pngToIco(images) {
    const header = Buffer.alloc(6)
    header.writeUInt16LE(0, 0)
    header.writeUInt16LE(1, 2)
    header.writeUInt16LE(images.length, 4)
    const entries = []
    let offset = 6 + 16 * images.length
    for (const { size, buffer } of images) {
        const entry = Buffer.alloc(16)
        entry.writeUInt8(size >= 256 ? 0 : size, 0)
        entry.writeUInt8(size >= 256 ? 0 : size, 1)
        entry.writeUInt8(0, 2)
        entry.writeUInt8(0, 3)
        entry.writeUInt16LE(1, 4)
        entry.writeUInt16LE(32, 6)
        entry.writeUInt32LE(buffer.length, 8)
        entry.writeUInt32LE(offset, 12)
        entries.push(entry)
        offset += buffer.length
    }
    return Buffer.concat([header, ...entries, ...images.map((image) => image.buffer)])
}

mkdirSync(resolve(publicDir, 'brand'), { recursive: true })

await renderPlate({
    size: 512,
    output: resolve(publicDir, 'pwa-512x512.png'),
    background: CREAM,
    contentRatio: 0.78,
    mode: 'shadow',
})
await renderPlate({
    size: 192,
    output: resolve(publicDir, 'pwa-192x192.png'),
    background: CREAM,
    contentRatio: 0.78,
    mode: 'shadow',
})
await renderPlate({
    size: 512,
    output: resolve(publicDir, 'maskable-512x512.png'),
    background: CREAM,
    contentRatio: 0.74,
    mode: 'shadow',
    source: maskableMarkPath,
})
await renderPlate({
    size: 180,
    output: resolve(publicDir, 'apple-touch-icon.png'),
    background: CREAM,
    contentRatio: 0.76,
    mode: 'shadow',
})
await renderPlate({
    size: 512,
    output: resolve(publicDir, 'brand/icon-dark-512.png'),
    background: DARK,
    contentRatio: 0.78,
    mode: 'glow',
})
for (const size of [96, 128, 192, 512]) {
    await renderSquareMark(size, resolve(publicDir, `brand/mark-${size}.png`))
}

const faviconSizes = [16, 32, 48]
const faviconImages = []
for (const size of faviconSizes) {
    const output = resolve(publicDir, `favicon-${size}x${size}.png`)
    await renderFavicon(size, output)
    faviconImages.push({ size, buffer: readFileSync(output) })
}
writeFileSync(resolve(publicDir, 'favicon.ico'), pngToIco(faviconImages))
console.info(`generated ${resolve(publicDir, 'favicon.ico')}`)

copyFileSync(faviconSvgPath, resolve(publicDir, 'favicon.svg'))
copyFileSync(logoSvgPath, resolve(publicDir, 'brand/logo.svg'))
console.info('copied favicon.svg and brand/logo.svg')
