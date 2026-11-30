import { H, W, type Route } from "./core";
import { vortexScene } from "./flows";

declare const CAPTURE_ROUTE: Route;
declare global {
  interface Window {
    AGENTBROS_CAPTURE: {
      version: 1;
      ready: Promise<void>;
      seek(frame: number, viewport: { width: number; height: number; timeSec: number }): void;
    };
  }
}

const canvas = document.querySelector("canvas")!;
const context = canvas.getContext("2d", { alpha: false })!;
window.AGENTBROS_CAPTURE = {
  version: 1,
  ready: Promise.resolve(),
  seek(_frame, { width, height, timeSec }) {
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = "#03100d";
    context.fillRect(0, 0, width, height);
    const fit = Math.min(width / W, height / H);
    context.setTransform(fit, 0, 0, fit, (width - W * fit) / 2, (height - H * fit) / 2);
    vortexScene.render(context, {
      duration: vortexScene.duration,
      time: timeSec % vortexScene.duration,
      route: CAPTURE_ROUTE,
      selected: null,
      density: 1,
      seed: 13,
    });
  },
};
