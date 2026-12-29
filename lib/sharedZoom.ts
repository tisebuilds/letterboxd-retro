export type ZoomRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function rectFromDom(rect: DOMRectReadOnly): ZoomRect {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

export async function waitFrames(count = 2): Promise<void> {
  for (let i = 0; i < count; i++) {
    await nextFrame();
  }
}

