"use client";

import { useRef, useState } from "react";

// Reorder a list by dragging a grip (mouse, pen or touch; pointer events, no
// library) or with the up and down arrow keys on a focused grip. Rows need
// data-id. `save` gets the new order once the drag ends and resolves to
// whether it worked; until the parent's list catches up, `ordered` follows
// the dragged order (a failed save puts the old order back).
export function useDragOrder<T>(
  items: T[],
  idOf: (item: T) => string,
  save: (ids: string[]) => Promise<boolean>,
  disabled = false,
) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const byId = new Map(items.map((item) => [idOf(item), item]));
  const ordered = order ? order.map((id) => byId.get(id)).filter((x): x is T => x !== undefined) : items;
  // Drop the local order once the saved one has arrived.
  if (order && !dragging && order.join() === items.map(idOf).join()) setOrder(null);

  function moveTo(ids: string[], id: string, index: number) {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(index, rest.length)), 0, id);
    return rest;
  }

  function finish(ids: string[]) {
    if (ids.join() === items.map(idOf).join()) {
      setOrder(null);
      return;
    }
    setOrder(ids);
    void save(ids).then((ok) => {
      if (!ok) setOrder(null);
    });
  }

  function startDrag(e: React.PointerEvent, id: string) {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    let ids = ordered.map(idOf);
    setDragging(id);
    setOrder(ids);

    function onMove(ev: PointerEvent) {
      if (!listRef.current) return;
      const rows = [...listRef.current.querySelectorAll<HTMLElement>("li[data-id]")].filter(
        (row) => row.dataset.id !== id,
      );
      // New place = how many of the other rows are above the pointer.
      const index = rows.filter((row) => {
        const r = row.getBoundingClientRect();
        return ev.clientY > r.top + r.height / 2;
      }).length;
      const next = moveTo(ids, id, index);
      if (next.join() !== ids.join()) {
        ids = next;
        setOrder(next);
      }
    }
    function onEnd() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      setDragging(null);
      finish(ids);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  }

  function nudge(e: React.KeyboardEvent, index: number) {
    const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!by || disabled) return;
    e.preventDefault();
    const ids = ordered.map(idOf);
    if (index + by < 0 || index + by >= ids.length) return;
    finish(moveTo(ids, ids[index]!, index + by));
  }

  return { ordered, dragging, listRef, startDrag, nudge };
}
