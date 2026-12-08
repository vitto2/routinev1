import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { variantFlags, variantOrder, VARIANT_COUNT } from "@/lib/scanner/variants";
import { photoFileName } from "@/lib/scanner/photo";

describe("variações do quadro", () => {
  it("as flags seguem a ordem: normal, invertido, girado, girado e invertido", () => {
    assert.deepEqual(variantFlags(0), { rotate: false, invert: false });
    assert.deepEqual(variantFlags(1), { rotate: false, invert: true });
    assert.deepEqual(variantFlags(2), { rotate: true, invert: false });
    assert.deepEqual(variantFlags(3), { rotate: true, invert: true });
  });

  it("sem variação conhecida, todas dividem os quadros igualmente", () => {
    assert.deepEqual(variantOrder(null), [0, 1, 2, 3]);
  });

  it("a variação que já leu entra em metade dos quadros", () => {
    const order = variantOrder(1);
    assert.equal(order.length, 2 * (VARIANT_COUNT - 1));
    assert.equal(order.filter((v) => v === 1).length, order.length / 2);
  });

  it("nenhuma variação some da sequência, qualquer que seja a preferida", () => {
    for (let preferred = 0; preferred < VARIANT_COUNT; preferred++) {
      const order = variantOrder(preferred);
      for (let variant = 0; variant < VARIANT_COUNT; variant++) {
        assert.ok(order.includes(variant), `variante ${variant} sumiu com preferida ${preferred}`);
      }
    }
  });
});

describe("nome da foto", () => {
  it("usa data e hora do aparelho, sem caractere especial", () => {
    assert.equal(photoFileName(new Date(2026, 11, 8, 10, 30, 15)), "codigo-20261208-103015.jpg");
  });
});
