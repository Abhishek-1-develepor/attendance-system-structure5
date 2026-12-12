import {
  createContext,
  useCallback,
  useState,
  useEffect,
} from "react";

import socket from "../services/socket";
import API, { invalidateAuth, refreshAccessToken } from "../services/api";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    const handleAuthInvalidated = () => {
      setUser(null);
      setAuthReady(true);
      socket.disconnect();
    };
    const handleAuthUpdated = () => {
      try {
        setUser(JSON.parse(localStorage.getItem("user") || "null"));
      } catch {
        setUser(null);
      }
    };
    const recoverSocketAuth = async (reason) => {
      if (reason && reason !== "io server disconnect") return;
      const refreshToken = localStorage.getItem("refreshToken");
      if (!refreshToken) return;
      try {
        const token = await refreshAccessToken();
        socket.auth = { token };
        if (!socket.connected) socket.connect();
      } catch (error) {
        console.error("Socket authentication recovery failed", error);
        if (localStorage.getItem("refreshToken") === refreshToken) {
          invalidateAuth();
        }
        socket.disconnect();
      }
    };
    const handleSocketConnectError = (error) => {
      if (/auth|token|jwt|expired/i.test(error?.message || "")) recoverSocketAuth();
    };

    window.addEventListener("auth:invalidated", handleAuthInvalidated);
    window.addEventListener("auth:updated", handleAuthUpdated);
    socket.on("connect_error", handleSocketConnectError);
    socket.on("disconnect", recoverSocketAuth);

    const restoreAuthentication = async () => {
      if (!localStorage.getItem("token") && !localStorage.getItem("refreshToken")) {
        if (mounted) setAuthReady(true);
        return;
      }

      try {
        const response = await API.get("/auth/me");
        if (!mounted) return;
        const verifiedUser = response.data?.user || null;
        setUser(verifiedUser);
        if (verifiedUser) {
          localStorage.setItem("user", JSON.stringify(verifiedUser));
          const token = localStorage.getItem("token");
          if (token) {
            socket.auth = { token };
            if (!socket.connected) socket.connect();
          }
        }
      } catch (error) {
        console.error("Failed to restore authentication state", error);
      } finally {
        if (mounted) setAuthReady(true);
      }
    };

    restoreAuthentication();
    return () => {
      mounted = false;
      window.removeEventListener("auth:invalidated", handleAuthInvalidated);
      window.removeEventListener("auth:updated", handleAuthUpdated);
      socket.off("connect_error", handleSocketConnectError);
      socket.off("disconnect", recoverSocketAuth);
    };
  }, []);

  const login = (data) => {
    const accessToken = data.accessToken || data.token;
    if (!accessToken || !data.user) return;

    localStorage.setItem("token", accessToken);
    localStorage.setItem("refreshToken", data.refreshToken || "");
    localStorage.setItem("user", JSON.stringify(data.user));

    setUser(data.user);
    setAuthReady(true);

    try {
      socket.auth = { token: accessToken };
      if (!socket.connected) socket.connect();
    } catch (err) {
      console.error("Socket connection error:", err);
    }
  };

  const logout = () => {
    const refreshToken = localStorage.getItem("refreshToken");
    if (refreshToken) {
      API.post("/auth/logout", { refreshToken }).catch((error) => {
        console.error("Server logout request failed", error);
      });
    }

    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
    setUser(null);

    try {
      socket.disconnect();
    } catch (err) {
      console.error("Socket disconnect error:", err);
    }
  };

  const updateUser = useCallback((updates) => {
    setUser((current) => {
      if (!current) return current;
      const safeUpdates = { ...(updates || {}) };
      delete safeUpdates.role;
      const nextUser = { ...current, ...safeUpdates, role: current.role };
      localStorage.setItem("user", JSON.stringify(nextUser));
      return nextUser;
    });
  }, []);
  
  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        updateUser,
        authReady,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
