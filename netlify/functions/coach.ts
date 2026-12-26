// Netlify Function — keeps GEMINI_API_KEY strictly on the server.
// Mapped to /api/coach via netlify.toml redirect.

import vercelHandler from '../../api/coach';

interface NetlifyEvent {
  httpMethod: string;
  body: string | null;
}

export async function handler(event: NetlifyEvent) {
  let statusCode = 200;
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let responseBody = '';

  const req = {
    method: event.httpMethod,
    body: event.body ? (JSON.parse(event.body) as Record<string, unknown>) : {},
  };

  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    json(body: unknown) {
      responseBody = JSON.stringify(body);
    },
    end() {
      // noop
    },
  };

  await vercelHandler(req, res);

  return {
    statusCode,
    headers,
    body: responseBody,
  };
}
