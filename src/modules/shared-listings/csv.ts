const field = /("(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n|\n|$)/gy;

function unquote(cell: string): string {
  return cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell;
}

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
