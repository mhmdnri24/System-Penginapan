import { createHash } from "node:crypto";

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  uid?: number | string;
};

type TTLockError = {
  errcode?: number;
  errmsg?: string;
  error?: string;
  error_description?: string;
};

export type TTLockPage<T> = {
  list?: T[];
  pageNo?: number;
  pageSize?: number;
  pages?: number;
  total?: number;
};

export type TTLockLock = {
  lockId: number | string;
  lockName?: string;
  lockAlias?: string;
  lockMac?: string;
  electricQuantity?: number;
  hasGateway?: number;
  featureValue?: string;
};

export type TTLockGateway = {
  gatewayId: number | string;
  gatewayMac?: string;
  gatewayName?: string;
  gatewayVersion?: number | string;
  isOnline?: number;
  lockNum?: number;
};

export type TTLockGatewayDevice = {
  deviceType: number;
  deviceId: number | string;
  deviceMac?: string;
  deviceName?: string;
  deviceAlias?: string;
  rssi?: number;
  updateDate?: number;
};

function config() {
  const clientId = process.env.TTLOCK_CLIENT_ID?.trim();
  const clientSecret = process.env.TTLOCK_CLIENT_SECRET?.trim();
  const baseUrl = process.env.TTLOCK_API_BASE_URL?.trim().replace(/\/$/, "");
  if (!clientId || !clientSecret || !baseUrl) {
    throw new Error("TTLOCK_CLIENT_ID, TTLOCK_CLIENT_SECRET, dan TTLOCK_API_BASE_URL wajib diatur.");
  }
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== "https:") throw new Error("TTLOCK_API_BASE_URL harus menggunakan HTTPS.");
  return { clientId, clientSecret, baseUrl };
}

async function readResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null) as (T & TTLockError) | null;
  if (!response.ok || !body) {
    throw new Error(`TTLock HTTP ${response.status}: respons tidak valid.`);
  }
  const errorCode = body.errcode;
  if (typeof errorCode === "number" && errorCode !== 0) {
    throw new Error(`TTLock ${errorCode}: ${body.errmsg ?? "Permintaan ditolak."}`);
  }
  if (body.error || body.error_description) {
    throw new Error(`TTLock OAuth: ${body.error_description ?? body.error}`);
  }
  return body as T;
}

async function postForm<T>(path: string, values: Record<string, string>): Promise<T> {
  const { baseUrl } = config();
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(values),
    signal: AbortSignal.timeout(35_000),
  });
  return readResponse<T>(response);
}

export async function requestTTLockToken(username: string, password: string): Promise<TokenResponse> {
  const { clientId, clientSecret } = config();
  const md5Password = createHash("md5").update(password, "utf8").digest("hex");
  return postForm<TokenResponse>("/oauth2/token", {
    clientId,
    clientSecret,
    username,
    password: md5Password,
  });
}

export async function refreshTTLockToken(refreshToken: string): Promise<TokenResponse> {
  const { clientId, clientSecret } = config();
  return postForm<TokenResponse>("/oauth2/token", {
    clientId,
    clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

export async function ttlockPost<T>(
  path: string,
  accessToken: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  const { clientId } = config();
  return postForm<T>(path, {
    clientId,
    accessToken,
    date: String(Date.now()),
    ...Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])),
  });
}

export async function ttlockGet<T>(
  path: string,
  accessToken: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  const { clientId, baseUrl } = config();
  const query = new URLSearchParams({
    clientId,
    accessToken,
    date: String(Date.now()),
    ...Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])),
  });
  const response = await fetch(`${baseUrl}${path}?${query.toString()}`, {
    method: "GET",
    signal: AbortSignal.timeout(35_000),
  });
  return readResponse<T>(response);
}

export function isTTLockConfigured(): boolean {
  const key = process.env.TTLOCK_TOKEN_ENCRYPTION_KEY;
  return Boolean(
    process.env.TTLOCK_CLIENT_ID?.trim() &&
    process.env.TTLOCK_CLIENT_SECRET?.trim() &&
    process.env.TTLOCK_API_BASE_URL?.trim() &&
    key &&
    Buffer.from(key, "base64").length === 32,
  );
}
