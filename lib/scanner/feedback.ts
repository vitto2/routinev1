/**
 * Aviso de leitura: bipe e vibração. O navegador só libera o som depois de um toque da pessoa, então
 * `unlockBeep` é chamado no botão que começa a leitura.
 *
 * iPhone: o Safari não tem API de vibração (`vibrate` não faz nada) e, com a chave de silêncio
 * ligada, o som do app também fica mudo. Para o bipe tocar com a chave ligada, pedimos a sessão de
 * áudio "playback" quando o navegador oferece (Safari 16.4+). Isso não foi testado num iPhone real.
 */

type AudioSession = { type: string };

let context: AudioContext | null = null;

function setAudioSession(type: "playback" | "auto"): void {
  try {
    const session = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;
    if (session) session.type = type;
  } catch {
    // navegador sem o recurso: segue com o padrão
  }
}

export function unlockBeep(): void {
  setAudioSession("playback");
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    context ??= new Ctor();
    void context.resume();
  } catch {
    // sem áudio: a leitura continua, só sem bipe
  }
}

/** Devolve a sessão de áudio ao padrão quando a leitura para. */
export function releaseBeep(): void {
  setAudioSession("auto");
}

export function playBeep(): void {
  const ctx = context;
  if (!ctx) return;
  const now = ctx.currentTime;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = 1000;
  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.16);
}

/** Vibração curta na leitura. Android e navegadores com a API vibram; iPhone não tem essa API. */
export function vibrateRead(): void {
  try {
    navigator.vibrate?.(80);
  } catch {
    // sem API de vibração: só o bipe e a cor
  }
}
