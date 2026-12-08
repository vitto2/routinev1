import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { STATUS_LABEL, canChangeStatus, canEdit, canRead } from "@/lib/inventory/status";

describe("estados do inventário: transições", () => {
  it("em andamento pode pausar ou encerrar; pausado pode continuar ou encerrar", () => {
    assert.equal(canChangeStatus("open", "paused"), true);
    assert.equal(canChangeStatus("open", "closed"), true);
    assert.equal(canChangeStatus("paused", "open"), true);
    assert.equal(canChangeStatus("paused", "closed"), true);
  });

  it("encerrado só volta para pausado: para editar, não para ler", () => {
    assert.equal(canChangeStatus("closed", "paused"), true);
    assert.equal(canChangeStatus("closed", "open"), false);
  });

  it("nenhum estado troca para ele mesmo", () => {
    for (const status of ["open", "paused", "closed"] as const) {
      assert.equal(canChangeStatus(status, status), false);
    }
  });
});

describe("estados do inventário: o que cada um permite", () => {
  it("só em andamento a câmera lê", () => {
    assert.equal(canRead("open"), true);
    assert.equal(canRead("paused"), false);
    assert.equal(canRead("closed"), false);
  });

  it("códigos entram e saem em andamento ou pausado, nunca encerrado", () => {
    assert.equal(canEdit("open"), true);
    assert.equal(canEdit("paused"), true);
    assert.equal(canEdit("closed"), false);
  });

  it("rótulos em português", () => {
    assert.equal(STATUS_LABEL.open, "Em andamento");
    assert.equal(STATUS_LABEL.paused, "Pausado");
    assert.equal(STATUS_LABEL.closed, "Encerrado");
  });
});
