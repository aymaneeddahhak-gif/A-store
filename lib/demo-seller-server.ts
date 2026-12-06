import "server-only"

import crypto from "node:crypto"
import { createSupabaseAdminClient } from "@/lib/supabase-admin"

const PRODUCTS_TABLE = "products"
const ORDERS_TABLE = "orders"
const DEMO_EMAIL_DOMAIN = "@demo.a-store.shop"
const DEMO_TTL_MS = 24 * 60 * 60 * 1000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_RE.test(value))
}

export function isDemoVisitorEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(DEMO_EMAIL_DOMAIN))
}

function buildSellerStarterProducts(userId: string) {
  return [
    {
      name: "Real Madrid Home Kit 26/27",
      price: 120,
      original_price: 140,
      category: "clothes",
      image: "/images/product/RMADRIDKIT.png",
      images: ["/images/product/RMADRIDKIT.png"],
      video: "/videos/product/RMJERSY.mp4",
      description:
        "Official match-day performance jersey featuring breathable micro-perforated fabric, metallic gold trim, and woven club crest.",
      stock: 85,
      sold_count: 18,
      is_published: false,
      featured: false,
      user_id: userId,
      likes: 240,
      rating: 4.9,
      reviews: [],
      custom_colors: [],
      custom_sizes: ["S", "M", "L", "XL"],
    },
    {
      name: "Neon Force Sneakers",
      price: 189.99,
      original_price: 224,
      category: "sneakers",
      image: "/images/product/sneakers.png",
      images: ["/images/product/sneakers.png"],
      video: "/videos/product/sneakersvideo.mp4",
      description:
        "Ultra-lightweight street and running silhouette engineered with a responsive carbon-fiber plate and dual-density foam midsole.",
      stock: 60,
      sold_count: 24,
      is_published: false,
      featured: false,
      user_id: userId,
      likes: 185,
      rating: 4.8,
      reviews: [],
      custom_colors: [],
      custom_sizes: ["40", "41", "42", "43", "44"],
    },
    {
      name: "Silk Organza Wedding Dress",
      price: 450,
      original_price: 550,
      category: "clothes",
      image: "/images/product/weddg.png",
      images: ["/images/product/weddg.png"],
      video: "/videos/product/weddgdress.mp4",
      description:
        "Hand-draped silk organza silhouette with structured corset boning, delicate tonal beadwork, and a sweeping cathedral train.",
      stock: 12,
      sold_count: 6,
      is_published: false,
      featured: false,
      user_id: userId,
      likes: 95,
      rating: 5.0,
      reviews: [],
      custom_colors: [],
      custom_sizes: ["XS", "S", "M", "L"],
    },
  ]
}

function buildSellerStarterOrders(
  userId: string,
  products: Array<{
    id: number
    name: string
    price: number
    category: string
    image: string
    likes?: number
    rating?: number
  }>
) {
  const [jersey, sneakers, dress] = products
  if (!jersey || !sneakers || !dress) return []

  const daysAgo = (days: number) =>
    new Date(Date.now() - days * 86_400_000).toISOString()

  const makeItem = (
    p: (typeof products)[number],
    quantity: number,
    customerName: string
  ) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    category: p.category,
    image: p.image,
    likes: p.likes ?? 0,
    rating: p.rating ?? 4.8,
    reviews: [],
    quantity,
    selected: true,
    customer_name: customerName,
  })

  return [
    {
      id: crypto.randomUUID(),
      user_id: userId,
      items: [makeItem(jersey, 2, "Ken Khoi")],
      total: Number((jersey.price * 2).toFixed(2)),
      status: "Delivered",
      created_at: daysAgo(1),
      status_updated_at: daysAgo(0),
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      items: [makeItem(sneakers, 1, "Brooklyn Simmons")],
      total: Number(sneakers.price.toFixed(2)),
      status: "Shipped",
      carrier: "FedEx Priority",
      tracking_number: "FDX-904821",
      created_at: daysAgo(2),
      status_updated_at: daysAgo(1),
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      items: [makeItem(dress, 1, "Savannah Nguyen")],
      total: Number(dress.price.toFixed(2)),
      status: "Delivered",
      created_at: daysAgo(4),
      status_updated_at: daysAgo(2),
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      items: [makeItem(sneakers, 2, "Robert Fox")],
      total: Number((sneakers.price * 2).toFixed(2)),
      status: "Processing",
      created_at: daysAgo(5),
      status_updated_at: daysAgo(4),
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      items: [makeItem(jersey, 1, "Jane Cooper")],
      total: Number(jersey.price.toFixed(2)),
      status: "Pending",
      created_at: daysAgo(6),
      status_updated_at: daysAgo(6),
    },
    {
      id: crypto.randomUUID(),
      user_id: userId,
      items: [makeItem(dress, 1, "Wade Warren")],
      total: Number(dress.price.toFixed(2)),
      status: "Delivered",
      created_at: daysAgo(35),
      status_updated_at: daysAgo(32),
    },
  ]
}

