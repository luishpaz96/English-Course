// A small ZIP writer (UTF-8 names), so packaging needs no external program.
import { closeSync, openSync, readFileSync, readdirSync, writeSync } from 'node:fs';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const STORED = /\.(mp3|zip|png|jpg)$/i; // already compressed

function* walk(dir, prefix) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    const name = `${prefix}${entry.name}`;
    if (entry.isDirectory()) yield* walk(full, `${name}/`);
    else yield { full, name };
  }
}

/** Zip a folder, keeping the folder itself as the top level. */
export function zipFolder(folder, target) {
  const out = openSync(target, 'w');
  const directory = [];
  let offset = 0;
  const write = (buffer) => { writeSync(out, buffer); offset += buffer.length; };
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  for (const { full, name } of walk(folder, `${path.basename(folder)}/`)) {
    const data = readFileSync(full);
    const method = STORED.test(name) ? 0 : 8;
    const body = method ? deflateRawSync(data, { level: 9 }) : data;
    const label = Buffer.from(name.normalize('NFC'), 'utf8');
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); // version needed
    common.writeUInt16LE(0x0800, 2); // UTF-8 names
    common.writeUInt16LE(method, 4);
    common.writeUInt16LE(time, 6);
    common.writeUInt16LE(date, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(body.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(label.length, 22);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // made by: Unix, so the mode below is honoured
    common.copy(central, 6);
    central.writeUInt32LE((0o100755 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    directory.push(central, label);
    const local = Buffer.alloc(4);
    local.writeUInt32LE(0x04034b50, 0);
    write(Buffer.concat([local, common, label]));
    write(body);
  }

  const start = offset;
  write(Buffer.concat(directory));
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(offset - start, 12);
  end.writeUInt32LE(start, 16);
  write(end);
  closeSync(out);
  return { files: directory.length / 2, bytes: offset };
}
