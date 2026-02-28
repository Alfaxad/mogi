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

      // Uses context.createRoom which also sets the WS room code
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
      // Uses context.joinRoom which also sets the WS room code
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
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-5xl font-bold text-blue-gradient mb-2 tracking-tight">
            {t("app.title")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t("app.tagline")}
          </p>

          {/* Language toggle */}
          <div className="flex items-center justify-center gap-2 mt-4">
            {(["en", "ja"] as Locale[]).map((loc) => (
              <button
                key={loc}
                onClick={() => setLocale(loc)}
                className={`px-3 py-1 text-xs rounded-md transition ${
                  locale === loc
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {t(`lang.${loc}`)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-6 text-sm animate-slideInUp">
            {error}
          </div>
        )}

        {/* Step: Mode Selection */}
        {step === "mode" && (
          <div className="animate-slideInUp">
            <h2 className="text-lg font-semibold text-foreground mb-4">
              {t("setup.chooseMode")}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
              {(["single", "clubhouse", "coop"] as GameMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setGameMode(mode)}
                  className={`mode-card text-left ${
                    gameMode === mode ? "selected" : ""
                  }`}
                >
                  <div className="text-2xl mb-2">{MODE_ICONS[mode]}</div>
                  <h3 className="text-foreground font-semibold text-sm">
                    {t(`mode.${mode}`)}
                  </h3>
                  <p className="text-muted-foreground text-xs mt-1">
                    {t(`mode.${mode}.desc`)}
                  </p>
                </button>
              ))}
            </div>

            {/* Co-op: join room option */}
            {gameMode === "coop" && (
              <div className="mb-6 p-4 rounded-xl border border-border bg-card">
                <div className="flex items-center gap-3 mb-3">
                  <button
                    onClick={() => setIsJoining(false)}
                    className={`text-xs px-3 py-1.5 rounded-md transition ${
                      !isJoining
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {t("setup.createRoom")}
                  </button>
                  <button
                    onClick={() => setIsJoining(true)}
                    className={`text-xs px-3 py-1.5 rounded-md transition ${
                      isJoining
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-muted-foreground"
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
                      className="flex-1 text-foreground text-sm rounded-lg px-3 py-2 font-mono tracking-widest"
                    />
                    <button
                      onClick={handleJoin}
                      disabled={joinCode.length < 6 || loading}
                      className="bg-primary hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground text-primary-foreground text-sm px-4 py-2 rounded-lg transition btn-glow"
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
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-xl transition btn-glow"
              >
                {t("general.next")}
              </button>
            )}
          </div>
        )}

        {/* Step: Scenario Selection */}
        {step === "scenario" && (
          <div className="animate-slideInUp">
            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={() => setStep("mode")}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                &larr; {t("general.back")}
              </button>
              <h2 className="text-lg font-semibold text-foreground">
                {t("setup.chooseScenario")}
              </h2>
            </div>

            <div className="space-y-3 mb-6">
              {scenarios.length === 0 && (
                <p className="text-muted-foreground text-sm text-center py-8">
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
                  className={`w-full text-left p-4 rounded-xl border transition ${
                    selectedScenario?.id === scenario.id
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:border-muted-foreground/30"
                  }`}
                >
                  <h3 className="text-foreground font-semibold">
                    {scenario.name}
                  </h3>
                  <p className="text-muted-foreground text-sm mt-1">
                    {scenario.description}
                  </p>
                  <div className="flex gap-1 mt-2 flex-wrap">
                    {scenario.default_agents.map((a) => (
                      <span
                        key={a.name}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground"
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
              className="w-full bg-primary hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground text-primary-foreground font-semibold py-3 rounded-xl transition btn-glow"
            >
              {t("general.next")}
            </button>
          </div>
        )}

        {/* Step: Agent Selection */}
        {step === "agent" && selectedScenario && (
          <div className="animate-slideInUp">
            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={() => setStep("scenario")}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                &larr; {t("general.back")}
              </button>
              <h2 className="text-lg font-semibold text-foreground">
                {gameMode === "clubhouse"
                  ? t("setup.chooseScenario")
                  : t("setup.chooseAgent")}
              </h2>
            </div>

            {gameMode !== "clubhouse" && (
              <div className="grid grid-cols-2 gap-3 mb-6">
                {selectedScenario.default_agents.map((agent) => (
                  <button
                    key={agent.name}
                    onClick={() => setSelectedAgent(agent.name)}
                    className={`text-left p-4 rounded-xl border transition ${
                      selectedAgent === agent.name
                        ? "border-primary bg-primary/5"
                        : "border-border bg-card hover:border-muted-foreground/30"
                    }`}
                  >
                    <p className="text-foreground text-sm font-semibold">
                      {agent.name}
                    </p>
                    <p className="text-muted-foreground text-xs mt-0.5">
                      {agent.role}
                    </p>
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {agent.personality.traits.slice(0, 3).map((trait) => (
                        <span
                          key={trait}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground"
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
              <p className="text-xs text-muted-foreground mb-4">
                A room code will be generated for others to join.
              </p>
            )}

            <button
              onClick={handleCreateAndStart}
              disabled={
                loading ||
                (gameMode !== "clubhouse" && !selectedAgent)
              }
              className="w-full bg-primary hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground text-primary-foreground font-semibold py-3 rounded-xl transition btn-glow"
            >
              {loading ? t("setup.creating") : t("setup.start")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
