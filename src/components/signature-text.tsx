"use client";

import { useEffect, useRef, useState } from "react";

interface SignatureTextProps {
  name: string;
  // minimum font size as a fraction of the container's computed font-size
  // e.g. 0.5 means the text shrinks to at most 50% of max before being clipped
  minScaleFactor?: number;
  className?: string;
}

export function SignatureText({ name, minScaleFactor = 0.5, className = "" }: SignatureTextProps) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [fontSize, setFontSize] = useState<number | null>(null); // null = inherit (max)
  const [clip, setClip] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const text = textRef.current;
    if (!wrap || !text || !name.trim()) {
      setFontSize(null);
      setClip(false);
      return;
    }

    // The container's computed font-size is the maximum for the signature
    const maxPx = parseFloat(getComputedStyle(wrap).fontSize);
    const minPx = maxPx * minScaleFactor;

    // Temporarily force max size to measure natural text width
    const prev = text.style.fontSize;
    text.style.fontSize = `${maxPx}px`;
    const naturalW = text.scrollWidth;
    text.style.fontSize = prev;

    const availW = wrap.clientWidth;

    if (naturalW <= availW) {
      setFontSize(null);
      setClip(false);
    } else {
      const scaled = maxPx * (availW / naturalW);
      if (scaled >= minPx) {
        setFontSize(scaled);
        setClip(false);
      } else {
        setFontSize(minPx);
        setClip(true);
      }
    }
  }, [name, minScaleFactor]);

  return (
    <span
      ref={wrapRef}
      className={`block w-full overflow-hidden${className ? ` ${className}` : ""}`}
    >
      <span
        ref={textRef}
        className="font-cursive whitespace-nowrap"
        style={{
          display: "block",
          fontSize: fontSize != null ? `${fontSize}px` : undefined,
          overflow: clip ? "hidden" : undefined,
          textOverflow: clip ? "ellipsis" : undefined,
        }}
      >
        {name || " "}
      </span>
    </span>
  );
}
