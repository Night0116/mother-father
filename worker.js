export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "*";
    const cors = {
      "Access-Control-Allow-Origin": allowed === "*" ? "*" : allowed,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    if (allowed !== "*" && origin !== allowed) return json({ error: "Origin not allowed" }, 403);

    let body;
    try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }

    let messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length) return json({ error: "No user message" }, 400);

    const contents = messages.map((m) => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.text || "").slice(0, 4000) }],
    }));
    const system = String(body.system || "").slice(0, 3000);
    const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
        }),
      }
    );
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: data?.error?.message || "Gemini error" }, 502);
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
    if (!text) return json({ error: "Хоосон хариу ирлээ" }, 502);
    return json({ text });
  },
};
