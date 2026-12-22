import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Eigene AGENTS.md behalten: Next.js soll beim Start keinen Block hineinschreiben.
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Die Einstiegsadressen leiten nur weiter, dafür braucht es keine eigene Seite
  redirects: async () => [
    { source: "/praxis", destination: "/praxis/kalender", permanent: false },
    { source: "/arzt", destination: "/arzt/heute", permanent: false },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
