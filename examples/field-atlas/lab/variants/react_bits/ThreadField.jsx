import { useEffect, useRef } from "react";

export function ThreadField({ count, intensity, separated, colour, paused, interactive }) {
  const ref = useRef(null);
  const phase = useRef(0);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let previous;
    let x = 0.5;
    let y = 0.5;
    const render = (stamp) => {
      if (!paused && !document.hidden && previous !== undefined) phase.current += Math.min(45, stamp - previous) / 1000;
      previous = stamp;
      const t = phase.current;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      for (let line = 0; line < count; line++) {
        const spacing = (line + 0.5) / count - 0.5;
        const offset = line * 0.51;
        ctx.beginPath();
        for (let i = 0; i <= 82; i++) {
          const a = i / 82;
          const envelope = Math.sin(a * Math.PI);
          const distance = interactive ? Math.exp(-15 * (a - x) ** 2) * (y - 0.5) * 0.16 : 0;
          const wave =
            (0.12 * Math.sin(a * 8 + t + offset) + 0.07 * Math.sin(a * 16 - t * 1.25 + offset * 0.8)) * intensity;
          const py = height * (0.5 + spacing * (separated ? 0.74 : 0.43) + envelope * (wave + distance));
          if (i === 0) ctx.moveTo(a * width, py);
          else ctx.lineTo(a * width, py);
        }
        ctx.strokeStyle = line % 5 === 0 ? colour : "#88c9b9";
        ctx.globalAlpha = line % 5 === 0 ? 0.46 : 0.19;
        ctx.lineWidth = line % 5 === 0 ? 1.5 : 0.85;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!paused) frame = requestAnimationFrame(render);
    };
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(box.width));
      canvas.height = Math.max(1, Math.round(box.height));
      if (paused) render(0);
    };
    const pointer = (event) => {
      const box = canvas.getBoundingClientRect();
      x = (event.clientX - box.left) / box.width;
      y = (event.clientY - box.top) / box.height;
    };
    const bounds = new ResizeObserver(resize);
    bounds.observe(canvas);
    canvas.parentElement.addEventListener("pointermove", pointer);
    resize();
    if (!paused) frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      bounds.disconnect();
      canvas.parentElement?.removeEventListener("pointermove", pointer);
    };
  }, [count, intensity, separated, colour, paused, interactive]);
  return <canvas ref={ref} className="threads-container" aria-hidden="true" />;
}
