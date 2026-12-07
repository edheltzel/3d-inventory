import { cn } from "@/lib/utils"
import {
  Checkbox as CheckboxPrimitive,
  composeRenderProps,
  type CheckboxProps,
} from "react-aria-components"
import { CheckIcon, MinusIcon } from "lucide-react"

function Checkbox({ className, children, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive
      data-slot="checkbox"
      className={composeRenderProps(className, (className) =>
        cn(
          "group/checkbox relative inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink outline-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
          className
        )
      )}
      {...props}
    >
      {composeRenderProps(children, (children, { isSelected, isIndeterminate }) => (
        <>
          <span
            data-slot="checkbox-indicator"
            className="grid size-5 shrink-0 place-content-center rounded-[6px] bg-glass text-subtle shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors duration-200 group-data-focus-visible/checkbox:outline-[1.5px] group-data-focus-visible/checkbox:outline-offset-2 group-data-focus-visible/checkbox:outline-ink group-data-indeterminate/checkbox:bg-ink group-data-indeterminate/checkbox:shadow-none group-data-invalid/checkbox:shadow-[inset_0_0_0_1.5px_var(--color-danger)] group-data-selected/checkbox:bg-ink group-data-selected/checkbox:shadow-none [&>svg]:size-3.5"
          >
            {isIndeterminate ? <MinusIcon strokeWidth={3} /> : isSelected ? <CheckIcon strokeWidth={3} /> : null}
          </span>
          {children}
        </>
      ))}
    </CheckboxPrimitive>
  )
}

export { Checkbox }
