import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"
import { useSyncExternalStore } from "react"
import { activeToasterTheme, subscribeTheme } from "@/themes"

const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useSyncExternalStore(subscribeTheme, activeToasterTheme)
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      position="bottom-center"
      duration={3400}
      offset={{ bottom: 32 }}
      mobileOffset={{ bottom: 96 }}
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--color-ink)",
          "--normal-text": "var(--color-subtle)",
          "--normal-border": "transparent",
          "--border-radius": "24px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast !gap-2.5 !py-2.5 !pr-5 !pl-3 !font-semibold !shadow-float",
          error: "!bg-danger !text-destructive-foreground",
          icon: "[[data-type=success]_&]:text-on-ink-up",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
