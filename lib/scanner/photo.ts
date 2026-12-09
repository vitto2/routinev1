/**
 * Foto do quadro da câmera, para salvar no próprio aparelho. Não é enviada ao banco nem entra no
 * inventário: serve para guardar a imagem do código que a câmera está tentando ler.
 */

import { shareOrDownload } from "@/lib/share/file";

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
  return shareOrDownload(new File([blob], name, { type: "image/jpeg" }), "Foto do código");
}
