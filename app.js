import { APP_CONFIG, CREATE_DEFAULTS } from "./config.js";
import { arrayUnion, db, onSnapshot, roomRef, runTransaction, updateDoc } from "./firebase.js";
import { refs, renderApp, toast } from "./ui.js";
import {
  byLane,
  buildRaceBundle,
  clamp,
  countCorrectChars,
  createChatMessage,
  formatDuration,
  formatPercent,
  getCurrentParagraph,
  getOrCreatePlayerId,
  getRoomParagraphs,
  getRoomTotalChars,
  nextLane,
  normalizeName,
  normalizeRoomSettings,
  playerRecord,
  pruneStalePlayers,
  randCode,
  randomFallbackName,
  round2,
  settingsLabel,
  sortChatMessages,
  wait,
} from "./utils.js";

const state = {
  splashDone: false,
  playerId: getOrCreatePlayerId(),
  name: localStorage.getItem("raceboard-player-name") || randomFallbackName(),
  joinCode: "",
  chatDraft: "",
  roomCode: null,
  room: null,
  roomUnsub: null,
  heartbeatTimer: null,
  clockTimer: null,
  promotingCountdown: false,
  finalizingRace: false,
  prevStatus: "idle",
  roundKey: "",
  lastSyncAt: 0,
  createOptionsOpen: false,
  createSettings: normalizeRoomSettings(CREATE_DEFAULTS),
  live: emptyLive(),
  busy: {
    create: false,
    join: false,
    ready: false,
    start: false,
    leave: false,
    sendChat: false,
    newRound: false,
  },
};

bindEvents();
bootstrap();

async function bootstrap() {
  refs.nameInput.value = state.name;
  refs.joinCodeInput.value = state.joinCode;
  refs.chatInput.value = state.chatDraft;

  addLog("App booted.", "boot");
  if (APP_CONFIG.fileMode) {
    addLog(
      "Running in file preview. Room code flow works here. Direct links can come later on localhost or hosting.",
      "boot",
    );
  }

  render();
  await wait(APP_CONFIG.splashMs);
  state.splashDone = true;
  addLog("Splash complete. Gateway screen ready.", "boot");
  render();
}

function bindEvents() {
  refs.nameInput.addEventListener("input", () => {
    state.name = refs.nameInput.value;
  });

  refs.nameInput.addEventListener("change", persistName);
  refs.nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (currentScreen() === "gateway") {
        if (state.createOptionsOpen) {
          createRoom();
        } else {
          openCreateOptions();
        }
      }
    }
  });

  refs.joinCodeInput.addEventListener("input", () => {
    refs.joinCodeInput.value = refs.joinCodeInput.value.replace(/\D/g, "").slice(0, 4);
    state.joinCode = refs.joinCodeInput.value;
  });

  refs.joinCodeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      joinRoom();
    }
  });

  refs.createRoomBtn.addEventListener("click", () => {
    if (state.createOptionsOpen) {
      closeCreateOptions();
    } else {
      openCreateOptions();
    }
  });
  refs.closeCreateOptionsBtn.addEventListener("click", closeCreateOptions);
  refs.confirmCreateBtn.addEventListener("click", createRoom);
  refs.joinRoomBtn.addEventListener("click", joinRoom);

  bindChoiceGroup("roomLengthOptions", "length", (value) => value);
  bindChoiceGroup("roomParagraphCountOptions", "paragraphCount", (value) => Number(value));
  bindChoiceGroup("roomDifficultyOptions", "difficulty", (value) => value);

  refs.copyLobbyCodeBtn.addEventListener("click", copyRoomCode);
  refs.copyRaceCodeBtn.addEventListener("click", copyRoomCode);
  refs.leaveLobbyBtn.addEventListener("click", () => leaveRoom(false));
  refs.leaveRaceBtn.addEventListener("click", () => leaveRoom(false));

  refs.readyBtn.addEventListener("click", toggleReady);
  refs.startRaceBtn.addEventListener("click", startRace);
  refs.successNewRoundBtn.addEventListener("click", newRound);
  refs.successLobbyBtn.addEventListener("click", () => leaveRoom(true)); // Re-joins implicitly
  refs.successLeaveBtn.addEventListener("click", () => leaveRoom(false));

  refs.chatInput.addEventListener("input", () => {
    state.chatDraft = refs.chatInput.value;
  });

  refs.chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendChat(state.chatDraft);
    }
  });

  refs.sendChatBtn.addEventListener("click", () => sendChat(state.chatDraft));
  refs.quickChatChips.addEventListener("click", (event) => {
    const button = event.target.closest("[data-quick-chat]");
    if (!button) return;
    sendChat(button.dataset.quickChat || "");
  });

  refs.raceInput.addEventListener("keydown", onRaceKeydown);
  refs.raceInput.addEventListener("input", onRaceInput);
  refs.raceInput.addEventListener("paste", (event) => {
    if (state.room?.status === "racing") {
      event.preventDefault();
      toast("Paste is disabled during the race.", "warning");
      addLog("Paste blocked during race.", "race");
    }
  });

  ["click", "keyup", "focus"].forEach((name) => {
    refs.raceInput.addEventListener(name, keepCaretAtEnd);
  });
}

function openCreateOptions() {
  state.createOptionsOpen = true;
  addLog("Advanced create options opened.", "room");
  render();
  setTimeout(() => {
    const node = refs.roomLengthOptions || document.getElementById("roomLengthOptions");
    node?.querySelector(".choice-pill.is-active")?.focus();
  }, 40);
}

