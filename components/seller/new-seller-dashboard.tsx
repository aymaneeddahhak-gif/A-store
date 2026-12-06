"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { DashboardSkeleton } from "@/components/loading-skeletons"
import { useCatalog } from "@/contexts/providers/catalog-context"
import { useAuth } from "@/contexts/providers/auth-context"
import { useToast } from "@/contexts/toast-context"
import { useThemeContext } from "@/contexts/providers/theme-context"
import {
  fetchAllOrdersAction,
  createSellerOrderAction,
  updateSellerOrderAction,
  deleteSellerOrderAction,
  type SellerOrderInput,
} from "@/lib/actions/orders"
import {
  listSellerProductsAction,
  toggleFeaturedAction,
} from "@/lib/actions/products"
import { isAdminEmail } from "@/lib/admin"
import { isSellerEmail } from "@/lib/seller"
import { supabase as browserSupabase } from "@/lib/supabase"
import type { Order, Product } from "@/lib/types"
import { SellerRestrictedGate } from "@/components/seller/restricted-gate"
import { useSellerNav } from "@/contexts/providers/seller-nav-context"
import { useNotifications } from "@/contexts/providers/notifications-context"
import { STATUS_CONFIGS, type OrderStatus } from "@/components/orders/order-notification-card"
import { Header } from "./new-design/Header"
import {
  CustomersView,
  SettingsView,
  NewsletterView,
  type ShowcaseProduct,
} from "./new-design/LiveViews"

const OverviewView = dynamic(
  () => import("./new-design/OverviewView").then((m) => m.OverviewView),
  { ssr: false }
)
const ProductsListView = dynamic(
  () => import("./new-design/ProductsListView").then((m) => m.ProductsListView),
  { ssr: false }
)
const AddProductView = dynamic(
  () => import("./new-design/AddProductView").then((m) => m.AddProductView),
  { ssr: false }
)
const OffersDiscountView = dynamic(
  () => import("./new-design/OffersDiscountView").then((m) => m.OffersDiscountView),
  { ssr: false }
)
const OrdersView = dynamic(
  () => import("./new-design/OrdersView").then((m) => m.OrdersView),
  { ssr: false }
)

function shortOrderId(id: string) {
  const parts = id.split("_")
  const raw = parts.length > 1 ? parts[parts.length - 1] : id
  return raw.slice(0, 8).toUpperCase()
}
import {
  listSubscribersAction,
  getStoreSettingsAction,
  saveStoreSettingsAction,
  listCustomerProfilesAction,
  createCustomerProfileAction,
  updateCustomerProfileAction,
  deleteCustomerProfileAction,
  type Subscriber,
  type StoreSettings,
  type CustomerProfile,
  type CustomerProfileInput,
} from "@/lib/actions/seller-dashboard"
import type { LiveCustomer } from "./new-design/LiveViews"
import {
  toProductItem,
  toProductPayload,
  buildOverviewProps,
  buildCustomerRows,
  lastMonths,
} from "./new-design/mapping"
import type { ProductItem } from "./new-design/types"

/**
 * Seller dashboard — pure Supabase-backed CRUD for products, stock, offers,
 * and orders for both Seller and Admin accounts.
 */
