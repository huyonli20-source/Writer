import { formatForPublish } from './publishFormat';

export interface ExportChapterInput {
  chapter_num: number;
  title: string;
  content: string;
}

export interface ExportBookInput {
  bookTitle: string;
  authorLabel?: string;
  chapters: ExportChapterInput[];
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const UTF8_ENCODER = new TextEncoder();

export function utf8Bytes(str: string): Uint8Array {
  return UTF8_ENCODER.encode(str);
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeExportFilename(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'novelforge-book';
}

// IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let j = 0; j < 8; j += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure-TS PKWARE ZIP builder (Store method 0, CRC-32 IEEE 802.3, UTF-8 flag bit 11).
 * Zero external dependencies — works in browser, Workers, and Node.
 */
export function createZipBytes(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Bytes(entry.name);
    const data = entry.data;
    const checksum = crc32(data);
    const size = data.length;

    // Local file header (30 bytes + name length)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // General purpose bit flag (UTF-8)
    lv.setUint16(8, 0, true); // Compression method: 0 (Store)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + name length)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory file header signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed to extract
    cv.setUint16(8, 0x0800, true); // General purpose bit flag (UTF-8)
    cv.setUint16(10, 0, true); // Compression method: 0 (Store)
    cv.setUint16(12, 0, true); // Mod time
    cv.setUint16(14, 0x5421, true); // Mod date
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal file attributes
    cv.setUint32(38, 0, true); // External file attributes
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const centralDirOffset = offset;

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true); // Disk number
  ev.setUint16(6, 0, true); // Disk where central directory starts
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, centralDirOffset, true);
  ev.setUint16(20, 0, true); // Comment length

  const totalLen = offset + centralDirSize + eocd.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

function normalizeChapterHeading(ch: ExportChapterInput): string {
  const cleanTitle = ch.title.trim().replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '').trim();
  return cleanTitle ? `Chương ${ch.chapter_num}: ${cleanTitle}` : `Chương ${ch.chapter_num}`;
}

function normalizeLines(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''));
}

/**
 * 1. Plain Text export (.txt) using `formatForPublish`.
 */
