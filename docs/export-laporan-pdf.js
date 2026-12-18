const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const DOCS_DIR = __dirname;
const SOURCE_MD = path.join(DOCS_DIR, 'LAPORAN_GAMEHUB.md');
const OUTPUT_HTML = path.join(DOCS_DIR, 'LAPORAN_GAMEHUB.html');
const DEFAULT_PDF = path.join(DOCS_DIR, 'LAPORAN_GAMEHUB_DRAFT.pdf');

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInline(text) {
  const codeSpans = [];
  let out = escapeHtml(text).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSpans.push(`<code>${code}</code>`) - 1;
    return `@@CODESPAN_${idx}@@`;
  });
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/@@CODESPAN_(\d+)@@/g, (_, idx) => codeSpans[Number(idx)]);
  return out;
}

function isTableSeparator(line) {
  return /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(line);
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => formatInline(cell.trim()));
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      html.push('<hr />');
      i += 1;
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawTitle = headingMatch[2].trim();
      const cls = level === 2 && rawTitle.startsWith('Bab ') ? ' class="chapter-heading"' : '';
      html.push(`<h${level}${cls}>${formatInline(rawTitle)}</h${level}>`);
      i += 1;
      continue;
    }

    if (line.trim().startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      html.push(`<blockquote class="meta-box">${quoteLines.map((q) => formatInline(q)).join('<br />')}</blockquote>`);
      continue;
    }

    if (line.trim().startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    if (line.trim().startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
      html.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]) || /^\s{2,}\d+\.\s+/.test(lines[i]))) {
        if (/^\s*[-*]\s+/.test(lines[i])) {
          items.push(formatInline(lines[i].replace(/^\s*[-*]\s+/, '')));
        } else {
          const prev = items.pop() || '';
          items.push(`${prev}<div class="sub-item">${formatInline(lines[i].trim())}</div>`);
        }
        i += 1;
      }
      html.push(`<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && (/^\s*\d+\.\s+/.test(lines[i]) || /^\s+[-*]\s+/.test(lines[i]))) {
        if (/^\s*\d+\.\s+/.test(lines[i])) {
          items.push(formatInline(lines[i].replace(/^\s*\d+\.\s+/, '')));
        } else {
          const prev = items.pop() || '';
          items.push(`${prev}<div class="sub-item">• ${formatInline(lines[i].replace(/^\s+[-*]\s+/, ''))}</div>`);
        }
        i += 1;
      }
      html.push(`<ol>${items.map((item) => `<li>${item}</li>`).join('')}</ol>`);
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length
      && lines[i].trim()
      && !/^---+$/.test(lines[i].trim())
      && !/^#{1,4}\s+/.test(lines[i])
      && !lines[i].trim().startsWith('>')
      && !lines[i].trim().startsWith('|')
      && !/^\s*[-*]\s+/.test(lines[i])
      && !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(formatInline(lines[i].trim()));
      i += 1;
    }
    html.push(`<p>${paraLines.join(' ')}</p>`);
  }

  return html.join('\n');
}

function buildFullHtml(bodyHtml) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Pengembangan Aplikasi - GameHub</title>
  <style>
    @page { size: A4; margin: 18mm 18mm 20mm 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      font-size: 10.5pt;
      line-height: 1.55;
      color: #1e293b;
      margin: 0;
      padding: 0;
    }
    h1 {
      font-size: 18pt;
      color: #0f3d91;
      margin: 0 0 6pt 0;
      line-height: 1.25;
    }
    h2 {
      font-size: 13.5pt;
      color: #0f3d91;
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 4pt;
      margin: 18pt 0 8pt 0;
      page-break-after: avoid;
    }
    h3 {
      font-size: 11.2pt;
      color: #0f172a;
      margin: 12pt 0 6pt 0;
      page-break-after: avoid;
    }
    p { margin: 0 0 8pt 0; text-align: justify; }
    ul, ol { margin: 4pt 0 10pt 0; padding-left: 18pt; }
    li { margin-bottom: 4pt; }
    .sub-item { margin-left: 12pt; margin-top: 2pt; color: #334155; }
    hr { border: 0; border-top: 1px solid #e2e8f0; margin: 14pt 0; }
    .meta-box {
      margin: 12pt 0 16pt 0;
      padding: 10pt 14pt;
      background: #f1f5f9;
      border-left: 4px solid #1d4ed8;
      border-radius: 4px;
      font-size: 10pt;
      line-height: 1.6;
    }
    code {
      font-family: Consolas, "Courier New", monospace;
      font-size: 9pt;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1pt 3.5pt;
      border-radius: 3px;
    }
    pre {
      background: #0f172a;
      color: #e2e8f0;
      padding: 10pt;
      border-radius: 6px;
      overflow-x: auto;
      font-size: 8.5pt;
    }
    pre code { background: transparent; color: inherit; padding: 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8pt 0 12pt 0;
      font-size: 9pt;
      page-break-inside: auto;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 5pt 7pt;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #1e40af;
      color: #ffffff;
      font-weight: 600;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    a { color: #1d4ed8; text-decoration: none; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

const targetPdfName = process.argv[2] ? path.resolve(DOCS_DIR, process.argv[2]) : DEFAULT_PDF;
const mdContent = fs.readFileSync(SOURCE_MD, 'utf8');
const fullHtml = buildFullHtml(markdownToHtml(mdContent));
fs.writeFileSync(OUTPUT_HTML, fullHtml, 'utf8');

const browser = findBrowser();
if (!browser) {
  console.error('Chrome atau Edge tidak ditemukan untuk export PDF.');
  process.exit(1);
}

const fileUrl = `file:///${OUTPUT_HTML.replace(/\\/g, '/')}`;
const res = spawnSync(
  browser,
  ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${targetPdfName}`, fileUrl],
  { stdio: 'inherit' }
);

if (res.status !== 0 || !fs.existsSync(targetPdfName)) {
  console.error('Gagal membuat PDF.');
  process.exit(res.status || 1);
}

const stats = fs.statSync(targetPdfName);
console.log(JSON.stringify({ html: OUTPUT_HTML, pdf: targetPdfName, size_kb: Number((stats.size / 1024).toFixed(2)) }, null, 2));
