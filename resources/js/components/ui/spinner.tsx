import { ClockIcon, Loader2Icon } from "lucide-react"

import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** With reduced motion it is a still clock, so that busy can still be seen. Not in .game, which keeps today's look. */
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  const shared = { role: "status", "aria-label": t("Loading"), ...props }

  return (
    <>
      <Loader2Icon
        className={cn(
          "size-4 animate-spin motion-reduce:not-in-[.game]:hidden",
          className
        )}
        {...shared}
      />
      <ClockIcon
        className={cn(
          "hidden size-4 motion-reduce:not-in-[.game]:block",
          className
        )}
        {...shared}
      />
    </>
  )
}

export { Spinner }
