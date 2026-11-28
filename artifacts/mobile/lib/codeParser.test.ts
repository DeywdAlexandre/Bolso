import { describe, expect, it } from "vitest";
import { parseBoletoCode, parseNfceQrUrl, parsePixEmvCode, parseScannedOrPastedCode } from "./codeParser";

describe("codeParser (Boleto, Pix EMV, NFC-e)", () => {
  it("parses Brazilian bank boleto barcode (44 digits) with amount, bank and post-2025 due date", () => {
    // 341 = Itaú, moeda 9, DV 1, fator 1007 (2025-02-22 + 7d = 2025-03-01), valor 150,50 (0000015050)
    const barcode = "34191100700000150501234567890123456789012345";
    expect(barcode.length).toBe(44);
    const res = parseBoletoCode(barcode, new Date(2025, 2, 1));
    expect(res).not.toBeNull();
    expect(res?.kind).toBe("boleto");
    expect(res?.amount).toBe(150.5);
    expect(res?.dueDate).toBe("2025-03-01");
    expect(res?.description).toBe("Boleto Itaú");
  });

  it("parses utility/concessionária boleto (48 digits starting with 8)", () => {
    // segment 3 = energia elétrica, idValor 6 (valor efetivo), valor = R$ 245,90
    const linha = "836000000020459000011110111111111110222222222220";
    expect(linha.length).toBe(48);
    const res = parseBoletoCode(linha);
    expect(res?.kind).toBe("boleto");
    expect(res?.amount).toBe(245.9);
    expect(res?.description).toContain("Energia");
  });

  it("parses Pix EMV Copia e Cola payload with merchant and amount", () => {
    const tlv = (id: string, val: string) => `${id}${String(val.length).padStart(2, "0")}${val}`;
    const gui = tlv("00", "br.gov.bcb.pix") + tlv("01", "teste@pix.com");
    const payload =
      tlv("00", "01") +
      tlv("26", gui) +
      tlv("52", "0000") +
      tlv("53", "986") +
      tlv("54", "89.90") +
      tlv("58", "BR") +
      tlv("59", "Padaria Central") +
      tlv("60", "SAO PAULO");
    const res = parsePixEmvCode(payload);
    expect(res).not.toBeNull();
    expect(res?.kind).toBe("pix");
    expect(res?.amount).toBe(89.9);
    expect(res?.merchantName).toBe("Padaria Central");
    expect(res?.paymentMethod).toBe("pix");
  });

  it("recognizes NFC-e QR URL and extracts vNF when present", () => {
    const url = "https://www.nfce.fazenda.sp.gov.br/qrcode?p=35260512345678000199650010000001231000001234|2|1|1&vNF=127.40";
    const res = parseNfceQrUrl(url);
    expect(res?.kind).toBe("nfce");
    expect(res?.amount).toBe(127.4);
    expect(parseScannedOrPastedCode(url)?.kind).toBe("nfce");
  });
});
