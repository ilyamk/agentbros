/**
 * Render quality profiles: one place for the output size multiplier, frame rate and encoder settings of every render
 * (project renders, walkthroughs), set from YouTube's recommended upload settings
 * (https://support.google.com/youtube/answer/1722171, read 2026-12-15): MP4 with the moov atom first, H.264 High,
 * progressive, 4:2:0, BT.709, AAC-LC at 48 kHz and 384 kbps stereo, and SDR bitrates of 35-45 Mbps (4K, 24-30 fps),
 * 53-68 Mbps (4K, 48-60 fps), 8 Mbps (1080p30) and 12 Mbps (1080p60). Compositions keep their layout size (1920x1080
 * landscape); `scale` multiplies the output, so vector type and UI render at full density and media is drawn from its
 * own pixels. A 4K upload also earns YouTube's VP9/AV1 encodes, which look better even when played at 1080p.
 */

export type RenderProfileId = "draft" | "standard" | "youtube-1080p60" | "master-4k" | "master-4k60";

export type RenderProfile = {
  id: RenderProfileId;
  description: string;
  /** Output pixels per composition pixel: 2 turns a 1920x1080 composition into 3840x2160. */
  scale: 1 | 2;
  /** Frames a second. Project timelines are authored at 30; walkthroughs capture at the profile's rate. */
  fps: 30 | 60;
  /** Constant quality (crf) for drafts, or a target video bitrate for uploads; never both. */
  crf?: number;
  videoBitrate?: `${number}M`;
  audioBitrate: `${number}k`;
  x264Preset: "veryfast" | "medium" | "slow";
  /** Short tag for file names: 1080p30, 2160p60. */
  tag: string;
};

export const RENDER_PROFILES: Record<RenderProfileId, RenderProfile> = {
  draft: {
    id: "draft",
    description: "Fast review copy: 1080p30, crf 23",
    scale: 1,
    fps: 30,
    crf: 23,
    audioBitrate: "192k",
    x264Preset: "veryfast",
    tag: "1080p30",
  },
  standard: {
    id: "standard",
    description: "The default: 1080p30, crf 16, social and website embeds",
    scale: 1,
    fps: 30,
    crf: 16,
    audioBitrate: "320k",
    x264Preset: "medium",
    tag: "1080p30",
  },
  "youtube-1080p60": {
    id: "youtube-1080p60",
    description: "1080p60 at 12 Mbps (YouTube's high-frame-rate 1080p)",
    scale: 1,
    fps: 60,
    videoBitrate: "12M",
    audioBitrate: "384k",
    x264Preset: "slow",
    tag: "1080p60",
  },
  "master-4k": {
    id: "master-4k",
    description: "4K master at 30 fps and 45 Mbps: YouTube, then cut-downs from it",
    scale: 2,
    fps: 30,
    videoBitrate: "45M",
    audioBitrate: "384k",
    x264Preset: "slow",
    tag: "2160p30",
  },
  "master-4k60": {
    id: "master-4k60",
    description: "4K master at 60 fps and 68 Mbps: screencasts, where pointer and camera motion need the frames",
    scale: 2,
    fps: 60,
    videoBitrate: "68M",
    audioBitrate: "384k",
    x264Preset: "slow",
    tag: "2160p60",
  },
};

export const RENDER_PROFILE_IDS = Object.keys(RENDER_PROFILES) as RenderProfileId[];

export const renderProfile = (id: string | undefined): RenderProfile => {
  const profile = RENDER_PROFILES[(id ?? "standard") as RenderProfileId];
  if (!profile) throw new Error(`Unknown render profile ${id}; one of ${RENDER_PROFILE_IDS.join(", ")}`);
  return profile;
};

/** renderMedia options for a profile (Remotion), beside its codec. */
export const renderMediaOptions = (profile: RenderProfile) => ({
  codec: "h264" as const,
  scale: profile.scale,
  ...(profile.videoBitrate ? { videoBitrate: profile.videoBitrate } : { crf: profile.crf }),
  audioBitrate: profile.audioBitrate,
  audioCodec: "aac" as const,
  x264Preset: profile.x264Preset,
  colorSpace: "bt709" as const,
  pixelFormat: "yuv420p" as const,
});

/** The same settings as `remotion render` flags. */
export const renderCliFlags = (profile: RenderProfile): string[] => {
  const options = renderMediaOptions(profile);
  return [
    "--codec=h264",
    `--scale=${options.scale}`,
    ...(profile.videoBitrate ? [`--video-bitrate=${profile.videoBitrate}`] : [`--crf=${profile.crf}`]),
    `--audio-bitrate=${options.audioBitrate}`,
    `--x264-preset=${options.x264Preset}`,
    "--color-space=bt709",
    "--pixel-format=yuv420p",
  ];
};

/** Output size of a composition under a profile. */
export const outputSize = (profile: RenderProfile, width: number, height: number) => ({
  width: width * profile.scale,
  height: height * profile.scale,
});

/**
 * The least capture device scale for a screen shown `stageWidthPx` composition pixels wide from a viewport `viewportWidth`
 * CSS pixels wide, zoomed up to `zoom`, under a profile: below it the camera would upscale the capture.
 */
export const captureScaleFor = (profile: RenderProfile, stageWidthPx: number, viewportWidth: number, zoom = 1.6) =>
  Math.min(4, Math.ceil((stageWidthPx / viewportWidth) * profile.scale * zoom * 2) / 2);
