/**
 * Filtro de leituras: só vale o que for um código de barras de verdade, lido mais de uma vez.
 * A câmera enxerga outras coisas que o decodificador às vezes toma por código (texto, etiqueta,
 * padrão de grade). Um código real aparece em vários quadros seguidos; um falso, em geral, não.
 */

/** Formatos aceitos no inventário: os lineares das etiquetas e QR. Data Matrix, PDF417 e Aztec
 *  geram muitos falsos positivos em cena comum, então ficam de fora. */
export const ACCEPTED_FORMATS = [
  "CODE_128",
  "CODE_39",
  "EAN_13",
  "EAN_8",
  "UPC_A",
  "UPC_E",
  "ITF",
  "QR_CODE",
] as const;

/** Quantas leituras iguais, dentro da janela, para confirmar um código. */
export const CONFIRM_READS = 2;
export const CONFIRM_WINDOW_MS = 1200;
/** Código mais curto que isso é, quase sempre, ruído. */
export const MIN_CODE_LENGTH = 4;

export type Candidate = { text: string; format: string; at: number };

/** O mesmo código ainda na frente da câmera não gera outro aviso dentro desse intervalo. */
export const REPEAT_COOLDOWN_MS = 2500;

export type ReadState = {
  /** último código emitido, e quando ele foi visto pela última vez */
  last: { text: string; seenAt: number } | null;
  /** leituras recentes ainda não confirmadas */
  candidates: Candidate[];
};

export const INITIAL_READ_STATE: ReadState = { last: null, candidates: [] };

/** Leitura plausível: formato aceito, tamanho mínimo e sem caractere de controle. */
export function isPlausibleRead(text: string, format: string): boolean {
  return (
    (ACCEPTED_FORMATS as readonly string[]).includes(format) &&
    text.length >= MIN_CODE_LENGTH &&
    !/[\u0000-\u001f\u007f]/.test(text)
  );
}

/**
 * Registra uma leitura e diz se ela confirma um código: `CONFIRM_READS` leituras iguais dentro de
 * `CONFIRM_WINDOW_MS`. Ao confirmar, o histórico desse código é zerado, para a próxima confirmação
 * começar do zero.
 */
export function confirmRead(
  history: Candidate[],
  read: Candidate,
): { confirmed: boolean; history: Candidate[] } {
  const recent = history.filter((c) => read.at - c.at <= CONFIRM_WINDOW_MS);
  const same = recent.filter((c) => c.text === read.text && c.format === read.format).length + 1;
  if (same >= CONFIRM_READS) {
    return { confirmed: true, history: recent.filter((c) => c.text !== read.text) };
  }
  return { confirmed: false, history: [...recent, read].slice(-30) };
}

/**
 * Uma leitura do quadro. Diz se ela deve virar um código do inventário: precisa ser plausível,
 * confirmada (duas leituras iguais) e não ser a repetição de um código que ainda está na frente da
 * câmera. Enquanto o mesmo código continua visível, o intervalo é renovado: ele só conta de novo
 * depois de sair de vista por `cooldownMs`.
 */
export function registerRead(
  state: ReadState,
  read: Candidate,
  cooldownMs = REPEAT_COOLDOWN_MS,
): { emit: boolean; state: ReadState } {
  const { last } = state;
  if (last && last.text === read.text && read.at - last.seenAt < cooldownMs) {
    return { emit: false, state: { ...state, last: { text: last.text, seenAt: read.at } } };
  }
  if (!isPlausibleRead(read.text, read.format)) return { emit: false, state };

  const outcome = confirmRead(state.candidates, read);
  if (!outcome.confirmed) return { emit: false, state: { ...state, candidates: outcome.history } };
  return { emit: true, state: { last: { text: read.text, seenAt: read.at }, candidates: outcome.history } };
}