function closeCreateOptions() {
  state.createOptionsOpen = false;
  render();
}

function bindChoiceGroup(nodeId, key, parseValue) {
  const node = refs[nodeId] || document.getElementById(nodeId);
  if (!node) {
    addLog("Choice group missing: " + nodeId, "room");
    return;
  }

  node.addEventListener("click", (event) => {
    const button = event.target.closest("[data-value]");
    if (!button || button.disabled) return;
    updateCreateSettings({ [key]: parseValue(button.dataset.value) });
  });
}

function updateCreateSettings(partial) {
  state.createSettings = normalizeRoomSettings({
    ...state.createSettings,
    ...partial,
  });
  addLog("Create settings updated.", "room", state.createSettings);
  render();
}

async function createRoom() {
  if (busyAny()) return;
  const name = ensureName();
  if (!name) return;

  await withBusy("create", async () => {
    addLog("Creating a new room...", "room", state.createSettings);
    await leaveRoom(true);

    const bundle = buildRaceBundle(state.createSettings);

    for (let attempt = 0; attempt < 18; attempt += 1) {
      const code = randCode();
      const ref = roomRef(code);
      const now = Date.now();
      const roomData = {
        code,
        createdAt: now,
        createdBy: state.playerId,
        createdByName: name,
        status: "lobby",
        settings: bundle.settings,
        prompt: bundle.paragraphs[0] || "",
        promptSegments: bundle.paragraphs,
        promptLabel: bundle.label,
        promptSourceTitles: bundle.sourceTitles,
        totalChars: bundle.totalChars,
        round: 1,
        maxPlayers: APP_CONFIG.maxPlayers,
        countdownEndsAt: null,
        raceStartedAt: null,
        finishWindowEndsAt: null,
        finishedAt: null,
        winnerId: null,
        winnerName: null,
        chat: [],
        players: {
          [state.playerId]: playerRecord({
            id: state.playerId,
            name,
            lane: 1,
            ready: true,
            now,
          }),
        },
      };

      try {
        await runTransactionWithDb(async (transaction) => {
          const snap = await transaction.get(ref);
          if (snap.exists()) {
            const existing = snap.data();
            const reusable =
              existing?.status === "closed" ||
              !Object.keys(pruneStalePlayers(existing?.players, now)).length;
            if (!reusable) {
              throw new Error("collision");
            }
          }
          transaction.set(ref, roomData);
        });

        state.createOptionsOpen = false;
        subscribeRoom(code);
        toast("Room " + code + " created.", "success");
        addLog("Room " + code + " created successfully.", "room", bundle);
        return;
      } catch (error) {
        if (error.message !== "collision") {
          toast("Could not create room.", "error");
          addLog("Room creation failed.", "room", error);
          return;
        }
      }
    }

    toast("Could not reserve a code. Try again.", "error");
    addLog("Code generation exhausted after multiple attempts.", "room");
  });
}

async function joinRoom() {
  if (busyAny()) return;
  const name = ensureName();
  if (!name) return;

  const code = String(state.joinCode || refs.joinCodeInput.value || "").trim();
  if (!/^\d{4}$/.test(code)) {
    toast("Enter a valid 4-digit code.", "warning");
    addLog("Join blocked because the code was invalid.", "room");
    return;
  }

  await withBusy("join", async () => {
    addLog("Joining room " + code + "...", "room");
    await leaveRoom(true);

    try {
      await runTransactionWithDb(async (transaction) => {
        const ref = roomRef(code);
        const snap = await transaction.get(ref);
        if (!snap.exists()) {
          throw new Error("Room not found.");
        }

        const room = snap.data();
        if (room.status !== "lobby") {
          throw new Error("That room is not accepting joins right now.");
        }

        const now = Date.now();
        const players = pruneStalePlayers(room.players, now);
        const existing = players[state.playerId];

        if (!existing && Object.keys(players).length >= APP_CONFIG.maxPlayers) {
          throw new Error("Room is full. Max 5 racers.");
        }

        const lane = existing?.lane || nextLane(players);
        players[state.playerId] = {
          ...(existing ||
            playerRecord({
              id: state.playerId,
              name,
              lane,
              ready: false,
              now,
            })),
          id: state.playerId,
          name,
          lane,
          ready: false,
          lastActiveAt: now,
        };

        transaction.update(ref, {
          players,
          updatedAt: now,
        });
      });

      subscribeRoom(code);
      toast("Joined room " + code + ".", "success");
      addLog("Joined room " + code + ".", "room");
    } catch (error) {
      toast(error.message || "Could not join room.", "error");
      addLog("Join failed for room " + code + ".", "room", error);
    }
  });
}

async function toggleReady() {
  if (busyAny()) return;
  if (!state.roomCode || !state.room) return;

  if (state.room.status !== "lobby") {
    toast("Ready is only available in the lobby.", "warning");
    return;
  }

  const self = state.room.players?.[state.playerId];
  if (!self) return;

  await withBusy("ready", async () => {
    const nextReady = !self.ready;
    addLog(nextReady ? "Sending ready state..." : "Turning ready state off...", "room");

    try {
      await updateDoc(roomRef(state.roomCode), {
        ["players." + state.playerId + ".ready"]: nextReady,
        ["players." + state.playerId + ".name"]: normalizeName(state.name),
        ["players." + state.playerId + ".lastActiveAt"]: Date.now(),
      });

      addLog(nextReady ? "You are ready." : "You are no longer ready.", "room");
    } catch (error) {
      toast("Could not update ready state.", "error");
      addLog("Ready update failed.", "room", error);
    }
  });
}

