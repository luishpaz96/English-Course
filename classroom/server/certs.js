// Self-signed HTTPS certificate, generated on first run and reused afterwards.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { X509Certificate } from 'node:crypto';
import path from 'node:path';
import selfsigned from 'selfsigned';

/** Was the certificate made for exactly these LAN addresses? */
function sameAddresses(cert, ips) {
  const listed = [...(cert.subjectAltName || '').matchAll(/IP Address:([\d.]+)/g)].map((m) => m[1]);
  const wanted = new Set(['127.0.0.1', ...ips]);
  return listed.length === wanted.size && listed.every((ip) => wanted.has(ip));
}

export async function loadCertificate(dataDir, ips = []) {
  const dir = path.join(dataDir, 'certs');
  const keyFile = path.join(dir, 'key.pem');
  const certFile = path.join(dir, 'cert.pem');
  try {
    const key = readFileSync(keyFile, 'utf8');
    const cert = readFileSync(certFile, 'utf8');
    const parsed = new X509Certificate(cert);
    if (new Date(parsed.validTo) > new Date(Date.now() + 86_400_000) && sameAddresses(parsed, ips)) return { key, cert };
  } catch { /* no usable certificate yet */ }

  const altNames = [
    { type: 2, value: 'localhost' },
    ...[...new Set(['127.0.0.1', ...ips])].map((ip) => ({ type: 7, ip })),
  ];
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'Saturday English Classroom' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate: new Date(Date.now() + 820 * 86_400_000), // Apple rejects longer-lived certificates
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames },
    ],
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(keyFile, pems.private, { mode: 0o600 });
  writeFileSync(certFile, pems.cert);
  return { key: pems.private, cert: pems.cert };
}
