import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { cn } from "cn"

function sanitizeSliderValue(
  val: number | readonly number[] | undefined,
  min: number,
  max: number
): number | readonly number[] | undefined {
  if (val === undefined) return undefined
  if (typeof val === "number") {
    return Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : min
  }
  return val.map((item) => (Number.isFinite(item) ? Math.min(max, Math.max(min, item)) : min))
}

function isFiniteSliderValue(val: number | readonly number[]): boolean {
  if (typeof val === "number") return Number.isFinite(val)
  return val.length > 0 && val.every((item) => Number.isFinite(item))
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  onValueChange,
  onValueCommitted,
  ...props
}: SliderPrimitive.Root.Props) {
  const safeMin = Number.isFinite(min) ? min : 0
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 1
  const safeValue = sanitizeSliderValue(value, safeMin, safeMax)
  const safeDefaultValue = sanitizeSliderValue(defaultValue, safeMin, safeMax)

  const _values = Array.isArray(safeValue)
    ? safeValue
    : Array.isArray(safeDefaultValue)
      ? safeDefaultValue
      : typeof safeValue === "number"
        ? [safeValue]
        : typeof safeDefaultValue === "number"
          ? [safeDefaultValue]
          : [safeMin]

  return (
    <SliderPrimitive.Root
      className={cn("block data-horizontal:w-full data-vertical:h-full", className)}
      data-slot="slider"
      defaultValue={safeDefaultValue}
      value={safeValue}
      min={safeMin}
      max={safeMax}
      thumbAlignment="edge"
      onValueChange={(nextValue, eventDetails) => {
        if (!isFiniteSliderValue(nextValue)) return
        onValueChange?.(nextValue, eventDetails)
      }}
      onValueCommitted={(nextValue, eventDetails) => {
        if (!isFiniteSliderValue(nextValue)) return
        onValueCommitted?.(nextValue, eventDetails)
      }}
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative grow overflow-hidden rounded-full bg-muted select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-primary select-none data-horizontal:h-full data-vertical:w-full"
          />
        </SliderPrimitive.Track>
        {Array.from({ length: _values.length }, (_, index) => (
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            key={index}
            className="relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/50 transition-[color,box-shadow] select-none after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
