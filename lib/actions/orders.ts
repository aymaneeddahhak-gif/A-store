"use server"

import { revalidatePath, revalidateTag } from "next/cache"
import { createSupabaseServerClient } from "@/lib/supabase-server"
import { createSupabaseAdminClient } from "@/lib/supabase-admin"
import { listOrdersForUser, listAllOrders } from "@/lib/queries/orders"
import {
  listStoreProducts,
  PRODUCTS_CACHE_TAG,
  invalidateProductCache,
} from "@/lib/queries/products"
import { validatePromo } from "@/lib/actions/promos"
import { isAdminEmail } from "@/lib/admin"
import { isDemoVisitorEmail, isUuid } from "@/lib/demo-seller-server"
import { logAudit } from "@/lib/actions/audit"
import {
  ORDER_STATUSES,
  TRACKING_REQUIRED_STATUSES,
  orderNextStatuses,
  SHIPPING_FEE,
  type ShippingAddress,
} from "@/lib/types"
import { isSellerEmail } from "@/lib/seller"
import type { CartItem, Order } from "@/lib/types"

const ORDERS_TABLE = "orders"
const PRODUCTS_TABLE = "products"

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; field?: string }

function fail<T = null>(error: string, field?: string): ActionResult<T> {
  return { ok: false, error, field }
}
function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data }
}

function genOrderId(): string {
  return crypto.randomUUID()
}

async function adjustStock(
  fallback: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  items: CartItem[],
  direction: 1 | -1
): Promise<void> {
  try {
    const db = createSupabaseAdminClient() ?? fallback
    for (const item of items) {
      const quantity = Math.min(99, Math.max(1, Math.floor(Number(item.quantity) || 1)))
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data } = await db
          .from(PRODUCTS_TABLE)
          .select("stock")
          .eq("id", item.id)
          .maybeSingle()
        const row = data as { stock?: number | null } | null
        if (!row) break
        const current = Math.max(0, Math.floor(Number(row.stock) || 0))
        const next = Math.max(0, current + direction * quantity)
        const patch = db.from(PRODUCTS_TABLE).update({ stock: next }).eq("id", item.id)
        const { data: updated, error } =
          row.stock === null || row.stock === undefined
            ? await patch.is("stock", null).select("id")
            : await patch.eq("stock", current).select("id")
        if (!error && updated && updated.length > 0) break
      }
    }
  } catch {
    // Non-fatal stock adjustment guard
  }
  invalidateProductCache()
  revalidateTag(PRODUCTS_CACHE_TAG)
}

function validateShipping(input: unknown):
  | { ok: true; data: ShippingAddress }
  | { ok: false; error: string; field: string } {
  const s = (input ?? {}) as Partial<ShippingAddress>
  const required: (keyof ShippingAddress)[] = [
    "firstName",
    "lastName",
    "email",
    "address",
    "city",
    "postalCode",
  ]
  const labels: Record<keyof ShippingAddress, string> = {
    firstName: "First name",
    lastName: "Last name",
    email: "Email address",
    address: "Street address",
    city: "City",
    postalCode: "Postal code",
    country: "Country",
  }
  for (const field of required) {
    if (!s[field]?.trim()) {
      return { ok: false, error: `${labels[field]} is required.`, field }
    }
  }
  if (!/.+@.+\..+/.test(s.email!.trim())) {
    return {
      ok: false,
      error: "Enter a valid email address (e.g. you@example.com).",
      field: "email",
    }
  }
  return {
    ok: true,
    data: {
      firstName: s.firstName!.trim(),
      lastName: s.lastName!.trim(),
      email: s.email!.trim(),
      address: s.address!.trim(),
      city: s.city!.trim(),
      postalCode: s.postalCode!.trim(),
      country: s.country?.trim() || "Morocco",
    },
  }
}

