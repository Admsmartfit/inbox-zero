"use client";

import { type ReactNode, useState } from "react";
import { CheckIcon, ChevronDownIcon, Loader2 } from "lucide-react";
import { toastError } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import { useBulkInboxActionJob } from "@/hooks/useBulkInboxActionJob";
import { useAccount } from "@/providers/EmailAccountProvider";
import { useChat } from "@/providers/ChatProvider";
import {
  cancelBulkInboxActionJob,
  confirmAssistantBulkInboxAction,
  dismissAssistantBulkInboxAction,
} from "@/utils/actions/assistant-chat";
import {
  ASSISTANT_CONFIRMATION_PROCESSING_LEASE_MS,
  type PendingBulkInboxActionToolOutput,
} from "@/utils/actions/assistant-chat.validation";
import {
  BULK_INBOX_ACTION_MAX_THREADS,
  type BulkInboxActionType,
} from "@/utils/bulk-inbox-action/validation";

const ACTION_COPY: Record<
  BulkInboxActionType,
  { verb: string; running: string; done: string }
> = {
  archive_threads: { verb: "Arquivar", running: "Arquivando", done: "Arquivados:" },
  trash_threads: { verb: "Excluir", running: "Excluindo", done: "Excluídos:" },
  mark_read_threads: {
    verb: "Marcar como lidos",
    running: "Marcando como lidos",
    done: "Marcados como lidos:",
  },
  label_threads: { verb: "Marcar", running: "Marcando", done: "Marcados:" },
};

const MAX_SENDER_NAMES = 3;

// Chat messages size to their content, so the card asks for the full column
// and shrinks on narrow screens.
const CARD_WIDTH = "w-[50rem] max-w-full";

const RESULT_PREFIXES: Record<string, string> = {
  CANCELLED: "Interrompido · ",
  FAILED: "Não foi possível concluir · ",
};

