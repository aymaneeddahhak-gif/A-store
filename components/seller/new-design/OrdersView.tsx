"use client"

import React, { useMemo, useState } from "react"
import type { Order, Product } from "@/lib/types"
import { ORDER_STATUSES } from "@/lib/types"
import type { SellerOrderInput } from "@/lib/actions/orders"
import {
  CrudAvatar,
  CrudDeleteModal,
  CrudEditButton,
  CrudModalShell,
  CrudSectionHeader,
  CrudViewModal,
} from "./CrudPrimitives"

/** Short display id — works for legacy ord_<ts>_<rand> and plain UUIDs. */
export function shortOrderId(id: string) {
  const parts = id.split("_")
  const raw = parts.length > 1 ? parts[parts.length - 1] : id
  return raw.slice(0, 8).toUpperCase()
}

export interface OrderBuyer {
  name: string
  email: string
  avatar?: string
}

interface OrdersViewProps {
  isDarkMode?: boolean
  orders: Order[]
  /** Real identities when the viewer may see them (admin), keyed by user id. */
  buyers?: Record<string, OrderBuyer>
  /** Store products for quick product selection in the Add/Edit modal. */
  products?: Product[]
  /** Whether this viewer may create, edit, or delete orders. */
  canManage: boolean
  onCreateOrder: (input: SellerOrderInput) => Promise<boolean>
  onUpdateOrder: (orderId: string, input: SellerOrderInput) => Promise<boolean>
  onDeleteOrder: (orderId: string) => Promise<boolean>
  onShowToast: (msg: string) => void
}

interface OrderRowView {
  order: Order
  shortId: string
  customerName: string
  customerAvatar?: string
  productLabel: string
  primaryProductName: string
  qty: number
  total: number
  date: string
}

interface OrderFormState {
  editId: string | null
  code: string
  date: string
  customer: string
  product: string
  qty: string
  total: string
  status: string
  carrier: string
  trackingNumber: string
}

