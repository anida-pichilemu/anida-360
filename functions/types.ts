/**
 * Definiciones ligeras de tipos para Cloudflare Pages Functions (D1 + R2)
 * Permiten compilar con `tsc --noEmit` sin acoplar dependencias externas pesadas.
 */

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{
    results: T[];
    success: boolean;
    meta?: Record<string, unknown>;
  }>;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface R2Range {
  offset?: number;
  length?: number;
  suffix?: number;
}

export interface R2HTTPMetadata {
  contentType?: string;
  contentDisposition?: string;
  cacheControl?: string;
}

export interface R2ObjectBody {
  key: string;
  size: number;
  etag: string;
  httpEtag?: string;
  httpMetadata?: R2HTTPMetadata;
  body: ReadableStream<Uint8Array>;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2Bucket {
  get(
    key: string,
    options?: {
      range?: R2Range | Headers;
    },
  ): Promise<R2ObjectBody | null>;
  head(key: string): Promise<{ key: string; size: number; httpEtag?: string } | null>;
}

export interface Env {
  DB?: D1Database;
  BUCKET?: R2Bucket;
  ENVIRONMENT?: string;
  DEFAULT_MODEL_KEY?: string;
}

export interface EventContext<
  EnvType = Env,
  Params extends string = string,
  Data = Record<string, unknown>,
> {
  request: Request;
  env: EnvType;
  params: Record<Params, string | string[]>;
  data: Data;
  next: () => Promise<Response>;
  waitUntil: (promise: Promise<unknown>) => void;
}

export type PagesFunction<
  EnvType = Env,
  Params extends string = string,
  Data = Record<string, unknown>,
> = (context: EventContext<EnvType, Params, Data>) => Promise<Response> | Response;
