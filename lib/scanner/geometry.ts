/**
 * Funções puras do leitor de código de barras: zoom, recorte da área analisada e nomes dos
 * formatos. Ficam fora do componente para poderem ser testadas sem câmera.
 */

/** Zoom mínimo e máximo oferecidos na tela. */
export const SCAN_ZOOM_LEVELS = [1, 2, 3, 4] as const;
export type ScanZoom = (typeof SCAN_ZOOM_LEVELS)[number];

/**
 * Largura máxima da imagem analisada a cada quadro. Acima disso o decodificador fica lento
 * no celular; abaixo, as barras finas perdem definição. 1600 px cabe bem nos dois.
 */
export const MAX_ANALYSIS_WIDTH = 1600;

/**
 * Divide o zoom entre o zoom do hardware (quando a câmera oferece, em geral Android) e o zoom
 * digital, que é só um recorte do quadro. No iPhone o Safari não expõe zoom, então tudo vira
 * recorte: o código ocupa mais pixels e o decodificador lê melhor.
 */
export function zoomPlan(
  zoom: number,
  hardware?: { min: number; max: number } | null,
): { hardware: number | null; digital: number } {
  if (!hardware || hardware.max <= 1) return { hardware: null, digital: zoom };
  const applied = Math.min(Math.max(zoom, hardware.min), hardware.max);
  return { hardware: applied, digital: zoom / applied };
}

export type CropRect = {
  /** origem e tamanho do recorte, em pixels do quadro de vídeo */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** tamanho da imagem que de fato será analisada */
  dw: number;
  dh: number;
};

/**
 * Recorte central do quadro para um dado zoom digital. Zoom 2 pega a metade central da largura
 * e da altura. A imagem é reduzida só se passar de `maxWidth`, para não perder definição.
 */
export function cropRect(
  videoWidth: number,
  videoHeight: number,
  digitalZoom: number,
  maxWidth = MAX_ANALYSIS_WIDTH,
): CropRect {
  const zoom = Math.max(1, digitalZoom);
  const sw = Math.floor(videoWidth / zoom);
  const sh = Math.floor(videoHeight / zoom);
  const sx = Math.floor((videoWidth - sw) / 2);
  const sy = Math.floor((videoHeight - sh) / 2);
  const scale = sw > maxWidth ? maxWidth / sw : 1;
  return {
    sx,
    sy,
    sw,
    sh,
    dw: Math.round(sw * scale),
    dh: Math.round(sh * scale),
  };
}

/** Nome legível, em português, para o formato lido (o identificador do ZXing, como "EAN_13"). */
const FORMAT_LABELS: Record<string, string> = {
  QR_CODE: "QR Code",
  DATA_MATRIX: "Data Matrix",
  AZTEC: "Aztec",
  PDF_417: "PDF417",
  EAN_13: "EAN-13",
  EAN_8: "EAN-8",
  UPC_A: "UPC-A",
  UPC_E: "UPC-E",
  CODE_128: "Code 128",
  CODE_39: "Code 39",
  CODE_93: "Code 93",
  CODABAR: "Codabar",
  ITF: "ITF",
  RSS_14: "GS1 DataBar",
  RSS_EXPANDED: "GS1 DataBar Expanded",
};

export function formatLabel(format: string): string {
  return FORMAT_LABELS[format] ?? format;
}

/**
 * Texto que vai para o compartilhamento. Remove só espaços das pontas: o conteúdo lido é
 * entregue como veio, porque pode ser um link, um número ou um texto livre.
 */
export function shareableText(value: string): string {
  return value.trim();
}

/**
 * Nome de uma câmera para a lista, em português. O Safari (iPhone) devolve nomes em inglês como
 * "Back Ultra Wide Camera"; o Android devolve algo como "camera2 0, facing back". Sem nome, usa
 * a posição na lista.
 */
export function cameraLabel(raw: string, index: number): string {
  const name = raw.toLowerCase();
  if (!name.trim()) return `Câmera ${index + 1}`;
  if (name.includes("front")) return "Frontal";
  if (name.includes("ultra")) return "Traseira ultra-angular";
  if (name.includes("telephoto")) return "Traseira telefoto";
  if (/\b(triple|dual)\b/.test(name)) return "Traseira (várias lentes)";
  if (name.includes("back") || name.includes("rear") || name.includes("environment")) return "Traseira";
  return raw;
}