async function startRace() {
  if (busyAny()) return;
  if (!state.roomCode || !state.room) return;

  await withBusy("start", async () => {
    addLog("Attempting to start the race...", "room");

    try {
      await runTransactionWithDb(async (transaction) => {
        const ref = roomRef(state.roomCode);
        const snap = await transaction.get(ref);
        if (!snap.exists()) {
          throw new Error("Room not found.");
        }

        const room = snap.data();
        if (room.createdBy !== state.playerId) {
          throw new Error("Only the host can start the race.");
        }

        if (room.status !== "lobby") {
          throw new Error("The room is not in lobby mode.");
        }

        const now = Date.now();
        const players = pruneStalePlayers(room.players, now);
        const racers = Object.values(players);

        if (!racers.length) {
          throw new Error("No racers are in the room.");
        }

        if (racers.some((player) => !player.ready)) {
          throw new Error("Everyone must be ready first.");
        }

        const resetPlayers = {};
        racers.forEach((player) => {
          resetPlayers[player.id] = {
            ...player,
            ready: true,
            progress: 0,
            currentIndex: 0,
            attempts: 0,
            mistakes: 0,
            accuracy: 100,
            wpm: 0,
            finished: false,
            finishedAt: null,
            completionMs: null,
            lastActiveAt: now,
          };
        });

        transaction.update(ref, {
          players: resetPlayers,
          status: "countdown",
          countdownEndsAt: now + APP_CONFIG.countdownMs,
          raceStartedAt: null,
          finishWindowEndsAt: null,
          finishedAt: null,
          winnerId: null,
          winnerName: null,
          updatedAt: now,
        });
      });

      toast("Countdown started.", "success");
      addLog("Countdown started.", "race");
    } catch (error) {
      toast(error.message || "Could not start race.", "error");
      addLog("Start race failed.", "race", error);
    }
  });
}

async function newRound() {
  if (busyAny()) return;
  if (!state.roomCode || !state.room) return;

  await withBusy("newRound", async () => {
    addLog("Preparing a new round...", "race");

    try {
      await runTransactionWithDb(async (transaction) => {
        const ref = roomRef(state.roomCode);
        const snap = await transaction.get(ref);
        if (!snap.exists()) {
          throw new Error("Room not found.");
        }

        const room = snap.data();
        if (room.createdBy !== state.playerId) {
          throw new Error("Only the host can load a new round.");
        }

        const now = Date.now();
        const players = pruneStalePlayers(room.players, now);
        if (!Object.keys(players).length) {
          throw new Error("No racers left in the room.");
        }

        const bundle = buildRaceBundle(
          room.settings || CREATE_DEFAULTS,
          room.promptSourceTitles || [],
        );
        const refreshedPlayers = {};
        Object.values(players).forEach((player) => {
          refreshedPlayers[player.id] = {
            ...player,
            ready: player.id === room.createdBy,
            progress: 0,
            currentIndex: 0,
            attempts: 0,
            mistakes: 0,
            accuracy: 100,
            wpm: 0,
            finished: false,
            finishedAt: null,
            completionMs: null,
            lastActiveAt: now,
          };
        });

        transaction.update(ref, {
          players: refreshedPlayers,
          status: "lobby",
          settings: bundle.settings,
          prompt: bundle.paragraphs[0] || "",
          promptSegments: bundle.paragraphs,
          promptLabel: bundle.label,
          promptSourceTitles: bundle.sourceTitles,
          totalChars: bundle.totalChars,
          round: (room.round || 1) + 1,
          countdownEndsAt: null,
          raceStartedAt: null,
          finishWindowEndsAt: null,
          finishedAt: null,
          winnerId: null,
          winnerName: null,
          updatedAt: now,
        });
      });

      toast("New round is ready.", "success");
      addLog("New round prepared.", "race");
    } catch (error) {
      toast(error.message || "Could not create a new round.", "error");
      addLog("New round failed.", "race", error);
    }
  });
}

async function sendChat(rawText) {
  const text = String(rawText || "").trim();
  if (!text || busyAny() || !state.roomCode || !state.room) return;

  await withBusy("sendChat", async () => {
    const message = createChatMessage(state.playerId, ensureName() || state.name, text);
    addLog("Sending chat: " + text, "chat");

    try {
      await updateDoc(roomRef(state.roomCode), {
        chat: arrayUnion(message),
        updatedAt: Date.now(),
      });

      state.chatDraft = "";
      refs.chatInput.value = "";
      addLog("Chat sent.", "chat");
    } catch (error) {
      toast("Could not send chat.", "error");
      addLog("Chat send failed.", "chat", error);
    }
  });
}

async function leaveRoom(silent = false) {
  if (!state.roomCode) return;

  const roomCode = state.roomCode;
  stopRoomListeners();

  await withBusy("leave", async () => {
    addLog("Leaving room " + roomCode + "...", "room");

    try {
      await runTransactionWithDb(async (transaction) => {
        const ref = roomRef(roomCode);
        const snap = await transaction.get(ref);
        if (!snap.exists()) return;

        const room = snap.data();
        const players = { ...(room.players || {}) };
        if (!players[state.playerId]) return;

        delete players[state.playerId];
        const remaining = Object.values(players);
        const now = Date.now();

        if (!remaining.length) {
          transaction.update(ref, {
            players: {},
            createdBy: null,
            createdByName: "",
            status: "closed",
            countdownEndsAt: null,
            raceStartedAt: null,
            finishWindowEndsAt: null,
            finishedAt: now,
            updatedAt: now,
          });
          return;
        }

        let nextHostId = room.createdBy;
        let nextHostName = room.createdByName;
        if (!players[nextHostId]) {
          const fallbackHost = remaining.sort(byLane)[0];
          nextHostId = fallbackHost.id;
          nextHostName = fallbackHost.name;
        }

        transaction.update(ref, {
          players,
          createdBy: nextHostId,
          createdByName: nextHostName,
          updatedAt: now,
        });
      });
    } catch (error) {
      addLog("Leave transaction had a conflict but local room was cleared.", "room", error);
    } finally {
      clearRoomState();
      if (!silent) {
        toast("Left the room.", "info");
      }
      addLog("Room " + roomCode + " cleared locally.", "room");
    }
  });
}

