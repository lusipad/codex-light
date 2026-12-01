import React, { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import type { AppshotContext } from "../appshotContext";
import { base64ToBytes, getMetadata, readFileBase64 } from "../fsClient";
import {
  ImageLightbox,
  dispatchImagePreviewZoom,
  type ImagePreviewZoomCommand,
} from "./ImageLightbox";
import "./AppshotAttachment.css";

export { dispatchImagePreviewZoom, type ImagePreviewZoomCommand };

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const imageData = (value?: string | null) => value && /^data:image\/(?:png|jpeg);base64,[a-z\d+/]+=*$/i.test(value) ? value : null;
const userImageData = (value?: string | null) => value && /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z\d+/]+=*$/i.test(value) ? value : null;
function localImageMime(bytes: Uint8Array, ordinary: boolean): string | null {
  const matches = (offset: number, values: number[]) => values.every((value, index) => bytes[offset + index] === value);
  if (bytes.length >= 29 && matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (bytes.length >= 4 && matches(0, [255, 216, 255]) && matches(bytes.length - 2, [255, 217])) return "image/jpeg";
  if (!ordinary) return null;
  if (bytes.length >= 13 && (matches(0, [71, 73, 70, 56, 55, 97]) || matches(0, [71, 73, 70, 56, 57, 97]))) return "image/gif";
  if (bytes.length >= 20 && matches(0, [82, 73, 70, 70]) && matches(8, [87, 69, 66, 80])) {
    const size = bytes[4] + bytes[5] * 256 + bytes[6] * 65536 + bytes[7] * 16777216;
    if (size + 8 === bytes.length && matches(12, [86, 80, 56]) && [32, 76, 88].includes(bytes[15])) return "image/webp";
  }
  if (bytes.length >= 16 && matches(4, [102, 116, 121, 112])) {
    const size = bytes[0] * 16777216 + bytes[1] * 65536 + bytes[2] * 256 + bytes[3];
    if (size >= 16 && size <= bytes.length && size % 4 === 0) {
      for (let offset = 8; offset + 4 <= size; offset += 4) {
        if (offset !== 12 && (matches(offset, [97, 118, 105, 102]) || matches(offset, [97, 118, 105, 115]))) return "image/avif";
      }
    }
  }
  return null;
}
function localImagePath(value?: string | null): string | null {
  if (!value) return null;
  if (/^file:/i.test(value)) {
    try {
      const url = new URL(value);
      if (url.protocol !== "file:" || url.hostname && url.hostname !== "localhost" || url.search || url.hash) return null;
      value = decodeURIComponent(url.pathname).replace(/^\/([a-z]:\/)/i, "$1");
    } catch { return null; }
  }
  return !/[\x00-\x1f]/.test(value) && /^(?:[a-z]:[\\/]|\/[^/])/i.test(value) ? value : null;
}

function useImageSource(context: Pick<AppshotContext, "imageDataUrl" | "imagePath"> | null, id: string, ordinary = false) {
  const inline = ordinary ? userImageData(context?.imageDataUrl) : imageData(context?.imageDataUrl);
  const path = inline ? null : localImagePath(context?.imagePath);
  const binding = useMemo(() => ({ id, path, ordinary }), [id, path, ordinary]);
  const [local, setLocal] = useState<{ binding: typeof binding; src: string | null; error: boolean } | null>(null);
  useEffect(() => {
    if (!path) return;
    let active = true, url: string | null = null;
    void (async () => {
      try {
        const metadata = await getMetadata(path);
        if (!active) return;
        if (!metadata.isFile || metadata.isDirectory) throw new Error("Unavailable image");
        const encoded = await readFileBase64(path);
        if (!active) return;
        if (encoded.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 || encoded.length % 4 || !/^[a-z\d+/]*={0,2}$/i.test(encoded)) throw new Error("Invalid image");
        const bytes = base64ToBytes(encoded);
        const mime = localImageMime(bytes, ordinary);
        if (!active) return;
        if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || !mime) throw new Error("Invalid image");
        url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: mime }));
        setLocal({ binding, src: url, error: false });
      } catch { if (active) setLocal({ binding, src: null, error: true }); }
    })();
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [binding, path]);
  const candidate = inline ?? (local?.binding === binding ? local.src : null);
  const [failed, setFailed] = useState<{ binding: typeof binding; src: string } | null>(null);
  const decodeFailed = failed?.binding === binding && failed.src === candidate;
  return {
    src: decodeFailed ? null : candidate,
    error: !!decodeFailed || local?.binding === binding && local.error || !!(context?.imageDataUrl || context?.imagePath) && !inline && !path,
    onError: () => { if (candidate) setFailed({ binding, src: candidate }); },
  };
}

