export function formatColumn(value) {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function csvCell(value) {
  const text = String(value ?? '');
  const safeText = typeof value === 'string' && /^[\s]*[=+\-@]/.test(text)
    ? `'${text}`
    : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export function buildCsv(rows) {
  if (!rows.length) throw new Error('There is no data to export.');

  const columns = Object.keys(rows[0]);
  return [
    columns.map(formatColumn).map(csvCell).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(','))
  ].join('\r\n');
}

function escapeXml(value) {
  const cleanText = Array.from(String(value ?? ''))
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || code >= 32;
    })
    .join('');
  return cleanText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function excelColumn(index) {
  let name = '';
  let value = index + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function worksheetXml(rows) {
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const dataRows = [
    columns.map(formatColumn),
    ...rows.map((row) => columns.map((column) => row[column] ?? ''))
  ];
  const numericColumn = (column) =>
    /^(total|amount|sales|profit|cost|quantity|transactions|count|discount|tax|expenses|stock|value|reorder|average|subtotal|refund|units)(_|$)/i
      .test(column);
  const xmlRows = dataRows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const address = `${excelColumn(columnIndex)}${rowIndex + 1}`;
      const key = columns[columnIndex];
      const numericValue = typeof value === 'number'
        ? value
        : numericColumn(key || '') &&
          typeof value === 'string' &&
          /^-?(?:\d+|\d*\.\d+)$/.test(value)
          ? Number(value)
          : null;

      if (rowIndex > 0 && numericValue !== null && Number.isFinite(numericValue)) {
        return `<c r="${address}"><v>${numericValue}</v></c>`;
      }

      return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
    }).join('');
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join('');
  const lastColumn = excelColumn(Math.max(columns.length - 1, 0));
  const lastRow = Math.max(dataRows.length, 1);
  const dimension = `${lastColumn}1:${lastColumn}${lastRow}`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<dimension ref="${dimension}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetData>${xmlRows}</sheetData>
${columns.length ? `<autoFilter ref="A1:${lastColumn}${lastRow}"/>` : ''}
<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
</worksheet>`;
}

export async function buildXlsx(sheets) {
  const { strToU8, zipSync } = await import('fflate');
  const workbookSheets = sheets.map(([name, rows], index) => ({
    name: name.slice(0, 31),
    rows,
    index: index + 1
  }));
  const relationships = workbookSheets.map(({ index }) =>
    `<Relationship Id="rId${index}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index}.xml"/>`
  ).join('');
  const entries = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${workbookSheets.map(({ index }) => `<Override PartName="/xl/worksheets/sheet${index}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${workbookSheets.map(({ name, index }) => `<sheet name="${escapeXml(name)}" sheetId="${index}" r:id="rId${index}"/>`).join('')}</sheets>
</workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}</Relationships>`,
    ...Object.fromEntries(workbookSheets.map(({ index, rows }) => [
      `xl/worksheets/sheet${index}.xml`,
      worksheetXml(rows)
    ]))
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([name, content]) => [name, strToU8(content)])
    ),
    { level: 6 }
  );
}
