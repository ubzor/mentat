import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

export type Currency = "usd" | "eur" | "rub";

/** Display symbols for the three supported currencies. */
export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  usd: "$",
  eur: "€",
  rub: "₽",
};

/**
 * Places the currency symbol on already-formatted absolute-amount text,
 * following CLDR-like conventions: ru locale = symbol AFTER the number
 * ("220,00 $", "220,00 €", "220,00 ₽"); en locale = $ and € BEFORE
 * ("$220.00", "€220.00"), ₽ after ("220.00 ₽") — matching
 * Intl.NumberFormat's own conventions for these currency codes.
 * Display-only: the number itself is never converted.
 */
export function placeMoney(
  tag: string,
  currency: Currency,
  abs: string,
): string {
  const symbol = CURRENCY_SYMBOLS[currency];
  const prefix = tag === "en-US" && currency !== "rub";
  return prefix ? `${symbol}${abs}` : `${abs} ${symbol}`;
}

const CURRENCY_KEY = "mentat_currency";

/**
 * Display currency for money amounts (stage 0015). Persisted like the
 * theme mode (`src/store/theme.ts`) and the voice-confirm setting
 * (`src/store/settings.ts`): SecureStore, read once at startup via
 * `loadCurrency()`.
 *
 * Device-local by design — exactly how locale and theme already work
 * (no server column, no API). The value only changes how amounts are
 * FORMATTED (symbol + placement); the stored cents are never converted
 * (there is no FX feed in the app).
 */
interface CurrencyState {
  currency: Currency;
  /** true once the persisted value has been read. */
  ready: boolean;
  setCurrency: (currency: Currency) => void;
}

export const useCurrency = create<CurrencyState>((set) => ({
  currency: "usd",
  ready: false,
  setCurrency: (currency) => {
    set({ currency });
    SecureStore.setItemAsync(CURRENCY_KEY, currency).catch(() => {});
  },
}));

/** Reads the persisted currency at app startup (default: usd). */
export async function loadCurrency(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = await SecureStore.getItemAsync(CURRENCY_KEY);
  } catch {
    saved = null;
  }
  const currency: Currency =
    saved === "usd" || saved === "eur" || saved === "rub" ? saved : "usd";
  useCurrency.setState({ currency, ready: true });
}
