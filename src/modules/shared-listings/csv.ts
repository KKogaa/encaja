const field = /("(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n|\n|$)/gy;

function unquote(cell: string): string {
  return cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell;
}

/** Comma-separated records as RFC 4180 writes them, or nothing when a quote is out of place. */
export function parseCsv(text: string): string[][] | undefined {
  const records: string[][] = [];
  let record: string[] = [];
  let read = 0;
  for (const [match, cell = "", end] of text.matchAll(field)) {
    read += match.length;
    record.push(unquote(cell).trim());
    if (end === ",") continue;
    records.push(record);
    record = [];
  }
  return read === text.length ? records : undefined;
}
