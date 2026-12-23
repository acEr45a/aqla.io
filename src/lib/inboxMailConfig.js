export const MAIL_NAME = "AQLA";
export const MAIL_EMAIL = "developer@aqla.io";
export const MAIL_FROM = `${MAIL_NAME} <${MAIL_EMAIL}>`;
export const DEFAULT_SIGNATURE = "<p>AQLA<br>developer@aqla.io</p>";
export const MAIL_CATEGORIES = ["Primary", "Support", "System Updates"];

export function mailCategory(category) {
  if (!category || /patient|clinical|care|protocol/i.test(category)) return "Support";
  return MAIL_CATEGORIES.includes(category) ? category : "Support";
}

export function isOutboundMail(message) {
  return message.sender_email?.toLowerCase().endsWith("@aqla.io") || false;
}

export function textToMailHtml(text) {
  const escaped = String(text || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  return `<p>${escaped.replace(/\n/g, "<br>")}</p>`;
}

export function attachmentUrl(attachment) {
  const url = attachment?.url;
  if (typeof url !== "string") return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (/^data:(?:image\/(?:png|jpeg|gif|webp)|application\/pdf);base64,/i.test(url)) return url;
  return null;
}

export const MAIL_ACTION = "inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:bg-accent hover:text-foreground active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";
export const MAIL_PRIMARY = "inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary/90 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:opacity-40";
export const MAIL_INPUT = "w-full min-w-0 rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/60 disabled:opacity-50";
