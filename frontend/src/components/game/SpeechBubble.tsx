"use client";

import React from "react";
import type { SpeechBubbleData } from "@/types/simulation";

interface SpeechBubbleProps {
  bubble: SpeechBubbleData;
}

export default function SpeechBubble({ bubble }: SpeechBubbleProps) {
  if (bubble.screenX === 0 && bubble.screenY === 0) return null;

  return (
    <div
      className={`absolute pointer-events-none z-20 ${
        bubble.fading ? "animate-speechOut" : "animate-speechIn"
      }`}
      style={{
        left: bubble.screenX,
        top: bubble.screenY - 60,
        transform: "translateX(-50%)",
        maxWidth: 220,
      }}
    >
      <div className="speech-bubble px-3 py-2">
        <div className="text-[10px] font-semibold text-primary mb-0.5 tracking-wide uppercase">
          {bubble.agentName}
        </div>
        <p className="text-xs text-foreground leading-relaxed">{bubble.text}</p>
      </div>
    </div>
  );
}
