
const crypto = require("node:crypto");

// ============================================
// MEDBI DOCZ AI — PROVEDORES DE INTELIGÊNCIA ARTIFICIAL
// Apenas os cinco fornecedores configurados
// ============================================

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
    model: process.env.CLOUDFLARE_MODEL || "@cf/google/gemma-4-26b-a4b-it"
  }
];

// ============================================
// CONFIGURAÇÕES GERAIS
// ============================================

const RETRYABLE_STATUS = new Set([
  400, 401, 403, 404, 408, 409,
  425, 429, 500, 502, 503, 504
]);

const PROVIDER_TIMEOUT_MS = 7000;
const MAX_INPUT_CHARS = 65000;

// ============================================
// RESPOSTAS JSON
// ============================================

function json(res, status, payload) {
  res.status(status);
  res.setHeader(
    "Content-Type",
    "application/json; charset=utf-8"
  );
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

// ============================================
// VERIFICAÇÃO DOS FORNECEDORES
// ============================================

function configured(provider) {
  return Boolean(
    process.env[provider.key] &&
    provider.url &&
    (
      provider.id !== "cloudflare" ||
      process.env.CLOUDFLARE_ACCOUNT_ID
    )
  );
}

function safeMessage(value) {
  return String(
    value || "Erro sem detalhe devolvido pelo fornecedor."
  ).slice(0, 420);
}

// ============================================
// VALIDAÇÃO DO CONTEÚDO GERADO
// ============================================

function validateGeneratedContent(content, format) {
  const raw = Array.isArray(content)
    ? content.map(part => part?.text || "").join("\n")
    : String(content || "");

  const cleaned = raw
    .replace(/^\uFEFF/, "")
    .replace(/```(?:json)?/gi, "")
    .trim();

  let parsed;

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");

    if (start < 0) {
      throw new Error(
        "O fornecedor não devolveu JSON válido."
      );
    }

    let depth = 0;
    let inString = false;
    let escaped = false;
    let found = false;

    for (let i = start; i < cleaned.length; i++) {
      const ch = cleaned[i];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }

        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;

        if (depth === 0) {
          parsed = JSON.parse(
            cleaned.slice(start, i + 1)
          );

          found = true;
          break;
        }
      }
    }

    if (!found) {
      throw new Error(
        "A resposta JSON do fornecedor está incompleta."
      );
    }
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed)
  ) {
    throw new Error(
      "A resposta não é um objeto JSON."
    );
  }

  if (
    format === "pptx" &&
    (
      !Array.isArray(parsed.slides) ||
      !parsed.slides.length
    )
  ) {
    throw new Error(
      "A apresentação não contém diapositivos válidos."
    );
  }

  if (
    format === "xlsx" &&
    (
      !Array.isArray(parsed.sheets) ||
      !parsed.sheets.length
    )
  ) {
    throw new Error(
      "A folha de cálculo não contém folhas válidas."
    );
  }

  if (
    ["docx", "pdf"].includes(format) &&
    !Array.isArray(parsed.sections)
  ) {
    throw new Error(
      "O documento não contém secções válidas."
    );
  }
}

// ============================================
// COMUNICAÇÃO COM CADA FORNECEDOR
// ============================================

async function callProvider(provider, body) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    PROVIDER_TIMEOUT_MS
  );

  try {
    const headers = {
      Authorization: `Bearer ${process.env[provider.key]}`,
      "Content-Type": "application/json"
    };

    if (provider.id === "openrouter") {
      headers["HTTP-Referer"] =
        process.env.APP_PUBLIC_URL ||
        "https://medbidocz.vercel.app";

      headers["X-Title"] = "MEDBI DOCZ AI";
    }

    const response = await fetch(provider.url, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: provider.model,
        messages: body.messages,
        temperature: Number.isFinite(body.temperature)
          ? Math.min(1, Math.max(0, body.temperature))
          : 0.35,
        max_tokens: Math.min(
          8000,
          Math.max(1000, Number(body.max_tokens) || 6000)
        ),
        stream: false
      })
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error(
        `HTTP ${response.status}: resposta não JSON.`
      );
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

    if (
      !choice ||
      content == null ||
      (
        typeof content === "string" &&
        !content.trim()
      )
    ) {
      throw new Error(
        "Resposta vazia ou incompatível com Chat Completions."
      );
    }

    if (choice.finish_reason === "length") {
      throw new Error(
        "Resposta truncada pelo limite de tokens do fornecedor."
      );
    }

    validateGeneratedContent(content, body.format);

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
            content
          },
          finish_reason: choice.finish_reason || "stop"
        }
      ],
      usage: data.usage || null
    };

  } finally {
    clearTimeout(timer);
  }
}

// ============================================
// FUNÇÃO PRINCIPAL — API MEDBI DOCZ AI
// ============================================

module.exports = async function handler(req, res) {

  // CORS

  res.setHeader(
    "Access-Control-Allow-Origin",
    process.env.APP_PUBLIC_URL || "*"
  );

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  // Informações dos fornecedores

  if (req.method === "GET") {
    return json(res, 200, {
      mode: "automatic-fallback",
      providers: PROVIDERS.map(provider => ({
        id: provider.id,
        label: provider.label,
        configured: configured(provider)
      }))
    });
  }

  // Apenas POST permitido para geração

  if (req.method !== "POST") {
    return json(res, 405, {
      error: "Método não permitido."
    });
  }

  // ==========================================
  // AUTENTICAÇÃO
  // ==========================================

  const expectedCode =
    process.env.MEDBI_DOCZ_ACCESS_CODE;

  const suppliedCode = String(
    req.headers.authorization || ""
  )
    .replace(/^Bearer\s+/i, "")
    .trim();

  if (!expectedCode) {
    return json(res, 503, {
      error:
        "O administrador ainda não configurou MEDBI_DOCZ_ACCESS_CODE na Vercel."
    });
  }

  const expectedBuffer = Buffer.from(expectedCode);
  const suppliedBuffer = Buffer.from(suppliedCode);

  const codeIsValid =
    suppliedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(
      suppliedBuffer,
      expectedBuffer
    );

  if (!codeIsValid) {
    return json(res, 401, {
      error:
        "Código de acesso inválido. Confirma o código com o administrador."
    });
  }

  // ==========================================
  // VALIDAÇÃO DO PEDIDO
  // ==========================================

  const body = req.body || {};

  if (
    !Array.isArray(body.messages) ||
    !body.messages.length ||
    !body.messages.every(
      message =>
        message &&
        ["system", "user", "assistant"].includes(message.role) &&
        typeof message.content === "string"
    )
  ) {
    return json(res, 400, {
      error:
        "Pedido inválido: mensagens ausentes ou malformadas."
    });
  }

  const totalChars = body.messages.reduce(
    (sum, message) =>
      sum + message.content.length,
    0
  );

  if (totalChars > MAX_INPUT_CHARS) {
    return json(res, 413, {
      error:
        "O conteúdo enviado é demasiado extenso. Reduz o texto ou os anexos."
    });
  }

  // ==========================================
  // ORDEM DE ALTERNÂNCIA AUTOMÁTICA
  // ==========================================

  const order = String(
    process.env.MEDBI_PROVIDER_ORDER ||
    "gemini,openrouter,sambanova,cohere,cloudflare"
  )
    .split(",")
    .map(id => id.trim().toLowerCase())
    .filter(Boolean);

  const byId = new Map(
    PROVIDERS.map(provider => [
      provider.id,
      provider
    ])
  );

  const providers = order
    .map(id => byId.get(id))
    .filter(
      (provider, index, array) =>
        provider &&
        array.indexOf(provider) === index &&
        configured(provider)
    );

  if (!providers.length) {
    return json(res, 503, {
      error:
        "Nenhum fornecedor está configurado. O administrador deve adicionar as chaves API na Vercel."
    });
  }

  // ==========================================
  // SISTEMA AUTOMÁTICO DE FALLBACK
  // ==========================================

  const attempts = [];

  for (const provider of providers) {
    try {
      const result = await callProvider(
        provider,
        body
      );

      return json(res, 200, {
        ...result,
        attempts
      });

    } catch (error) {

      attempts.push({
        provider: provider.label,
        status: error.status || 0,
        reason: safeMessage(error.message)
      });

      // Tentar o próximo fornecedor.
      // Inclui erros HTTP, timeout e respostas inválidas.
      if (
        error.status &&
        !RETRYABLE_STATUS.has(error.status)
      ) {
        continue;
      }
    }
  }

  // Todos os fornecedores falharam

  return json(res, 502, {
    error:
      "Não foi possível gerar o documento: todos os fornecedores configurados falharam, atingiram o limite ou excederam o tempo de resposta.",
    attempts
  });
};
