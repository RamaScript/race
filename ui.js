import { QUICK_CHAT } from "./config.js";
import {
  escapeHtml,
  formatDuration,
  formatPercent,
  laneColor,
  ordinal,
  renderPromptHtml,
} from "./utils.js";

const ids = [
  "splashScreen",
  "gatewayScreen",
  "lobbyScreen",
  "raceScreen",
  "nameInput",
  "joinCodeInput",
  "createRoomBtn",
  "joinRoomBtn",
  "gatewayNotice",
  "createOptionsCard",
  "createSummary",
  "closeCreateOptionsBtn",
  "roomLengthOptions",
  "roomParagraphCountOptions",
  "roomDifficultyOptions",
  "confirmCreateBtn",
  "lobbyRoomCode",
  "lobbyStatusBadge",
  "copyLobbyCodeBtn",
  "leaveLobbyBtn",
  "lobbySteps",
  "readyBtn",
  "startRaceBtn",
  "playersList",
  "quickChatChips",
  "chatMessages",
  "chatInput",
  "sendChatBtn",
  "raceRoomCode",
  "raceStatusBadge",
  "copyRaceCodeBtn",
  "leaveRaceBtn",
  "raceBanner",
  "carTracks",
  "promptTitle",
  "promptText",
  "raceInput",
  "liveWpm",
  "liveAccuracy",
  "liveProgress",
  "liveMistakes",
  "liveTimer",
  "successScreen",
  "successTitle",
  "successStats",
  "successStandings",
  "successNewRoundBtn",
  "successLobbyBtn",
  "successLeaveBtn",
  "successOthersSection",
  "successOthersList",
  "toastRack",
  "modalOverlay",
  "finishDialog",
  "finishTitle",
  "closeFinishModalBtn",
  "personalStats",
  "othersProgressList",
];

export const refs = Object.fromEntries(
  ids.map((id) => [id, document.getElementById(id)]),
);

export function renderApp(view) {
  setScreen(view.screen);

  if (view.screen === "splash") {
    return;
  }

  renderGateway(view);
  renderLobby(view);
  renderRace(view);
  renderSuccess(view);
}

export function setScreen(screen) {
  refs.splashScreen.classList.toggle("is-hidden", screen !== "splash");
  refs.gatewayScreen.classList.toggle("is-hidden", screen !== "gateway");
  refs.lobbyScreen.classList.toggle("is-hidden", screen !== "lobby");
  refs.raceScreen.classList.toggle("is-hidden", screen !== "race");
  refs.successScreen.classList.toggle("is-hidden", screen !== "success");
}

export function toast(message, type = "info", duration = 2600) {
  const icons = { success: "OK", info: "i", warning: "!", error: "X" };
  const node = document.createElement("div");
  node.className = "toast " + type;
  node.innerHTML =
    `<div class="toast-icon">${icons[type] || "i"}</div>` +
    `<div class="toast-text">${escapeHtml(message)}</div>`;

  refs.toastRack.appendChild(node);
  setTimeout(() => {
    node.classList.add("out");
    setTimeout(() => node.remove(), 280);
  }, duration);
}

function renderGateway(view) {
  const summaryNode = refs.createSummary || document.getElementById("createSummary");
  const createOptionsCard = refs.createOptionsCard || document.getElementById("createOptionsCard");
  const lengthOptions = refs.roomLengthOptions || document.getElementById("roomLengthOptions");
  const paragraphOptions =
    refs.roomParagraphCountOptions || document.getElementById("roomParagraphCountOptions");
  const difficultyOptions =
    refs.roomDifficultyOptions || document.getElementById("roomDifficultyOptions");

  refs.nameInput.value = view.nameValue;
  refs.joinCodeInput.value = view.joinCodeValue;
  refs.gatewayNotice.textContent = view.gatewayNotice;
  refs.gatewayNotice.classList.toggle("is-hidden", !view.gatewayNotice);
  if (summaryNode) {
    summaryNode.textContent = view.createSummary;
  }
  createOptionsCard?.classList.toggle("is-hidden", !view.createOptionsOpen);

  renderChoiceGroup(lengthOptions, String(view.createSettings.length), view.busy.any);
  renderChoiceGroup(
    paragraphOptions,
    String(view.createSettings.paragraphCount),
    view.busy.any,
  );
  renderChoiceGroup(difficultyOptions, String(view.createSettings.difficulty), view.busy.any);

  refs.createRoomBtn.classList.toggle("is-hidden", view.createOptionsOpen);
  refs.closeCreateOptionsBtn.classList.toggle("is-hidden", !view.createOptionsOpen);

  setButtonState(refs.createRoomBtn, {
    label: "Set up room",
    loadingLabel: "Set up room",
    loading: false,
    disabled: view.busy.any,
    quiet: false,
  });

  setButtonState(refs.closeCreateOptionsBtn, {
    label: "Close",
    loadingLabel: "Close",
    loading: false,
    disabled: view.busy.any,
    quiet: true,
  });

  setButtonState(refs.confirmCreateBtn, {
    label: "Create room",
    loadingLabel: "Creating",
    loading: view.busy.create,
    disabled: view.busy.any || !view.createOptionsOpen,
  });

  setButtonState(refs.joinRoomBtn, {
    label: "Join room",
    loadingLabel: "Joining",
    loading: view.busy.join,
    disabled: view.busy.any,
  });
}

