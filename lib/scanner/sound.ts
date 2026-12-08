/**
 * Bipe de confirmação. O navegador só libera o som depois de um toque da pessoa, então
 * `unlockBeep` é chamado no botão "Começar leitura". No iPhone, o botão de silêncio também
 * silencia o som do app; nesse caso só o aviso de vibração (Android) segue.
 */
let context: AudioContext | null = null;

export function unlockBeep(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    context ??= new Ctor();
    void context.resume();
  } catch {
    // sem áudio: a leitura continua, só sem bipe
  }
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
