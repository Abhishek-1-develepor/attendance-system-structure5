import { io } from "socket.io-client";

const token = localStorage.getItem("token");
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL;

// Pass JWT token in auth payload so server can assign rooms for user and role
const socket = io(SOCKET_URL, {
    auth: {
        token
    },
    autoConnect: false
});

export default socket;