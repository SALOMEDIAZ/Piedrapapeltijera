const socket = io();

const statusText = document.getElementById("status");
const game = document.getElementById("game");
const result = document.getElementById("result");
const countdown = document.getElementById("countdown");
const roomsList = document.getElementById("rooms");
const playersDisplay = document.getElementById("players");
const choiceButtons = document.querySelectorAll(".choices button");

let selected = false;
let currentRoomId = null;
let currentAlias = null;

function aliasAndRoom() {
  const alias = document.getElementById("alias").value.trim();
  const roomId = document.getElementById("roomId").value.trim();

  if (!alias || !roomId) {
    alert("Please enter both alias and room ID");
    return null;
  }

  return { alias, roomId };
}

function createRoom() {
  const data = aliasAndRoom();
  if (data) {
    currentAlias = data.alias;
    currentRoomId = data.roomId;
    socket.emit("create-room", data);
  }
}

function joinRoom() {
  const data = aliasAndRoom();
  if (data) {
    currentAlias = data.alias;
    currentRoomId = data.roomId;
    socket.emit("join-room", data);
  }
}

function sendChoice(choice) {
  if (selected) return;

  selected = true;
  choiceButtons.forEach((btn) => (btn.disabled = true));
  statusText.innerText = "Your choice locked. Waiting for opponent...";
  socket.emit("select", { choice });
}

function restartGame() {
  selected = false;
  choiceButtons.forEach((btn) => (btn.disabled = false));
  statusText.innerText = "New round started. Make your choice.";
  socket.emit("restart");
}

function goToLanding() {
  window.location.reload();
}

// Socket Events
socket.on("joined-room", (data) => {
  document.getElementById("landing").classList.add("hidden");
  game.classList.remove("hidden");
  statusText.innerText = `Welcome ${currentAlias}! Waiting for opponent to join...`;
});

socket.on("players-update", (players) => {
  playersDisplay.innerHTML = "";
  players.forEach((player, index) => {
    const div = document.createElement("div");
    div.className = "player-info";
    div.innerHTML = `<strong>Player ${index + 1}:</strong> ${player.alias}`;
    playersDisplay.appendChild(div);
  });

  if (players.length === 2) {
    statusText.innerText = "Both players connected! Make your choice.";
    choiceButtons.forEach((btn) => (btn.disabled = false));
  }
});

socket.on("rooms", (rooms) => {
  roomsList.innerHTML = "";

  if (rooms.length === 0) {
    const li = document.createElement("li");
    li.innerText = "No rooms available";
    roomsList.appendChild(li);
  } else {
    rooms.forEach((room) => {
      const li = document.createElement("li");
      li.innerText = `${room.id} - ${room.status} (${room.players}/2)`;
      roomsList.appendChild(li);
    });
  }
});

socket.on("status", (message) => {
  statusText.innerText = message;
});

socket.on("selection-made", (data) => {
  if (data.playersReady === 1) {
    statusText.innerText = "Your choice locked. Waiting for opponent...";
  }
});

socket.on("countdown-start", () => {
  let count = 3;
  countdown.innerText = count;
  statusText.innerText = "Revealing in...";

  const interval = setInterval(() => {
    count--;

    if (count <= 0) {
      clearInterval(interval);
      countdown.innerText = "";
    } else {
      countdown.innerText = count;
    }
  }, 1000);
});

socket.on("game-result", (data) => {
  const resultHTML = `
    <div class="result-container">
      <div class="player-result">
        <h3>${data.p1.alias}</h3>
        <div class="choice-emoji">${getEmoji(data.p1.choice)}</div>
        <p>${data.p1.choice}</p>
      </div>
      <div class="vs">VS</div>
      <div class="player-result">
        <h3>${data.p2.alias}</h3>
        <div class="choice-emoji">${getEmoji(data.p2.choice)}</div>
        <p>${data.p2.choice}</p>
      </div>
    </div>
    <h2 class="winner-text">${data.winner === "Draw" ? "🟰 DRAW!" : "🏆 " + data.winner + " WINS!"}</h2>
  `;
  result.innerHTML = resultHTML;
  statusText.innerText = "Game finished! Click Restart for a new round.";
});

socket.on("restart-game", () => {
  selected = false;
  choiceButtons.forEach((btn) => (btn.disabled = false));
  result.innerHTML = "";
  statusText.innerText = "New round started. Make your choice.";
});

socket.on("error-message", (msg) => {
  alert(msg);
  document.getElementById("landing").classList.remove("hidden");
  game.classList.add("hidden");
});

socket.on("disconnect", () => {
  statusText.innerText = "Disconnected from server.";
  choiceButtons.forEach((btn) => (btn.disabled = true));
});

function getEmoji(choice) {
  const emojis = {
    rock: "🪨",
    paper: "📄",
    scissors: "✂️",
  };
  return emojis[choice] || "";
}
