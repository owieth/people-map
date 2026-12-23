import { connect } from "node:net";

// Next.js only notices a taken port when the other app listens on every address.
// An app on 127.0.0.1 or ::1 alone would go unnoticed and receive some requests.
const LOCAL_ADDRESSES = ["127.0.0.1", "::1"];

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Usage: node scripts/check-port.mjs <port>");
  process.exit(2);
}

function isListening(host) {
  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: 1000 });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

const results = await Promise.all(LOCAL_ADDRESSES.map(isListening));
if (results.includes(true)) {
  console.error(
    `\nPort ${port} is already in use, so the app was not started.\n` +
      "Your maps belong to this exact address, so the app never moves to another port.\n" +
      "Close the program that uses the port, or the other window running this app, and try again.\n",
  );
  process.exit(1);
}
