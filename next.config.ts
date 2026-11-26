import type { NextConfig } from "next";

const config: NextConfig = {
  outputFileTracingExcludes: {
    "/api/business-prospects": ["./outputs/maps-scraper/**/*"],
  },
};

export default config;
