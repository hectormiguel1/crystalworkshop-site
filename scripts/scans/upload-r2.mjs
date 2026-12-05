#!/usr/bin/env node
// Publishes the scan results to Cloudflare R2 (S3 API, AWS Signature V4, Node
// built-ins only) so the site can read them without a new Pages deploy:
//   R2_ACCOUNT_ID=… R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… \
//     node scripts/scans/upload-r2.mjs public/api/scans.json
// Uploads to scans/scans.json in the public releases bucket. Without all three
// credentials, or without the file, it prints a notice and exits 0.
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const BUCKET = 'crystal-workshop-public-releases';
export const KEY = 'scans/scans.json';
export const CACHE_CONTROL = 'public, max-age=300';

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const encode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** AWS Signature V4 `Authorization` header value for a request with no query string. */
export function authorization({ method, host, uri, headers, payloadHash, accessKeyId, secretAccessKey, region, service, amzDate }) {
  const all = { ...headers, host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  const names = Object.keys(all).map((n) => n.toLowerCase()).sort();
  const value = (n) => String(Object.entries(all).find(([k]) => k.toLowerCase() === n)[1]).trim();
  const canonicalHeaders = names.map((n) => `${n}:${value(n)}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalUri = uri.split('/').map(encode).join('/');
  const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const key = [day, region, service, 'aws4_request'].reduce(hmac, `AWS4${secretAccessKey}`);
  const signature = createHmac('sha256', key).update(stringToSign).digest('hex');
  return `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

/** PUTs `body` to `key` in `bucket` through the account's R2 S3 endpoint. Throws on a non-2xx answer. */
export async function putObject(fetchImpl, { accountId, accessKeyId, secretAccessKey, bucket = BUCKET, key = KEY, body, contentType = 'application/json', cacheControl = CACHE_CONTROL, now = new Date() }) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const amzDate = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const headers = { 'cache-control': cacheControl, 'content-type': contentType };
  const payloadHash = sha256Hex(body);
  const auth = authorization({ method: 'PUT', host, uri: `/${bucket}/${key}`, headers, payloadHash, accessKeyId, secretAccessKey, region: 'auto', service: 's3', amzDate });
  const res = await fetchImpl(`https://${host}/${bucket}/${key.split('/').map(encode).join('/')}`, {
    method: 'PUT',
    headers: { ...headers, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, authorization: auth },
    body,
  });
  if (!res.ok) throw new Error(`R2 upload of ${key}: HTTP ${res.status}`);
}

async function main() {
  const { R2_ACCOUNT_ID: accountId, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey } = process.env;
  const file = path.resolve(process.argv[2] || 'public/api/scans.json');
  if (!accountId || !accessKeyId || !secretAccessKey) {
    console.log('::notice::R2 credentials not configured: scans.json not uploaded to R2');
    return;
  }
  if (!existsSync(file)) {
    console.log(`::notice::${file} does not exist: nothing to upload to R2`);
    return;
  }
  await putObject(fetch, { accountId, accessKeyId, secretAccessKey, body: readFileSync(file) });
  console.log(`uploaded ${file} to R2 ${BUCKET}/${KEY}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  });
}
