/**
 * Foto do quadro da câmera, para salvar no próprio aparelho. Não é enviada ao banco nem entra no
 * inventário: serve para guardar a imagem do código que a câmera está tentando ler.
 */

/** Quadro atual do vídeo, no tamanho original da câmera, em JPEG. Null se a câmera ainda não tem imagem. */
export async function captureFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const { videoWidth: width, videoHeight: height } = video;
  if (!width || !height || video.readyState < 2) return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92));
}

/** Nome do arquivo com a data e hora do aparelho: codigo-20261208-103015.jpg */
export function photoFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `codigo-${day}-${time}.jpg`;
}

/**
 * Salva a foto no aparelho. Com a folha de compartilhamento (iPhone e Android), a pessoa escolhe
 * "Salvar imagem" ou "Salvar" e a foto vai para as fotos. Sem ela, baixa o arquivo.
 * Devolve "cancelled" se a pessoa fechar a folha sem escolher nada.
 */
export async function savePhoto(blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], name, { type: "image/jpeg" });

  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Foto do código" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // falha da folha (ex.: sem permissão de gesto): cai para o download abaixo
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
