import { sha256Hex, hmacSha256, bytesToHex } from "@syncfusion/ai-contract";

/**
 * The values accepted by `signBedrockRequestSigV4`.
 *
 * @see {@link ProviderTokenRecord}
 */
export interface ProviderBedrockSigV4Input {
  method?: string;
  url: string;
  region: string;
  service?: string;
  /**
   * Needed for a valid signature; `null` is accepted because provider settings may leave it out.
   */
  accessKeyId: string | null;
  /**
   * Needed for a valid signature; `null` is accepted because provider settings may leave it out.
   */
  secretAccessKey: string | null;
  sessionToken?: string | null;
  bodyJson?: string;
  now?: Date | number | string;
  shouldIncludePayloadHashHeader?: boolean;
}

/**
 * Signs a request to AWS Bedrock with AWS Signature Version 4, and returns the headers to send.
 *
 * Add the returned headers to your HTTP request. The function only does the signing; it makes no
 * network call. The key material is used to compute the signature and is not part of the result,
 * except that the access key id appears in the `Authorization` header.
 *
 * @param {object} options
 * @param {string} [options.method="POST"] The HTTP method.
 * @param {string} options.url The full request URL.
 * @param {string} options.region The AWS region, for example `us-east-1`.
 * @param {string} [options.service="bedrock"] The AWS service name used in the signature.
 * @param {string} options.accessKeyId The AWS access key id.
 * @param {string} options.secretAccessKey The AWS secret access key. Treat it as a secret.
 * @param {string} [options.sessionToken] The session token, for temporary credentials. Treat it as
 * a secret.
 * @param {string} [options.bodyJson=""] The request body, exactly as it will be sent.
 * @param {Date | string | number} [options.now] The signing time. The default is now. Set it to
 * make tests repeatable.
 * @param {boolean} [options.includePayloadHashHeader=true] Add the `x-amz-content-sha256` header.
 * @returns {Record<string, string>} The headers: `x-amz-date`, `Authorization`, and when they apply
 *   `x-amz-content-sha256` and `x-amz-security-token`.
 *
 * @example
 * ```js
 * // signBedrockRequestSigV4 is exported by the connector module of this package
 * (src/connector.js).
 * const body = JSON.stringify({ messages: [] });
 * const headers = signBedrockRequestSigV4({
 *   url: converseUrl, // the Bedrock runtime address of your region and model
 *   region: "us-east-1",
 *   accessKeyId: process.env.AWS_ACCESS_KEY_ID,
 *   secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
 *   bodyJson: body,
 * });
 * ```
 * @see {@link ProviderTokenRecord}
 */
export function signBedrockRequestSigV4({
  method = "POST",
  url,
  region,
  service = "bedrock",
  accessKeyId,
  secretAccessKey,
  sessionToken,
  bodyJson = "",
  now,
  shouldIncludePayloadHashHeader: includePayloadHashHeader = true,
}: ProviderBedrockSigV4Input) {
  const parsed = new URL(url);
  const dateObj = now instanceof Date ? now : now ? new Date(now) : new Date();
  const iso = dateObj.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const amzDate = iso;
  const dateStamp = iso.slice(0, 8);

  const payloadHash = sha256Hex(bodyJson ?? "");
  const hostHeader = parsed.host;

  let canonicalHeaders = `host:${hostHeader}\n`;
  let signedHeaders = "host";
  if (includePayloadHashHeader) {
    canonicalHeaders += `x-amz-content-sha256:${payloadHash}\n`;
    signedHeaders += ";x-amz-content-sha256";
  }
  canonicalHeaders += `x-amz-date:${amzDate}\n`;
  signedHeaders += ";x-amz-date";
  if (sessionToken) {
    canonicalHeaders += `x-amz-security-token:${sessionToken}\n`;
    signedHeaders += ";x-amz-security-token";
  }

  const canonicalRequest = [
    method,
    // Non-S3 services sign the path with each segment encoded a second time ("%3A" in a model id
    // becomes "%253A").
    parsed.pathname.split("/").map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join("/"),
    parsed.search ? parsed.search.slice(1) : "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const hmac = (key: string | Uint8Array, data: string) => hmacSha256(key, data);
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = bytesToHex(hmacSha256(kSigning, stringToSign));

  return {
    "x-amz-date": amzDate,
    ...(includePayloadHashHeader ? { "x-amz-content-sha256": payloadHash } : {}),
    ...(sessionToken ? { "x-amz-security-token": sessionToken } : {}),
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}
