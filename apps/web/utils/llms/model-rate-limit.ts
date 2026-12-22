import { env } from "@/env";
import { SafeError } from "@/utils/error";
import { createScopedLogger } from "@/utils/logger";
import { checkRateLimit } from "@/utils/rate-limit";

const logger = createScopedLogger("llms/model-rate-limit");

// Os limites gratuitos do Gemini reiniciam à meia-noite do horário do Pacífico.
const DAILY_RESET_TIME_ZONE = "America/Los_Angeles";

export type ModelLimit = { perMinute: number; perDay: number };

/**
 * Lê AI_MODEL_LIMITS no formato
 * "google:gemini-3.5-flash-lite=14/480,groq:llama-3.3-70b-versatile=25/900".
 * Cada item é provedor:modelo=chamadas por minuto/chamadas por dia.
 * Use 0 para não limitar um dos dois.
 */
export function parseModelLimits(
  value: string | undefined,
): Map<string, ModelLimit> {
  const limits = new Map<string, ModelLimit>();
  if (!value) return limits;

  for (const rawItem of value.split(",")) {
    const item = rawItem.trim();
    if (!item) continue;
    const match = item.match(/^([^=\s]+:[^=\s]+)=(\d+)\/(\d+)$/);
    if (!match) {
      logger.warn("Ignoring invalid AI_MODEL_LIMITS entry", { item });
      continue;
    }
    limits.set(match[1], {
      perMinute: Number(match[2]),
      perDay: Number(match[3]),
    });
  }

  return limits;
}

let cachedLimits: Map<string, ModelLimit> | undefined;

function getModelLimits() {
  cachedLimits ??= parseModelLimits(env.AI_MODEL_LIMITS);
  return cachedLimits;
}

/**
 * Reserva uma chamada para o modelo. Retorna false quando o limite por minuto
 * ou por dia configurado foi atingido, para que o próximo modelo da lista seja
 * usado antes de o provedor recusar a chamada.
 */
export async function reserveModelCall({
  provider,
  modelName,
}: {
  provider: string;
  modelName: string;
}): Promise<boolean> {
  const modelKey = `${provider}:${modelName}`;
  const limit = getModelLimits().get(modelKey);
  if (!limit) return true;

  const now = new Date();

  if (limit.perDay > 0) {
    const day = await checkRateLimit({
      rule: {
        key: `ai-model-limit:${modelKey}:day:${getResetDay(now)}`,
        limit: limit.perDay,
        windowSeconds: 26 * 60 * 60,
      },
      logger,
    });
    if (day.limited) {
      logger.info("Daily AI model limit reached", { model: modelKey });
      return false;
    }
  }

  if (limit.perMinute > 0) {
    const minute = await checkRateLimit({
      rule: {
        key: `ai-model-limit:${modelKey}:minute:${Math.floor(now.getTime() / 60_000)}`,
        limit: limit.perMinute,
        windowSeconds: 120,
      },
      logger,
    });
    if (minute.limited) {
      logger.info("Per-minute AI model limit reached", { model: modelKey });
      return false;
    }
  }

  return true;
}

export function createModelLimitReachedError() {
  return new SafeError(
    "O limite de uso de IA configurado foi atingido. O processamento continua quando o limite for liberado.",
  );
}

function getResetDay(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DAILY_RESET_TIME_ZONE,
  }).format(date);
}
