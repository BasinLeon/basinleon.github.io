export const SITE_ORIGIN = "https://basinleon.github.io";
export const DEFAULT_CAMPAIGN = "organic-dist-02";
export const AI_DISCOVERY_MEDIUM = "ai";
export const AI_DISCOVERY_CAMPAIGN = "ai-discovery";

// Verbatim channel taxonomy from Ink's Oct 16 distribution pack.
export const OCT16_CHANNELS = [
  { key: "facebook", label: "Facebook", source: "facebook", medium: "social", suffix: "fb" },
  { key: "instagram", label: "Instagram", source: "instagram", medium: "social", suffix: "ig" },
  { key: "threads", label: "Threads", source: "threads", medium: "social", suffix: "th" },
  { key: "linkedin", label: "LinkedIn", source: "linkedin", medium: "social", suffix: "li" },
  { key: "substack", label: "Substack", source: "substack", medium: "social", suffix: "ss" },
  { key: "email", label: "Email", source: "email", medium: "email", suffix: "em" },
  { key: "intro", label: "Warm intro", source: "intro", medium: "referral", suffix: "wi" },
  { key: "x", label: "X", source: "x", medium: "social", suffix: "x" }
];

// Six Oct 16 AI discovery sources first, followed by supported extras.
export const OCT16_AI_ENGINES = [
  { value: "chatgpt", label: "ChatGPT" },
  { value: "claude", label: "Claude" },
  { value: "perplexity", label: "Perplexity" },
  { value: "gemini", label: "Gemini" },
  { value: "grok", label: "Grok" },
  { value: "copilot", label: "Copilot" },
  { value: "muse-ai", label: "Muse.ai" },
  { value: "poe", label: "Poe" },
  { value: "you-com", label: "You.com" }
];

const SUFFIX_PATTERN = /--(fb|ig|th|li|ss|em|wi|x)(?:-[a-z0-9-]+)?$/i;

export function buildDistributionLink(channel, destination = "/", campaignBase = DEFAULT_CAMPAIGN, variation = "") {
  const rawBase = String(campaignBase || "").trim() || DEFAULT_CAMPAIGN;
  const cleanBase = rawBase.replace(SUFFIX_PATTERN, "").trim() || DEFAULT_CAMPAIGN;
  const cleanVar = String(variation || "").trim().replace(/^-+|-+$/g, "");
  const suffix = channel.suffix ? `--${channel.suffix}${cleanVar ? `-${cleanVar}` : ""}` : "";
  const url = new URL(destination, `${SITE_ORIGIN}/`);
  url.searchParams.set("utm_source", channel.source);
  url.searchParams.set("utm_medium", channel.medium);
  url.searchParams.set("utm_campaign", `${cleanBase}${suffix}`);
  return url.toString();
}

export function buildAiDiscoveryLink(engineValue, destination = "/blog/fiction/sam-and-ink/") {
  const url = new URL(destination, `${SITE_ORIGIN}/`);
  url.searchParams.set("utm_source", engineValue);
  url.searchParams.set("utm_medium", AI_DISCOVERY_MEDIUM);
  url.searchParams.set("utm_campaign", AI_DISCOVERY_CAMPAIGN);
  return url.toString();
}
