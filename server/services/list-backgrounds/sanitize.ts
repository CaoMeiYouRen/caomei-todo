import type { BackgroundImage } from './index'

/**
 * 去除上传图片的元数据（EXIF / XMP / IPTC / 文本块），保留像素数据不重新编码，
 * 避免画质损失与解码炸弹风险。格式无法识别时原样返回。
 */

const JPEG_APP1 = 0xe1
const JPEG_APP13 = 0xed
const JPEG_COM = 0xfe
const JPEG_SOS = 0xda
const JPEG_EOI = 0xd9
const EXIF_HEADER = Buffer.from('Exif\0\0', 'ascii')
const XMP_HEADER = Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'ascii')

/**
 * JPEG：逐段复制，丢弃携带元数据的 APP1（Exif / XMP）、APP13（IPTC）与 COM 段。
 */
export function stripJpegMetadata(buffer: Buffer): Buffer {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
        return buffer
    }
    const parts: Buffer[] = [buffer.subarray(0, 2)]
    let offset = 2
    while (offset + 4 <= buffer.length) {
        if (buffer[offset] !== 0xff) {
            // 段结构损坏：剩余内容原样保留，避免破坏图片。
            parts.push(buffer.subarray(offset))
            return Buffer.concat(parts)
        }
        const marker = buffer[offset + 1]!
        if (marker === JPEG_SOS || marker === JPEG_EOI) {
            parts.push(buffer.subarray(offset))
            return Buffer.concat(parts)
        }
        // 无长度的独立标记（RSTn / TEM）。
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
            parts.push(buffer.subarray(offset, offset + 2))
            offset += 2
            continue
        }
        const length = buffer.readUInt16BE(offset + 2)
        if (length < 2 || offset + 2 + length > buffer.length) {
            parts.push(buffer.subarray(offset))
            return Buffer.concat(parts)
        }
        const segment = buffer.subarray(offset, offset + 2 + length)
        const payload = buffer.subarray(offset + 4, offset + 2 + length)
        const metadata = marker === JPEG_COM
            || marker === JPEG_APP13
            || (marker === JPEG_APP1 && (payload.subarray(0, EXIF_HEADER.length).equals(EXIF_HEADER)
                || payload.subarray(0, XMP_HEADER.length).equals(XMP_HEADER)))
        if (!metadata) {
            parts.push(segment)
        }
        offset += 2 + length
    }
    parts.push(buffer.subarray(offset))
    return Buffer.concat(parts)
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tIME', 'tEXt', 'zTXt', 'iTXt'])

/**
 * PNG：整块丢弃 eXIf / tIME 与文本块，其余块顺序不变。
 */
export function stripPngMetadata(buffer: Buffer): Buffer {
    if (buffer.length < PNG_SIGNATURE.length || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
        return buffer
    }
    const parts: Buffer[] = [buffer.subarray(0, 8)]
    let offset = 8
    while (offset + 12 <= buffer.length) {
        const length = buffer.readUInt32BE(offset)
        const type = buffer.toString('ascii', offset + 4, offset + 8)
        const end = offset + 12 + length
        if (end > buffer.length) {
            parts.push(buffer.subarray(offset))
            return Buffer.concat(parts)
        }
        if (!PNG_METADATA_CHUNKS.has(type)) {
            parts.push(buffer.subarray(offset, end))
        }
        offset = end
        if (type === 'IEND') {
            break
        }
    }
    if (offset < buffer.length) {
        parts.push(buffer.subarray(offset))
    }
    return Buffer.concat(parts)
}

const WEBP_METADATA_CHUNKS = new Set(['EXIF', 'XMP '])

/**
 * WebP：丢弃 EXIF / XMP 块并重写 RIFF 长度，保持容器有效。
 */
export function stripWebpMetadata(buffer: Buffer): Buffer {
    if (buffer.length < 12 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
        return buffer
    }
    const parts: Buffer[] = []
    let offset = 12
    while (offset + 8 <= buffer.length) {
        const type = buffer.toString('ascii', offset, offset + 4)
        const size = buffer.readUInt32LE(offset + 4)
        const end = offset + 8 + size + (size % 2)
        if (end > buffer.length) {
            parts.push(buffer.subarray(offset))
            break
        }
        if (!WEBP_METADATA_CHUNKS.has(type)) {
            parts.push(buffer.subarray(offset, Math.min(end, buffer.length)))
        }
        offset = end
    }
    if (offset < buffer.length) {
        parts.push(buffer.subarray(offset))
    }
    const body = Buffer.concat(parts)
    const header = Buffer.alloc(12)
    header.write('RIFF', 0, 'ascii')
    header.writeUInt32LE(body.length + 4, 4)
    header.write('WEBP', 8, 'ascii')
    return Buffer.concat([header, body])
}

/**
 * 按嗅探结果选择剥离器；未知格式原样返回。
 */
export function stripImageMetadata(buffer: Buffer, image: Pick<BackgroundImage, 'ext'>): Buffer {
    if (image.ext === 'jpg') {
        return stripJpegMetadata(buffer)
    }
    if (image.ext === 'png') {
        return stripPngMetadata(buffer)
    }
    if (image.ext === 'webp') {
        return stripWebpMetadata(buffer)
    }
    return buffer
}
