// Helpers for the Windows executable (PE format).

function headers(exe) {
  if (exe.length < 0x100 || exe.toString('ascii', 0, 2) !== 'MZ') throw new Error('Not a Windows executable (no MZ header)');
  const pe = exe.readUInt32LE(0x3c);
  if (exe.toString('binary', pe, pe + 4) !== 'PE\0\0') throw new Error('Not a Windows executable (no PE header)');
  const optional = pe + 24;
  const magic = exe.readUInt16LE(optional);
  const directories = optional + (magic === 0x20b ? 112 : 96);
  return { pe, directories, sections: exe.readUInt16LE(pe + 6), machine: exe.readUInt16LE(pe + 4), sectionTable: optional + exe.readUInt16LE(pe + 20) };
}

/** node.exe is signed; changing it breaks the signature, so remove it cleanly (the app is unsigned). */
export function removeSignature(exe) {
  const { directories } = headers(exe);
  const entry = directories + 4 * 8; // certificate table: file offset and size
  const offset = exe.readUInt32LE(entry);
  const size = exe.readUInt32LE(entry + 4);
  if (!offset || !size) return exe;
  exe.writeUInt32LE(0, entry);
  exe.writeUInt32LE(0, entry + 4);
  return offset + size >= exe.length - 8 ? exe.subarray(0, offset) : exe;
}

export function describe(exe) {
  const h = headers(exe);
  const names = Array.from({ length: h.sections }, (_, i) => exe.toString('ascii', h.sectionTable + i * 40, h.sectionTable + i * 40 + 8).replace(/\0+$/, ''));
  return {
    x64: h.machine === 0x8664,
    sections: names,
    signed: exe.readUInt32LE(h.directories + 32) !== 0,
  };
}
