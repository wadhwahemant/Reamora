"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Input } from "@/components/ui/input";
import {
  hexToHsv,
  hexToRgb,
  hsvToHex,
  normalizeHexColor,
  rgbToHex,
} from "../config/reader-appearance";

interface ColorWheelPickerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function ColorWheelPicker({ label, value, onChange }: ColorWheelPickerProps) {
  const normalized = normalizeHexColor(value) ?? "#271d2f";
  const hsv = hexToHsv(normalized);
  const rgb = hexToRgb(normalized);

  const [editingHex, setEditingHex] = useState<string | null>(null);
  const [hexError, setHexError] = useState<string | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const hexDraft = editingHex ?? normalized;

  const emitHsv = (nextH: number, nextS: number, nextV: number) => {
    const nextHex = hsvToHex(nextH, nextS, nextV);
    setEditingHex(null);
    setHexError(null);
    onChange(nextHex);
  };

  const updateHueAndSatFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const radius = rect.width / 2 || 64;

    // 0 deg at top (12 o'clock), increasing clockwise matching conic-gradient(from 0deg, ...)
    const angleRad = Math.atan2(dx, -dy);
    const angleDeg = ((angleRad * 180) / Math.PI + 360) % 360;
    const dist = Math.min(radius, Math.hypot(dx, dy));
    const sat = Math.round((dist / radius) * 100);

    emitHsv(Math.round(angleDeg) % 360, sat, hsv.v > 0 ? hsv.v : 85);
  };

  const handleWheelPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateHueAndSatFromPointer(e.clientX, e.clientY);
  };

  const handleWheelPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateHueAndSatFromPointer(e.clientX, e.clientY);
  };

  const handleWheelPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleHexInput = (raw: string) => {
    setEditingHex(raw);
    const valid = normalizeHexColor(raw);
    if (!valid) {
      setHexError("Enter a valid 3- or 6-digit HEX color (e.g. #1a2b3c).");
      return;
    }
    setEditingHex(null);
    setHexError(null);
    onChange(valid);
  };

  const handleRgbChannel = (channel: "r" | "g" | "b", rawVal: string) => {
    const parsed = Number.parseInt(rawVal, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(0, Math.min(255, parsed));
    const nextRgb = { ...rgb, [channel]: clamped };
    const nextHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    setEditingHex(null);
    setHexError(null);
    onChange(nextHex);
  };

  // Thumb position on the 360-degree wheel
  const thumbAngleRad = ((hsv.h - 90) * Math.PI) / 180;
  const thumbDistPct = (hsv.s / 100) * 44;
  const thumbLeft = `${50 + Math.cos(thumbAngleRad) * thumbDistPct}%`;
  const thumbTop = `${50 + Math.sin(thumbAngleRad) * thumbDistPct}%`;

  return (
    <div className="rounded-xl border border-border bg-background/60 p-3.5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {/* 360-degree Full Spectrum Hue + Saturation Wheel */}
        <div className="flex flex-col items-center gap-2">
          <div
            ref={wheelRef}
            role="slider"
            tabIndex={0}
            aria-label={`${label} 360-degree color wheel`}
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={hsv.h}
            data-testid={`${label.toLowerCase()}-color-wheel`}
            onPointerDown={handleWheelPointerDown}
            onPointerMove={handleWheelPointerMove}
            onPointerUp={handleWheelPointerUp}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                emitHsv((hsv.h + 10) % 360, hsv.s, hsv.v);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                emitHsv((hsv.h + 350) % 360, hsv.s, hsv.v);
              }
            }}
            className="relative h-28 w-28 shrink-0 cursor-crosshair touch-none rounded-full border border-border shadow-inner"
            style={{
              background:
                "radial-gradient(circle, #ffffff 0%, transparent 72%), conic-gradient(from 0deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
            }}
          >
            <span
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/40"
              style={{ left: thumbLeft, top: thumbTop, backgroundColor: normalized }}
            />
          </div>
          <span className="text-[10px] tabular-nums text-muted-foreground">
            Hue {hsv.h}°
          </span>
        </div>

        {/* Saturation, Brightness, HEX & RGB Controls */}
        <div className="flex-1 space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={`${label}-sat`} className="text-muted-foreground">
                Saturation
              </label>
              <span className="tabular-nums text-foreground">{hsv.s}%</span>
            </div>
            <input
              id={`${label}-sat`}
              type="range"
              min={0}
              max={100}
              value={hsv.s}
              aria-label={`${label} saturation`}
              onChange={(e) => emitHsv(hsv.h, Number(e.target.value), hsv.v)}
              className="h-2 w-full cursor-pointer appearance-none rounded-full"
              style={{
                background: `linear-gradient(to right, ${hsvToHex(hsv.h, 0, hsv.v)}, ${hsvToHex(
                  hsv.h,
                  100,
                  hsv.v
                )})`,
              }}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={`${label}-val`} className="text-muted-foreground">
                Brightness
              </label>
              <span className="tabular-nums text-foreground">{hsv.v}%</span>
            </div>
            <input
              id={`${label}-val`}
              type="range"
              min={0}
              max={100}
              value={hsv.v}
              aria-label={`${label} brightness`}
              onChange={(e) => emitHsv(hsv.h, hsv.s, Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full"
              style={{
                background: `linear-gradient(to right, #000000, ${hsvToHex(hsv.h, hsv.s, 100)})`,
              }}
            />
          </div>

          {/* HEX + Live Swatch + RGB */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span
              data-testid={`${label.toLowerCase()}-live-swatch`}
              className="h-8 w-8 shrink-0 rounded-md border border-border shadow-xs"
              style={{ backgroundColor: normalized }}
              aria-hidden="true"
            />
            <Input
              aria-label={`Custom ${label.toLowerCase()} HEX`}
              value={hexDraft}
              onChange={(e) => handleHexInput(e.target.value)}
              placeholder="#271d2f"
              className="h-8 w-24 bg-background font-mono text-xs"
            />
            <div className="flex items-center gap-1">
              {(["r", "g", "b"] as const).map((ch) => (
                <Input
                  key={ch}
                  type="number"
                  min={0}
                  max={255}
                  aria-label={`${label} ${ch.toUpperCase()} value`}
                  value={rgb[ch]}
                  onChange={(e) => handleRgbChannel(ch, e.target.value)}
                  className="h-8 w-14 bg-background px-1.5 text-center font-mono text-[11px]"
                />
              ))}
            </div>
          </div>

          {hexError && (
            <p role="alert" className="text-[11px] text-destructive">
              {hexError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
