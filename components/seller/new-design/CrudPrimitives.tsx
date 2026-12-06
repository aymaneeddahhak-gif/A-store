"use client"

import React, { useEffect, useState } from "react"

/**
 * Shared UI primitives matching user_order_management_crud.html 1-to-1:
 * minimal top bar, clean circular avatar, animated .edit-button, and flat modals.
 */

export function getInitials(name: string): string {
  const initials = String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase()
  return initials || "U"
}

export function CrudAvatar({
  src,
  name,
}: {
  src?: string | null
  name: string
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const initials = getInitials(name)

  if (src && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        onError={() => setImgFailed(true)}
        className="w-9 h-9 rounded-full object-cover shrink-0 bg-gray-100"
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="w-9 h-9 rounded-full shrink-0 bg-[#e5e7eb] text-[#4b5563] text-[12px] font-medium inline-flex items-center justify-center select-none"
    >
      {initials}
    </span>
  )
}

export function CrudEditButton({
  ariaLabel,
  onClick,
}: {
  ariaLabel: string
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation()
        onClick(e)
      }}
      className="edit-button"
    >
      <svg className="edit-svgIcon" viewBox="0 0 512 512">
        <path d="M410.3 231l11.3-11.3-33.9-33.9-62.1-62.1L291.7 89.8l-11.3 11.3-22.6 22.6L58.6 322.9c-10.4 10.4-18 23.3-22.2 37.4L1 480.7c-2.5 8.4-.2 17.5 6.1 23.7s15.3 8.5 23.7 6.1l120.3-35.4c14.1-4.2 27-11.8 37.4-22.2L387.7 253.7 410.3 231zM160 399.4l-9.1 22.7c-4 3.1-8.5 5.4-13.3 6.9L59.4 452l23-78.1c1.4-4.9 3.8-9.4 6.9-13.3l22.7-9.1v32c0 8.8 7.2 16 16 16h32zM362.7 18.7L348.3 33.2 325.7 55.8 314.3 67.1l33.9 33.9 62.1 62.1 33.9 33.9 11.3-11.3 22.6-22.6 14.5-14.5c25-25 25-65.5 0-90.5L453.3 18.7c-25-25-65.5-25-90.5 0zm-47.4 168l-144 144c-6.2 6.2-16.4 6.2-22.6 0s-6.2-16.4 0-22.6l144-144c6.2-6.2 16.4-6.2 22.6 0s6.2 16.4 0 22.6z" />
      </svg>
    </button>
  )
}

export function CrudSectionHeader({
  title,
  searchValue,
  onSearchChange,
  onAdd,
  isDarkMode = false,
}: {
  title: string
  searchValue: string
  onSearchChange: (val: string) => void
  onAdd: () => void
  isDarkMode?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <span
        className={`text-[14px] font-medium tracking-tight ${
          isDarkMode ? "text-gray-200" : "text-[#374151]"
        }`}
      >
        {title}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search..."
          className={`w-36 sm:w-48 px-3 py-1.5 text-[12.5px] border border-transparent focus:border-[#43d182] rounded-md outline-none transition ${
            isDarkMode
              ? "text-gray-100 bg-[#272a2e] focus:bg-[#1e2022]"
              : "text-[#374151] bg-[#f4f9f6] focus:bg-white"
          }`}
        />
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-[12.5px] font-medium text-white bg-[#43d182] hover:bg-[#38be73] rounded-md transition cursor-pointer"
        >
          <svg
            className="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>Add</span>
        </button>
      </div>
    </div>
  )
}

export function CrudModalShell({
  open,
  title,
  maxWidth = "max-w-md",
  isDarkMode = false,
  onClose,
  children,
}: {
  open: boolean
  title: string
  maxWidth?: "max-w-md" | "max-w-sm" | "max-w-xs"
  isDarkMode?: boolean
  onClose: () => void
  children: React.ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/25 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`rounded-xl shadow-xl w-full ${maxWidth} p-6 ${
          isDarkMode ? "bg-[#1e2022] text-gray-100" : "bg-white text-gray-800"
        }`}
      >
        <div className="flex items-center justify-between mb-5">
          <h2
            className={`text-[15px] font-semibold ${
              isDarkMode ? "text-gray-100" : "text-gray-800"
            }`}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-gray-400 hover:text-gray-600 rounded-md cursor-pointer"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function CrudViewModal({
  open,
  title,
  rows,
  isDarkMode = false,
  onEdit,
  onClose,
}: {
  open: boolean
  title: string
  rows: Array<{ label: string; value: string; bold?: boolean }>
  isDarkMode?: boolean
  onEdit: () => void
  onClose: () => void
}) {
  return (
    <CrudModalShell
      open={open}
      title={title}
      maxWidth="max-w-sm"
      isDarkMode={isDarkMode}
      onClose={onClose}
    >
      <div className="space-y-2.5 text-[13px]">
        {rows.map((row, idx) => (
          <div
            key={row.label}
            className={`flex justify-between gap-4 py-1.5 ${
              idx < rows.length - 1
                ? isDarkMode
                  ? "border-b border-gray-800"
                  : "border-b border-gray-100"
                : ""
            }`}
          >
            <span className="text-gray-400 shrink-0">{row.label}</span>
            <span
              className={`text-right truncate ${
                row.bold ? "font-medium" : ""
              } ${isDarkMode ? "text-gray-100" : "text-gray-800"}`}
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2 mt-5">
        <button
          type="button"
          onClick={onEdit}
          className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-[#43d182] hover:bg-[#38be73] rounded-md transition cursor-pointer"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`px-3.5 py-1.5 text-[13px] rounded-md transition cursor-pointer ${
            isDarkMode
              ? "text-gray-200 bg-[#272a2e] hover:bg-[#32363b]"
              : "text-gray-600 bg-gray-100 hover:bg-gray-200"
          }`}
        >
          Close
        </button>
      </div>
    </CrudModalShell>
  )
}

export function CrudDeleteModal({
  open,
  message,
  busy = false,
  isDarkMode = false,
  onConfirm,
  onClose,
}: {
  open: boolean
  message: string
  busy?: boolean
  isDarkMode?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/25 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`rounded-xl shadow-xl w-full max-w-xs p-6 ${
          isDarkMode ? "bg-[#1e2022] text-gray-100" : "bg-white text-gray-800"
        }`}
      >
        <h2
          className={`text-[15px] font-semibold mb-2 ${
            isDarkMode ? "text-gray-100" : "text-gray-800"
          }`}
        >
          Delete record?
        </h2>
        <p className="text-[13px] text-gray-500 mb-5">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={`px-3.5 py-1.5 text-[13px] rounded-md transition cursor-pointer disabled:opacity-50 ${
              isDarkMode
                ? "text-gray-200 bg-[#272a2e] hover:bg-[#32363b]"
                : "text-gray-600 bg-gray-100 hover:bg-gray-200"
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-red-500 hover:bg-red-600 rounded-md transition cursor-pointer disabled:opacity-50"
          >
            {busy ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  )
}
