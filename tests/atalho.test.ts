import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { atalhoSecret, makeAtalhoToken, readAtalhoToken } from "@/lib/notifications/atalho";

const USER = "6f1c2a3e-9b7d-4e8f-a1b2-c3d4e5f60718";
const SECRET = "s".repeat(40);

const savedSecret = process.env.ATALHO_SEGREDO;
afterEach(() => {
  if (savedSecret === undefined) delete process.env.ATALHO_SEGREDO;
  else process.env.ATALHO_SEGREDO = savedSecret;
});

describe("link pessoal do atalho", () => {
  it("o token gerado abre para o mesmo usuário", () => {
    assert.equal(readAtalhoToken(makeAtalhoToken(USER, SECRET), SECRET), USER);
  });

  it("outro segredo não abre o link", () => {
    assert.equal(readAtalhoToken(makeAtalhoToken(USER, SECRET), "x".repeat(40)), null);
  });

  it("trocar o usuário dentro do link invalida a assinatura", () => {
    const forged = makeAtalhoToken(USER, SECRET).replace(USER, "00000000-0000-4000-8000-000000000000");
    assert.equal(readAtalhoToken(forged, SECRET), null);
  });

  it("texto que não é um link não abre e não lança erro", () => {
    for (const bad of ["", "abc", ".", `${USER}.`, `${USER}.@@@`, "não é um token"]) {
      assert.equal(readAtalhoToken(bad, SECRET), null, `aceitou: ${bad}`);
    }
  });
});

describe("segredo do servidor", () => {
  it("ausente não vale", () => {
    delete process.env.ATALHO_SEGREDO;
    assert.equal(atalhoSecret(), null);
  });

  it("curto demais não vale", () => {
    process.env.ATALHO_SEGREDO = "curto";
    assert.equal(atalhoSecret(), null);
  });

  it("com 32 caracteres ou mais vale, sem os espaços das pontas", () => {
    process.env.ATALHO_SEGREDO = `  ${"a".repeat(32)}  `;
    assert.equal(atalhoSecret(), "a".repeat(32));
  });
});
