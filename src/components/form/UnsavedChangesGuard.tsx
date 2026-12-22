"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// While `active` (there are unsaved changes), leaving the page asks first:
// links inside the app and the browser's Back button (owner, Dec 22) show a
// pop-up; closing or reloading the tab shows the browser's own warning.

// The Back button can't be stopped, so while any guard is active the page
// keeps one extra history entry for the same address (a "trap", marked
// __mdhTrap; Next.js's own state is copied so its router treats it as this
// page). Back leaves the trap: the newest active guard puts it back and asks.
// "Leave without saving" then goes back past the page itself.
const BACK = "\u0000back";
const asks: ((to: string) => void)[] = [];
let ignorePop = false;
let listening = false;
const onTrap = () => (window.history.state as { __mdhTrap?: boolean } | null)?.__mdhTrap === true;
function setTrap() {
  if (!onTrap()) window.history.pushState({ ...window.history.state, __mdhTrap: true }, "", window.location.href);
}
function dropTrap() {
  if (!onTrap()) return;
  ignorePop = true;
  window.history.back();
}
function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener("popstate", () => {
    if (ignorePop) {
      ignorePop = false;
      return;
    }
    const ask = asks.at(-1);
    if (!ask || onTrap()) return;
    setTrap();
    ask(BACK);
  });
}
export function UnsavedChangesGuard({
  active,
  onSave,
  title = "Save your changes?",
  description = "You've made changes to this request that aren't saved yet.",
  saveLabel = "Save changes",
  leaveLabel = "Leave without saving",
  stayLabel = "Keep editing",
}: {
  active: boolean;
  // Omit to offer only "stay" or "leave" (e.g. a form that isn't complete yet).
  onSave?: () => void;
  title?: string;
  description?: string;
  saveLabel?: string;
  leaveLabel?: string;
  stayLabel?: string;
}) {
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const leavingRef = useRef(false);
  // Back button: register while active (newest guard asks), keep the trap.
  useEffect(() => {
    if (!active) return;
    listen();
    const ask = (to: string) => setLeaveTo(to);
    asks.push(ask);
    setTrap();
    return () => {
      const i = asks.indexOf(ask);
      if (i >= 0) asks.splice(i, 1);
      // Saved or closed while still on this page: take the trap away again
      // so Back works in one press. (Not when leaving: see onLeave.)
      if (asks.length === 0 && !leavingRef.current) dropTrap();
    };
  }, [active]);

  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (!activeRef.current) return;
      e.preventDefault();
    }
    // Runs before Next.js's own link handling (capture phase on document).
    function click(e: MouseEvent) {
      if (!activeRef.current || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, []);

  return (
    <ConfirmLeaveDialog
      open={leaveTo !== null}
      title={title}
      description={description}
      stayLabel={stayLabel}
      leaveLabel={leaveLabel}
      saveLabel={onSave ? saveLabel : undefined}
      onStay={() => setLeaveTo(null)}
      onLeave={() => {
        const to = leaveTo!;
        activeRef.current = false;
        leavingRef.current = true;
        setLeaveTo(null);
        asks.length = 0;
        // Back: past the trap and this page. A link: in place of the trap.
        if (to === BACK) window.history.go(onTrap() ? -2 : -1);
        else if (onTrap()) router.replace(to);
        else router.push(to);
      }}
      onSave={() => {
        setLeaveTo(null);
        onSave?.();
      }}
    />
  );
}

// The pop-up itself; also used by dialogs with unsaved changes. Buttons stack
// full-width so they always fit inside the window.
export function ConfirmLeaveDialog({
  open,
  title,
  description,
  stayLabel,
  leaveLabel,
  saveLabel,
  onStay,
  onLeave,
  onSave,
}: {
  open: boolean;
  title: string;
  description: string;
  stayLabel: string;
  leaveLabel: string;
  saveLabel?: string;
  onStay: () => void;
  onLeave: () => void;
  onSave?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onStay()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {saveLabel && onSave && (
            <Button className="w-full" onClick={onSave}>
              {saveLabel}
            </Button>
          )}
          <Button variant="outline" className="w-full" onClick={onStay}>
            {stayLabel}
          </Button>
          <Button variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={onLeave}>
            {leaveLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// For pop-ups with a form: closing it (X, Cancel, a click outside, Escape),
// the browser's Back button, a link or closing the tab asks first while there
// are unsaved changes: Save, Keep editing or Leave without saving (owner,
// Dec 22, every settings page). Use `tryClose` wherever the pop-up closes and
// render `guard` inside it.
export function useLeaveGuard({
  dirty,
  onClose,
  onSave,
  description = "You've made changes here that aren't saved yet.",
}: {
  dirty: boolean;
  onClose: () => void;
  // Omit when there's no single thing to save (only Keep editing / Leave).
  onSave?: () => void;
  description?: string;
}) {
  const [asking, setAsking] = useState(false);
  const tryClose = () => (dirty ? setAsking(true) : onClose());
  const guard = (
    <>
      <UnsavedChangesGuard active={dirty} onSave={onSave} description={description} />
      <ConfirmLeaveDialog
        open={asking}
        title="Save your changes?"
        description={description}
        stayLabel="Keep editing"
        leaveLabel="Leave without saving"
        saveLabel={onSave ? "Save changes" : undefined}
        onStay={() => setAsking(false)}
        onLeave={() => {
          setAsking(false);
          onClose();
        }}
        onSave={() => {
          setAsking(false);
          onSave?.();
        }}
      />
    </>
  );
  return { tryClose, guard };
}
