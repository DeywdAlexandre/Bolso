/** Remove marcações markdown para uma leitura natural em voz alta. */
export function sanitizeForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/#+\s*/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Fala o texto em pt-BR usando o sintetizador nativo do aparelho (TTS offline, sem custo de API). */
export function speakPtBr(text: string, onDone?: () => void): void {
  const clean = sanitizeForSpeech(text);
  if (!clean) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Speech = require("expo-speech") as typeof import("expo-speech");
    Speech.stop();
    Speech.speak(clean, {
      language: "pt-BR",
      rate: 1.02,
      onDone,
      onStopped: onDone,
      onError: onDone,
    });
  } catch {
    onDone?.();
  }
}

export function stopSpeaking(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Speech = require("expo-speech") as typeof import("expo-speech");
    Speech.stop();
  } catch {
    // ignore
  }
}
