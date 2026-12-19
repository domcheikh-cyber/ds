exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method Not Allowed" }),
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "GEMINI_API_KEY manquante sur Netlify" }),
    };
  }

  try {
    const { message, subject = "Histoire-Géographie", history = [] } = JSON.parse(event.body || "{}");

    if (!message || typeof message !== "string") {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Message manquant" }),
      };
    }

    const systemPrompt = `Tu es un tuteur pédagogique pour un élève de 1ère Bac Sciences Mathématiques au Maroc sur le thème : ${subject}. Réponds en français clair, structuré et concis.`;

    const formattedHistory = history
      .map((item) => `${item.role === "model" ? "Tuteur" : "Élève"}: ${String(item.text || "")}`)
      .join("\n");

    const promptText = formattedHistory
      ? `${formattedHistory}\nÉlève: ${message}`
      : message;

    // Essai 1 : Interactions API (recommandée par le message d'erreur)
    let response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model: "models/gemini-3.5-flash-lite",
        system_instruction: systemPrompt,
        input: promptText,
      }),
    });

    let data = await response.json();

    // Si l'endpoint interactions renvoie 404/400 sur ton compte, fallback generateContent avec le même modèle
    if (!response.ok && (response.status === 404 || response.status === 400)) {
      const contents = [
        ...history.map((item) => ({
          role: item.role === "model" ? "model" : "user",
          parts: [{ text: String(item.text || "") }],
        })),
        {
          role: "user",
          parts: [{ text: message }],
        },
      ];

      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
          }),
        }
      );
      data = await response.json();
    }

    if (!response.ok) {
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: data.error?.message || "Erreur API Gemini" }),
      };
    }

    const reply =
      data.outputs?.find((o) => o.type === "text")?.text ||
      data.output?.text ||
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join("\n") ||
      "Aucune réponse générée.";

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message || "Erreur interne" }),
    };
  }
};
