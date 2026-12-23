const fs = require('fs');
const path = require('path');

/**
 * Unpacks a Dungeondraft .dungeondraft_pack (Godot PCK GDPC) file.
 * Usage: node tools/unpack_dd_pack.js <input.dungeondraft_pack> <output_dir>
 */
const inputPath = process.argv[2];
const outDir = process.argv[3] || './unpacked_pack';

if (!inputPath) {
  console.error('Uso: node tools/unpack_dd_pack.js <archivo.dungeondraft_pack> [carpeta_salida]');
  process.exit(1);
}

const fd = fs.openSync(inputPath, 'r');
const header = Buffer.alloc(88);
fs.readSync(fd, header, 0, 88, 0);

const magic = header.toString('ascii', 0, 4);
if (magic !== 'GDPC') {
  throw new Error('No es un archivo Godot PCK / Dungeondraft pack válido (magic: ' + magic + ')');
}

const formatVersion = header.readUInt32LE(4);
let pos = 20;
let fileBase = 0n;
if (formatVersion >= 2) {
  pos += 4; // flags
  fileBase = header.readBigUInt64LE(pos); pos += 8;
  pos += 16 * 4;
} else {
  pos += 16 * 4;
}

const countBuf = Buffer.alloc(4);
fs.readSync(fd, countBuf, 0, 4, pos);
pos += 4;
const fileCount = countBuf.readUInt32LE(0);

const entries = [];
for (let i = 0; i < fileCount; i++) {
  const lenBuf = Buffer.alloc(4);
  fs.readSync(fd, lenBuf, 0, 4, pos);
  pos += 4;
  const pathLen = lenBuf.readUInt32LE(0);

  const pathBuf = Buffer.alloc(pathLen);
  fs.readSync(fd, pathBuf, 0, pathLen, pos);
  pos += pathLen;
  const filePath = pathBuf.toString('utf8').replace(/\0+$/, '');

  const metaSize = formatVersion >= 2 ? 36 : 32;
  const metaBuf = Buffer.alloc(metaSize);
  fs.readSync(fd, metaBuf, 0, metaSize, pos);
  pos += metaSize;

  const offset = Number(metaBuf.readBigUInt64LE(0) + fileBase);
  const size = Number(metaBuf.readBigUInt64LE(8));
  entries.push({ filePath, offset, size });
}

fs.mkdirSync(outDir, { recursive: true });
for (const entry of entries) {
  const relPath = entry.filePath.replace(/^res:\/\//, '').replace(/^[/\\]+/, '');
  const destPath = path.join(outDir, relPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const buf = Buffer.alloc(entry.size);
  fs.readSync(fd, buf, 0, entry.size, entry.offset);
  fs.writeFileSync(destPath, buf);
}

fs.closeSync(fd);
console.log(`Extraídos ${entries.length} archivos en: ${outDir}`);