async function ensureDemoSellerSeedData(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  userId: string
): Promise<void> {
  const { data: existingProducts } = await admin
    .from(PRODUCTS_TABLE)
    .select("id, name, price, category, image, likes, rating")
    .eq("user_id", userId)
    .order("id", { ascending: true })

  let starterProducts = (existingProducts ?? []) as Array<{
    id: number
    name: string
    price: number
    category: string
    image: string
    likes?: number
    rating?: number
  }>

  if (starterProducts.length === 0) {
    const { data: inserted } = await admin
      .from(PRODUCTS_TABLE)
      .insert(buildSellerStarterProducts(userId))
      .select("id, name, price, category, image, likes, rating")
    starterProducts = (inserted ?? []) as typeof starterProducts
  }

  const { data: existingOrders } = await admin
    .from(ORDERS_TABLE)
    .select("id")
    .eq("user_id", userId)
    .limit(1)

  if (!existingOrders || existingOrders.length === 0) {
    const starterOrders = buildSellerStarterOrders(userId, starterProducts)
    if (starterOrders.length > 0) {
      const res = await admin.from(ORDERS_TABLE).insert(starterOrders)
      if (res.error && /carrier|tracking_number|status_updated_at/.test(res.error.message)) {
        const minimal = starterOrders.map(({ id, user_id, items, total, status, created_at }) => ({
          id,
          user_id,
          items,
          total,
          status,
          created_at,
        }))
        await admin.from(ORDERS_TABLE).insert(minimal)
      }
    }
  }
}

async function cleanupExpiredVisitorUsers(): Promise<void> {
  const admin = createSupabaseAdminClient()
  if (!admin) return
  try {
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
    const users = data?.users ?? []
    const cutoff = Date.now() - DEMO_TTL_MS
    const expired = users.filter((u) => {
      const email = (u.email ?? "").toLowerCase()
      if (!email.endsWith(DEMO_EMAIL_DOMAIN)) return false
      const createdAt = Date.parse(u.created_at ?? "")
      return Number.isFinite(createdAt) && createdAt < cutoff
    })
    for (const u of expired.slice(0, 20)) {
      await admin.from(PRODUCTS_TABLE).delete().eq("user_id", u.id)
      await admin.from(ORDERS_TABLE).delete().eq("user_id", u.id)
      await admin.auth.admin.deleteUser(u.id)
    }
  } catch {
    // Non-fatal background cleanup
  }
}

/**
 * Finds the visitor's existing per-browser isolated Supabase user (if active
 * and matching the requested role), or provisions a brand-new isolated
 * Supabase Auth user (`demo-seller-<token>@demo.a-store.shop` or
 * `demo-client-<token>@demo.a-store.shop`).
 */
export async function ensureVisitorDemoUser(input: {
  role: "demo_seller" | "customer"
  fullName: string
  customName?: string
  existingUserId?: string | null
}): Promise<
  | {
      ok: true
      user: {
        id: string
        email: string
        fullName: string
        metadata: Record<string, unknown>
      }
    }
  | { ok: false; error: string }
> {
  const admin = createSupabaseAdminClient()
  if (!admin) {
    return { ok: false, error: "Supabase service role key is required for quick sign-in." }
  }

  const prefix = input.role === "demo_seller" ? "demo-seller-" : "demo-client-"
  const cleanCustomName = typeof input.customName === "string" ? input.customName.trim().slice(0, 60) : ""
  const initialName = cleanCustomName || input.fullName

  try {
    if (input.existingUserId && isUuid(input.existingUserId)) {
      const { data: existing, error: readErr } = await admin.auth.admin.getUserById(
        input.existingUserId
      )
      const email = (existing?.user?.email ?? "").toLowerCase()
      if (!readErr && existing?.user && email.startsWith(prefix) && email.endsWith(DEMO_EMAIL_DOMAIN)) {
        const meta = (existing.user.user_metadata ?? {}) as Record<string, unknown>
        const existingName =
          typeof meta.full_name === "string" && meta.full_name.trim()
            ? meta.full_name.trim()
            : ""

        if (input.role === "demo_seller") {
          await ensureDemoSellerSeedData(admin, existing.user.id)
        }

        if (cleanCustomName && cleanCustomName !== existingName) {
          const nextMeta = { ...meta, full_name: cleanCustomName }
          const { data: updated } = await admin.auth.admin.updateUserById(existing.user.id, {
            user_metadata: nextMeta,
          })
          return {
            ok: true,
            user: {
              id: existing.user.id,
              email,
              fullName: cleanCustomName,
              metadata: (updated?.user?.user_metadata ?? nextMeta) as Record<string, unknown>,
            },
          }
        }

        const resolvedName = existingName || initialName
        return {
          ok: true,
          user: {
            id: existing.user.id,
            email,
            fullName: resolvedName,
            metadata: meta,
          },
        }
      }
    }

    const token = crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    const internalEmail = `${prefix}${token}${DEMO_EMAIL_DOMAIN}`
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: internalEmail,
      email_confirm: true,
      user_metadata: {
        role: input.role,
        demo_visitor: true,
        full_name: initialName,
      },
    })
    if (createErr || !created?.user?.id) {
      return { ok: false, error: createErr?.message || "Could not create Supabase session." }
    }

    if (input.role === "demo_seller") {
      await ensureDemoSellerSeedData(admin, created.user.id)
    }

    void cleanupExpiredVisitorUsers()

    return {
      ok: true,
      user: {
        id: created.user.id,
        email: internalEmail,
        fullName: initialName,
        metadata: (created.user.user_metadata ?? {}) as Record<string, unknown>,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not connect to Supabase Auth.",
    }
  }
}
