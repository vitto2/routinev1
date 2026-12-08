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
import { Camera, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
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
import { cn } from "@/lib/utils";
import { confirmRead, isPlausibleRead, type Candidate } from "@/lib/scanner/confirm";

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

/** Intervalo entre quadros analisados. */
const FRAME_INTERVAL_MS = 90;
/** Mesmo código lido de novo dentro desse intervalo não gera outro aviso (o inventário também não duplica). */
const REPEAT_COOLDOWN_MS = 2500;
const AREA_STORAGE_KEY = "routine:scan-area";
/** Menor tamanho aceito ao arrastar os cantos (fração do quadro). */
const HANDLE_SIZE = "size-6";

export type ScanResult = { text: string; format: string };

type Phase = "starting" | "scanning" | "error";
type CameraOption = { id: string; label: string };
type ZoomRange = { min: number; max: number } | null;
type DragMode = "move" | "nw" | "ne" | "sw" | "se";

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

/**
 * Leitor pela câmera. A pessoa arrasta a área de leitura sobre o código e puxa os cantos para
 * ajustar o tamanho (como no app Android). Cada quadro é lido em quatro variações (normal,
 * invertido, girado e invertido girado): etiquetas de barra branca sobre preto só leem invertidas.
 *
 * Chama `onRead` a cada código novo. Não desliga sozinho: quem usa decide quando parar.
 */
export function CameraScanner({
  onRead,
  controlsTarget,
}: {
  onRead: (result: ScanResult) => void;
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
  /** cada abertura ganha um número; laços e aberturas antigas se desligam sozinhos */
  const sessionRef = useRef(0);
  const frameCountRef = useRef(0);
  const lastReadRef = useRef<{ text: string; at: number } | null>(null);
  /** leituras recentes ainda não confirmadas (ver confirmRead) */
  const candidatesRef = useRef<Candidate[]>([]);
  const onReadRef = useRef(onRead);
  const grayRef = useRef<Uint8ClampedArray | null>(null);
  const rotatedRef = useRef<Uint8ClampedArray | null>(null);
  const invertedRef = useRef<Uint8ClampedArray | null>(null);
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

  /** Lê um quadro. A variação muda a cada quadro: normal, invertido, girado, invertido girado. */
  const scanFrame = useCallback((): ScanResult | null => {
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

    const variant = frameCountRef.current++ % 4;
    let width = crop.dw;
    let height = crop.dh;
    let gray = toGrayscale(pixels, width * height, grayRef.current ?? undefined);
    grayRef.current = gray;
    if (variant >= 2) {
      gray = rotateClockwise(gray, width, height, rotatedRef.current ?? undefined);
      rotatedRef.current = gray;
      [width, height] = [height, width];
    }
    if (variant % 2 === 1) {
      gray = invertGray(gray, invertedRef.current ?? undefined);
      invertedRef.current = gray;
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
        if (result && isPlausibleRead(result.text, result.format)) {
          const now = Date.now();
          // só entra o código lido mais de uma vez seguida: leitura solta costuma ser ruído da cena
          const outcome = confirmRead(candidatesRef.current, { ...result, at: now });
          candidatesRef.current = outcome.history;
          const last = lastReadRef.current;
          const repeat = last !== null && last.text === result.text && now - last.at < REPEAT_COOLDOWN_MS;
          if (outcome.confirmed && !repeat) {
            lastReadRef.current = { text: result.text, at: now };
            navigator.vibrate?.(60);
            onReadRef.current(result);
          }
        }
        timerRef.current = window.setTimeout(step, FRAME_INTERVAL_MS);
      };
      step();
    },
    [scanFrame],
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
    <div className="space-y-4">
      {/* o vídeo fica montado mesmo em erro (escondido): reabrir a câmera depende dele existir */}
      <div
        ref={frameRef}
        className={cn("relative w-full overflow-hidden rounded-2xl bg-black", phase === "error" && "hidden")}
        // altura limitada para a lista e os botões continuarem visíveis; a largura é a da página
        style={{ height: "42svh", minHeight: 200 }}
      >
        {/* playsInline e muted: sem eles o iPhone abre a câmera em tela cheia */}
        <video ref={videoRef} className="size-full object-contain" playsInline muted autoPlay />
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

      {phase === "scanning" ? (controlsTarget ? createPortal(controls, controlsTarget) : controls) : null}
    </div>
  );
}
