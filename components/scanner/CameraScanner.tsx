"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from "@zxing/library";
import { Camera, CheckCircle2, RefreshCw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-field";
import { Notice } from "@/components/ui/notice";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DEFAULT_SCAN_AREA,
  SCAN_ZOOM_LEVELS,
  cameraLabel,
  clampScanArea,
  fitContain,
  roiCrop,
  zoomPlan,
  type ScanArea,
  type ScanZoom,
} from "@/lib/scanner/geometry";
import { invertGray, rotateClockwise, toGrayscale } from "@/lib/scanner/luminance";
import { INITIAL_READ_STATE, registerRead, type ReadState } from "@/lib/scanner/confirm";
import { playBeep, vibrateRead } from "@/lib/scanner/feedback";
import { captureFrame, photoFileName, savePhoto } from "@/lib/scanner/photo";
import { variantFlags, variantOrder } from "@/lib/scanner/variants";
import { cn } from "@/lib/utils";

/**
 * Formatos que o decodificador procura: os mesmos de ACCEPTED_FORMATS (lib/scanner/confirm.ts).
 * Menos formatos = menos chance de a câmera "ler" um padrão que não é código.
 */
const FORMATS = [
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
];

/** TRY_HARDER faz o decodificador varrer mais linhas, o que ajuda em código pequeno. */
const HINTS = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, FORMATS],
  [DecodeHintType.TRY_HARDER, true],
]);

/** Sem requestVideoFrameCallback (navegador antigo): intervalo entre tentativas. */
const FALLBACK_FRAME_MS = 50;
/** Quanto tempo o aviso de leitura fica na tela. */
const FEEDBACK_MS = 4000;
/** Duração do pisca na moldura da câmera. */
const FLASH_MS = 450;
const AREA_STORAGE_KEY = "routine:scan-area";
/** Tamanho das alças de canto da área de leitura. */
const HANDLE_SIZE = "size-6";

export type ScanResult = { text: string; format: string };
/** "added": código novo, entrou na lista. "duplicate": o código já estava na lista. */
export type ReadOutcome = "added" | "duplicate";

type Phase = "starting" | "scanning" | "error";
type CameraOption = { id: string; label: string };
type ZoomRange = { min: number; max: number } | null;
type DragMode = "move" | "nw" | "ne" | "sw" | "se";
type Feedback = { kind: ReadOutcome; code: string };
type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * Abre a câmera traseira (ou a escolhida). Se o aparelho não tiver mais a câmera pedida pelo id,
 * cai para a traseira padrão em vez de falhar.
 */
async function openStream(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException("Sem acesso à câmera neste navegador", "NotSupportedError");
  }
  // pede a maior resolução que o aparelho oferecer: código pequeno precisa de pixels
  const resolution = { width: { ideal: 3840 }, height: { ideal: 2160 } };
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
  if (name === "NotReadableError") return "A câmera está em uso por outro app. Feche-o e tente de novo.";
  if (name === "NotSupportedError") return "Este navegador não tem acesso à câmera. Abra o endereço pelo https.";
  return "Não foi possível abrir a câmera. Tente de novo.";
}

async function listCameras(): Promise<CameraOption[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const videos = devices.filter((d) => d.kind === "videoinput");
  const labels = videos.map((d, i) => cameraLabel(d.label, i));
  return videos.map((d, i) => {
    // duas câmeras com o mesmo nome ganham um número para se distinguirem
    const repeated = labels.filter((l) => l === labels[i]).length > 1;
    return { id: d.deviceId, label: repeated ? `${labels[i]} ${i + 1}` : labels[i] };
  });
}

function loadSavedArea(): ScanArea {
  try {
    const raw = window.localStorage.getItem(AREA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ScanArea>;
      if ([parsed.x, parsed.y, parsed.w, parsed.h].every((v) => typeof v === "number")) {
        return clampScanArea(parsed as ScanArea);
      }
    }
  } catch {
    // área salva inválida: usa a padrão
  }
  return DEFAULT_SCAN_AREA;
}

