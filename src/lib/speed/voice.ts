import type { AlertAction } from './alert-machine';

export function alertText(a: AlertAction): string {
  return a.type === 'overspeed' ? `Quá tốc độ, giới hạn ${a.kmh}` : `Giới hạn ${a.kmh}`;
}

export function pickVietnameseVoice<V extends { lang: string }>(voices: V[]): V | null {
  return voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ?? null;
}

export interface Voice {
  /** Gọi trong một thao tác chạm của người dùng (iOS bắt buộc) để mở khoá âm thanh. */
  unlock(): void;
  /** priority: huỷ câu đang đọc (chỉ đường quan trọng hơn cảnh báo tốc độ). */
  speak(text: string, opts?: { priority?: boolean }): void;
}

const BEEP_HZ = 880;
const BEEP_S = 0.3;

/** Chỉ gọi ở client. Không có giọng tiếng Việt hoặc speechSynthesis → tiếng bíp. */
export function createVoice(): Voice {
  let ctx: AudioContext | null = null;
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

  const audio = (): AudioContext | null => {
    try {
      ctx ??= new AudioContext();
      return ctx;
    } catch {
      return null;
    }
  };

  const beep = () => {
    const c = audio();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.frequency.value = BEEP_HZ;
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + BEEP_S);
    } catch {
      // bỏ qua: thiết bị không phát được âm thanh
    }
  };

  return {
    unlock() {
      void audio()?.resume().catch(() => undefined);
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        synth?.speak(u);
      } catch {
        // bỏ qua
      }
    },
    speak(text, opts) {
      if (!synth) return beep();
      try {
        const voices = synth.getVoices();
        const vi = pickVietnameseVoice(voices);
        // Danh sách giọng có thể chưa tải xong (rỗng): vẫn đọc với lang vi-VN để trình duyệt tự chọn.
        if (voices.length > 0 && !vi) return beep();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = vi?.lang ?? 'vi-VN';
        if (vi) {
          try {
            u.voice = vi;
          } catch {
            // một số môi trường không cho gán voice
          }
        }
        if (opts?.priority) synth.cancel();
        synth.speak(u);
      } catch {
        beep();
      }
    },
  };
}
