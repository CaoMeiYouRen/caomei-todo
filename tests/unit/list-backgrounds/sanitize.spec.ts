import { describe, expect, it } from 'vitest'
import {
    stripImageMetadata,
    stripJpegMetadata,
    stripPngMetadata,
    stripWebpMetadata,
} from '../../../server/services/list-backgrounds/sanitize'

function jpegSegment(marker: number, payload: Buffer): Buffer {
    const header = Buffer.alloc(4)
    header[0] = 0xff
    header[1] = marker
    header.writeUInt16BE(payload.length + 2, 2)
    return Buffer.concat([header, payload])
}

function pngChunk(type: string, data: Buffer): Buffer {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length, 0)
    const crc = Buffer.alloc(4)
    return Buffer.concat([length, Buffer.from(type, 'ascii'), data, crc])
}

function webpChunk(type: string, data: Buffer): Buffer {
    const head = Buffer.alloc(8)
    head.write(type, 0, 'ascii')
    head.writeUInt32LE(data.length, 4)
    const body = data.length % 2 === 1 ? Buffer.concat([data, Buffer.from([0])]) : data
    return Buffer.concat([head, body])
}

function buildJpeg(extra: Buffer[]): Buffer {
    return Buffer.concat([
        Buffer.from([0xff, 0xd8]),
        ...extra,
        jpegSegment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'binary')),
        jpegSegment(0xda, Buffer.from([0x01, 0x02, 0x03])),
        Buffer.from([0xff, 0xd9]),
    ])
}

function buildPng(extra: Buffer[]): Buffer {
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk('IHDR', Buffer.from([1, 2, 3, 4])),
        ...extra,
        pngChunk('IDAT', Buffer.from([9, 9, 9])),
        pngChunk('IEND', Buffer.alloc(0)),
    ])
}

function buildWebp(extra: Buffer[]): Buffer {
    const body = Buffer.concat([webpChunk('VP8 ', Buffer.from([1, 2, 3])), ...extra])
    const head = Buffer.alloc(12)
    head.write('RIFF', 0, 'ascii')
    head.writeUInt32LE(body.length + 4, 4)
    head.write('WEBP', 8, 'ascii')
    return Buffer.concat([head, body])
}

describe('背景图元数据剥离', () => {
    it('JPEG 去掉 Exif / XMP / IPTC / 注释，保留图像段', () => {
        const exif = jpegSegment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), Buffer.from([0x2a, 0x00])]))
        const xmp = jpegSegment(0xe1, Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'ascii'), Buffer.from('<x/>', 'ascii')]))
        const iptc = jpegSegment(0xed, Buffer.from('Photoshop 3.0\0', 'ascii'))
        const comment = jpegSegment(0xfe, Buffer.from('GPS 31.2,121.5', 'ascii'))
        const source = buildJpeg([exif, xmp, iptc, comment])
        const output = stripJpegMetadata(source)
        expect(output.includes(Buffer.from('Exif\0\0', 'ascii'))).toBe(false)
        expect(output.includes(Buffer.from('adobe.com/xap', 'ascii'))).toBe(false)
        expect(output.includes(Buffer.from('Photoshop 3.0', 'ascii'))).toBe(false)
        expect(output.includes(Buffer.from('GPS 31.2', 'ascii'))).toBe(false)
        expect(output.includes(Buffer.from('JFIF', 'ascii'))).toBe(true)
        expect(output.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]))
        expect(output.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]))
        expect(output.length).toBeLessThan(source.length)
    })

    it('PNG 去掉 eXIf / tIME / 文本块，保留 IHDR 与 IDAT 顺序', () => {
        const source = buildPng([
            pngChunk('eXIf', Buffer.from([0x01, 0x02])),
            pngChunk('tIME', Buffer.from([0x07, 0xea, 1, 1, 0, 0, 0])),
            pngChunk('tEXt', Buffer.from('Author\0someone', 'binary')),
        ])
        const output = stripPngMetadata(source)
        expect(output.toString('ascii')).not.toContain('eXIf')
        expect(output.toString('ascii')).not.toContain('tEXt')
        expect(output.toString('ascii')).not.toContain('tIME')
        const types = output.toString('ascii')
        expect(types.indexOf('IHDR')).toBeLessThan(types.indexOf('IDAT'))
        expect(output.subarray(0, 8)).toEqual(source.subarray(0, 8))
    })

    it('WebP 去掉 EXIF / XMP 块并重写 RIFF 长度', () => {
        const source = buildWebp([
            webpChunk('EXIF', Buffer.from([1, 2, 3, 4])),
            webpChunk('XMP ', Buffer.from('xmp-data', 'ascii')),
        ])
        const output = stripWebpMetadata(source)
        expect(output.toString('ascii')).not.toContain('EXIF')
        expect(output.toString('ascii')).not.toContain('XMP ')
        expect(output.readUInt32LE(4)).toBe(output.length - 8)
        expect(output.toString('ascii', 0, 4)).toBe('RIFF')
        expect(output.toString('ascii', 8, 12)).toBe('WEBP')
    })

    it('无法识别的格式原样返回', () => {
        const buffer = Buffer.from('not-an-image')
        expect(stripImageMetadata(buffer, { ext: 'jpg' })).toBe(buffer)
        expect(stripJpegMetadata(buffer)).toBe(buffer)
        expect(stripPngMetadata(buffer)).toBe(buffer)
        expect(stripWebpMetadata(buffer)).toBe(buffer)
    })
})
