import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/reset-password"],
      disallow: ["/api/", "/auth/", "/assistant", "/calendar", "/community", "/settings", "/spaces", "/tasks", "/academics", "/notes", "/projects"],
    },
  };
}
