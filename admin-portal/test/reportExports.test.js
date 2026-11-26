import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { buildCsv, buildXlsx, formatColumn } from '../src/utils/reportExports.js';

test('CSV export quotes fields and neutralizes formula-like strings', () => {
  const csv = buildCsv([
    { product_name: '=2+2', quantity: 3, amount: -4.5 },
    { product_name: 'Dress, "Blue"', quantity: 1, amount: 12 }
  ]);

  assert.equal(
    csv,
    '"Product Name","Quantity","Amount"\r\n"\'=2+2","3","-4.5"\r\n"Dress, ""Blue""","1","12"'
  );
});

test('XLSX export creates readable workbook XML with typed numbers and safe text', async () => {
  const workbook = await buildXlsx([
    ['Sales Summary', [
      { total_sales: '12.50', product_name: '=2+2', discount: -1.25, note: 'A & B' }
    ]]
  ]);
  const files = unzipSync(workbook);
  const xml = strFromU8(files['xl/worksheets/sheet1.xml']);

  assert.ok(files['[Content_Types].xml']);
  assert.ok(files['xl/workbook.xml']);
  assert.match(strFromU8(files['xl/workbook.xml']), /name="Sales Summary"/);
  assert.match(xml, /<c r="A2"><v>12\.5<\/v><\/c>/);
  assert.match(xml, /<c r="B2" t="inlineStr"><is><t xml:space="preserve">=2\+2<\/t>/);
  assert.match(xml, /<c r="C2"><v>-1\.25<\/v><\/c>/);
  assert.match(xml, /A &amp; B/);
});

test('report column labels use readable title casing', () => {
  assert.equal(formatColumn('total_sales'), 'Total Sales');
});