export function AppshotAttachment({ id, context, pending = false, handoffHeightReady, variant = "composer", onRemove }: {
  id: string; context: AppshotContext | null; pending?: boolean; handoffHeightReady?: boolean; variant?: "composer" | "thread"; onRemove?: () => void;
}) {
  const { src, error, onError } = useImageSource(context, id);
  const title = context?.windowTitle?.trim() || context?.appName || "";
  const transition = imageData(context?.transitionSnapshotDataUrl);
  const icon = imageData(context?.appIconDataUrl);
  const rawHeight = context?.transitionSnapshotHeight;
  const height = typeof rawHeight === "number" && Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 140;
  const [opened, setOpened] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ src: string; width: number; height: number } | null>(null);
  const trigger = useRef<HTMLDivElement>(null);
  const previewable = !pending && !!src;
  const expanded = !pending || handoffHeightReady !== false;
  useEffect(() => { setOpened(null); }, [id, pending, src]);
  const screenshotHeight = dimensions?.src === src && dimensions.width > 0 && dimensions.height > 0
    ? Math.min(232 / dimensions.width, 140 / dimensions.height) * dimensions.height : 140;
  return <>
    <div ref={trigger} data-appshot-attachment="true" data-appshot-id={id} data-appshot-capture-request-id={pending ? id : undefined}
      aria-label={!pending && title || undefined} className={`appshot-attachment appshot-attachment-${variant}${pending ? " appshot-attachment-pending" : ""}`}
      style={variant === "composer" ? { height: expanded ? height + 8 : 0, width: expanded ? 232 : 0, flexBasis: expanded ? 232 : 0, marginRight: `calc(var(--composer-attachment-gap, calc(var(--spacing) * 3)) * ${expanded ? 0 : -1})` } : undefined}
      role={previewable ? "button" : undefined} tabIndex={previewable ? 0 : undefined}
      onClick={previewable ? () => setOpened(id) : undefined}
      onKeyDown={previewable ? event => {
        if (event.target !== event.currentTarget || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpened(id); }
      } : undefined}>
      <div className="appshot-attachment-card" data-appshot-attachment-card="true">
        {variant === "composer" ? (
          !pending && transition ? (
            <div className="appshot-transition" style={{ height }}>
              <img src={transition} alt="" aria-hidden="true" draggable={false} style={{ height, width: 232 }} />
            </div>
          ) : !pending && src ? (
            <div className="appshot-transition appshot-transition-fallback" style={{ height }}>
              <div className="appshot-composer-frame">
                <img src={src} alt={title} draggable={false} onError={onError} />
                {icon && <img className="appshot-app-icon" src={icon} alt="" aria-hidden="true" draggable={false} />}
              </div>
              {title && <div className="appshot-composer-title">{title}</div>}
            </div>
          ) : (
            <div className="appshot-transition" style={{ height }}>
              <span aria-hidden="true" style={{ height, width: 232 }} />
            </div>
          )
        ) : <>
          <div className="appshot-thread-visual"><div className="appshot-thread-image" style={{ height: screenshotHeight }}>
            {src && <img src={src} alt={title} draggable={false} onLoad={event => {
              const image = event.currentTarget;
              setDimensions({ src, width: image.naturalWidth, height: image.naturalHeight });
            }} onError={onError} />}
          </div>{icon && <img className="appshot-app-icon" src={icon} alt="" aria-hidden="true" draggable={false} />}</div>
          <div className="appshot-thread-title">{title}</div>
        </>}
        {!pending && onRemove && <button type="button" className="appshot-remove" aria-label={`移除 ${title}`} onClick={event => { event.stopPropagation(); onRemove(); }}><X size={12} aria-hidden="true" /></button>}
        {!pending && error && <span className="appshot-image-error" role="status">无法加载快照图片</span>}
      </div>
    </div>
    {opened === id && previewable && src && <ImageLightbox key={id} id={id} title={title} src={src} text={context?.axTree ?? ""} trigger={trigger} onClose={() => setOpened(null)} onImageError={onError} />}
  </>;
}

