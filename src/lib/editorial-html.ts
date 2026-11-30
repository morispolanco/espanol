function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInlineMarkdown(raw: string): string {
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

function badgeClassForPlane(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes("norma")) return "ed-badge ed-badge-error";
  if (lower.includes("ortotip")) return "ed-badge ed-badge-amber";
  if (lower.includes("calco") || lower.includes("cognado")) return "ed-badge ed-badge-rose";
  if (lower.includes("voz")) return "ed-badge ed-badge-garnet";
  if (lower.includes("sintaxis") || lower.includes("plástico")) return "ed-badge ed-badge-slate";
  return "ed-badge ed-badge-neutral";
}

function stripCodeFences(raw: string): string {
  return raw
    .replace(/^\s*```(?:html|HTML)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "")
    .trim();
}

function sanitizeNativeHtml(html: string): string {
  let clean = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");

  clean = clean.replace(
    /(?<!<div class="ed-table-wrap">)<table([\s\S]*?)<\/table>/gi,
    '<div class="ed-table-wrap"><table$1</table></div>'
  );

  clean = clean.replace(
    /<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<\/tr>/gi,
    (_m, c1, c2, c3, c4) => {
      const plainPlane = String(c3).replace(/<[^>]+>/g, "").trim();
      const cls = badgeClassForPlane(plainPlane);
      const planeCell =
        plainPlane && !String(c3).includes("ed-badge")
          ? `<span class="${cls}">${c3}</span>`
          : c3;
      return `<tr><td>${c1}</td><td>${c2}</td><td>${planeCell}</td><td>${c4}</td></tr>`;
    }
  );

  return clean;
}

function markdownToEditorialHtml(source: string): string {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length, 4);
      out.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const planeColIdx = headers.findIndex((h) => h.toLowerCase().includes("plano"));
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInlineMarkdown(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (row) =>
            `<tr>${headers
              .map((_, colIdx) => {
                const cell = row[colIdx] ?? "";
                if (colIdx === planeColIdx && cell) {
                  return `<td><span class="${badgeClassForPlane(cell)}">${renderInlineMarkdown(cell)}</span></td>`;
                }
                return `<td>${renderInlineMarkdown(cell)}</td>`;
              })
              .join("")}</tr>`
        )
        .join("")}</tbody>`;
      out.push(`<div class="ed-table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${quoteLines.map((q) => renderInlineMarkdown(q)).join("<br />")}</blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^[-*]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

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
    out.push(`<p>${renderInlineMarkdown(paraLines.join(" "))}</p>`);
  }

  return out.join("\n");
}

export function renderEditorialHtml(source: string): string {
  const unfenced = stripCodeFences(source);
  if (!unfenced) return "";

  const looksLikeHtml = /<(?:p|h[1-4]|section|article|table|blockquote|ul|ol|div)\b/i.test(unfenced);
  if (looksLikeHtml) {
    return sanitizeNativeHtml(unfenced);
  }
  return markdownToEditorialHtml(unfenced);
}

export function extractCorrectedHtml(html: string): string | null {
  if (!html.trim()) return null;
  const bySection = html.match(/<section[^>]*data-section=["']corregido["'][^>]*>([\s\S]*?)<\/section>/i);
  if (bySection) {
    return bySection[1].replace(/<h2[^>]*>\s*Texto corregido\s*<\/h2>/i, "").trim();
  }
  const byHeading = html.match(/<h2[^>]*>\s*Texto corregido\s*<\/h2>([\s\S]*?)(?=<h2[^>]*>\s*Faltas señaladas|<section[^>]*data-section=["']faltas["']|$)/i);
  if (byHeading) {
    return byHeading[1].trim();
  }
  return null;
}

export function htmlToPlainText(html: string): string {
  if (!html.trim()) return "";
  return html
    .replace(/<\/(p|h[1-6]|li|blockquote|tr|section|div)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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
