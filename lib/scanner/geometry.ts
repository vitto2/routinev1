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
export const MAX_ANALYSIS_WIDTH = 2048;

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

/** Área de leitura, em fração do quadro (0 a 1). A pessoa move e redimensiona essa área na tela. */
export type ScanArea = { x: number; y: number; w: number; h: number };

/** Área padrão: uma faixa pequena no centro, para mirar numa etiqueta por vez. */
export const DEFAULT_SCAN_AREA: ScanArea = { x: 0.25, y: 0.4, w: 0.5, h: 0.2 };

/** Menor lado da área, em fração do quadro. Menos que isso não cabe um código e o dedo erra. */
export const MIN_SCAN_SIDE = 0.06;

/** Deixa a área dentro do quadro e com tamanho mínimo. */
export function clampScanArea(area: ScanArea): ScanArea {
  const w = Math.min(1, Math.max(MIN_SCAN_SIDE, area.w));
  const h = Math.min(1, Math.max(MIN_SCAN_SIDE, area.h));
  const x = Math.min(1 - w, Math.max(0, area.x));
  const y = Math.min(1 - h, Math.max(0, area.y));
  return { x, y, w, h };
}

/**
 * Recorte do quadro para analisar: a área escolhida, encolhida em torno do centro pelo zoom
 * (zoom 2 usa metade da largura e da altura da área). A imagem é reduzida só se passar de
 * `maxWidth`, para não perder definição.
 */
export function roiCrop(
  videoWidth: number,
  videoHeight: number,
  area: ScanArea,
  zoom = 1,
  maxWidth = MAX_ANALYSIS_WIDTH,
): CropRect {
  const a = clampScanArea(area);
  const z = Math.max(1, zoom);
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  const w = a.w / z;
  const h = a.h / z;
  // arredonda (não trunca) para não perder um pixel por erro de ponto flutuante; e fica dentro do quadro
  const sw = Math.min(videoWidth, Math.max(1, Math.round(w * videoWidth)));
  const sh = Math.min(videoHeight, Math.max(1, Math.round(h * videoHeight)));
  const sx = Math.min(videoWidth - sw, Math.max(0, Math.round((cx - w / 2) * videoWidth)));
  const sy = Math.min(videoHeight - sh, Math.max(0, Math.round((cy - h / 2) * videoHeight)));
  const scale = sw > maxWidth ? maxWidth / sw : 1;
  return { sx, sy, sw, sh, dw: Math.round(sw * scale), dh: Math.round(sh * scale) };
}

/** Recorte central do quadro para um zoom, sem área escolhida (zoom 1 usa o quadro inteiro). */
export function cropRect(
  videoWidth: number,
  videoHeight: number,
  digitalZoom: number,
  maxWidth = MAX_ANALYSIS_WIDTH,
): CropRect {
  return roiCrop(videoWidth, videoHeight, { x: 0, y: 0, w: 1, h: 1 }, digitalZoom, maxWidth);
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

/**
 * Onde o vídeo aparece dentro da moldura quando ele é encaixado inteiro (com faixas pretas se
 * a proporção não bater). A área de leitura é desenhada e arrastada dentro dessa região, para
 * continuar sobre a imagem que de fato está sendo lida.
 */
export function fitContain(
  boxWidth: number,
  boxHeight: number,
  videoWidth: number,
  videoHeight: number,
): { left: number; top: number; width: number; height: number } {
  if (!boxWidth || !boxHeight || !videoWidth || !videoHeight) return { left: 0, top: 0, width: 0, height: 0 };
  const scale = Math.min(boxWidth / videoWidth, boxHeight / videoHeight);
  const width = videoWidth * scale;
  const height = videoHeight * scale;
  return { left: (boxWidth - width) / 2, top: (boxHeight - height) / 2, width, height };
}