function renderLobby(view) {
  if (!view.room) return;

  refs.lobbyRoomCode.textContent = view.room.code;
  setBadge(refs.lobbyStatusBadge, view.status);

  refs.lobbySteps.innerHTML = view.lobbySteps
    .map(
      (step) => `
        <div class="step-card">
          <div class="step-no">${step.number}</div>
          <div>
            <div class="step-title">${escapeHtml(step.title)}</div>
            <div class="step-sub">${step.html ? step.body : escapeHtml(step.body)}</div>
          </div>
        </div>
      `,
    )
    .join("");

  setButtonState(refs.readyBtn, {
    label: view.self?.ready ? "Not ready" : "Ready up",
    loadingLabel: "Saving",
    loading: view.busy.ready,
    disabled: !view.canReady || view.busy.any,
  });

  setButtonState(refs.startRaceBtn, {
    label: "Start race",
    loadingLabel: "Starting",
    loading: view.busy.start,
    disabled: !view.canStart || view.busy.any,
  });

  setButtonState(refs.sendChatBtn, {
    label: "Send",
    loadingLabel: "Sending",
    loading: view.busy.sendChat,
    disabled: !view.canSendChat || view.busy.any,
  });

  setButtonState(refs.leaveLobbyBtn, {
    label: "Leave",
    loadingLabel: "Leaving",
    loading: view.busy.leave,
    disabled: view.busy.any,
    quiet: true,
  });

  refs.chatInput.value = view.chatInputValue;
  refs.quickChatChips.innerHTML = QUICK_CHAT.map(
    (text) =>
      `<button class="chip-btn" type="button" data-quick-chat="${escapeHtml(text)}">${escapeHtml(text)}</button>`,
  ).join("");

  refs.playersList.innerHTML = view.playersByLane.length
    ? view.playersByLane
        .map(
          (player) => `
            <div class="player-card ${player.id === view.playerId ? "is-self" : ""}">
              <div class="player-left">
                <div class="lane-box" style="background:${laneColor(player.lane)}">L${player.lane}</div>
                <div>
                  <div class="player-name">${escapeHtml(player.name)}</div>
                  <div class="player-sub">${escapeHtml(player.subtitle)}</div>
                </div>
              </div>
              <div class="tag-row">
                ${player.isHost ? '<span class="tag live">Host</span>' : ""}
                ${player.id === view.playerId ? '<span class="tag">You</span>' : ""}
                ${player.readyTag ? `<span class="tag ${player.readyTag.kind}">${escapeHtml(player.readyTag.label)}</span>` : ""}
              </div>
            </div>
          `,
        )
        .join("")
    : '<div class="empty-state compact">No players have joined yet.</div>';

  refs.chatMessages.innerHTML = view.chatMessages.length
    ? view.chatMessages
        .map(
          (message) => `
            <div class="chat-row ${message.senderId === view.playerId ? "is-self" : ""}">
              <div class="chat-meta">
                <strong>${escapeHtml(message.senderName)}</strong>
                <span>${escapeHtml(message.timeLabel)}</span>
              </div>
              <div class="chat-text">${escapeHtml(message.text)}</div>
            </div>
          `,
        )
        .join("")
    : '<div class="empty-state compact">Lobby chat will appear here.</div>';
}

