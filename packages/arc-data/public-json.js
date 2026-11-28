// Bound public upstream responses before parsing; redirects are denied by callers.
export async function readBoundedPublicJson(response, maxBytes = 262144) {
  if (!response.ok || Number(response.headers?.get?.('content-length')) > maxBytes) throw Error('Public source unavailable');
  if (!response.body?.getReader) {
    const body = await response.json();
    if (new TextEncoder().encode(JSON.stringify(body)).byteLength > maxBytes) throw Error('Public response too large');
    return body;
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal:true });
  let text = '', bytes = 0;
  try {
    while (true) {
      const part = await reader.read(); if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); throw Error('Public response too large'); }
      text += decoder.decode(part.value, { stream:true });
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}
