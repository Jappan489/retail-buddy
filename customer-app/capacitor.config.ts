import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.freshmart.customer",
  appName: "FreshMart",
  webDir: "dist",
  android: {
    allowMixedContent: true,
  },
};

export default config;
