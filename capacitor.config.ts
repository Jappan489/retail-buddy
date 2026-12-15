import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.retailbuddy.shop",
  appName: "Retail Buddy",
  webDir: "dist/client",
  android: {
    allowMixedContent: true,
  },
};

export default config;
