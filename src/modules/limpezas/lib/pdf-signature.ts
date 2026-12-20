const GOVBR = /Governo Federal|gov\.br|ICP-Brasil/i;

function hexBlocksText(raw: string) {
  const out: string[] = [];
  const re = /\/Contents\s*<([0-9A-Fa-f\s]+)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const hex = m[1]!.replace(/\s/g, "");
    let txt = "";
    for (let i = 0; i + 1 < hex.length; i += 2) txt += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    out.push(txt);
  }
  return out;
}

/** Number of digital signatures in the PDF. */
export function countSignatures(raw: string) {
  return (raw.match(/\/ByteRange\s*\[/g) ?? []).length;
}

/** Looks for a digital signature in the PDF and whether it was issued by gov.br (ICP / Governo Federal). */
export function inspectSignedPdf(raw: string) {
  const isPdf = raw.startsWith("%PDF");
  const signed = countSignatures(raw) > 0 && /\/Contents\s*</.test(raw);
  const govbr = signed && hexBlocksText(raw).some((t) => GOVBR.test(t));
  return { isPdf, signed, govbr };
}

/**
 * Checks that `next` is the very same signed contract `original` with a new signature added on top
 * (signers like gov.br append to the end of the file, so the original bytes stay untouched).
 */
export function inspectCountersigned(original: string, next: string) {
  const sameDocument = next.length > original.length && next.startsWith(original);
  const added = countSignatures(next) - countSignatures(original);
  const tail = sameDocument ? next.slice(original.length) : next;
  const govbr = hexBlocksText(tail).some((t) => GOVBR.test(t));
  return { isPdf: next.startsWith("%PDF"), sameDocument, newSignature: added > 0, govbr };
}
