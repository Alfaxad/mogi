"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { useSimulation } from "@/context/SimulationContext";
import { useTranslation } from "@/i18n/useTranslation";
import { getProfilePath } from "@/components/game/characterMap";

interface ChatMessage {
  id: string;
  sender: "human" | "agent";
  text: string;
  timestamp: string;
}

export default function ChatSidebar() {
  const { agents, playerAgent, sendAdvisorMessage, events, time, locale, gameMode } =
    useSimulation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastProcessedRef = useRef(0);
  const t = useTranslation(locale);

  const agent = playerAgent ? agents[playerAgent] : null;

  // Process events for chat responses
  useEffect(() => {
    const newEvents = events.slice(lastProcessedRef.current);
    lastProcessedRef.current = events.length;

    for (const event of newEvents) {
      if (event.type === "chat_response" && event.agent_id === playerAgent) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            sender: "agent",
            text: (event.response as string) || "...",
            timestamp: time,
          },
        ]);
      }
    }
  }, [events, playerAgent, time]);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || !playerAgent) return;
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        sender: "human",
        text: input,
        timestamp: time,
      },
    ]);
    sendAdvisorMessage(playerAgent, input);
    setInput("");
  };

  // In clubhouse mode, hide the chat sidebar
  if (gameMode === "clubhouse") {
    return null;
  }

  return (
    <div className="w-80 bg-sidebar border-l border-sidebar-border flex flex-col h-full">
      {/* Agent status */}
      <div className="p-3 border-b border-border deco-border">
        <div className="flex items-center gap-2">
          {agent?.sprite_character && (
            <div className="w-8 h-[42px] rounded overflow-hidden border border-border/50 bg-black/20 shrink-0">
              <Image
                src={getProfilePath(agent.sprite_character)}
                alt={agent.name}
                width={32}
                height={42}
                className="w-full h-full object-cover"
                style={{ imageRendering: "pixelated" }}
              />
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-sidebar-foreground truncate">
              {agent ? `${agent.name} — ${agent.role}` : t("chat.noAgent")}
            </h3>
            {agent && (
              <div className="text-xs text-muted-foreground">
                <p className="truncate">{agent.action_description || t("agent.idle")}</p>
                <p className="text-muted-foreground/60">
                  {t("agent.emotion")}: {agent.emotion || t("agent.neutral")}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2">
        {messages.length === 0 && (
          <p className="text-muted-foreground text-xs text-center mt-8">
            {t("chat.empty")}
          </p>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === "human" ? "justify-end" : "justify-start"} gap-1.5`}
          >
            {/* Agent profile thumbnail */}
            {msg.sender === "agent" && agent?.sprite_character && (
              <div className="w-7 h-[36px] rounded overflow-hidden border border-border/30 bg-black/20 shrink-0 mt-0.5">
                <Image
                  src={getProfilePath(agent.sprite_character)}
                  alt={agent.name}
                  width={28}
                  height={36}
                  className="w-full h-full object-cover"
                  style={{ imageRendering: "pixelated" }}
                />
              </div>
            )}
            <div
              className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                msg.sender === "human"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              <p>{msg.text}</p>
              <span className="text-[10px] opacity-50">{msg.timestamp}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="p-3 border-t border-border">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder={t("chat.placeholder")}
            className="flex-1 text-foreground text-sm rounded-lg px-3 py-2"
          />
          <button
            onClick={handleSend}
            className="bg-primary hover:bg-primary/90 text-primary-foreground text-sm px-3 py-2 rounded-lg transition btn-glow"
          >
            {t("chat.send")}
          </button>
        </div>
      </div>
    </div>
  );
}
