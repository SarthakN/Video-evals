import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uiDir = path.join(__dirname, "ui");
const port = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const EVAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: {
      type: "object",
      additionalProperties: false,
      properties: {
        verdict: { type: "string", enum: ["pass", "borderline", "fail"] },
        confidence: { type: "string", enum: ["low", "medium", "high"] },
        notes: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          maxItems: 5
        }
      },
      required: ["verdict", "confidence", "notes"]
    },
    metrics: {
      type: "object",
      additionalProperties: false,
      properties: {
        transformation_accuracy: {
          type: "object",
          additionalProperties: false,
          properties: {
            is_scene_snowy: { type: "boolean" },
            beans_replaced_score: { type: "number", minimum: 0, maximum: 1 },
            cup_present: { type: "boolean" },
            cup_area_ratio_final: { type: "number", minimum: 0, maximum: 1 },
            transition_smoothness_1_to_5: { type: "integer", minimum: 1, maximum: 5 }
          },
          required: [
            "is_scene_snowy",
            "beans_replaced_score",
            "cup_present",
            "cup_area_ratio_final",
            "transition_smoothness_1_to_5"
          ]
        },
        temporal_consistency: {
          type: "object",
          additionalProperties: false,
          properties: {
            score_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            has_flicker: { type: "boolean" },
            has_shape_inconsistency: { type: "boolean" },
            has_sudden_jumps: { type: "boolean" }
          },
          required: ["score_1_to_5", "has_flicker", "has_shape_inconsistency", "has_sudden_jumps"]
        },
        transition_quality: {
          type: "object",
          additionalProperties: false,
          properties: {
            gradual_transition_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            smooth_object_morphs_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            visual_coherence_1_to_5: { type: "integer", minimum: 1, maximum: 5 }
          },
          required: ["gradual_transition_1_to_5", "smooth_object_morphs_1_to_5", "visual_coherence_1_to_5"]
        },
        product_salience: {
          type: "object",
          additionalProperties: false,
          properties: {
            cup_prominence_pct: { type: "number", minimum: 0, maximum: 100 },
            cup_is_main_focal_point: { type: "boolean" }
          },
          required: ["cup_prominence_pct", "cup_is_main_focal_point"]
        },
        visual_realism: {
          type: "object",
          additionalProperties: false,
          properties: {
            lighting_consistency_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            object_coherence_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            texture_realism_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            artifact_count: { type: "integer", minimum: 0 }
          },
          required: ["lighting_consistency_1_to_5", "object_coherence_1_to_5", "texture_realism_1_to_5", "artifact_count"]
        },
        aesthetic: {
          type: "object",
          additionalProperties: false,
          properties: {
            cinematic_quality_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            composition_1_to_5: { type: "integer", minimum: 1, maximum: 5 },
            emotional_impact_1_to_5: { type: "integer", minimum: 1, maximum: 5 }
          },
          required: ["cinematic_quality_1_to_5", "composition_1_to_5", "emotional_impact_1_to_5"]
        },
        failure_modes: {
          type: "array",
          items: { type: "string" },
          maxItems: 8
        }
      },
      required: [
        "transformation_accuracy",
        "temporal_consistency",
        "transition_quality",
        "product_salience",
        "visual_realism",
        "aesthetic",
        "failure_modes"
      ]
    }
  },
  required: ["summary", "metrics"]
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function getStaticPath(urlPath) {
  if (urlPath === "/" || urlPath === "") {
    return path.join(uiDir, "index.html");
  }
  const cleanPath = urlPath.replace(/^\/+/, "");
  return path.join(uiDir, cleanPath);
}

function fileMimeType(filePath) {
  return MIME_TYPES[path.extname(filePath)] || "application/octet-stream";
}

function extractOutputText(responseJson) {
  if (typeof responseJson.output_text === "string" && responseJson.output_text.trim()) {
    return responseJson.output_text;
  }

  if (Array.isArray(responseJson.output)) {
    for (const item of responseJson.output) {
      if (!item || !Array.isArray(item.content)) {
        continue;
      }
      for (const contentItem of item.content) {
        if (contentItem?.type === "output_text" && typeof contentItem.text === "string") {
          return contentItem.text;
        }
      }
    }
  }

  throw new Error("OpenAI response did not include output text.");
}

function buildJudgePrompt(payload) {
  const frameList = payload.frames
    .map((frame) => `- ${frame.label} frame at ${frame.timestamp_label}`)
    .join("\n");

  return [
    "Return JSON that matches the provided schema.",
    "You are grading a generated video transformation task.",
    "Task requirements:",
    "1. Weather changes from summer to snow.",
    "2. Coffee beans are replaced by snowflakes.",
    "3. A large transparent pistachio coffee cup is added.",
    "4. In the final shot, the cup should occupy at least 50% of the frame.",
    "5. The transformation should feel smooth and temporally stable.",
    `User prompt: ${payload.prompt}`,
    `Video metadata: duration ${payload.video.duration_seconds}s, resolution ${payload.video.width}x${payload.video.height}.`,
    "Frames included in this request:",
    frameList,
    "Use the final frame to estimate cup size and salience.",
    "Use all frames to judge whether the transition appears gradual and coherent.",
    "If you are uncertain, make the best estimate and lower confidence.",
    "Failure modes should be short snake_case labels like no_snow, cup_missing, cup_too_small, beans_still_present, visual_distortion, flicker, hard_cut."
  ].join("\n");
}

async function callOpenAIJudge(payload) {
  const apiKey = payload.apiKey || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY. Set it in the environment or provide an API key in the UI.");
  }

  const requestBody = {
    model: payload.model || "gpt-4.1-mini",
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: buildJudgePrompt(payload) },
          ...payload.frames.map((frame) => ({
            type: "input_image",
            image_url: frame.data_url,
            detail: frame.detail || "low"
          }))
        ]
      }
    ],
    text: {
      format: {
        type: "json_schema",
        name: "video_eval_result",
        strict: true,
        schema: EVAL_SCHEMA
      }
    }
  };

  const startedAt = Date.now();
  const openAiResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(requestBody)
  });
  const elapsedMs = Date.now() - startedAt;

  const responseJson = await openAiResponse.json();
  if (!openAiResponse.ok) {
    throw new Error(responseJson?.error?.message || "OpenAI request failed.");
  }

  const outputText = extractOutputText(responseJson);
  const parsed = JSON.parse(outputText);

  return {
    judged: parsed,
    elapsedMs,
    usage: responseJson.usage || null,
    responseId: responseJson.id || null,
    model: requestBody.model
  };
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (request.method === "GET" && url.pathname === "/api/config") {
      return sendJson(response, 200, {
        hasServerApiKey: Boolean(process.env.OPENAI_API_KEY),
        defaultModel: "gpt-4.1-mini"
      });
    }

    if (request.method === "POST" && url.pathname === "/api/evaluate") {
      const payload = await readJsonBody(request);
      const result = await callOpenAIJudge(payload);
      return sendJson(response, 200, result);
    }

    if (request.method === "GET") {
      const filePath = getStaticPath(url.pathname);
      const fileContents = await readFile(filePath);
      response.writeHead(200, { "Content-Type": fileMimeType(filePath) });
      response.end(fileContents);
      return;
    }

    sendJson(response, 404, { error: "Not found" });
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Server error" });
  }
});

server.listen(port, () => {
  console.log(`Video Evals server running at http://localhost:${port}`);
});
