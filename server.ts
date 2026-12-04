import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface MediaPayload {
  id: string;
  mediaType?: "photo" | "video";
  clipDurationSec?: number;
  name: string;
  mimeType: string;
  data: string;
}

interface CurateRequestBody {
  photos?: MediaPayload[];
  selectivity?: "strict" | "balanced" | "generous";
  userNote?: string;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in server secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "40mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/curate", async (req, res) => {
    try {
      const body = (req.body || {}) as CurateRequestBody;
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const selectivity = body.selectivity || "balanced";
      const userNote = typeof body.userNote === "string" ? body.userNote.trim() : "";

      if (photos.length === 0) {
        res.status(400).json({ error: "Please upload at least one photo or video to curate." });
        return;
      }

      if (photos.length > 36) {
        res.status(400).json({ error: "Please curate up to 36 items per batch." });
        return;
      }

      const ai = getAiClient();

      const selectivityInstruction =
        selectivity === "strict"
          ? "Be highly selective: pick only the top ~40-50% standout, crisp, best-framed shots/clips and reject any duplicates, blurry frames, or awkward exposures."
          : selectivity === "generous"
            ? "Keep most good shots and clips (~75-85%), rejecting only clear duplicates, blurry frames, shaky mistakes, or badly underexposed items."
            : "Pick a balanced highlight cut (~55-70% of items), keeping the strongest unique photo and video moments and eliminating duplicates, motion blur, or weak framing.";

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        {
          text: [
            "You are an expert film editor and photography director curating a mixed batch of user photos and video clips into one cohesive video montage.",
            selectivityInstruction,
            userNote ? `User preference note: ${userNote}` : "",
            "Note: Video clips are represented as a 3-frame horizontal filmstrip preview (start, middle, end) along with their duration.",
            "Evaluate every single item below by its exact Media ID. Compare across the whole set to spot near-duplicates (keep only the strongest version).",
            "Arrange the selected photos and video clips into a compelling narrative sequence (strong visual opener, middle progression, dynamic video highlights, emotional or scenic peak, memorable closing frame) using suggestedOrder starting at 1.",
            "Return JSON matching the schema strictly. Every input Media ID must appear once in evaluations.",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ];

      for (const item of photos) {
        if (!item?.id || !item?.data || !item?.mimeType) {
          res.status(400).json({ error: "Invalid media payload detected." });
          return;
        }
        const kindLabel =
          item.mediaType === "video"
            ? `Video Clip (3-frame strip, source length ${item.clipDurationSec ?? 5}s)`
            : "Photo";
        parts.push({
          text: `Media ID: "${item.id}" | Type: ${kindLabel} | Filename: "${item.name || item.id}"`,
        });
        parts.push({
          inlineData: {
            mimeType: item.mimeType,
            data: item.data,
          },
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reelTitle: {
                type: Type.STRING,
                description: "Short evocative 2 to 5 word title for the video montage.",
              },
              mood: {
                type: Type.STRING,
                description:
                  "Best musical mood among: warm-nostalgic, upbeat-travel, cinematic-calm, celebration",
              },
              colorGrade: {
                type: Type.STRING,
                description:
                  "Recommended visual look among: natural, film-warm, crisp-editorial, mono-noir",
              },
              summary: {
                type: Type.STRING,
                description:
                  "Concise 1-2 sentence editorial note explaining how the best photos were chosen and sequenced.",
              },
              evaluations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    selected: { type: Type.BOOLEAN },
                    score: {
                      type: Type.INTEGER,
                      description: "Quality score from 1 to 100.",
                    },
                    reason: {
                      type: Type.STRING,
                      description:
                        "Concise 6 to 14 word photography reason for keeping or skipping this frame.",
                    },
                    suggestedOrder: {
                      type: Type.INTEGER,
                      description: "1-based sequence index across the reel.",
                    },
                    suggestedDurationSec: {
                      type: Type.NUMBER,
                      description: "Recommended screen duration in seconds (2.0 to 5.0).",
                    },
                    suggestedTransition: {
                      type: Type.STRING,
                      description: "One of: crossfade, slide, zoom-cut",
                    },
                    caption: {
                      type: Type.STRING,
                      description: "Optional 2 to 4 word editorial caption, or empty string.",
                    },
                  },
                  required: [
                    "id",
                    "selected",
                    "score",
                    "reason",
                    "suggestedOrder",
                    "suggestedDurationSec",
                    "suggestedTransition",
                    "caption",
                  ],
                },
              },
            },
            required: ["reelTitle", "mood", "colorGrade", "summary", "evaluations"],
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "Gemini returned an empty curation response." });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to curate photos.";
      const status =
        typeof (err as { status?: number })?.status === "number"
          ? (err as { status: number }).status
          : 500;
      console.error("[/api/curate] error:", err);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`VISHORA AI server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
