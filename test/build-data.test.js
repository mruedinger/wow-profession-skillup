import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../scripts/build-data.mjs';

test('parseCsv: quotes, doubled quotes, commas and CRLF', () => {
  const rows = parseCsv('Name_lang,ID\r\n"Smelt Iron",3307\r\n"Say ""hi"", then go",5\r\nLil\' Smoky,7\r\n');
  assert.deepEqual(rows, [
    { Name_lang: 'Smelt Iron', ID: '3307' },
    { Name_lang: 'Say "hi", then go', ID: '5' },
    { Name_lang: "Lil' Smoky", ID: '7' },
  ]);
});

test('parseCsv: no trailing newline', () => {
  assert.deepEqual(parseCsv('a,b\n1,2'), [{ a: '1', b: '2' }]);
});
