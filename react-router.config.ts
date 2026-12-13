import type { Config } from "@react-router/dev/config";

export default {
  // Server-side render by default, so preserve this setting.
  ssr: true,
  // Render terminates TLS, while React Router may reconstruct the internal action URL as HTTP.
  // Allow only the deployed public host; do not add wildcard origins.
  allowedActionOrigins: ["teambudget-latest.onrender.com"],
} satisfies Config;
