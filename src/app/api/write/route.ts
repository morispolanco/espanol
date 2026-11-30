import { NextRequest } from "next/server";
import { getModelById } from "@/lib/models";
import { buildWritingSystemPrompt, WritingCoordinates } from "@/lib/style-manual";

export const runtime = "nodejs";
export const maxDuration = 60;

interface WriteRequestBody {
  modelId: string;
  useFreeTier?: boolean;
  customApiKey?: string;
  customBaseUrl?: string;
  customModelOverride?: string;
  coordinates: WritingCoordinates;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as WriteRequestBody;
    const {
      modelId,
      useFreeTier = false,
      customApiKey,
      customBaseUrl,
      customModelOverride,
      coordinates,
    } = body;

    if (!coordinates?.topicPrompt?.trim() && !coordinates?.openingOrNotes?.trim()) {
      return new Response(
        JSON.stringify({
          error: "Escribe al menos el tema, la tesis o tus notas iniciales antes de generar.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const modelMeta = getModelById(modelId);
    const isAlia = modelId === "BSC-LT/ALIA-40b-instruct-2606";

    let targetBaseUrl = "https://openrouter.ai/api/v1/chat/completions";
    let apiKey = customApiKey?.trim() || process.env.OPENROUTER_API_KEY?.trim() || "";
    let resolvedModel =
      customModelOverride?.trim() ||
      (useFreeTier && modelMeta?.freeId ? modelMeta.freeId : modelId);

    if (isAlia) {
      const aliaEnvBase = process.env.ALIA_API_BASE_URL?.trim();
      const aliaEnvKey = process.env.ALIA_API_KEY?.trim();
      const aliaEnvModel = process.env.ALIA_MODEL_ID?.trim();

      if (customBaseUrl?.trim()) {
        targetBaseUrl = normalizeChatEndpoint(customBaseUrl.trim());
      } else if (aliaEnvBase) {
        targetBaseUrl = normalizeChatEndpoint(aliaEnvBase);
      }

      if (aliaEnvKey && !customApiKey?.trim()) {
        apiKey = aliaEnvKey;
      }
      if (aliaEnvModel && !customModelOverride?.trim()) {
        resolvedModel = aliaEnvModel;
      }
    } else if (customBaseUrl?.trim()) {
      targetBaseUrl = normalizeChatEndpoint(customBaseUrl.trim());
    }

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error:
            "No se encontró OPENROUTER_API_KEY en el servidor ni una clave temporal en Ajustes de API. Configura OPENROUTER_API_KEY en Vercel o pega tu clave en Ajustes.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    const systemPrompt = buildWritingSystemPrompt(coordinates);
    const userParts: string[] = [];
    if (coordinates.mode === "corregir") {
      if (coordinates.topicPrompt?.trim()) {
        userParts.push(`Texto a corregir:\n${coordinates.topicPrompt.trim()}`);
      }
      if (coordinates.openingOrNotes?.trim()) {
        userParts.push(`Notas o criterios adicionales del autor:\n${coordinates.openingOrNotes.trim()}`);
      }
    } else {
      if (coordinates.topicPrompt?.trim()) {
        userParts.push(`Encargo / tesis / tema:\n${coordinates.topicPrompt.trim()}`);
      }
      if (coordinates.openingOrNotes?.trim()) {
        userParts.push(`Arranque propio, alcance o notas del autor:\n${coordinates.openingOrNotes.trim()}`);
      }
    }

    const payload: Record<string, unknown> = {
      model: resolvedModel,
      stream: true,
      temperature: modelMeta?.defaultTemperature ?? 0.45,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userParts.join("\n\n") },
      ],
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };

    if (targetBaseUrl.includes("openrouter.ai")) {
      headers["HTTP-Referer"] =
        process.env.NEXT_PUBLIC_APP_URL || "https://taller-escritura-moris.vercel.app";
      headers["X-Title"] = "Taller de escritura - Manual de estilo de Moris Polanco";
    }

    const upstream = await fetch(targetBaseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
      const rawError = await upstream.text();
      let friendly = `El proveedor devolvió un error (${upstream.status}).`;
      try {
        const parsed = JSON.parse(rawError);
        const msg = parsed?.error?.message || parsed?.message;
        if (msg) friendly = msg;
      } catch {
        if (rawError) friendly = rawError.slice(0, 300);
      }

      if (isAlia && targetBaseUrl.includes("openrouter.ai") && upstream.status === 404) {
        friendly +=
          " ALIA 40B Instruct (2606) no suele estar en el catálogo público de OpenRouter: configura ALIA_API_BASE_URL en Vercel o en Ajustes de API con tu endpoint compatible con OpenAI (vLLM o Hugging Face).";
      }

      return new Response(JSON.stringify({ error: friendly }), {
        status: upstream.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body?.getReader();
        if (!reader) {
          controller.close();
          return;
        }
        let buffer = "";
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line || !line.startsWith("data:")) continue;
              const data = line.slice(5).trim();
              if (data === "[DONE]") {
                controller.close();
                return;
              }
              try {
                const json = JSON.parse(data);
                const delta = json?.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta.length > 0) {
                  controller.enqueue(encoder.encode(delta));
                }
              } catch {
                // Ignorar líneas SSE parciales o comentarios de keep-alive
              }
            }
          }
        } catch (err) {
          controller.error(err);
        } finally {
          reader.releaseLock();
          try {
            controller.close();
          } catch {
            // Ya cerrado
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error inesperado al procesar la solicitud.";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

function normalizeChatEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  if (trimmed.endsWith("/v1")) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}
