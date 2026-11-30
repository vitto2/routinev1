import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto";
import { describe, it } from "node:test";
import webpush from "web-push";
import { buildPushRequest } from "@/lib/push";

// Configuração como em produção: chaves geradas na hora (nenhuma chave real entra no repo).
// O assunto vai sem "mailto:" de propósito: o código tem de normalizar.
const vapid = webpush.generateVAPIDKeys();
process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = vapid.publicKey;
process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
process.env.VAPID_SUBJECT = "push-teste@example.com";

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const fromB64u = (text: string) => Buffer.from(text, "base64url");

/** Confere a assinatura VAPID (JWT ES256) contra uma chave pública, como o serviço de push faz. */
function checkVapidJwt(jwt: string, publicKey: string) {
  const [header, claims, signature] = jwt.split(".");
  const point = fromB64u(publicKey); // 65 bytes: 0x04 || X || Y
  const key = createPublicKey({
    key: { kty: "EC", crv: "P-256", x: b64u(point.subarray(1, 33)), y: b64u(point.subarray(33, 65)) },
    format: "jwk",
  });
  const valid = verify(
    "sha256",
    Buffer.from(`${header}.${claims}`),
    { key, dsaEncoding: "ieee-p1363" },
    fromB64u(signature),
  );
  return {
    valid,
    header: JSON.parse(fromB64u(header).toString("utf8")) as Record<string, unknown>,
    claims: JSON.parse(fromB64u(claims).toString("utf8")) as Record<string, unknown>,
  };
}

/** Decifra do jeito que o navegador faz: RFC 8291 (chave e segredo do aparelho) + RFC 8188 (aes128gcm). */
function decryptAsDevice(
  body: Buffer,
  device: ReturnType<typeof createECDH>,
  auth: Buffer,
  devicePublic: Buffer,
): unknown {
  const salt = body.subarray(0, 16);
  const idLength = body[20];
  const serverPublic = body.subarray(21, 21 + idLength); // chave efêmera do servidor
  const cipherText = body.subarray(21 + idLength);

  const secret = device.computeSecret(serverPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), devicePublic, serverPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", secret, auth, keyInfo, 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));

  const decipher = createDecipheriv("aes-128-gcm", key, nonce);
  decipher.setAuthTag(cipherText.subarray(cipherText.length - 16));
  const padded = Buffer.concat([
    decipher.update(cipherText.subarray(0, cipherText.length - 16)),
    decipher.final(),
  ]);

  // O último byte útil é o delimitador 0x02 (RFC 8188); depois dele só zeros de preenchimento.
  let end = padded.length - 1;
  while (end >= 0 && padded[end] === 0) end--;
  assert.equal(padded[end], 0x02, "delimitador de registro (RFC 8188) ausente");
  return JSON.parse(padded.subarray(0, end).toString("utf8"));
}

describe("envio de push: o que sai do servidor", () => {
  const payload = {
    title: "Tarefas pendentes",
    body: "Atrasadas: Relatório. Hoje: Pagar conta.",
    url: "/today",
    tag: "routine-pending-2026-12-01@12",
  };
  const endpoint = "https://push.example.test/send/abc123";

  // Aparelho: a chave pública (p256dh) e o segredo (auth) que vêm da inscrição do navegador.
  const device = createECDH("prime256v1");
  device.generateKeys();
  const devicePublic = device.getPublicKey();
  const auth = randomBytes(16);

  const request = buildPushRequest({ endpoint, p256dh: b64u(devicePublic), auth: b64u(auth) }, payload);
  const authorization = String(request.headers.Authorization);
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(authorization);

  it("cabeçalhos: POST para o endpoint, aes128gcm e TTL de 1 hora", () => {
    assert.equal(request.method, "POST");
    assert.equal(request.endpoint, endpoint);
    assert.equal(request.headers["Content-Encoding"], "aes128gcm");
    assert.equal(String(request.headers.TTL), "3600");
  });

  it("assinatura VAPID válida para a chave pública configurada, com o assunto normalizado", () => {
    assert.ok(match, `Authorization fora do formato vapid: ${authorization.slice(0, 16)}...`);
    const [, jwt, publicKey] = match;
    assert.equal(publicKey, vapid.publicKey);

    const { valid, header, claims } = checkVapidJwt(jwt, publicKey);
    assert.equal(valid, true);
    assert.equal(header.alg, "ES256");
    assert.equal(claims.aud, "https://push.example.test");
    assert.equal(claims.sub, "mailto:push-teste@example.com");
    const now = Math.floor(Date.now() / 1000);
    assert.ok(Number(claims.exp) > now && Number(claims.exp) <= now + 24 * 3600, "validade fora da janela");
  });

  it("o aparelho decifra exatamente a mensagem enviada", () => {
    assert.deepEqual(decryptAsDevice(request.body as Buffer, device, auth, devicePublic), payload);
  });

  it("a assinatura não vale com outra chave pública", () => {
    assert.ok(match);
    const other = webpush.generateVAPIDKeys();
    assert.equal(checkVapidJwt(match[1], other.publicKey).valid, false);
  });

  it("sem o segredo do aparelho, a mensagem não abre", () => {
    assert.throws(() => decryptAsDevice(request.body as Buffer, device, randomBytes(16), devicePublic));
  });
});
