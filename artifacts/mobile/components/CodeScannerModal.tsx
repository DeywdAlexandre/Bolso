import React, { useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { parseScannedOrPastedCode, type ParsedCodeResult } from "@/lib/codeParser";
import { showToast } from "@/lib/toast";

type Props = {
  visible: boolean;
  onClose: () => void;
  onDetected: (result: ParsedCodeResult) => void;
};

/**
 * Scanner nativo de QR Code (Pix / NFC-e) e código de barras (boletos bancários e contas)
 * usando `expo-camera` — funciona 100% offline e instantâneo.
 */
export function CodeScannerModal({ visible, onClose, onDetected }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [torch, setTorch] = useState(false);
  const scannedRef = useRef(false);

  const CameraModule = React.useMemo(() => {
    if (Platform.OS === "web") return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require("expo-camera") as typeof import("expo-camera");
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      scannedRef.current = false;
      setTorch(false);
      return;
    }
    if (!CameraModule) {
      setHasPermission(false);
      return;
    }
    (async () => {
      try {
        const res = await CameraModule.Camera.requestCameraPermissionsAsync();
        setHasPermission(res.granted);
      } catch {
        setHasPermission(false);
      }
    })();
  }, [CameraModule, visible]);

  if (!visible) return null;

  const CameraView = CameraModule?.CameraView;

  const handleScan = (event: { data?: string }) => {
    if (scannedRef.current || !event.data) return;
    const parsed = parseScannedOrPastedCode(event.data);
    if (!parsed) {
      scannedRef.current = true;
      showToast("Código lido, mas não é um Pix, boleto ou NFC-e reconhecido.", "info");
      setTimeout(() => {
        scannedRef.current = false;
      }, 1500);
      return;
    }
    scannedRef.current = true;
    if (Platform.OS !== "web") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    onDetected(parsed);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: "#000" }]}>
        {hasPermission && CameraView ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{
              barcodeTypes: ["qr", "itf14", "code128", "ean13"],
            }}
            onBarcodeScanned={handleScan}
          />
        ) : (
          <View style={styles.fallback}>
            <Feather name="camera-off" size={40} color="#94a3b8" />
            <Text style={styles.fallbackText}>
              {hasPermission === false
                ? "Permita o acesso à câmera nas configurações do aparelho para escanear QR Codes e boletos."
                : "Iniciando câmera..."}
            </Text>
          </View>
        )}

        {/* Overlay superior */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 14) + 8 }]}>
          <Pressable onPress={onClose} style={styles.roundBtn} hitSlop={10}>
            <Feather name="x" size={22} color="#fff" />
          </Pressable>
          <Text style={styles.headerTitle}>Escanear QR / Boleto</Text>
          <Pressable
            onPress={() => setTorch((t) => !t)}
            style={[styles.roundBtn, torch && { backgroundColor: colors.primary }]}
            hitSlop={10}
          >
            <Feather name="zap" size={18} color="#fff" />
          </Pressable>
        </View>

        {/* Moldura central */}
        <View pointerEvents="none" style={styles.centerOverlay}>
          <View style={[styles.frame, { borderColor: colors.primary }]} />
          <Text style={styles.hint}>
            Aponte para o QR Code Pix, Cupom Fiscal (NFC-e) ou código de barras do boleto
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 14,
  },
  fallbackText: {
    color: "#e2e8f0",
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    lineHeight: 21,
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  roundBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
    gap: 20,
  },
  frame: {
    width: 260,
    height: 180,
    borderRadius: 22,
    borderWidth: 2.5,
    backgroundColor: "transparent",
  },
  hint: {
    color: "#fff",
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.58)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: "hidden",
  },
});
