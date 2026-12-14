import React from "react";
import { ReelPreviewPlate } from "../preview-plate";
import { LogoLink } from "./LogoLink";
import { Scribble, scribbleCentre } from "./Scribble";
import { StickerPop } from "./StickerPop";
import { TapeLabel } from "./TapeLabel";

function onPlate<P extends { ground: string }>(
  Overlay: React.FC<P>,
  detail?: (props: P) => { x: number; y: number },
): React.FC<P> {
  return (props) => (
    <>
      <ReelPreviewPlate detail={detail?.(props)} />
      <Overlay {...props} ground="transparent" />
    </>
  );
}

export const LogoLinkOnPlate = onPlate(LogoLink);
export const StickerPopOnPlate = onPlate(StickerPop);
export const TapeLabelOnPlate = onPlate(TapeLabel);
export const ScribbleOnPlate = onPlate(Scribble, (props) => {
  const centre = scribbleCentre(props);
  return { x: centre.x / 1080, y: centre.y / 1920 };
});