export async function placeOrderAction(input: {
  items: Array<{ id: number; quantity: number }>
  promoCode?: string
  shipping?: ShippingAddress
}): Promise<ActionResult<Order | null>> {
  try {
    if (input.items.length === 0) return fail("Your cart is empty.")

    const shipping = validateShipping(input.shipping)
    if (!shipping.ok) return fail(shipping.error, shipping.field)

    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user || !isUuid(auth.user.id)) {
      return fail("You must be signed in to place an order.")
    }

    const products = await listStoreProducts()
    const items: CartItem[] = []
    for (const line of input.items) {
      const product = products.find((product) => product.id === line.id)
      if (!product) return fail(`Product ${line.id} is no longer available.`)
      const quantity = Math.min(99, Math.max(1, Math.floor(line.quantity) || 1))
      const stock = product.stock ?? Number.MAX_SAFE_INTEGER
      if (stock <= 0) return fail(`${product.name} is sold out.`)
      if (stock < quantity) return fail(`Only ${stock} left of ${product.name}.`)
      items.push({ ...product, quantity, selected: true })
    }

    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    const promo = input.promoCode ? await validatePromo(input.promoCode) : null
    const discount = promo ? subtotal * (promo.percent_off / 100) : 0
    const total = Math.max(0, subtotal - discount) + (subtotal > 0 ? SHIPPING_FEE : 0)

    const order: Order = {
      id: genOrderId(),
      user_id: auth.user.id,
      items,
      total,
      status: "Pending",
      created_at: new Date().toISOString(),
      promo_code: promo?.code ?? null,
    }

    const row: Record<string, unknown> = {
      id: order.id,
      user_id: order.user_id,
      items: order.items,
      total: order.total,
      status: order.status,
    }
    if (promo?.code) row.promo_code = promo.code
    const db = createSupabaseAdminClient() ?? supabase
    let { error } = await db.from(ORDERS_TABLE).insert([row])
    if (error && promo?.code && error.message.includes("promo_code")) {
      delete row.promo_code
      const retry = await db.from(ORDERS_TABLE).insert([row])
      error = retry.error
    }
    if (error) {
      return fail(error.message || "Could not save order to Supabase.")
    }

    await adjustStock(supabase, items, -1)
    revalidateTag(PRODUCTS_CACHE_TAG)
    revalidatePath("/orders")
    revalidatePath("/seller")
    invalidateProductCache()
    return ok(order)
  } catch (err) {
    console.error("[orders] placeOrderAction failed:", err)
    return fail("Could not place order.")
  }
}

export async function updateOrderStatusAction(
  orderId: string,
  status: string,
  shipment?: { carrier?: string; trackingNumber?: string }
): Promise<ActionResult> {
  if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) {
    return fail("Unknown order status.")
  }
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user) return fail("You must be signed in.")
    if (!isSellerEmail(auth.user.email)) {
      return fail("Restricted to the store team.")
    }

    const db = createSupabaseAdminClient() ?? supabase
    const { data: row } = await db
      .from(ORDERS_TABLE)
      .select("id, status, carrier, tracking_number, items")
      .eq("id", orderId)
      .maybeSingle()
    const existing = row as {
      status?: string
      carrier?: string | null
      tracking_number?: string | null
      items?: CartItem[] | null
    } | null
    if (!existing) return fail("Order not found.")

    const from = existing.status ?? "Pending"
    if (from === status) return ok(null)
    if (!orderNextStatuses(from).includes(status)) {
      return fail(`An order that is ${from} cannot become ${status}.`)
    }

    const carrier = (shipment?.carrier ?? existing.carrier ?? "").trim()
    const trackingNumber = (shipment?.trackingNumber ?? existing.tracking_number ?? "").trim()
    if (TRACKING_REQUIRED_STATUSES.includes(status) && (!carrier || !trackingNumber)) {
      return fail("Add the carrier and tracking number before shipping this order.", "tracking")
    }

    const payload: Record<string, unknown> = {
      status,
      status_updated_at: new Date().toISOString(),
    }
    if (carrier) payload.carrier = carrier
    if (trackingNumber) payload.tracking_number = trackingNumber

    let res = await db.from(ORDERS_TABLE).update(payload).eq("id", orderId).select("id")
    if (res.error && /status_updated_at|carrier|tracking_number/.test(res.error.message)) {
      res = await db.from(ORDERS_TABLE).update({ status }).eq("id", orderId).select("id")
    }
    if (res.error) return fail(res.error.message)
    if (!res.data || res.data.length === 0) return fail("Could not update this order.")

    if (status === "Cancelled" && from !== "Cancelled") {
      await adjustStock(supabase, existing.items ?? [], 1)
    }

    revalidatePath("/orders")
    revalidatePath("/seller")
    void logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "status",
      entity: "order",
      entityId: orderId,
      detail: { from, status, carrier: carrier || null, tracking_number: trackingNumber || null },
    })
    return ok(null)
  } catch (err) {
    console.error("[orders] updateOrderStatusAction failed:", err)
    return fail("Database connection failed.")
  }
}

