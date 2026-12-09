/** Shared response builders for playground tests. */

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
}

export function successResponse(data: {
  markdown: string;
  title?: string;
  metadata?: Record<string, string>;
}): Response {
  return jsonResponse({ success: true, data });
}

export function errorResponse(
  status: number,
  error: { type: string; message: string },
  headers: Record<string, string> = {},
): Response {
  return jsonResponse(
    { success: false, error },
    { status, headers: { 'Content-Type': 'application/json', ...headers } },
  );
}
