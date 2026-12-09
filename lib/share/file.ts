/**
 * Entrega um arquivo à pessoa pela folha de compartilhamento do aparelho (WhatsApp, Arquivos, e-mail,
 * Fotos...). Onde não há folha, baixa o arquivo. Devolve "cancelled" se a folha for fechada sem escolher
 * nada. Chame direto do toque: o navegador só abre a folha dentro do gesto da pessoa.
 */
export async function shareOrDownload(file: File, title: string): Promise<"shared" | "downloaded" | "cancelled"> {
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // falha da folha (ex.: sem permissão de gesto): cai para o download abaixo
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