function subscribeRoom(code) {
  clearRoomState(false);
  state.roomCode = code;
  state.createOptionsOpen = false;
  state.roomUnsub = onSnapshot(roomRef(code), (snapshot) => {
    if (!snapshot.exists()) {
      addLog("Room " + code + " no longer exists.", "room");
      clearRoomState();
      toast("Room no longer exists.", "warning");
      return;
    }

    const room = snapshot.data();
    if (room.status === "closed" || !room.players?.[state.playerId]) {
      addLog("This client is no longer attached to the room.", "room");
      clearRoomState();
      toast("Room closed or player removed.", "warning");
      return;
    }

    const roundKey =
      code +
      ":" +
      (room.round || 1) +
      ":" +
      (room.totalChars || 0) +
      ":" +
      String((room.promptSourceTitles || []).join("|"));

    if (roundKey !== state.roundKey) {
      resetTyping();
      state.roundKey = roundKey;
      addLog("Round context refreshed.", "room");
    }

    state.room = room;
    handleStatusTransition(room);
    render();
  });

  state.heartbeatTimer = setInterval(heartbeat, APP_CONFIG.heartbeatMs);
  state.clockTimer = setInterval(clockTick, 250);
  render();
}

function stopRoomListeners() {
  if (state.heartbeatTimer) {
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
  }

  if (state.clockTimer) {
    clearInterval(state.clockTimer);
    state.clockTimer = null;
  }

  if (state.roomUnsub) {
    state.roomUnsub();
    state.roomUnsub = null;
  }
}

function clearRoomState(renderNow = true) {
  stopRoomListeners();
  state.roomCode = null;
  state.room = null;
  state.promotingCountdown = false;
  state.finalizingRace = false;
  state.prevStatus = "idle";
  state.roundKey = "";
  resetTyping();

  if (renderNow) {
    render();
  }
}

function handleStatusTransition(room) {
  const status = room.status || "lobby";
  if (status === state.prevStatus) return;

  if (status === "countdown") {
    resetTyping();
    addLog("Countdown live.", "race");
    toast("Countdown live.", "info");
  }

  if (status === "racing") {
    resetTyping();
    addLog("Race started.", "race");
    toast("Race started. Type now.", "success");
    setTimeout(() => {
      if (state.room?.status === "racing") {
        refs.raceInput.focus();
      }
    }, 60);
  }

  if (status === "finished") {
    const winnerName = room.winnerName || "A racer";
    addLog("Race finished. Winner: " + winnerName + ".", "race");
    toast(
      room.winnerId === state.playerId ? "You won this round." : winnerName + " won the race.",
      room.winnerId === state.playerId ? "success" : "info",
      3400,
    );
  }

  state.prevStatus = status;
}

async function heartbeat() {
  if (!state.roomCode || !state.room?.players?.[state.playerId]) return;

  try {
    await updateDoc(roomRef(state.roomCode), {
      ["players." + state.playerId + ".lastActiveAt"]: Date.now(),
      ["players." + state.playerId + ".name"]: normalizeName(state.name),
    });
  } catch (error) {
    addLog("Heartbeat failed.", "sync", error);
  }
}

async function clockTick() {
  render();

  if (!state.roomCode || !state.room) return;

  if (
    state.room.status === "countdown" &&
    state.room.countdownEndsAt &&
    Date.now() >= state.room.countdownEndsAt
  ) {
    await promoteToRace();
  }

  if (state.room.status === "racing") {
    const players = getRankedPlayers();
    const allFinished = players.length > 0 && players.every((player) => player.finished);
    const finishWindowExpired =
      state.room.finishWindowEndsAt && Date.now() >= state.room.finishWindowEndsAt;

    if (allFinished || finishWindowExpired) {
      await finalizeRace();
    }
  }
}

async function promoteToRace() {
  if (!state.roomCode || state.promotingCountdown) return;

  state.promotingCountdown = true;
  try {
    await runTransactionWithDb(async (transaction) => {
      const ref = roomRef(state.roomCode);
      const snap = await transaction.get(ref);
      if (!snap.exists()) return;

      const room = snap.data();
      if (room.status !== "countdown") return;
      if (Date.now() < (room.countdownEndsAt || 0)) return;

      transaction.update(ref, {
        status: "racing",
        raceStartedAt: room.countdownEndsAt || Date.now(),
        updatedAt: Date.now(),
      });
    });
  } catch (error) {
    addLog("Countdown promotion skipped because another client already handled it.", "sync", error);
  } finally {
    state.promotingCountdown = false;
  }
}

