import { describe, expect, it } from "vitest";
import { parseModelLimits } from "@/utils/llms/model-rate-limit";

describe("parseModelLimits", () => {
  it("reads per-minute and per-day limits for each model", () => {
    const limits = parseModelLimits(
      "google:gemini-3.5-flash-lite=14/480, groq:llama-3.3-70b-versatile=25/0",
    );

    expect(limits.get("google:gemini-3.5-flash-lite")).toEqual({
      perMinute: 14,
      perDay: 480,
    });
    expect(limits.get("groq:llama-3.3-70b-versatile")).toEqual({
      perMinute: 25,
      perDay: 0,
    });
  });

  it("ignores malformed entries instead of failing startup", () => {
    const limits = parseModelLimits("google=14/480,openai:gpt=abc,,");

    expect(limits.size).toBe(0);
  });
});
