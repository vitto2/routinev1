import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import webpush from "web-push";
import { isPushConfigured, vapidPairMatches } from "@/lib/push";

// Chaves geradas na hora, só para o teste: nenhuma chave real entra no repositório.
const pair = webpush.generateVAPIDKeys();
const other = webpush.generateVAPIDKeys();
const SUBJECT = "mailto:teste@example.com";

const saved = {
  publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT,
};

function setEnv(publicKey?: string, privateKey?: string, subject?: string) {
  const put = (name: string, value?: string) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  put("NEXT_PUBLIC_VAPID_PUBLIC_KEY", publicKey);
  put("VAPID_PRIVATE_KEY", privateKey);
  put("VAPID_SUBJECT", subject);
}

afterEach(() => {
  setEnv(saved.publicKey, saved.privateKey, saved.subject);
});

describe("par de chaves VAPID", () => {
  it("chaves geradas juntas formam um par", () => {
    assert.equal(vapidPairMatches(pair.publicKey, pair.privateKey), true);
  });

  it("chaves de pares diferentes não formam par", () => {
    assert.equal(vapidPairMatches(pair.publicKey, other.privateKey), false);
  });

  it("lixo não forma par, sem lançar erro", () => {
    assert.equal(vapidPairMatches("sb_publishable_xyz", "sb_secret_xyz"), false);
  });
});

describe("configuração do envio", () => {
  it("configurado com as três variáveis formando um par", () => {
    setEnv(pair.publicKey, pair.privateKey, SUBJECT);
    assert.equal(isPushConfigured(), true);
  });

  it("sem o assunto não está configurado", () => {
    setEnv(pair.publicKey, pair.privateKey, undefined);
    assert.equal(isPushConfigured(), false);
  });

  it("com a chave do Supabase no lugar da pública não está configurado", () => {
    setEnv("sb_publishable_" + "A".repeat(31), pair.privateKey, SUBJECT);
    assert.equal(isPushConfigured(), false);
  });

  it("com privada de outro par não está configurado", () => {
    setEnv(pair.publicKey, other.privateKey, SUBJECT);
    assert.equal(isPushConfigured(), false);
  });
});
