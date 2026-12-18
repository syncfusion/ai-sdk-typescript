// The connection behind SsrfUrlValidator.fetchPinned. Not exported from the package.
import { request as httpRequest, type IncomingMessage, type RequestOptions } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupAddress } from "node:dns";
import { isIP } from "node:net";

/**
 * The parts of a fetch request the pinned connection sends.
 *
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export interface PinnedRequestInit {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal | null;
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

async function prepareRequestBody(init: PinnedRequestInit): Promise<{ body: Uint8Array | null; headers: Record<string, string> }> {
  // fetch derives the Content-Type from the body (form data, URL parameters, text); keep it when
  // the caller set none.
  const bodyAsResponse = init.body === undefined || init.body === null ? null : new Response(init.body);
  const body = bodyAsResponse ? new Uint8Array(await bodyAsResponse.arrayBuffer()) : null;
  const headers: Record<string, string> = {};
  new Headers(init.headers ?? {}).forEach((value, name) => {
    headers[name] = value;
  });
  const derivedType = bodyAsResponse?.headers.get("content-type");
  if (derivedType && !headers["content-type"]) headers["content-type"] = derivedType;
  return { body, headers };
}

function toResponseHeaders(message: IncomingMessage): Headers {
  const responseHeaders = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    if (value === undefined) continue;
    for (const one of Array.isArray(value) ? value : [value]) responseHeaders.append(name, one);
  }
  return responseHeaders;
}

/**
 * Sends a request to `url` over a connection to `pinnedIp`, an address that was already checked.
 *
 * The URL keeps its hostname, so TLS sends that name (SNI) and checks the certificate against it;
 * only the address
 * lookup is replaced. Putting the IP address into the URL instead makes HTTPS fail, because
 * certificates name hosts,
 * not addresses. Redirects are not followed.
 *
 * @internal
 * @param {URL} url The address, with its real hostname.
 * @param {string} pinnedIp The IP address to connect to.
 * @param {PinnedRequestInit} init The method, headers, body and abort signal.
 * @param {string} [ca] Extra trusted certificates (PEM), for tests.
 * @returns {Promise<Response>} The response. Its body is read in full.
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export async function pinnedRequest(url: URL, pinnedIp: string, init: PinnedRequestInit = {}, ca?: string): Promise<Response> {
  const family = isIP(pinnedIp) === 6 ? 6 : 4;
  const lookup = (_hostname: string, options: { all?: boolean }, callback: LookupCallback): void => {
    if (options.all) callback(null, [{ address: pinnedIp, family }]);
    else callback(null, pinnedIp, family);
  };
  const method = (init.method ?? "GET").toUpperCase();
  const { body, headers } = await prepareRequestBody(init);
  const options: RequestOptions & { ca?: string } = { method, headers, lookup, ...(init.signal ? { signal: init.signal } : {}), ...(ca ? { ca } : {}) };
  const send = url.protocol === "https:" ? httpsRequest : httpRequest;

  // shortcut: the response body is read into memory before it is returned; stream it if large
  // downloads go through this.
  const response = await new Promise<{ message: IncomingMessage; bytes: Uint8Array<ArrayBuffer> }>((resolve, reject) => {
    const req = send(url, options, (message) => {
      const chunks: Buffer[] = [];
      message.on("data", (chunk: Buffer) => chunks.push(chunk));
      message.on("end", () => {
        const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
        let at = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, at);
          at += chunk.length;
        }
        resolve({ message, bytes });
      });
      message.on("error", reject);
    });
    req.on("error", reject);
    req.end(body ?? undefined);
  });

  const status = response.message.statusCode ?? 502;
  const responseHeaders = toResponseHeaders(response.message);
  // A Response with one of these statuses, or to HEAD, must have no body.
  const hasNoBody = method === "HEAD" || status === 204 || status === 205 || status === 304;
  return new Response(hasNoBody ? null : response.bytes, { status, statusText: response.message.statusMessage ?? "", headers: responseHeaders });
}
