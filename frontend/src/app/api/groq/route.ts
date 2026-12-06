import { NextRequest, NextResponse } from "next/server";

// Server-side only environment variables (NEVER exposed via NEXT_PUBLIC_*)
const GROQ_API_KEY = (process.env.GROQ_API_KEY || "").trim();
const GROQ_BASE_URL = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
const GROQ_MODEL = (process.env.GROQ_MODEL || "openai/gpt-oss-120b").trim();
const NON_CHAT_TOKENS = ["whisper", "orpheus", "prompt-guard", "safeguard", "tts"];

export async function GET(req: NextRequest) {
  const configured = Boolean(GROQ_API_KEY && GROQ_API_KEY !== "your_groq_api_key_here");
  const probe = req.nextUrl.searchParams.get("probe") === "true";

  if (!configured) {
    return NextResponse.json({
      provider: "groq",
      runtime: "netlify_nextjs_server",
      has_api_key: false,
      base_url: GROQ_BASE_URL,
      selected_model: GROQ_MODEL,
      status: "UNCONFIGURED",
    });
  }

  if (probe) {
    try {
      const mRes = await fetch(`${GROQ_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
      });
      if (mRes.ok) {
        const mJson = await mRes.json();
        const models = (mJson?.data || [])
          .filter((m: any) => m?.active !== false && !String(m?.id || "").toLowerCase().includes("whisper"))
          .map((m: any) => ({ id: m.id, label: `${m.id} (${m.owned_by || "Groq"})` }));
        return NextResponse.json({
          provider: "groq",
          runtime: "netlify_nextjs_server",
          has_api_key: true,
          base_url: GROQ_BASE_URL,
          selected_model: GROQ_MODEL,
          status: "CONNECTED",
          models,
        });
      }
      return NextResponse.json({
        provider: "groq",
        runtime: "netlify_nextjs_server",
        has_api_key: true,
        base_url: GROQ_BASE_URL,
        selected_model: GROQ_MODEL,
        status: mRes.status === 401 || mRes.status === 403 ? "AUTH_ERROR" : "DEGRADED",
        last_error: `Groq /models returned HTTP ${mRes.status}`,
      });
    } catch {
      return NextResponse.json({
        provider: "groq",
        runtime: "netlify_nextjs_server",
        has_api_key: true,
        base_url: GROQ_BASE_URL,
        selected_model: GROQ_MODEL,
        status: "DEGRADED",
        last_error: "Network error reaching Groq /models.",
      });
    }
  }

  return NextResponse.json({
    provider: "groq",
    runtime: "netlify_nextjs_server",
    has_api_key: true,
    base_url: GROQ_BASE_URL,
    selected_model: GROQ_MODEL,
    status: "READY",
  });
}

export async function POST(req: NextRequest) {
  const configured = Boolean(GROQ_API_KEY && GROQ_API_KEY !== "your_groq_api_key_here");
  if (!configured) {
    return NextResponse.json(
      {
        ai_available: false,
        status: "UNAVAILABLE",
        unavailable_message: "AI explanation temporarily unavailable. Verified financial data is still accessible.",
      },
      { status: 200 }
    );
  }

  try {
    const body = await req.json();
    const {
      system_prompt,
      user_prompt,
      temperature = 0.15,
      max_tokens = 1200,
      model_override,
    } = body || {};

    if (!user_prompt || typeof user_prompt !== "string") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const activeModel = typeof model_override === "string" && model_override.trim() ? model_override.trim() : GROQ_MODEL;

    const buildReqBody = (modelId: string) =>
      JSON.stringify({
        model: modelId,
        messages: [
          {
            role: "system",
            content:
              system_prompt ||
              "You are a senior Indian equity research analyst at Bharat Market Intelligence. Never invent stock prices, ratios, or dates. Use ONLY provided facts and respond in valid JSON.",
          },
          { role: "user", content: user_prompt.slice(0, 10000) },
        ],
        temperature,
        max_tokens,
        response_format: { type: "json_object" },
      });

    let res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: buildReqBody(activeModel),
    });

    // If configured model returns 404, resolve an active chat model from /models
    if (res.status === 404) {
      try {
        const mRes = await fetch(`${GROQ_BASE_URL}/models`, {
          headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
        });
        if (mRes.ok) {
          const mJson = await mRes.json();
          const avail: string[] = (mJson?.data || [])
            .map((m: any) => String(m?.id || ""))
            .filter((id: string) => id && id !== activeModel && !NON_CHAT_TOKENS.some((t) => id.toLowerCase().includes(t)));
          const preferred = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"];
          const nextModel = preferred.find((p) => avail.includes(p)) || avail[0];
          if (nextModel) {
            res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: buildReqBody(nextModel),
            });
          }
        }
      } catch {
        // Ignore fallback discovery failure
      }
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          ai_available: false,
          status: res.status === 429 ? "RATE_LIMITED" : res.status === 401 ? "AUTH_ERROR" : "DEGRADED",
          unavailable_message: "AI explanation temporarily unavailable. Verified financial data is still accessible.",
        },
        { status: 200 }
      );
    }

    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content || "";
    let parsedContent: any = null;
    try {
      parsedContent = JSON.parse(rawContent);
    } catch {
      const m = rawContent.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          parsedContent = JSON.parse(m[0]);
        } catch {
          parsedContent = null;
        }
      }
    }

    if (!parsedContent || typeof parsedContent !== "object") {
      return NextResponse.json(
        {
          ai_available: false,
          status: "DEGRADED",
          unavailable_message: "AI explanation temporarily unavailable. Verified financial data is still accessible.",
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      ai_available: true,
      status: "OK",
      provider: "groq",
      runtime: "netlify_nextjs_server",
      model_id: data?.model || activeModel,
      token_usage: data?.usage || {},
      generation_timestamp: new Date().toISOString(),
      content: parsedContent,
    });
  } catch {
    return NextResponse.json(
      {
        ai_available: false,
        status: "UNAVAILABLE",
        unavailable_message: "AI explanation temporarily unavailable. Verified financial data is still accessible.",
      },
      { status: 200 }
    );
  }
}
