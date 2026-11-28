import { Platform } from "react-native";
import { showToast } from "../toast";

/** Copia texto para a área de transferência (nativo + fallback Web) e exibe um toast discreto. */
export async function copyToClipboard(text: string, feedback = "Copiado!"): Promise<boolean> {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      if (feedback) showToast(feedback);
      return true;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Clipboard = require("expo-clipboard") as typeof import("expo-clipboard");
    await Clipboard.setStringAsync(text);
    if (feedback) showToast(feedback);
    return true;
  } catch {
    return false;
  }
}

export async function readClipboardText(): Promise<string> {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      return await navigator.clipboard.readText();
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Clipboard = require("expo-clipboard") as typeof import("expo-clipboard");
    return await Clipboard.getStringAsync();
  } catch {
    return "";
  }
}
