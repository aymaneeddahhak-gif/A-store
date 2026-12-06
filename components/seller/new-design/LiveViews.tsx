"use client"

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { Search, Mail, Trash2, Pin } from 'lucide-react';
import type { CustomerProfileInput } from '@/lib/actions/seller-dashboard';
import {
  CrudAvatar,
  CrudDeleteModal,
  CrudEditButton,
  CrudModalShell,
  CrudSectionHeader,
  CrudViewModal,
} from './CrudPrimitives';

export interface LiveCustomer {
  /** Stable identity for React keys — the customer user id. */
  userId: string;
  name: string;
  code: string;
  tier: string;
  age?: number | null;
  gender?: string;
  email: string;
  avatar?: string;
  orders: number;
  total: string;
  /** Most recent order date, pre-formatted for display. */
  lastOrder: string;
}

export interface LiveSubscriber {
  email: string;
  source: string;
  created_at: string;
}

/** One store product the admin can pin to the homepage showcase. */
export interface ShowcaseProduct {
  id: string;
  name: string;
  category: string;
  image: string;
  featured: boolean;
}

interface UserFormState {
  editId: string | null;
  name: string;
  code: string;
  tier: string;
  age: string;
  gender: string;
  email: string;
  avatar: string;
}

const EMPTY_USER_FORM: UserFormState = {
  editId: null,
  name: '',
  code: '',
  tier: 'Standard',
  age: '',
  gender: 'Male',
  email: '',
  avatar: '',
};

const USER_TIERS = ['Gold', 'Silver', 'Bronze', 'VIP', 'Standard'] as const;
const USER_GENDERS = ['Male', 'Female', 'Other'] as const;

