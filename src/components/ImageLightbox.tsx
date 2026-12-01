import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Minus, Plus, X } from "lucide-react";
import { saveGeneratedImageBytes, savePreviewImageBytes } from "../imageSave";
import { base64ToBytes, getMetadata, readFileBase64 } from "../fsClient";
import "./ImageLightbox.css";

export type ImagePreviewZoomCommand =
  | { type: "step-zoom"; delta: number }
  | { type: "reset-zoom" };

let previewZoomHandler: ((command: ImagePreviewZoomCommand) => void) | null = null;

export function dispatchImagePreviewZoom(command: ImagePreviewZoomCommand): boolean {
  if (!previewZoomHandler) return false;
  previewZoomHandler(command);
  return true;
}

export const LIGHTBOX_ZOOM_RAMP = [
  25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500,
];

const MAX_LOCAL_IMAGE_BYTES = 25 * 1024 * 1024;

function sniffLocalImageMime(bytes: Uint8Array): string | null {
  const matches = (offset: number, values: number[]) =>
    values.every((value, index) => bytes[offset + index] === value);
  if (bytes.length >= 29 && matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (bytes.length >= 4 && matches(0, [255, 216, 255]) && matches(bytes.length - 2, [255, 217])) return "image/jpeg";
  if (
    bytes.length >= 13 &&
    (matches(0, [71, 73, 70, 56, 55, 97]) || matches(0, [71, 73, 70, 56, 57, 97]))
  ) {
    return "image/gif";
  }
  if (bytes.length >= 20 && matches(0, [82, 73, 70, 70]) && matches(8, [87, 69, 66, 80])) {
    const size = bytes[4] + bytes[5] * 256 + bytes[6] * 65536 + bytes[7] * 16777216;
    if (size + 8 === bytes.length && matches(12, [86, 80, 56]) && [32, 76, 88].includes(bytes[15])) {
      return "image/webp";
    }
  }
  if (bytes.length >= 16 && matches(4, [102, 116, 121, 112])) {
    const size = bytes[0] * 16777216 + bytes[1] * 65536 + bytes[2] * 256 + bytes[3];
    if (size >= 16 && size <= bytes.length && size % 4 === 0) {
      for (let offset = 8; offset + 4 <= size; offset += 4) {
        if (
          offset !== 12 &&
          (matches(offset, [97, 118, 105, 102]) || matches(offset, [97, 118, 105, 115]))
        ) {
          return "image/avif";
        }
      }
    }
  }
  return null;
}

function parseLocalImageFilePath(value?: string | null): string | null {
  if (!value) return null;
  if (/^file:/i.test(value)) {
    try {
      const url = new URL(value);
      if (url.protocol !== "file:" || (url.hostname && url.hostname !== "localhost") || url.search || url.hash) {
        return null;
      }
      value = decodeURIComponent(url.pathname).replace(/^\/([a-z]:\/)/i, "$1");
    } catch {
      return null;
    }
  }
  return !/[\x00-\x1f]/.test(value) && /^(?:[a-z]:[\\/]|\/[^/])/i.test(value) ? value : null;
}

function isDirectPreviewUrl(value?: string | null): boolean {
  if (!value) return false;
  return /^(?:data:image\/(?:png|jpeg|jpg|gif|webp|avif|svg\+xml);base64,|data:image\/svg\+xml(?:;charset=utf-8)?,|blob:|https?:\/\/)/i.test(value);
}

export interface ImageLightboxProps {
  id: string;
  title: string;
  /** Direct data:/blob:/https:// URL or local absolute/file:// image path. */
  src: string;
  /** Optional local filesystem path for direct local-file download fallback. */
  localPath?: string;
  /** Optional accessibility text panel (Appshot AX tree). */
  text?: string;
  /** Optional trigger element to restore focus to on close. */
  trigger?: React.RefObject<HTMLElement | null>;
  /** Optional attribute check matching Appshot trigger identity on close. */
  triggerMatchAttr?: string;
  onClose: () => void;
  onImageError?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  imageDraggable?: boolean;
  /** Optional custom download handler; defaults to preview/generated image save. */
  onDownload?: (resolvedSrc: string) => Promise<void>;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  id,
  title,
  src,
  localPath,
  text = "",
  trigger,
  triggerMatchAttr = "data-appshot-id",
  onClose,
  onImageError,
  onPrevious,
  onNext,
  imageDraggable = false,
  onDownload,
}) => {
  const [showText, setShowText] = useState(false);
  const [natural, setNatural] = useState<{ src: string; width: number; height: number } | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [explicitZoom, setExplicitZoom] = useState<number | null>(null);
  const [download, setDownload] = useState({ busy: false, error: false });
  const [isMousePanning, setIsMousePanning] = useState(false);
  const [resolvedLocal, setResolvedLocal] = useState<{
    key: string;
    src: string | null;
    error: boolean;
  } | null>(null);

  const directUrl = isDirectPreviewUrl(src) ? src : null;
  const fsPath = directUrl ? null : parseLocalImageFilePath(localPath || src);

  useEffect(() => {
    if (!fsPath) return;
    let active = true;
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const meta = await getMetadata(fsPath);
        if (!active) return;
        if (!meta.isFile || meta.isDirectory) throw new Error("Unavailable image");
        const encoded = await readFileBase64(fsPath);
        if (!active) return;
        if (
          encoded.length > Math.ceil(MAX_LOCAL_IMAGE_BYTES / 3) * 4 ||
          encoded.length % 4 !== 0 ||
          !/^[a-z\d+/]*={0,2}$/i.test(encoded)
        ) {
          throw new Error("Invalid image");
        }
        const bytes = base64ToBytes(encoded);
        const mime = sniffLocalImageMime(bytes);
        if (!active) return;
        if (!bytes.length || bytes.length > MAX_LOCAL_IMAGE_BYTES || !mime) {
          throw new Error("Invalid image");
        }
        objectUrl = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: mime }));
        setResolvedLocal({ key: fsPath, src: objectUrl, error: false });
      } catch {
        if (active) setResolvedLocal({ key: fsPath, src: null, error: true });
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fsPath]);

  const effectiveSrc = directUrl ?? (resolvedLocal?.key === fsPath ? resolvedLocal.src : null);
  const localLoadError = Boolean(fsPath && resolvedLocal?.key === fsPath && resolvedLocal.error);

  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    distance?: number;
    zoom?: number;
    pointerType?: string;
  } | null>(null);
  const animationFrame = useRef<number | null>(null);
  const downloadEpoch = useRef(0);
  const saving = useRef(false);
  const mounted = useRef(false);

  const hasText = text.trim().length > 0;
  const dimensions = effectiveSrc && natural?.src === effectiveSrc ? natural : null;
  const fit =
    dimensions && viewportSize.width > 0 && viewportSize.height > 0
      ? Math.min(1, viewportSize.width / dimensions.width, viewportSize.height / dimensions.height) * 100
      : null;
  const zoom = explicitZoom ?? fit;
  const ramp = [...LIGHTBOX_ZOOM_RAMP, ...(fit == null || LIGHTBOX_ZOOM_RAMP.includes(fit) ? [] : [fit])].sort(
    (a, b) => a - b
  );
  const minimum = ramp[0];
  const maximum = ramp[ramp.length - 1];
  const canPan =
    !showText &&
    Boolean(
      dimensions &&
        zoom != null &&
        viewportSize.width > 0 &&
        viewportSize.height > 0 &&
        ((dimensions.width * zoom) / 100 > viewportSize.width + 2 ||
          (dimensions.height * zoom) / 100 > viewportSize.height + 2)
    );

  const zoomAt = (next: number, point?: { x: number; y: number }) => {
    if (zoom == null || !viewport.current) return;
    const area = viewport.current;
    const rect = area.getBoundingClientRect();
    const x = point ? point.x - rect.left : rect.width / 2;
    const y = point ? point.y - rect.top : rect.height / 2;
    const clamped = Math.max(minimum, Math.min(maximum, next));
    const ratio = clamped / zoom;
    const left = (area.scrollLeft + x) * ratio - x;
    const top = (area.scrollTop + y) * ratio - y;
    setExplicitZoom(clamped);
    if (animationFrame.current != null) cancelAnimationFrame(animationFrame.current);
    animationFrame.current = requestAnimationFrame(() => {
      animationFrame.current = null;
      if (viewport.current === area) {
        area.scrollLeft = left;
        area.scrollTop = top;
      }
    });
  };

  const reset = () => {
    setExplicitZoom(null);
    if (viewport.current) {
      viewport.current.scrollLeft = 0;
      viewport.current.scrollTop = 0;
    }
  };

  const step = (direction: number) => {
    if (zoom == null) return;
    const next =
      direction > 0
        ? ramp.find((value) => value > zoom)
        : [...ramp].reverse().find((value) => value < zoom);
    if (next != null) zoomAt(next);
  };

  const zoomConsumer = useRef<(command: ImagePreviewZoomCommand) => void>(() => {});
  zoomConsumer.current = (command) => {
    if (showText) return;
    if (command.type === "reset-zoom") reset();
    else step(command.delta);
  };

  useEffect(() => {
    const previous = previewZoomHandler;
    const handler = (command: ImagePreviewZoomCommand) => zoomConsumer.current(command);
    previewZoomHandler = handler;
    return () => {
      if (previewZoomHandler === handler) previewZoomHandler = previous;
    };
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      downloadEpoch.current++;
      if (animationFrame.current != null) cancelAnimationFrame(animationFrame.current);
    };
  }, []);

  useEffect(() => {
    downloadEpoch.current++;
    saving.current = false;
    setDownload({ busy: false, error: false });
    setExplicitZoom(null);
    setShowText(false);
    setIsMousePanning(false);
  }, [src]);

  useEffect(() => {
    const original = trigger?.current ?? null;
    close.current?.focus();
    const containFocus = (event: FocusEvent) => {
      if (document.hasFocus() && event.target instanceof Node && !dialog.current?.contains(event.target)) {
        close.current?.focus();
      }
    };
    document.addEventListener("focusin", containFocus);
    return () => {
      document.removeEventListener("focusin", containFocus);
      if (
        document.hasFocus() &&
        original?.isConnected &&
        (!triggerMatchAttr || original.getAttribute(triggerMatchAttr) === id || original.getAttribute(triggerMatchAttr) == null)
      ) {
        original.focus({ preventScroll: true });
      }
    };
  }, [id, trigger, triggerMatchAttr]);

  useEffect(() => {
    const area = viewport.current;
    if (!area) return;
    const measure = () => {
      const rect = area.getBoundingClientRect();
      setViewportSize({ width: rect.width, height: rect.height });
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(area);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    const area = viewport.current;
    if (!area || showText) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || zoom == null) return;
      event.preventDefault();
      event.stopPropagation();
      const delta =
        event.deltaMode === 1 ? 16 * event.deltaY : event.deltaMode === 2 ? 800 * event.deltaY : event.deltaY;
      zoomAt(zoom * Math.exp(-delta / 200), { x: event.clientX, y: event.clientY });
    };
    area.addEventListener("wheel", wheel, { passive: false });
    return () => {
      area.removeEventListener("wheel", wheel);
    };
  }, [effectiveSrc, showText, zoom, fit]);

  useEffect(
    () => () => {
      for (const pointer of pointers.current.keys()) {
        if (viewport.current?.hasPointerCapture?.(pointer)) {
          viewport.current.releasePointerCapture(pointer);
        }
      }
      pointers.current.clear();
      gesture.current = null;
    },
    [effectiveSrc, showText]
  );

  const canDownload = Boolean(
    dimensions &&
      effectiveSrc &&
      (/^(?:data:image\/(?:png|jpeg|jpg|gif|webp|avif|svg\+xml);base64,|data:image\/svg\+xml(?:;charset=utf-8)?,|blob:|https?:\/\/)/i.test(effectiveSrc) ||
        Boolean(localPath || fsPath) ||
        Boolean(onDownload))
  );

  const downloadImage = async () => {
    if (saving.current || !canDownload || !effectiveSrc) return;
    saving.current = true;
    const epoch = ++downloadEpoch.current;
    setDownload({ busy: true, error: false });
    try {
      if (onDownload) {
        await onDownload(effectiveSrc);
      } else if (/^data:image\/svg\+xml(?:;charset=utf-8)?(?:;base64)?,/i.test(effectiveSrc)) {
        const anchor = document.createElement("a");
        anchor.href = effectiveSrc;
        const safeName = (title || "image").replace(/[\\/:*?"<>|]+/g, "_");
        anchor.download = /\.svg$/i.test(safeName) ? safeName : `${safeName}.svg`;
        anchor.rel = "noreferrer";
        anchor.click();
      } else if (/^(?:data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,|blob:)/i.test(effectiveSrc)) {
        await savePreviewImageBytes(effectiveSrc);
      } else if (localPath || fsPath) {
        await saveGeneratedImageBytes({ path: localPath || fsPath || undefined });
      } else if (/^https?:\/\//i.test(effectiveSrc)) {
        try {
          await saveGeneratedImageBytes({ src: effectiveSrc });
        } catch {
          const anchor = document.createElement("a");
          anchor.href = effectiveSrc;
          anchor.download = title || "image";
          anchor.rel = "noreferrer";
          anchor.target = "_blank";
          anchor.click();
        }
      }
    } catch {
      if (mounted.current && downloadEpoch.current === epoch) {
        setDownload({ busy: false, error: true });
      }
      return;
    } finally {
      if (downloadEpoch.current === epoch) saving.current = false;
    }
    if (mounted.current && downloadEpoch.current === epoch) {
      setDownload({ busy: false, error: false });
    }
  };

  const releasePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const remaining = [...pointers.current.values()][0];
    gesture.current =
      remaining && viewport.current
        ? { ...remaining, left: viewport.current.scrollLeft, top: viewport.current.scrollTop }
        : null;
    if (pointers.current.size === 0) {
      setIsMousePanning(false);
    }
  };

  const modal = (
    <div className="appshot-preview-backdrop image-lightbox-backdrop">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="appshot-preview image-lightbox"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
          if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
            if (event.key === "ArrowLeft" && onPrevious) {
              event.preventDefault();
              event.stopPropagation();
              onPrevious();
            }
            if (event.key === "ArrowRight" && onNext) {
              event.preventDefault();
              event.stopPropagation();
              onNext();
            }
          }
          if (event.key !== "Tab") return;
          const buttons = [...(dialog.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
          const first = buttons[0];
          const last = buttons.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          }
          if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <div className="appshot-preview-toolbar image-lightbox-toolbar">
          {hasText && (
            <button
              type="button"
              aria-pressed={showText}
              aria-label={showText ? "显示屏幕截图" : "显示无障碍文本"}
              onClick={() => setShowText((value) => !value)}
            >
              查看文本
            </button>
          )}
          <button
            type="button"
            aria-label="下载图片"
            disabled={download.busy || !canDownload}
            onClick={() => void downloadImage()}
          >
            <Download size={18} aria-hidden="true" />
          </button>
          <button ref={close} type="button" aria-label="关闭图片预览" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {onPrevious && (
          <button
            className="appshot-preview-previous image-lightbox-previous"
            type="button"
            aria-label="上一张图像"
            onClick={onPrevious}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
        )}
        {onNext && (
          <button
            className="appshot-preview-next image-lightbox-next"
            type="button"
            aria-label="下一张图像"
            onClick={onNext}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}

        <div
          ref={viewport}
          className={
            "appshot-preview-viewport" +
            (showText ? " appshot-preview-text-mode" : "")
          }
          data-pannable={canPan && !isMousePanning ? "true" : undefined}
          data-panning={isMousePanning ? "true" : undefined}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
          onPointerDownCapture={(event) => {
            if (showText) return;
            const isTouch = event.pointerType === "touch";
            const isMouseDrag = event.pointerType === "mouse" && event.button === 0 && canPan;
            if (!isTouch && !isMouseDrag) return;
            if (isMouseDrag && event.target === event.currentTarget) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const points = [...pointers.current.values()];
            gesture.current = {
              x: event.clientX,
              y: event.clientY,
              left: event.currentTarget.scrollLeft,
              top: event.currentTarget.scrollTop,
              pointerType: event.pointerType,
              ...(isTouch && points.length === 2 && zoom != null
                ? { distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), zoom }
                : {}),
            };
            if (isMouseDrag) {
              setIsMousePanning(true);
            }
          }}
          onPointerMoveCapture={(event) => {
            if (showText || !pointers.current.has(event.pointerId) || !gesture.current) return;
            const isTouch = event.pointerType === "touch";
            const isMouseDrag = gesture.current.pointerType === "mouse";
            if (!isTouch && !isMouseDrag) return;
            event.preventDefault();
            event.stopPropagation();
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const points = [...pointers.current.values()];
            const start = gesture.current;
            if (isTouch && points.length >= 2 && start.distance && start.zoom) {
              zoomAt(
                (start.zoom * Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)) / start.distance,
                { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 }
              );
            } else {
              event.currentTarget.scrollLeft = start.left - (event.clientX - start.x);
              event.currentTarget.scrollTop = start.top - (event.clientY - start.y);
            }
          }}
          onPointerUpCapture={releasePointer}
          onPointerCancelCapture={releasePointer}
        >
          {showText && hasText ? (
            <div className="appshot-text-preview" onPointerDown={(event) => event.stopPropagation()}>
              <div className="appshot-text-heading">纯文本</div>
              <div className="appshot-text-body">
                <pre>{text.trim()}</pre>
              </div>
            </div>
          ) : localLoadError ? (
            <div className="image-lightbox-status" role="alert">
              无法打开图像预览
            </div>
          ) : !effectiveSrc ? (
            <div className="image-lightbox-status" role="status">
              图像加载中
            </div>
          ) : (
            <img
              className="appshot-preview-image image-lightbox-image"
              src={effectiveSrc}
              alt={title}
              draggable={imageDraggable && !canPan}
              style={
                dimensions && zoom != null
                  ? { width: (dimensions.width * zoom) / 100, height: (dimensions.height * zoom) / 100 }
                  : undefined
              }
              onPointerDown={(event) => {
                if (!canPan) event.stopPropagation();
              }}
              onLoad={(event) => {
                const image = event.currentTarget;
                if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                  setNatural({ src: effectiveSrc, width: image.naturalWidth, height: image.naturalHeight });
                }
              }}
              onError={() => {
                onImageError?.();
                onClose();
              }}
            />
          )}
        </div>

        {!showText && (
          <div className="appshot-preview-zoom">
            <button
              type="button"
              aria-label="缩小图片"
              disabled={zoom == null || zoom <= minimum}
              onClick={() => step(-1)}
            >
              <Minus size={18} aria-hidden="true" />
            </button>
            <span>{zoom == null ? "—" : Math.round(zoom) + "%"}</span>
            <button
              type="button"
              aria-label="放大图片"
              disabled={zoom == null || zoom >= maximum}
              onClick={() => step(1)}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        {download.error && (
          <div className="appshot-preview-error image-lightbox-error" role="alert">
            无法保存图片
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" && document.body ? createPortal(modal, document.body) : modal;
};
