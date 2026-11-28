import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";

import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { useAppData } from "@/contexts/AppDataContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { useColors } from "@/hooks/useColors";
import { formatDate, normalizeDateToNoonIso, todayIso } from "@/lib/format";
import {
  defaultFuelUsed,
  FUEL_USED_LABELS,
  fuelOptionsForVehicle,
} from "@/lib/fuelComparison";
import { extractFuelReceipt } from "@/lib/fuelReceiptAi";
import { FuelReceiptParseError } from "@/lib/fuelReceiptPrompt";
import { detectCurrentPlaceName } from "@/lib/native/location";
import { OpenRouterError } from "@/lib/openrouter";
import { pickReceiptFile, promptReceiptSource } from "@/lib/receiptPicker";
import { showToast } from "@/lib/toast";
import type { FuelUsed, TankStatus } from "@/lib/types";
import { formatKm } from "@/lib/vehicleStats";

const FUEL_EXPENSE_CATEGORY = "cat_transport";

function parseDecimal(s: string): number {
  if (!s) return 0;
  const cleaned = s
    .replace(/\s/g, "")
    .replace(/[^\d,.\-]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const n = parseFloat(cleaned);
  return isFinite(n) ? n : 0;
}

function formatDecimal(n: number, decimals = 2): string {
  if (!isFinite(n) || n === 0) return "";
  return n
    .toFixed(decimals)
    .replace(/\.?0+$/, "")
    .replace(".", ",");
}

export default function FuelingFormScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{ id: string; vehicleId?: string }>();
  const isNew = params.id === "new";

  const {
    vehicles,
    fuelings,
    oilChanges,
    vehicleExpenses,
    addFueling,
    updateFueling,
    removeFueling,
    addTransaction,
    updateTransaction,
    removeTransaction,
    transactions,
    categories,
  } = useAppData();
  const { apiKey, settings, updateSettings } = useSettings();

  const editing = useMemo(
    () => (!isNew ? fuelings.find((f) => f.id === params.id) : null),
    [fuelings, params.id, isNew],
  );

  const initialVehicleId =
    editing?.vehicleId ?? params.vehicleId ?? vehicles[0]?.id ?? "";

  const [vehicleId, setVehicleId] = useState<string>(initialVehicleId);
  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === vehicleId),
    [vehicles, vehicleId],
  );

  const vehicleFuelings = useMemo(
    () =>
      fuelings
        .filter((f) => f.vehicleId === vehicleId && f.id !== editing?.id)
        .sort((a, b) => b.odometer - a.odometer || b.date.localeCompare(a.date)),
    [fuelings, vehicleId, editing?.id],
  );

  const lastOdometer = useMemo(() => {
    const odos: number[] = [];
    for (const f of vehicleFuelings) odos.push(f.odometer);
    for (const o of oilChanges) if (o.vehicleId === vehicleId) odos.push(o.odometer);
    for (const e of vehicleExpenses) if (e.vehicleId === vehicleId && e.odometer) odos.push(e.odometer);
    if (selectedVehicle?.initialOdometer) odos.push(selectedVehicle.initialOdometer);
    return odos.length ? Math.max(...odos) : null;
  }, [vehicleFuelings, oilChanges, vehicleExpenses, vehicleId, selectedVehicle]);

  const recentStations = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const f of vehicleFuelings) {
      const s = f.station?.trim();
      if (!s) continue;
      const k = s.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(s);
      }
      if (out.length >= 4) break;
    }
    return out;
  }, [vehicleFuelings]);

  const fuelOptions = useMemo(
    () => fuelOptionsForVehicle(selectedVehicle?.fuelType ?? "flex"),
    [selectedVehicle?.fuelType],
  );

  const [date, setDate] = useState<string>(editing?.date ?? todayIso());
  const [odoStr, setOdoStr] = useState<string>(
    editing ? String(editing.odometer) : "",
  );
  const [tankStatus, setTankStatus] = useState<TankStatus>(
    editing?.tankStatus ?? "full",
  );
  const [fuelUsed, setFuelUsed] = useState<FuelUsed>(
    editing?.fuelUsed ??
      vehicleFuelings[0]?.fuelUsed ??
      defaultFuelUsed(selectedVehicle?.fuelType ?? "flex"),
  );
  const [station, setStation] = useState<string>(editing?.station ?? "");
  const [totalStr, setTotalStr] = useState<string>(
    editing ? formatDecimal(editing.totalCost, 2) : "",
  );
  const [litersStr, setLitersStr] = useState<string>(
    editing ? formatDecimal(editing.liters, 3) : "",
  );
  const [priceStr, setPriceStr] = useState<string>(
    editing ? formatDecimal(editing.pricePerLiter, 3) : "",
  );
  const [notes, setNotes] = useState<string>(editing?.notes ?? "");
  const [createExpense, setCreateExpense] = useState<boolean>(
    editing ? !!editing.expenseTransactionId : true,
  );
  const [readingReceipt, setReadingReceipt] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);

  const handleDetectStation = async () => {
    if (detectingGps) return;
    setDetectingGps(true);
    try {
      const place = await detectCurrentPlaceName();
      if (place) {
        setStation(place);
        showToast("Local preenchido via GPS!");
      } else {
        showToast("Não foi possível obter a localização. Verifique a permissão de GPS.", "info");
      }
    } finally {
      setDetectingGps(false);
    }
  };

  const linkedTx = editing?.expenseTransactionId
    ? transactions.find((t) => t.id === editing.expenseTransactionId)
    : undefined;
  const { accountId, setAccountId, paymentMethod, setPaymentMethod } = useAccountChoice(
    false,
    linkedTx?.accountId,
    linkedTx?.paymentMethod,
  );

  // Atualiza opção de combustível ao trocar de veículo (se o atual não existir nas opções)
  useEffect(() => {
    if (!editing && !fuelOptions.includes(fuelUsed)) {
      setFuelUsed(fuelOptions[0] ?? "gasolina");
    }
  }, [vehicleId, fuelOptions]);

  // Track edit recency so we know which two fields are anchors
  const ts = useRef<{ total: number; liters: number; price: number }>({
    total: editing ? 1 : 0,
    liters: editing ? 2 : 0,
    price: editing ? 3 : 0,
  });

  const recompute = (just: "total" | "liters" | "price") => {
    const otherKeys: ("total" | "liters" | "price")[] = (
      ["total", "liters", "price"] as const
    ).filter((k) => k !== just);
    otherKeys.sort((a, b) => ts.current[a] - ts.current[b]);
    const oldest = otherKeys[0]!;
    const newest = otherKeys[1]!;
    if (ts.current[newest] === 0) return;
    const total = parseDecimal(totalStr);
    const liters = parseDecimal(litersStr);
    const price = parseDecimal(priceStr);
    if (oldest === "price" && total > 0 && liters > 0) {
      setPriceStr(formatDecimal(total / liters, 3));
    } else if (oldest === "liters" && total > 0 && price > 0) {
      setLitersStr(formatDecimal(total / price, 3));
    } else if (oldest === "total" && liters > 0 && price > 0) {
      setTotalStr(formatDecimal(liters * price, 2));
    }
  };

  const onChangeTotal = (v: string) => {
    setTotalStr(v);
    ts.current.total = Date.now();
  };
  const onChangeLiters = (v: string) => {
    setLitersStr(v);
    ts.current.liters = Date.now();
  };
  const onChangePrice = (v: string) => {
    setPriceStr(v);
    ts.current.price = Date.now();
  };

  useEffect(() => {
    recompute("total");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalStr]);
  useEffect(() => {
    recompute("liters");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [litersStr]);
  useEffect(() => {
    recompute("price");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceStr]);

  const shiftDate = (days: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    setDate(d.toISOString());
  };

  const handleReadFuelReceipt = () => {
    if (readingReceipt) return;
    if (!apiKey) {
      Alert.alert(
        "IA não configurada",
        "Configure sua chave do OpenRouter em Ajustes para ler cupons de posto automaticamente.",
      );
      return;
    }
    promptReceiptSource((source) => {
      void (async () => {
        setReadingReceipt(true);
        try {
          const file = await pickReceiptFile(source);
          if (!file) return;
          const extracted = await extractFuelReceipt({
            apiKey,
            model: settings.model,
            file,
            vehicleFuelType: selectedVehicle?.fuelType,
          });
          // Evita recalcular por cima dos 3 valores exatos vindos do cupom
          ts.current = { total: 0, liters: 0, price: 0 };
          setTotalStr(formatDecimal(extracted.totalCost, 2));
          setLitersStr(formatDecimal(extracted.liters, 3));
          setPriceStr(formatDecimal(extracted.pricePerLiter, 3));
          setDate(normalizeDateToNoonIso(extracted.date));
          if (extracted.fuelUsed) setFuelUsed(extracted.fuelUsed);
          if (extracted.station) setStation(extracted.station);
          if (extracted.odometer) setOdoStr(String(extracted.odometer));
          if (extracted.notes && !notes) setNotes(extracted.notes);
          showToast("Cupom lido! Confira a quilometragem e salve.");
        } catch (err) {
          const msg =
            err instanceof FuelReceiptParseError || err instanceof OpenRouterError
              ? err.message
              : "Não foi possível ler o cupom. Tente outra foto ou PDF.";
          Alert.alert("Leitura de cupom", msg);
        } finally {
          setReadingReceipt(false);
        }
      })();
    });
  };

  const persistFueling = async (
    odo: number,
    totalCost: number,
    liters: number,
    pricePerLiter: number,
  ) => {
    const vehicleName = selectedVehicle?.name ?? "Veículo";
    const fuelShort = FUEL_USED_LABELS[fuelUsed] ?? "";
    const description = `Abastecimento (${fuelShort}) · ${vehicleName}`;
    const fuelCat =
      categories.find((c) => c.id === FUEL_EXPENSE_CATEGORY)?.id ??
      categories.find((c) => c.type === "expense")?.id ??
      FUEL_EXPENSE_CATEGORY;

    let expenseTransactionId: string | undefined =
      editing?.expenseTransactionId;

    if (createExpense) {
      if (expenseTransactionId && transactions.some((t) => t.id === expenseTransactionId)) {
        await updateTransaction(expenseTransactionId, {
          amount: totalCost,
          description,
          date,
          categoryId: fuelCat,
          type: "expense",
          accountId,
          paymentMethod,
        });
      } else {
        const tx = await addTransaction(
          {
            type: "expense",
            amount: totalCost,
            categoryId: fuelCat,
            description,
            date,
            accountId,
            paymentMethod,
          },
          { useDefaultAccount: false },
        );
        expenseTransactionId = tx.id;
      }
      if (!editing && accountId) {
        await updateSettings({
          lastAccountId: accountId,
          lastPaymentMethod: paymentMethod ?? settings.lastPaymentMethod,
        });
      }
    } else {
      if (expenseTransactionId && transactions.some((t) => t.id === expenseTransactionId)) {
        await removeTransaction(expenseTransactionId);
      }
      expenseTransactionId = undefined;
    }

    const payload = {
      vehicleId,
      date,
      odometer: odo,
      liters,
      pricePerLiter,
      totalCost,
      tankStatus,
      fuelUsed,
      station: station.trim() || undefined,
      notes: notes.trim() || undefined,
      expenseTransactionId,
    };

    if (editing) {
      await updateFueling(editing.id, payload);
    } else {
      await addFueling(payload);
    }
    router.back();
  };

  const handleSubmit = async () => {
    if (!vehicleId) {
      Alert.alert("Veículo", "Selecione um veículo.");
      return;
    }
    const odo = parseInt(odoStr.replace(/\D/g, ""), 10);
    if (!isFinite(odo) || odo <= 0) {
      Alert.alert("Quilometragem", "Informe a quilometragem atual (km).");
      return;
    }
    const totalCost = parseDecimal(totalStr);
    const liters = parseDecimal(litersStr);
    const pricePerLiter = parseDecimal(priceStr);
    if (totalCost <= 0 || liters <= 0 || pricePerLiter <= 0) {
      Alert.alert(
        "Valores",
        "Informe pelo menos dois entre: valor total, litros e preço/L. O terceiro é calculado.",
      );
      return;
    }

    // Avisa se o odômetro informado for menor que o último registrado (evita erros de digitação)
    const latestDate = vehicleFuelings[0]?.date ?? "";
    if (!editing && lastOdometer != null && odo < lastOdometer && date.slice(0, 10) >= latestDate.slice(0, 10)) {
      const msg = `O odômetro informado (${formatKm(odo)} km) é menor que o último registrado (${formatKm(lastOdometer)} km). Deseja salvar mesmo assim?`;
      if (Platform.OS === "web") {
        if (!window.confirm(msg)) return;
      } else {
        Alert.alert("Confira a quilometragem", msg, [
          { text: "Revisar", style: "cancel" },
          { text: "Salvar mesmo assim", onPress: () => void persistFueling(odo, totalCost, liters, pricePerLiter) },
        ]);
        return;
      }
    }

    await persistFueling(odo, totalCost, liters, pricePerLiter);
  };

  const handleDelete = () => {
    if (!editing) return;

    const performDelete = async () => {
      if (
        editing.expenseTransactionId &&
        transactions.some((t) => t.id === editing.expenseTransactionId)
      ) {
        await removeTransaction(editing.expenseTransactionId);
      }
      await removeFueling(editing.id);
      router.back();
    };

    if (Platform.OS === "web") {
      const confirm = window.confirm("Excluir abastecimento\nTem certeza? O gasto vinculado também será excluído.");
      if (confirm) performDelete();
    } else {
      Alert.alert(
        "Excluir abastecimento",
        "Tem certeza? O gasto vinculado também será excluído.",
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Excluir", style: "destructive", onPress: performDelete },
        ],
      );
    }
  };

  return (
    <>
      <Stack.Screen
        options={{ title: isNew ? "Novo abastecimento" : "Editar abastecimento" }}
      />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {isNew && (
          <Pressable
            onPress={handleReadFuelReceipt}
            disabled={readingReceipt}
            style={({ pressed }) => [
              styles.receiptBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.primary + "55",
                opacity: pressed || readingReceipt ? 0.75 : 1,
              },
            ]}
          >
            <View style={[styles.receiptIcon, { backgroundColor: colors.primary + "1F" }]}>
              {readingReceipt ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Feather name="camera" size={16} color={colors.primary} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.receiptTitle, { color: colors.foreground }]}>
                {readingReceipt ? "Lendo cupom do posto..." : "Ler cupom do posto (foto / PDF)"}
              </Text>
              <Text style={[styles.receiptHint, { color: colors.mutedForeground }]}>
                Preenche litros, valor, preço/L, combustível e posto automaticamente
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
          </Pressable>
        )}

        <Field label="Veículo">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {vehicles.map((v) => {
              const active = vehicleId === v.id;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => setVehicleId(v.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.card,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.primaryForeground : colors.foreground,
                      fontFamily: active ? "Inter_700Bold" : "Inter_500Medium",
                      fontSize: 13,
                    }}
                  >
                    {v.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Field>

        <Field label="Combustível abastecido">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {fuelOptions.map((f) => {
              const active = fuelUsed === f;
              return (
                <Pressable
                  key={f}
                  onPress={() => setFuelUsed(f)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.card,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.primaryForeground : colors.foreground,
                      fontFamily: active ? "Inter_700Bold" : "Inter_500Medium",
                      fontSize: 13,
                    }}
                  >
                    {FUEL_USED_LABELS[f]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Field>

        <Field label="Estado do tanque">
          <View style={[styles.toggle, { backgroundColor: colors.muted }]}>
            {(["full", "partial", "reserve"] as TankStatus[]).map((s) => {
              const active = tankStatus === s;
              let icon: keyof typeof Feather.glyphMap = "droplet";
              let color = colors.primary;
              if (s === "full") icon = "battery-charging";
              if (s === "reserve") {
                icon = "battery";
                color = colors.accent;
              }

              return (
                <Pressable
                  key={s}
                  onPress={() => setTankStatus(s)}
                  style={[
                    styles.toggleBtn,
                    { backgroundColor: active ? colors.background : "transparent" },
                  ]}
                >
                  <Feather name={icon} size={14} color={active ? color : colors.mutedForeground} />
                  <Text
                    style={{
                      color: active ? color : colors.mutedForeground,
                      fontFamily: active ? "Inter_700Bold" : "Inter_500Medium",
                      fontSize: 13,
                    }}
                  >
                    {s === "full" ? "Cheio" : s === "partial" ? "Parcial" : "Reserva"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: colors.mutedForeground, fontSize: 11, fontFamily: "Inter_500Medium" }}>
            Cheio: encheu o tanque. Reserva: chegou na reserva. Parcial: abasteceu um pouco e entra no trecho em andamento.
          </Text>
        </Field>

        <Field label="Quilometragem (km)">
          <TextInput
            value={odoStr}
            onChangeText={(t) => setOdoStr(t.replace(/\D/g, ""))}
            placeholder={lastOdometer != null ? `Ex: ${lastOdometer + 300}` : "Ex: 45230"}
            placeholderTextColor={colors.mutedForeground}
            keyboardType="number-pad"
            style={[
              styles.input,
              { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
            ]}
          />
          {lastOdometer != null && (
            <Text style={{ color: colors.mutedForeground, fontSize: 11, fontFamily: "Inter_500Medium" }}>
              Último odômetro registrado: {formatKm(lastOdometer)} km
            </Text>
          )}
        </Field>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1, gap: 10 }}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
              Valor total (R$)
            </Text>
            <TextInput
              value={totalStr}
              onChangeText={onChangeTotal}
              placeholder="0,00"
              placeholderTextColor={colors.mutedForeground}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
              ]}
            />
          </View>
          <View style={{ flex: 1, gap: 10 }}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
              Litros
            </Text>
            <TextInput
              value={litersStr}
              onChangeText={onChangeLiters}
              placeholder="0,000"
              placeholderTextColor={colors.mutedForeground}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
              ]}
            />
          </View>
        </View>

        <Field label="Preço por litro (R$/L)">
          <TextInput
            value={priceStr}
            onChangeText={onChangePrice}
            placeholder="0,000"
            placeholderTextColor={colors.mutedForeground}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
            ]}
          />
          <Text style={{ color: colors.mutedForeground, fontSize: 11, fontFamily: "Inter_500Medium" }}>
            Preencha 2 dos 3 campos acima — o terceiro é calculado.
          </Text>
        </Field>

        <Field label="Posto (opcional)">
          <View style={styles.stationRow}>
            <TextInput
              value={station}
              onChangeText={setStation}
              placeholder="Ex: Shell Centro, Ipiranga..."
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                { flex: 1, backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
              ]}
            />
            {Platform.OS !== "web" && (
              <Pressable
                onPress={() => void handleDetectStation()}
                disabled={detectingGps}
                style={({ pressed }) => [
                  styles.gpsBtn,
                  {
                    backgroundColor: colors.primary + "1A",
                    borderColor: colors.primary + "44",
                    opacity: pressed || detectingGps ? 0.65 : 1,
                  },
                ]}
              >
                {detectingGps ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Feather name="map-pin" size={16} color={colors.primary} />
                )}
                <Text style={[styles.gpsBtnText, { color: colors.primary }]}>GPS</Text>
              </Pressable>
            )}
          </View>
          {recentStations.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {recentStations.map((st) => (
                <Pressable
                  key={st}
                  onPress={() => setStation(st)}
                  style={[styles.stationChip, { backgroundColor: colors.muted }]}
                >
                  <Text style={{ color: colors.foreground, fontSize: 12, fontFamily: "Inter_500Medium" }}>
                    {st}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Field>

        <Field label="Data">
          <View style={[styles.dateRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Pressable onPress={() => shiftDate(-1)} hitSlop={8} style={styles.dateBtn}>
              <Feather name="chevron-left" size={20} color={colors.foreground} />
            </Pressable>
            <Text style={[styles.dateLabel, { color: colors.foreground }]}>
              {formatDate(date)}
            </Text>
            <Pressable onPress={() => shiftDate(1)} hitSlop={8} style={styles.dateBtn}>
              <Feather name="chevron-right" size={20} color={colors.foreground} />
            </Pressable>
          </View>
        </Field>

        <Field label="Observações (opcional)">
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Viagem, estrada, cidade..."
            placeholderTextColor={colors.mutedForeground}
            style={[
              styles.input,
              { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
            ]}
          />
        </Field>

        <View
          style={[
            styles.toggleRow,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>
              Gerar gasto vinculado
            </Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: "Inter_500Medium", fontSize: 12, marginTop: 2 }}>
              Cria um gasto em Transporte com o valor total
            </Text>
          </View>
          <Switch
            value={createExpense}
            onValueChange={setCreateExpense}
            trackColor={{ false: colors.muted, true: colors.primary + "55" }}
            thumbColor={createExpense ? colors.primary : "#777"}
          />
        </View>

        {createExpense && (
          <AccountMethodFields
            accountId={accountId}
            onAccountChange={setAccountId}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
          />
        )}

        <Pressable
          onPress={handleSubmit}
          style={({ pressed }) => [
            styles.submit,
            { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.submitText, { color: colors.primaryForeground }]}>
            {editing ? "Salvar" : "Adicionar"}
          </Text>
        </Pressable>

        {editing ? (
          <Pressable
            onPress={handleDelete}
            style={({ pressed }) => [styles.delete, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Feather name="trash-2" size={16} color={colors.destructive} />
            <Text style={[styles.deleteText, { color: colors.destructive }]}>Excluir</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 60, gap: 18 },
  receiptBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  receiptIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  receiptTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  receiptHint: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  field: { gap: 10 },
  fieldLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  toggle: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 12,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  stationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  gpsBtnText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  stationChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  dateBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  dateLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  submit: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 8,
  },
  submitText: { fontSize: 15, fontFamily: "Inter_700Bold" },
  delete: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  deleteText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
