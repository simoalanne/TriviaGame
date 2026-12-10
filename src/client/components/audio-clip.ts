let clip: { audio: HTMLAudioElement; timer: ReturnType<typeof setTimeout> } | null = null;

export function stopClip() {
  if (!clip) return;
  clip.audio.pause();
  clearTimeout(clip.timer);
  clip = null;
}

export function playClip(url: string) {
  stopClip();
  const audio = new Audio(url);
  audio.volume = 0.4;
  audio.play().catch(() => {});
  clip = { audio, timer: setTimeout(() => audio.pause(), 5000) };
}
