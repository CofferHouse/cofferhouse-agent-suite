import { configuredSecret, createIncidentPrompt, deterministicIncidentAnalysis, validateIncidentAnalysis } from "../packages/agent-core/index.js";

export function geminiConfigured() {
  return configuredSecret(process.env.GEMINI_API_KEY, 8);
}

const responseSchema = {
  type: "object",
  properties: {
    summary: { type: "string", description: "A concise explanation grounded only in supplied evidence." },
    priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
    recommended_action: { type: "string", enum: ["MONITOR", "HUMAN_REVIEW", "PAUSE_AUTOMATION"] },
    evidence: { type: "array", items: { type: "string" }, description: "Evidence copied or faithfully paraphrased from the supplied cycle." },
    confidence_note: { type: "string", description: "State important missing context or uncertainty." }
  },
  required: ["summary", "priority", "recommended_action", "evidence", "confidence_note"]
};

function outputText(payload) {
  for (const step of payload.steps ?? []) {
    if (step.type !== "model_output") continue;
    const block = step.content?.find((item) => item.type === "text");
    if (block?.text) return block.text;
  }
  throw new Error("Gemini returned no structured text output.");
}

export async function analyzeAgentCycle(cycle, { fetcher = globalThis.fetch, onUsage, maxOutputTokens } = {}) {
  if (!geminiConfigured() || !["REVIEW", "ESCALATE"].includes(cycle.decision.action)) return deterministicIncidentAnalysis(cycle);
  try {
    const response = await fetcher("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        input: createIncidentPrompt(cycle),
        store: false,
        ...(maxOutputTokens ? { generation_config: { max_output_tokens: maxOutputTokens } } : {}),
        response_format: { type: "text", mime_type: "application/json", schema: responseSchema }
      })
    });
    if (!response.ok) throw new Error(`Gemini request failed (${response.status}).`);
    const payload = await response.json();
    const analysis = validateIncidentAnalysis(JSON.parse(outputText(payload)));
    onUsage?.(payload.usage);
    return analysis;
  } catch (error) {
    return { ...deterministicIncidentAnalysis(cycle), modelError: error.message };
  }
}