export async function updateOrderShipmentAction(
  orderId: string,
  carrier: string,
  trackingNumber: string
): Promise<ActionResult> {
  const label = (carrier ?? "").trim()
  const code = (trackingNumber ?? "").trim()
  if (!label || !code) return fail("Carrier and tracking number are both required.")
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user) return fail("You must be signed in.")
    if (!isSellerEmail(auth.user.email)) return fail("Restricted to the store team.")

    const db = createSupabaseAdminClient() ?? supabase
    const { data: row } = await db
      .from(ORDERS_TABLE)
      .select("id, status")
      .eq("id", orderId)
      .maybeSingle()
    const existing = row as { status?: string } | null
    if (!existing) return fail("Order not found.")
    if (existing.status === "Cancelled" || existing.status === "Delivered") {
      return fail("This order is closed — its shipment details can no longer change.")
    }

    const res = await db
      .from(ORDERS_TABLE)
      .update({ carrier: label, tracking_number: code })
      .eq("id", orderId)
      .select("id")
    if (res.error && /carrier|tracking_number/.test(res.error.message)) {
      return fail("Run sql/orders-lifecycle.sql once to enable shipment tracking.")
    }
    if (res.error) return fail(res.error.message)
    if (!res.data || res.data.length === 0) return fail("Could not save the shipment details.")

    revalidatePath("/orders")
    revalidatePath("/seller")
    void logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "shipment",
      entity: "order",
      entityId: orderId,
      detail: { carrier: label, tracking_number: code },
    })
    return ok(null)
  } catch (err) {
    console.error("[orders] updateOrderShipmentAction failed:", err)
    return fail("Database connection failed.")
  }
}

export async function cancelOrderAction(orderId: string): Promise<ActionResult> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user) return fail("You must be signed in.")

    const db = createSupabaseAdminClient() ?? supabase
    const { data: row } = await db
      .from(ORDERS_TABLE)
      .select("user_id, status, items")
      .eq("id", orderId)
      .maybeSingle()
    const order = row as {
      user_id?: string
      status?: string
      items?: CartItem[] | null
    } | null
    if (!order) return fail("Order not found.")

    const admin = isAdminEmail(auth.user.email)
    if (!admin && order.user_id !== auth.user.id) {
      return fail("You can only cancel your own orders.")
    }
    if (!admin && order.status !== "Pending") {
      return fail("This order is already confirmed — contact the store to cancel it.")
    }
    if (order.status === "Cancelled") return fail("This order is already cancelled.")
    if (order.status === "Shipped" || order.status === "Delivered") {
      return fail("This order has shipped and can no longer be cancelled.")
    }

    const { error } = await db
      .from(ORDERS_TABLE)
      .update({ status: "Cancelled", status_updated_at: new Date().toISOString() })
      .eq("id", orderId)

    if (error && error.message.includes("status_updated_at")) {
      const retry = await db
        .from(ORDERS_TABLE)
        .update({ status: "Cancelled" })
        .eq("id", orderId)
      if (retry.error) return fail(retry.error.message)
    } else if (error) {
      return fail(error.message)
    }

    await adjustStock(supabase, order.items ?? [], 1)

    revalidatePath("/orders")
    revalidatePath("/seller")
    void logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "cancel",
      entity: "order",
      entityId: orderId,
    })
    return ok(null)
  } catch (err) {
    console.error("[orders] cancelOrderAction failed:", err)
    return fail("Database connection failed.")
  }
}

export async function fetchMyOrdersAction(): Promise<ActionResult<Order[]>> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user || !isUuid(auth.user.id)) return ok([])

    const orders = await listOrdersForUser(auth.user.id)
    return ok(orders)
  } catch {
    return fail("Could not load orders from Supabase.")
  }
}

export async function fetchAllOrdersAction(): Promise<ActionResult<Order[]>> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user || !isSellerEmail(auth.user.email)) {
      return fail("Restricted to the store team.")
    }

    if (isDemoVisitorEmail(auth.user.email) && !isAdminEmail(auth.user.email)) {
      return ok(await listOrdersForUser(auth.user.id))
    }

    return ok(await listAllOrders())
  } catch {
    return fail("Could not load orders from Supabase.")
  }
}

