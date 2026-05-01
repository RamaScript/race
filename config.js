export const firebaseConfig = {
  apiKey: "AIzaSyByC7K0KzcO8FBS7UxT_FhJThMyWfi96kg",
  authDomain: "copy-paste-bf7d0.firebaseapp.com",
  projectId: "copy-paste-bf7d0",
  storageBucket: "copy-paste-bf7d0.firebasestorage.app",
  messagingSenderId: "120635726260",
  appId: "1:120635726260:web:b25b2f0f31b8ae6a3b7ae1",
};

export const APP_CONFIG = {
  collection: "notes",
  prefix: "race-",
  maxPlayers: 5,
  countdownMs: 5000,
  finishWindowMs: 15000,
  heartbeatMs: 8000,
  staleMs: 90000,
  syncThrottleMs: 180,
  splashMs: 1500,
  fileMode: typeof location !== "undefined" && location.protocol === "file:",
};

export const QUICK_CHAT = [
  "Ready?",
  "I am ready",
  "Start now",
  "One minute",
  "Good luck",
];

export const CREATE_DEFAULTS = {
  length: "medium",
  paragraphCount: 2,
  difficulty: "medium",
};

export const ROOM_OPTION_SETS = {
  lengths: ["short", "medium", "long"],
  paragraphCounts: [1, 2, 3, 4],
  difficulties: ["easy", "medium", "hard"],
};

export const PROMPTS = [
  {
    title: "Velocity 01",
    difficulty: "easy",
    text: "Fast teams do not panic when the pace gets high. They keep their eyes on the line, trust their rhythm, and clean up small mistakes before those mistakes slow down the finish.",
  },
  {
    title: "Velocity 02",
    difficulty: "medium",
    text: "Typing races reward control as much as speed. If you stay relaxed, read ahead, and move with steady confidence, your accuracy remains high and your final time keeps getting better.",
  },
  {
    title: "Velocity 03",
    difficulty: "medium",
    text: "A strong start feels exciting, but a smooth middle usually decides the winner. Stay focused through every word, keep your hands light, and let precision build the momentum for you.",
  },
  {
    title: "Velocity 04",
    difficulty: "hard",
    text: "Good racers notice the next phrase before they need it. That small habit reduces hesitation, protects accuracy, and helps every sentence flow like one clean movement toward the finish line.",
  },
  {
    title: "Velocity 05",
    difficulty: "hard",
    text: "Pressure changes the way people type. The best response is not to rush harder, but to stay calm, trust the pattern of the text, and avoid turning one mistake into three more.",
  },
  {
    title: "Velocity 06",
    difficulty: "medium",
    text: "Every race tells a simple story: read clearly, type cleanly, and recover quickly. The winner is often the person who loses the least time after a slip instead of the person who hammers hardest.",
  },
  {
    title: "Velocity 07",
    difficulty: "easy",
    text: "Speed looks flashy on the board, but consistency is the quieter skill that keeps a racer dangerous. Clean entries, stable pacing, and smart corrections are what carry a run to first place.",
  },
  {
    title: "Velocity 08",
    difficulty: "easy",
    text: "Racing with friends turns a plain paragraph into a live contest. The shared text is identical for everyone, so the real difference comes from focus, timing, and how smoothly each player handles pressure.",
  },
];

export const LANE_COLORS = [
  "var(--lane-1)",
  "var(--lane-2)",
  "var(--lane-3)",
  "var(--lane-4)",
  "var(--lane-5)",
];
