/**
 * Shared formatting helpers. Prices are stored in thousands of VND
 * (300 -> 300,000₫) everywhere in the catalogue and in orders.
 *
 * Vietnamese shows the stored VND price. English shows USD using the
 * owner's Wise conversion table (15/12/2026): the exact USD amounts
 * from that table win for the current catalogue prices, and any other
 * amount (compare-at prices, future price edits) converts at
 * 26,000 VND = 1 USD. This is display only — orders are still priced
 * and stored in VND on the server.
 *
 * Set pieces keep the exact USD amounts from the owner's table even
 * where they do not match converting the piece's current VND price
 * (owner's decision, 15/12/2026) — see PIECE_USD_BY_SET below.
 */
export type PriceLang = "vi" | "en";

const VND_PER_USD = 26;

/**
 * Exact USD display amounts from the owner's conversion table, keyed
 * by the stored price in thousands of VND. Covers every current
 * product price; amounts not listed here fall back to the
 * 26,000 VND/USD conversion below.
 */
const USD_BY_VND_THOUSANDS: Record<number, number> = {
  355: 13.65,
  385: 14.81,
  425: 16.34,
  485: 18.65,
  585: 22.5,
  590: 22.69,
  595: 22.88,
  985: 37.88,
  1080: 41.54,
  1090: 41.92,
  1150: 44.23,
  1190: 45.76,
};

/**
 * Exact USD amounts for set pieces from the owner's table, by set id,
 * in the table's order: top piece first, bottom piece second.
 */
const PIECE_USD_BY_SET: Record<string, [number, number]> = {
  "set-hoodie-black": [22.88, 18.65],
  "set-hoodie-grey": [22.88, 21.35],
  "set-denim-dark": [20.38, 18.65],
  "set-jeans-signature": [22.88, 22.69],
  "jacket-black": [22.88, 19.04],
};

/**
 * The same piece amounts keyed by the piece product's name, for
 * surfaces that only see the piece itself (cart lines, order
 * tracking, a piece product's own card/page). Names are matched
 * without diacritics, uppercased.
 */
const PIECE_USD_BY_NAME: Record<string, number> = {
  "AO HOODIE": 22.88,
  "LE QUAN": 18.65,
  "JACKET DENIM": 20.38,
  "RAW SHORT": 18.65,
};

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toUpperCase()
    .trim();
}

/** USD display amount for a stored VND price (in thousands). */
export function usdForVndThousands(thousands: number): number {
  return USD_BY_VND_THOUSANDS[thousands] ?? thousands / VND_PER_USD;
}

/**
 * USD display amount for one piece of a set: the owner's exact table
 * amount for that set's top/bottom piece, falling back to converting
 * the piece's VND price for sets the table does not list.
 */
export function usdForSetPiece(
  setId: string,
  pieceName: string,
  pieceIndex: number,
  thousands: number,
): number {
  const pair = PIECE_USD_BY_SET[setId];
  if (!pair) return usdForVndThousands(thousands);
  const name = normalizeName(pieceName);
  const isBottom = /(QUAN|JEANS|SHORT|PANTS)/.test(name);
  const isTop = /(AO|HOODIE|JACKET|SHIRT|TEE)/.test(name);
  if (isBottom && !isTop) return pair[1];
  if (isTop && !isBottom) return pair[0];
  return pair[pieceIndex === 1 ? 1 : 0];
}

/** USD display amount for a product, honoring piece amounts by name. */
export function usdForProduct(name: string, thousands: number): number {
  return PIECE_USD_BY_NAME[normalizeName(name)] ?? usdForVndThousands(thousands);
}

function formatUsd(usd: number): string {
  return `$${usd.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPrice(thousands: number, lang: PriceLang = "vi"): string {
  if (lang === "en") return formatUsd(usdForVndThousands(thousands));
  return `${(thousands * 1000).toLocaleString("en-US")}₫`;
}

/**
 * Display a price whose USD amount is already known (a set piece, or
 * a total summed from exact USD amounts): VND in Vietnamese, the
 * given USD amount in English.
 */
export function formatDisplayPrice(
  thousands: number,
  usd: number,
  lang: PriceLang = "vi",
): string {
  if (lang === "en") return formatUsd(usd);
  return `${(thousands * 1000).toLocaleString("en-US")}₫`;
}

/** Display a product's price, honoring exact piece USD amounts. */
export function formatProductPrice(
  name: string,
  thousands: number,
  lang: PriceLang = "vi",
): string {
  return formatDisplayPrice(thousands, usdForProduct(name, thousands), lang);
}
