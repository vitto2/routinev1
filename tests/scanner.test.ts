import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_ANALYSIS_WIDTH, cameraLabel, cropRect, formatLabel, shareableText, zoomPlan } from "@/lib/scanner/geometry";
import { rotateClockwise, toGrayscale } from "@/lib/scanner/luminance";

describe("zoomPlan", () => {
  it("sem zoom de hardware (iPhone), tudo vai para o recorte", () => {
    assert.deepEqual(zoomPlan(3, null), { hardware: null, digital: 3 });
  });

  it("câmera sem zoom real (max 1) também fica só no recorte", () => {
    assert.deepEqual(zoomPlan(2, { min: 1, max: 1 }), { hardware: null, digital: 2 });
  });

  it("usa o hardware até o máximo e completa com recorte", () => {
    assert.deepEqual(zoomPlan(2, { min: 1, max: 4 }), { hardware: 2, digital: 1 });
    const plan = zoomPlan(4, { min: 1, max: 2 });
    assert.equal(plan.hardware, 2);
    assert.equal(plan.digital, 2);
  });

  it("respeita o mínimo do hardware", () => {
    assert.deepEqual(zoomPlan(1, { min: 2, max: 4 }), { hardware: 2, digital: 0.5 });
  });
});

describe("cropRect", () => {
  it("zoom 1 usa o quadro inteiro", () => {
    assert.deepEqual(cropRect(1280, 720, 1, 2000), { sx: 0, sy: 0, sw: 1280, sh: 720, dw: 1280, dh: 720 });
  });

  it("zoom 2 pega o centro, com metade da largura e da altura", () => {
    assert.deepEqual(cropRect(1920, 1080, 2, 2000), { sx: 480, sy: 270, sw: 960, sh: 540, dw: 960, dh: 540 });
  });

  it("reduz só quando o recorte passa do limite, mantendo a proporção", () => {
    const rect = cropRect(3840, 2160, 1, MAX_ANALYSIS_WIDTH);
    assert.equal(rect.dw, MAX_ANALYSIS_WIDTH);
    assert.equal(rect.dh, 900);
    assert.equal(rect.sw, 3840);
  });

  it("zoom abaixo de 1 não amplia o quadro", () => {
    assert.equal(cropRect(1000, 500, 0.5, 2000).sw, 1000);
  });
});

describe("toGrayscale", () => {
  it("usa a luminância ponderada e reaproveita o buffer do mesmo tamanho", () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255]);
    const first = toGrayscale(rgba, 3);
    assert.deepEqual([...first], [255, 0, 149]);
    const second = toGrayscale(rgba, 3, first);
    assert.equal(second, first);
  });
});

describe("rotateClockwise", () => {
  it("gira 90° no sentido horário e troca largura e altura", () => {
    // 3 colunas x 2 linhas:  1 2 3 / 4 5 6
    const gray = new Uint8ClampedArray([1, 2, 3, 4, 5, 6]);
    const rotated = rotateClockwise(gray, 3, 2);
    // 2 colunas x 3 linhas:  4 1 / 5 2 / 6 3
    assert.deepEqual([...rotated], [4, 1, 5, 2, 6, 3]);
  });
});

describe("formatLabel", () => {
  it("traduz os nomes do ZXing para o texto que a pessoa lê", () => {
    assert.equal(formatLabel("QR_CODE"), "QR Code");
    assert.equal(formatLabel("EAN_13"), "EAN-13");
    assert.equal(formatLabel("CODE_128"), "Code 128");
  });

  it("formato desconhecido aparece como veio", () => {
    assert.equal(formatLabel("MAXICODE"), "MAXICODE");
  });
});

describe("cameraLabel", () => {
  it("traduz os nomes do Safari do iPhone", () => {
    assert.equal(cameraLabel("Back Camera", 0), "Traseira");
    assert.equal(cameraLabel("Back Ultra Wide Camera", 1), "Traseira ultra-angular");
    assert.equal(cameraLabel("Back Telephoto Camera", 2), "Traseira telefoto");
    assert.equal(cameraLabel("Front Camera", 3), "Frontal");
    assert.equal(cameraLabel("Back Triple Camera", 4), "Traseira (várias lentes)");
  });

  it("sem nome, usa a posição", () => {
    assert.equal(cameraLabel("", 0), "Câmera 1");
    assert.equal(cameraLabel("   ", 2), "Câmera 3");
  });

  it("nome desconhecido aparece como veio", () => {
    assert.equal(cameraLabel("USB Webcam", 0), "USB Webcam");
  });
});

describe("shareableText", () => {
  it("tira só espaços das pontas e mantém o conteúdo", () => {
    assert.equal(shareableText("  https://exemplo.com/a?b=1  \n"), "https://exemplo.com/a?b=1");
    assert.equal(shareableText("7891000100103"), "7891000100103");
  });
});