/** Aviso logo abaixo da câmera: verde para código novo, âmbar para o que já estava na lista. */
function ReadBanner({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) {
    return (
      <p className="flex min-h-14 items-center text-sm text-muted-foreground">
        Aponte a área de leitura para o código.
      </p>
    );
  }
  if (feedback.kind === "added") {
    return (
      <div role="status" aria-live="polite" className="flex min-h-14 items-center gap-3 rounded-2xl bg-success px-4 py-3 text-success-foreground">
        <CheckCircle2 className="size-6 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide">Lido e adicionado</p>
          <p className="truncate font-mono text-base font-semibold">{feedback.code}</p>
        </div>
      </div>
    );
  }
  return (
    <Notice icon={TriangleAlert} tone="warning" badge="warning" role="status">
      <p>
        Já estava na lista: <span className="font-mono font-semibold">{feedback.code}</span>
      </p>
    </Notice>
  );
}

/**
 * Leitor pela câmera. A pessoa arrasta a área de leitura sobre o código e puxa os cantos para
 * ajustar o tamanho (como no app Android).
 *
 * Decodifica a cada quadro novo da câmera (requestVideoFrameCallback), uma variação por quadro: normal,
 * invertida, girada e girada invertida. A variação que leu por último fica em metade dos quadros.
 *
 * `onRead` é chamado para cada código novo e devolve se ele entrou na lista ("added") ou já
 * estava ("duplicate"). Com isso o leitor dá o aviso: bipe e vibração só no código novo.
 * Também tira a foto do quadro, que é salva no aparelho e não vai ao inventário.
 */
