"use client"

import React, { useMemo, useState } from "react"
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
    <article className="card-perf-contain group relative w-full max-w-[420px] rounded-[24px] p-3.5 shadow-sm overflow-hidden bg-[#A67C52] [--card-border-bg:#A67C52] dark:bg-[var(--card)] dark:[--card-border-bg:var(--card)] dark:border dark:border-[var(--border-color)] flex flex-col font-sans">
      {/* Top-Left PREMIUM Diagonal Ribbon */}
      {isPremium && (
        <div className="pointer-events-none absolute top-0 left-0 w-36 h-36 overflow-hidden z-20 rounded-tl-[24px]">
          <div
            className="absolute top-[26px] -left-[38px] w-[165px] py-1.5 -rotate-45 text-center text-[11px] font-bold tracking-[0.14em] text-white uppercase shadow-md"
            style={{ background: "linear-gradient(135deg, #ffa447 0%, #f97316 100%)" }}
          >
            PREMIUM
          </div>
        </div>
      )}

      {/* Inner Rounded Product Image Container */}
      <div className="relative w-full aspect-[420/275] rounded-[20px] overflow-hidden bg-[#e8eaed] dark:bg-white/5">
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
          <span className="text-[20px] font-extrabold tracking-tight leading-none text-white dark:text-[var(--foreground)]">
            ${formatPrice(product.price)}
          </span>
          {product.originalPrice && (
            <span className="text-[11px] font-semibold text-white/75 dark:text-neutral-400 line-through">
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
      <div className="flex items-center justify-between gap-2.5 mt-3.5 px-0.5">
        <div className="min-w-0 flex-1">
          <h3
            className={`text-[17px] font-bold tracking-tight truncate text-white dark:text-[var(--foreground)] ${
              onOpenProduct ? "cursor-pointer" : ""
            }`}
            onClick={openProduct}
          >
            {product.title}
          </h3>
          <p className="text-[12.5px] truncate mt-0.5 text-white/80 dark:text-[var(--muted-foreground)]">
            {product.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={soldOut}
            aria-label={soldOut ? `${product.title} is sold out` : `Add ${product.title} to cart`}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isAdded
                ? "bg-emerald-50 border-emerald-300 text-emerald-600"
                : "bg-white hover:bg-gray-50 border-black/10 text-[#1f2937] dark:bg-white/10 dark:border-white/10 dark:text-[var(--foreground)]"
            }`}
          >
            <ShoppingCart className="w-[18px] h-[18px]" strokeWidth={1.9} />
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
              className="h-10 px-4 rounded-lg bg-[#1d1d1f] hover:bg-[#111111] text-white text-[12px] font-bold tracking-wide uppercase transition cursor-pointer dark:bg-white dark:text-black"
            >
              SHOP NOW
            </button>
          )}
        </div>
      </div>

      {/* Bottom Pill Tags Row */}
      {footerChips.length > 0 && (
        <div className="flex items-center flex-wrap gap-2 mt-3 px-0.5">
          {footerChips.map((chip) => (
            <span
              key={chip}
              className="px-3 py-1 rounded-full bg-white text-[#1f2937] text-[11.5px] font-medium dark:bg-white/10 dark:text-neutral-300"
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
