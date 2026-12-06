import type { ReactNode } from "react"
import {
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components"

import { cn } from "@/lib/utils"

interface SheetProps {
  label?: string
  labelledBy?: string
  className?: string
  role?: "dialog" | "alertdialog"
  side?: boolean
  onClose: () => void
  children: ReactNode
}

function Sheet({ label, labelledBy, className, role = "dialog", side = false, onClose, children }: SheetProps) {
  return (
    <ModalOverlay
      data-slot="sheet-overlay"
      isOpen
      isDismissable={role !== "alertdialog"}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      className={cn(
        "fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[6px] data-entering:animate-in data-entering:fade-in-0 sm:items-center sm:p-4",
        side && "sm:items-stretch sm:justify-end sm:p-3"
      )}
    >
      <Modal
        data-slot="sheet-content"
        data-side={side ? "right" : "center"}
        className={cn(
          "flex max-h-[92dvh] w-full flex-col overflow-hidden bg-surface text-ink shadow-float outline-none animate-rise max-sm:rounded-t-3xl max-sm:rounded-b-none sm:rounded-3xl",
          side && "sm:h-full sm:max-h-none sm:w-[min(560px,calc(100vw-24px))] sm:max-w-none sm:animate-sheet-in",
          className
        )}
      >
        <Dialog
          data-slot="sheet"
          role={role}
          aria-label={label}
          aria-labelledby={labelledBy}
          className="flex min-h-0 flex-1 flex-col outline-none [&>*]:min-h-0"
        >
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-header" className={cn("flex items-start justify-between gap-3 border-b border-line px-5 py-4", className)} {...props} />
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-footer" className={cn("safe-bottom flex gap-2 border-t border-line px-5 pt-3", className)} {...props} />
}

function SheetTitle({ className, ...props }: Omit<React.ComponentProps<typeof Heading>, "slot">) {
  return <Heading slot="title" data-slot="sheet-title" className={cn("text-[22px] font-semibold tracking-[-0.025em] text-ink", className)} {...props} />
}

function SheetDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="sheet-description" className={cn("text-xs text-muted-foreground", className)} {...props} />
}

export { Sheet, SheetHeader, SheetFooter, SheetTitle, SheetDescription, type SheetProps }
