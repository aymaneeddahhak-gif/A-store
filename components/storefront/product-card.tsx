"use client"

import React, { useId, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Heart, Truck, ShoppingCart } from "lucide-react"
import { CardMedia } from "@/components/product/card-media"
import { formatPrice } from "@/components/storefront/product-adapter"
import { useCatalog } from "@/contexts/providers/catalog-context"
import type { EcommerceProduct } from "@/lib/storefront/types"

interface ProductCardProps {
  product: EcommerceProduct
  priority?: boolean
  onToggleWishlist?: (id: string) => void
  onOpenProduct?: (id: string) => void
  onAddToCart?: (id: string) => void
}

export const ProductCard: React.FC<ProductCardProps> = React.memo(({
  product,
  priority = false,
  onToggleWishlist,
  onOpenProduct,
  onAddToCart,
}) => {
  const router = useRouter()
  const { categories } = useCatalog()
  const rawUid = useId()
  const uid = rawUid.replace(/:/g, "")
  const goldMainId = `goldFoilMain-${uid}`
  const goldThinId = `goldFoilThin-${uid}`
  const ivorySilkId = `ivorySilk-${uid}`

  // Hover-to-play: the card shows its still image until a mouse hovers it, so
  // a full grid of cards costs zero video requests on load. Hovering also
  // prefetches the detail route so clicking through feels instant.
  const [hovered, setHovered] = useState(false)
  const [isAdded, setIsAdded] = useState(false)
  const productHref = `/product/${product.id}`

  // Merchant-controlled only: discount comes from the adapter's
  // original_price derivation. No recompute here — without a stored offer
  // there is no badge, period.
  const discountPercent = product.discountPercent ?? 0
  const categoryLabel =
    categories.find((c) => c.id === product.category)?.label ?? product.category
  const displayRating = product.rating ?? 4.9
  const reviewsCount = product.reviewsCount ?? 0
  const liked = product.isLiked ?? false
  const soldOut = (product.stock ?? 1) <= 0
  const isPremium = Boolean(product.isPremium)

  const footerChips = useMemo(() => {
    const raw = [
      categoryLabel,
      `${displayRating} (${reviewsCount})`,
      product.specs[0]?.value,
      product.specs[1]?.value,
    ].filter((v): v is string => Boolean(v && v.trim()))
    return Array.from(new Set(raw)).slice(0, 4)
  }, [categoryLabel, displayRating, reviewsCount, product.specs])

  const openProduct = () => onOpenProduct?.(product.id)
  const handleAddToCart = () => {
    setIsAdded(true)
    onAddToCart?.(product.id)
    window.setTimeout(() => setIsAdded(false), 1800)
  }

  return (
    <article className="card-perf-contain real-card champagne-foil-card group relative w-full max-w-[420px] rounded-[24px] p-3.5 overflow-hidden flex flex-col font-sans">
      {/* Tactile Paper Texture Overlay */}
      <svg className="paper-grain absolute inset-0 w-full h-full z-10 dark:hidden" aria-hidden="true">
        <rect width="100%" height="100%" filter="url(#cardstockGrain-ravella-champagne-foil)" />
      </svg>

      {/* Champagne Satin & Gold Foil Ribbons (softened clarity) */}
      <svg
        viewBox="0 0 420 290"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full z-10 opacity-40 dark:hidden"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldMainId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b68734" />
            <stop offset="28%" stopColor="#ebd28f" />
            <stop offset="52%" stopColor="#c3923a" />
            <stop offset="76%" stopColor="#f6e4ad" />
            <stop offset="100%" stopColor="#9e7124" />
          </linearGradient>
          <linearGradient id={goldThinId} x1="10%" y1="90%" x2="95%" y2="10%">
            <stop offset="0%" stopColor="#d8b566" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#fff0c2" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#b48431" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id={ivorySilkId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#fbf7ee" stopOpacity="0.88" />
            <stop offset="55%" stopColor="#f3e8d4" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#fffdf8" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        <path
          d="M-10 228 C95 248, 255 212, 430 112 L430 132 C262 228, 102 260, -10 238 Z"
          fill={`url(#${ivorySilkId})`}
        />
        <path
          d="M180 295 C270 250, 355 185, 430 64 L430 78 C362 192, 282 256, 202 295 Z"
          fill={`url(#${ivorySilkId})`}
          opacity="0.78"
        />
        <path
          d="M-10 250 C115 268, 282 238, 430 166 L430 183 C286 250, 118 276, -10 256 Z"
          fill={`url(#${goldMainId})`}
          opacity="0.92"
        />
        <path
          d="M-10 198 C98 232, 260 198, 430 56"
          fill="none"
          stroke={`url(#${goldThinId})`}
          strokeWidth="1.35"
        />
        <path
          d="M44 295 C158 258, 305 224, 430 138"
          fill="none"
          stroke={`url(#${goldThinId})`}
          strokeWidth="1.15"
        />
        <path
          d="M-8 176 C22 222, 62 262, 114 295 L97 295 C52 262, 15 224, -8 187 Z"
          fill={`url(#${goldMainId})`}
          opacity="0.88"
        />
      </svg>

      {/* Top-Left PREMIUM Diagonal Ribbon */}
      {isPremium && (
        <div className="pointer-events-none absolute top-0 left-0 w-36 h-36 overflow-hidden z-30 rounded-tl-[24px]">
          <div
            className="absolute top-[26px] -left-[38px] w-[165px] py-1.5 -rotate-45 text-center text-[11px] font-bold tracking-[0.14em] text-white uppercase shadow-md"
            style={{ background: "linear-gradient(135deg, #ffa447 0%, #f97316 100%)" }}
          >
            PREMIUM
          </div>
        </div>
      )}

      {/* Inner Rounded Product Image Container */}
      <div className="relative z-20 w-full aspect-[420/275] rounded-[20px] overflow-hidden bg-[#e8eaed] dark:bg-white/5">
          <Link
            href={productHref}
            prefetch={false}
            className="relative block w-full h-full flex items-center justify-center cursor-pointer"
            onPointerEnter={(e) => {
              if (e.pointerType !== "mouse") return
              setHovered(true)
              router.prefetch(productHref)
            }}
            onFocus={() => router.prefetch(productHref)}
            onPointerLeave={() => setHovered(false)}
          >
            <div className="relative w-full h-full group-hover:scale-105 transition-transform duration-500 ease-out">
              <CardMedia
                image={product.imageUrl}
                video={product.video ?? null}
                alt={product.title}
                active={hovered}
                priority={priority}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              />
            </div>

            {/* Top-Left Offer Discount Badge (#F05423) */}
            {discountPercent > 0 && (
              <div
                className={`absolute top-3 ${
                  isPremium ? "left-[92px]" : "left-3"
                } z-10 flex flex-col items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#F05423] text-white text-center select-none`}
                style={{ boxShadow: "0 6px 18px rgba(240, 84, 35, 0.4)" }}
              >
                <span className="text-[8px] font-semibold uppercase tracking-wider leading-none mb-0.5">
                  UP TO
                </span>
                <span className="text-lg sm:text-xl font-extrabold tracking-tight leading-none my-0.5">
                  {discountPercent}%
                </span>
                <span className="text-[8px] font-bold uppercase tracking-wider leading-none mt-0.5">
                  OFF
                </span>
              </div>
            )}

            {/* Bottom Free Shipping / Status Banner */}
            <div
              className={`absolute inset-x-0 bottom-0 z-10 h-9 flex items-center justify-center gap-2 text-white text-[13px] font-medium pointer-events-none ${
                soldOut
                  ? "bg-neutral-900/95"
                  : product.freeShipping
                    ? "bg-[#5e7f61]/95"
                    : "bg-neutral-900/85"
              }`}
            >
              {soldOut ? (
                <span>Sold Out</span>
              ) : product.freeShipping ? (
                <>
                  <Truck className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                  <span>{discountPercent > 0 ? "Free Shipping · Limited Time" : "Free Shipping"}</span>
                </>
              ) : discountPercent > 0 ? (
                <span>Limited Time · Save {discountPercent}%</span>
              ) : (
                <span>Fast Shipping</span>
              )}
            </div>
          </Link>

          {/* Top-Right Price Cutout Notch */}
          <div className="product-price-notch absolute top-0 right-0 z-20 px-4 pt-1.5 pb-2.5 flex items-baseline gap-1.5 pointer-events-none">
            <span className="text-[20px] font-extrabold tracking-tight leading-none text-[#3B2614] dark:text-[var(--foreground)]">
              ${formatPrice(product.price)}
            </span>
            {product.originalPrice && (
              <span className="text-[11px] font-semibold text-[#7A593A] dark:text-neutral-400 line-through">
                ${formatPrice(product.originalPrice)}
              </span>
            )}
          </div>

          {/* Wishlist Heart Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleWishlist?.(product.id)
            }}
            aria-label={liked ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`}
            aria-pressed={liked}
            className="absolute right-3.5 bottom-[50px] z-20 w-10 h-10 rounded-full bg-white hover:scale-105 shadow-sm flex items-center justify-center transition cursor-pointer"
          >
            <Heart
              strokeWidth={1.9}
              className={`w-5 h-5 transition-colors ${
                liked ? "fill-red-500 text-red-500" : "text-[#374151]"
              }`}
            />
          </button>
        </div>

      {/* Title, Subtitle & Actions Row */}
      <div className="relative z-20 flex items-center justify-between gap-2.5 mt-3.5 px-0.5">
        <div className="min-w-0 flex-1">
          <h3
            className={`text-[17px] font-bold tracking-tight truncate text-[#3B2614] dark:text-[var(--foreground)] ${
              onOpenProduct ? "cursor-pointer" : ""
            }`}
            onClick={openProduct}
          >
            {product.title}
          </h3>
          <p className="text-[12.5px] truncate mt-0.5 text-[#614226] dark:text-[var(--muted-foreground)]">
            {product.subtitle}
          </p>
        </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={soldOut}
              aria-label={soldOut ? `${product.title} is sold out` : `Add ${product.title} to cart`}
              className={`p-1.5 flex items-center justify-center transition hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isAdded
                  ? "text-emerald-600"
                  : "text-[#3B2614] dark:text-[var(--foreground)]"
              }`}
            >
              <svg
                className="w-[21px] h-[21px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M6 6h17l-1.68 8.39a2 2 0 0 1-2 1.61H9.6a2 2 0 0 1-2-1.61L6 6z"
                  fill={isAdded ? "#d1fae5" : "#F0E3D4"}
                  stroke="none"
                />
                <circle cx="9" cy="21" r="1" fill="currentColor" />
                <circle cx="20" cy="21" r="1" fill="currentColor" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
            </button>

            {soldOut ? (
              <button
                type="button"
                disabled
                className="h-10 px-4 rounded-lg bg-neutral-200 text-neutral-500 text-[12px] font-bold tracking-wide uppercase cursor-not-allowed dark:bg-white/10 dark:text-[var(--muted-foreground)]"
              >
                SOLD OUT
              </button>
            ) : (
              <button
                type="button"
                onClick={openProduct}
                aria-label={`Shop ${product.title} now`}
                className="group/shop relative w-[96px] h-10 bg-[#222] dark:bg-white dark:text-black rounded-[0.45em] text-center cursor-pointer overflow-hidden transition-colors"
              >
                <span className="absolute inset-0 overflow-hidden rounded-[0.45em]">
                  <span className="absolute left-0 w-full h-full top-0 flex items-center justify-center text-[11px] font-bold tracking-wide text-white dark:text-black transition-[top] duration-500 group-hover/shop:top-[-100%]">
                    SHOP NOW
                  </span>
                  <span className="absolute left-0 w-full h-full top-full flex items-center justify-center text-white dark:text-black transition-[top] duration-500 group-hover/shop:top-0">
                    <ShoppingCart className="w-4 h-4" />
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>

      {/* Bottom Type / Metadata Pills Row */}
      {footerChips.length > 0 && (
        <div className="relative z-20 flex items-center flex-wrap gap-1.5 mt-2.5 px-0.5">
          {footerChips.map((chip) => (
            <span
              key={chip}
              className="px-2.5 py-0.5 rounded-full bg-[#F0E3D4] border border-[#D8C1A7] text-[#3B2614] text-[10.5px] leading-tight font-semibold dark:bg-white/10 dark:text-neutral-300 dark:border-transparent"
            >
              {chip}
            </span>
          ))}
        </div>
      )}
    </article>
  )
})
ProductCard.displayName = "ProductCard"