async function finalizeRace() {
  if (!state.roomCode || state.finalizingRace) return;

  state.finalizingRace = true;
  try {
    await runTransactionWithDb(async (transaction) => {
      const ref = roomRef(state.roomCode);
      const snap = await transaction.get(ref);
      if (!snap.exists()) return;

      const room = snap.data();
      if (room.status !== "racing") return;

      const players = Object.values(room.players || {});
      const allFinished = players.length > 0 && players.every((player) => player.finished);
      const finishWindowExpired =
        room.finishWindowEndsAt && Date.now() >= room.finishWindowEndsAt;

      if (!allFinished && !finishWindowExpired) return;

      transaction.update(ref, {
        status: "finished",
        finishedAt: Date.now(),
        updatedAt: Date.now(),
      });
    });
  } catch (error) {
    addLog("Finalize race skipped because another client already handled it.", "sync", error);
  } finally {
    state.finalizingRace = false;
  }
}

function onRaceKeydown(event) {
  const room = state.room;
  if (!room || room.status !== "racing") {
    if (event.key === "Enter") event.preventDefault();
    return;
  }

  const self = room.players?.[state.playerId];
  if (!self || self.finished) {
    event.preventDefault();
    return;
  }

  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.key === "Enter") {
    event.preventDefault();
    return;
  }

  if (event.key.length === 1) {
    const paragraphs = getRoomParagraphs(room);
    const currentPrompt = paragraphs[state.live.segmentIndex] || "";
    const currentValue = refs.raceInput.value || "";

    if (!currentPrompt || currentValue.length >= currentPrompt.length) {
      event.preventDefault();
      return;
    }

    state.live.attempts += 1;
    if (event.key !== currentPrompt[currentValue.length]) {
      state.live.mistakes += 1;
    }
  }
}

function onRaceInput() {
  const room = state.room;
  if (!room || room.status !== "racing") return;

  const paragraphs = getRoomParagraphs(room);
  const currentPrompt = paragraphs[state.live.segmentIndex] || "";
  if (!currentPrompt) return;

  let typed = sanitizeRaceInput(refs.raceInput.value, currentPrompt.length);
  refs.raceInput.value = typed;
  keepCaretAtEnd();

  if (typed.length === currentPrompt.length) {
    completeCurrentParagraph(currentPrompt, typed, paragraphs.length);
    refs.raceInput.value = "";

    if (state.live.segmentIndex >= paragraphs.length) {
      syncProgress(true);
      if (!state.live.finishSent) {
        state.live.finishSent = true;
        finishPlayer(getLocalStats());
      }
      render();
      return;
    }
  }

  syncProgress();
  render();
}

function sanitizeRaceInput(value, maxLength) {
  let typed = String(value || "").replace(/\r/g, "").replace(/\n/g, " ");
  if (typed.length > maxLength) {
    typed = typed.slice(0, maxLength);
  }
  return typed;
}

function completeCurrentParagraph(prompt, typed, paragraphCount) {
  const finishedIndex = state.live.segmentIndex + 1;
  const correctChars = countCorrectChars(typed, prompt);

  state.live.completedChars += prompt.length;
  state.live.completedCorrectChars += correctChars;
  state.live.segmentIndex += 1;

  addLog(
    "Paragraph " + finishedIndex + "/" + paragraphCount + " completed.",
    "race",
    {
      correctChars,
      promptLength: prompt.length,
    },
  );
}

async function finishPlayer(stats) {
  if (!state.roomCode || !state.room) return;

  addLog("Finishing locally and locking result...", "race");
  try {
    await runTransactionWithDb(async (transaction) => {
      const ref = roomRef(state.roomCode);
      const snap = await transaction.get(ref);
      if (!snap.exists()) return;

      const room = snap.data();
      if (room.status !== "racing") return;

      const players = { ...(room.players || {}) };
      const player = players[state.playerId];
      if (!player || player.finished) return;

      const now = Date.now();
      players[state.playerId] = {
        ...player,
        name: normalizeName(state.name),
        progress: 100,
        currentIndex: getRoomTotalChars(room),
        attempts: stats.attempts,
        mistakes: stats.mistakes,
        accuracy: stats.accuracy,
        wpm: stats.wpm,
        finished: true,
        finishedAt: now,
        completionMs: Math.max(now - (room.raceStartedAt || now), 0),
        lastActiveAt: now,
      };

      const payload = {
        players,
        updatedAt: now,
      };

      const allFinished = Object.values(players).every((entry) => entry.finished);

      if (!room.winnerId) {
        payload.winnerId = state.playerId;
        payload.winnerName = players[state.playerId].name;
        payload.finishWindowEndsAt = now + APP_CONFIG.finishWindowMs;
      }

      if (allFinished) {
        payload.status = "finished";
        payload.finishedAt = now;
      }

      transaction.update(ref, payload);
    });

    addLog("Finish locked.", "race");
  } catch (error) {
    toast("Could not lock finish. Progress is still visible.", "warning");
    addLog("Finish lock failed.", "race", error);
  }
}

function syncProgress(force = false) {
  if (!state.roomCode || !state.room || state.room.status !== "racing") return;

  const now = Date.now();
  if (!force && now - (state.lastSyncAt || 0) < APP_CONFIG.syncThrottleMs) {
    return;
  }

  state.lastSyncAt = now;
  const stats = getLocalStats();

  updateDoc(roomRef(state.roomCode), {
    ["players." + state.playerId + ".name"]: normalizeName(state.name),
    ["players." + state.playerId + ".progress"]: round2(stats.progress),
    ["players." + state.playerId + ".currentIndex"]: stats.totalTyped,
    ["players." + state.playerId + ".attempts"]: stats.attempts,
    ["players." + state.playerId + ".mistakes"]: stats.mistakes,
    ["players." + state.playerId + ".accuracy"]: round2(stats.accuracy),
    ["players." + state.playerId + ".wpm"]: stats.wpm,
    ["players." + state.playerId + ".lastActiveAt"]: now,
  }).catch((error) => {
    addLog("Live progress sync failed.", "sync", error);
  });
}

