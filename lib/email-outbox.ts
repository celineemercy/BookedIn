export type OutboxRow = {
  id: string;
  booking_id: string;
  recipient_email: string;
  event: string;
  attempts: number;
  claim_id: string;
};

type OutboxUpdate = {
  sent_at?: string;
  attempts?: number;
  next_attempt_at?: string;
  last_error: string | null;
};

export async function runEmailOutbox({
  claim, send, persist, now = Date.now, limit = 20,
}: {
  claim: () => Promise<OutboxRow | null>;
  send: (item: OutboxRow) => Promise<void>;
  persist: (item: OutboxRow, update: OutboxUpdate) => Promise<void>;
  now?: () => number;
  limit?: number;
}) {
  const result = { sent: 0, claimed: 0, failed: 0, persistenceFailures: 0 };
  while (result.claimed < limit) {
    let item: OutboxRow | null;
    try {
      item = await claim();
    } catch {
      return { ...result, error: "Gagal mengambil antrean email." };
    }
    if (!item) break;
    result.claimed++;

    let update: OutboxUpdate;
    try {
      await send(item);
      update = { sent_at: new Date(now()).toISOString(), last_error: null };
    } catch (error) {
      result.failed++;
      const attempts = item.attempts + 1;
      const delayMinutes = Math.min(60, 2 ** Math.min(attempts, 6));
      update = {
        attempts,
        next_attempt_at: new Date(now() + delayMinutes * 60_000).toISOString(),
        last_error: error instanceof Error ? error.message.slice(0, 500) : "Unknown email error",
      };
    }

    try {
      await persist(item, update);
      if (update.sent_at) result.sent++;
    } catch {
      result.persistenceFailures++;
      // Leave the leased row available for retry after its lease expires.
    }
  }
  return result;
}
