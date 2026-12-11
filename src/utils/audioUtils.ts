export async function measureAudioFile(
  file: File
): Promise<{ duration: number; peaks: number[] }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (AudioCtx) {
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const channelData = decoded.getChannelData(0);
      const barCount = 120;
      const step = Math.max(1, Math.floor(channelData.length / barCount));
      const peaks: number[] = [];
      let maxPeak = 0.01;
      for (let i = 0; i < barCount; i++) {
        let sum = 0;
        const start = i * step;
        const end = Math.min(channelData.length, start + step);
        for (let j = start; j < end; j++) {
          const val = Math.abs(channelData[j]);
          if (val > sum) sum = val;
        }
        peaks.push(sum);
        if (sum > maxPeak) maxPeak = sum;
      }
      const normalizedPeaks = peaks.map((p) => Number(Math.max(0.08, p / maxPeak).toFixed(3)));
      return {
        duration: Math.max(0.5, Number(decoded.duration.toFixed(2))),
        peaks: normalizedPeaks,
      };
    } catch {
      // Fallback to <audio> element duration below
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.max(1, audio.duration) : 12;
      URL.revokeObjectURL(objectUrl);
      resolve({
        duration: Number(dur.toFixed(2)),
        peaks: buildFallbackPeaks(80),
      });
    };
    audio.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ duration: 12, peaks: buildFallbackPeaks(80) });
    };
    audio.src = objectUrl;
  });
}

export async function measureAudioUrlDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      resolve(Number.isFinite(audio.duration) ? Number(audio.duration.toFixed(2)) : 6);
    };
    audio.onerror = () => resolve(6);
    audio.src = url;
  });
}

export function buildFallbackPeaks(count = 80): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    const wave = 0.38 + 0.44 * Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.17));
    peaks.push(Number(wave.toFixed(3)));
  }
  return peaks;
}
