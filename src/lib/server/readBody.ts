/**
 * Reads a request body as UTF-8 text up to `maxBytes` without buffering an
 * unbounded chunked payload into memory. Returns `null` when the stream
 * exceeds the limit (cancelling the reader immediately).
 */
export async function readTextLimited(request: Request, maxBytes: number): Promise<string | null> {
  const headerLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(headerLength) && headerLength > maxBytes) return null;

  if (!request.body) {
    const text = await request.text();
    return Buffer.byteLength(text, 'utf8') > maxBytes ? null : text;
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}
