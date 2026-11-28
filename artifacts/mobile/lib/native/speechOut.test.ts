import { describe, expect, it } from "vitest";
import { sanitizeForSpeech } from "./speechOut";

describe("sanitizeForSpeech", () => {
  it("strips markdown bold, links, headers, and code blocks for natural speech", () => {
    const raw = "### Resumo\n**Saldo**: `R$ 1.250,00` — veja [detalhes](https://example.com).";
    expect(sanitizeForSpeech(raw)).toBe("Resumo Saldo: R$ 1.250,00 — veja detalhes.");
  });
});