function getLocalStats() {
  const room = state.room;
  const paragraphs = getRoomParagraphs(room);
  const currentPrompt = paragraphs[state.live.segmentIndex] || "";
  const typed = refs.raceInput.value || "";
  const attempts = state.live.attempts;
  const mistakes = state.live.mistakes;
  const currentCorrect = countCorrectChars(typed, currentPrompt);
  const totalTyped = state.live.completedChars + typed.length;
  const totalCorrect = state.live.completedCorrectChars + currentCorrect;
  const totalChars = getRoomTotalChars(room);
  const startedAt = room?.raceStartedAt || Date.now();
  const elapsedMs = Math.max(Date.now() - startedAt, 1);
  const accuracy =
    attempts > 0
      ? Math.max(0, (totalCorrect / attempts) * 100)
      : totalTyped > 0
        ? Math.max(0, (totalCorrect / totalTyped) * 100)
        : 100;
  const progress = totalChars ? (totalTyped / totalChars) * 100 : 0;
  const wpm = totalCorrect > 0 ? Math.round(totalCorrect / 5 / (elapsedMs / 60000)) : 0;

  return {
    typed,
    attempts,
    mistakes,
    accuracy,
    elapsedMs,
    progress,
    wpm,
    totalTyped,
    totalCorrect,
    totalChars,
  };
}

function getDisplayPlayers() {
  if (!state.room) return [];

  const players = Object.values(state.room.players || {}).map((player) => ({ ...player }));
  const index = players.findIndex((player) => player.id === state.playerId);

  if (index >= 0 && state.room.status === "racing" && !players[index].finished) {
    const stats = getLocalStats();
    players[index] = {
      ...players[index],
      name: normalizeName(state.name),
      progress: round2(stats.progress),
      currentIndex: stats.totalTyped,
      attempts: stats.attempts,
      mistakes: stats.mistakes,
      accuracy: round2(stats.accuracy),
      wpm: stats.wpm,
    };
  }

  return players;
}

function getRankedPlayers() {
  const players = getDisplayPlayers();
  return [...players].sort((left, right) => {
    if (left.finished && !right.finished) return -1;
    if (!left.finished && right.finished) return 1;

    if (left.finished && right.finished) {
      return (left.completionMs || Number.MAX_SAFE_INTEGER) - (right.completionMs || Number.MAX_SAFE_INTEGER);
    }

    if ((right.progress || 0) !== (left.progress || 0)) {
      return (right.progress || 0) - (left.progress || 0);
    }

    if ((right.wpm || 0) !== (left.wpm || 0)) {
      return (right.wpm || 0) - (left.wpm || 0);
    }

    return (left.lane || 999) - (right.lane || 999);
  });
}

function buildLobbySteps(room, players, self, isHost) {
  const readyCount = players.filter((player) => player.ready).length;
  const trackSummary = room ? settingsLabel(room.settings || CREATE_DEFAULTS) : settingsLabel(state.createSettings);

  if (!room) {
    return [
      {
        number: 1,
        title: "Enter your name",
        body: "Choose the name people will see on the track.",
      },
      {
        number: 2,
        title: "Create or join",
        body: "Create room opens advanced settings first. Join room only needs a 4-digit code.",
      },
      {
        number: 3,
        title: "Track setup",
        body: "Default setup is " + trackSummary + ". You can change it before creating.",
      },
    ];
  }

  if (room.status === "lobby") {
    if (isHost) {
      return [
        {
          number: 1,
          title: "Share the room code",
          body: "Send <code>" + room.code + "</code> to everyone joining this track.",
          html: true,
        },
        {
          number: 2,
          title: "Track is ready",
          body: trackSummary + ". " + players.length + " of " + APP_CONFIG.maxPlayers + " seats are filled.",
        },
        {
          number: 3,
          title: "Wait for ready signals",
          body: readyCount + " of " + players.length + " racers are ready right now.",
        },
        {
          number: 4,
          title: "Start the race",
          body:
            readyCount === players.length && players.length > 0
              ? "Everyone is ready. Press Start race."
              : "Start unlocks when every racer taps Ready up.",
        },
      ];
    }

    return [
      {
        number: 1,
        title: "You are inside the room",
        body: "Room code is <code>" + room.code + "</code>. No second code is needed now.",
        html: true,
      },
      {
        number: 2,
        title: "Track setup",
        body: "This round uses " + trackSummary + ".",
      },
      {
        number: 3,
        title: "Tap Ready up",
        body: self?.ready ? "You are ready. Wait for the host to start." : "Press Ready up when your keyboard is set.",
      },
      {
        number: 4,
        title: "Watch the countdown",
        body: "The host starts everyone together and the race screen opens automatically.",
      },
    ];
  }

  if (room.status === "countdown") {
    const secondsLeft = Math.max(
      0,
      Math.ceil(((room.countdownEndsAt || Date.now()) - Date.now()) / 1000),
    );

    return [
      {
        number: 1,
        title: "Countdown live",
        body: "Race begins in " + secondsLeft + " second" + (secondsLeft === 1 ? "" : "s") + ".",
      },
      {
        number: 2,
        title: "Track setup",
        body: trackSummary + ". Everyone gets the same order of paragraphs.",
      },
      {
        number: 3,
        title: "Auto-jump is on",
        body: "Reach the end of each paragraph and the next one loads instantly, even after mistakes.",
      },
    ];
  }

  if (room.status === "racing") {
    return [
      {
        number: 1,
        title: "Type to the end",
        body: "Your car moves with total typed progress, not only the first perfect streak.",
      },
      {
        number: 2,
        title: "Next paragraph is automatic",
        body: "As soon as one paragraph ends, the next one appears without extra clicks.",
      },
      {
        number: 3,
        title: "Accuracy still matters",
        body: room.winnerName
          ? room.winnerName + " already finished first. Finish now to stay on the board."
          : "Mistakes lower accuracy and WPM, so clean typing still matters.",
      },
    ];
  }

  return [
    {
      number: 1,
      title: "Winner locked",
      body: (room.winnerName || "A racer") + " won this round.",
    },
    {
      number: 2,
      title: "Read the results",
      body: "The board shows ranking, time, speed, and accuracy for every racer.",
    },
    {
      number: 3,
      title: isHost ? "Create the next round" : "Wait for the next round",
      body: isHost
        ? "Use New round to load the same settings with fresh paragraphs."
        : "The host can send everyone back to a fresh lobby.",
    },
  ];
}