export function buildTxtExport(input: ExportBookInput): string {
  const blocks = input.chapters.map((ch) =>
    formatForPublish(ch.chapter_num, ch.title, ch.content),
  );
  if (input.chapters.length > 1 && input.bookTitle.trim()) {
    const header = [
      input.bookTitle.trim(),
      input.authorLabel?.trim() ? `Tác giả: ${input.authorLabel.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return `${header}\n\n${'='.repeat(32)}\n\n${blocks.join('\n\n' + '-'.repeat(24) + '\n\n')}`;
  }
  return blocks.join('\n\n' + '-'.repeat(24) + '\n\n');
}

/**
 * 2. Markdown export (.md).
 */
export function buildMarkdownExport(input: ExportBookInput): string {
  const parts: string[] = [];
  if (input.bookTitle.trim()) {
    parts.push(`# ${input.bookTitle.trim()}`);
    if (input.authorLabel?.trim()) {
      parts.push(`*Tác giả: ${input.authorLabel.trim()}*`);
    }
  }
  for (const ch of input.chapters) {
    const heading = normalizeChapterHeading(ch);
    const body = normalizeLines(ch.content).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    parts.push(body ? `## ${heading}\n\n${body}` : `## ${heading}`);
  }
  return parts.join('\n\n');
}

/**
 * 3. EPUB 3 builder (Apple Books / Google Play Books / Moon+ / ReadEra / Calibre).
 * First entry is ALWAYS uncompressed `mimetype` = `application/epub+zip`.
 */
export function buildEpubBytes(input: ExportBookInput): Uint8Array {
  const bookTitle = input.bookTitle.trim() || 'NovelForge Book';
  const author = input.authorLabel?.trim() || 'NovelForge Author';
  const bookUuid = `urn:uuid:novelforge-${sanitizeExportFilename(bookTitle)}`;
  const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const stylesheet = [
    'body { font-family: Georgia, serif; line-height: 1.7; margin: 1em; color: #1c1917; }',
    'h1 { font-size: 1.35em; margin: 1.2em 0 0.8em; text-align: center; }',
    'p { margin: 0 0 0.75em; text-indent: 1.2em; text-align: justify; }',
    'hr.scene-break { border: 0; text-align: center; margin: 1.4em 0; }',
    'hr.scene-break::after { content: "* * *"; letter-spacing: 0.4em; color: #78716c; }',
    'nav ol { list-style: decimal; padding-left: 1.4em; }',
    'nav li { margin: 0.4em 0; }',
  ].join('\n');

  const chapterItems = input.chapters.map((ch, idx) => {
    const fileId = `ch-${String(idx + 1).padStart(3, '0')}`;
    const href = `${fileId}.xhtml`;
    const heading = normalizeChapterHeading(ch);
    const lines = normalizeLines(ch.content);
    const bodyHtmlParts: string[] = [];
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^\*{3,}$/.test(trimmed) || /^-{3,}$/.test(trimmed)) {
        bodyHtmlParts.push('  <hr class="scene-break"/>');
      } else {
        bodyHtmlParts.push(`  <p>${escapeXml(trimmed)}</p>`);
      }
    }
    const xhtml = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<!DOCTYPE html>',
      '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="vi" lang="vi">',
      '<head>',
      '  <meta charset="utf-8"/>',
      `  <title>${escapeXml(heading)}</title>`,
      '  <link rel="stylesheet" type="text/css" href="styles.css"/>',
      '</head>',
      '<body>',
      `  <h1>${escapeXml(heading)}</h1>`,
      ...bodyHtmlParts,
      '</body>',
      '</html>',
    ].join('\n');
    return { fileId, href, heading, xhtml };
  });

  const navXhtml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!DOCTYPE html>',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi" lang="vi">',
    '<head>',
    '  <meta charset="utf-8"/>',
    `  <title>Mục lục - ${escapeXml(bookTitle)}</title>`,
    '  <link rel="stylesheet" type="text/css" href="styles.css"/>',
    '</head>',
    '<body>',
    '  <nav epub:type="toc" id="toc">',
    '    <h1>Mục lục</h1>',
    '    <ol>',
    ...chapterItems.map(
      (item) => `      <li><a href="${item.href}">${escapeXml(item.heading)}</a></li>`,
    ),
    '    </ol>',
    '  </nav>',
    '</body>',
    '</html>',
  ].join('\n');

  const tocNcx = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">',
    '  <head>',
    `    <meta name="dtb:uid" content="${escapeXml(bookUuid)}"/>`,
    '    <meta name="dtb:depth" content="1"/>',
    '  </head>',
    `  <docTitle><text>${escapeXml(bookTitle)}</text></docTitle>`,
    '  <navMap>',
    ...chapterItems.map(
      (item, idx) =>
        `    <navPoint id="np-${idx + 1}" playOrder="${idx + 1}"><navLabel><text>${escapeXml(item.heading)}</text></navLabel><content src="${item.href}"/></navPoint>`,
    ),
    '  </navMap>',
    '</ncx>',
  ].join('\n');

  const contentOpf = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">',
    '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">',
    `    <dc:identifier id="bookid">${escapeXml(bookUuid)}</dc:identifier>`,
    `    <dc:title>${escapeXml(bookTitle)}</dc:title>`,
    `    <dc:creator>${escapeXml(author)}</dc:creator>`,
    '    <dc:language>vi</dc:language>',
    `    <meta property="dcterms:modified">${modifiedIso}</meta>`,
    '  </metadata>',
    '  <manifest>',
    '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '    <item id="css" href="styles.css" media-type="text/css"/>',
    ...chapterItems.map(
      (item) =>
        `    <item id="${item.fileId}" href="${item.href}" media-type="application/xhtml+xml"/>`,
    ),
    '  </manifest>',
    '  <spine toc="ncx">',
    ...chapterItems.map((item) => `    <itemref idref="${item.fileId}"/>`),
    '  </spine>',
    '</package>',
  ].join('\n');

  const containerXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">',
    '  <rootfiles>',
    '    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>',
    '  </rootfiles>',
    '</container>',
  ].join('\n');

  const entries: ZipEntry[] = [
    { name: 'mimetype', data: utf8Bytes('application/epub+zip') },
    { name: 'META-INF/container.xml', data: utf8Bytes(containerXml) },
    { name: 'OEBPS/styles.css', data: utf8Bytes(stylesheet) },
    { name: 'OEBPS/nav.xhtml', data: utf8Bytes(navXhtml) },
    { name: 'OEBPS/toc.ncx', data: utf8Bytes(tocNcx) },
    { name: 'OEBPS/content.opf', data: utf8Bytes(contentOpf) },
    ...chapterItems.map((item) => ({
      name: `OEBPS/${item.href}`,
      data: utf8Bytes(item.xhtml),
    })),
  ];

  return createZipBytes(entries);
}

