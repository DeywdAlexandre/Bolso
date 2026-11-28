import { Alert, Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { guessMime, readFileAsDataUrl } from "./fileData";
import type { ReceiptFile } from "./receiptAi";

export type ReceiptSource = "camera" | "gallery" | "document";

export async function pickReceiptFile(source: ReceiptSource): Promise<ReceiptFile | null> {
  if (source === "document" || Platform.OS === "web") {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const asset = result.assets[0];
    const mime = guessMime(asset.name, asset.mimeType);
    const dataUrl = await readFileAsDataUrl(asset.uri, mime);
    return { dataUrl, mime, filename: asset.name };
  }

  if (source === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permissão necessária", "Permita o acesso à câmera para fotografar o comprovante.");
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.75,
    });
    if (res.canceled || !res.assets?.[0]) return null;
    const asset = res.assets[0];
    const filename = asset.fileName || "comprovante.jpg";
    const mime = guessMime(filename, asset.mimeType);
    const dataUrl = await readFileAsDataUrl(asset.uri, mime);
    return { dataUrl, mime, filename };
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert("Permissão necessária", "Permita o acesso à galeria para escolher o comprovante.");
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.75,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const filename = asset.fileName || "comprovante.jpg";
  const mime = guessMime(filename, asset.mimeType);
  const dataUrl = await readFileAsDataUrl(asset.uri, mime);
  return { dataUrl, mime, filename };
}

/** Abre o seletor de origem (Câmera / Galeria / PDF no celular; arquivo direto na Web). */
export function promptReceiptSource(onSelect: (source: ReceiptSource) => void): void {
  if (Platform.OS === "web") {
    onSelect("document");
    return;
  }
  const buttons: Parameters<typeof Alert.alert>[2] = [
    { text: "Tirar foto", onPress: () => onSelect("camera") },
    { text: "Galeria / Print", onPress: () => onSelect("gallery") },
    { text: "Arquivo PDF", onPress: () => onSelect("document") },
  ];
  if (Platform.OS === "ios") {
    buttons.push({ text: "Cancelar", style: "cancel" });
  }
  Alert.alert(
    "Enviar comprovante",
    "Escolha como deseja importar o comprovante ou cupom:",
    buttons,
    { cancelable: true },
  );
}
