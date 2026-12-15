"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Product } from "../data/products";
import { findPiece, isLinkedPiece, pieceToProduct } from "../data/products";
import { usdForProduct, usdForSetPiece } from "../lib/format";

export type CartLine = {
  product: Product;
  /** Exact USD display amount for one unit (owner's table). */
  usdUnitPrice: number;
  qty: number;
  size?: string;
  color?: string;
};

type CartContextValue = {
  lines: CartLine[];
  count: number;
  /** Subtotal in thousands of VND (prices in products.ts are stored that way) */
  subtotal: number;
  /** Subtotal in USD display amounts, summed from exact unit amounts. */
  usdSubtotal: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  add: (id: string, size?: string, color?: string) => void;
  remove: (id: string, size?: string, color?: string) => void;
  setQty: (id: string, qty: number, size?: string, color?: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue>({
  lines: [],
  count: 0,
  subtotal: 0,
  usdSubtotal: 0,
  isOpen: false,
  openCart: () => {},
  closeCart: () => {},
  add: () => {},
  remove: () => {},
  setQty: () => {},
  clear: () => {},
});

export function useCart() {
  return useContext(CartContext);
}

/* The cart lives in localStorage; useSyncExternalStore keeps it hydration-safe. */
const STORAGE_KEY = "mw-cart-v1";
const EMPTY = "{}";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function getSnapshot() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function getServerSnapshot() {
  return EMPTY;
}

function writeCart(items: Record<string, number>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* storage unavailable — cart still works for this session via listeners */
  }
  listeners.forEach((cb) => cb());
}

/* Cart storage keys: "product-id" (no size/color chosen, old carts keep
 * working), "product-id::SIZE", or "product-id::SIZE::COLOR" — the
 * segments stay positional, so a color without a size keeps an empty
 * middle segment ("product-id::::COLOR"). */
function cartKey(id: string, size?: string, color?: string) {
  const parts = [id, size ?? "", color ?? ""];
  while (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  return parts.join("::");
}

function parseCart(
  products: Product[],
  raw: string,
): Record<string, number> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    // A cart key is a product id — or a legacy piece id ("giá lẻ" of a
    // set, saved before pieces became links). A linked piece's key IS
    // its standalone product's id, already known as a product.
    const known = new Set<string>();
    for (const p of products) {
      known.add(p.id);
      for (const pc of p.pieces ?? []) {
        const id = isLinkedPiece(pc) ? pc.productId : pc.id;
        if (id) known.add(id);
      }
    }
    const clean: Record<string, number> = {};
    for (const [key, qty] of Object.entries(parsed)) {
      const [id] = key.split("::");
      if (known.has(id)) {
        clean[key] = Math.max(1, Math.min(10, Number(qty) || 1));
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function CartProvider({
  children,
  products,
}: {
  children: ReactNode;
  /** Live catalog from the page (DB when configured, code seed otherwise). */
  products: Product[];
}) {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const items = useMemo(() => parseCart(products, raw), [products, raw]);
  const [isOpen, setIsOpen] = useState(false);

  const add = useCallback(
    (id: string, size?: string, color?: string) => {
      const key = cartKey(id, size, color);
      writeCart({ ...items, [key]: Math.min(10, (items[key] ?? 0) + 1) });
    },
    [items]
  );

  const remove = useCallback(
    (id: string, size?: string, color?: string) => {
      const next = { ...items };
      delete next[cartKey(id, size, color)];
      writeCart(next);
    },
    [items]
  );

  const setQty = useCallback(
    (id: string, qty: number, size?: string, color?: string) => {
      if (qty <= 0) {
        remove(id, size, color);
        return;
      }
      writeCart({ ...items, [cartKey(id, size, color)]: Math.min(10, qty) });
    },
    [items, remove]
  );

  const clear = useCallback(() => writeCart({}), []);

  const value = useMemo<CartContextValue>(() => {
    const lines: CartLine[] = Object.entries(items)
      .map(([key, qty]): CartLine | null => {
        const [id, size, color] = key.split("::");
        const product = products.find((p) => p.id === id);
        if (product) {
          // A set piece keeps its exact USD amount from the owner's
          // table; anything else converts from its VND price.
          const found = findPiece(products, id);
          let usdUnitPrice = usdForProduct(product.name, product.price);
          if (found) {
            const pieces = found.set.pieces ?? [];
            const pieceIndex = pieces.findIndex((pc) =>
              isLinkedPiece(pc) ? pc.productId === id : pc.id === id,
            );
            usdUnitPrice = usdForSetPiece(
              found.set.id,
              product.name,
              pieceIndex,
              product.price,
            );
          }
          return {
            product,
            usdUnitPrice,
            qty,
            size: size || undefined,
            color: color || undefined,
          };
        }
        // A "giá lẻ" line: the id is a legacy piece of a set, shown with
        // the set's name/images and priced from the piece itself.
        // (A linked piece's id IS its product id, found above.)
        const found = findPiece(products, id);
        if (!found) return null;
        const pieceProduct = pieceToProduct(found.set, found.piece, products);
        if (!pieceProduct) return null;
        const pieces = found.set.pieces ?? [];
        const pieceIndex = pieces.findIndex((pc) =>
          isLinkedPiece(pc) ? pc.productId === id : pc.id === id,
        );
        return {
          product: pieceProduct,
          usdUnitPrice: usdForSetPiece(
            found.set.id,
            pieceProduct.name,
            pieceIndex,
            pieceProduct.price,
          ),
          qty,
          size: size || undefined,
          color: color || undefined,
        };
      })
      .filter((l): l is CartLine => l !== null);
    return {
      lines,
      count: lines.reduce((s, l) => s + l.qty, 0),
      subtotal: lines.reduce((s, l) => s + l.product.price * l.qty, 0),
      usdSubtotal: lines.reduce((s, l) => s + l.usdUnitPrice * l.qty, 0),
      isOpen,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      add,
      remove,
      setQty,
      clear,
    };
  }, [items, isOpen, add, remove, setQty, clear, products]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