function buildRaceBanner(room, self) {
  if (!room) return "Create or join a room to start racing.";

  if (room.status === "countdown") {
    const secondsLeft = Math.max(
      0,
      Math.ceil(((room.countdownEndsAt || Date.now()) - Date.now()) / 1000),
    );
    return secondsLeft > 0 ? "Race starts in " + secondsLeft + "..." : "Get set...";
  }

  if (room.status === "racing") {
    if (room.finishWindowEndsAt && room.winnerName) {
      const secondsLeft = Math.max(
        0,
        Math.ceil((room.finishWindowEndsAt - Date.now()) / 1000),
      );
      return room.winnerName + " finished first. " + secondsLeft + "s left for the board.";
    }

    return "Reach the end of each paragraph to auto-load the next one. Accuracy still decides how clean the win looks.";
  }

  if (room.status === "finished") {
    return (room.winnerName || "A racer") + " won. Results are locked below.";
  }

  return self?.ready
    ? "You are ready. Waiting for the host to launch the countdown."
    : "The room is live. Ready up to enter the race.";
}

function buildViewModel() {
  const room = state.room;
  const players = room ? getDisplayPlayers() : [];
  const self = players.find((player) => player.id === state.playerId) || null;
  const rankedPlayers = room ? getRankedPlayers() : [];
  const paragraphs = room ? getRoomParagraphs(room) : [];
  const currentSegmentIndex =
    room && room.status === "racing"
      ? Math.min(state.live.segmentIndex, Math.max(paragraphs.length - 1, 0))
      : 0;
  const promptText = room ? getCurrentParagraph(room, currentSegmentIndex) : "";
  const promptTitle = room
    ? "Paragraph " +
      Math.min(currentSegmentIndex + 1, Math.max(paragraphs.length, 1)) +
      "/" +
      Math.max(paragraphs.length, 1) +
      " · " +
      settingsLabel(room.settings || CREATE_DEFAULTS)
    : "Prompt";
  const liveStats =
    room && room.status === "racing"
      ? getLocalStats()
      : self
        ? {
            wpm: self.wpm || 0,
            accuracy: self.accuracy || 100,
            progress: self.progress || 0,
            mistakes: self.mistakes || 0,
            elapsedMs: self.completionMs || 0,
          }
        : {
            wpm: 0,
            accuracy: 100,
            progress: 0,
            mistakes: 0,
            elapsedMs: 0,
          };

  const busyAnyFlag = busyAny();
  const screen = currentScreen();
  const status = room?.status || "idle";
  const isHost = room?.createdBy === state.playerId;
  const winner = rankedPlayers.find((player) => player.id === room?.winnerId) || rankedPlayers[0] || null;
  const chatMessages = room
    ? sortChatMessages(room.chat || []).map((message) => ({
        ...message,
        timeLabel: timeLabel(message.createdAt),
      }))
    : [];

  return {
    screen,
    playerId: state.playerId,
    nameValue: state.name,
    joinCodeValue: state.joinCode,
    gatewayNotice: state.createOptionsOpen
      ? ""
      : "Enter your name, create a room, or join with a 4-digit code.",
    createOptionsOpen: state.createOptionsOpen,
    createSummary: settingsLabel(state.createSettings),
    createSettings: state.createSettings,
    busy: {
      ...state.busy,
      any: busyAnyFlag,
    },
    room: room
      ? {
          code: room.code,
          status,
          promptTitle,
          promptText,
          promptCount: paragraphs.length,
          settingsLabel: settingsLabel(room.settings || CREATE_DEFAULTS),
          totalChars: getRoomTotalChars(room),
          winnerId: room.winnerId || null,
        }
      : null,
    status,
    self,
    playersByLane: players
      .slice()
      .sort(byLane)
      .map((player) => ({
        ...player,
        isHost: room?.createdBy === player.id,
        subtitle: playerSubtitle(room, player),
        readyTag: readyTag(room, player),
      })),
    rankedPlayers: rankedPlayers.map((player) => ({
      ...player,
      progressClamped: clamp(player.progress || 0, 0, 100),
      liveLabel: liveLabel(room, player),
      timeLabel:
        player.finished && player.completionMs
          ? formatDuration(player.completionMs)
          : Math.round(player.progress || 0) + "%",
    })),
    liveStats,
    typedValue: refs.raceInput.value || "",
    canReady: Boolean(room && room.status === "lobby" && self),
    canStart:
      Boolean(room) &&
      isHost &&
      room.status === "lobby" &&
      players.length > 0 &&
      players.every((player) => player.ready),
    canSendChat: Boolean(room && state.chatDraft.trim()),
    canNewRound: Boolean(room && isHost && room.status === "finished"),
    chatInputValue: state.chatDraft,
    chatMessages,
    lobbySteps: buildLobbySteps(room, players, self, isHost),
    raceBanner: buildRaceBanner(room, self),
    racePlaceholder: racePlaceholder(room, self),
    inputLocked: !(room && room.status === "racing" && self && !self.finished),
    showResults: Boolean(room && room.status === "finished" && winner),
    winner,
    resultsSummary: winner
      ? [
          { label: "Winner time", value: formatDuration(winner.completionMs || 0) },
          { label: "Winner WPM", value: String(winner.wpm || 0) },
          { label: "Best accuracy", value: formatPercent(bestAccuracy(rankedPlayers)) },
          { label: "Racers", value: String(rankedPlayers.length) },
          { label: "Round", value: String(room.round || 1) },
          {
            label: "Track",
            value:
              String(getRoomTotalChars(room)) +
              " chars · " +
              String(paragraphs.length) +
              " " +
              (paragraphs.length === 1 ? "para" : "paras"),
          },
        ]
      : [],
  };
}

