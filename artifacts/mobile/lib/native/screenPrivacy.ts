import { Platform } from "react-native";

const PRIVACY_KEY = "prisma-screen-privacy";

/**
 * Ativa ou desativa a proteção de tela nativa (bloqueia screenshots e oculta prévia nos apps recentes).
 * Seguro em Web e em APKs antigos sem o módulo.
 */
export async function applyScreenPrivacy(enabled: boolean): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ScreenCapture = require("expo-screen-capture") as typeof import("expo-screen-capture");
    if (enabled) {
      await ScreenCapture.preventScreenCaptureAsync(PRIVACY_KEY);
    } else {
      await ScreenCapture.allowScreenCaptureAsync(PRIVACY_KEY);
    }
    return true;
  } catch {
    return false;
  }
}
