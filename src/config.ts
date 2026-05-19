import { z } from "zod";

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

function emptyToUndefined(value: unknown) {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }

  return value;
}

function splitCsv(value: unknown) {
  if (typeof value !== "string") {
    return value;
  }

  const items = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length > 0 ? items : undefined;
}

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
  UPSTREAM_BASE_URL: z.string().url(),
  PUBLIC_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  ALLOWED_IPS: z.preprocess(splitCsv, z.array(z.string()).optional())
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = {
  ...parsed.data,
  upstreamBaseUrl: new URL(parsed.data.UPSTREAM_BASE_URL),
  publicBaseUrl: parsed.data.PUBLIC_BASE_URL ? new URL(parsed.data.PUBLIC_BASE_URL) : undefined,
  allowedIps: new Set(parsed.data.ALLOWED_IPS ?? [])
};

export type AppConfig = typeof config;
export type LogLevel = (typeof LOG_LEVELS)[number];
