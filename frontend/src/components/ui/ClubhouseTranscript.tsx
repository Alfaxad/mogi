"use client";

import React, { useEffect, useRef } from "react";
import { getProfilePath } from "@/components/game/characterMap";
import type { SimulationEvent, AgentState } from "@/types/simulation";

/* ── Mood color map ── */
const MOOD_COLORS: Record<string, string> = {
  inquisitive: "#457B9D",
  excited: "#E07A5F",
  amused: "#D4A56A",
  thoughtful: "#6A8F7B",
  curious: "#457B9D",
  passionate: "#E07A5F",
  analytical: "#6A8F7B",
  playful: "#D4A56A",
  frustrated: "#E07A5F",
  confident: "#457B9D",
  nostalgic: "#D4A56A",
  enthusiastic: "#E07A5F",
  skeptical: "#6A8F7B",
  humorous: "#D4A56A",
  philosophical: "#457B9D",
  warm: "#D4A56A",
};

const AVATAR_COLORS = [
  "#D4856A", "#8FBDD3", "#7A9E7E", "#C9A36B", "#A3849E",
  "#B5866A", "#5B9AAF", "#D4A07A", "#8B9EB5", "#9E8A7A",
];

interface TranscriptEntry {
  id: string;
  agentId: string;
  agentName: string;
  text: string;
  emotion?: string;
  type: "speech" | "moderator";
  timestamp: string;
  spriteCharacter?: string;
  avatarIndex: number;
}

interface Props {
  events: SimulationEvent[];
  agents: Record<string, AgentState>;
  time: string;
}

export default function ClubhouseTranscript({ events, agents, time }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevLengthRef = useRef(0);

  const agentKeys = Object.keys(agents);

  const entries: TranscriptEntry[] = events
    .filter((e) => e.type === "agent_speech" || e.type === "moderator_message")
    .slice(-30)
    .map((e, i) => {
      const agentId = e.agent_id;
      const agent = agents[agentId];
      const agentName = (e.agent_name as string) || agent?.display_name || agentId;
      const text = (e.text as string) || "";
      const emotion = (e.emotion as string) || "";
      const isModerator = e.type === "moderator_message";
      const avatarIndex = agentKeys.indexOf(agentId);

      return {
        id: `${e._seq || i}-${agentId}`,
        agentId,
        agentName: isModerator ? "Moderator" : agentName,
        text,
        emotion,
        type: isModerator ? "moderator" : "speech",
        timestamp: time,
        spriteCharacter: agent?.sprite_character,
        avatarIndex: avatarIndex >= 0 ? avatarIndex : i,
      };
    });

  useEffect(() => {
    if (entries.length > prevLengthRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    prevLengthRef.current = entries.length;
  }, [entries.length]);

  if (entries.length === 0) {
    return (
      <div className="flex items-center justify-center h-full italic" style={{ color: "#8E9EAD", fontSize: 14 }}>
        Waiting for the conversation to begin...
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="flex flex-col overflow-y-auto scrollbar-hide"
      style={{ maxHeight: "100%", padding: "4px 28px" }}
    >
      {entries.map((entry, idx) => {
        const color = AVATAR_COLORS[entry.avatarIndex % AVATAR_COLORS.length];
        const initials = entry.agentName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
        const moodColor = entry.emotion
          ? MOOD_COLORS[entry.emotion.toLowerCase()] || "#8E9EAD"
          : "#8E9EAD";

        const isModerator = entry.type === "moderator";

        return (
          <div
            key={entry.id}
            className={isModerator
              ? "flex gap-3.5 py-4 px-4 rounded-xl"
              : "flex gap-3.5 py-4 transcript-divider"
            }
            style={{
              ...(isModerator ? { background: "rgba(43,139,190,0.05)", border: "1px solid rgba(43,139,190,0.1)" } : {}),
              animationName: "messageSlide",
              animationDuration: "0.5s",
              animationTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
              animationFillMode: "both",
              animationDelay: idx >= entries.length - 3 ? `${(idx - (entries.length - 3)) * 0.12}s` : "0s",
            }}
          >
            {/* Avatar */}
            <div className="flex-shrink-0 rounded-full overflow-hidden" style={{ width: 36, height: 36, marginTop: 2 }}>
              {isModerator ? (
                <div
                  className="w-full h-full flex items-center justify-center text-xs font-bold"
                  style={{ background: "rgba(43,139,190,0.15)", color: "#2B8BBE" }}
                >
                  GM
                </div>
              ) : entry.spriteCharacter ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={getProfilePath(entry.spriteCharacter)}
                  alt={entry.agentName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center text-white font-bold"
                  style={{ background: color, fontSize: 12 }}
                >
                  {initials}
                </div>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2" style={{ marginBottom: 4 }}>
                <span
                  className="font-bold"
                  style={{
                    fontSize: 13.5,
                    color: isModerator ? "#2B8BBE" : "#1A2B3C",
                  }}
                >
                  {entry.agentName}
                </span>
                {entry.emotion && !isModerator && (
                  <span
                    className="font-medium italic"
                    style={{ fontSize: 11.5, color: moodColor }}
                  >
                    {entry.emotion}
                  </span>
                )}
                <span className="flex-shrink-0 ml-auto" style={{ fontSize: 11, color: "#B5C0CA" }}>
                  {entry.timestamp}
                </span>
              </div>
              <p style={{ fontSize: 14, lineHeight: 1.65, color: "#4A5A6A", margin: 0 }}>
                {entry.text}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
