const MAX_ENQUIRY_BODY_BYTES = 16 * 1024;

export function snapshotAttachmentsEnabled(env = process.env) {
  return env.SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED === "true";
}

export async function readBoundedEnquiryBody(request) {
  if (Number(request.headers.get("content-length")) > MAX_ENQUIRY_BODY_BYTES) return { oversized: true };
  if (!request.body) return {};
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ENQUIRY_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { oversized: true };
      }
      json += decoder.decode(value, { stream: true });
    }
    const body = JSON.parse(json + decoder.decode());
    return body && typeof body === "object" && !Array.isArray(body) ? { body } : {};
  } catch {
    return {};
  } finally {
    reader.releaseLock();
  }
}
