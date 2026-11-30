import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permet de construire et tester dans un autre dossier pendant que "npm run dev" tourne.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@electric-sql/pglite", "pg", "nodemailer"],
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

export default nextConfig;