// 1. USERS / CUSTOMERS VIEW — 1-to-1 match to user_order_management_crud.html
export const CustomersView: React.FC<{
  isDarkMode?: boolean;
  customers: LiveCustomer[];
  onCreateUser: (input: CustomerProfileInput) => Promise<boolean>;
  onUpdateUser: (userId: string, input: CustomerProfileInput) => Promise<boolean>;
  onDeleteUser: (userId: string) => Promise<boolean>;
}> = ({
  isDarkMode = false,
  customers,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}) => {
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<UserFormState>(EMPTY_USER_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [viewUser, setViewUser] = useState<LiveCustomer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LiveCustomer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeUserId =
    selectedUserId && customers.some((u) => u.userId === selectedUserId)
      ? selectedUserId
      : customers[0]?.userId ?? null;

  const filteredCustomers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q) ||
        u.tier.toLowerCase().includes(q) ||
        String(u.age ?? '').includes(q) ||
        (u.gender ?? '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [customers, userSearch]);

  const openCreateModal = () => {
    setFormError('');
    setForm({
      editId: null,
      name: '',
      code: 'SC' + Math.floor(100000 + Math.random() * 899999),
      tier: 'Standard',
      age: '',
      gender: 'Male',
      email: '',
      avatar: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (u: LiveCustomer) => {
    setFormError('');
    setForm({
      editId: u.userId,
      name: u.name,
      code: u.code,
      tier: USER_TIERS.includes(u.tier as (typeof USER_TIERS)[number]) ? u.tier : 'Standard',
      age: u.age != null ? String(u.age) : '',
      gender: USER_GENDERS.includes((u.gender ?? '') as (typeof USER_GENDERS)[number])
        ? (u.gender as string)
        : 'Male',
      email: u.email,
      avatar: u.avatar ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const name = form.name.trim();
    const code = form.code.trim();
    const email = form.email.trim();
    const ageRaw = form.age.trim();
    const ageNum = ageRaw === '' ? null : Number(ageRaw);

    if (
      !name ||
      !code ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (ageNum !== null && (!Number.isFinite(ageNum) || ageNum < 13 || ageNum > 120))
    ) {
      setFormError(
        'Please fill in all required fields with a valid age (13-120) and email.'
      );
      return;
    }

    const payload: CustomerProfileInput = {
      name,
      code,
      tier: form.tier,
      age: ageNum,
      gender: form.gender,
      email,
      avatar: form.avatar.trim() || undefined,
    };

    setSaving(true);
    const ok = form.editId
      ? await onUpdateUser(form.editId, payload)
      : await onCreateUser(payload);
    setSaving(false);

    if (ok) {
      setModalOpen(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const ok = await onDeleteUser(deleteTarget.userId);
    setDeleting(false);
    if (ok) {
      if (selectedUserId === deleteTarget.userId) {
        setSelectedUserId(null);
      }
      setDeleteTarget(null);
    }
  };

  const inputClass = `w-full px-3 py-2 text-[13px] border rounded-md focus:border-[#43d182] outline-none ${
    isDarkMode
      ? 'bg-[#272a2e] border-gray-700 text-gray-100'
      : 'bg-white border-gray-200 text-gray-800'
  }`;

  return (
    <div
      id="users-console"
      className={`rounded-xl p-4 sm:p-6 ${
        isDarkMode ? 'bg-[#1e2022]' : 'bg-white'
      }`}
    >
      <section aria-label="Users">
        <CrudSectionHeader
          title="Users"
          searchValue={userSearch}
          onSearchChange={setUserSearch}
          onAdd={openCreateModal}
          isDarkMode={isDarkMode}
        />

        <div className="w-full overflow-x-auto table-scroll">
          <table className="w-full border-collapse min-w-[860px]">
            <thead>
              <tr className="text-left text-[11px] font-medium text-[#9ca3af] uppercase tracking-wider">
                <th className="py-2 pl-4 pr-3 font-medium w-[22%]">User</th>
                <th className="py-2 px-3 font-medium w-[13%]">ID</th>
                <th className="py-2 px-3 font-medium w-[12%]">Tier</th>
                <th className="py-2 px-3 font-medium w-[7%]">Age</th>
                <th className="py-2 px-3 font-medium w-[10%]">Gender</th>
                <th className="py-2 px-3 font-medium w-[19%]">Email</th>
                <th className="py-2 pl-2 pr-4 font-medium w-[17%] min-w-[140px] text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.length === 0 ? (
                <tr className={isDarkMode ? 'bg-[#25282c]' : 'bg-[#f4f9f6]'}>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-[13px] text-gray-400"
                  >
                    No users found.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((u, idx) => {
                  const isActive = u.userId === activeUserId;
                  const rowBg = isActive
                    ? 'bg-[#43d182] text-white'
                    : idx % 2 === 0
                      ? isDarkMode
                        ? 'bg-[#25282c] text-gray-200 hover:bg-[#2c3035]'
                        : 'bg-[#f4f9f6] text-[#4b5563] hover:bg-[#eaf6ef]'
                      : isDarkMode
                        ? 'bg-[#1e2022] text-gray-200 hover:bg-[#25282c]'
                        : 'bg-white text-[#4b5563] hover:bg-[#f4f9f6]';

                  return (
                    <tr
                      key={u.userId}
                      onClick={() => setSelectedUserId(u.userId)}
                      onDoubleClick={() => setViewUser(u)}
                      className={`${rowBg} transition-colors duration-150 cursor-pointer text-[13px]`}
                    >
                      <td className="py-2.5 pl-4 pr-3">
                        <div className="flex items-center gap-3.5">
                          <CrudAvatar src={u.avatar} name={u.name} />
                          <span className="truncate">{u.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{u.code}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{u.tier}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {u.age != null ? u.age : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {u.gender || '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{u.email}</td>
                      <td className="py-2.5 pl-2 pr-4 text-right">
                        <div className="flex items-center justify-end">
                          <CrudEditButton
                            ariaLabel={`Edit user ${u.name}`}
                            onClick={() => openEditModal(u)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* User Create / Edit Modal */}
      <CrudModalShell
        open={modalOpen}
        title={form.editId ? 'Edit User' : 'Add User'}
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

          <div>
            <label className="block text-[12px] text-gray-500 mb-1">Full Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, name: e.target.value }))
              }
              required
              autoFocus
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">User ID</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, code: e.target.value }))
                }
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">Tier</label>
              <select
                value={form.tier}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, tier: e.target.value }))
                }
                className={inputClass}
              >
                {USER_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">Age</label>
              <input
                type="number"
                min={13}
                max={120}
                value={form.age}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, age: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[12px] text-gray-500 mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, gender: e.target.value }))
                }
                className={inputClass}
              >
                {USER_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[12px] text-gray-500 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, email: e.target.value }))
              }
              required
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[12px] text-gray-500 mb-1">
              Avatar URL (optional)
            </label>
            <input
              type="url"
              placeholder="https://..."
              value={form.avatar}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, avatar: e.target.value }))
              }
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {form.editId ? (
              <button
                type="button"
                onClick={() => {
                  const target = customers.find((u) => u.userId === form.editId);
                  setModalOpen(false);
                  if (target) setDeleteTarget(target);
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
                    ? 'text-gray-200 bg-[#272a2e] hover:bg-[#32363b]'
                    : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-[13px] font-medium text-white bg-[#43d182] hover:bg-[#38be73] rounded-md transition cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </CrudModalShell>

      {/* View Details Modal */}
      <CrudViewModal
        open={Boolean(viewUser)}
        title="User Details"
        isDarkMode={isDarkMode}
        rows={
          viewUser
            ? [
                { label: 'Name', value: viewUser.name, bold: true },
                { label: 'User ID', value: viewUser.code },
                { label: 'Tier', value: viewUser.tier },
                {
                  label: 'Age',
                  value: viewUser.age != null ? String(viewUser.age) : '—',
                },
                { label: 'Gender', value: viewUser.gender || '—' },
                { label: 'Email', value: viewUser.email },
                ...(viewUser.orders > 0
                  ? [
                      { label: 'Orders', value: String(viewUser.orders) },
                      { label: 'Total Spent', value: viewUser.total },
                    ]
                  : []),
              ]
            : []
        }
        onEdit={() => {
          const target = viewUser;
          setViewUser(null);
          if (target) openEditModal(target);
        }}
        onClose={() => setViewUser(null)}
      />

      {/* Delete Confirmation Modal */}
      <CrudDeleteModal
        open={Boolean(deleteTarget)}
        message={
          deleteTarget
            ? `Are you sure you want to delete user "${deleteTarget.name}" (${deleteTarget.code})?`
            : ''
        }
        busy={deleting}
        isDarkMode={isDarkMode}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// 3. SETTINGS VIEW — same design, values controlled + persisted to store_settings.
export const SettingsView: React.FC<{
  isDarkMode?: boolean;
  storeName: string;
  currency: string;
  notificationEmail: string;
  canSave: boolean;
  onSave: (s: { store_name: string; currency: string; notification_email: string }) => void;
  /** Store products the admin can pin to the homepage showcase. */
  showcase: ShowcaseProduct[];
  canManageShowcase: boolean;
  onToggleShowcase: (productId: string, featured: boolean) => void;
}> = ({
  isDarkMode,
  storeName,
  currency,
  notificationEmail,
  canSave,
  onSave,
  showcase,
  canManageShowcase,
  onToggleShowcase,
}) => {
  const [name, setName] = useState(storeName);
  const [curr, setCurr] = useState(currency);
  const [email, setEmail] = useState(notificationEmail);
  const [showcaseQuery, setShowcaseQuery] = useState('');

  const pinnedCount = showcase.filter((p) => p.featured).length;
  const showcaseResults = showcase.filter((p) => {
    const q = showcaseQuery.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  return (
    <div className={`p-6 rounded-[22px] border ${
      isDarkMode ? 'bg-[#1e2022] border-gray-800' : 'bg-white border-gray-100 shadow-sm'
    }`}>
      <div className="mb-6">
        <h3 className={`text-lg font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
          Store Preferences
        </h3>
        <p className="text-xs text-gray-400 mt-0.5">Manage currency, notifications, and team permissions</p>
      </div>

      <div className="space-y-4 max-w-md">
        <div>
          <label className="block text-xs font-bold text-gray-500 mb-1.5">Store Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
              isDarkMode ? 'bg-[#272a2e] border-gray-700 text-white' : 'bg-gray-50 border-gray-200'
            }`}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-500 mb-1.5">Primary Currency</label>
          <select
            value={curr}
            onChange={(e) => setCurr(e.target.value)}
            className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
              isDarkMode ? 'bg-[#272a2e] border-gray-700 text-white' : 'bg-gray-50 border-gray-200'
            }`}
          >
            <option value="USD">USD ($ - United States Dollar)</option>
            <option value="EUR">EUR (€ - Euro)</option>
            <option value="GBP">GBP (£ - British Pound)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-500 mb-1.5">Notification Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@store.com"
            className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
              isDarkMode ? 'bg-[#272a2e] border-gray-700 text-white' : 'bg-gray-50 border-gray-200'
            }`}
          />
        </div>

        <button
          onClick={() => canSave && onSave({ store_name: name, currency: curr, notification_email: email })}
          className="px-5 py-2.5 rounded-xl bg-[#98e4af] text-gray-950 font-bold text-xs hover:bg-[#88deb3] cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={!canSave}
          title={canSave ? undefined : 'Restricted to the store admin.'}
        >
          Save Changes
        </button>
        {!canSave && (
          <p className="text-[11px] text-gray-400">Only the store admin can save changes.</p>
        )}
      </div>

      {/* Homepage showcase — pinned products own the moving showcase at the top of the store. */}
      <div className={`mt-8 pt-6 border-t ${isDarkMode ? 'border-gray-800' : 'border-gray-100'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className={`text-lg font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
              Homepage Showcase
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Pinned products take the moving showcase at the top of the website; the rest stay in the catalog.
            </p>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#98e4af] text-gray-950">
            {pinnedCount} pinned
          </span>
        </div>

        <div className="relative mb-3 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            value={showcaseQuery}
            onChange={(e) => setShowcaseQuery(e.target.value)}
            placeholder="Search products to pin..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-sm border outline-none ${
              isDarkMode ? 'bg-[#272a2e] border-gray-700 text-white' : 'bg-gray-50 border-gray-200'
            }`}
          />
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {showcaseResults.length === 0 ? (
            <div
              className={`p-6 rounded-2xl text-center text-xs text-gray-400 border border-dashed ${
                isDarkMode ? 'border-gray-700' : 'border-gray-200'
              }`}
            >
              No products match your search.
            </div>
          ) : (
            showcaseResults.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border ${
                  isDarkMode ? 'bg-[#272a2e] border-gray-800' : 'bg-[#F9FAFB] border-gray-100'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                    <Image src={p.image} alt={p.name} width={40} height={40} unoptimized className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isDarkMode ? 'text-white' : 'text-gray-900'
                      }`}
                    >
                      {p.name}
                    </p>
                    <p className="text-[11px] text-gray-400 truncate">{p.category}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => canManageShowcase && onToggleShowcase(p.id, !p.featured)}
                  disabled={!canManageShowcase}
                  className={`shrink-0 h-8 px-3.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                    p.featured
                      ? 'bg-[#98e4af] text-gray-950 hover:bg-[#88deb3]'
                      : `border ${
                          isDarkMode
                            ? 'border-gray-700 text-gray-200 hover:border-gray-500'
                            : 'border-gray-200 text-gray-600 hover:border-gray-400'
                        }`
                  } ${canManageShowcase ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                  title={
                    canManageShowcase ? undefined : 'Only the store admin can change the homepage showcase.'
                  }
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span>{p.featured ? 'On top' : 'Pin'}</span>
                </button>
              </div>
            ))
          )}
        </div>

        {!canManageShowcase && (
          <p className="text-[11px] text-gray-400 mt-3">
            Only the store admin can change the homepage showcase.
          </p>
        )}
      </div>
    </div>
  );
};

// 4. NEWSLETTER VIEW — same design language, live subscribers via props.
export const NewsletterView: React.FC<{
  isDarkMode?: boolean;
  subscribers: LiveSubscriber[];
  onRemove?: (email: string) => void;
  onShowToast?: (msg: string) => void;
}> = ({ isDarkMode, subscribers, onRemove, onShowToast }) => {
  const [subscriberSearch, setSubscriberSearch] = useState('');

  const filtered = subscribers.filter((s) =>
    s.email.toLowerCase().includes(subscriberSearch.toLowerCase())
  );

  return (
    <div className={`p-6 rounded-[22px] border ${
      isDarkMode ? 'bg-[#1e2022] border-gray-800' : 'bg-white border-gray-100 shadow-sm'
    }`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h3 className={`text-lg font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
            Newsletter Subscribers
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">People who opted in to store updates</p>
        </div>
        <button
          onClick={() => onShowToast?.('Exporting subscriber list...')}
          className="px-4 py-2 rounded-xl bg-[#98e4af] text-gray-950 text-xs font-bold hover:bg-[#88deb3] cursor-pointer active:scale-98"
        >
          Export List ({subscribers.length})
        </button>
      </div>

      <div className="pb-5 mb-5 border-b border-gray-100 dark:border-gray-800">
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={subscriberSearch}
            onChange={(e) => setSubscriberSearch(e.target.value)}
            placeholder="Search by email..."
            className={`w-full pl-9 pr-4 py-2 rounded-xl text-xs outline-none transition-all ${
              isDarkMode
                ? 'bg-[#272a2e] text-gray-100 focus:ring-1 focus:ring-[#98e4af]'
                : 'bg-[#F3F4F6] text-gray-800 focus:bg-white focus:ring-1 focus:ring-[#98e4af]'
            }`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">
          No subscribers yet — newsletter signups from the site will appear here.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((sub) => (
            <div
              key={sub.email}
              className={`p-4 rounded-xl flex items-center justify-between border transition-all ${
                isDarkMode ? 'bg-[#272a2e] border-gray-800' : 'bg-[#F9FAFB] border-gray-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isDarkMode ? 'bg-[#1e2022] text-[#98e4af]' : 'bg-[#98e4af]/20 text-gray-900'}`}>
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className={`text-sm font-bold truncate ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>{sub.email}</h4>
                  <p className="text-xs text-gray-400">
                    via {sub.source} · {new Date(sub.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden sm:inline-block px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#98e4af]/20 text-gray-900 dark:text-[#98e4af]">
                  Subscribed
                </span>
                {onRemove && (
                  <button
                    type="button"
                    onClick={() => onRemove(sub.email)}
                    title="Remove subscriber"
                    className="p-2 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-[#32363b] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
