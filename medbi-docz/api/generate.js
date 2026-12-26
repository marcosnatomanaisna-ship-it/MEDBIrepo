
const crypto = require("node:crypto");

// =====================================================
// MEDBI DOCZ AI — PROVIDERS CONFIGURATION
// Exclusivamente os 5 fornecedores configurados.
// =====================================================

const PROVIDERS = [
  {
    id: "gemini",
    label: "Google Gemini",
    key: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash"
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    key: "OPENROUTER_API_KEY",
    url: "https://openrouter.ai/api/v1/chat/completions",
    model: process.env.OPENROUTER_MODEL || "openrouter/free"
  },
  {
    id: "sambanova",
    label: "SambaNova",
    key: "SAMBANOVA_API_KEY",
    url: "https://api.sambanova.ai/v1/chat/completions",
    model: process.env.SAMBANOVA_MODEL || "gpt-oss-120b"
  },
  {
    id: "cohere",
    label: "Cohere",
    key: "COHERE_API_KEY",
    url: "https://api.cohere.ai/compatibility/v1/chat/completions",
    model: process.env.COHERE_MODEL || "command-a-plus-05-2026"
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    key: "CLOUDFLARE_API_TOKEN",
    url: process.env.CLOUDFLARE_ACCOUNT_ID
      ? `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`
      : "",
    model: process.env.CLOUDFLARE_MODEL ||
      "@cf/google/gemma-4-26b-a4b-it"
  }
];

const TIMEOUT_MS = Math.min(
  20000,
  Math.max(5000, Number(process.env.MEDBI_PROVIDER_TIMEOUT_MS) || 12000)
);

const MAX_CONTENT_LENGTH = 65000;

const ALLOWED_FORMATS = ["docx", "pdf", "pptx", "xlsx"];

// =====================================================
// RESPONSE HELPERS
// =====================================================

function json(res, status, payload) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(payload));
}

function safeMessage(value) {
  return String(value || "Erro desconhecido do fornecedor.")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 350);
}

function isConfigured(provider) {
  return Boolean(
    process.env[provider.key] &&
    provider.url &&
    (provider.id !== "cloudflare" ||
      process.env.CLOUDFLARE_ACCOUNT_ID)
  );
}

// =====================================================
// JSON EXTRACTION AND VALIDATION
// =====================================================

function extractContent(content) {
  if (Array.isArray(content)) {
    return content
      .map(part => {
        if (typeof part === "string") return part;
        return part?.text || "";
      })
      .filter(Boolean)
      .join("\n");
  }

  if (typeof content === "string") return content;

  throw new Error("O fornecedor devolveu um formato de resposta inválido.");
}

function extractJSON(content) {
  const raw = extractContent(content)
    .replace(/^\uFEFF/, "")
    .trim();

  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    // Procura um objeto JSON dentro da resposta.
  }

  const start = cleaned.indexOf("{");

  if (start === -1) {
    throw new Error("O fornecedor não devolveu JSON válido.");
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < cleaned.length; i++) {
    const char = cleaned[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth++;
    } else if (char === "}") {
      depth--;

      if (depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1));
        } catch (_) {
          throw new Error("O JSON produzido está malformado.");
        }
      }
    }
  }

  throw new Error("A resposta JSON está incompleta ou truncada.");
}

function validateGeneratedContent(content, format) {
  const parsed = extractJSON(content);

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("A resposta não contém um objeto JSON válido.");
  }

  if (format === "pptx") {
    if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
      throw new Error("A apresentação não contém diapositivos.");
    }
  }

  if (format === "xlsx") {
    if (!Array.isArray(parsed.sheets) || parsed.sheets.length === 0) {
      throw new Error("A folha de cálculo não contém folhas válidas.");
    }
  }

  if (["docx", "pdf"].includes(format)) {
    if (!Array.isArray(parsed.sections)) {
      throw new Error("O documento não contém secções válidas.");
    }
  }

  return parsed;
}

// =====================================================
// PROVIDER REQUEST
// =====================================================

async function callProvider(provider, body) {
  const controller = new AbortController();
  const started = Date.now();

  const timer = setTimeout(
    () => controller.abort(),
    TIMEOUT_MS
  );

  try {
    const headers = {
      "Authorization": `Bearer ${process.env[provider.key]}`,
      "Content-Type": "application/json"
    };

    if (provider.id === "openrouter") {
      headers["HTTP-Referer"] =
        process.env.APP_PUBLIC_URL || "https://medbidocz.vercel.app";

      headers["X-Title"] = "MEDBI DOCZ AI";
    }

    const requestBody = {
      model: provider.model,
      messages: body.messages,
      temperature: Number.isFinite(Number(body.temperature))
        ? Math.min(1, Math.max(0, Number(body.temperature)))
        : 0.35,
      max_tokens: Math.min(
        8000,
        Math.max(1000, Number(body.max_tokens) || 6000)
      ),
      stream: false
    };

    const response = await fetch(provider.url, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    let data;

    try {
      data = await response.json();
    } catch (_) {
      throw new Error(`HTTP ${response.status}: resposta inválida.`);
    }

    if (!response.ok) {
      const message =
        data?.error?.message ||
        data?.message ||
        data?.errors?.[0]?.message ||
        `HTTP ${response.status}`;

      const error = new Error(safeMessage(message));
      error.status = response.status;
      throw error;
    }

    const choice = data?.choices?.[0];
    const content = choice?.message?.content;

    if (!choice || content == null) {
      throw new Error("O fornecedor devolveu uma resposta vazia.");
    }

    if (choice.finish_reason === "length") {
      throw new Error("Resposta truncada: limite de tokens atingido.");
    }

    const parsed = validateGeneratedContent(
      content,
      body.format
    );

    return {
      id: data.id || `medbi-${Date.now()}`,
      object: "chat.completion",
      provider: provider.label,
      model: data.model || provider.model,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify(parsed)
          },
          finish_reason: choice.finish_reason || "stop"
        }
      ],
      usage: data.usage || null,
      elapsed_ms: Date.now() - started
    };

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        `Tempo de espera excedido (${TIMEOUT_MS / 1000}s).`
      );
    }

    throw error;

  } finally {
    clearTimeout(timer);
  }
}

