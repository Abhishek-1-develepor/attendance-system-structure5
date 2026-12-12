import axios from "axios";
import socket from "./socket";

const API_BASE_URL = import.meta.env.VITE_API_URL.replace(/\/+$/, "");

const API = axios.create({
  baseURL: API_BASE_URL
});

let refreshPromise = null;
let refreshingToken = null;

const invalidateAuth = () => {
  if (!localStorage.getItem("token") && !localStorage.getItem("refreshToken")) return;
  localStorage.removeItem("token");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event("auth:invalidated"));
  if (window.location.pathname !== "/login") {
    window.history.replaceState({}, "", "/login");
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
};

export { invalidateAuth };

export const refreshAccessToken = async () => {
  const refreshToken = localStorage.getItem("refreshToken");
  if (!refreshToken) throw new Error("No refresh token available");

  if (refreshPromise && refreshingToken === refreshToken) return refreshPromise;

  const currentPromise = axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken })
    .then((res) => {
      if (localStorage.getItem("refreshToken") !== refreshToken) {
        throw new Error("Authentication changed during token refresh");
      }
      const newToken = res.data.accessToken || res.data.token;
      const newRefreshToken = res.data.refreshToken || refreshToken;
      if (!newToken) throw new Error("Refresh response did not include an access token");
      localStorage.setItem("token", newToken);
      localStorage.setItem("refreshToken", newRefreshToken);
      socket.auth = { token: newToken };
      if (res.data.role) {
        try {
          const user = JSON.parse(localStorage.getItem("user") || "null");
          if (user) {
            localStorage.setItem("user", JSON.stringify({ ...user, role: res.data.role }));
            window.dispatchEvent(new Event("auth:updated"));
          }
        } catch {
          localStorage.removeItem("user");
        }
      }
      return newToken;
    })
    .finally(() => {
      if (refreshPromise === currentPromise) {
        refreshPromise = null;
        refreshingToken = null;
      }
    });

  refreshPromise = currentPromise;
  refreshingToken = refreshToken;
  return currentPromise;
};

API.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
});

API.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401
      && originalRequest
      && !originalRequest._retry
      && !["/auth/refresh", "/auth/login", "/auth/register", "/auth/logout"]
        .some((endpoint) => String(originalRequest.url || "").includes(endpoint))
    ) {
      originalRequest._retry = true;
      const refreshTokenBefore = localStorage.getItem("refreshToken");
      try {
        const newToken = await refreshAccessToken();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = 'Bearer ' + newToken;
        return API(originalRequest);
      } catch (refreshError) {
        if (localStorage.getItem("refreshToken") === refreshTokenBefore) {
          invalidateAuth();
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

export default API;
