import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  MultiFormatWriter,
  RGBLuminanceSource,
} from "@zxing/library";
import { cropRect } from "@/lib/scanner/geometry";
import { rotateClockwise, toGrayscale } from "@/lib/scanner/luminance";

/** Padrões EAN-13 (tabelas L, G e R da especificação GS1), 7 módulos por dígito. */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
/** Sequência L/G da primeira metade, pelo primeiro dígito. */
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** Linha de 95 módulos (true = barra escura) de um EAN-13 de 13 dígitos. */
function ean13Row(code: string): boolean[] {
  const bits: string[] = ["101"];
  const parity = PARITY[Number(code[0])];
  for (let i = 0; i < 6; i++) {
    const d = Number(code[i + 1]);
    bits.push(parity[i] === "L" ? L[d] : G[d]);
  }
  bits.push("01010");
  for (let i = 7; i < 13; i++) bits.push(R[Number(code[i])]);
  bits.push("101");
  return bits.join("").split("").map((b) => b === "1");
}

/**
 * Quadro RGBA com o código no centro, como a câmera mostra quando o código está na tela.
 * `isDark(x, y)` diz se o módulo (x, y) é escuro; `quiet` é a margem em módulos.
 */
function frameOf(
  isDark: (x: number, y: number) => boolean,
  moduleW: number,
  moduleH: number,
  pxPerModule: number,
  quiet: number,
  canvasW: number,
  canvasH: number,
) {
  const w = (moduleW + quiet * 2) * pxPerModule;
  const h = (moduleH + quiet * 2) * pxPerModule;
  const rgba = new Uint8ClampedArray(canvasW * canvasH * 4).fill(255);
  const ox = Math.floor((canvasW - w) / 2);
  const oy = Math.floor((canvasH - h) / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const mx = Math.floor(x / pxPerModule) - quiet;
      const my = Math.floor(y / pxPerModule) - quiet;
      const dark = mx >= 0 && my >= 0 && mx < moduleW && my < moduleH && isDark(mx, my);
      const v = dark ? 0 : 255;
      const p = ((oy + y) * canvasW + (ox + x)) * 4;
      rgba[p] = rgba[p + 1] = rgba[p + 2] = v;
      rgba[p + 3] = 255;
    }
  }
  return rgba;
}

const hints = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE, BarcodeFormat.EAN_13]],
  [DecodeHintType.TRY_HARDER, true],
]);

/** Mesmo passo de decodificação do componente (scanFrame), sobre uma imagem já em tons de cinza. */
function decodeGray(gray: Uint8ClampedArray, w: number, h: number) {
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, w, h))));
}

/** Recorta um retângulo de um quadro RGBA (o que o drawImage do componente faz). */
function cropRgba(frame: Uint8ClampedArray, frameW: number, sx: number, sy: number, sw: number, sh: number) {
  const out = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    const from = ((sy + y) * frameW + sx) * 4;
    out.set(frame.subarray(from, from + sw * 4), y * sw * 4);
  }
  return out;
}

describe("pipeline de leitura (como o componente)", () => {
  it("lê um EAN-13 pequeno no centro do quadro, com recorte de zoom 2×", () => {
    const code = "7891000100103";
    const row = ean13Row(code);
    // código de produto pequeno: 3 px por módulo num quadro 1280x720
    const frame = frameOf((x) => row[x], row.length, 1, 3, 10, 1280, 720);
    const crop = cropRect(1280, 720, 2, 1600);
    const gray = toGrayscale(cropRgba(frame, 1280, crop.sx, crop.sy, crop.sw, crop.sh), crop.sw * crop.sh);
    const result = decodeGray(gray, crop.sw, crop.sh);
    assert.equal(result.getText(), code);
    assert.equal(result.getBarcodeFormat(), BarcodeFormat.EAN_13);
  });

  it("lê um EAN-13 que a câmera vê de lado, depois de girado 90° (quadro em orientação alternada)", () => {
    const code = "7891000100103";
    const row = ean13Row(code);
    // o código aparece na vertical no quadro (aparelho em retrato): as barras variam no eixo y
    const frame = frameOf((x, y) => row[y], 1, row.length, 4, 10, 800, 600);
    const gray = toGrayscale(frame, 800 * 600);
    const rotated = rotateClockwise(gray, 800, 600);
    assert.equal(decodeGray(rotated, 600, 800).getText(), code);
  });

  it("lê um QR Code pequeno sem recorte", () => {
    const writer = new MultiFormatWriter();
    const matrix = writer.encode("https://exemplo.com/produto?id=42", BarcodeFormat.QR_CODE, 0, 0, new Map());
    const frame = frameOf((x, y) => matrix.get(x, y), matrix.getWidth(), matrix.getHeight(), 4, 4, 800, 600);
    const result = decodeGray(toGrayscale(frame, 800 * 600), 800, 600);
    assert.equal(result.getText(), "https://exemplo.com/produto?id=42");
    assert.equal(result.getBarcodeFormat(), BarcodeFormat.QR_CODE);
  });

  it("quadro sem código lança a exceção que o componente trata como 'nada neste quadro'", () => {
    const blank = new Uint8ClampedArray(320 * 240).fill(230);
    assert.throws(() => decodeGray(blank, 320, 240));
  });
});
