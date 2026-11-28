import { Platform } from "react-native";

/**
 * Detecta o local/endereço atual via GPS (`expo-location`) para preencher automaticamente
 * o posto ou local de um abastecimento.
 */
export async function detectCurrentPlaceName(): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Location = require("expo-location") as typeof import("expo-location");
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const places = await Location.reverseGeocodeAsync({
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    });
    const p = places[0];
    if (!p) return null;

    const parts = [p.name && !/^\d+$/.test(p.name) ? p.name : p.street, p.district || p.subregion || p.city]
      .map((s) => s?.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(parts));
    return unique.length > 0 ? unique.join(" · ") : null;
  } catch {
    return null;
  }
}
