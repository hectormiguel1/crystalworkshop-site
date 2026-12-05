import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUCKET, CACHE_CONTROL, KEY, authorization, putObject } from '../scans/upload-r2.mjs';

// AWS Signature V4 documentation example: GET Object with a Range header.
test('authorization matches the AWS Signature V4 reference example', () => {
  const header = authorization({
    method: 'GET',
    host: 'examplebucket.s3.amazonaws.com',
    uri: '/test.txt',
    headers: { range: 'bytes=0-9' },
    payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    region: 'us-east-1',
    service: 's3',
    amzDate: '20130524T000000Z',
  });
  assert.equal(
    header,
    'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
  );
});

test('putObject PUTs scans.json to the R2 S3 endpoint with signed JSON and cache headers', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response('', { status: 200 });
  };
  const body = Buffer.from('{"schema":1}\n');
  await putObject(fetchImpl, { accountId: 'acct', accessKeyId: 'AK', secretAccessKey: 'SK', body, now: new Date('2026-12-04T10:20:30.123Z') });
  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(url, `https://acct.r2.cloudflarestorage.com/${BUCKET}/scans/scans.json`);
  assert.equal(BUCKET, 'crystal-workshop-public-releases');
  assert.equal(KEY, 'scans/scans.json');
  assert.equal(init.method, 'PUT');
  assert.equal(init.body, body);
  assert.equal(init.headers['content-type'], 'application/json');
  assert.equal(init.headers['cache-control'], 'public, max-age=300');
  assert.equal(CACHE_CONTROL, 'public, max-age=300');
  assert.equal(init.headers['x-amz-date'], '20261204T102030Z');
  assert.match(init.headers['x-amz-content-sha256'], /^[0-9a-f]{64}$/);
  assert.match(
    init.headers.authorization,
    /^AWS4-HMAC-SHA256 Credential=AK\/20261204\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
  );
});

test('putObject fails on a non-2xx answer and never leaks the secret key', async () => {
  await assert.rejects(
    putObject(async () => new Response('denied', { status: 403 }), { accountId: 'a', accessKeyId: 'AK', secretAccessKey: 'SECRET-VALUE', body: Buffer.from('x') }),
    (e) => /HTTP 403/.test(e.message) && !e.message.includes('SECRET-VALUE'),
  );
});
