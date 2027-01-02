import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  server: {
    allowedHosts: [
      "8c83-114-10-24-165.ngrok-free.app",
      "11f6-114-10-24-165.ngrok-free.app",
    ],
  },
});
