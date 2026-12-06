import { cn } from "@/lib/utils"
import {
  composeRenderProps,
  Switch as SwitchPrimitive,
  type SwitchProps as SwitchPrimitiveProps,
} from "react-aria-components"

function Switch({
  className,
  size = "default",
  children,
  ...props
}: SwitchPrimitiveProps & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive
      data-slot="switch"
      data-size={size}
      className={composeRenderProps(className, (className) =>
        cn(
          "group/switch relative inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink outline-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
          className
        )
      )}
      {...props}
    >
      {composeRenderProps(children, (children) => (
        <>
          <span
            data-slot="switch-track"
            className="flex shrink-0 items-center rounded-full bg-zinc-300 p-0.5 transition-colors duration-200 ease-expo group-data-focus-visible/switch:outline-[1.5px] group-data-focus-visible/switch:outline-offset-2 group-data-focus-visible/switch:outline-ink group-data-selected/switch:bg-ink group-data-[size=default]/switch:h-6 group-data-[size=default]/switch:w-10 group-data-[size=sm]/switch:h-5 group-data-[size=sm]/switch:w-8"
          >
            <span
              data-slot="switch-thumb"
              className="block aspect-square h-full rounded-full bg-white shadow-pill transition-transform duration-300 ease-expo group-data-selected/switch:translate-x-4 group-data-[size=sm]/switch:group-data-selected/switch:translate-x-3"
            />
          </span>
          {children}
        </>
      ))}
    </SwitchPrimitive>
  )
}

export { Switch }
