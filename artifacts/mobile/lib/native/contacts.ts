import { Platform } from "react-native";

export type DeviceContactPick = {
  name: string;
  phone?: string;
};

/**
 * Abre a lista de contatos do aparelho via `expo-contacts` (Android/iOS).
 * Retorna os contatos ordenados por nome; em Web ou sem permissão retorna null.
 */
export async function fetchDeviceContacts(): Promise<DeviceContactPick[] | null> {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Contacts = require("expo-contacts") as typeof import("expo-contacts");
    const { status } = await Contacts.requestPermissionsAsync();
    if (status !== "granted") return null;

    const { data } = await Contacts.getContactsAsync({
      fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
      sort: Contacts.SortTypes.FirstName,
    });

    const out: DeviceContactPick[] = [];
    for (const c of data) {
      const name = c.name?.trim();
      if (!name) continue;
      const phone = c.phoneNumbers?.[0]?.number?.trim();
      out.push({ name, phone });
    }
    return out;
  } catch {
    return null;
  }
}
