function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInline(raw: string): string {
  let html = escapeHtml(raw);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  html = html.replace(/_([^_]+)_/g, "<em>$1</em>");
  return html;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = trimmed.replace(/^\||\|$/g, "").split("|");
  return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

function badgeForPlane(cell: string): string {
  const lower = cell.toLowerCase();
  let cls = "ed-badge ed-badge-neutral";
  if (lower.includes("norma")) cls = "ed-badge ed-badge-error";
  else if (lower.includes("ortotip")) cls = "ed-badge ed-badge-amber";
  else if (lower.includes("calco") || lower.includes("cognado")) cls = "ed-badge ed-badge-rose";
  else if (lower.includes("voz")) cls = "ed-badge ed-badge-garnet";
  else if (lower.includes("sintaxis") || lower.includes("plástico")) cls = "ed-badge ed-badge-slate";
  return `<span class="${cls}">${renderInline(cell)}</span>`;
}

export function renderEditorialHtml(source: string): string {
  const clean = source.replace(/
/g, "
").trim();
  if (!clean) return "";

  const lines = clean.split("
");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Encabezados
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length, 4);
      out.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // Tabla Markdown (p. ej., tabla de Faltas señaladas)
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i++;
      }

      const planeColIdx = headers.findIndex((h) => h.toLowerCase().includes("plano"));
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (row) =>
            `<tr>${headers
              .map((_, colIdx) => {
                const cell = row[colIdx] ?? "";
                if (colIdx === planeColIdx && cell) {
                  return `<td>${badgeForPlane(cell)}</td>`;
                }
                return `<td>${renderInline(cell)}</td>`;
              })
              .join("")}</tr>`
        )
        .join("")}</tbody>`;
      out.push(`<div class="ed-table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Citas en bloque
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${quoteLines.map((q) => renderInline(q)).join("<br />")}</blockquote>`);
      continue;
    }

    // Listas con viñetas
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Listas numeradas
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Párrafo normal (agrupa líneas consecutivas no vacías)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith(">") &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${renderInline(paraLines.join(" "))}</p>`);
  }

  return out.join("
");
}

export function buildStandaloneHtmlDocument(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400&display=swap" rel="stylesheet" />
  <style>
    body { background: #FAF8F4; color: #1A1D23; font-family: 'Newsreader', Georgia, serif; margin: 0; padding: 48px 24px; line-height: 1.8; }
    article { max-width: 760px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E7E5E4; border-radius: 14px; padding: 48px 52px; box-shadow: 0 4px 20px rgba(26,29,35,0.04); }
    h1, h2, h3, h4 { font-family: 'Newsreader', Georgia, serif; color: #1A1D23; line-height: 1.3; margin-top: 1.8em; margin-bottom: 0.6em; }
    h1:first-child, h2:first-child { margin-top: 0; }
    h2 { font-size: 1.5rem; border-bottom: 1px solid #E7E5E4; padding-bottom: 0.35em; color: #7C2D36; }
    h3 { font-size: 1.2rem; }
    p { margin: 0 0 1.15em; font-size: 1.08rem; }
    blockquote { border-left: 3px solid #7C2D36; margin: 1.4em 0; padding: 0.3em 0 0.3em 1.2em; color: #44403C; font-style: italic; background: #FAF8F4; border-radius: 0 8px 8px 0; }
    ul, ol { margin: 0 0 1.2em 1.4em; padding: 0; font-size: 1.05rem; }
    li { margin-bottom: 0.45em; }
    table { width: 100%; border-collapse: collapse; margin: 1.4em 0; font-family: 'Inter', system-ui, sans-serif; font-size: 0.85rem; line-height: 1.5; }
    th { background: #F3EFE7; color: #1A1D23; font-weight: 600; text-align: left; padding: 10px 12px; border-bottom: 2px solid #D6D3D1; }
    td { padding: 10px 12px; border-bottom: 1px solid #E7E5E4; vertical-align: top; }
    tr:nth-child(even) td { background: #FAF8F4; }
    .ed-badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
    .ed-badge-error { background: #FEE2E2; color: #991B1B; }
    .ed-badge-amber { background: #FEF3C7; color: #92400E; }
    .ed-badge-rose { background: #FFE4E6; color: #9F1239; }
    .ed-badge-garnet { background: #F8ECEE; color: #7C2D36; }
    .ed-badge-slate { background: #F1F5F9; color: #334155; }
    .ed-badge-neutral { background: #F5F5F4; color: #44403C; }
    @media print { body { background: #FFF; padding: 0; } article { border: none; box-shadow: none; padding: 0; } }
  </style>
</head>
<body>
  <article>
    ${bodyHtml}
  </article>
</body>
</html>`;
}
