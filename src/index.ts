import { config } from "./config";
import { logger } from "./logger";
import { checkGitLabReadiness, proxyToGitLab } from "./proxy";

function json(data: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(data, null, 2), {
    status: init?.status,
    statusText: init?.statusText,
    headers: {
      "content-type": "application/json; charset=utf-8"
    }
  });
}

function isAllowedClient(request: Request, server: Bun.Server<unknown>) {
  if (config.allowedIps.size === 0) {
    return true;
  }

  const remote = server.requestIP(request);

  if (!remote) {
    return false;
  }

  return config.allowedIps.has(remote.address);
}

async function handleRequest(request: Request, server: Bun.Server<unknown>) {
  const url = new URL(request.url);

  if (url.pathname === "/healthz") {
    return json({
      ok: true,
      service: "linear-gitlab-sync",
      upstream: config.upstreamBaseUrl.origin
    });
  }

  if (url.pathname === "/readyz") {
    try {
      const readiness = await checkGitLabReadiness();
      return json(readiness, { status: readiness.ok ? 200 : 503 });
    } catch (error) {
      logger.error("Readiness check failed", {
        error: error instanceof Error ? error.message : String(error)
      });

      return json(
        {
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        },
        { status: 503 }
      );
    }
  }

  if (!isAllowedClient(request, server)) {
    return json(
      {
        ok: false,
        error: "Forbidden"
      },
      { status: 403 }
    );
  }

  logger.info("Proxying request", {
    method: request.method,
    path: `${url.pathname}${url.search}`
  });

  try {
    const response = await proxyToGitLab(request);

    logger.info("Proxied response", {
      method: request.method,
      path: `${url.pathname}${url.search}`,
      status: response.status
    });

    return response;
  } catch (error) {
    logger.error("Proxy request failed", {
      error: error instanceof Error ? error.message : String(error),
      method: request.method,
      path: `${url.pathname}${url.search}`
    });

    return json(
      {
        ok: false,
        error: "Bad gateway"
      },
      { status: 502 }
    );
  }
}

const server = Bun.serve({
  hostname: config.HOST,
  port: config.PORT,
  idleTimeout: 30,
  fetch(request, activeServer) {
    return handleRequest(request, activeServer);
  }
});

logger.info("Proxy server started", {
  host: config.HOST,
  port: config.PORT,
  publicBaseUrl: config.publicBaseUrl?.toString() ?? null,
  upstreamBaseUrl: config.upstreamBaseUrl.toString()
});

let isShuttingDown = false;

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    logger.info("Stopping proxy server", { signal });
    await server.stop();
    process.exit(0);
  });
}
