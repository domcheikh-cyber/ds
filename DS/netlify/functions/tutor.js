export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "GEMINI_API_KEY manquante sur Netlify." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: "JSON invalide." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const question = (body?.question || "").trim();
  const context = (body?.context || "").slice(0, 6000);
  if (!question) {
    return new Response(
      JSON.stringify({ error: "Question vide." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    "Tu es un prof particulier d'Histoire-Géo pour la 1ère Bac SM au Maroc.",
    "Réponds en français (ou en arabe si l'élève demande), de façon claire, structurée et honnête.",
    "Appuie-toi sur le contexte fourni si pertinent et dis-le si une info n'y est pas.",
    context ? `\nContexte de la leçon :\n${context}` : "",
    `\nQuestion : ${question}`,
  ].join("\n");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    }),
  });

  if (!res.ok) {
    return new Response(
      JSON.stringify({ error: `Erreur API Gemini (${res.status}).` }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  const data = await res.json();
  const answer =
    data?.candidates?.[0]?.content?.parts?.[0]?.text ||
    "Aucune réponse générée.";

  return new Response(JSON.stringify({ answer }), {
    headers: { "Content-Type": "application/json" },
  });
};