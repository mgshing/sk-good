import { unzipSync, zipSync } from 'fflate';

export interface ZipArchive {
  names: string[];
  entries: Record<string, Uint8Array>;
}

const decoder = new TextDecoder('utf-8');
const encoder = new TextEncoder();

export function readZip(bytes: Uint8Array): ZipArchive {
  const raw = unzipSync(bytes);
  const names = Object.keys(raw);
  const entries: Record<string, Uint8Array> = {};
  for (const name of names) entries[name] = raw[name];
  return { names, entries };
}

export function writeZip(archive: ZipArchive): Uint8Array {
  const payload: Record<string, Uint8Array> = {};
  const seen = new Set<string>();
  for (const name of archive.names) {
    if (seen.has(name)) continue;
    seen.add(name);
    const data = archive.entries[name];
    if (data) payload[name] = data;
  }
  for (const name of Object.keys(archive.entries)) {
    if (seen.has(name)) continue;
    payload[name] = archive.entries[name];
  }
  return zipSync(payload, { level: 6 });
}

export function readText(archive: ZipArchive, name: string): string | null {
  const data = archive.entries[name];
  if (!data) return null;
  return decoder.decode(data);
}

export function writeText(archive: ZipArchive, name: string, text: string): void {
  if (!archive.entries[name]) archive.names.push(name);
  archive.entries[name] = encoder.encode(text);
}

export function findEntry(archive: ZipArchive, suffix: string): string | null {
  for (const name of archive.names) {
    if (name.endsWith(suffix)) return name;
  }
  return null;
}
