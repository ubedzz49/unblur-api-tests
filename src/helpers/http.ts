export interface ApiResponse<T> {
  status: number;
  body: T;
}

// thin fetch wrapper -- every test asserts on real status codes and real response bodies from
// the real deployed system, no mocking anywhere in this repo (that's the entire point of it)
export async function apiRequest<T = unknown>(
  baseUrl: string,
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<ApiResponse<T>> {
  const { json, headers, ...rest } = init;
  const res = await fetch(new URL(path, baseUrl), {
    ...rest,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : (rest.body as BodyInit | undefined),
  });

  const text = await res.text();
  let body: unknown = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body: body as T };
}
