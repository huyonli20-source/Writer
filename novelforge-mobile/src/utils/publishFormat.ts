/**
 * Formats a chapter draft for posting on web-novel platforms:
 * normalizes CRLF, strips trailing whitespace, collapses 3+ blank lines,
 * and prepends a standardized "Chương X: Title" heading.
 */
export function formatForPublish(chapterNum: number, title: string, text: string): string {
  const cleanedLines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''));
  const body = cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const rawTitle = title.trim();
  const strippedTitle = rawTitle
    .replace(new RegExp(`^(?:chương|ch\\.?|chapter)\\s*${chapterNum}(?:\\s*[:.\\-—–]\\s*|\\s*$)`, 'i'), '')
    .trim();
  const heading = strippedTitle ? `Chương ${chapterNum}: ${strippedTitle}` : `Chương ${chapterNum}`;
  return body ? `${heading}\n\n${body}` : heading;
}