export interface SellerOrderInput {
  userId?: string
  customerName: string
  productName: string
  productId?: number
  qty: number
  total: number
  status: string
  date?: string
  carrier?: string
  trackingNumber?: string
}

export async function createSellerOrderAction(
  input: SellerOrderInput
): Promise<ActionResult<Order>> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user || !isSellerEmail(auth.user.email)) {
      return fail("Restricted to the store team.")
    }

    const customerName = input.customerName.trim()
    const productName = input.productName.trim()
    const qty = Math.floor(Number(input.qty) || 0)
    const total = Number(input.total)
    const status = input.status.trim()

    if (!customerName || !productName || qty < 1 || !Number.isFinite(total) || total < 0) {
      return fail("Please complete all order fields with valid quantity and total.")
    }
    if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) {
      return fail("Unknown order status.")
    }

    const products = await listStoreProducts()
    const matchedProduct =
      (input.productId ? products.find((p) => p.id === input.productId) : undefined) ??
      products.find((p) => p.name.trim().toLowerCase() === productName.toLowerCase())

    const unitPrice = qty > 0 ? Number((total / qty).toFixed(2)) : total
    const itemSnapshot = {
      id: matchedProduct?.id ?? Math.max(1, Math.floor(Date.now() / 1000)),
      name: productName,
      price: unitPrice,
      category: matchedProduct?.category ?? "General",
      image: matchedProduct?.image || "/images/product/airpods.png",
      likes: matchedProduct?.likes ?? 0,
      rating: matchedProduct?.rating ?? 0,
      reviews: [],
      quantity: qty,
      selected: true,
      customer_name: customerName,
    } as CartItem & { customer_name: string }

    const isDemoSandbox =
      isDemoVisitorEmail(auth.user.email) && !isAdminEmail(auth.user.email)
    const targetUserId =
      !isDemoSandbox && input.userId && isUuid(input.userId)
        ? input.userId
        : auth.user.id
    const createdAt =
      input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? new Date(`${input.date}T12:00:00.000Z`).toISOString()
        : new Date().toISOString()

    const orderId = genOrderId()
    const carrier = (input.carrier ?? "").trim() || null
    const trackingNumber = (input.trackingNumber ?? "").trim() || null

    const row: Record<string, unknown> = {
      id: orderId,
      user_id: targetUserId,
      items: [itemSnapshot],
      total,
      status,
      created_at: createdAt,
      status_updated_at: new Date().toISOString(),
    }
    if (carrier) row.carrier = carrier
    if (trackingNumber) row.tracking_number = trackingNumber

    const db = createSupabaseAdminClient() ?? supabase
    let res = await db.from(ORDERS_TABLE).insert([row]).select("*")
    if (res.error && /status_updated_at|carrier|tracking_number/.test(res.error.message)) {
      delete row.status_updated_at
      delete row.carrier
      delete row.tracking_number
      res = await db.from(ORDERS_TABLE).insert([row]).select("*")
    }
    if (res.error || !res.data || res.data.length === 0) {
      return fail(res.error?.message || "Could not create order in Supabase.")
    }

    revalidatePath("/orders")
    revalidatePath("/seller")
    void logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "create",
      entity: "order",
      entityId: orderId,
      detail: { customerName, productName, qty, total, status },
    })

    return ok(res.data[0] as Order)
  } catch (err) {
    console.error("[orders] createSellerOrderAction failed:", err)
    return fail("Could not create order.")
  }
}

