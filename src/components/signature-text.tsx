"use client";

import { useEffect, useRef, useState } from "react";

interface SignatureTextProps {
  name: string;
  // minimum font size as a fraction of the container's computed font-size
  minScaleFactor?: number;
  className?: string;
}

export function SignatureText({ name, minScaleFactor = 0.4, className = "" }: SignatureTextProps) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [fontSize, setFontSize] = useState<number | null>(null); // null = inherit (max)

  useEffect(() => {
    const wrap = wrapRef.current;
    const text = textRef.current;
    if (!wrap || !text || !name.trim()) {
      setFontSize(null);
      return;
    }

    const maxPx = parseFloat(getComputedStyle(wrap).fontSize);
    const minPx = maxPx * minScaleFactor;

    const prev = text.style.fontSize;
    text.style.fontSize = `${maxPx}px`;
    const naturalW = text.scrollWidth;
    text.style.fontSize = prev;

    const availW = wrap.clientWidth;

    if (naturalW <= availW) {
      setFontSize(null);
    } else {
      // Scale down to fit — never clip or truncate; show full text at minimum floor if needed
      const scaled = maxPx * (availW / naturalW);
      setFontSize(Math.max(scaled, minPx));
    }
  }, [name, minScaleFactor]);

  return (
    <span
      ref={wrapRef}
      className={`block w-full overflow-hidden print:overflow-visible${className ? ` ${className}` : ""}`}
    >
      <span
        ref={textRef}
        className="font-cursive whitespace-nowrap"
        style={{
          display: "block",
          fontSize: fontSize != null ? `${fontSize}px` : undefined,
        }}
      >
        {name || " "}
      </span>
    </span>
  );
}
