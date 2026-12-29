import fs from 'node:fs/promises';
import path from 'node:path';

/** Entry representing a relative archive path and its raw bytes for zero-dependency ZIP creation. */
export interface ZipEntryInput {
  readonly name: string;
  readonly data: Buffer;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }

  return table;
})();

const crc32 = (buf: Buffer): number => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    const idx = (c ^ (buf[i] ?? 0)) & 0xff;
    c = (CRC_TABLE[idx] ?? 0) ^ (c >>> 8);
  }

  return (c ^ 0xffffffff) >>> 0;
};

/** Builds a valid standard Store-mode ZIP buffer (used directly for Tizen `.wgt` and webOS staging bundles). */
export const buildStoreZipArchive = (entries: ReadonlyArray<ZipEntryInput>): Buffer => {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const checksum = crc32(entry.data);
    const size = entry.data.length;

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt32LE(checksum, 14);

    localHdr.writeUInt32LE(size, 18);
    localHdr.writeUInt32LE(size, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);

    localParts.push(localHdr, nameBuf, entry.data);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);

    centralHdr.writeUInt32LE(checksum, 16);
    centralHdr.writeUInt32LE(size, 20);
    centralHdr.writeUInt32LE(size, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt32LE(offset, 42);

    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + size;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);

  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralBuf, eocd]);
};

const collectFiles = async (rootDir: string, currentDir = rootDir): Promise<ZipEntryInput[]> => {
  const results: ZipEntryInput[] = [];
  const dirEntries = await fs.readdir(currentDir, { withFileTypes: true });
  dirEntries.sort((a, b) => a.name.localeCompare(b.name));

  for (const item of dirEntries) {
    const fullPath = path.join(currentDir, item.name);
    if (item.isDirectory()) {
      results.push(...(await collectFiles(rootDir, fullPath)));
    } else if (item.isFile()) {
      results.push({ name: path.relative(rootDir, fullPath), data: await fs.readFile(fullPath) });
    }
  }

  return results;
};

/** Packages a composed Smart TV target directory into a sideloadable `.wgt` (Tizen) or `.zip` (webOS staging) archive. */
export const packageTvTargetDirectory = async (
  sourceDir: string,
  archivePath: string,
): Promise<{ readonly archivePath: string; readonly fileCount: number; readonly bytes: number }> => {
  const files = await collectFiles(sourceDir);
  if (files.length === 0) {
    throw new Error(`packageTvTargetDirectory: no files found in ${sourceDir}`);
  }

  const archiveBuffer = buildStoreZipArchive(files);
  await fs.mkdir(path.dirname(archivePath), { recursive: true });
  await fs.writeFile(archivePath, archiveBuffer);

  return { archivePath, fileCount: files.length, bytes: archiveBuffer.length };
};
