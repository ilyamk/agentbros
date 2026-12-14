import { useId, useRef, useState } from "react";
import type { LibraryItem, LibraryMotionPreview } from "@contract";
import { useI18n } from "@/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Disclosure } from "@/components/ui/disclosure";
import { Label } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";

export const previewUrl = (id: string) => `/library/preview/${encodeURIComponent(id)}`;
export const motionUrl = (id: string, format: LibraryMotionPreview["format"], part: "clip" | "poster") =>
  `/library/motion/${encodeURIComponent(id)}/${format}/${part}`;

const FORMAT_LABEL = { landscape: "16:9", vertical: "9:16", square: "1:1" } as const;
const sampleFrame = (time: number, media: LibraryMotionPreview) =>
  Math.min(media.frames - 1, Math.max(0, Math.floor((time + 1e-6) * media.fps)));

function MotionPlayer({ id, title, media }: { id: string; title: string; media: LibraryMotionPreview }) {
  const { d, f } = useI18n();
  const labels = d.library;
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [frame, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const hero = media.hero;
  const seek = (target: number) => {
    const element = video.current;
    if (!element || !ready) return;
    const next = Math.min(media.frames - 1, Math.max(0, target));
    element.pause();
    element.currentTime = (next + 0.1) / media.fps;
    setFrame(next);
  };
  const updateFrame = (element: HTMLVideoElement) => setFrame(sampleFrame(element.currentTime, media));
  if (failed)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {labels.motionUnavailable}
      </p>
    );
  return (
    <div className="grid min-w-0 gap-3">
      <video
        ref={video}
        className="max-h-[50dvh] w-full rounded-md bg-black object-contain"
        width={media.width}
        height={media.height}
        src={motionUrl(id, media.format, "clip")}
        poster={media.poster ? motionUrl(id, media.format, "poster") : undefined}
        aria-label={f(labels.previewOf, { title })}
        preload="metadata"
        controls
        playsInline
        muted={muted}
        onLoadedMetadata={() => setReady(true)}
        onTimeUpdate={(event) => updateFrame(event.currentTarget)}
        onSeeked={(event) => updateFrame(event.currentTarget)}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
        onError={() => setFailed(true)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={!ready || frame === 0} onClick={() => seek(frame - 1)}>
          {labels.frameBack}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!ready || frame === media.frames - 1}
          onClick={() => seek(frame + 1)}
        >
          {labels.frameNext}
        </Button>
        {hero !== undefined ? (
          <Button size="sm" variant="outline" disabled={!ready} onClick={() => seek(hero)}>
            {labels.heroFrame}
          </Button>
        ) : null}
        {media.audio ? (
          <Button size="sm" variant="outline" onClick={() => setMuted(!muted)} aria-pressed={!muted}>
            {muted ? labels.unmute : labels.mute}
          </Button>
        ) : null}
        <span aria-label={labels.framePosition} className="text-sm text-muted-foreground tabular-nums">
          {f(labels.frameNumber, { frame: frame + 1, total: media.frames })}
        </span>
      </div>
      {media.samples && media.samples.length > 1 ? (
        <div
          className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"
          role="group"
          aria-label={labels.sampleFrames}
        >
          {[...new Set(media.samples)].map((sample) => (
            <Button key={sample} size="sm" variant="ghost" disabled={!ready} onClick={() => seek(sample)}>
              {sample + 1}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ReviewContent({ item }: { item: LibraryItem }) {
  const { d } = useI18n();
  const formatId = useId();
  const [format, setFormat] = useState(item.motion?.[0]?.format ?? item.formats[0]);
  const media = item.motion?.find((variant) => variant.format === format);
  const strip = item.preview ? (
    <img className="max-h-[55dvh] w-full object-contain" src={previewUrl(item.id)} alt={d.library.frameStrip} />
  ) : null;
  return (
    <DialogContent className="max-w-3xl">
      <DialogHeader>
        <DialogTitle>{item.title}</DialogTitle>
        <DialogDescription>{item.description || item.id}</DialogDescription>
      </DialogHeader>
      {item.formats.length > 1 && format ? (
        <div className="flex max-w-56 flex-col gap-1">
          <Label htmlFor={formatId}>{d.library.previewFormat}</Label>
          <SelectField
            id={formatId}
            value={format}
            onValueChange={(value) => setFormat(item.formats.find((candidate) => candidate === value) ?? format)}
            options={item.formats.map((option) => ({ value: option, label: FORMAT_LABEL[option] }))}
          />
        </div>
      ) : null}
      {media ? (
        <>
          {media.stale ? <p className="text-sm text-muted-foreground">{d.library.motionStale}</p> : null}
          <MotionPlayer key={media.format} id={item.id} title={item.title} media={media} />
          {strip ? <Disclosure summary={d.library.frameStrip}>{strip}</Disclosure> : null}
        </>
      ) : (
        <>
          {strip}
          <p className="text-sm text-muted-foreground">{d.library.motionUnavailable}</p>
        </>
      )}
    </DialogContent>
  );
}

export function LibraryMotionReview({ item }: { item: LibraryItem }) {
  const { d } = useI18n();
  if (!item.preview && !item.motion?.length) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="self-start">
          {d.library.openPreview}
        </Button>
      </DialogTrigger>
      <ReviewContent item={item} />
    </Dialog>
  );
}
