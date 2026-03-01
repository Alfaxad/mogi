/**
 * AudioManager — handles voice playback for agent speech.
 * Decodes base64 MP3 → blob → Audio element.
 * Queue-based: speeches play sequentially (no overlapping).
 *
 * Voice-first design: playAgentSpeech resolves as soon as audio
 * STARTS playing (not when it ends), so the UI can reveal text
 * in sync with the voice.
 */

interface QueueItem {
  audioBase64: string;
  resolve: (durationMs: number) => void;
  reject: (err: Error) => void;
}

export class AudioManager {
  private queue: QueueItem[] = [];
  private playing = false;
  private _volume = 0.8;
  private _muted = false;
  private currentAudio: HTMLAudioElement | null = null;
  private audioContextUnlocked = false;

  /**
   * Call this from a user gesture (click) to unlock audio playback.
   * Browsers block Audio.play() unless triggered from a user gesture.
   * This creates a silent audio context to satisfy the autoplay policy.
   */
  unlockAudioContext(): void {
    if (this.audioContextUnlocked) return;
    try {
      const ctx = new (window.AudioContext || (window as unknown as Record<string, typeof AudioContext>).webkitAudioContext)();
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      this.audioContextUnlocked = true;
    } catch {
      // Silently fail — will try again on next user gesture
    }
  }

  get volume(): number {
    return this._volume;
  }

  set volume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    if (this.currentAudio) {
      this.currentAudio.volume = this._volume;
    }
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(m: boolean) {
    this._muted = m;
    if (this.currentAudio) {
      this.currentAudio.muted = m;
    }
  }

  /**
   * Play agent speech audio.
   * Resolves with duration in ms as soon as audio STARTS playing.
   * The queue ensures speeches play sequentially (no overlapping).
   */
  playAgentSpeech(audioBase64: string): Promise<number> {
    return new Promise((resolve, reject) => {
      this.queue.push({ audioBase64, resolve, reject });
      if (!this.playing) {
        this.processQueue();
      }
    });
  }

  private async processQueue(): Promise<void> {
    if (this.queue.length === 0) {
      this.playing = false;
      this.currentAudio = null;
      return;
    }

    this.playing = true;
    const item = this.queue.shift()!;

    try {
      if (this._muted) {
        // Even when muted, estimate duration for speech bubble timing
        item.resolve(2000);
        // Wait a short pause before next item (simulate speech time)
        await new Promise((r) => setTimeout(r, 2000));
        this.processQueue();
        return;
      }

      const byteString = atob(item.audioBase64);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = this._volume;
      audio.muted = this._muted;
      this.currentAudio = audio;

      // Wait for audio to finish before processing next in queue
      await new Promise<void>((resolvePlayback, rejectPlayback) => {
        audio.onloadedmetadata = () => {
          const durationMs = audio.duration * 1000;
          audio.play()
            .then(() => {
              // Resolve the caller's promise NOW — audio has started playing
              // This is the voice-first moment: text can be revealed
              item.resolve(durationMs);
            })
            .catch(rejectPlayback);

          audio.onended = () => {
            URL.revokeObjectURL(url);
            this.currentAudio = null;
            resolvePlayback(); // Queue moves to next item
          };
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          this.currentAudio = null;
          rejectPlayback(new Error("Audio playback failed"));
        };
      });
    } catch (err) {
      // Graceful degradation — don't block on audio errors
      console.warn("Audio playback error:", err);
      item.resolve(2000); // fallback duration
    }

    this.processQueue();
  }

  /** Clear the queue and stop playback */
  clear(): void {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
    this.queue = [];
    this.playing = false;
  }
}
