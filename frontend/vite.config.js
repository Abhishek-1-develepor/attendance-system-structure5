// import { defineConfig } from 'vite'
// import react from '@vitejs/plugin-react'

// // https://vite.dev/config/
// export default defineConfig({
//   plugins: [react()],
// })

import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const backendEnvDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../backend");

export default defineConfig(({ mode }) => {
  const backendEnv = loadEnv(mode, backendEnvDirectory, "");
  const requiredValues = ["DEFAULT_ADMIN_EMAIL", "FRONTEND_PORT", "API_BASE_URL", "SOCKET_URL"];
  const missing = requiredValues.filter((name) => !backendEnv[name]?.trim());

  if (missing.length) {
    throw new Error(`Missing required backend environment variables for frontend build: ${missing.join(", ")}`);
  }

  const frontendPort = Number(backendEnv.FRONTEND_PORT);
  if (!Number.isInteger(frontendPort) || frontendPort < 1 || frontendPort > 65535) {
    throw new Error("FRONTEND_PORT must be an integer between 1 and 65535");
  }

  for (const name of ["API_BASE_URL", "SOCKET_URL"]) {
    try {
      new URL(backendEnv[name]);
    } catch {
      throw new Error(`${name} must be a valid absolute URL`);
    }
  }

  return {
    define: {
      "import.meta.env.VITE_DEFAULT_ADMIN_EMAIL": JSON.stringify(backendEnv.DEFAULT_ADMIN_EMAIL),
      "import.meta.env.VITE_API_URL": JSON.stringify(backendEnv.API_BASE_URL),
      "import.meta.env.VITE_SOCKET_URL": JSON.stringify(backendEnv.SOCKET_URL)
    },
    server: {
      port: frontendPort,
      strictPort: true
    },
    plugins: [
      react(),
      tailwindcss()
    ]
  };
});