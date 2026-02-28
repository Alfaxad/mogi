"use client";

import React from "react";
import { useSimulation } from "@/context/SimulationContext";
import { useTranslation } from "@/i18n/useTranslation";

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

  if (!agent) return null;

  return (
    <div className="absolute bottom-4 left-4 w-72 glass-panel rounded-xl p-4 shadow-xl panel-enter">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-foreground font-semibold">{agent.name}</h3>
          <p className="text-muted-foreground text-sm">{agent.role}</p>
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
