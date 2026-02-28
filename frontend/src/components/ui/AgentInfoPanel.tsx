"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useSimulation } from "@/context/SimulationContext";
import { useTranslation } from "@/i18n/useTranslation";
import { getPortraitPath } from "@/components/game/characterMap";

interface AgentInfoPanelProps {
  agentName: string;
  onClose: () => void;
}

export default function AgentInfoPanel({
  agentName,
  onClose,
}: AgentInfoPanelProps) {
  const { agents, locale } = useSimulation();
  const t = useTranslation(locale);
  const agent = agents[agentName];
  const [showSchedule, setShowSchedule] = useState(false);

  if (!agent) return null;

  const hasSchedule =
    agent.current_schedule_item ||
    (agent.upcoming_schedule && agent.upcoming_schedule.length > 0);

  return (
    <div className="absolute bottom-4 left-4 w-80 glass-panel rounded-xl p-4 shadow-xl panel-enter">
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-3">
          {/* Character portrait */}
          {agent.sprite_character ? (
            <div className="w-14 h-[74px] rounded-lg overflow-hidden border border-border/50 bg-black/20 shrink-0">
              <Image
                src={getPortraitPath(agent.sprite_character)}
                alt={agent.name}
                width={56}
                height={74}
                className="w-full h-full object-cover"
                style={{ imageRendering: "pixelated" }}
              />
            </div>
          ) : (
            <div
              className="w-10 h-10 rounded-full border border-border shrink-0 flex items-center justify-center text-white text-sm font-bold"
              style={{ backgroundColor: agent.appearance.shirt_color }}
            >
              {agent.name.charAt(0)}
            </div>
          )}
          <div>
            <h3 className="text-foreground font-semibold">{agent.name}</h3>
            <p className="text-muted-foreground text-sm">{agent.role}</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground text-lg leading-none"
        >
          &times;
        </button>
      </div>

      <div className="deco-divider my-3" />

      <div className="space-y-2 text-sm">
        <div>
          <span className="text-muted-foreground">{t("agent.action")}: </span>
          <span className="text-foreground">
            {agent.action_description || t("agent.idle")}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground">{t("agent.emotion")}: </span>
          <span className="text-foreground">
            {agent.emotion || t("agent.neutral")}
          </span>
        </div>
        {agent.chatting_with && (
          <div>
            <span className="text-muted-foreground">
              {t("agent.talkingTo")}:{" "}
            </span>
            <span className="text-foreground">{agent.chatting_with}</span>
          </div>
        )}

        {/* Schedule section */}
        {hasSchedule && (
          <>
            <div className="deco-divider my-2" />
            <button
              onClick={() => setShowSchedule(!showSchedule)}
              className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors w-full text-left"
            >
              <span className="text-xs">{showSchedule ? "▾" : "▸"}</span>
              <span className="text-xs font-medium uppercase tracking-wider">
                {t("agent.schedule")}
              </span>
            </button>

            {showSchedule && (
              <div className="space-y-1.5 pl-2 border-l border-border/50">
                {agent.current_schedule_item && (
                  <div className="flex items-start gap-2">
                    <span className="text-[10px] text-amber-400 font-bold mt-0.5 shrink-0">
                      ▶
                    </span>
                    <span className="text-foreground text-xs">
                      {agent.current_schedule_item}
                    </span>
                  </div>
                )}
                {agent.upcoming_schedule?.map((item, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="text-[10px] text-muted-foreground mt-0.5 shrink-0">
                      ○
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {item.activity}
                      <span className="text-[10px] ml-1 opacity-60">
                        ({item.duration}m)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="flex items-center gap-2 mt-2">
          <div
            className="w-4 h-4 rounded-full border border-border"
            style={{ backgroundColor: agent.appearance.shirt_color }}
          />
          <span className="text-muted-foreground text-xs">
            {agent.is_player_controlled ? t("agent.yours") : t("agent.ai")}
          </span>
        </div>
      </div>
    </div>
  );
}