export function BulkInboxActionCard({
  output,
  chatMessageId,
  toolCallId,
  disableConfirm,
}: {
  output: PendingBulkInboxActionToolOutput;
  chatMessageId: string;
  toolCallId: string;
  disableConfirm: boolean;
}) {
  const { emailAccountId } = useAccount();
  const { chatId } = useChat();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [confirmedJobId, setConfirmedJobId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const jobId = confirmedJobId ?? output.confirmationResult?.jobId ?? null;
  const { data: job, mutate } = useBulkInboxActionJob(jobId);

  const { pendingAction, estimate, samples = [] } = output;
  const copy = ACTION_COPY[pendingAction.action];
  const isCancelled = dismissed || output.confirmationState === "cancelled";
  // A start that saved neither its job nor an error is retryable once the
  // server's processing lease runs out.
  const isAbandonedStart =
    output.confirmationState === "processing" &&
    isProcessingLeaseExpired(output.confirmationProcessingAt);
  const isProcessing =
    output.confirmationState === "processing" && !isAbandonedStart;
  const notice =
    errorMessage ??
    (isAbandonedStart
      ? "Esta limpeza não terminou de iniciar. Tente novamente ou cancele."
      : null);

  const handleConfirm = async () => {
    if (!chatId) {
      setErrorMessage("Não foi possível iniciar a limpeza. Tente novamente.");
      return;
    }

    setIsConfirming(true);
    setErrorMessage(null);
    try {
      const result = await confirmAssistantBulkInboxAction(emailAccountId, {
        chatId,
        chatMessageId,
        toolCallId,
      });
      const confirmedId = result?.data?.confirmationResult?.jobId;
      if (result?.serverError || !confirmedId) {
        setErrorMessage(
          result?.serverError || "Não foi possível iniciar a limpeza. Tente novamente.",
        );
        return;
      }
      setConfirmedJobId(confirmedId);
    } catch {
      setErrorMessage("Não foi possível iniciar a limpeza. Tente novamente.");
    } finally {
      setIsConfirming(false);
    }
  };

  const handleDismiss = async () => {
    if (!chatId) return;
    setIsDismissing(true);
    setErrorMessage(null);
    try {
      const result = await dismissAssistantBulkInboxAction(emailAccountId, {
        chatId,
        chatMessageId,
        toolCallId,
      });
      if (result?.serverError) {
        setErrorMessage(result.serverError);
        return;
      }
      setDismissed(true);
    } catch {
      setErrorMessage("Não foi possível cancelar a limpeza. Tente novamente.");
    } finally {
      setIsDismissing(false);
    }
  };

  const handleStop = async () => {
    if (!jobId) return;
    setIsStopping(true);
    try {
      const result = await cancelBulkInboxActionJob(emailAccountId, { jobId });
      if (result?.serverError) {
        toastError({ description: result.serverError });
        return;
      }
      await mutate();
    } catch {
      toastError({ description: "Não foi possível interromper esta ação. Tente novamente." });
    } finally {
      setIsStopping(false);
    }
  };

  if (isCancelled) {
    return (
      <StatusCard>
        <span className="text-muted-foreground">
          Cancelado. Nada foi alterado.
        </span>
      </StatusCard>
    );
  }

  if (jobId) {
    if (!job || job.status === "RUNNING") {
      const acted = job?.actedCount ?? 0;
      const processed = job?.processedCount ?? 0;
      const total = estimate?.searchThreadCount ?? 0;
      // The total is an estimate, so the bar never claims to be finished.
      const progress = total ? Math.min(95, (processed / total) * 100) : 0;
      return (
        <StatusCard
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={handleStop}
              disabled={isStopping}
            >
              Parar
            </Button>
          }
        >
          <div className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
            <span className="font-medium">{copy.running}…</span>
            {processed > 0 && (
              <span className="tabular-nums text-muted-foreground">
                {acted.toLocaleString()} até agora
              </span>
            )}
          </div>
          <Progress
            value={progress}
            className="mt-2 h-1.5"
            aria-label={`Progresso: ${copy.running}`}
          />
        </StatusCard>
      );
    }

    return (
      <StatusCard>
        <div className="flex items-center gap-2">
          {job.status === "COMPLETED" && (
            <CheckIcon className="size-4 shrink-0 text-green-600" />
          )}
          <span className="font-medium">
            {getResultSentence({
              status: job.status,
              doneLabel: copy.done,
              acted: job.actedCount,
              kept: job.skippedCount,
              failed: job.failedCount,
            })}
          </span>
        </div>
        {job.limitReached && (
          <p className="mt-1 text-xs text-muted-foreground">
            Interrompido no limite de{" "}
            {BULK_INBOX_ACTION_MAX_THREADS.toLocaleString()} e-mails por limpeza. Peça novamente para continuar com o restante.
          </p>
        )}
        {job.error && (
          <p className="mt-1 text-xs text-muted-foreground">{job.error}</p>
        )}
      </StatusCard>
    );
  }

  const senders = getSenderNames(samples);
  const hasMore = (estimate?.threadCount ?? 0) > senders.length;

  return (
    <Card data-testid="bulk-inbox-action-card" className={CARD_WIDTH}>
      <CardHeader className="space-y-1 border-b px-4 py-3.5">
        <h3 className="text-sm font-semibold leading-tight">
          {getTitle({ output, verb: copy.verb })}
        </h3>
        {senders.length > 0 && (
          <p className="truncate text-xs text-muted-foreground">
            {senders.join(", ")}
            {hasMore ? " + outros" : ""}
          </p>
        )}
        {notice && (
          <p role="alert" className="text-xs text-destructive">
            {notice}
          </p>
        )}
      </CardHeader>

      <Collapsible>
        <CardFooter className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghostMuted"
              size="sm"
              className="group h-8 gap-1 text-xs"
            >
              Detalhes
              <ChevronDownIcon className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDismiss}
              disabled={isDismissing || isConfirming || isProcessing}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              variant={
                pendingAction.action === "trash_threads"
                  ? "destructive"
                  : "default"
              }
              onClick={handleConfirm}
              disabled={
                disableConfirm || isConfirming || isProcessing || isDismissing
              }
              className="gap-2"
            >
              {(isConfirming || isProcessing) && (
                <Loader2 className="size-4 animate-spin" />
              )}
              {copy.verb}
            </Button>
          </div>
        </CardFooter>
        <CollapsibleContent>
          <CardContent className="space-y-1 border-t px-4 py-3 text-xs text-muted-foreground">
            <p className="break-words">
              Busca: {formatSearch(pendingAction.search)}
            </p>
            {pendingAction.instruction && (
              <p className="break-words">
                Somente se: {pendingAction.instruction}
              </p>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

export function isProcessingLeaseExpired(processingAt?: string) {
  if (!processingAt) return false;
  const startedAt = Date.parse(processingAt);
  return (
    !Number.isNaN(startedAt) &&
    Date.now() - startedAt >= ASSISTANT_CONFIRMATION_PROCESSING_LEASE_MS
  );
}

function StatusCard({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card data-testid="bulk-inbox-action-card" className={CARD_WIDTH}>
      <CardContent className="flex items-center gap-3 px-4 py-3 text-sm">
        <div className="min-w-0 flex-1">{children}</div>
        {action}
      </CardContent>
    </Card>
  );
}

function getTitle({
  output,
  verb,
}: {
  output: PendingBulkInboxActionToolOutput;
  verb: string;
}) {
  const { estimate, matchSummary, pendingAction } = output;
  const count = estimate ? formatCount(estimate) : "";
  const what = matchSummary || "e-mails";
  const label =
    pendingAction.action === "label_threads" && pendingAction.labelName
      ? ` com "${pendingAction.labelName}"`
      : "";
  return [verb, count, what].filter(Boolean).join(" ") + label;
}

function formatCount({
  threadCount,
  isApproximate,
  isLowerBound,
}: NonNullable<PendingBulkInboxActionToolOutput["estimate"]>) {
  const count = threadCount.toLocaleString();
  if (isLowerBound) return `${isApproximate ? "~" : ""}${count}+`;
  return isApproximate ? `~${count}` : count;
}

function getResultSentence({
  status,
  doneLabel,
  acted,
  kept,
  failed,
}: {
  status: string;
  doneLabel: string;
  acted: number;
  kept: number;
  failed: number;
}) {
  const parts = [`${doneLabel} ${acted.toLocaleString()}`];
  if (kept) parts.push(`mantidos: ${kept.toLocaleString()}`);
  if (failed) parts.push(`falhas: ${failed.toLocaleString()}`);
  return (RESULT_PREFIXES[status] ?? "") + parts.join(" · ");
}

function getSenderNames(samples: Array<{ from: string }>) {
  const names = samples.map((sample) => {
    const match = sample.from.match(/^\s*"?([^"<]+?)"?\s*</);
    return (match?.[1] ?? sample.from).trim();
  });
  return [...new Set(names.filter(Boolean))].slice(0, MAX_SENDER_NAMES);
}

function formatSearch(
  search: PendingBulkInboxActionToolOutput["pendingAction"]["search"],
) {
  return [
    search.query,
    search.fromEmail && `de ${search.fromEmail}`,
    search.readState,
    search.folderName && `em ${search.folderName}`,
    search.categoryName && `categoria ${search.categoryName}`,
  ]
    .filter(Boolean)
    .join(", ");
}
