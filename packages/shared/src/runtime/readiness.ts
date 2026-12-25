import net from "net";

const HOSTS = ["127.0.0.1", "::1", "localhost"];

function tryConnect(port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve();
    });
    socket.once("timeout", () => {
      socket.destroy();
      reject(new Error(`Timeout: ${host}:${port}`));
    });
    socket.once("error", (err) => {
      socket.destroy();
      reject(err);
    });
    socket.connect(port, host);
  });
}

export async function pollPort(
  port: number,
  timeout = 30000,
  signal?: AbortSignal,
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (signal?.aborted) {
      throw new Error(`Aborted while waiting for port ${port}`);
    }
    for (const host of HOSTS) {
      if (signal?.aborted) {
        throw new Error(`Aborted while waiting for port ${port}`);
      }
      try {
        await tryConnect(port, host);
        return;
      } catch {
        // continue trying remaining hosts
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timeout waiting for port ${port}`);
}

export async function pollHttp(
  url: string,
  expectedStatus = 200,
  timeout = 30000,
  signal?: AbortSignal,
): Promise<void> {
  let targetUrl = url;
  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `http://${targetUrl}`;
  }
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (signal?.aborted) {
      throw new Error(`Aborted while waiting for HTTP URL ${targetUrl}`);
    }
    try {
      const controller = new AbortController();
      const abortId = setTimeout(() => controller.abort(), 2000);
      const onOuterAbort = () => controller.abort();
      signal?.addEventListener("abort", onOuterAbort, { once: true });
      const res = await fetch(targetUrl, { signal: controller.signal });
      clearTimeout(abortId);
      signal?.removeEventListener("abort", onOuterAbort);
      if (res.status === expectedStatus) {
        return;
      }
    } catch {
      // Ignore connection errors/timeouts while server starts
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(
    `Timeout waiting for HTTP URL ${targetUrl} to return status ${expectedStatus}`,
  );
}
