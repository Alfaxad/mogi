"use client";

import React, { useEffect, useState } from "react";
import type { ScenarioSummary, Locale, RoomInfo } from "@/types/simulation";
import { useTranslation } from "@/i18n/useTranslation";
import { useSimulation } from "@/context/SimulationContext";
import { API_BASE } from "@/lib/config";
import { getProfilePath } from "@/components/game/characterMap";

interface ScenarioSetupProps {
  onStart: (roomInfo: RoomInfo, playerAgent: string | null, locale: Locale) => void;
}

/* ── Constants ── */

const ROOM_SPRITES: Record<string, string[]> = {
  late_night_show: [
    "Latoya_Williams", "Tom_Moreno", "Maria_Lopez", "Ryan_Park",
    "Jennifer_Moore", "Giorgio_Rossi", "John_Lin", "Carmen_Ortiz",
    "Sam_Moore", "Isabella_Rodriguez",
  ],
  science_salon: [
    "Ayesha_Khan", "Adam_Smith", "Tamara_Taylor", "Klaus_Mueller",
    "Mei_Lin", "Francisco_Lopez", "Jane_Moreno", "Rajiv_Patel",
    "Abigail_Chen", "Carlos_Gomez",
  ],
  pitch_room: [
    "Mei_Lin", "Sam_Moore", "Ayesha_Khan", "Klaus_Mueller",
    "Latoya_Williams", "Wolfgang_Schulz", "Yuriko_Yamamoto",
    "Tom_Moreno", "Jennifer_Moore", "Rajiv_Patel",
  ],
  culture_club: [
    "Isabella_Rodriguez", "Eddy_Lin", "Carmen_Ortiz", "Francisco_Lopez",
    "Latoya_Williams", "John_Lin", "Jane_Moreno", "Hailey_Johnson",
    "Ryan_Park", "Maria_Lopez",
  ],
  game_night: [
    "Giorgio_Rossi", "Abigail_Chen", "Tom_Moreno", "Tamara_Taylor",
    "Carlos_Gomez", "Mei_Lin", "Arthur_Burton", "Carmen_Ortiz",
    "Sam_Moore", "Hailey_Johnson",
  ],
};

const ROOM_ICONS: Record<string, string> = {
  late_night_show: "\uD83C\uDFA4\uFE0F",
  science_salon: "\uD83D\uDD2C",
  pitch_room: "\uD83D\uDCA1",
  culture_club: "\uD83C\uDFA8",
  game_night: "\uD83C\uDFB2",
};

const ROOM_TAGS: Record<string, string> = {
  late_night_show: "Trending",
  science_salon: "Popular",
  pitch_room: "Live",
  culture_club: "New",
  game_night: "Fun",
};

/* Speaker dots now use sprite profile images instead of colored initials */

/* ── Sub-components ── */

function Cloud({ top, left, width, height, opacity, delay }: {
  top: string; left: string; width: number; height: number; opacity: number; delay: number;
}) {
  return (
    <div
      className="absolute cloud-shape pointer-events-none"
      style={{
        top, left, width, height, opacity,
        animation: `cloudFloat ${18 + delay}s ease-in-out infinite`,
        animationDelay: `${-delay}s`,
      }}
    />
  );
}

function SpeakerDot({ name, index }: { name: string; index: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getProfilePath(name)}
      alt=""
      className="rounded-full object-cover border-[2px] border-white flex-shrink-0"
      style={{
        width: 28, height: 28,
        marginLeft: index > 0 ? -5 : 0,
        position: "relative",
        zIndex: 10 - index,
      }}
    />
  );
}

/* ── Main Component ── */

