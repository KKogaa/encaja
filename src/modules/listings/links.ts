import { sourceUrlSchema } from "./schema";

const link =
  /(?:https?:\/\/|www\.)\S+|(?<![\w@.-])(?:[a-z0-9-]+\.)+(?:com|pe|net|org|app|me|ly|gl|co)\/\S*/gi;
const trailingPunctuation = /[).,;:!?\]>"'*]+$/;
const notAListingSource =
  /(?:^|\.)(?:wa\.me|wa\.link|whatsapp\.com|t\.me|goo\.gl|google\.[a-z.]+\/maps)(?:\/|$)/;
const contact = /(?:@|%40)[^@/]+\.|[?&](?:phone|tel|cel|whatsapp)\w*=/i;

function toSource(match: string): string[] {
  const written = match.replace(trailingPunctuation, "");
  const url = URL.parse(
    /^https?:/i.test(written) ? written : `https://${written}`,
  );
  if (!url || notAListingSource.test(url.hostname + url.pathname)) return [];
  if (contact.test(url.href) || !sourceUrlSchema.safeParse(url.href).success)
    return [];
  return [url.href];
}

export function listingLink(written: string): string | null {
  if (/\s/.test(written) || !sourceUrlSchema.safeParse(written).success)
    return null;
  return separateLinks(written).url;
}

export function separateLinks(pasted: string) {
  const text = pasted.replace(link, " ");
  const links = pasted.match(link) ?? [];
  return {
    text,
    url: links.flatMap(toSource)[0] ?? null,
    linkOnly: links.length > 0 && !/[\p{L}\p{N}]/u.test(text),
  };
}
