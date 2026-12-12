import React from "react";
import { Sequence, useVideoConfig } from "remotion";
import { ReelStudy } from "./ReelStudy";
import { modes, profiles, sequenceWindow, referenceStarts, studyDefaults, type Study, type StudyProps } from "./plan";

type SequenceProps = {
  series: "A" | "B";
  heading: string;
  source?: Partial<
    Pick<
      StudyProps,
      "plate" | "matte" | "clean" | "images" | "sourceStart" | "sourceFps" | "sourceFrames" | "focusX" | "focusY"
    >
  >;
  edits?: Partial<Record<Study, Partial<Omit<StudyProps, "mode" | "lengthFrames" | "guide">>>>;
};

/** Use the source clock across the sequence. An individual edit may choose a different sourceStart. */
export const StudySequence: React.FC<SequenceProps> = ({ series, heading, source = {}, edits = {} }) => {
  const { fps } = useVideoConfig();
  if (fps < 5) throw new Error("Use at least 5 fps to fit two frames in the shortest study.");
  return (
    <>
      {modes
        .filter((mode) => profiles[mode].source.startsWith(series))
        .map((mode) => {
          const { start, lengthFrames } = sequenceWindow(mode, fps);
          const props = {
            ...studyDefaults(mode),
            ...source,
            sourceFrames:
              source.sourceFrames ?? Math.ceil((referenceStarts[series].at(-1)! * (source.sourceFps ?? 30)) / 30),
            ...edits[mode],
            lengthFrames,
            guide: heading,
          };
          return (
            <Sequence key={mode} from={start} durationInFrames={lengthFrames} name={profiles[mode].title}>
              <ReelStudy {...props} sourceOffset={edits[mode]?.sourceStart === undefined ? start : 0} />
            </Sequence>
          );
        })}
    </>
  );
};
