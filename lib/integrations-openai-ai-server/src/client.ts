import OpenAI from "openai";

const hasBaseUrl = !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
const hasApiKey = !!process.env.AI_INTEGRATIONS_OPENAI_API_KEY;

if (!hasBaseUrl || !hasApiKey) {
  console.warn("WARNING: OpenAI environment variables (AI_INTEGRATIONS_OPENAI_BASE_URL / AI_INTEGRATIONS_OPENAI_API_KEY) not set. AI command processing fallback will be disabled.");
}

export const openai = hasBaseUrl && hasApiKey
  ? new OpenAI({
      apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
      baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    })
  : null;
