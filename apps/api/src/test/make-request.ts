import axios, { type AxiosResponse } from "axios";

export interface RequestFields {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  query?: Record<string, unknown>;
}

export interface HttpResponse<T> {
  body: T;
  status: number;
  headers: AxiosResponse["headers"];
}

export interface ApiError {
  error: { code: string; message: string };
}

export interface IssuedInvitation {
  invitationId: string;
  token: string;
  expiresAt: string;
}

export interface PaginatedResponse {
  items: unknown[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function bearerHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export async function makeRequest<T = unknown>({
  method,
  path,
  body,
  headers,
  query,
}: RequestFields): Promise<HttpResponse<T>> {
  const baseURL = process.env.TEST_API_URL;
  if (!baseURL) throw new Error("A API de integração não foi iniciada.");

  const response = await axios.request<T>({
    baseURL,
    url: path,
    method,
    data: body,
    headers: { "Content-Type": "application/json", ...headers },
    params: query,
    paramsSerializer: { indexes: null },
    allowAbsoluteUrls: false,
    proxy: false,
    maxRedirects: 0,
    timeout: 5000,
    validateStatus: () => true,
  });

  return { body: response.data, status: response.status, headers: response.headers };
}

export async function expectResponse<T = unknown>(
  fields: RequestFields,
  status: number,
  expected: { body?: unknown; headers?: Record<string, string | RegExp> } = {},
): Promise<HttpResponse<T>> {
  const response = await makeRequest<T>(fields);
  expect(response.status).toBe(status);
  if ("body" in expected) expect(response.body).toEqual(expected.body);
  for (const [name, value] of Object.entries(expected.headers ?? {})) {
    const received = response.headers[name.toLowerCase()];
    if (typeof value === "string") expect(received).toBe(value);
    else expect(received).toMatch(value);
  }
  return response;
}
