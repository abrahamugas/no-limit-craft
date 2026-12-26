/*
 * Packing big data into small texts.
 *
 * What: turns an object into a list of short texts for the online store, and back.
 * How: JSON, squeezed with the browser's own gzip, written as base64 and cut into pieces.
 * Exports: pack, unpack.
 * Careful: unpack() reads what other players saved, so it stops at MAX_BYTES and throws on anything broken.
 */
const PIECE = 180000; // a document of the online store holds at most 256 KiB
const MAX_BYTES = 80e6;

async function readAll(stream) {
  const chunks = [];
  let size = 0;
  const reader = stream.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('too big');
    }
    chunks.push(next.value);
  }
  return new Blob(chunks);
}

export async function pack(object) {
  const plain = new Blob([JSON.stringify(object)]).stream();
  const bytes = new Uint8Array(
    await (await readAll(plain.pipeThrough(new CompressionStream('gzip')))).arrayBuffer(),
  );
  let binary = '';
  for (let start = 0; start < bytes.length; start += 30000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 30000));
  }
  const text = btoa(binary);
  return text.match(new RegExp(`.{1,${PIECE}}`, 'g'));
}

export async function unpack(pieces) {
  const bytes = Uint8Array.from(atob(pieces.join('')), (letter) => letter.charCodeAt(0));
  const plain = await readAll(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  return JSON.parse(await plain.text());
}
