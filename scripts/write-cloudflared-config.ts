import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const tunnelId = process.env.CLOUDFLARED_TUNNEL_ID?.trim();
const hostname = process.env.PUBLIC_BASE_URL ? new URL(process.env.PUBLIC_BASE_URL).hostname : undefined;
const output = process.env.CLOUDFLARED_CONFIG_PATH?.trim() || "cloudflared/config.yml";

if (!tunnelId) {
  console.error("Missing CLOUDFLARED_TUNNEL_ID in .env");
  process.exit(1);
}

if (!hostname) {
  console.error("Missing PUBLIC_BASE_URL in .env");
  process.exit(1);
}

const config = `tunnel: ${tunnelId}
credentials-file: /etc/cloudflared/credentials.json
protocol: http2

ingress:
  - hostname: ${hostname}
    service: http://proxy:3100
  - service: http_status:404
`;

const target = resolve(output);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, config);
console.log(`Wrote ${target}`);

