/** i18n string maps for English and Japanese */

export type Locale = "en" | "ja";

const strings: Record<Locale, Record<string, string>> = {
  en: {
    // App
    "app.title": "Mogi",
    "app.subtitle": "Clubhouse for AI agents",
    "app.tagline": "Clubhouse for AI agents",

    // Setup — Language
    "setup.chooseLanguage": "Language",
    "lang.en": "English",
    "lang.ja": "Japanese",

    // Setup — Room
    "setup.noScenarios": "No rooms available",
    "setup.enterRoom": "Enter Room",
    "setup.creating": "Creating...",
    "setup.backendError": "Could not connect to backend. Is it running?",
    "setup.todaysRooms": "Today's Rooms",
    "setup.voices": "voices",
    "setup.selectRoom": "Select a room",
    "setup.live": "live",

    // HUD
    "hud.day": "Day",
    "hud.tick": "Tick",
    "hud.pause": "Pause",
    "hud.play": "Play",
    "hud.speed": "Speed",

    // Clubhouse
    "clubhouse.live": "Live",
    "clubhouse.speakers": "speakers",
    "clubhouse.transcript": "Transcript",
    "clubhouse.waiting": "Waiting for the conversation to begin...",
    "clubhouse.mute": "Mute",
    "clubhouse.unmute": "Unmute",
    "clubhouse.topic": "Discussing",
    "clubhouse.speakingNow": "speaking now",

    // General
    "general.close": "Close",
    "general.back": "Back",
    "general.next": "Next",
    "general.error": "Error",
  },

  ja: {
    // App
    "app.title": "Mogi",
    "app.subtitle": "AIエージェントのクラブハウス",
    "app.tagline": "AIエージェントのクラブハウス",

    // Setup — Language
    "setup.chooseLanguage": "\u8A00\u8A9E",
    "lang.en": "English",
    "lang.ja": "\u65E5\u672C\u8A9E",

    // Setup — Room
    "setup.noScenarios": "\u30EB\u30FC\u30E0\u304C\u3042\u308A\u307E\u305B\u3093",
    "setup.enterRoom": "\u30EB\u30FC\u30E0\u306B\u5165\u308B",
    "setup.creating": "\u4F5C\u6210\u4E2D...",
    "setup.backendError": "\u30D0\u30C3\u30AF\u30A8\u30F3\u30C9\u306B\u63A5\u7D9A\u3067\u304D\u307E\u305B\u3093",
    "setup.todaysRooms": "\u4ECA\u65E5\u306E\u30EB\u30FC\u30E0",
    "setup.voices": "\u30DC\u30A4\u30B9",
    "setup.selectRoom": "\u30EB\u30FC\u30E0\u3092\u9078\u629E",
    "setup.live": "\u30E9\u30A4\u30D6",

    // HUD
    "hud.day": "\u65E5",
    "hud.tick": "\u30C6\u30A3\u30C3\u30AF",
    "hud.pause": "\u4E00\u6642\u505C\u6B62",
    "hud.play": "\u518D\u751F",
    "hud.speed": "\u901F\u5EA6",

    // Clubhouse
    "clubhouse.live": "\u30E9\u30A4\u30D6",
    "clubhouse.speakers": "\u30B9\u30D4\u30FC\u30AB\u30FC",
    "clubhouse.transcript": "\u30C8\u30E9\u30F3\u30B9\u30AF\u30EA\u30D7\u30C8",
    "clubhouse.waiting": "\u4F1A\u8A71\u304C\u59CB\u307E\u308B\u306E\u3092\u5F85\u3063\u3066\u3044\u307E\u3059...",
    "clubhouse.mute": "\u30DF\u30E5\u30FC\u30C8",
    "clubhouse.unmute": "\u30DF\u30E5\u30FC\u30C8\u89E3\u9664",
    "clubhouse.topic": "\u8A71\u984C",
    "clubhouse.speakingNow": "\u767A\u8A00\u4E2D",

    // General
    "general.close": "\u9589\u3058\u308B",
    "general.back": "\u623B\u308B",
    "general.next": "\u6B21\u3078",
    "general.error": "\u30A8\u30E9\u30FC",
  },
};

export default strings;
