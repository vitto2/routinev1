/**
 * Conversão de quadro para tons de cinza e rotação de 90°, usadas antes do decodificador.
 * Sem dependência de DOM: recebe e devolve arrays, então dá para testar no Node.
 */

/** Converte pixels RGBA em luminância (0 a 255). Reaproveita `out` quando ele tem o tamanho certo. */
export function toGrayscale(
  rgba: Uint8ClampedArray,
  pixelCount: number,
  out?: Uint8ClampedArray,
): Uint8ClampedArray {
  const gray = out && out.length === pixelCount ? out : new Uint8ClampedArray(pixelCount);
  for (let i = 0, j = 0; i < pixelCount; i++, j += 4) {
    // pesos de Rec. 601 em inteiros (77 + 150 + 29 = 256)
    gray[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  }
  return gray;
}

/**
 * Gira a imagem 90° no sentido horário. A largura e a altura trocam de lugar: o resultado tem
 * `height` colunas e `width` linhas. Usada em quadros alternados, porque um código de barras
 * segurado de lado para a câmera só aparece na horizontal depois de girado.
 */
export function rotateClockwise(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  out?: Uint8ClampedArray,
): Uint8ClampedArray {
  const rotated = out && out.length === width * height ? out : new Uint8ClampedArray(width * height);
  // pixel (x, y) vai para (height - 1 - y, x) na imagem girada, que tem `height` de largura
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      rotated[x * height + (height - 1 - y)] = gray[y * width + x];
    }
  }
  return rotated;
}

/**
 * Inverte a luminância (255 - valor). Etiquetas com barras brancas sobre fundo preto, como as de
 * ativos de inventário, só decodificam depois de invertidas.
 */
export function invertGray(gray: Uint8ClampedArray, out?: Uint8ClampedArray): Uint8ClampedArray {
  const inverted = out && out.length === gray.length ? out : new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) inverted[i] = 255 - gray[i];
  return inverted;
}