const EMPTY_FORM: OrderFormState = {
  editId: null,
  code: "",
  date: "",
  customer: "",
  product: "",
  qty: "1",
  total: "",
  status: "Pending",
  carrier: "",
  trackingNumber: "",
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  isDarkMode = false,
  orders,
  buyers = {},
  products = [],
  canManage,
  onCreateOrder,
  onUpdateOrder,
  onDeleteOrder,
  onShowToast,
}) => {
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<OrderFormState>(EMPTY_FORM)
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)

  const [viewOrder, setViewOrder] = useState<OrderRowView | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<OrderRowView | null>(null)
  const [deleting, setDeleting] = useState(false)

  const rows: OrderRowView[] = useMemo(
    () =>
      orders.map((order) => {
        const buyer = buyers[order.user_id]
        const firstItem = order.items?.[0] as
          | (Order["items"][number] & { customer_name?: string })
          | undefined
        const customName = firstItem?.customer_name?.trim()
        const customerName =
          customName || buyer?.name || `Customer …${order.user_id.slice(-6)}`
        const primaryProductName = firstItem?.name ?? "—"
        const extraCount = Math.max(0, (order.items?.length ?? 0) - 1)
        const productLabel =
          extraCount > 0
            ? `${primaryProductName} (+${extraCount})`
            : primaryProductName
        const qty = Math.max(
          1,
          order.items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0)
        )
        const isoDate = String(order.created_at || "").slice(0, 10)
        return {
          order,
          shortId: shortOrderId(order.id),
          customerName,
          customerAvatar: buyer?.avatar,
          productLabel,
          primaryProductName,
          qty,
          total: Number(order.total) || 0,
          date: /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
            ? isoDate
            : new Date().toISOString().slice(0, 10),
        }
      }),
    [orders, buyers]
  )

  const activeOrderId =
    selectedOrderId && rows.some((r) => r.order.id === selectedOrderId)
      ? selectedOrderId
      : rows[0]?.order.id ?? null

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        r.customerName.toLowerCase().includes(q) ||
        r.shortId.toLowerCase().includes(q) ||
        r.order.id.toLowerCase().includes(q) ||
        r.productLabel.toLowerCase().includes(q) ||
        r.order.status.toLowerCase().includes(q) ||
        String(r.qty).includes(q) ||
        r.total.toFixed(2).includes(q)
    )
  }, [rows, searchQuery])

  const buyerOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const [id, b] of Object.entries(buyers)) {
      if (b.name && !map.has(b.name.toLowerCase())) {
        map.set(b.name.toLowerCase(), id)
      }
    }
    for (const r of rows) {
      if (r.customerName && !map.has(r.customerName.toLowerCase())) {
        map.set(r.customerName.toLowerCase(), r.order.user_id)
      }
    }
    return Array.from(map.entries()).map(([, userId]) => {
      const b = buyers[userId]
      return {
        userId,
        name: b?.name ?? `Customer …${userId.slice(-6)}`,
      }
    })
  }, [buyers, rows])

  const openCreateModal = () => {
    if (!canManage) {
      onShowToast("Restricted to the store team.")
      return
    }
    setFormError("")
    setForm({
      editId: null,
      code: "ORD-" + Math.floor(1000 + Math.random() * 8999),
      date: new Date().toISOString().slice(0, 10),
      customer: "",
      product: "",
      qty: "1",
      total: "",
      status: "Pending",
      carrier: "",
      trackingNumber: "",
    })
    setModalOpen(true)
  }

  const openEditModal = (row: OrderRowView) => {
    if (!canManage) {
      onShowToast("Restricted to the store team.")
      return
    }
    setFormError("")
    setForm({
      editId: row.order.id,
      code: row.shortId,
      date: row.date,
      customer: row.customerName,
      product: row.primaryProductName === "—" ? "" : row.primaryProductName,
      qty: String(row.qty),
      total: row.total.toFixed(2),
      status: row.order.status,
      carrier: row.order.carrier ?? "",
      trackingNumber: row.order.tracking_number ?? "",
    })
    setModalOpen(true)
  }

  const handleProductChange = (nextProduct: string) => {
    setForm((prev) => {
      const matched = products.find(
        (p) => p.name.trim().toLowerCase() === nextProduct.trim().toLowerCase()
      )
      if (!prev.editId && matched) {
        const qtyNum = Math.max(1, Number(prev.qty) || 1)
        return {
          ...prev,
          product: nextProduct,
          total: (matched.price * qtyNum).toFixed(2),
        }
      }
      return { ...prev, product: nextProduct }
    })
  }

  const handleQtyChange = (nextQty: string) => {
    setForm((prev) => {
      const matched = products.find(
        (p) => p.name.trim().toLowerCase() === prev.product.trim().toLowerCase()
      )
      if (!prev.editId && matched) {
        const qtyNum = Math.max(1, Number(nextQty) || 1)
        return {
          ...prev,
          qty: nextQty,
          total: (matched.price * qtyNum).toFixed(2),
        }
      }
      return { ...prev, qty: nextQty }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError("")

    const customerName = form.customer.trim()
    const productName = form.product.trim()
    const qty = Number(form.qty)
    const total = Number(form.total)

    if (
      !customerName ||
      !productName ||
      !Number.isFinite(qty) ||
      qty < 1 ||
      !Number.isFinite(total) ||
      total < 0
    ) {
      setFormError(
        "Please complete all order fields with valid quantity and total."
      )
      return
    }

    const matchedBuyer = buyerOptions.find(
      (b) => b.name.trim().toLowerCase() === customerName.toLowerCase()
    )
    const matchedProduct = products.find(
      (p) => p.name.trim().toLowerCase() === productName.toLowerCase()
    )

    const payload: SellerOrderInput = {
      userId: matchedBuyer?.userId,
      customerName,
      productName,
      productId: matchedProduct?.id,
      qty: Math.floor(qty),
      total,
      status: form.status,
      date: form.date,
      carrier: form.carrier.trim() || undefined,
      trackingNumber: form.trackingNumber.trim() || undefined,
    }

    setSaving(true)
    const ok = form.editId
      ? await onUpdateOrder(form.editId, payload)
      : await onCreateOrder(payload)
    setSaving(false)

    if (ok) {
      setModalOpen(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const ok = await onDeleteOrder(deleteTarget.order.id)
    setDeleting(false)
    if (ok) {
      if (selectedOrderId === deleteTarget.order.id) {
        setSelectedOrderId(null)
      }
      setDeleteTarget(null)
    }
  }

  const inputClass = `w-full px-3 py-2 text-[13px] border rounded-md focus:border-[#43d182] outline-none ${
    isDarkMode
      ? "bg-[#272a2e] border-gray-700 text-gray-100"
      : "bg-white border-gray-200 text-gray-800"
  }`

  return (
    <div
      id="orders-console"
      className={`rounded-xl p-4 sm:p-6 ${
        isDarkMode ? "bg-[#1e2022]" : "bg-white"
      }`}
    >
      <section aria-label="Orders">
        <CrudSectionHeader
          title="Orders"
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          onAdd={openCreateModal}
          isDarkMode={isDarkMode}
        />

        <div className="w-full overflow-x-auto table-scroll">
          <table className="w-full border-collapse min-w-[860px]">
            <thead>
              <tr className="text-left text-[11px] font-medium text-[#9ca3af] uppercase tracking-wider">
                <th className="py-2 pl-4 pr-3 font-medium w-[21%]">Customer</th>
                <th className="py-2 px-3 font-medium w-[13%]">Order ID</th>
                <th className="py-2 px-3 font-medium w-[20%]">Product</th>
                <th className="py-2 px-3 font-medium w-[7%]">Qty</th>
                <th className="py-2 px-3 font-medium w-[10%]">Total</th>
                <th className="py-2 px-3 font-medium w-[12%]">Status</th>
                <th className="py-2 pl-2 pr-4 font-medium w-[17%] min-w-[140px] text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr className={isDarkMode ? "bg-[#25282c]" : "bg-[#f4f9f6]"}>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-[13px] text-gray-400"
                  >
                    No orders found.
                  </td>
                </tr>
              ) : (
                filtered.map((row, idx) => {
                  const isActive = row.order.id === activeOrderId
                  const rowBg = isActive
                    ? "bg-[#43d182] text-white"
                    : idx % 2 === 0
                      ? isDarkMode
                        ? "bg-[#25282c] text-gray-200 hover:bg-[#2c3035]"
                        : "bg-[#f4f9f6] text-[#4b5563] hover:bg-[#eaf6ef]"
                      : isDarkMode
                        ? "bg-[#1e2022] text-gray-200 hover:bg-[#25282c]"
                        : "bg-white text-[#4b5563] hover:bg-[#f4f9f6]"

                  return (
                    <tr
                      key={row.order.id}
                      onClick={() => setSelectedOrderId(row.order.id)}
                      onDoubleClick={() => setViewOrder(row)}
                      className={`${rowBg} transition-colors duration-150 cursor-pointer text-[13px]`}
                    >
                      <td className="py-2.5 pl-4 pr-3">
                        <div className="flex items-center gap-3.5">
                          <CrudAvatar
                            src={row.customerAvatar}
                            name={row.customerName}
                          />
                          <span className="truncate">{row.customerName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.shortId}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.productLabel}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.qty}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        ${row.total.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.order.status}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right">
                        <div className="flex items-center justify-end">
                          <CrudEditButton
                            ariaLabel={`Edit order ${row.shortId}`}
                            onClick={() => openEditModal(row)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Order Create / Edit Modal */}
      <CrudModalShell
        open={modalOpen}
        title={form.editId ? "Edit Order" : "Add Order"}
        maxWidth="max-w-md"
        isDarkMode={isDarkMode}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
          {formError && (
            <div className="text-[12px] text-red-600 border border-red-200 bg-white px-3 py-2 rounded-md">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">
                Order ID
              </label>
              <input
                type="text"
                value={form.code}
                readOnly
                className={`${inputClass} opacity-75`}
              />
            </div>
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">
                Date
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, date: e.target.value }))
                }
                required
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] text-gray-500 mb-1">
              Customer
            </label>
            <input
              list="sellerOrderCustomerOptions"
              type="text"
              value={form.customer}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, customer: e.target.value }))
              }
              required
              autoFocus
              className={inputClass}
            />
            <datalist id="sellerOrderCustomerOptions">
              {buyerOptions.map((b) => (
                <option key={b.userId} value={b.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-[12px] text-gray-500 mb-1">
              Product
            </label>
            <input
              list="sellerOrderProductOptions"
              type="text"
              value={form.product}
              onChange={(e) => handleProductChange(e.target.value)}
              required
              className={inputClass}
            />
            <datalist id="sellerOrderProductOptions">
              {products.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">
                Qty
              </label>
              <input
                type="number"
                min={1}
                value={form.qty}
                onChange={(e) => handleQtyChange(e.target.value)}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">
                Total ($)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.total}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, total: e.target.value }))
                }
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value }))
                }
                className={inputClass}
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(form.status === "Shipped" ||
            form.carrier.length > 0 ||
            form.trackingNumber.length > 0) && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] text-gray-500 mb-1">
                  Carrier
                </label>
                <input
                  type="text"
                  value={form.carrier}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, carrier: e.target.value }))
                  }
                  placeholder="e.g. FedEx"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[12px] text-gray-500 mb-1">
                  Tracking Number
                </label>
                <input
                  type="text"
                  value={form.trackingNumber}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      trackingNumber: e.target.value,
                    }))
                  }
                  placeholder="Tracking code"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            {form.editId ? (
              <button
                type="button"
                onClick={() => {
                  const target = rows.find((r) => r.order.id === form.editId)
                  setModalOpen(false)
                  if (target) setDeleteTarget(target)
                }}
                className="px-3.5 py-2 text-[13px] font-medium text-red-500 hover:text-red-600 rounded-md transition cursor-pointer"
              >
                Delete
              </button>
            ) : (
              <span />
            )}
            <div className="flex justify-end gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className={`px-4 py-2 text-[13px] rounded-md transition cursor-pointer ${
                  isDarkMode
                    ? "text-gray-200 bg-[#272a2e] hover:bg-[#32363b]"
                    : "text-gray-600 bg-gray-100 hover:bg-gray-200"
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-[13px] font-medium text-white bg-[#43d182] hover:bg-[#38be73] rounded-md transition cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </form>
      </CrudModalShell>

      {/* View Details Modal (double-click row) */}
      <CrudViewModal
        open={Boolean(viewOrder)}
        title="Order Details"
        isDarkMode={isDarkMode}
        rows={
          viewOrder
            ? [
                { label: "Order ID", value: viewOrder.shortId, bold: true },
                { label: "Customer", value: viewOrder.customerName },
                { label: "Product", value: viewOrder.productLabel },
                { label: "Qty", value: String(viewOrder.qty) },
                { label: "Total", value: `$${viewOrder.total.toFixed(2)}` },
                { label: "Status", value: viewOrder.order.status },
                { label: "Date", value: viewOrder.date || "—" },
                ...(viewOrder.order.carrier
                  ? [{ label: "Carrier", value: viewOrder.order.carrier }]
                  : []),
                ...(viewOrder.order.tracking_number
                  ? [
                      {
                        label: "Tracking",
                        value: viewOrder.order.tracking_number,
                      },
                    ]
                  : []),
              ]
            : []
        }
        onEdit={() => {
          const target = viewOrder
          setViewOrder(null)
          if (target) openEditModal(target)
        }}
        onClose={() => setViewOrder(null)}
      />

      {/* Delete Confirmation Modal */}
      <CrudDeleteModal
        open={Boolean(deleteTarget)}
        message={
          deleteTarget
            ? `Are you sure you want to delete order "${deleteTarget.shortId}" for ${deleteTarget.customerName}?`
            : ""
        }
        busy={deleting}
        isDarkMode={isDarkMode}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