function UserImageAttachment({ source, id, open, onOpenChange, onUnavailable, onPrevious, onNext }: {
  source: string; id: string; open: boolean; onOpenChange: (open: boolean) => void; onUnavailable: () => void; onPrevious?: () => void; onNext?: () => void;
}) {
  const inline = userImageData(source);
  const { src, error, onError } = useImageSource({ imageDataUrl: inline, imagePath: inline ? null : source }, id, true);
  const trigger = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) { onUnavailable(); if (open) onOpenChange(false); } }, [error, open]);
  if (error) return <div className="user-image-thumbnail user-image-failed" role="img" aria-label="图片加载失败">失败</div>;
  if (!src) return <div className="user-image-thumbnail" aria-busy="true" />;
  return <><div ref={trigger} className="user-image-thumbnail" data-appshot-id={id} role="button" tabIndex={0} aria-label="用户附件"
    onClick={() => onOpenChange(true)} onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenChange(true); }
    }}><img src={src} alt="用户附件" referrerPolicy="no-referrer" onError={onError} /></div>
    {open && <ImageLightbox key={source} id={id} title="用户附件" src={src} text="" trigger={trigger} onClose={() => onOpenChange(false)} onImageError={onError} onPrevious={onPrevious} onNext={onNext} imageDraggable />}</>;
}

export function UserImageAttachments({ sources, id }: { sources: string[]; id: string }) {
  const signature = JSON.stringify(sources);
  const binding = useMemo(() => ({ id, sources }), [id, signature]);
  const currentBinding = useRef(binding), mounted = useRef(true);
  currentBinding.current = binding;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [selection, setSelection] = useState<{ binding: typeof binding; index: number } | null>(null);
  const [failed, setFailed] = useState<{ binding: typeof binding; indices: number[] } | null>(null);
  const unavailable = failed?.binding === binding ? failed.indices : [];
  const available = sources.map((_, index) => index).filter(index => !unavailable.includes(index));
  return <>{sources.map((source, index) => {
    const position = available.indexOf(index), previous = available[position - 1], next = available[position + 1];
    return <UserImageAttachment key={index + ":" + source} source={source} id={id + "-image-" + index} open={selection?.binding === binding && selection.index === index}
      onOpenChange={open => {
        if (mounted.current && currentBinding.current === binding) setSelection(old => open ? { binding, index } : old?.binding === binding && old.index === index ? null : old);
      }}
      onUnavailable={() => { if (mounted.current && currentBinding.current === binding) setFailed(old => {
        const indices = old?.binding === binding ? old.indices : [];
        return indices.includes(index) ? old : { binding, indices: [...indices, index] };
      }); }}
      onPrevious={previous == null ? undefined : () => {
        if (mounted.current && currentBinding.current === binding) setSelection(old => old?.binding === binding && old.index === index ? { binding, index: previous } : old);
      }}
      onNext={next == null ? undefined : () => {
        if (mounted.current && currentBinding.current === binding) setSelection(old => old?.binding === binding && old.index === index ? { binding, index: next } : old);
      }} />;
  })}</>;
}
