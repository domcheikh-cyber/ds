function extractTexts(node, out = []) {
  if (!node) return out;
  if (typeof node === "string") {
    if (node.trim()) out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) extractTexts(item, out);
    return out;
  }
  if (typeof node === "object") {
    if (typeof node.text === "string" && node.text.trim()) out.push(node.text);
    if (typeof node.content === "string" && node.content.trim()) out.push(node.content);
    for (const key of ["steps", "outputs", "output", "content", "parts", "candidates", "delta", "message"]) {
      if (node[key]) extractTexts(node[key], out);
    }
  }
  return out;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method Not Allowed" }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { statusCode: 500, body: JSON.stringify({ error: "GEMINI_API_KEY manquante sur Netlify" }) };
  }

  try {
    const { message, subject = "Histoire-Géographie", history = [] } = JSON.parse(event.body || "{}");
    if (!message || typeof message !== "string") {
      return { statusCode: 400, body: JSON.stringify({ error: "Message manquant" }) };
    }

    const systemPrompt = `Tu es un tuteur pédagogique pour un élève de 1ère Bac Sciences Mathématiques au Maroc sur le thème : ${subject}. Réponds en français clair, structuré et concis.`;
    const formattedHistory = history
      .map((item) => `${item.role === "model" ? "Tuteur" : "Élève"}: ${String(item.text || "")}`)
      .join("\n");
    const promptText = formattedHistory ? `${formattedHistory}\nÉlève: ${message}` : message;

    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model: "models/gemini-3.5-flash-lite",
        system_instruction: systemPrompt,
        input: promptText,
        store: false,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      return {
        statusCode: res.status,
        body: JSON.stringify({ error: data.error?.message || `Erreur API (${res.status})` }),
      };
    }

    // Extraction prioritaire sur steps (Interactions API) puis reste de l'objet
    const texts = extractTexts(data.steps);
    let reply = texts.join("\n").trim();

    if (!reply) {
      const fallbackTexts = extractTexts(data);
      reply = fallbackTexts.join("\n").trim();
    }

    if (!reply) {
      // Aperçu compact des types de steps pour savoir quoi cibler si ça reste vide
      const stepSummary = Array.isArray(data.steps)
        ? data.steps.map((s) => s?.type || Object.keys(s || {}).join("/")).join(", ")
        : "aucun";
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reply: `Toujours vide (status=${data.status}). Types de steps : ${stepSummary}`,
        }),
      };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply }),
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Erreur interne" }) };
  }
};
