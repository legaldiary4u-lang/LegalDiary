import { crc32, inflateRawSync } from 'node:zlib';
import { tooLarge, unreadable } from './errors.js';

/** Limits on what a spreadsheet may unpack to, far above what MAX_ROWS rows need. */
const MAX_EXPANDED_BYTES = 10 * 1024 * 1024;
const MAX_ENTRIES = 500;
const MAX_SHEET_ROW = 20_000;
const MAX_SHEET_COLUMN = 200;

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;

interface Entry { name: string; content: Buffer }

/**
 * The XLSX reader takes a file at its word: a small archive can unpack to gigabytes, and one cell in a
 * far corner makes it build every cell before it. Either ends the whole process. So the archive is
 * unpacked here within a budget, its cell positions are checked, and the reader only ever sees a new
 * archive holding exactly what was checked.
 */
export function boundedXlsx(file: Buffer): Buffer {
  let entries: Entry[];
  try {
    entries = unpack(file);
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') throw tooLarge('The spreadsheet holds too much data');
    // Anything else is a damaged archive: offsets outside the file, bad compressed data.
    if (error instanceof RangeError || (error as { code?: string }).code?.startsWith('Z_')) throw unreadable();
    throw error;
  }
  for (const entry of entries) checkCellPositions(entry.content);
  return pack(entries);
}

/** Reads the XML parts listed in the archive's directory. */
function unpack(file: Buffer): Entry[] {
  // The directory's closing record is 22 bytes, followed by a comment of at most 64 KB.
  let end = file.length - 22;
  const earliest = Math.max(0, end - 0xffff);
  while (end >= earliest && file.readUInt32LE(end) !== END) end--;
  if (end < earliest) throw unreadable();

  const count = file.readUInt16LE(end + 10);
  if (count > MAX_ENTRIES) throw tooLarge('The spreadsheet holds too much data');
  let at = file.readUInt32LE(end + 16);
  let budget = MAX_EXPANDED_BYTES;
  const entries: Entry[] = [];
  for (let i = 0; i < count; i++) {
    if (file.readUInt32LE(at) !== CENTRAL) throw unreadable();
    const method = file.readUInt16LE(at + 10);
    const size = file.readUInt32LE(at + 20);
    const nameLength = file.readUInt16LE(at + 28);
    const local = file.readUInt32LE(at + 42);
    const name = file.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
    // The reader only looks at these.
    if (!name.endsWith('.xml') && !name.endsWith('.xml.rels')) continue;

    if (file.readUInt32LE(local) !== LOCAL) throw unreadable();
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    const data = file.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw unreadable();
    // One byte of allowance keeps the limit valid when the budget is used up exactly.
    const content = method === 8 ? inflateRawSync(data, { maxOutputLength: budget + 1 }) : data;
    budget -= content.length;
    if (budget < 0) throw tooLarge('The spreadsheet holds too much data');
    entries.push({ name, content });
  }
  return entries;
}

/**
 * Every attribute the reader treats as a row or cell position: "r", with or without a prefix.
 * Anything it could read differently from this check (such as an escaped character) is refused.
 */
const POSITION = /(?<=[\s"'/])((?:[\w.\-:]*:)?r)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function checkCellPositions(content: Buffer) {
  const xml = new TextDecoder().decode(content);
  // Only sheets have cells. Other parts use "r" for unrelated things, such as colours in a theme.
  if (!xml.includes('sheetData')) return;
  for (const [, name, double, single] of xml.matchAll(POSITION)) {
    // The reader drops a prefix up to the first colon, except on a namespace declaration.
    if (name !== 'r' && (name.slice(name.indexOf(':') + 1) !== 'r' || name === 'xmlns:r')) continue;
    const position = /^([A-Z]{0,3})(\d{1,7})$/.exec(double ?? single);
    if (!position) throw unreadable();
    const column = Array.from(position[1]).reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
    if (Number(position[2]) > MAX_SHEET_ROW || column > MAX_SHEET_COLUMN) {
      throw tooLarge(`The sheet has cells beyond row ${MAX_SHEET_ROW} or column ${MAX_SHEET_COLUMN}. Delete the empty rows and columns and try again.`);
    }
  }
}

/** Writes the entries into a new archive, uncompressed, with true sizes. */
function pack(entries: Entry[]): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const { name, content } of entries) {
    const path = Buffer.from(name, 'utf8');
    const sum = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(content.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(path.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(content.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(path.length, 28);
    central.writeUInt32LE(offset, 42);
    files.push(local, path, content);
    directory.push(central, path);
    offset += local.length + path.length + content.length;
  }
  const listing = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(listing.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, listing, end]);
}
