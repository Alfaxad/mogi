"use client";

import React, { useRef, useEffect, useState } from "react";
import { useSimulation } from "@/context/SimulationContext";
import { useTranslation } from "@/i18n/useTranslation";

const EVENT_ICONS: Record<string, string> = {
  agent_action: "\u25B6",
  agent_speech: "\u{1F4AC}",
  agent_reflection: "\u{1F4AD}",
  chat_response: "\u{1F4E9}",
};

function formatEvent(event: Record<string, unknown>): string {
  const agentId = (event.agent_id as string) || "?";

  switch (event.type) {
    case "agent_action": {
      const desc = (event.description as string) || (event.action as string) || "acted";
      return `${agentId}: ${desc}`;
    }
    case "agent_speech": {
      const text = (event.text as string) || (event.speech as string) || "...";
      const target = (event.target as string) || (event.partner as string) || "";
      return `${agentId} \u2192 ${target}: "${text}"`;
    }
    case "agent_reflection": {
      const reflection = (event.reflection as string) || "reflected";
      return `${agentId} thinks: ${reflection}`;
    }
    case "chat_response": {
      const response = (event.response as string) || "...";
      return `${agentId}: ${response}`;
    }
    default:
      return `${agentId}: ${event.type}`;
  }
}

export default function EventLog() {
  const { events, locale } = useSimulation();
  const t = useTranslation(locale);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  // Show last 30 events, most recent at bottom
  const recentEvents = events.slice(-30);

  // Auto-scroll when new events arrive
  useEffect(() => {
    if (expanded && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [events.length, expanded]);

  return (
    <div className="absolute top-16 left-4 z-10">
      <button
        onClick={() => setExpanded(!expanded)}
        className="glass-panel rounded-lg px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
      >
        <span className="text-[10px]">{expanded ? "\u25BE" : "\u25B8"}</span>
        <span className="font-medium uppercase tracking-wider">
          {t("events.title")}
        </span>
        {!expanded && recentEvents.length > 0 && (
          <span className="bg-primary/20 text-primary text-[10px] px-1.5 rounded-full">
            {recentEvents.length}
          </span>
        )}
      </button>

      {expanded && (
        <div className="mt-1 glass-panel rounded-lg w-80 max-h-64 flex flex-col shadow-xl panel-enter">
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-2 space-y-1"
          >
            {recentEvents.length === 0 && (
              <p className="text-muted-foreground text-xs text-center py-4">
                {t("events.empty")}
              </p>
            )}
            {recentEvents.map((event, i) => {
              const icon =
                EVENT_ICONS[event.type as string] || "\u25CB";
              const text = formatEvent(
                event as unknown as Record<string, unknown>
              );
              const isReflection = event.type === "agent_reflection";
              const isSpeech = event.type === "agent_speech";

              return (
                <div
                  key={i}
                  className={`text-xs px-2 py-1 rounded ${
                    isReflection
                      ? "bg-purple-500/10 text-purple-300"
                      : isSpeech
                        ? "bg-blue-500/10 text-blue-300"
                        : "text-muted-foreground"
                  }`}
                >
                  <span className="mr-1.5">{icon}</span>
                  <span className="break-words">
                    {text.length > 120 ? text.slice(0, 120) + "..." : text}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
