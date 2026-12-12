"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type MasterSelectItem = {
  id: string;
  name: string;
  code?: string | null;
  unit?: string | null;
  unit_price?: number | null;
  item_type?: string | null;
};

type Props = {
  items: MasterSelectItem[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  disabled?: boolean;
  menuMinWidth?: number;
};

function itemLabel(it: MasterSelectItem) {
  return `${it.code ? `${it.code} · ` : ""}${it.name}`;
}

/** ข้อความยาว — โฮเวอร์แล้วเลื่อนไปทางซ้ายให้อ่านครบ */
function ScrollLabel({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const outerRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useEffect(() => {
    setShift(0);
  }, [text]);

  const onEnter = () => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const delta = inner.scrollWidth - outer.clientWidth;
    if (delta > 1) setShift(delta);
  };

  return (
    <span
      ref={outerRef}
      className={`block overflow-hidden whitespace-nowrap ${className}`}
      onMouseEnter={onEnter}
      onMouseLeave={() => setShift(0)}
      title={text}
    >
      <span
        ref={innerRef}
        className="inline-block max-w-none transition-transform duration-700 ease-linear will-change-transform"
        style={{
          transform: shift > 0 ? `translateX(-${shift}px)` : "translateX(0)",
        }}
      >
        {text}
      </span>
    </span>
  );
}

export default function MasterSelect({
  items,
  value,
  onChange,
  placeholder = "-- เลือก --",
  disabled = false,
  menuMinWidth = 240,
}: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState({
    top: 0,
    left: 0,
    width: 0,
    openUp: false,
    maxHeight: 320,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => items.find((x) => x.id === value) || null,
    [items, value]
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((x) => {
      const name = (x.name || "").toLowerCase();
      const code = (x.code || "").toLowerCase();
      return name.includes(s) || code.includes(s);
    });
  }, [items, q]);

  const updatePos = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gap = 4;
    const menuMax = 320;
    const spaceBelow = window.innerHeight - r.bottom - gap;
    const spaceAbove = r.top - gap;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(
      menuMax,
      openUp ? spaceAbove - 8 : spaceBelow - 8
    );

    setPos({
      top: openUp ? r.top - gap : r.bottom + gap,
      left: r.left,
      width: Math.max(r.width, menuMinWidth),
      openUp,
      maxHeight: Math.max(maxHeight, 120),
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
  }, [open, menuMinWidth]);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => updatePos();
    const onResize = () => updatePos();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const menu =
    open &&
    typeof document !== "undefined" &&
    createPortal(
      <div
        ref={menuRef}
        data-master-menu
        style={{
          position: "fixed",
          top: pos.openUp ? undefined : pos.top,
          bottom: pos.openUp ? window.innerHeight - pos.top : undefined,
          left: pos.left,
          width: pos.width,
          zIndex: 9999,
        }}
        className="rounded-md border border-slate-300 bg-white shadow-lg"
      >
        <div className="border-b p-2">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหา..."
            className="h-8 w-full rounded border px-2 text-sm text-slate-800"
          />
        </div>
        <div
          className="overflow-y-auto py-1"
          style={{ maxHeight: pos.maxHeight }}
        >
          <button
            type="button"
            className="w-full px-3 py-1.5 text-left text-sm text-slate-400 hover:bg-slate-100"
            onClick={() => {
              onChange("");
              setOpen(false);
              setQ("");
            }}
          >
            {placeholder}
          </button>
          {filtered.length === 0 && (
            <div className="px-3 py-2 text-sm text-slate-400">ไม่พบรายการ</div>
          )}
          {filtered.map((it) => {
            const label = itemLabel(it);
            return (
              <button
                key={it.id}
                type="button"
                className={`w-full px-3 py-1.5 text-left text-sm hover:bg-blue-50 ${
                  it.id === value
                    ? "bg-blue-50 text-blue-800"
                    : "text-slate-800"
                }`}
                onClick={() => {
                  onChange(it.id);
                  setOpen(false);
                  setQ("");
                }}
              >
                <ScrollLabel text={label} className="text-sm" />
                {it.unit && (
                  <div className="text-xs text-slate-400">{it.unit}</div>
                )}
              </button>
            );
          })}
        </div>
      </div>,
      document.body
    );

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        data-master-trigger
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        className="flex h-9 w-full items-center justify-between rounded-md border bg-white px-3 text-left text-sm disabled:opacity-50"
      >
        {selected ? (
          <ScrollLabel
            text={itemLabel(selected)}
            className="min-w-0 flex-1 text-slate-800"
          />
        ) : (
          <span className="truncate text-slate-400">{placeholder}</span>
        )}
        <span className="ml-2 shrink-0 text-slate-400">▾</span>
      </button>
      {menu}
    </div>
  );
}
