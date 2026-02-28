"use client";

import React, { useEffect, useState } from "react";
import type { ScenarioTemplate, GameMode, Locale, RoomInfo } from "@/types/simulation";
import { useTranslation } from "@/i18n/useTranslation";
import { useSimulation } from "@/context/SimulationContext";

interface ScenarioSetupProps {
  onStart: (roomInfo: RoomInfo, playerAgent: string | null, locale: Locale) => void;
}

type Step = "mode" | "scenario" | "agent";

const MODE_ICONS: Record<GameMode, string> = {
  single: "\u{1F3AE}",
  clubhouse: "\u{1F399}\uFE0F",
  coop: "\u{1F91D}",
};

export default function ScenarioSetup({ onStart }: ScenarioSetupProps) {
  const [step, setStep] = useState<Step>("mode");
  const [gameMode, setGameMode] = useState<GameMode>("single");
  const [locale, setLocale] = useState<Locale>("en");
  const [scenarios, setScenarios] = useState<ScenarioTemplate[]>([]);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioTemplate | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [joinCode, setJoinCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { createRoom, joinRoom } = useSimulation();
  const t = useTranslation(locale);

  // Fetch scenarios
  useEffect(() => {
    fetch("/api/scenarios")
      .then((r) => r.json())
      .then((data) => {
        const ids = data.scenarios || [];
        Promise.all(
          ids.map((s: { id: string }) =>
            fetch(`/api/scenarios/${s.id}`).then((r) => r.json())
          )
        ).then(setScenarios);
      })
      .catch(() => setError(t("setup.backendError")));
  }, [t]);

  const handleCreateAndStart = async () => {
    if (!selectedScenario) return;
    setLoading(true);
    setError("");

    try {
      const agentName =
        gameMode === "clubhouse" ? null : selectedAgent || null;
      const roomInfo = await createRoom(gameMode, selectedScenario.id, agentName, locale);
      onStart(roomInfo, agentName, locale);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setLoading(true);
    setError("");

    try {
      const roomInfo = await joinRoom(joinCode.toUpperCase());
      onStart(roomInfo, null, locale);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen hero-gradient flex items-center justify-center p-8">
      <div className="max-w-2xl w-full animate-fadeIn">
        {/* Header — isometric-city style: large serif, light weight, wide tracking */}
        <div className="text-center mb-12">
          <h1
            className="text-7xl sm:text-8xl font-light tracking-wider text-white/90 mb-3"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            {t("app.title")}
          </h1>
          <p className="text-white/50 text-sm font-light tracking-wide">
            {t("app.tagline")}
          </p>

          {/* Language toggle — sharp corners */}
          <div className="flex items-center justify-center gap-2 mt-6">
            {(["en", "ja"] as Locale[]).map((loc) => (
              <button
                key={loc}
                onClick={() => setLocale(loc)}
                className={`px-4 py-1.5 text-xs tracking-wide transition-all duration-300 ${
                  locale === loc
                    ? "bg-white/15 text-white/90 border border-white/25"
                    : "bg-transparent text-white/40 border border-white/10 hover:bg-white/5 hover:text-white/60"
                }`}
              >
                {t(`lang.${loc}`)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-300 p-3 mb-6 text-sm font-light animate-fadeIn">
            {error}
          </div>
        )}

        {/* Step: Mode Selection */}
        {step === "mode" && (
          <div className="animate-fadeIn">
            <h2
              className="text-xl font-light tracking-wide text-white/80 mb-6"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              {t("setup.chooseMode")}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
              {(["single", "clubhouse", "coop"] as GameMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setGameMode(mode)}
                  className={`text-left p-6 transition-all duration-300 ${
                    gameMode === mode
                      ? "bg-white/10 border border-white/25"
                      : "bg-white/[0.03] border border-white/10 hover:bg-white/[0.07] hover:border-white/20"
                  }`}
                >
                  <div className="text-2xl mb-3">{MODE_ICONS[mode]}</div>
                  <h3 className="text-white/90 font-medium text-sm tracking-wide">
                    {t(`mode.${mode}`)}
                  </h3>
                  <p className="text-white/40 text-xs mt-1 font-light leading-relaxed">
                    {t(`mode.${mode}.desc`)}
                  </p>
                </button>
              ))}
            </div>

            {/* Co-op: join room option */}
            {gameMode === "coop" && (
              <div className="mb-6 p-5 border border-white/10 bg-white/[0.03]">
                <div className="flex items-center gap-3 mb-4">
                  <button
                    onClick={() => setIsJoining(false)}
                    className={`text-xs px-4 py-1.5 tracking-wide transition-all duration-300 ${
                      !isJoining
                        ? "bg-white/15 text-white/90 border border-white/25"
                        : "bg-transparent text-white/40 border border-white/10"
                    }`}
                  >
                    {t("setup.createRoom")}
                  </button>
                  <button
                    onClick={() => setIsJoining(true)}
                    className={`text-xs px-4 py-1.5 tracking-wide transition-all duration-300 ${
                      isJoining
                        ? "bg-white/15 text-white/90 border border-white/25"
                        : "bg-transparent text-white/40 border border-white/10"
                    }`}
                  >
                    {t("setup.joinRoom")}
                  </button>
                </div>

                {isJoining && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase().slice(0, 6))
                      }
                      placeholder={t("setup.enterCode")}
                      maxLength={6}
                      className="flex-1 bg-white/5 text-white/90 text-sm px-4 py-2.5 border border-white/15 font-mono tracking-[0.3em] placeholder:text-white/25 focus:border-white/30 focus:bg-white/[0.07]"
                    />
                    <button
                      onClick={handleJoin}
                      disabled={joinCode.length < 6 || loading}
                      className="bg-white/10 hover:bg-white/20 disabled:bg-white/5 disabled:text-white/20 text-white/90 text-sm px-5 py-2.5 border border-white/20 transition-all duration-300 tracking-wide font-light"
                    >
                      {loading ? t("setup.joining") : t("setup.join")}
                    </button>
                  </div>
                )}
              </div>
            )}

            {(!isJoining || gameMode !== "coop") && (
              <button
                onClick={() => setStep("scenario")}
                className="w-full bg-white/10 hover:bg-white/20 text-white/90 font-light py-4 text-lg tracking-wide border border-white/20 transition-all duration-300"
              >
                {t("general.next")}
              </button>
            )}
          </div>
        )}

        {/* Step: Scenario Selection */}
        {step === "scenario" && (
          <div className="animate-fadeIn">
            <div className="flex items-center gap-4 mb-6">
              <button
                onClick={() => setStep("mode")}
                className="text-white/30 hover:text-white/60 text-sm font-light tracking-wide transition-all duration-300"
              >
                &larr; {t("general.back")}
              </button>
              <h2
                className="text-xl font-light tracking-wide text-white/80"
                style={{ fontFamily: "var(--font-display), Georgia, serif" }}
              >
                {t("setup.chooseScenario")}
              </h2>
            </div>

            <div className="space-y-3 mb-8">
              {scenarios.length === 0 && (
                <p className="text-white/30 text-sm text-center py-12 font-light">
                  {t("setup.noScenarios")}
                </p>
              )}
              {scenarios.map((scenario) => (
                <button
                  key={scenario.id}
                  onClick={() => {
                    setSelectedScenario(scenario);
                    if (scenario.default_agents.length > 0) {
                      setSelectedAgent(
                        scenario.default_agents[
                          scenario.default_agents.length - 1
                        ].name
                      );
                    }
                  }}
                  className={`w-full text-left p-5 border transition-all duration-300 ${
                    selectedScenario?.id === scenario.id
                      ? "bg-white/10 border-white/25"
                      : "bg-white/[0.03] border-white/10 hover:bg-white/[0.07] hover:border-white/20"
                  }`}
                >
                  <h3
                    className="text-white/90 font-medium tracking-wide"
                    style={{ fontFamily: "var(--font-display), Georgia, serif" }}
                  >
                    {scenario.name}
                  </h3>
                  <p className="text-white/40 text-sm mt-1.5 font-light leading-relaxed">
                    {scenario.description}
                  </p>
                  <div className="flex gap-1.5 mt-3 flex-wrap">
                    {scenario.default_agents.map((a) => (
                      <span
                        key={a.name}
                        className="text-[10px] px-2 py-0.5 bg-white/5 text-white/50 border border-white/10 tracking-wide"
                      >
                        {a.name}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            <button
              onClick={() => setStep("agent")}
              disabled={!selectedScenario}
              className="w-full bg-white/10 hover:bg-white/20 disabled:bg-white/[0.03] disabled:text-white/20 disabled:border-white/5 text-white/90 font-light py-4 text-lg tracking-wide border border-white/20 transition-all duration-300"
            >
              {t("general.next")}
            </button>
          </div>
        )}

        {/* Step: Agent Selection */}
        {step === "agent" && selectedScenario && (
          <div className="animate-fadeIn">
            <div className="flex items-center gap-4 mb-6">
              <button
                onClick={() => setStep("scenario")}
                className="text-white/30 hover:text-white/60 text-sm font-light tracking-wide transition-all duration-300"
              >
                &larr; {t("general.back")}
              </button>
              <h2
                className="text-xl font-light tracking-wide text-white/80"
                style={{ fontFamily: "var(--font-display), Georgia, serif" }}
              >
                {gameMode === "clubhouse"
                  ? t("setup.chooseScenario")
                  : t("setup.chooseAgent")}
              </h2>
            </div>

            {gameMode !== "clubhouse" && (
              <div className="grid grid-cols-2 gap-3 mb-8">
                {selectedScenario.default_agents.map((agent) => (
                  <button
                    key={agent.name}
                    onClick={() => setSelectedAgent(agent.name)}
                    className={`text-left p-5 border transition-all duration-300 ${
                      selectedAgent === agent.name
                        ? "bg-white/10 border-white/25"
                        : "bg-white/[0.03] border-white/10 hover:bg-white/[0.07] hover:border-white/20"
                    }`}
                  >
                    <p
                      className="text-white/90 text-sm font-medium tracking-wide"
                      style={{ fontFamily: "var(--font-display), Georgia, serif" }}
                    >
                      {agent.name}
                    </p>
                    <p className="text-white/40 text-xs mt-0.5 font-light">
                      {agent.role}
                    </p>
                    <div className="flex gap-1.5 mt-3 flex-wrap">
                      {agent.personality.traits.slice(0, 3).map((trait) => (
                        <span
                          key={trait}
                          className="text-[10px] px-2 py-0.5 bg-white/5 text-white/40 border border-white/10 tracking-wide"
                        >
                          {trait}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {gameMode === "coop" && (
              <p className="text-xs text-white/30 mb-4 font-light tracking-wide">
                A room code will be generated for others to join.
              </p>
            )}

            <button
              onClick={handleCreateAndStart}
              disabled={
                loading ||
                (gameMode !== "clubhouse" && !selectedAgent)
              }
              className="w-full bg-white/10 hover:bg-white/20 disabled:bg-white/[0.03] disabled:text-white/20 disabled:border-white/5 text-white/90 font-light py-4 text-lg tracking-wide border border-white/20 transition-all duration-300"
            >
              {loading ? t("setup.creating") : t("setup.start")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
