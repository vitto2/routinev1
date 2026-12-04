const FAILED = "Não foi possível concluir agora. Tente de novo.";

/**
 * Chama uma ação do servidor sem deixar a exceção estourar na tela.
 * Uma falha de rede vira `{ ok: false, message }`, o mesmo formato que as ações já devolvem.
 */
export async function settle<T>(task: () => Promise<T>): Promise<T | { ok: false; message: string }> {
  try {
    return await task();
  } catch {
    return { ok: false, message: FAILED };
  }
}
