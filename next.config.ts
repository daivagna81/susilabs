import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";
const isDockerBuild = process.env.DOCKER_BUILD === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  ...(isGithubPages
    ? {
        output: "export",
        trailingSlash: true,
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
      }
    : {
        ...(isDockerBuild ? { output: "standalone" } : {}),
        experimental: {
          serverActions: {
            bodySizeLimit: "512mb",
          },
        },
      }),
};

export default nextConfig;
