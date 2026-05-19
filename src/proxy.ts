import { config } from "./config";

const HOP_BY_HOP_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade"
] as const;

function isBodyAllowed(method: string) {
  return method !== "GET" && method !== "HEAD";
}

function stripHopByHopHeaders(headers: Headers) {
  for (const header of HOP_BY_HOP_HEADERS) {
    headers.delete(header);
  }
}

function rewriteUpstreamUrl(value: string) {
  if (!config.publicBaseUrl) {
    return value;
  }

  return value.replaceAll(config.upstreamBaseUrl.origin, config.publicBaseUrl.origin);
}

function rewriteResponseHeaders(headers: Headers) {
  for (const header of ["link", "location"] as const) {
    const value = headers.get(header);

    if (value) {
      headers.set(header, rewriteUpstreamUrl(value));
    }
  }
}

function shouldRewriteBody(headers: Headers) {
  if (!config.publicBaseUrl) {
    return false;
  }

  const contentType = headers.get("content-type")?.toLowerCase() ?? "";

  return (
    contentType.includes("application/json") ||
    contentType.includes("text/html") ||
    contentType.includes("text/plain")
  );
}

function buildUpstreamUrl(requestUrl: URL) {
  return new URL(`${requestUrl.pathname}${requestUrl.search}`, config.upstreamBaseUrl);
}

export async function proxyToGitLab(request: Request) {
  const requestUrl = new URL(request.url);
  const upstreamUrl = buildUpstreamUrl(requestUrl);
  const upstreamHeaders = new Headers(request.headers);

  stripHopByHopHeaders(upstreamHeaders);
  upstreamHeaders.set("host", config.upstreamBaseUrl.host);
  upstreamHeaders.set("accept-encoding", "identity");
  upstreamHeaders.set("x-forwarded-host", requestUrl.host);
  upstreamHeaders.set("x-forwarded-proto", requestUrl.protocol.replace(":", ""));

  const upstreamResponse = await fetch(upstreamUrl, {
    method: request.method,
    headers: upstreamHeaders,
    body: isBodyAllowed(request.method) ? request.body : undefined,
    redirect: "manual"
  });

  const responseHeaders = new Headers(upstreamResponse.headers);
  stripHopByHopHeaders(responseHeaders);
  rewriteResponseHeaders(responseHeaders);

  if (shouldRewriteBody(responseHeaders)) {
    const body = rewriteUpstreamUrl(await upstreamResponse.text());
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("content-length");

    return new Response(body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders
    });
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders
  });
}

export async function checkGitLabReadiness() {
  const response = await fetch(new URL("/api/v4/version", config.upstreamBaseUrl), {
    headers: {
      accept: "application/json"
    }
  });

  if (!response.ok) {
    return {
      ok: false,
      status: response.status
    };
  }

  const body = (await response.json()) as {
    revision?: string;
    version?: string;
  };

  return {
    ok: true,
    revision: body.revision ?? null,
    version: body.version ?? null
  };
}