export async function updateSellerOrderAction(
  orderId: string,
  input: SellerOrderInput
): Promise<ActionResult<Order>> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user || !isSellerEmail(auth.user.email)) {
      return fail("Restricted to the store team.")
    }

    const customerName = input.customerName.trim()
    const productName = input.productName.trim()
    const qty = Math.floor(Number(input.qty) || 0)
    const total = Number(input.total)
    const status = input.status.trim()

    if (!customerName || !productName || qty < 1 || !Number.isFinite(total) || total < 0) {
      return fail("Please complete all order fields with valid quantity and total.")
    }
    if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) {
      return fail("Unknown order status.")
    }

    const isDemoSandbox =
      isDemoVisitorEmail(auth.user.email) && !isAdminEmail(auth.user.email)
    const db = createSupabaseAdminClient() ?? supabase
    const { data: existingRow } = await db
      .from(ORDERS_TABLE)
      .select("*")
      .eq("id", orderId)
      .maybeSingle()
    const existing = existingRow as Order | null
    if (!existing) return fail("Order not found.")
    if (isDemoSandbox && existing.user_id !== auth.user.id) {
      return fail("You can only edit your own orders.")
    }

    const products = await listStoreProducts()
    const matchedProduct =
      (input.productId ? products.find((p) => p.id === input.productId) : undefined) ??
      products.find((p) => p.name.trim().toLowerCase() === productName.toLowerCase())

    const prevItems = Array.isArray(existing.items) ? existing.items : []
    const firstItem = prevItems[0]
    const unitPrice = qty > 0 ? Number((total / qty).toFixed(2)) : total

    const updatedFirst = {
      ...(firstItem ?? {}),
      id: matchedProduct?.id ?? firstItem?.id ?? Math.max(1, Math.floor(Date.now() / 1000)),
      name: productName,
      price: unitPrice,
      category: matchedProduct?.category ?? firstItem?.category ?? "General",
      image: matchedProduct?.image ?? firstItem?.image ?? "/images/product/airpods.png",
      likes: firstItem?.likes ?? 0,
      rating: firstItem?.rating ?? 0,
      reviews: firstItem?.reviews ?? [],
      quantity: qty,
      selected: true,
      customer_name: customerName,
    } as CartItem & { customer_name: string }

    const updatedItems = [updatedFirst, ...prevItems.slice(1)]
    const carrier = (input.carrier ?? "").trim() || null
    const trackingNumber = (input.trackingNumber ?? "").trim() || null
    const payload: Record<string, unknown> = {
      items: updatedItems,
      total,
      status,
      status_updated_at: new Date().toISOString(),
      carrier,
      tracking_number: trackingNumber,
    }
    if (!isDemoSandbox && input.userId && isUuid(input.userId)) {
      payload.user_id = input.userId
    }
    if (input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
      payload.created_at = new Date(`${input.date}T12:00:00.000Z`).toISOString()
    }

    let res = await db.from(ORDERS_TABLE).update(payload).eq("id", orderId).select("*")
    if (res.error && /status_updated_at|carrier|tracking_number/.test(res.error.message)) {
      delete payload.status_updated_at
      delete payload.carrier
      delete payload.tracking_number
      res = await db.from(ORDERS_TABLE).update(payload).eq("id", orderId).select("*")
    }
    if (res.error || !res.data || res.data.length === 0) {
      return fail(res.error?.message || "Could not update this order.")
    }

    if (status === "Cancelled" && existing.status !== "Cancelled") {
      await adjustStock(supabase, existing.items ?? [], 1)
    }

    revalidatePath("/orders")
    revalidatePath("/seller")
    void logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "update",
      entity: "order",
      entityId: orderId,
      detail: { fromStatus: existing.status, status, total, qty, productName },
    })

    return ok(res.data[0] as Order)
  } catch (err) {
    console.error("[orders] updateSellerOrderAction failed:", err)
    return fail("Could not update order.")
  }
}

export async function deleteSellerOrderAction(orderId: string): Promise<ActionResult> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth?.user || !isSellerEmail(auth.user.email)) {
      return fail("Restricted to the store team.")
    }

    const isDemoSandbox =
      isDemoVisitorEmail(auth.user.email) && !isAdminEmail(auth.user.email)
    const db = createSupabaseAdminClient() ?? supabase
    let deleteQuery = db.from(ORDERS_TABLE).delete().eq("id", orderId)
    if (isDemoSandbox) {
      deleteQuery = deleteQuery.eq("user_id", auth.user.id)
    }
    const res = await deleteQuery.select("id")
    if (res.error) return fail(res.error.message)
    if (!res.data || res.data.length === 0) {
      return fail("Order deletion requires service role access or order not found.")
    }

    revalidatePath("/orders")
    revalidatePath("/seller")
    void logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "delete",
      entity: "order",
      entityId: orderId,
    })
    return ok(null)
  } catch (err) {
    console.error("[orders] deleteSellerOrderAction failed:", err)
    return fail("Could not delete order.")
  }
}