function renderRace(view) {
  if (!view.room) return;

  refs.raceRoomCode.textContent = view.room.code;
  setBadge(refs.raceStatusBadge, view.status);
  refs.raceBanner.textContent = view.raceBanner;
  refs.promptTitle.textContent = view.room.promptTitle;
  refs.promptText.innerHTML = renderPromptHtml(view.room.promptText, view.typedValue);

  if (refs.raceInput.value !== view.typedValue) {
    refs.raceInput.value = view.typedValue;
  }

  refs.raceInput.disabled = view.inputLocked;
  refs.raceInput.placeholder = view.racePlaceholder;

  refs.liveWpm.textContent = String(view.liveStats.wpm || 0);
  refs.liveAccuracy.textContent = formatPercent(view.liveStats.accuracy);
  refs.liveProgress.textContent = formatPercent(view.liveStats.progress);
  refs.liveMistakes.textContent = String(view.liveStats.mistakes || 0);
  refs.liveTimer.textContent = formatDuration(view.liveStats.elapsedMs || 0);

  setButtonState(refs.leaveRaceBtn, {
    label: "Leave room",
    loadingLabel: "Leaving",
    loading: view.busy.leave,
    disabled: view.busy.any,
    quiet: true,
  });

  setButtonState(refs.newRoundBtn, {
    label: "New round",
    loadingLabel: "Loading",
    loading: view.busy.newRound,
    disabled: !view.canNewRound || view.busy.any,
  });

  refs.copyRaceCodeBtn.disabled = view.busy.any;
  refs.resultsPanel.classList.toggle("is-hidden", !view.showResults);
  refs.newRoundBtn.classList.toggle("is-hidden", !view.canNewRound);

  refs.carTracks.innerHTML = view.rankedPlayers.length
    ? view.rankedPlayers
        .map(
          (player, index) => `
            <div class="track-card ${player.id === view.playerId ? "is-self" : ""}">
              <div class="track-top">
                <div class="track-left">
                  <div class="lane-box" style="background:${laneColor(player.lane)}">L${player.lane}</div>
                  <div>
                    <div class="player-name">${escapeHtml(player.name)}</div>
                    <div class="player-sub">${escapeHtml(player.id === view.room.winnerId ? "Winner" : ordinal(index + 1))}</div>
                  </div>
                </div>
                <div class="tag-row">
                  ${player.id === view.playerId ? '<span class="tag">You</span>' : ""}
                  ${player.id === view.room.winnerId ? '<span class="tag good">Winner</span>' : ""}
                  <span class="tag ${view.status === "racing" ? "live" : ""}">${escapeHtml(player.liveLabel)}</span>
                </div>
              </div>
              <div class="track-road">
                <div class="finish-line"></div>
                <div class="car-wrapper" style="left:calc(${player.progressClamped}% - 26px)">
                  <div class="car" style="--car-color:${laneColor(player.lane)}">
                    <span class="car-roof"></span>
                    <span class="wheel left"></span>
                    <span class="wheel right"></span>
                  </div>
                </div>
              </div>
              <div class="track-meta">
                <span>${player.wpm || 0} WPM</span>
                <span>${formatPercent(player.accuracy)}</span>
                <span>${escapeHtml(player.timeLabel)}</span>
              </div>
            </div>
          `,
        )
        .join("")
    : '<div class="empty-state compact">Cars will line up here once racers are in the room.</div>';

  refs.resultsWinner.innerHTML = view.showResults
    ? `
        <div class="winner-card">
          <div class="winner-kicker">Winner</div>
          <div class="winner-name">${escapeHtml(view.winner.name)}</div>
          <div class="winner-sub">
            ${formatDuration(view.winner.completionMs || 0)} | ${view.winner.wpm || 0} WPM | ${formatPercent(view.winner.accuracy)}
          </div>
        </div>
      `
    : "";

  refs.resultsSummary.innerHTML = view.showResults
    ? view.resultsSummary
        .map(
          (item) => `
            <div class="mini-stat">
              <div class="mini-stat-label">${escapeHtml(item.label)}</div>
              <div class="mini-stat-value">${escapeHtml(item.value)}</div>
            </div>
          `,
        )
        .join("")
    : "";

  refs.resultsStandings.innerHTML = view.showResults
    ? view.rankedPlayers
        .map(
          (player, index) => `
            <div class="standing-row ${player.id === view.playerId ? "is-self" : ""}">
              <div class="place-box">#${index + 1}</div>
              <div>
                <div class="standing-name">${escapeHtml(player.name)}</div>
                <div class="standing-sub">
                  ${player.wpm || 0} WPM | ${formatPercent(player.accuracy)} | ${escapeHtml(player.timeLabel)} | ${player.mistakes || 0} mistakes
                </div>
              </div>
            </div>
          `,
        )
        .join("")
    : "";
}

