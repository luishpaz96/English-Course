// LAN IPv4 detection. Private ranges first: 192.168.*, 10.*, 172.16–31.*
import os from 'node:os';
import path from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

function rank(ip) {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
  if (ip.startsWith('169.254.')) return 9;
  return 3;
}

/** Candidate addresses students may reach, best first: [{ ip, name }]. */
export function lanInterfaces(interfaces = os.networkInterfaces()) {
  const found = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const net of list || []) {
      if (net.family !== 'IPv4' && net.family !== 4) continue;
      if (net.internal) continue;
      // Virtual adapters (Docker, VPNs, VMs) are almost never what students can reach.
      const virtual = /^(docker|veth|br-|virbr|vmnet|vboxnet|utun|tun|tap)|virtual|vethernet|vpn|hamachi|radmin|zerotier|tailscale|vmware/i.test(name)
        || net.address.startsWith('192.168.56.'); // VirtualBox's host-only network
      found.push({ ip: net.address, name, score: rank(net.address) + (virtual ? 5 : 0) });
    }
  }
  found.sort((a, b) => a.score - b.score);
  // A 169.254 address means "no network" on that adapter; only offer it when there is nothing else.
  const real = found.filter((f) => !f.ip.startsWith('169.254.'));
  return (real.length ? real : found).map(({ ip, name }) => ({ ip, name }));
}

export const lanAddresses = (interfaces) => lanInterfaces(interfaces).map((f) => f.ip);

/** The teacher's chosen address goes first; the choice is remembered in the data folder. */
export function addressBook(dataDir, found = lanInterfaces()) {
  const file = path.join(dataDir, 'settings.json');
  const read = () => { try { return JSON.parse(readFileSync(file, 'utf8')) || {}; } catch { return {}; } };
  let chosen = read().address;
  const list = () => [...found].sort((a, b) => (b.ip === chosen) - (a.ip === chosen));
  return {
    list,
    ips: () => list().map((f) => f.ip),
    choose(ip) {
      if (!found.some((f) => f.ip === ip)) return false;
      chosen = ip;
      try {
        mkdirSync(dataDir, { recursive: true });
        writeFileSync(file, JSON.stringify({ ...read(), address: ip }));
      } catch (err) { console.error('Could not remember the address:', err.message); }
      return true;
    },
  };
}