/**
 * 4. DOCX (OOXML WordprocessingML) builder.
 */
export function buildDocxBytes(input: ExportBookInput): Uint8Array {
  const bookTitle = input.bookTitle.trim() || 'NovelForge Book';
  const author = input.authorLabel?.trim() || '';

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '  <Default Extension="xml" ContentType="application/xml"/>',
    '  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
    '</Types>',
  ].join('\n');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
    '</Relationships>',
  ].join('\n');

  const documentRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '</Relationships>',
  ].join('\n');

  const stylesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
    '  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">',
    '    <w:name w:val="Normal"/>',
    '    <w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="24"/></w:rPr>',
    '    <w:pPr><w:spacing w:after="120" w:line="320" w:lineRule="auto"/></w:pPr>',
    '  </w:style>',
    '  <w:style w:type="paragraph" w:styleId="Heading1">',
    '    <w:name w:val="heading 1"/>',
    '    <w:basedOn w:val="Normal"/>',
    '    <w:pPr><w:spacing w:before="240" w:after="160"/><w:jc w:val="center"/></w:pPr>',
    '    <w:rPr><w:b/><w:sz w:val="32"/></w:rPr>',
    '  </w:style>',
    '  <w:style w:type="paragraph" w:styleId="Title">',
    '    <w:name w:val="Title"/>',
    '    <w:basedOn w:val="Normal"/>',
    '    <w:pPr><w:spacing w:before="360" w:after="180"/><w:jc w:val="center"/></w:pPr>',
    '    <w:rPr><w:b/><w:sz w:val="40"/></w:rPr>',
    '  </w:style>',
    '</w:styles>',
  ].join('\n');

  const bodyNodes: string[] = [];

  if (input.chapters.length > 1) {
    bodyNodes.push(
      `    <w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(bookTitle)}</w:t></w:r></w:p>`,
    );
    if (author) {
      bodyNodes.push(
        `    <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">Tác giả: ${escapeXml(author)}</w:t></w:r></w:p>`,
      );
    }
    bodyNodes.push('    <w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  }

  input.chapters.forEach((ch, idx) => {
    if (idx > 0) {
      bodyNodes.push('    <w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }
    const heading = normalizeChapterHeading(ch);
    bodyNodes.push(
      `    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(heading)}</w:t></w:r></w:p>`,
    );
    const lines = normalizeLines(ch.content);
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^\*{3,}$/.test(trimmed) || /^-{3,}$/.test(trimmed)) {
        bodyNodes.push(
          '    <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>* * *</w:t></w:r></w:p>',
        );
      } else {
        bodyNodes.push(
          `    <w:p><w:r><w:t xml:space="preserve">${escapeXml(trimmed)}</w:t></w:r></w:p>`,
        );
      }
    }
  });

  const documentXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
    '  <w:body>',
    ...bodyNodes,
    '    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>',
    '  </w:body>',
    '</w:document>',
  ].join('\n');

  return createZipBytes([
    { name: '[Content_Types].xml', data: utf8Bytes(contentTypesXml) },
    { name: '_rels/.rels', data: utf8Bytes(rootRelsXml) },
    { name: 'word/_rels/document.xml.rels', data: utf8Bytes(documentRelsXml) },
    { name: 'word/styles.xml', data: utf8Bytes(stylesXml) },
    { name: 'word/document.xml', data: utf8Bytes(documentXml) },
  ]);
}

export function downloadBlobFile(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