export function CameraScanner({
  onRead,
  controlsTarget,
}: {
  onRead: (result: ScanResult) => ReadOutcome;
  /** onde os controles (câmera, zoom) aparecem; sem ele, ficam logo abaixo da moldura */
  controlsTarget?: HTMLElement | null;
}) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<ScanZoom>(1);
  const [area, setArea] = useState<ScanArea>(DEFAULT_SCAN_AREA);
  /** tamanho do quadro de vídeo (em pixels da câmera) e da moldura na tela */
  const [videoSize, setVideoSize] = useState({ w: 3, h: 4 });
  const [frameBox, setFrameBox] = useState({ w: 0, h: 0 });
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [flash, setFlash] = useState<ReadOutcome | null>(null);
  const [photo, setPhoto] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const zoomRangeRef = useRef<ZoomRange>(null);
  const zoomRef = useRef<ScanZoom>(1);
  const digitalZoomRef = useRef(1);
  const areaRef = useRef<ScanArea>(DEFAULT_SCAN_AREA);
  const readerRef = useRef<MultiFormatReader | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const frameHandleRef = useRef<number | null>(null);
  /** cada abertura ganha um número; laços e aberturas antigas se desligam sozinhos */
  const sessionRef = useRef(0);
  /** posição na sequência de variações (ver variantOrder) */
  const stepRef = useRef(0);
  /** variação que leu código por último (null até a primeira leitura) */
  const preferredRef = useRef<number | null>(null);
  /** o que já foi lido e as leituras ainda não confirmadas (ver registerRead) */
  const readStateRef = useRef<ReadState>(INITIAL_READ_STATE);
  const onReadRef = useRef(onRead);
  const grayRef = useRef<Uint8ClampedArray | null>(null);
  const rotatedRef = useRef<Uint8ClampedArray | null>(null);
  const invertedRef = useRef<Uint8ClampedArray | null>(null);
  const feedbackTimerRef = useRef<number | undefined>(undefined);
  const flashTimerRef = useRef<number | undefined>(undefined);
  const photoUrlRef = useRef<string | null>(null);
  const dragRef = useRef<{ mode: DragMode; x: number; y: number; start: ScanArea; width: number; height: number } | null>(
    null,
  );

  useEffect(() => {
    onReadRef.current = onRead;
  });

  // mede a moldura: a área de leitura é posicionada em relação à imagem encaixada nela
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      setFrameBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const stopStream = useCallback(() => {
    window.clearTimeout(timerRef.current);
    const video = videoRef.current as VideoWithFrames | null;
    if (frameHandleRef.current !== null) {
      video?.cancelVideoFrameCallback?.(frameHandleRef.current);
      frameHandleRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    trackRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  /** Zoom: parte no hardware (quando a câmera oferece) e o resto encolhe a área de leitura. */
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

  /** Decodifica o quadro atual numa variação. Null quando não há código nessa variação. */
  const decodeVariant = useCallback((variant: number): ScanResult | null => {
    const video = videoRef.current;
    const reader = readerRef.current;
    if (!video || !reader || video.readyState < 2 || !video.videoWidth) return null;

    if (!canvasRef.current) canvasRef.current = document.createElement("canvas");
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    const crop = roiCrop(video.videoWidth, video.videoHeight, areaRef.current, digitalZoomRef.current);
    canvas.width = crop.dw;
    canvas.height = crop.dh;
    ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.dw, crop.dh);
    const pixels = ctx.getImageData(0, 0, crop.dw, crop.dh).data;

    const { rotate, invert } = variantFlags(variant);
    let width = crop.dw;
    let height = crop.dh;
    let gray = toGrayscale(pixels, width * height, grayRef.current ?? undefined);
    grayRef.current = gray;
    if (rotate) {
      gray = rotateClockwise(gray, width, height, rotatedRef.current ?? undefined);
      rotatedRef.current = gray;
      [width, height] = [height, width];
    }
    if (invert) {
      gray = invertGray(gray, invertedRef.current ?? undefined);
      invertedRef.current = gray;
    }

    try {
      const source = new RGBLuminanceSource(gray, width, height);
      const result = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source)));
      return { text: result.getText(), format: BarcodeFormat[result.getBarcodeFormat()] };
    } catch {
      // nenhum código nesta variação: é o caso normal, tenta a próxima
      return null;
    }
  }, []);

  /** Pisca a moldura e mostra o aviso. Bipe e vibração só para código novo. */
  const showFeedback = useCallback((kind: ReadOutcome, code: string) => {
    if (kind === "added") {
      playBeep();
      vibrateRead();
    }
    setFeedback({ kind, code });
    setFlash(kind);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), FEEDBACK_MS);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), FLASH_MS);
  }, []);

  /** Decide se a leitura vira um código do inventário (confirmação e repetição, ver registerRead). */
  const handleDecoded = useCallback(
    (result: ScanResult) => {
      const { emit, state } = registerRead(readStateRef.current, { ...result, at: Date.now() });
      readStateRef.current = state;
      if (emit) showFeedback(onReadRef.current(result), result.text);
    },
    [showFeedback],
  );

  /**
   * Laço de leitura: roda a cada quadro novo da câmera (ou por intervalo, se o navegador não tiver
   * requestVideoFrameCallback). Um quadro é decodificado por vez, então não há leituras sobrepostas.
   */
  const runScanLoop = useCallback(
    (session: number) => {
      function decodeNext() {
        const order = variantOrder(preferredRef.current);
        const variant = order[stepRef.current++ % order.length];
        const result = decodeVariant(variant);
        if (result) {
          preferredRef.current = variant;
          handleDecoded(result);
        }
      }

      function schedule() {
        if (session !== sessionRef.current) return;
        const video = videoRef.current as VideoWithFrames | null;
        if (video?.requestVideoFrameCallback) {
          frameHandleRef.current = video.requestVideoFrameCallback(tick);
        } else {
          timerRef.current = window.setTimeout(tick, FALLBACK_FRAME_MS);
        }
      }

      function tick() {
        frameHandleRef.current = null;
        if (session !== sessionRef.current) return;
        try {
          decodeNext();
        } catch {
          // um quadro com problema (ex.: vídeo ainda sem imagem) não derruba o laço
        }
        schedule();
      }

      schedule();
    },
    [decodeVariant, handleDecoded],
  );

  const startCamera = useCallback(
    async (requestedId?: string) => {
      const session = ++sessionRef.current;
      stopStream();

      try {
        const stream = await openStream(requestedId);
        const video = videoRef.current;
        if (session !== sessionRef.current || !video) {
          // outra abertura começou, ou o componente saiu da tela: esta câmera não serve
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        video.srcObject = stream;
        await video.play();
        if (session !== sessionRef.current) return;

        if (video.videoWidth && video.videoHeight) setVideoSize({ w: video.videoWidth, h: video.videoHeight });
        const capabilities = (track.getCapabilities?.() ?? {}) as { zoom?: { min: number; max: number } };
        zoomRangeRef.current = capabilities.zoom ? { min: capabilities.zoom.min, max: capabilities.zoom.max } : null;
        applyZoom(zoomRef.current);

        const saved = loadSavedArea();
        areaRef.current = saved;
        setArea(saved);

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

  /** Reabre a câmera a partir de um botão. */
  const restart = (requestedId?: string) => {
    setError(null);
    setPhase("starting");
    startCamera(requestedId);
  };

  const changeCamera = (id: string) => {
    setDeviceId(id);
    restart(id);
  };

  const changeZoom = (level: ScanZoom) => {
    setZoom(level);
    applyZoom(level);
  };

  /** Tira a foto do quadro atual e abre a confirmação para salvar no aparelho. */
  const takePhoto = async () => {
    const video = videoRef.current;
    const blob = video ? await captureFrame(video) : null;
    if (!blob) {
      toast.error("A câmera ainda não tem imagem. Tente de novo em instantes.");
      return;
    }
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    const url = URL.createObjectURL(blob);
    photoUrlRef.current = url;
    setPhoto({ url, blob, name: photoFileName(new Date()) });
  };

  const closePhoto = () => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current = null;
    setPhoto(null);
  };

  /** Chamado pelo botão "Salvar no celular": a foto só sai do app por essa ação. */
  const savePhotoNow = async () => {
    if (!photo) return;
    setSavingPhoto(true);
    try {
      const result = await savePhoto(photo.blob, photo.name);
      if (result === "cancelled") return;
      closePhoto();
      if (result === "downloaded") toast.success("Foto baixada no aparelho.");
    } catch {
      toast.error("Não foi possível salvar a foto. Tente de novo.");
    } finally {
      setSavingPhoto(false);
    }
  };

  /** Arrastar a área (pelo meio) ou um canto. A área é guardada no aparelho ao soltar. */
  const handleDragStart = (mode: DragMode, event: ReactPointerEvent<HTMLElement>) => {
    const frame = frameRef.current;
    const video = videoRef.current;
    if (!frame || !video) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = frame.getBoundingClientRect();
    // o arraste é medido em relação à imagem encaixada, não à moldura inteira
    const content = fitContain(rect.width, rect.height, video.videoWidth, video.videoHeight);
    dragRef.current = { mode, x: event.clientX, y: event.clientY, start: areaRef.current, width: content.width, height: content.height };
  };

  const handleDragMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.width || !drag.height) return;
    const dx = (event.clientX - drag.x) / drag.width;
    const dy = (event.clientY - drag.y) / drag.height;
    const s = drag.start;
    let next: ScanArea;
    switch (drag.mode) {
      case "move":
        next = { ...s, x: s.x + dx, y: s.y + dy };
        break;
      case "nw":
        next = { x: s.x + dx, y: s.y + dy, w: s.w - dx, h: s.h - dy };
        break;
      case "ne":
        next = { x: s.x, y: s.y + dy, w: s.w + dx, h: s.h - dy };
        break;
      case "sw":
        next = { x: s.x + dx, y: s.y, w: s.w - dx, h: s.h + dy };
        break;
      case "se":
        next = { ...s, w: s.w + dx, h: s.h + dy };
        break;
    }
    areaRef.current = clampScanArea(next);
    setArea(areaRef.current);
  };

  const handleDragEnd = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      window.localStorage.setItem(AREA_STORAGE_KEY, JSON.stringify(areaRef.current));
    } catch {
      // sem armazenamento (modo privado): a área vale só nesta abertura
    }
  };

  const resetArea = () => {
    areaRef.current = DEFAULT_SCAN_AREA;
    setArea(DEFAULT_SCAN_AREA);
    try {
      window.localStorage.removeItem(AREA_STORAGE_KEY);
    } catch {
      // nada a limpar
    }
  };

  // o canto para a propagação: sem isso, o arraste do pai começaria junto e mexeria a área duas vezes.
  // Mover e soltar sobem até o pai, que é quem tem o controle do arraste.
  const renderHandle = (mode: DragMode, className: string) => (
    <div
      aria-hidden
      onPointerDown={(event) => {
        event.stopPropagation();
        handleDragStart(mode, event);
      }}
      className={cn("absolute touch-none rounded-sm border-2 border-white bg-primary/80", HANDLE_SIZE, className)}
    />
  );

  const content = fitContain(frameBox.w, frameBox.h, videoSize.w, videoSize.h);

  const controls = (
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

      <div className="flex items-end justify-between gap-3">
        <div className="space-y-2">
          <p className="text-sm font-medium">Zoom</p>
          <div role="group" aria-label="Zoom" className="flex flex-wrap gap-2">
            {SCAN_ZOOM_LEVELS.map((level) => (
              <Chip key={level} active={zoom === level} onClick={() => changeZoom(level)}>
                {level}×
              </Chip>
            ))}
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={resetArea}>
          Área padrão
        </Button>
      </div>

      <Notice icon={Camera} tone="inset">
        <p>
          Arraste a área sobre o código e puxe os cantos para deixá-la do tamanho dele. Código pequeno pede
          aproximar o aparelho até ele ficar nítido, com boa luz.
        </p>
      </Notice>
    </div>
  );

  return (
    <div className="space-y-3">
      {/* o vídeo fica montado mesmo em erro (escondido): reabrir a câmera depende dele existir */}
      <div
        ref={frameRef}
        className={cn("relative w-full overflow-hidden rounded-2xl bg-black", phase === "error" && "hidden")}
        // altura limitada para a lista e os botões continuarem visíveis; a largura é a da página
        style={{ height: "42svh", minHeight: 200 }}
      >
        {/* playsInline e muted: sem eles o iPhone abre a câmera em tela cheia */}
        <video ref={videoRef} className="size-full object-contain" playsInline muted autoPlay />
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 rounded-2xl ring-4 ring-inset transition-opacity duration-300",
            flash === "added" && "ring-success",
            flash === "duplicate" && "ring-warning",
            flash ? "opacity-100" : "opacity-0",
          )}
        />
        {phase === "starting" ? (
          <div className="absolute inset-0 grid place-items-center text-sm font-medium text-white">
            Abrindo a câmera…
          </div>
        ) : null}
        {phase === "scanning" && content.width ? (
          <div
            role="group"
            aria-label="Área de leitura: arraste para mover, puxe os cantos para mudar o tamanho"
            onPointerDown={(event) => handleDragStart("move", event)}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="absolute touch-none cursor-move rounded-md border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
            style={{
              left: content.left + area.x * content.width,
              top: content.top + area.y * content.height,
              width: area.w * content.width,
              height: area.h * content.height,
            }}
          >
            {renderHandle("nw", "-left-3 -top-3 cursor-nwse-resize")}
            {renderHandle("ne", "-right-3 -top-3 cursor-nesw-resize")}
            {renderHandle("sw", "-bottom-3 -left-3 cursor-nesw-resize")}
            {renderHandle("se", "-bottom-3 -right-3 cursor-nwse-resize")}
          </div>
        ) : null}
      </div>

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

      {phase === "scanning" ? (
        <>
          <ReadBanner feedback={feedback} />
          <Button variant="outline" className="w-full" onClick={takePhoto}>
            <Camera aria-hidden />
            Tirar foto
          </Button>
        </>
      ) : null}

      {phase === "scanning" ? (controlsTarget ? createPortal(controls, controlsTarget) : controls) : null}

      <Dialog open={photo !== null} onOpenChange={(open) => (open ? undefined : closePhoto())}>
        <DialogContent showCloseButton={false} className="gap-4">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold tracking-tight">Foto do código</DialogTitle>
            <DialogDescription>Salva no seu aparelho. Ela não vai para o inventário.</DialogDescription>
          </DialogHeader>
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagem local (blob:), não passa pelo otimizador
            <img src={photo.url} alt="Foto capturada da câmera" className="w-full rounded-xl" />
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={closePhoto} disabled={savingPhoto}>
              Descartar
            </Button>
            <Button onClick={savePhotoNow} disabled={savingPhoto}>
              Salvar no celular
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
