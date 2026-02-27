"use client";

import React, { useState, useRef, useEffect } from "react";
import { useSimulation } from "@/context/SimulationContext";

interface ChatMessage {
  id: string;
  sender: "human" | "agent";
  text: string;
  timestamp: string;
}

export default function ChatSidebar() {
  const { agents, playerAgent, sendAdvisorMessage, events, time } =
    useSimulation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastProcessedRef = useRef(0);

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

  return (
    <div className="w-80 bg-gray-900 border-l border-gray-700 flex flex-col h-full">
      {/* Agent status */}
      <div className="p-3 border-b border-gray-700">
        <h3 className="text-sm font-semibold text-white">
          {agent ? `${agent.name} — ${agent.role}` : "No agent selected"}
        </h3>
        {agent && (
          <div className="mt-1 text-xs text-gray-400">
            <p>{agent.action_description || "Idle"}</p>
            <p className="text-gray-500">
              Feeling: {agent.emotion || "neutral"}
            </p>
          </div>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2">
        {messages.length === 0 && (
          <p className="text-gray-500 text-xs text-center mt-8">
            Send advice to your agent...
          </p>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === "human" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                msg.sender === "human"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-700 text-gray-200"
              }`}
            >
              <p>{msg.text}</p>
              <span className="text-[10px] opacity-50">{msg.timestamp}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="p-3 border-t border-gray-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="Advise your agent..."
            className="flex-1 bg-gray-800 text-white text-sm rounded-lg px-3 py-2 border border-gray-600 focus:border-blue-500 focus:outline-none"
          />
          <button
            onClick={handleSend}
            className="bg-blue-600 hover:bg-blue-500 text-white text-sm px-3 py-2 rounded-lg"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