export default function ScenarioSetup({ onStart }: ScenarioSetupProps) {
  const [locale, setLocale] = useState<Locale>("en");
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { createRoom } = useSimulation();
  const t = useTranslation(locale);

  useEffect(() => {
    fetch(`${API_BASE}/api/scenarios`)
      .then((r) => r.json())
      .then((data) => {
        const list: ScenarioSummary[] = data.scenarios || [];
        setScenarios(list);
      })
      .catch(() => setError(t("setup.backendError")));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnterRoom = async () => {
    if (!selectedId) return;
    setLoading(true);
    setError("");
    try {
      const roomInfo = await createRoom("clubhouse", selectedId, null, locale);
      onStart(roomInfo, null, locale);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create room");
    } finally {
      setLoading(false);
    }
  };

  const getName = (s: ScenarioSummary) =>
    locale === "ja" && s.name_ja ? s.name_ja : s.name;
  const getDesc = (s: ScenarioSummary) =>
    locale === "ja" && s.description_ja ? s.description_ja : s.description;

  const selectedScenario = scenarios.find(s => s.id === selectedId);

  return (
    <div className="min-h-screen relative overflow-hidden" style={{ background: "#2B8BBE" }}>
      {/* Sky gradient */}
      <div className="absolute inset-0 hero-gradient" />

      {/* Sun glow */}
      <div className="absolute sun-glow pointer-events-none" style={{ top: -60, right: -40, width: 400, height: 400 }} />

      {/* Floating clouds */}
      <Cloud top="3%" left="2%" width={260} height={55} opacity={0.7} delay={0} />
      <Cloud top="8%" left="55%" width={380} height={70} opacity={0.55} delay={8} />
      <Cloud top="18%" left="15%" width={200} height={40} opacity={0.45} delay={4} />
      <Cloud top="12%" left="75%" width={220} height={50} opacity={0.6} delay={12} />
      <Cloud top="28%" left="60%" width={300} height={55} opacity={0.35} delay={6} />
      <Cloud top="6%" left="35%" width={340} height={65} opacity={0.5} delay={15} />

      {/* Bottom cloud bank */}
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden pointer-events-none" style={{ height: 180, zIndex: 2 }}>
        {/* Background layer */}
        <div className="absolute bottom-[-20px]" style={{ left: "-10%", right: "-10%", height: 160 }}>
          {[0, 180, 360, 540, 720].map((x, i) => (
            <div key={`bg-${i}`} className="absolute cloud-bank-bg" style={{
              bottom: (i % 2) * 15,
              left: `${x / 7.2}%`,
              width: 280 + (i % 3) * 60,
              height: 100 + (i % 2) * 30,
            }} />
          ))}
        </div>
        {/* Foreground layer */}
        <div className="absolute bottom-[-30px]" style={{ left: "-5%", right: "-5%", height: 120 }}>
          {[60, 200, 400, 600].map((x, i) => (
            <div key={`fg-${i}`} className="absolute cloud-bank-fg" style={{
              bottom: -10 + (i % 2) * 10,
              left: `${x / 7}%`,
              width: 320 + (i % 2) * 80,
              height: 110 + (i % 3) * 20,
            }} />
          ))}
        </div>
        {/* Solid white base */}
        <div className="absolute bottom-0 left-0 right-0 bg-white" style={{ height: 40 }} />
      </div>

      {/* ══ Content ══ */}
      <div className="relative px-6" style={{ zIndex: 5, maxWidth: 620, margin: "0 auto" }}>
        {/* Hero */}
        <div
          className="text-center"
          style={{
            paddingTop: 36, paddingBottom: 36,
            animation: "fadeDown 1s cubic-bezier(0.22,1,0.36,1) 0.1s both",
          }}
        >
          <h1
            className="text-white font-bold italic"
            style={{
              fontFamily: "var(--font-display), Georgia, serif",
              fontSize: 64,
              margin: "0 0 4px 0",
              letterSpacing: "-0.025em",
              lineHeight: 1,
            }}
          >
            {t("app.title")}
          </h1>
          <p
            className="text-white/85"
            style={{ fontSize: 15.5, marginTop: 12, fontWeight: 400, letterSpacing: "0.01em" }}
          >
            {t("app.tagline")}
          </p>

          {/* Language toggle */}
          <div
            className="inline-flex mt-7 rounded-3xl"
            style={{
              background: "rgba(255,255,255,0.15)",
              backdropFilter: "blur(10px)",
              padding: 3,
              border: "1px solid rgba(255,255,255,0.15)",
            }}
          >
            {(["en", "ja"] as Locale[]).map((loc) => (
              <button
                key={loc}
                onClick={() => setLocale(loc)}
                className="border-none rounded-3xl cursor-pointer transition-all duration-300"
                style={{
                  fontSize: 13,
                  fontWeight: locale === loc ? 600 : 400,
                  color: locale === loc ? "#2B8BBE" : "rgba(255,255,255,0.8)",
                  background: locale === loc ? "#fff" : "transparent",
                  padding: "7px 20px",
                  textTransform: "capitalize",
                }}
              >
                {t(`lang.${loc}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Divider label */}
        <div
          className="flex items-center gap-3.5 mb-4 pt-1"
          style={{ animation: "fadeDown 0.8s 0.25s both" }}
        >
          <span
            className="text-white italic"
            style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: 19, fontWeight: 500 }}
          >
            {t("setup.todaysRooms")}
          </span>
          <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.2)" }} />
          <div className="flex items-center gap-1.5">
            <div
              className="rounded-full animate-gentlePulse"
              style={{ width: 7, height: 7, background: "#7FE0C6", animation: "gentlePulse 2.5s ease-in-out infinite" }}
            />
            <span
              className="uppercase"
              style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.7)", letterSpacing: "0.06em" }}
            >
              {scenarios.length} {t("setup.live")}
            </span>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/20 border border-red-400/30 text-white p-3 mb-4 text-sm rounded-xl animate-fadeIn">
            {error}
          </div>
        )}

        {/* Room Cards */}
        <div className="flex flex-col gap-2.5 pb-4">
          {scenarios.length === 0 && !error && (
            <p className="text-white/30 text-sm text-center py-12">{t("setup.noScenarios")}</p>
          )}
          {scenarios.map((scenario, i) => {
            const sprites = ROOM_SPRITES[scenario.id] || [];
            const isSelected = selectedId === scenario.id;
            const icon = ROOM_ICONS[scenario.id] || "\uD83D\uDD0A";
            const tag = ROOM_TAGS[scenario.id] || "";

            return (
              <button
                key={scenario.id}
                onClick={() => setSelectedId(isSelected ? "" : scenario.id)}
                className={`room-card w-full text-left ${isSelected ? "selected" : ""}`}
                style={{
                  padding: "16px 20px",
                  animationName: "slideUp",
                  animationDuration: "0.65s",
                  animationTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
                  animationFillMode: "both",
                  animationDelay: `${0.15 + i * 0.08}s`,
                }}
              >
                {/* Top row: icon + name + tag */}
                <div className="flex justify-between items-center" style={{ marginBottom: 6 }}>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex items-center justify-center rounded-[8px] transition-colors duration-300"
                      style={{
                        width: 34, height: 34,
                        background: isSelected ? "#E07A5F" : "#F0EDE8",
                        fontSize: 17,
                      }}
                    >
                      {icon}
                    </div>
                    <h3
                      className="font-bold"
                      style={{
                        fontFamily: "var(--font-display), Georgia, serif",
                        fontSize: 17,
                        color: "#1A2B3C",
                        margin: 0,
                        letterSpacing: "-0.01em",
                        lineHeight: 1.2,
                      }}
                    >
                      {getName(scenario)}
                    </h3>
                  </div>
                  {tag && (
                    <span
                      className="uppercase rounded-full transition-all duration-300"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: isSelected ? "#E07A5F" : "#8E9BAA",
                        background: isSelected ? "rgba(224,122,95,0.08)" : "rgba(0,0,0,0.03)",
                        padding: "4px 10px",
                        letterSpacing: "0.06em",
                      }}
                    >
                      {tag}
                    </span>
                  )}
                </div>

                {/* Description */}
                <p
                  className="leading-relaxed"
                  style={{ fontSize: 13, color: "#6B7B8D", margin: "0 0 10px 0", paddingLeft: 44 }}
                >
                  {getDesc(scenario)}
                </p>

                {/* Speakers row */}
                <div className="flex justify-between items-center" style={{ paddingLeft: 44 }}>
                  <div className="flex items-center">
                    {sprites.slice(0, 10).map((sprite, si) => (
                      <SpeakerDot key={si} name={sprite} index={si} />
                    ))}
                  </div>
                  <span style={{ fontSize: 12.5, color: "#A0ABB5", fontWeight: 500 }}>
                    {scenario.agent_count} {t("setup.voices")}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* CTA Button */}
        <div
          className="text-center"
          style={{ paddingTop: 8, paddingBottom: 100, animation: "slideUp 0.7s 0.6s both" }}
        >
          <button
            onClick={handleEnterRoom}
            disabled={!selectedId || loading}
            className="inline-flex items-center gap-2.5 rounded-full border-none cursor-pointer transition-all duration-400"
            style={{
              padding: "16px 36px",
              background: selectedId ? "#fff" : "rgba(255,255,255,0.85)",
              color: "#1A2B3C",
              fontSize: 15,
              fontWeight: 600,
              boxShadow: selectedId
                ? "0 8px 30px rgba(0,0,0,0.12)"
                : "0 2px 12px rgba(0,0,0,0.06)",
              opacity: selectedId ? 1 : 0.7,
              letterSpacing: "0.005em",
            }}
          >
            {loading
              ? t("setup.creating")
              : selectedId && selectedScenario
                ? `${t("setup.enterRoom")} — ${getName(selectedScenario)}`
                : t("setup.selectRoom")}
            <span
              className="inline-flex transition-transform duration-300"
              style={{ transform: selectedId ? "translateX(2px)" : "translateX(0)" }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
