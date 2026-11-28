import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { router } from "expo-router";

import { useChat } from "@/contexts/ChatContext";
import { useSettings } from "@/contexts/SettingsContext";
import { guessMime, readFileAsDataUrl } from "@/lib/fileData";
import { showToast } from "@/lib/toast";

function normalizeUri(path: string): string {
  if (/^(file|content|https?):\/\//i.test(path)) return path;
  return `file://${path}`;
}

function NativeShareIntentListener() {
  const { open, send, sendWithReceipt } = useChat();
  const { apiKey } = useSettings();
  const handlingRef = useRef(false);

  // Import dinâmico seguro para não quebrar Web ou ambientes sem o módulo nativo compilado
  let useShareIntentHook: typeof import("expo-share-intent").useShareIntent | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-share-intent") as typeof import("expo-share-intent");
    useShareIntentHook = mod.useShareIntent;
  } catch {
    useShareIntentHook = null;
  }

  if (!useShareIntentHook) return null;

  return <ShareIntentActive useShareIntent={useShareIntentHook} apiKey={apiKey} open={open} send={send} sendWithReceipt={sendWithReceipt} handlingRef={handlingRef} />;
}

function ShareIntentActive({
  useShareIntent,
  apiKey,
  open,
  send,
  sendWithReceipt,
  handlingRef,
}: {
  useShareIntent: typeof import("expo-share-intent").useShareIntent;
  apiKey: string | null;
  open: () => void;
  send: (text: string) => Promise<void>;
  sendWithReceipt: (file: { dataUrl: string; mime: string; filename: string }, caption?: string) => Promise<void>;
  handlingRef: React.MutableRefObject<boolean>;
}) {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({
    resetOnBackground: false,
  });

  useEffect(() => {
    if (!hasShareIntent || handlingRef.current) return;
    handlingRef.current = true;

    (async () => {
      try {
        if (!apiKey) {
          showToast("Configure sua chave da IA em Ajustes para ler itens compartilhados.", "info");
          router.push("/settings");
          return;
        }

        const firstFile = shareIntent.files?.[0];
        const sharedText = shareIntent.text?.trim() || shareIntent.webUrl?.trim() || "";

        if (firstFile?.path) {
          const filename = firstFile.fileName || "comprovante.jpg";
          const mime = guessMime(filename, firstFile.mimeType);
          const dataUrl = await readFileAsDataUrl(normalizeUri(firstFile.path), mime);
          open();
          showToast("Arquivo recebido! O Finn está analisando...", "info");
          await sendWithReceipt({ dataUrl, mime, filename }, sharedText || undefined);
        } else if (sharedText) {
          open();
          showToast("Texto recebido no Finn!", "info");
          await send(sharedText);
        }
      } catch {
        showToast("Não foi possível abrir o arquivo compartilhado.", "info");
      } finally {
        resetShareIntent();
        handlingRef.current = false;
      }
    })();
  }, [apiKey, handlingRef, hasShareIntent, open, resetShareIntent, send, sendWithReceipt, shareIntent]);

  return null;
}

/**
 * Ponte global para "Compartilhar → Prisma" vindo do banco, WhatsApp ou galeria (Android/iOS).
 * Encaminha comprovantes, PDFs ou textos diretamente para o leitor de IA do Finn.
 */
export function ShareIntentBridge() {
  if (Platform.OS === "web") return null;
  return <NativeShareIntentListener />;
}
