"use client";

import React, { useMemo, useCallback, useEffect } from "react";
import { useSimulation } from "@/context/SimulationContext";
import { useTranslation } from "@/i18n/useTranslation";
import { getProfilePath } from "@/components/game/characterMap";
import ClubhouseTranscript from "./ClubhouseTranscript";
import type { AgentState } from "@/types/simulation";

/* ── Color palette for avatar fallbacks ── */
const AVATAR_COLORS = [
  "#D4856A", "#8FBDD3", "#7A9E7E", "#C9A36B", "#A3849E",
  "#B5866A", "#5B9AAF", "#D4A07A", "#8B9EB5", "#9E8A7A",
];

/* ─────────────── Speaker Circle ─────────────── */

interface SpeakerCircleProps {
  agent: AgentState;
  index: number;
  isSpeaking: boolean;
  isModerator?: boolean;
  isHighlighted?: boolean;
}

function SpeakerCircle({ agent, index, isSpeaking, isModerator, isHighlighted }: SpeakerCircleProps) {
  const profileSrc = agent.sprite_character
    ? getProfilePath(agent.sprite_character)
    : null;
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const initials = (agent.display_name || agent.name).split(" ").map(n => n[0]).join("").slice(0, 2);

  return (
    <div className="flex flex-col items-center gap-2" style={{ width: 88 }}>
      <div className="relative">
        {/* Speaking ring animations */}
        {isSpeaking && (
          <>
            <div
              className="absolute rounded-full"
              style={{
                inset: -5,
                border: isHighlighted ? "2px solid #E07A5F" : "2px solid rgba(127,224,198,0.5)",
                animation: "speakingPulse 2s ease-in-out infinite",
              }}
            />
            <div
              className="absolute rounded-full"
              style={{
                inset: -10,
                border: isHighlighted ? "1.5px solid rgba(224,122,95,0.3)" : "1.5px solid rgba(127,224,198,0.2)",
                animation: "speakingPulse 2s ease-in-out infinite",
                animationDelay: "0.3s",
              }}
            />
          </>
        )}

        {/* Avatar */}
        <div
          className="rounded-full overflow-hidden flex items-center justify-center transition-all duration-400"
          style={{
            width: 64, height: 64,
            border: isHighlighted
              ? "3px solid #E07A5F"
              : isSpeaking
                ? "3px solid rgba(127,224,198,0.6)"
                : "3px solid rgba(255,255,255,0.15)",
            boxShadow: isSpeaking
              ? "0 4px 20px rgba(0,0,0,0.15)"
              : "0 2px 8px rgba(0,0,0,0.08)",
          }}
        >
          {profileSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profileSrc}
              alt={agent.display_name || agent.name}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center text-white font-bold"
              style={{ background: `linear-gradient(145deg, ${color}, ${color}dd)`, fontSize: 19 }}
            >
              {initials}
            </div>
          )}
        </div>

        {/* Status dot when speaking */}
        {isSpeaking && (
          <div
            className="absolute rounded-full border-[2.5px] border-white"
            style={{
              bottom: 2, right: 2,
              width: 14, height: 14,
              background: isHighlighted ? "#E07A5F" : "#7FE0C6",
              boxShadow: "0 1px 4px rgba(0,0,0,0.15)",
            }}
          />
        )}

        {/* Emotion badge */}
        {agent.action_emoji && (
          <div
            className="absolute flex items-center justify-center bg-white border border-black/5 rounded-full"
            style={{ bottom: -2, left: -2, width: 22, height: 22, fontSize: 11, zIndex: 10 }}
          >
            {agent.action_emoji}
          </div>
        )}

        {/* HOST badge */}
        {isModerator && (
          <div
            className="absolute px-1 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider bg-blue-500/80 text-white"
            style={{ top: -4, right: -4, zIndex: 10 }}
          >
            HOST
          </div>
        )}
      </div>

      {/* Name + role */}
      <div className="text-center" style={{ maxWidth: 84 }}>
        <p
          className="font-semibold leading-tight truncate"
          style={{
            fontSize: 12.5,
            color: isHighlighted ? "#E07A5F" : "#fff",
          }}
        >
          {agent.display_name || agent.name}
        </p>
        <p className="truncate" style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", marginTop: 2 }}>
          {agent.role_display || agent.role}
        </p>
      </div>
    </div>
  );
}

/* ─────────────── Main ClubhouseView ─────────────── */

