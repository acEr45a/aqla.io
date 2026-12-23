import { apiClient } from "@/api/apiClient";

let settingsCache = null;
let loading;

export async function getPublicSettings() {
  if (settingsCache) return settingsCache;
  try {
    const res = await apiClient.functions.invoke("getAppSettings", {});
    settingsCache = res?.data ?? res ?? { test_mode: false };
    return settingsCache;
  } catch {
    settingsCache = { test_mode: false };
    return settingsCache;
  }
}

export function clearSettingsCache() {
  settingsCache = null;
}

export async function getTurnstileSiteKey() {
  let key = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  if (!key) {
    const settings = await getPublicSettings();
    key = settings?.turnstile_site_key || settings?.captcha?.site_key;
  }
  if (typeof key !== "string" || !key.trim() || /^[123]x0{8}/i.test(key.trim())) {
    throw new Error("Verification is not configured.");
  }
  return key.trim();
}

export function loadTurnstile() {
  if (window.turnstile?.render) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error("Verification could not load."));
    };
    const timer = setTimeout(fail, 12000);
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile?.render) resolve();
      else fail();
    };
    document.head.appendChild(script);
  }).catch(error => {
    loading = undefined;
    throw error;
  });
  return loading;
}