function setBadge(node, status) {
  node.className = "status-badge status-" + status;
  node.textContent = statusLabel(status);
}

function statusLabel(status) {
  return (
    {
      idle: "Idle",
      lobby: "Lobby",
      countdown: "Countdown",
      racing: "Racing",
      finished: "Finished",
    }[status] || "Live"
  );
}

function renderChoiceGroup(node, selectedValue, disabled) {
  if (!node) return;

  node.querySelectorAll("[data-value]").forEach((button) => {
    const isActive = button.dataset.value === selectedValue;
    button.classList.toggle("is-active", isActive);
    button.disabled = disabled;
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

function setButtonState(button, options) {
  const { label, loadingLabel, loading, disabled, quiet = false } = options;
  if (!button) return;
  button.disabled = disabled;
  button.classList.toggle("is-loading", loading);
  if (quiet) {
    button.classList.add("btn-quiet");
  } else {
    button.classList.remove("btn-quiet");
  }
  const textNode = button.querySelector(".btn-text");
  if (textNode) {
    textNode.textContent = loading ? loadingLabel : label;
  }
}

function renderSuccess(view) {
  if (view.screen !== "success") return;

  const self = view.self;
  const room = view.room;
  const rankedPlayers = view.rankedPlayers;
  const isHost = room?.createdBy === view.playerId;

  refs.successTitle.textContent =
    room?.winnerId === view.playerId ? "Winner! Victory is Yours" : "Race Complete!";

  // Main Stats
  refs.successStats.innerHTML = `
    <div class="success-stat-card">
      <div class="success-stat-label">Speed</div>
      <div class="success-stat-value">${self?.wpm || 0} <span style="font-size:16px; font-weight:600">WPM</span></div>
    </div>
    <div class="success-stat-card">
      <div class="success-stat-label">Accuracy</div>
      <div class="success-stat-value">${formatPercent(self?.accuracy || 100)}</div>
    </div>
    <div class="success-stat-card">
      <div class="success-stat-label">Time</div>
      <div class="success-stat-value">${formatDuration(self?.completionMs || 0)}</div>
    </div>
  `;

  // Leaderboard (Final or Interim)
  refs.successStandings.innerHTML = rankedPlayers
    .map(
      (player, index) => `
      <div class="standing-row ${player.id === view.playerId ? "is-self" : ""}">
        <div class="place-box">${ordinal(index + 1)}</div>
        <div style="flex:1">
          <div class="standing-name">${escapeHtml(player.name)}</div>
          <div class="standing-sub">${player.wpm || 0} WPM | ${formatPercent(player.accuracy)}</div>
        </div>
        <div class="tag-row">
          ${player.finished ? '<span class="tag good">Finished</span>' : '<span class="tag live">Racing</span>'}
        </div>
      </div>
    `,
    )
    .join("");

  // Next Steps Buttons
  const canNewRound = Boolean(room && isHost && room.status === "finished");
  setButtonState(refs.successNewRoundBtn, {
    label: "New round",
    loadingLabel: "Loading",
    loading: view.busy.newRound,
    disabled: !canNewRound || view.busy.any,
  });
  refs.successNewRoundBtn.classList.toggle("is-hidden", !canNewRound);

  setButtonState(refs.successLobbyBtn, {
    label: "Back to lobby",
    loadingLabel: "Joining",
    loading: view.busy.leave && !view.busy.any, // Simplified
    disabled: view.busy.any,
  });

  setButtonState(refs.successLeaveBtn, {
    label: "Leave room",
    loadingLabel: "Leaving",
    loading: view.busy.leave,
    disabled: view.busy.any,
    quiet: true,
  });

  // Others still racing
  const othersRacing = rankedPlayers.filter((p) => !p.finished);
  refs.successOthersSection.classList.toggle("is-hidden", othersRacing.length === 0);
  if (othersRacing.length > 0) {
    refs.successOthersList.innerHTML = othersRacing
      .map(
        (player) => `
        <div class="standing-row">
          <div class="lane-box" style="background:${laneColor(player.lane)}">L${player.lane}</div>
          <div style="flex:1">
            <div class="standing-name">${escapeHtml(player.name)}</div>
            <div class="standing-sub">${Math.round(player.progress || 0)}% complete</div>
          </div>
          <div class="tag-row">
            <span class="tag live">${player.wpm || 0} WPM</span>
          </div>
        </div>
      `,
      )
      .join("");
  }
}