// =====================================================
// MAIN API HANDLER
// =====================================================

module.exports = async function handler(req, res) {

  // CORS
  const origin = req.headers.origin;
  const allowedOrigin = process.env.APP_PUBLIC_URL;

  res.setHeader(
    "Access-Control-Allow-Origin",
    allowedOrigin || "*"
  );

  res.setHeader(
    "Vary",
    "Origin"
  );

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (
    allowedOrigin &&
    origin &&
    origin !== allowedOrigin
  ) {
    return json(res, 403, {
      error: "Origem não autorizada."
    });
  }

  if (req.method === "OPTIONS") {
    res.status(204);
    return res.end();
  }

  // STATUS DOS FORNECEDORES
  if (req.method === "GET") {
    return json(res, 200, {
      mode: "automatic-fallback",
      total_providers: PROVIDERS.length,
      configured_providers: PROVIDERS.filter(isConfigured).length,
      providers: PROVIDERS.map(provider => ({
        id: provider.id,
        label: provider.label,
        configured: isConfigured(provider)
      }))
    });
  }

  if (req.method !== "POST") {
    return json(res, 405, {
      error: "Método não permitido."
    });
  }

  // ACCESS CODE
  const expectedCode = process.env.MEDBI_DOCZ_ACCESS_CODE;

  if (!expectedCode) {
    return json(res, 503, {
      error: "O administrador ainda não configurou MEDBI_DOCZ_ACCESS_CODE na Vercel."
    });
  }

  const suppliedCode = String(
    req.headers.authorization || ""
  ).replace(/^Bearer\s+/i, "").trim();

  const expectedBuffer = Buffer.from(expectedCode);
  const suppliedBuffer = Buffer.from(suppliedCode);

  const validCode =
    suppliedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(
      suppliedBuffer,
      expectedBuffer
    );

  if (!validCode) {
    return json(res, 401, {
      error: "Código de acesso inválido."
    });
  }

  // VALIDATE REQUEST
  const body = req.body || {};

  if (
    !Array.isArray(body.messages) ||
    body.messages.length === 0 ||
    !body.messages.every(message =>
      message &&
      ["system", "user", "assistant"].includes(message.role) &&
      typeof message.content === "string"
    )
  ) {
    return json(res, 400, {
      error: "Pedido inválido: mensagens ausentes ou malformadas."
    });
  }

  const totalChars = body.messages.reduce(
    (sum, message) => sum + message.content.length,
    0
  );

  if (totalChars > MAX_CONTENT_LENGTH) {
    return json(res, 413, {
      error: "O conteúdo enviado é demasiado extenso."
    });
  }

  const format = String(body.format || "").toLowerCase();

  if (!ALLOWED_FORMATS.includes(format)) {
    return json(res, 400, {
      error: "Formato não suportado. Utilize DOCX, PDF, PPTX ou XLSX."
    });
  }

  // PROVIDER ORDER
  const requestedOrder = String(
    process.env.MEDBI_PROVIDER_ORDER ||
    "gemini,openrouter,sambanova,cohere,cloudflare"
  )
    .split(",")
    .map(id => id.trim().toLowerCase())
    .filter(Boolean);

  const providerMap = new Map(
    PROVIDERS.map(provider => [provider.id, provider])
  );

  const providers = requestedOrder
    .map(id => providerMap.get(id))
    .filter((provider, index, array) =>
      provider &&
      array.indexOf(provider) === index &&
      isConfigured(provider)
    );

  if (providers.length === 0) {
    return json(res, 503, {
      error: "Nenhum dos cinco fornecedores está configurado corretamente."
    });
  }

  // AUTOMATIC FALLBACK
  const attempts = [];

  for (const provider of providers) {
    const started = Date.now();

    try {
      const result = await callProvider(provider, body);

      attempts.push({
        provider: provider.label,
        status: "success",
        elapsed_ms: Date.now() - started
      });

      return json(res, 200, {
        ...result,
        mode: "automatic-fallback",
        attempts
      });

    } catch (error) {

      attempts.push({
        provider: provider.label,
        status: "failed",
        http_status: error.status || 0,
        reason: safeMessage(error.message),
        elapsed_ms: Date.now() - started
      });

      // Continua automaticamente para o próximo fornecedor.
      continue;
    }
  }

  // ALL PROVIDERS FAILED
  return json(res, 502, {
    error: "Não foi possível gerar o documento. Todos os fornecedores configurados falharam ou excederam o tempo de resposta.",
    total_attempts: attempts.length,
    attempts
  });
};
