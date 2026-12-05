import { NextRequest, NextResponse } from "next/server";

// Server-side only environment variables (NEVER exposed via NEXT_PUBLIC_*)
const GROQ_API_KEY = (process.env.GROQ_API_KEY || "").trim();
const GROQ_BASE_URL = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
const GROQ_MODEL = (process.env.GROQ_MODEL || "llama-3.3-70b-versatile").trim();

export async function GET() {
  const configured = Boolean(GROQ_API_KEY && GROQ_API_KEY !== "your_groq_api_key_here");
  return NextResponse.json({
    provider: "groq",
    runtime: "netlify_nextjs_server",
    has_api_key: configured,
    base_url: GROQ_BASE_URL,
    selected_model: GROQ_MODEL,
    status: configured ? "READY" : "UNCONFIGURED",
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
    const { system_prompt, user_prompt, temperature = 0.15, max_tokens = 1100 } = body || {};

    if (!user_prompt || typeof user_prompt !== "string") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          {
            role: "system",
            content:
              system_prompt ||
              "You are a senior Indian equity research analyst at Bharat Market Intelligence. Never invent stock prices, ratios, or dates. Use ONLY provided facts.",
          },
          { role: "user", content: user_prompt.slice(0, 8000) },
        ],
        temperature,
        max_tokens,
        response_format: { type: "json_object" },
      }),
    });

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
      parsedContent = { raw_text: rawContent };
    }

    return NextResponse.json({
      ai_available: true,
      status: "OK",
      provider: "groq",
      model_id: data?.model || GROQ_MODEL,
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
