// "Ask Claude" and star-reason feedback. Only works when the ANTHROPIC_API_KEY secret is set.
import Anthropic from "@anthropic-ai/sdk";

export async function onRequestPost({ request, env }) {
  if (!env.ANTHROPIC_API_KEY) return Response.json({ error: "Claude isn't switched on for this site." }, { status: 503 });

  let prompt;
  try { ({ prompt } = await request.json()); } catch { return Response.json({ error: "invalid JSON" }, { status: 400 }); }
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 80_000) {
    return Response.json({ error: "prompt must be a non-empty string under 80k characters" }, { status: 400 });
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    });
    if (response.stop_reason === "refusal") return Response.json({ error: "Claude declined that one." }, { status: 422 });
    const text = response.content.filter(b => b.type === "text").map(b => b.text).join("").trim();
    return Response.json({ text });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return Response.json({ error: "Rate limited. Try again shortly." }, { status: 429 });
    if (err instanceof Anthropic.AuthenticationError) return Response.json({ error: "The Anthropic key is invalid." }, { status: 502 });
    if (err instanceof Anthropic.APIError) return Response.json({ error: "Claude couldn't answer that time." }, { status: 502 });
    throw err;
  }
}
