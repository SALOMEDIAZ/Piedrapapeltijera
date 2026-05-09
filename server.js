const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;
const rooms = {};

app.use(express.static(path.join(__dirname, "../client")));

function getWinner(p1, p2) {
  if (p1 === p2) return "draw";

  if (
    (p1 === "rock" && p2 === "scissors") ||
    (p1 === "paper" && p2 === "rock") ||
    (p1 === "scissors" && p2 === "paper")
  ) {
    return "player1";
  }

  return "player2";
}

function roomList() {
  return Object.entries(rooms).map(([id, room]) => ({
    id,
    players: room.players.length,
    status: room.players.length >= 2 ? "full" : "waiting",
  }));
}

io.on("connection", (socket) => {
  socket.emit("rooms", roomList());

  socket.on("create-room", ({ roomId, alias }) => {
    if (!roomId || !alias) {
      socket.emit("error-message", "Room ID and alias are required.");
      return;
    }

    if (rooms[roomId]) {
      socket.emit("error-message", "Room already exists.");
      return;
    }

    rooms[roomId] = {
      players: [{ id: socket.id, alias }],
      selections: {},
    };

    socket.join(roomId);
    socket.roomId = roomId;

    io.emit("rooms", roomList());

    socket.emit("joined-room", {
      roomId,
      playerNumber: 1,
      players: rooms[roomId].players,
    });
  });

  socket.on("join-room", ({ roomId, alias }) => {
    const room = rooms[roomId];

    if (!room) {
      socket.emit("error-message", "Room does not exist.");
      return;
    }

    if (room.players.length >= 2) {
      socket.emit("error-message", "Room is full.");
      return;
    }

    room.players.push({
      id: socket.id,
      alias,
    });

    socket.join(roomId);
    socket.roomId = roomId;

    const playerNumber = room.players.length;

    io.to(roomId).emit("players-update", room.players);
    io.emit("rooms", roomList());

    socket.emit("joined-room", {
      roomId,
      playerNumber,
    });
  });

  socket.on("select", ({ choice }) => {
    const roomId = socket.roomId;
    const room = rooms[roomId];

    if (!room || !room.players || room.players.length < 2) {
      socket.emit("error-message", "Opponent disconnected or room invalid.");
      return;
    }

    room.selections[socket.id] = choice;

    const allSelected = room.players.every((p) => room.selections[p.id]);

    if (!allSelected) {
      io.to(roomId).emit("status", "Waiting for opponent...");
      io.to(roomId).emit("selection-made", {
        playersReady: Object.keys(room.selections).length,
      });
    } else {
      if (room.players.length !== 2) {
        io.to(roomId).emit(
          "error-message",
          "Not enough players to start game.",
        );
        room.selections = {};
        return;
      }

      const [p1, p2] = room.players;

      const p1Choice = room.selections[p1.id];
      const p2Choice = room.selections[p2.id];

      if (!p1Choice || !p2Choice) {
        io.to(roomId).emit(
          "error-message",
          "Invalid game state. Restarting...",
        );
        room.selections = {};
        return;
      }

      let winner = getWinner(p1Choice, p2Choice);

      io.to(roomId).emit("countdown-start");

      setTimeout(() => {
        io.to(roomId).emit("game-result", {
          p1: {
            alias: p1.alias,
            choice: p1Choice,
          },
          p2: {
            alias: p2.alias,
            choice: p2Choice,
          },
          winner:
            winner === "draw"
              ? "Draw"
              : winner === "player1"
                ? p1.alias
                : p2.alias,
        });
      }, 3500);
    }
  });

  socket.on("restart", () => {
    const roomId = socket.roomId;
    const room = rooms[roomId];

    if (!room) return;

    room.selections = {};

    io.to(roomId).emit("restart-game");
  });

  socket.on("disconnect", () => {
    const roomId = socket.roomId;
    if (!roomId || !rooms[roomId]) return;

    rooms[roomId].players = rooms[roomId].players.filter(
      (p) => p.id !== socket.id,
    );

    delete rooms[roomId].selections[socket.id];

    if (rooms[roomId].players.length === 0) {
      delete rooms[roomId];
    } else {
      io.to(roomId).emit("status", "Opponent disconnected.");
    }

    io.emit("rooms", roomList());
  });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
