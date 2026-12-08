"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from "@zxing/library";
import { Camera, Copy, RefreshCw, ScanLine, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { Notice } from "@/components/ui/notice";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import {
  SCAN_ZOOM_LEVELS,
  cameraLabel,
  cropRect,
  formatLabel,
  shareableText,
  zoomPlan,
  type ScanZoom,
} from "@/lib/scanner/geometry";
import { rotateClockwise, toGrayscale } from "@/lib/scanner/luminance";
import { cn } from "@/lib/utils";

/** Formatos aceitos: os 2D (QR, Data Matrix, PDF417, Aztec) e os lineares comuns no varejo e em embalagens. */
const FORMATS = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.PDF_417,
  BarcodeFormat.AZTEC,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
  BarcodeFormat.RSS_14,
  BarcodeFormat.RSS_EXPANDED,
];

/** TRY_HARDER faz o decodificador varrer mais linhas, o que ajuda em códigos pequenos. */
const HINTS = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, FORMATS],
  [DecodeHintType.TRY_HARDER, true],
]);

/** Intervalo entre quadros analisados. Mais rápido não ganha nada: o celular esquenta e a bateria cai. */
const FRAME_INTERVAL_MS = 90;

type Phase = "starting" | "scanning" | "found" | "error";
type Found = { text: string; format: string };
type CameraOption = { id: string; label: string };
type ZoomRange = { min: number; max: number } | null;

/**
 * Abre a câmera traseira (ou a escolhida). Se o aparelho não tiver mais a câmera pedida pelo id,
 * cai para a traseira padrão em vez de falhar.
 */
async function openStream(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException("Sem acesso à câmera neste navegador", "NotSupportedError");
  }
  const resolution = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  const rear = { facingMode: { ideal: "environment" } };
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { ...resolution, ...(deviceId ? { deviceId: { exact: deviceId } } : rear) },
    });
  } catch (error) {
    if (deviceId && error instanceof DOMException && error.name === "OverconstrainedError") {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: { ...resolution, ...rear } });
    }
    throw error;
  }
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Permita o acesso à câmera para ler códigos. No iPhone: Ajustes > Safari > Câmera (ou, no app instalado, Ajustes > Routine).";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Nenhuma câmera encontrada neste aparelho.";
  if (name === "NotSupportedError") return "Este navegador não tem acesso à câmera. Abra o endereço pelo https.";
  if (name === "NotReadableError") return "A câmera está em uso por outro app. Feche-o e tente de novo.";
  return "Não foi possível abrir a câmera. Tente de novo.";
}

async function listCameras(): Promise<CameraOption[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const videos = devices.filter((d) => d.kind === "videoinput");
  const labels = videos.map((d, i) => cameraLabel(d.label, i));
  return videos.map((d, i) => {
    // duas câmeras com o mesmo nome (ex.: duas "Traseira") ganham um número para se distinguirem
    const repeated = labels.filter((l) => l === labels[i]).length > 1;
    return { id: d.deviceId, label: repeated ? `${labels[i]} ${i + 1}` : labels[i] };
  });
}