export function NewSellerDashboard() {
  const {
    addProduct,
    updateProduct,
    deleteProduct,
    categories,
    createCategory,
    patchProductLocal,
    refreshProducts,
  } = useCatalog()
  const { user, authLoading } = useAuth()
  const { showToast } = useToast()
  const { isDarkMode } = useThemeContext()
  const isAdmin = isAdminEmail(user?.email)
  const canManageOrders = isSellerEmail(user?.email)

  const { sellerTab: activeTab, setSellerTab: setActiveTab, navSeq } = useSellerNav()
  const { pushNotification } = useNotifications()
  const [monthKey, setMonthKey] = useState<string | null>(null)
  const [allOrders, setAllOrders] = useState<Order[]>([])
  const [sellerProducts, setSellerProducts] = useState<Product[]>([])
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    store_name: "A-store",
    currency: "USD",
    notification_email: "",
  })
  const [customerProfiles, setCustomerProfiles] = useState<CustomerProfile[] | null>(null)
  const [initialLoading, setInitialLoading] = useState(true)
  const [demoUsers, setDemoUsers] = useState<LiveCustomer[]>([])
  const [demoUserOverrides, setDemoUserOverrides] = useState<Record<string, Partial<LiveCustomer>>>({})
  const [deletedDemoUserIds, setDeletedDemoUserIds] = useState<Set<string>>(new Set())
  const [editingProductId, setEditingProductId] = useState<string | null>(null)
  const [isCreatingProduct, setIsCreatingProduct] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const showToastMsg = useCallback((msg: string) => {
    setToastMessage(msg)
    window.setTimeout(() => setToastMessage(null), 3000)
  }, [])

  const reloadSellerProducts = useCallback(async () => {
    const res = await listSellerProductsAction()
    if (res.ok) {
      setSellerProducts(res.data)
    } else {
      setSellerProducts([])
      showToastMsg(res.error || "Could not load products from Supabase.")
    }
  }, [showToastMsg])

  useEffect(() => {
    if (!user || !canManageOrders) {
      setAllOrders([])
      setSellerProducts([])
      setInitialLoading(false)
      return
    }
    let active = true
    setInitialLoading(true)

    const syncOrdersAndBuyers = async () => {
      const [ordersRes, profilesRes] = await Promise.all([
        fetchAllOrdersAction(),
        isAdminEmail(user?.email)
          ? listCustomerProfilesAction()
          : Promise.resolve(null),
      ])
      if (!active) return
      if (ordersRes.ok) setAllOrders(ordersRes.data)
      if (profilesRes && profilesRes.ok) setCustomerProfiles(profilesRes.data)
    }

    void Promise.all([
      syncOrdersAndBuyers(),
      listSellerProductsAction().then((res) => {
        if (!active) return
        if (res.ok) setSellerProducts(res.data)
        else setSellerProducts([])
      }),
      listSubscribersAction().then((res) => {
        if (active && res.ok) setSubscribers(res.data)
      }),
      getStoreSettingsAction().then((res) => {
        if (active && res.ok) setStoreSettings(res.data)
      }),
    ]).finally(() => {
      if (active) setInitialLoading(false)
    })

    const onFocusOrVisible = () => {
      if (!document.hidden) void syncOrdersAndBuyers()
    }
    window.addEventListener("focus", onFocusOrVisible)
    document.addEventListener("visibilitychange", onFocusOrVisible)

    const ordersChannel = browserSupabase
      .channel("seller-orders-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => void syncOrdersAndBuyers()
      )
      .subscribe()

    return () => {
      active = false
      window.removeEventListener("focus", onFocusOrVisible)
      document.removeEventListener("visibilitychange", onFocusOrVisible)
      void browserSupabase.removeChannel(ordersChannel)
    }
  }, [user, canManageOrders])

  const handleToggleFeatured = useCallback(
    async (productId: string, featured: boolean) => {
      const id = Number(productId)
      const res = await toggleFeaturedAction(id, featured)
      if (!res.ok) {
        showToastMsg(res.error || "Could not update the homepage showcase.")
        return
      }
      setSellerProducts((prev) =>
        prev ? prev.map((p) => (p.id === id ? { ...p, featured } : p)) : prev
      )
      patchProductLocal(id, { featured })
      void refreshProducts()
      showToastMsg(
        featured
          ? "Pinned to the homepage showcase."
          : "Removed from the homepage showcase."
      )
    },
    [patchProductLocal, refreshProducts, showToastMsg]
  )

  const handleCreateOrder = useCallback(
    async (input: SellerOrderInput) => {
      const res = await createSellerOrderAction(input)
      if (res.ok) {
        setAllOrders((prev) => [res.data, ...prev])
        showToast("Order added.", "success")
        return true
      }
      showToast(res.error || "Could not create the order.", "error")
      return false
    },
    [showToast]
  )

  const handleUpdateOrder = useCallback(
    async (orderId: string, input: SellerOrderInput) => {
      const prevOrder = allOrders.find((o) => o.id === orderId)
      const res = await updateSellerOrderAction(orderId, input)
      if (res.ok) {
        setAllOrders((prev) =>
          prev.map((o) => (o.id === orderId ? res.data : o))
        )
        if (prevOrder && prevOrder.status !== res.data.status) {
          const cfg = STATUS_CONFIGS[res.data.status as OrderStatus]
          pushNotification({
            type: "order",
            title: cfg?.messageText ?? `Order ${res.data.status}`,
            message: cfg
              ? `${shortOrderId(orderId)} — ${cfg.subText}`
              : `Order ${shortOrderId(orderId)} is now ${res.data.status}.`,
          })
        }
        showToast("Order updated.", "success")
        return true
      }
      showToast(res.error || "Could not update the order.", "error")
      return false
    },
    [allOrders, pushNotification, showToast]
  )

  const handleDeleteOrder = useCallback(
    async (orderId: string) => {
      const res = await deleteSellerOrderAction(orderId)
      if (res.ok) {
        setAllOrders((prev) => prev.filter((o) => o.id !== orderId))
        showToast("Order deleted.", "success")
        return true
      }
      showToast(res.error || "Could not delete the order.", "error")
      return false
    },
    [showToast]
  )

  const handleCreateUser = useCallback(
    async (input: CustomerProfileInput) => {
      if (isAdmin && customerProfiles !== null) {
        const res = await createCustomerProfileAction(input)
        if (res.ok) {
          setCustomerProfiles((prev) => [res.data, ...(prev ?? [])])
          showToast("User added.", "success")
          return true
        }
        showToast(res.error || "Could not create user.", "error")
        return false
      }
      const newId = "u_" + Date.now()
      const created: LiveCustomer = {
        userId: newId,
        name: input.name,
        code: input.code || "SC" + Math.floor(100000 + Math.random() * 899999),
        tier: input.tier || "Standard",
        age: input.age ?? null,
        gender: input.gender || "Male",
        email: input.email,
        avatar: input.avatar,
        orders: 0,
        total: "$0.00",
        lastOrder: "",
      }
      setDemoUsers((prev) => [created, ...prev])
      showToast("User added.", "success")
      return true
    },
    [isAdmin, customerProfiles, showToast]
  )

  const handleUpdateUser = useCallback(
    async (userId: string, input: CustomerProfileInput) => {
      if (isAdmin && customerProfiles !== null && customerProfiles.some((p) => p.id === userId)) {
        const res = await updateCustomerProfileAction(userId, input)
        if (res.ok) {
          setCustomerProfiles((prev) =>
            (prev ?? []).map((p) => (p.id === userId ? res.data : p))
          )
          showToast("User updated.", "success")
          return true
        }
        showToast(res.error || "Could not update user.", "error")
        return false
      }
      setDemoUsers((prev) =>
        prev.map((u) =>
          u.userId === userId
            ? {
                ...u,
                name: input.name,
                code: input.code || u.code,
                tier: input.tier || u.tier,
                age: input.age ?? null,
                gender: input.gender || u.gender,
                email: input.email,
                avatar: input.avatar,
              }
            : u
        )
      )
      setDemoUserOverrides((prev) => ({
        ...prev,
        [userId]: {
          name: input.name,
          code: input.code,
          tier: input.tier,
          age: input.age ?? null,
          gender: input.gender,
          email: input.email,
          avatar: input.avatar,
        },
      }))
      showToast("User updated.", "success")
      return true
    },
    [isAdmin, customerProfiles, showToast]
  )

  const handleDeleteUser = useCallback(
    async (userId: string) => {
      if (isAdmin && customerProfiles !== null && customerProfiles.some((p) => p.id === userId)) {
        const res = await deleteCustomerProfileAction(userId)
        if (res.ok) {
          setCustomerProfiles((prev) => (prev ?? []).filter((p) => p.id !== userId))
          showToast("User deleted.", "success")
          return true
        }
        showToast(res.error || "Could not delete user.", "error")
        return false
      }
      setDemoUsers((prev) => prev.filter((u) => u.userId !== userId))
      setDeletedDemoUserIds((prev) => new Set(prev).add(userId))
      showToast("User deleted.", "success")
      return true
    },
    [isAdmin, customerProfiles, showToast]
  )

  const items: ProductItem[] = useMemo(
    () => (sellerProducts ?? []).map(toProductItem),
    [sellerProducts]
  )

  const showcaseItems: ShowcaseProduct[] = useMemo(
    () =>
      (sellerProducts ?? [])
        .filter((p) => p.user_id == null)
        .map((p) => ({
          id: String(p.id),
          name: p.name,
          category: p.category,
          image: p.image,
          featured: !!p.featured,
        }))
        .sort((a, b) => Number(b.featured) - Number(a.featured)),
    [sellerProducts]
  )
  const editingItem = items.find((p) => p.id === editingProductId) ?? null
  const monthOpts = useMemo(() => lastMonths(allOrders), [allOrders])
  const visibleOrders = useMemo(
    () =>
      monthKey
        ? allOrders.filter((o) => String(o.created_at).slice(0, 7) === monthKey)
        : allOrders,
    [allOrders, monthKey]
  )
  const monthLabel =
    monthKey ? monthOpts.find((m) => m.key === monthKey)?.label ?? "All time" : "All time"
  const overview = useMemo(
    () => buildOverviewProps(visibleOrders, sellerProducts ?? []),
    [visibleOrders, sellerProducts]
  )
  const buyerDirectory = useMemo(() => {
    const map: Record<string, { name: string; email: string; avatar?: string }> = {}
    for (const profile of customerProfiles ?? []) {
      map[profile.id] = {
        name: profile.name,
        email: profile.email,
        avatar: profile.avatar,
      }
    }
    for (const u of demoUsers) {
      map[u.userId] = { name: u.name, email: u.email, avatar: u.avatar }
    }
    return map
  }, [customerProfiles, demoUsers])

  const customerRows: LiveCustomer[] = useMemo(() => {
    const orderDerived = buildCustomerRows(visibleOrders)
    const statsByUid = new Map(orderDerived.map((r) => [r.userId, r]))
    const mapTier = (raw: string) =>
      raw === "Platinum VIP"
        ? "VIP"
        : raw === "Gold Member"
          ? "Gold"
          : raw === "Silver Member"
            ? "Silver"
            : raw

    const result: LiveCustomer[] = []
    const seen = new Set<string>()

    if (customerProfiles?.length) {
      for (const profile of customerProfiles) {
        seen.add(profile.id)
        const stats = statsByUid.get(profile.id)
        result.push({
          userId: profile.id,
          name: profile.name,
          code: profile.code || `SC${profile.id.slice(-6).toUpperCase()}`,
          tier: profile.tier || mapTier(stats?.tier ?? "Standard"),
          age: profile.age ?? null,
          gender: profile.gender,
          email: profile.email,
          avatar: profile.avatar,
          orders: stats?.orders ?? 0,
          total: stats?.total ?? "$0.00",
          lastOrder: stats?.lastOrder ?? "",
        })
      }
    }

    for (const u of demoUsers) {
      if (!seen.has(u.userId) && !deletedDemoUserIds.has(u.userId)) {
        seen.add(u.userId)
        result.push(u)
      }
    }

    for (const row of orderDerived) {
      if (seen.has(row.userId) || deletedDemoUserIds.has(row.userId)) continue
      const override = demoUserOverrides[row.userId]
      result.push({
        userId: row.userId,
        name: override?.name ?? row.name,
        code: override?.code ?? `SC${row.userId.slice(-6).toUpperCase()}`,
        tier: override?.tier ?? mapTier(row.tier),
        age: override?.age ?? null,
        gender: override?.gender,
        email: override?.email ?? row.email,
        avatar: override?.avatar,
        orders: row.orders,
        total: row.total,
        lastOrder: row.lastOrder,
      })
    }

    return result
  }, [visibleOrders, customerProfiles, demoUsers, demoUserOverrides, deletedDemoUserIds])

  const handleOpenAddProduct = useCallback(() => {
    setEditingProductId(null)
    setIsCreatingProduct(true)
  }, [])

  const handleEditProduct = useCallback((prod: ProductItem) => {
    setEditingProductId(prod.id)
    setIsCreatingProduct(true)
  }, [])

  const handleDeleteProduct = useCallback(
    async (productId: string) => {
      const ok = await deleteProduct(Number(productId))
      if (ok) {
        setSellerProducts((prev) => (prev ?? []).filter((p) => p.id !== Number(productId)))
      }
    },
    [deleteProduct]
  )

  const handleUpdateStock = useCallback(
    async (productId: string, newStock: string) => {
      const stock = Math.max(0, Math.floor(Number(newStock) || 0))
      const ok = await updateProduct(Number(productId), { stock })
      if (ok) {
        setSellerProducts((prev) =>
          (prev ?? []).map((p) => (p.id === Number(productId) ? { ...p, stock } : p))
        )
      }
    },
    [updateProduct]
  )

  const handleSaved = useCallback(
    async (payload: ReturnType<typeof toProductPayload>, editingId: string | null) => {
      if (editingId) {
        const ok = await updateProduct(Number(editingId), payload)
        if (ok) {
          await reloadSellerProducts()
          setEditingProductId(null)
          setIsCreatingProduct(false)
          showToastMsg(`Product "${payload.name}" updated successfully.`)
          return true
        }
        showToastMsg("Could not update the product — please try again.")
        return false
      }
      const created = await addProduct(payload)
      if (created) {
        await reloadSellerProducts()
        setIsCreatingProduct(false)
        showToastMsg(`Product "${created.name}" added successfully.`)
        return true
      }
      showToastMsg("Could not save the product — please try again.")
      return false
    },
    [addProduct, updateProduct, reloadSellerProducts, showToastMsg]
  )

  const closeForm = useCallback(() => {
    setIsCreatingProduct(false)
    setEditingProductId(null)
  }, [])

  useEffect(() => {
    if (navSeq > 0) closeForm()
  }, [navSeq, closeForm])

  if (!authLoading && (!user || !canManageOrders)) {
    return <SellerRestrictedGate isSignedInNonSeller={Boolean(user && !canManageOrders)} />
  }
  if (!user || initialLoading) return <DashboardSkeleton />

  const getPageTitle = () => {
    switch (activeTab) {
      case "Dashboard":
      case "Overview":
        return "Overview"
      case "Products":
      case "Product":
        return isCreatingProduct ? (editingProductId ? "Edit Product" : "Add Product") : "Products"
      case "Offers":
        return "Offers"
      case "Orders":
        return "Orders"
      case "Customer":
        return "Customers"
      case "Newsletter":
        return "Newsletter"
      case "Settings":
        return "Settings"
      default:
        return activeTab
    }
  }

  const renderViewContent = () => {
    switch (activeTab) {
      case "Dashboard":
      case "Overview":
        return (
          <OverviewView
            isDarkMode={isDarkMode}
            kpis={overview.kpis}
            weeklyData={overview.weeklyData}
            monthlyData={overview.monthlyData}
            topProducts={overview.topProducts}
            recentOrders={overview.recentOrders}
            categoryShare={overview.categoryShare}
            categoryTotal={overview.categoryTotal}
            avgRevenueLabel={overview.avgRevenueLabel}
            growthLabel={overview.growthLabel}
            onNavigateToAddProduct={() => {
              setActiveTab("Products", false)
              handleOpenAddProduct()
            }}
            onExportReport={() => showToastMsg("Sales overview report exported successfully")}
          />
        )

      case "Orders":
        return (
          <OrdersView
            isDarkMode={isDarkMode}
            orders={visibleOrders}
            buyers={buyerDirectory}
            products={sellerProducts ?? []}
            canManage={canManageOrders}
            onCreateOrder={handleCreateOrder}
            onUpdateOrder={handleUpdateOrder}
            onDeleteOrder={handleDeleteOrder}
            onShowToast={showToastMsg}
          />
        )

      case "Offers":
        return (
          <OffersDiscountView
            isDarkMode={isDarkMode}
            products={sellerProducts ?? []}
            isAdmin={isAdmin}
            onApplied={async () => {
              await Promise.all([reloadSellerProducts(), refreshProducts()])
            }}
          />
        )

      case "Customer":
        return (
          <CustomersView
            isDarkMode={isDarkMode}
            customers={customerRows}
            onCreateUser={handleCreateUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
          />
        )

      case "Newsletter":
        return (
          <NewsletterView
            isDarkMode={isDarkMode}
            subscribers={subscribers}
            onShowToast={showToastMsg}
          />
        )

      case "Settings":
        return (
          <SettingsView
            isDarkMode={isDarkMode}
            storeName={storeSettings.store_name}
            currency={storeSettings.currency}
            notificationEmail={storeSettings.notification_email || user.email || ""}
            canSave={isAdmin}
            showcase={showcaseItems}
            canManageShowcase={isAdmin}
            onToggleShowcase={(id, featured) => void handleToggleFeatured(id, featured)}
            onSave={(s) => {
              void saveStoreSettingsAction(s).then((res) => {
                if (res.ok) {
                  setStoreSettings((prev) => ({ ...prev, ...s }))
                  showToastMsg("Store settings saved successfully.")
                } else {
                  showToastMsg(res.error)
                }
              })
            }}
          />
        )

      case "Products":
      case "Product":
      default:
        if (!isCreatingProduct) {
          return (
            <ProductsListView
              isDarkMode={isDarkMode}
              products={items}
              initialView={activeTab === "Inventory" ? "inventory" : "catalog"}
              onOpenAddProduct={handleOpenAddProduct}
              onEditProduct={handleEditProduct}
              onDeleteProduct={(id) => void handleDeleteProduct(id)}
              onUpdateStock={(id, stock) => void handleUpdateStock(id, stock)}
              onToggleFeatured={(id, featured) => void handleToggleFeatured(id, featured)}
              canFeature={isAdmin}
              onShowToast={showToastMsg}
            />
          )
        }

        return (
          <AddProductView
            isDarkMode={isDarkMode}
            initial={editingItem}
            categories={categories.filter((c) => c.id !== "all")}
            onAddCategory={createCategory}
            onBack={closeForm}
            onSaved={handleSaved}
            onToast={showToastMsg}
          />
        )
    }
  }

  return (
    <div className="w-full pt-4 sm:pt-0">
      <div className="w-full">
        <main className="flex-1 flex flex-col min-w-0">
          <Header
            title={getPageTitle()}
            isDarkMode={isDarkMode}
            selectedMonth={monthLabel}
            months={monthOpts}
            onMonthChange={setMonthKey}
          />

          <div className="pb-8">{renderViewContent()}</div>
        </main>
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1e2022] text-white px-5 py-3 rounded-2xl shadow-xl border border-gray-700/60 text-sm font-medium"
        >
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  )
}
