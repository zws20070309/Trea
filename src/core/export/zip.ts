export interface ZipEntry {
  name: string
  data: Uint8Array
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

class Writer {
  private chunks: Uint8Array[] = []
  length = 0

  push(bytes: Uint8Array): void {
    this.chunks.push(bytes)
    this.length += bytes.length
  }

  u16(value: number): void {
    this.push(new Uint8Array([value & 0xff, (value >>> 8) & 0xff]))
  }

  u32(value: number): void {
    this.push(
      new Uint8Array([
        value & 0xff,
        (value >>> 8) & 0xff,
        (value >>> 16) & 0xff,
        (value >>> 24) & 0xff,
      ]),
    )
  }

  blob(): Blob {
    const parts: BlobPart[] = this.chunks.map(
      (chunk) => chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer,
    )
    return new Blob(parts, { type: 'application/zip' })
  }
}

/** 最小 ZIP 写入器：仅 store（不压缩），足够存放文本与 CSV */
export function createZip(entries: ZipEntry[]): Blob {
  const writer = new Writer()
  const central: { name: Uint8Array; crc: number; size: number; offset: number }[] = []

  for (const entry of entries) {
    const nameBytes = utf8(entry.name)
    const crc = crc32(entry.data)
    const offset = writer.length

    writer.u32(0x04034b50)
    writer.u16(20)
    writer.u16(0x0800)
    writer.u16(0)
    writer.u16(0)
    writer.u16(0)
    writer.u32(crc)
    writer.u32(entry.data.length)
    writer.u32(entry.data.length)
    writer.u16(nameBytes.length)
    writer.u16(0)
    writer.push(nameBytes)
    writer.push(entry.data)

    central.push({ name: nameBytes, crc, size: entry.data.length, offset })
  }

  const centralStart = writer.length
  for (const item of central) {
    writer.u32(0x02014b50)
    writer.u16(20)
    writer.u16(20)
    writer.u16(0x0800)
    writer.u16(0)
    writer.u16(0)
    writer.u16(0)
    writer.u32(item.crc)
    writer.u32(item.size)
    writer.u32(item.size)
    writer.u16(item.name.length)
    writer.u16(0)
    writer.u16(0)
    writer.u16(0)
    writer.u16(0)
    writer.u32(0)
    writer.u32(item.offset)
    writer.push(item.name)
  }

  const centralSize = writer.length - centralStart
  writer.u32(0x06054b50)
  writer.u16(0)
  writer.u16(0)
  writer.u16(central.length)
  writer.u16(central.length)
  writer.u32(centralSize)
  writer.u32(centralStart)
  writer.u16(0)

  return writer.blob()
}