export function BarcodeScanner() {
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<ScanZoom>(1);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const zoomRangeRef = useRef<ZoomRange>(null);
  const zoomRef = useRef<ScanZoom>(1);
  const digitalZoomRef = useRef(1);
  const readerRef = useRef<MultiFormatReader | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  /** cada abertura de câmera ganha um número; laços e aberturas antigas se desligam sozinhos */
  const sessionRef = useRef(0);
  const frameCountRef = useRef(0);
  const grayRef = useRef<Uint8ClampedArray | null>(null);
  const rotatedRef = useRef<Uint8ClampedArray | null>(null);

  const stopStream = useCallback(() => {
    window.clearTimeout(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    trackRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  /** Aplica o zoom: parte no hardware (quando existe) e o resto como recorte do quadro. */
  const applyZoom = useCallback((level: ScanZoom) => {
    zoomRef.current = level;
    const plan = zoomPlan(level, zoomRangeRef.current);
    digitalZoomRef.current = plan.digital;
    const track = trackRef.current;
    if (track && plan.hardware !== null) {
      track
        .applyConstraints({ advanced: [{ zoom: plan.hardware } as MediaTrackConstraintSet] })
        .catch(() => undefined);
    }
  }, []);

  /** Lê um quadro: recorta o centro no zoom atual, converte para tons de cinza e decodifica. */
  const scanFrame = useCallback((): Found | null => {
    const video = videoRef.current;
    const reader = readerRef.current;
    if (!video || !reader || video.readyState < 2 || !video.videoWidth) return null;

    if (!canvasRef.current) canvasRef.current = document.createElement("canvas");
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    const crop = cropRect(video.videoWidth, video.videoHeight, digitalZoomRef.current);
    canvas.width = crop.dw;
    canvas.height = crop.dh;
    ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.dw, crop.dh);
    const pixels = ctx.getImageData(0, 0, crop.dw, crop.dh).data;

    let width = crop.dw;
    let height = crop.dh;
    let gray = toGrayscale(pixels, width * height, grayRef.current ?? undefined);
    grayRef.current = gray;
    // a cada dois quadros, gira a imagem: um código segurado de lado só aparece na horizontal girado
    if (frameCountRef.current++ % 2 === 1) {
      gray = rotateClockwise(gray, width, height, rotatedRef.current ?? undefined);
      rotatedRef.current = gray;
      [width, height] = [height, width];
    }

    try {
      const source = new RGBLuminanceSource(gray, width, height);
      const result = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source)));
      return { text: result.getText(), format: BarcodeFormat[result.getBarcodeFormat()] };
    } catch {
      // nenhum código neste quadro: é o caso normal, tenta o próximo
      return null;
    }
  }, []);

  const runScanLoop = useCallback(
    (session: number) => {
      const step = () => {
        if (session !== sessionRef.current) return;
        const result = scanFrame();
        if (result) {
          // leu: desliga a câmera e mostra o resultado com as opções de compartilhar
          sessionRef.current++;
          stopStream();
          setFound(result);
          setPhase("found");
          navigator.vibrate?.(80);
          return;
        }
        timerRef.current = window.setTimeout(step, FRAME_INTERVAL_MS);
      };
      step();
    },
    [scanFrame, stopStream],
  );

  const startCamera = useCallback(
    async (requestedId?: string) => {
      const session = ++sessionRef.current;
      stopStream();

      try {
        const stream = await openStream(requestedId);
        if (session !== sessionRef.current) {
          // outra abertura começou enquanto esperávamos: esta já não serve
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) {
          // componente desmontado durante a abertura: não deixa a câmera ligada
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        video.srcObject = stream;
        await video.play();
        if (session !== sessionRef.current) return;

        const capabilities = (track.getCapabilities?.() ?? {}) as { zoom?: { min: number; max: number } };
        zoomRangeRef.current = capabilities.zoom ? { min: capabilities.zoom.min, max: capabilities.zoom.max } : null;
        applyZoom(zoomRef.current);

        const activeId = track.getSettings().deviceId ?? requestedId ?? null;
        setDeviceId(activeId);
        // depois da permissão o Safari já mostra os nomes das câmeras
        setCameras(await listCameras().catch(() => []));
        setPhase("scanning");
        runScanLoop(session);
      } catch (cause) {
        if (session !== sessionRef.current) return;
        setError(cameraErrorMessage(cause));
        setPhase("error");
      }
    },
    [applyZoom, runScanLoop, stopStream],
  );

  /** Desliga a câmera e invalida laços e aberturas pendentes (usado na desmontagem). */
  const cancelCamera = useCallback(() => {
    sessionRef.current++;
    stopStream();
  }, [stopStream]);

  useEffect(() => {
    const reader = new MultiFormatReader();
    reader.setHints(HINTS);
    readerRef.current = reader;
    // fora do corpo síncrono do efeito: a abertura da câmera não roda durante o commit do React
    let active = true;
    queueMicrotask(() => {
      if (active) startCamera();
    });
    return () => {
      active = false;
      cancelCamera();
    };
  }, [startCamera, cancelCamera]);

  /** Reabre a câmera a partir de um botão: volta ao estado de "abrindo" antes de pedir o stream. */
  const restart = (requestedId?: string) => {
    setError(null);
    setFound(null);
    setPhase("starting");
    startCamera(requestedId);
  };

  const changeCamera = (id: string) => {
    setDeviceId(id);
    restart(id);
  };

  const shareResult = async () => {
    if (!found) return;
    try {
      await navigator.share({ text: shareableText(found.text) });
    } catch (cause) {
      // cancelar a folha de compartilhamento não é erro
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      toast.error("Não foi possível compartilhar. Use Copiar.");
    }
  };

  const copyResult = async () => {
    if (!found) return;
    try {
      await navigator.clipboard.writeText(shareableText(found.text));
      toast.success("Código copiado");
    } catch {
      toast.error("Não foi possível copiar. Segure o texto para selecioná-lo.");
    }
  };

  const hasShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const showFrame = phase === "starting" || phase === "scanning";

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "relative mx-auto aspect-[3/4] max-h-[62svh] w-full overflow-hidden rounded-2xl bg-black",
          !showFrame && "hidden",
        )}
      >
        {/* playsInline e muted: sem eles o iPhone abre a câmera em tela cheia */}
        <video ref={videoRef} className="size-full object-cover" playsInline muted autoPlay />
        <div aria-hidden className="pointer-events-none absolute inset-x-[10%] inset-y-[35%] rounded-xl border-2 border-white/80" />
        {phase === "starting" ? (
          <div className="absolute inset-0 grid place-items-center text-sm font-medium text-white">
            Abrindo a câmera…
          </div>
        ) : null}
      </div>

      {phase === "found" && found ? (
        <Surface tone="success" padding="md" className="space-y-4" role="status" aria-live="polite">
          <div className="flex items-center gap-3">
            <IconBadge icon={ScanLine} tone="success" />
            <div className="min-w-0">
              <p className="font-semibold">Código lido</p>
              <p className="text-sm text-muted-foreground">{formatLabel(found.format)}</p>
            </div>
          </div>
          <p className="break-all rounded-xl bg-muted/70 p-3 font-mono text-base">{found.text}</p>
          <div className="grid gap-2">
            {hasShare ? (
              <Button size="lg" onClick={shareResult}>
                <Share2 aria-hidden />
                Compartilhar
              </Button>
            ) : null}
            <Button size="lg" variant={hasShare ? "outline" : "default"} onClick={copyResult}>
              <Copy aria-hidden />
              Copiar
            </Button>
            <Button variant="ghost" onClick={() => restart(deviceId ?? undefined)}>
              <RefreshCw aria-hidden />
              Escanear outro código
            </Button>
          </div>
        </Surface>
      ) : null}

      {phase === "error" && error ? (
        <div className="space-y-3">
          <Notice icon={Camera} tone="danger" badge="danger" role="alert">
            <p>{error}</p>
          </Notice>
          <Button variant="outline" className="w-full" onClick={() => restart(deviceId ?? undefined)}>
            <RefreshCw aria-hidden />
            Tentar de novo
          </Button>
        </div>
      ) : null}

      {showFrame ? (
        <div className="space-y-4">
          {cameras.length > 1 ? (
            <Field id="scanner-camera" label="Câmera">
              {(props) => (
                <Select
                  items={cameras.map((c) => ({ value: c.id, label: c.label }))}
                  value={deviceId}
                  onValueChange={(value) => value && changeCamera(value)}
                >
                  <SelectTrigger id={props.id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {cameras.map((camera) => (
                      <SelectItem key={camera.id} value={camera.id}>
                        {camera.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          ) : null}

          <div className="space-y-2">
            <p className="text-sm font-medium">Zoom</p>
            <div role="group" aria-label="Zoom" className="flex flex-wrap gap-2">
              {SCAN_ZOOM_LEVELS.map((level) => (
                <Chip
                  key={level}
                  active={zoom === level}
                  onClick={() => {
                    setZoom(level);
                    applyZoom(level);
                  }}
                >
                  {level}×
                </Chip>
              ))}
            </div>
          </div>

          <Notice icon={ScanLine} tone="inset">
            <p>
              Para código pequeno, use 2× ou 3× e aproxime o aparelho até o código ficar nítido. Boa luz e o código
              reto ajudam.
            </p>
          </Notice>
        </div>
      ) : null}
    </div>
  );
}