function playerSubtitle(room, player) {
  if (!room) return "Connected";
  if (room.status === "lobby") return player.ready ? "Ready in lobby" : "Waiting in lobby";
  if (room.status === "countdown") return "Locked for countdown";
  if (room.status === "racing") {
    return player.finished
      ? "Finished in " + formatDuration(player.completionMs || 0)
      : Math.round(player.progress || 0) + "% complete";
  }
  return player.finished ? "Finished in " + formatDuration(player.completionMs || 0) : "Did not finish";
}

function readyTag(room, player) {
  if (!room) return null;
  if (room.status === "lobby") {
    return player.ready
      ? { kind: "good", label: "Ready" }
      : { kind: "warn", label: "Waiting" };
  }
  if (room.status === "racing" && player.finished) {
    return { kind: "good", label: "Finished" };
  }
  return null;
}

function liveLabel(room, player) {
  if (!room) return "Idle";
  if (room.status === "countdown") return "Ready";
  if (room.status === "finished") return player.finished ? "Done" : "DNF";
  if (room.status === "racing") return player.finished ? "Finished" : Math.round(player.progress || 0) + "%";
  return player.ready ? "Ready" : "Waiting";
}

function racePlaceholder(room, self) {
  if (!room) return "The race input unlocks when the room is active.";
  if (room.status === "countdown") return "Get ready...";
  if (room.status === "finished") {
    return self?.finished
      ? "Round finished. Check the results below."
      : "Round finished. Wait for the host to start another one.";
  }
  if (self?.finished) return "You are done. Watch the remaining cars finish.";
  return "Type to the end of this paragraph and the next one appears automatically.";
}

function bestAccuracy(players) {
  return players.reduce((best, player) => Math.max(best, player.accuracy || 0), 0);
}

function keepCaretAtEnd() {
  if (state.room?.status !== "racing") return;

  const length = refs.raceInput.value.length;
  try {
    refs.raceInput.setSelectionRange(length, length);
  } catch {
    // ignore selection support differences
  }
}

function persistName() {
  const normalized = normalizeName(state.name);
  if (!normalized) return;

  state.name = normalized;
  refs.nameInput.value = normalized;
  localStorage.setItem("raceboard-player-name", normalized);
  addLog("Name saved as " + normalized + ".", "profile");
  render();
}

function ensureName() {
  const normalized = normalizeName(state.name || refs.nameInput.value);
  if (!normalized) {
    toast("Enter your name first.", "warning");
    refs.nameInput.focus();
    return "";
  }

  state.name = normalized;
  refs.nameInput.value = normalized;
  localStorage.setItem("raceboard-player-name", normalized);
  return normalized;
}

async function copyRoomCode() {
  if (!state.roomCode) return;

  try {
    await copyText(state.roomCode);
    toast("Room code copied.", "success");
    addLog("Room code copied.", "room");
  } catch (error) {
    toast("Could not copy the room code.", "error");
    addLog("Room code copy failed.", "room", error);
  }
}

function render() {
  renderApp(buildViewModel());
}

function busyAny() {
  return Object.values(state.busy).some(Boolean);
}

async function withBusy(key, fn) {
  state.busy[key] = true;
  render();
  try {
    return await fn();
  } finally {
    state.busy[key] = false;
    render();
  }
}

function addLog(message, scope = "app", extra = null) {
  console.log("[RaceBoard][" + scope + "] " + message, extra || "");
}

function currentScreen() {
  if (!state.splashDone) return "splash";
  if (!state.room) return "gateway";
  if (state.room.status === "lobby") return "lobby";
  
  const self = state.room.players?.[state.playerId];
  if (self?.finished) return "success";
  
  return "race";
}

function resetTyping() {
  state.live = emptyLive();
  state.lastSyncAt = 0;
  refs.raceInput.value = "";
}

function emptyLive() {
  return {
    attempts: 0,
    mistakes: 0,
    finishSent: false,
    segmentIndex: 0,
    completedChars: 0,
    completedCorrectChars: 0,
  };
}

function timeLabel(timestamp) {
  return new Date(timestamp || Date.now()).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "absolute";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();

  try {
    document.execCommand("copy");
  } finally {
    area.remove();
  }
}

async function runTransactionWithDb(handler) {
  return runTransaction(db, handler);
}
