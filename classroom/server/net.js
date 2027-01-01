// LAN IPv4 detection. Private ranges first: 192.168.*, 10.*, 172.16–31.*
import os from 'node:os';

function rank(ip) {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
  if (ip.startsWith('169.254.')) return 9;
  return 3;
}

export function lanAddresses(interfaces = os.networkInterfaces()) {
  const found = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const net of list || []) {
      if (net.family !== 'IPv4' && net.family !== 4) continue;
      if (net.internal) continue;
      // Virtual adapters (Docker, VPNs, VMs) are almost never what students can reach.
      const virtual = /^(docker|veth|br-|virbr|vmnet|vboxnet|utun|tun|tap)|virtual|vethernet/i.test(name);
      found.push({ ip: net.address, score: rank(net.address) + (virtual ? 5 : 0) });
    }
  }
  return found.sort((a, b) => a.score - b.score).map((f) => f.ip);
}
