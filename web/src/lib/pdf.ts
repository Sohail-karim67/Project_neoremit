"use client";

function toPdfText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function makePage(title: string, lines: string[], page: number, pages: number): string {
  const content = [
    "BT",
    "/F1 18 Tf",
    "50 790 Td",
    `(${toPdfText(title)}) Tj`,
    "/F1 10 Tf",
    "0 -28 Td",
    ...lines.flatMap((line) => [`(${toPdfText(line).slice(0, 110)}) Tj`, "0 -17 Td"]),
    "ET",
    "BT /F1 8 Tf 520 24 Td",
    `(Page ${page} of ${pages}) Tj`,
    "ET",
  ].join("\n");
  return `<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`;
}

export function downloadPdf(filename: string, title: string, rows: string[]): void {
  const pageSize = 40;
  const pageLines: string[][] = [];
  for (let index = 0; index < rows.length; index += pageSize) {
    pageLines.push(rows.slice(index, index + pageSize));
  }
  if (pageLines.length === 0) pageLines.push([]);

  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageLines.map((_, index) => `${3 + index * 2} 0 R`).join(" ")}] /Count ${pageLines.length} >>`,
  ];
  pageLines.forEach((lines, index) => {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 ${objects.length + 2} 0 R >> >> /Contents ${contentObject} 0 R >>`);
    objects.push(makePage(title, lines, index + 1, pageLines.length));
  });
  const fontObject = objects.length + 1;
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const adjustedPages = objects.map((object, index) => {
    if (index >= 2 && index < 2 + pageLines.length * 2 && (index - 2) % 2 === 0) {
      return object.replace(/\/F1 \d+ 0 R/, `/F1 ${fontObject} 0 R`);
    }
    return object;
  });
  const header = "%PDF-1.4\n";
  let pdfDocument = header;
  const offsets = [0];
  for (const [index, object] of adjustedPages.entries()) {
    offsets.push(new TextEncoder().encode(pdfDocument).length);
    pdfDocument += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = new TextEncoder().encode(pdfDocument).length;
  pdfDocument += `xref\n0 ${adjustedPages.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdfDocument += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  }
  pdfDocument += `trailer\n<< /Size ${adjustedPages.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  const blob = new Blob([pdfDocument], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
