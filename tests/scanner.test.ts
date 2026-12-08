import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SCAN_AREA,
  MAX_ANALYSIS_WIDTH,
  MIN_SCAN_SIDE,
  cameraLabel,
  clampScanArea,
  cropRect,
  formatLabel,
  roiCrop,
  shareableText,
  zoomPlan,
} from "@/lib/scanner/geometry";
import { invertGray, rotateClockwise, toGrayscale } from "@/lib/scanner/luminance";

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
    assert.equal(rect.dh, Math.round((2160 * MAX_ANALYSIS_WIDTH) / 3840));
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

describe("área de leitura (roiCrop)", () => {
  it("usa exatamente a área escolhida, em pixels do quadro", () => {
    const rect = roiCrop(1000, 500, { x: 0.25, y: 0.5, w: 0.5, h: 0.25 }, 1, 2000);
    assert.deepEqual(rect, { sx: 250, sy: 250, sw: 500, sh: 125, dw: 500, dh: 125 });
  });

  it("o zoom encolhe a área em torno do centro dela", () => {
    const rect = roiCrop(1000, 1000, { x: 0, y: 0, w: 1, h: 1 }, 2, 2000);
    assert.deepEqual(rect, { sx: 250, sy: 250, sw: 500, sh: 500, dw: 500, dh: 500 });
  });

  it("área padrão é uma faixa pequena no centro", () => {
    const rect = roiCrop(1000, 1000, DEFAULT_SCAN_AREA, 1, 2000);
    assert.equal(rect.sx, 250);
    assert.equal(rect.sw, 500);
    assert.equal(rect.sy, 400);
    assert.equal(rect.sh, 200);
  });

  it("área fora do quadro é trazida para dentro antes de recortar", () => {
    const rect = roiCrop(1000, 1000, { x: 0.9, y: -0.5, w: 0.5, h: 0.5 }, 1, 2000);
    assert.ok(rect.sx + rect.sw <= 1000);
    assert.ok(rect.sy >= 0);
  });
});

describe("clampScanArea", () => {
  it("impõe tamanho mínimo e mantém a área dentro do quadro", () => {
    const area = clampScanArea({ x: 0.95, y: -1, w: 0.01, h: 2 });
    assert.equal(area.w, MIN_SCAN_SIDE);
    assert.equal(area.h, 1);
    assert.equal(area.x, 1 - MIN_SCAN_SIDE);
    assert.equal(area.y, 0);
  });
});

describe("invertGray", () => {
  it("troca claro e escuro, para etiqueta de barra branca sobre fundo preto", () => {
    assert.deepEqual([...invertGray(new Uint8ClampedArray([0, 255, 100]))], [255, 0, 155]);
  });
});

import { defaultInventoryName, inventoryCsv } from "@/lib/inventory/format";

describe("inventário: nome e exportação", () => {
  it("nome padrão traz dia e hora no fuso informado", () => {
    // 08/12/2026 13:30 em UTC = 10:30 em São Paulo (UTC-3)
    const date = new Date("2026-12-08T13:30:00Z");
    assert.equal(defaultInventoryName(date, "America/Sao_Paulo"), "Inventário 08/12 10:30");
  });

  it("CSV traz o nome do inventário em cada linha e o código como texto", () => {
    const csv = inventoryCsv(
      "Galpão A",
      [{ code: "CT60-L0N-BRC210E", format: "CODE_128", scannedAt: "2026-12-08T13:30:00Z" }],
      "America/Sao_Paulo",
    );
    const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
    assert.equal(lines[0], "Inventário;Código;Formato;Lido em");
    assert.equal(lines[1], "Galpão A;CT60-L0N-BRC210E;Code 128;08/12/2026 10:30:00");
  });

  it("CSV vazio ainda traz o cabeçalho", () => {
    const lines = inventoryCsv("Vazio", [], "UTC").replace(/^﻿/, "").trim().split("\r\n");
    assert.deepEqual(lines, ["Inventário;Código;Formato;Lido em"]);
  });
});

import { ACCEPTED_FORMATS, CONFIRM_READS, confirmRead, isPlausibleRead, type Candidate } from "@/lib/scanner/confirm";

describe("filtro de leituras", () => {
  it("aceita código de barras comum e QR, e recusa formatos 2D que geram falso positivo", () => {
    assert.ok(isPlausibleRead("CT60-L0N-BRC210E", "CODE_128"));
    assert.ok(isPlausibleRead("7891000100103", "EAN_13"));
    assert.ok(isPlausibleRead("https://exemplo.com", "QR_CODE"));
    assert.equal(isPlausibleRead("ABCDEFGH", "DATA_MATRIX"), false);
    assert.equal(isPlausibleRead("ABCDEFGH", "PDF_417"), false);
    assert.equal(isPlausibleRead("ABCDEFGH", "AZTEC"), false);
    assert.ok(ACCEPTED_FORMATS.includes("CODE_128"));
  });

  it("recusa texto curto e caracteres de controle", () => {
    assert.equal(isPlausibleRead("AB1", "CODE_128"), false);
    assert.equal(isPlausibleRead("AB\u0001CD", "CODE_128"), false);
  });

  it("confirma só quando a mesma leitura aparece CONFIRM_READS vezes na janela", () => {
    const first: Candidate = { text: "CT60-L0N-BRC210E", format: "CODE_128", at: 1000 };
    const second: Candidate = { ...first, at: 1300 };
    const one = confirmRead([], first);
    assert.equal(one.confirmed, false);
    assert.equal(CONFIRM_READS, 2);
    const two = confirmRead(one.history, second);
    assert.equal(two.confirmed, true);
    assert.equal(two.history.length, 0);
  });

  it("leituras espaçadas além da janela não confirmam, e leituras de códigos diferentes não se somam", () => {
    const a: Candidate = { text: "AAAA1111", format: "CODE_128", at: 0 };
    const late = confirmRead([a], { ...a, at: 5000 });
    assert.equal(late.confirmed, false);
    const other = confirmRead([a], { text: "BBBB2222", format: "CODE_128", at: 100 });
    assert.equal(other.confirmed, false);
  });
});

import { fitContain } from "@/lib/scanner/geometry";

describe("fitContain", () => {
  it("vídeo mais alto que a moldura: faixas pretas nas laterais", () => {
    // moldura 400x300; vídeo 1080x1920 (retrato): encaixa pela altura
    const c = fitContain(400, 300, 1080, 1920);
    assert.ok(Math.abs(c.height - 300) < 1e-9);
    assert.ok(Math.abs(c.width - 168.75) < 1e-6);
    assert.ok(Math.abs(c.left - (400 - 168.75) / 2) < 1e-6);
    assert.equal(c.top, 0);
  });

  it("vídeo mais largo que a moldura: faixas pretas em cima e embaixo", () => {
    const c = fitContain(400, 300, 1920, 1080);
    assert.equal(c.width, 400);
    assert.ok(Math.abs(c.height - 225) < 1e-9);
    assert.ok(Math.abs(c.top - 37.5) < 1e-9);
  });

  it("sem tamanho conhecido ainda, não desenha nada", () => {
    assert.deepEqual(fitContain(0, 0, 1080, 1920), { left: 0, top: 0, width: 0, height: 0 });
  });
});