export default function ClubhouseView() {
  const {
    world,
    agents,
    time,
    day,
    tick,
    events,
    running,
    speed,
    connected,
    locale,
    audioManager,
    currentSpeaker,
    startSimulation,
    stopSimulation,
    setSpeed,
  } = useSimulation();

  const t = useTranslation(locale);

  const agentList = useMemo(() => Object.values(agents), [agents]);

  // Extract current topic
  const currentTopic = useMemo(() => {
    const moderatorEvents = events.filter(e => e.type === "moderator_message");
    if (moderatorEvents.length > 0) {
      const latest = moderatorEvents[moderatorEvents.length - 1];
      return (latest as Record<string, unknown>).topic_hint as string || "";
    }
    return "";
  }, [events]);

  const isSpeaking = useCallback(
    (agent: AgentState) =>
      currentSpeaker === agent.name || currentSpeaker === agent.id || currentSpeaker === agent.display_name,
    [currentSpeaker]
  );

  // Keep audio manager volume accessible
  useEffect(() => {
    audioManager.volume = 1;
    audioManager.muted = false;
  }, [audioManager]);

  // Find the currently speaking agent for the header label
  const currentSpeakerAgent = useMemo(() => {
    if (!currentSpeaker) return null;
    return agentList.find(
      a => a.name === currentSpeaker || a.id === currentSpeaker || a.display_name === currentSpeaker
    ) || null;
  }, [currentSpeaker, agentList]);

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: "#F7F4F0" }}>
      {/* ═══ Sky Header ═══ */}
      <div
        className="relative overflow-hidden shrink-0"
        style={{
          background: "linear-gradient(180deg, #1E7DB5 0%, #2B8BBE 30%, #4A9FCC 60%, #7EC0E0 85%, #B8DAE8 100%)",
          paddingBottom: 40,
        }}
      >
        {/* Clouds in sky */}
        <div className="absolute cloud-shape pointer-events-none" style={{
          top: "5%", left: "3%", width: 200, height: 40, opacity: 0.5,
          animation: "cloudFloat 20s ease-in-out infinite",
        }} />
        <div className="absolute cloud-shape pointer-events-none" style={{
          top: "12%", right: "8%", width: 280, height: 55, opacity: 0.4,
          animation: "cloudFloat 28s ease-in-out infinite", animationDelay: "-8s",
        }} />
        <div className="absolute cloud-shape pointer-events-none" style={{
          top: "35%", left: "25%", width: 160, height: 35, opacity: 0.3,
          animation: "cloudFloat 24s ease-in-out infinite", animationDelay: "-4s",
        }} />

        {/* Top bar */}
        <div
          className="flex justify-between items-center relative"
          style={{ padding: "18px 28px", zIndex: 2, animation: "fadeDown 0.6s both" }}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex items-center gap-2">
              <div
                className="rounded-full"
                style={{
                  width: 10, height: 10,
                  background: "#FF6B6B",
                  boxShadow: "0 0 8px rgba(255,107,107,0.5)",
                  animation: "speakingPulse 1.5s ease-in-out infinite",
                }}
              />
              <span className="text-white font-bold uppercase" style={{ fontSize: 11.5, letterSpacing: "0.08em" }}>
                {t("clubhouse.live")}
              </span>
            </div>
            <div style={{ width: 1, height: 16, background: "rgba(255,255,255,0.2)" }} />
            <div>
              <h2
                className="text-white font-bold"
                style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: 18, lineHeight: 1.2 }}
              >
                {world?.name || t("app.title")}
              </h2>
              <p style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 1 }}>
                {t("hud.day")} {day} &mdash; {time} &middot; {agentList.length} {t("clubhouse.speakers")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Speed control */}
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className="border-none rounded-md cursor-pointer transition-all"
                  style={{
                    fontSize: 11,
                    fontWeight: speed === s ? 700 : 500,
                    color: speed === s ? "#2B8BBE" : "rgba(255,255,255,0.6)",
                    background: speed === s ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.12)",
                    padding: "3px 8px",
                  }}
                >
                  {s}x
                </button>
              ))}
            </div>

            {/* Play / Pause */}
            <button
              onClick={() => { audioManager.unlockAudioContext(); running ? stopSimulation() : startSimulation(); }}
              className="flex items-center justify-center rounded-full border-none cursor-pointer transition-all"
              style={{
                width: 34, height: 34,
                background: "rgba(255,255,255,0.2)",
                backdropFilter: "blur(8px)",
                border: "1px solid rgba(255,255,255,0.2)",
              }}
            >
              {running ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff">
                  <polygon points="6,4 20,12 6,20" />
                </svg>
              )}
            </button>

            {/* Connection status */}
            <div className="flex items-center gap-1.5">
              <div className="rounded-full" style={{ width: 8, height: 8, background: connected ? "#7FE0C6" : "#FF6B6B" }} />
              <span style={{ fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,0.7)" }}>
                {t("hud.tick")} {tick}
              </span>
            </div>
          </div>
        </div>

        {/* Now speaking indicator */}
        {currentSpeakerAgent && (
          <div
            className="flex items-center gap-2.5 mx-7 mb-2 px-3.5 py-2 rounded-xl"
            style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.1)" }}
          >
            <div className="flex-shrink-0 rounded-full overflow-hidden" style={{ width: 26, height: 26 }}>
              {currentSpeakerAgent.sprite_character ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={getProfilePath(currentSpeakerAgent.sprite_character)}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center text-white font-bold"
                  style={{ fontSize: 9, background: AVATAR_COLORS[0] }}
                >
                  {(currentSpeakerAgent.display_name || currentSpeakerAgent.name).slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <p className="text-white/90" style={{ fontSize: 12, margin: 0 }}>
              <span className="font-semibold">{currentSpeakerAgent.display_name || currentSpeakerAgent.name}</span>
              <span className="text-white/60 ml-1.5">{t("clubhouse.speakingNow")}</span>
            </p>
          </div>
        )}

        {/* Topic indicator */}
        {currentTopic && (
          <div
            className="mx-7 mb-3 px-4 py-2 rounded-xl"
            style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.15)" }}
          >
            <p className="text-white/80" style={{ fontSize: 12 }}>
              <span className="font-medium">{t("clubhouse.topic")}:</span> {currentTopic}
            </p>
          </div>
        )}

        {/* Speaker grid */}
        <div className="relative px-7 pt-4" style={{ zIndex: 2 }}>
          <div
            className="flex justify-center gap-2 mb-2"
            style={{ animation: "fadeIn 0.8s 0.2s both" }}
          >
            {agentList.slice(0, 5).map((agent, i) => (
              <SpeakerCircle
                key={agent.id}
                agent={agent}
                index={i}
                isSpeaking={isSpeaking(agent)}
                isHighlighted={isSpeaking(agent) && i === 0}
              />
            ))}
          </div>
          {agentList.length > 5 && (
            <div
              className="flex justify-center gap-2"
              style={{ animation: "fadeIn 0.8s 0.35s both" }}
            >
              {agentList.slice(5, 10).map((agent, i) => (
                <SpeakerCircle
                  key={agent.id}
                  agent={agent}
                  index={i + 5}
                  isSpeaking={isSpeaking(agent)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Cloud bank transition to warm body */}
        <div className="absolute left-0 right-0 overflow-hidden" style={{ bottom: -2, height: 60 }}>
          {[0, 150, 320, 500, 680].map((x, i) => (
            <div key={i} className="absolute cloud-bank-transition" style={{
              bottom: -15 + (i % 2) * 8,
              left: `${x / 8}%`,
              width: 240 + (i % 3) * 50,
              height: 60 + (i % 2) * 15,
            }} />
          ))}
          <div className="absolute bottom-0 left-0 right-0" style={{ height: 15, background: "#F7F4F0" }} />
        </div>
      </div>

      {/* ═══ Transcript Body ═══ */}
      <section className="flex-1 min-h-0 flex flex-col" style={{ background: "#F7F4F0" }}>
        {/* Transcript label */}
        <div
          className="flex items-center gap-2.5 pt-1 pb-2"
          style={{ padding: "4px 28px 8px", animation: "fadeIn 0.6s 0.4s both" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8E9EAD" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span
            className="font-medium italic uppercase"
            style={{
              fontFamily: "var(--font-display), Georgia, serif",
              fontSize: 14,
              color: "#8E9EAD",
              letterSpacing: "0.08em",
            }}
          >
            {t("clubhouse.transcript")}
          </span>
          <div className="flex-1 h-px" style={{ background: "rgba(0,0,0,0.06)" }} />
        </div>

        <div className="flex-1 min-h-0 overflow-hidden px-4 pb-4">
          <ClubhouseTranscript events={events} agents={agents} time={time} />
        </div>
      </section>
    </div>
  );
}
