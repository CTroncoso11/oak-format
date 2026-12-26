/** The animated export loop: theme.css moves dashes 24px per second, so 2s at 20 fps loops seamlessly. */
export const MOTION = { fps: 20, seconds: 2 } as const;

/** Upper bound of GIF/video frames for a preset timeline: longer timelines lower the fps (not below MOTION_MIN_FPS). */
export const MOTION_MAX_FRAMES = 400;
export const MOTION_MIN_FPS = 5;

export interface FrameLoop {
  fps: number;
  seconds: number;
  /** It does not start again, so it also shows its end. */
  once?: boolean;
}

/** What the file of a drawing with actions or animations of its own does that the others do not. */
export interface ScenePlay {
  scene?: boolean;
  /** It plays one time and stays in its last frame. */
  once?: boolean;
}

/** The rates of a drawing with actions or animations of its own: a GIF counts in hundredths of a second, and these are exact in it. */
const SCENE_FPS = [MOTION.fps, 10, MOTION_MIN_FPS] as const;

/** How long after the end the last frame of what plays one time is: at that same instant, the last thing that moves is still seen. */
const AFTER_END_MS = 1;

/** The instant that a player shows for one of its round. At its end, a round that repeats is already at its start, and one that plays one time looks as the last frame of its files. */
export const shownMs = (ms: number, totalMs: number, loop: boolean): number => (loop ? Math.min(ms, totalMs - 1) : ms < totalMs ? ms : totalMs + AFTER_END_MS);

/** The moment of the loop that each frame shows, in milliseconds. */
export function frameTimes({ fps, seconds, once = false }: FrameLoop): number[] {
  const times = Array.from({ length: Math.max(1, Math.round(fps * seconds)) }, (_, i) => (i * 1000) / fps);
  return once ? [...times, seconds * 1000 + AFTER_END_MS] : times;
}

/** The dash loop without a preset; with one, the whole timeline at the same fps, slowed down only past MOTION_MAX_FRAMES. A `scene` slows down by exact steps. */
export function frameLoop(durationMs: number, { scene = false, once = false }: ScenePlay = {}): FrameLoop {
  if (durationMs <= 0) return MOTION;
  const seconds = durationMs / 1000;
  if (scene) return { fps: SCENE_FPS.find((fps) => Math.round(fps * seconds) <= MOTION_MAX_FRAMES) ?? MOTION_MIN_FPS, seconds, ...(once ? { once } : {}) };
  return { fps: Math.max(MOTION_MIN_FPS, Math.min(MOTION.fps, Math.floor(MOTION_MAX_FRAMES / seconds))), seconds };
}
