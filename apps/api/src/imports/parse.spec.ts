import { sheetXml, workbook, xlsx, zip } from '../../test/xlsx.js';
import { parseFile } from './parse.js';
import { boundedXlsx } from './xlsx-guard.js';

const csv = (text: string) => parseFile(Buffer.from(text));
const status = async (file: Buffer) => parseFile(file).then(() => 200, (e: { getStatus(): number }) => e.getStatus());
const cell = (attributes: string) => workbook(sheetXml(`<row r="1"><c r="A1" t="inlineStr"><is><t>h</t></is></c></row><row><c ${attributes} t="inlineStr"><is><t>x</t></is></c></row>`));

describe('reading a file', () => {
  it.each([[','], [';'], ['\t']])('detects the %j separator, a byte order mark and quoted values', async (d) => {
    const table = await csv(`﻿Title${d}Court\r\n"Rao, A; v ""State"""${d}HC\r\n`);
    expect(table.headers).toEqual(['Title', 'Court']);
    expect(table.rows).toEqual([{ number: 2, cells: ['Rao, A; v "State"', 'HC'] }]);
  });

  it('keeps spreadsheet row numbers across blank rows and a title gap', async () => {
    const table = await csv('\n,,\nTitle,Court,,\nA,B\n\n,,\nC\n');
    expect(table.headers).toEqual(['Title', 'Court']);
    expect(table.rows.map((r) => r.number)).toEqual([4, 7]);
  });

  it('reads text, numbers, dates and times from a workbook', async () => {
    const table = await parseFile(xlsx([['Title', 'Date', 'Time', 'No'], ['A', { date: '2099-01-05' }, { time: '10:30' }, 7]]));
    expect(table.headers).toEqual(['Title', 'Date', 'Time', 'No']);
    expect(table.rows[0].cells).toEqual(['A', new Date('2099-01-05T00:00:00Z'), new Date('1899-12-30T10:30:00Z'), 7]);
  });

  it.each([
    ['empty', Buffer.alloc(0), 400],
    ['header only', Buffer.from('a,b\n'), 400],
    ['old Excel', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1]), 400],
    ['not UTF-8', Buffer.from([0x61, 0x2c, 0xff, 0xfe, 0x0a]), 400],
    ['binary', Buffer.from('a\0b\n1'), 400],
    ['an open quote', Buffer.from('a,b\n"never closed,1\n'), 400],
    ['a broken archive', Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(100, 7)]), 400],
    ['a cut-off workbook', xlsx([['a'], ['b']]).subarray(0, 300), 400],
    ['a zip that is no workbook', zip({ 'a.txt': 'hello' }), 400],
    ['over 2 MB', Buffer.alloc(2 * 1024 * 1024 + 1, 97), 413],
    ['too many rows', Buffer.from(`a\n${'x\n'.repeat(1001)}`), 413],
    ['too many columns', Buffer.from(`${'h,'.repeat(51)}\n${'x,'.repeat(51)}\n`), 413],
    ['an archive that unpacks too large', workbook(sheetXml(' '.repeat(11 * 1024 * 1024))), 413],
    ['a far row and column', cell('r="XFD1048576"'), 413],
    ['a far row', cell('r="A1048576"'), 413],
    ['a far column', cell('r="ZZ2"'), 413],
    ['a far row element', workbook(sheetXml('<row r="999999"><c r="A1"/></row>')), 413],
    ['a prefixed far cell', cell('x:r="XFD1048576"'), 413],
    ['a second position attribute', cell('r="A2" r="XFD1048576"'), 413],
    ['single quotes', cell("r='XFD1048576'"), 413],
    ['an escaped position', cell('r="&#88;FD1048576"'), 400],
  ])('refuses %s', async (_name, file, expected) => {
    expect(await status(file)).toBe(expected);
  });

  it('accepts exactly 1000 rows and cells at the limits', async () => {
    expect((await csv(`a\n${'x\n'.repeat(1000)}`)).rows).toHaveLength(1000);
    // The guard's own limit is column 200 (GR), above the 50 columns a table may have.
    expect(() => boundedXlsx(cell('r="GR20000"'))).not.toThrow();
    expect(() => boundedXlsx(cell('r="GS2"'))).toThrow('beyond row');
    expect(() => boundedXlsx(cell('r="A20001"'))).toThrow('beyond row');
    expect(await status(cell('r="B2"'))).toBe(200);
  });

  it('never repeats file contents in an error', async () => {
    const error = await csv('a,b\n"Client Name,1\n').catch((e: Error) => e.message);
    expect(error).not.toContain('Client');
  });
});
