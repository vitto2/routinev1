import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INITIAL_READ_STATE, REPEAT_COOLDOWN_MS, registerRead, type ReadState } from "@/lib/scanner/confirm";

const read = (text: string, at: number, format = "CODE_128") => ({ text, format, at });

/** Passa uma sequência de leituras pelo registro e devolve o que foi emitido. */
function run(reads: ReturnType<typeof read>[]) {
  let state: ReadState = INITIAL_READ_STATE;
  const emitted: { text: string; at: number }[] = [];
  for (const r of reads) {
    const outcome = registerRead(state, r);
    state = outcome.state;
    if (outcome.emit) emitted.push({ text: r.text, at: r.at });
  }
  return emitted;
}

describe("registro de leituras: confirmação", () => {
  it("a primeira leitura não emite; a segunda igual emite", () => {
    assert.deepEqual(run([read("CT60-L0N-BRC210E", 0), read("CT60-L0N-BRC210E", 100)]), [
      { text: "CT60-L0N-BRC210E", at: 100 },
    ]);
  });

  it("leituras de códigos diferentes não confirmam um ao outro", () => {
    assert.deepEqual(run([read("AAAA1111", 0), read("BBBB2222", 100)]), []);
  });

  it("formato fora da lista aceita ou código curto demais nunca emitem", () => {
    assert.deepEqual(run([read("PDFCODE12", 0, "PDF_417"), read("PDFCODE12", 100, "PDF_417")]), []);
    assert.deepEqual(run([read("AB", 0), read("AB", 100)]), []);
  });

  it("caractere de controle nunca emite", () => {
    assert.deepEqual(run([read("AAA\u0001A", 0), read("AAA\u0001A", 100)]), []);
  });
});

describe("registro de leituras: código parado na frente da câmera", () => {
  it("emite uma vez só enquanto o código continua visível", () => {
    const frames = Array.from({ length: 50 }, (_, i) => read("AAAA1111", i * 100));
    assert.equal(run(frames).length, 1);
  });

  it("a repetição renova o intervalo: o código só conta de novo depois de sair de vista", () => {
    const reads = [read("AAAA1111", 0), read("AAAA1111", 100), read("AAAA1111", 2000), read("AAAA1111", 4000)];
    assert.equal(run(reads).length, 1);
  });

  it("depois de sair de vista pelo intervalo, o mesmo código conta de novo", () => {
    const back = 100 + REPEAT_COOLDOWN_MS + 200;
    const reads = [read("AAAA1111", 0), read("AAAA1111", 100), read("AAAA1111", back), read("AAAA1111", back + 100)];
    assert.deepEqual(
      run(reads).map((e) => e.at),
      [100, back + 100],
    );
  });

  it("códigos diferentes, um depois do outro, emitem cada um", () => {
    const reads = [
      read("AAAA1111", 0),
      read("AAAA1111", 100),
      read("BBBB2222", 200),
      read("BBBB2222", 300),
    ];
    assert.deepEqual(
      run(reads).map((e) => e.text),
      ["AAAA1111", "BBBB2222"],
    );
  });
});
