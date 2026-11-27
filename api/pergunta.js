import { GoogleGenAI } from "@google/genai";

const MAX_PERGUNTA_CHARS = 2000;
const INSTRUCAO_SISTEMA = [
  "Você é um assistente de estudos sobre a vida e a obra de Machado de Assis.",
  "Responda em português brasileiro, com clareza e finalidade educativa.",
  "Você não é Machado de Assis e não deve fingir ser o autor.",
  "Diferencie fatos documentados de interpretações literárias.",
  "Não invente citações, referências ou detalhes. Se não souber, diga isso.",
  "Mantenha as respostas concisas e incentive a consulta às obras."
].join(" ");

function responderErro(res, status, mensagem) {
  return res.status(status).json({ error: mensagem });
}

export default async function handler(req, res) {
  const origensPermitidas = (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((origem) => origem.trim())
    .filter(Boolean);
  const origem = req.headers.origin;

  res.setHeader("Vary", "Origin");

  if (!origem || !origensPermitidas.includes(origem)) {
    return responderErro(res, 403, "Origem não autorizada.");
  }

  res.setHeader("Access-Control-Allow-Origin", origem);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "600");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return responderErro(res, 405, "Método não permitido.");
  }

  if (!req.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
    return responderErro(res, 415, "Envie a pergunta como JSON.");
  }

  const pergunta = req.body?.pergunta;

  if (typeof pergunta !== "string" || !pergunta.trim()) {
    return responderErro(res, 400, "A pergunta é obrigatória.");
  }

  const perguntaLimpa = pergunta.trim();
  if (perguntaLimpa.length > MAX_PERGUNTA_CHARS) {
    return responderErro(res, 413, "A pergunta deve ter no máximo 2000 caracteres.");
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("A variável GEMINI_API_KEY não está configurada.");
    return responderErro(res, 500, "O serviço de respostas não está configurado.");
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const resultado = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      contents: perguntaLimpa,
      config: {
        systemInstruction: INSTRUCAO_SISTEMA,
        maxOutputTokens: 700,
        temperature: 0.4,
        httpOptions: {
          timeout: 15000,
          retryOptions: { attempts: 1 }
        }
      }
    });
    const resposta = resultado.text?.trim();

    if (!resposta) {
      console.error("O Gemini retornou uma resposta vazia.");
      return responderErro(res, 502, "Não foi possível gerar uma resposta.");
    }

    return res.status(200).json({ resposta });
  } catch (error) {
    console.error("Falha ao consultar o Gemini:", error);
    return responderErro(res, 502, "Não foi possível obter uma resposta agora.");
  }
}
