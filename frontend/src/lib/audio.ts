/**
 * AudioManager — handles voice playback for agent speech.
 * Decodes base64 MP3 → blob → Audio element.
 * Queue-based: speeches play sequentially (no overlapping).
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

  get volume(): number {
    return this._volume;
  }

  set volume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(m: boolean) {
    this._muted = m;
  }

  /** Play agent speech audio, returns duration in ms */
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
      return;
    }

    this.playing = true;
    const item = this.queue.shift()!;

    try {
      if (this._muted) {
        // Even when muted, estimate duration for speech bubble timing
        item.resolve(2000);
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

      const durationMs = await new Promise<number>((resolveAudio, rejectAudio) => {
        audio.onloadedmetadata = () => {
          const dur = audio.duration * 1000;
          audio.play().catch(rejectAudio);
          audio.onended = () => {
            URL.revokeObjectURL(url);
            resolveAudio(dur);
          };
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          rejectAudio(new Error("Audio playback failed"));
        };
      });

      item.resolve(durationMs);
    } catch (err) {
      // Graceful degradation — don't block on audio errors
      console.warn("Audio playback error:", err);
      item.resolve(2000); // fallback duration
    }

    this.processQueue();
  }

  /** Clear the queue and stop playback */
  clear(): void {
    this.queue = [];
    this.playing = false;
  }
}
