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
    if (typeof node.text === "string" && node.text.trim()) {
      out.push(node.text);
    }
    if (node.outputs) extractTexts(node.outputs, out);
    if (node.output) extractTexts(node.output, out);
    if (node.content) extractTexts(node.content, out);
    if (node.parts) extractTexts(node.parts, out);
    if (node.candidates) extractTexts(node.candidates, out);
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

    const texts = extractTexts(data);
    const reply = texts.join("\n").trim();

    if (!reply) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reply: `Réponse vide (status=${data.status || "inconnu"}). Clés reçues : ${Object.keys(data).join(", ")}`,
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
