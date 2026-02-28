/** i18n string maps for English and Japanese */

export type Locale = "en" | "ja";

const strings: Record<Locale, Record<string, string>> = {
  en: {
    // App
    "app.title": "Mogi",
    "app.subtitle": "AI Social Simulation",
    "app.tagline": "Real-time interactive collaboration between humans & AI agents",

    // Setup — Mode
    "setup.chooseMode": "Choose Game Mode",
    "mode.single": "Single Player",
    "mode.single.desc": "Advise one agent while others act autonomously",
    "mode.clubhouse": "Clubhouse",
    "mode.clubhouse.desc": "Watch and listen as AI agents converse with voice",
    "mode.coop": "Co-op",
    "mode.coop.desc": "Multiple players each advise their own agent",

    // Setup — Language
    "setup.chooseLanguage": "Language",
    "lang.en": "English",
    "lang.ja": "Japanese",

    // Setup — Room
    "setup.room": "Room",
    "setup.createRoom": "Create Room",
    "setup.joinRoom": "Join Room",
    "setup.roomCode": "Room Code",
    "setup.enterCode": "Enter 6-character code",
    "setup.join": "Join",

    // Setup — Scenario
    "setup.chooseScenario": "Choose a Scenario",
    "setup.noScenarios": "No scenarios available",

    // Setup — Agent
    "setup.chooseAgent": "Choose Your Agent",
    "setup.skipAgent": "Skip (watch mode)",

    // Setup — Start
    "setup.start": "Start Simulation",
    "setup.creating": "Creating...",
    "setup.joining": "Joining...",
    "setup.backendError": "Could not connect to backend. Is it running?",

    // HUD
    "hud.day": "Day",
    "hud.tick": "Tick",
    "hud.pause": "Pause",
    "hud.play": "Play",
    "hud.speed": "Speed",

    // Chat
    "chat.title": "Advisor Chat",
    "chat.noAgent": "No agent selected",
    "chat.placeholder": "Advise your agent...",
    "chat.send": "Send",
    "chat.empty": "Send advice to your agent...",

    // Agent Panel
    "agent.action": "Action",
    "agent.emotion": "Emotion",
    "agent.talkingTo": "Talking to",
    "agent.yours": "Your Agent",
    "agent.ai": "AI Agent",
    "agent.idle": "Idle",
    "agent.neutral": "neutral",

    // General
    "general.close": "Close",
    "general.back": "Back",
    "general.next": "Next",
    "general.error": "Error",
  },

  ja: {
    // App
    "app.title": "Mogi",
    "app.subtitle": "AI \u793E\u4F1A\u30B7\u30DF\u30E5\u30EC\u30FC\u30B7\u30E7\u30F3",
    "app.tagline": "\u4EBA\u9593\u3068AI\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u306E\u30EA\u30A2\u30EB\u30BF\u30A4\u30E0\u30A4\u30F3\u30BF\u30E9\u30AF\u30C6\u30A3\u30D6\u30B3\u30E9\u30DC\u30EC\u30FC\u30B7\u30E7\u30F3",

    // Setup — Mode
    "setup.chooseMode": "\u30B2\u30FC\u30E0\u30E2\u30FC\u30C9\u3092\u9078\u629E",
    "mode.single": "\u30B7\u30F3\u30B0\u30EB\u30D7\u30EC\u30A4\u30E4\u30FC",
    "mode.single.desc": "\u4E00\u4EBA\u306E\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u306B\u52A9\u8A00\u3057\u3001\u4ED6\u306F\u81EA\u5F8B\u7684\u306B\u884C\u52D5",
    "mode.clubhouse": "\u30AF\u30E9\u30D6\u30CF\u30A6\u30B9",
    "mode.clubhouse.desc": "AI\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u304C\u97F3\u58F0\u3067\u4F1A\u8A71\u3059\u308B\u306E\u3092\u8074\u304F",
    "mode.coop": "\u5354\u529B\u30D7\u30EC\u30A4",
    "mode.coop.desc": "\u8907\u6570\u306E\u30D7\u30EC\u30A4\u30E4\u30FC\u304C\u305D\u308C\u305E\u308C\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u306B\u52A9\u8A00",

    // Setup — Language
    "setup.chooseLanguage": "\u8A00\u8A9E",
    "lang.en": "English",
    "lang.ja": "\u65E5\u672C\u8A9E",

    // Setup — Room
    "setup.room": "\u30EB\u30FC\u30E0",
    "setup.createRoom": "\u30EB\u30FC\u30E0\u4F5C\u6210",
    "setup.joinRoom": "\u30EB\u30FC\u30E0\u53C2\u52A0",
    "setup.roomCode": "\u30EB\u30FC\u30E0\u30B3\u30FC\u30C9",
    "setup.enterCode": "6\u6841\u306E\u30B3\u30FC\u30C9\u3092\u5165\u529B",
    "setup.join": "\u53C2\u52A0",

    // Setup — Scenario
    "setup.chooseScenario": "\u30B7\u30CA\u30EA\u30AA\u3092\u9078\u629E",
    "setup.noScenarios": "\u30B7\u30CA\u30EA\u30AA\u304C\u3042\u308A\u307E\u305B\u3093",

    // Setup — Agent
    "setup.chooseAgent": "\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u3092\u9078\u629E",
    "setup.skipAgent": "\u30B9\u30AD\u30C3\u30D7\uFF08\u89B3\u5BDF\u30E2\u30FC\u30C9\uFF09",

    // Setup — Start
    "setup.start": "\u30B7\u30DF\u30E5\u30EC\u30FC\u30B7\u30E7\u30F3\u958B\u59CB",
    "setup.creating": "\u4F5C\u6210\u4E2D...",
    "setup.joining": "\u53C2\u52A0\u4E2D...",
    "setup.backendError": "\u30D0\u30C3\u30AF\u30A8\u30F3\u30C9\u306B\u63A5\u7D9A\u3067\u304D\u307E\u305B\u3093",

    // HUD
    "hud.day": "\u65E5",
    "hud.tick": "\u30C6\u30A3\u30C3\u30AF",
    "hud.pause": "\u4E00\u6642\u505C\u6B62",
    "hud.play": "\u518D\u751F",
    "hud.speed": "\u901F\u5EA6",

    // Chat
    "chat.title": "\u30A2\u30C9\u30D0\u30A4\u30B6\u30FC\u30C1\u30E3\u30C3\u30C8",
    "chat.noAgent": "\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u672A\u9078\u629E",
    "chat.placeholder": "\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u306B\u52A9\u8A00...",
    "chat.send": "\u9001\u4FE1",
    "chat.empty": "\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8\u306B\u30A2\u30C9\u30D0\u30A4\u30B9\u3092\u9001\u308A\u307E\u3057\u3087\u3046...",

    // Agent Panel
    "agent.action": "\u884C\u52D5",
    "agent.emotion": "\u611F\u60C5",
    "agent.talkingTo": "\u4F1A\u8A71\u4E2D",
    "agent.yours": "\u3042\u306A\u305F\u306E\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8",
    "agent.ai": "AI\u30A8\u30FC\u30B8\u30A7\u30F3\u30C8",
    "agent.idle": "\u5F85\u6A5F\u4E2D",
    "agent.neutral": "\u5E73\u5E38",

    // General
    "general.close": "\u9589\u3058\u308B",
    "general.back": "\u623B\u308B",
    "general.next": "\u6B21\u3078",
    "general.error": "\u30A8\u30E9\u30FC",
  },
};

export default strings;
