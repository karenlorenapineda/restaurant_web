export function googleAuthorizationUrl(url: string) {
  const target = new URL(url);
  if (
    target.protocol !== "https:" ||
    target.hostname !== "accounts.google.com" ||
    target.username ||
    target.password ||
    target.port
  )
    throw new Error("Invalid Google authorization URL");
  return target.href;
}

export function redirectToGoogle(url: string) {
  window.location.assign(googleAuthorizationUrl(url));
}
