import type { ProjectVideoProps } from "../project-props";

/** The matte file of a source frame of the subject's asset, or none when no matted window covers it. */
export const matteFileFor = (mattes: ProjectVideoProps["subjectMattes"], sourceFrame: number): string | undefined => {
  const window = mattes?.windows.find((item) => item.startFrame <= sourceFrame && sourceFrame < item.endFrame);
  return window?.pattern.replace("%05d", String(sourceFrame).padStart(5, "0"));
};

/**
 * Where object-fit: cover puts a `source`-sized picture in a `box` at `objectPosition` ("x% y%", default centred): the
 * scaled picture's size and its top-left corner, in box pixels.
 */
export function coverRect(
  source: { width: number; height: number },
  box: { width: number; height: number },
  objectPosition = "50% 50%",
): { width: number; height: number; left: number; top: number } {
  const scale = Math.max(box.width / source.width, box.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  const [px, py] = objectPosition
    .trim()
    .split(/\s+/)
    .map((part) => (part.endsWith("%") ? Number(part.slice(0, -1)) / 100 : 0.5));
  return { width, height, left: (box.width - width) * (px ?? 0.5), top: (box.height - height) * (py ?? px ?? 0.5) };
}
