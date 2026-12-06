import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { GoogleOAuthConfiguration } from "./google-oauth.service";
export function googleSettings(
  env: Record<string, string | undefined>,
): GoogleOAuthConfiguration | null {
  const names = [
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "GOOGLE_OAUTH_REDIRECT_URI",
  ] as const;
  const values = names.map((key) => env[key]?.trim() ?? "");
  if (values.every((value) => !value)) return null;
  if (values.some((value) => !value))
    throw new Error(
      "Configure all three GOOGLE_OAUTH settings or leave them empty",
    );
  const [clientId, clientSecret, redirectUri] = values as [
    string,
    string,
    string,
  ];
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    throw new Error("Invalid GOOGLE_OAUTH_REDIRECT_URI");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/api/auth/google/callback" ||
    url.href !== redirectUri
  )
    throw new Error(
      "GOOGLE_OAUTH_REDIRECT_URI must be a canonical HTTPS URL ending in /api/auth/google/callback",
    );
  return { clientId, clientSecret, redirectUri };
}
@Injectable()
export class GoogleOAuthConfig {
  readonly settings: GoogleOAuthConfiguration | null;
  constructor(config: ConfigService) {
    this.settings = googleSettings(
      Object.fromEntries(
        [
          "GOOGLE_OAUTH_CLIENT_ID",
          "GOOGLE_OAUTH_CLIENT_SECRET",
          "GOOGLE_OAUTH_REDIRECT_URI",
        ].map((key) => [key, config.get<string>(key)]),
      ),
    );
  }
}
