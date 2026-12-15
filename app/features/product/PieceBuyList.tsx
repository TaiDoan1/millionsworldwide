"use client";

import { useState } from "react";
import Link from "next/link";
import {
  sizeOptionsFor,
  type Product,
} from "../../data/products";
import { useCart } from "../../components/CartContext";
import {
  formatDisplayPrice,
  formatPrice,
  usdForSetPiece,
  usdForVndThousands,
} from "../../lib/format";
import { useLanguage } from "../../lib/i18n";
import { EASE } from "./constants";
import { resolveRows, rowName, type PieceRow } from "./piece-rows";

/**
 * "Mua lẻ từng món" on a set's detail page: each piece is a link to a
 * standalone product — the row shows that product (photo, name, price,
 * its own sizes) and adding it puts the product itself in the cart, so
 * the set page and the product's own page can never disagree on price
 * or stock. A legacy inline piece (saved before linking) still renders
 * with the set's sizes. Pieces whose linked product is gone or hidden
 * are skipped. Only renders when the set actually has pieces.
 */
export default function PieceBuyList({
  product,
  catalog,
}: {
  product: Product;
  catalog: Product[];
}) {
  const { lang, t } = useLanguage();
  const rows = resolveRows(product, catalog);
  if (rows.length === 0) return null;

  const pieceTotal = rows.reduce((s, r) => s + r.price, 0);
  const saves = pieceTotal - product.price;
  const rowUsd = rows.map((row, i) =>
    usdForSetPiece(product.id, rowName(row), i, row.price),
  );
  const pieceTotalUsd = rowUsd.reduce((s, v) => s + v, 0);

  return (
    <div className="mt-8 border-t border-neutral-200 pt-6">
      <p className="text-sm font-semibold uppercase tracking-wider">
        {t("pieces.title")}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-[#67645e]">
        {t("pieces.summary", {
          total: formatDisplayPrice(pieceTotal, pieceTotalUsd, lang),
        })}
        {saves > 0 && (
          <>
            {t("pieces.save", {
              price: formatPrice(product.price, lang),
              saves: formatDisplayPrice(
              saves,
              pieceTotalUsd - usdForVndThousands(product.price),
              lang,
            ),
            })}
          </>
        )}
        .
      </p>
      <div className="mt-4 flex flex-col gap-3">
        {rows.map((row, i) =>
          row.kind === "linked" ? (
            <LinkedRow key={row.product.id} linked={row.product} usd={rowUsd[i]} />
          ) : (
            <LegacyRow key={row.id} set={product} row={row} usd={rowUsd[i]} />
          ),
        )}
      </div>
    </div>
  );
}

function LinkedRow({ linked, usd }: { linked: Product; usd: number }) {
  const { add } = useCart();
  const { lang, t } = useLanguage();
  const sizes = sizeOptionsFor(linked);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(
    undefined,
  );
  const [added, setAdded] = useState(false);
  const sizeRequired = sizes.length > 0;
  const canAdd = !linked.soldOut && (!sizeRequired || !!selectedSize);

  function handleAdd() {
    add(linked.id, selectedSize);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[12px] bg-[#f5f5f5] p-4">
      {linked.images[0] && (
        /* Plain img on purpose: product photos are served by the
           /uploads route or public/, outside next/image's local set. */
        <img
          src={linked.images[0]}
          alt={linked.name}
          className="h-14 w-14 rounded-[12px] border border-neutral-200 object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        <Link
          href={`/trangchu/${linked.id}`}
          className="text-sm font-bold uppercase hover:opacity-60"
        >
          {linked.name}
        </Link>
        <p className="mt-0.5 text-sm font-bold">
          {formatDisplayPrice(linked.price, usd, lang)}
        </p>
      </div>
      {sizes.length > 0 && (
        <select
          value={selectedSize ?? ""}
          onChange={(e) => setSelectedSize(e.target.value || undefined)}
          aria-label={`Size cho ${linked.name}`}
          className="h-10 rounded-full border border-neutral-300 bg-white px-3 text-sm font-semibold focus:outline-none focus:border-black"
        >
          <option value="">Size</option>
          {sizes.map((s) => (
            <option key={s.label} value={s.label} disabled={!!s.soldOut}>
              {s.label}
              {s.soldOut ? ` ${t("pieces.sizeOut")}` : ""}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        disabled={!canAdd}
        onClick={handleAdd}
        className={`h-10 rounded-full bg-black px-5 text-xs font-bold uppercase text-white transition-opacity duration-700 ${EASE} hover:opacity-80 disabled:cursor-not-allowed disabled:bg-neutral-400`}
      >
        {linked.soldOut ? t("pieces.soldOut") : added ? t("card.added") : t("card.add")}
      </button>
      {sizeRequired && !selectedSize && (
        <p className="w-full text-xs text-[#67645e]">{t("pieces.chooseSize")}</p>
      )}
    </div>
  );
}

function LegacyRow({
  set,
  row,
  usd,
}: {
  set: Product;
  row: Extract<PieceRow, { kind: "legacy" }>;
  usd: number;
}) {
  const { add } = useCart();
  const { lang, t } = useLanguage();
  const sizes = sizeOptionsFor(set);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(
    undefined,
  );
  const [added, setAdded] = useState(false);
  const sizeRequired = sizes.length > 0;
  const canAdd = !set.soldOut && (!sizeRequired || !!selectedSize);

  function handleAdd() {
    add(row.id, selectedSize);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[12px] bg-[#f5f5f5] p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold uppercase">{row.name}</p>
        <p className="mt-0.5 text-sm font-bold">
          {formatDisplayPrice(row.price, usd, lang)}
        </p>
      </div>
      {sizes.length > 0 && (
        <select
          value={selectedSize ?? ""}
          onChange={(e) => setSelectedSize(e.target.value || undefined)}
          aria-label={`Size cho ${row.name}`}
          className="h-10 rounded-full border border-neutral-300 bg-white px-3 text-sm font-semibold focus:outline-none focus:border-black"
        >
          <option value="">Size</option>
          {sizes.map((s) => (
            <option key={s.label} value={s.label} disabled={!!s.soldOut}>
              {s.label}
              {s.soldOut ? ` ${t("pieces.sizeOut")}` : ""}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        disabled={!canAdd}
        onClick={handleAdd}
        className={`h-10 rounded-full bg-black px-5 text-xs font-bold uppercase text-white transition-opacity duration-700 ${EASE} hover:opacity-80 disabled:cursor-not-allowed disabled:bg-neutral-400`}
      >
        {set.soldOut ? t("pieces.soldOut") : added ? t("card.added") : t("card.add")}
      </button>
      {sizeRequired && !selectedSize && (
        <p className="w-full text-xs text-[#67645e]">{t("pieces.chooseSize")}</p>
      )}
    </div>
  );
}
