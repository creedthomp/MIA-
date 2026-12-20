import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/services/supabase";
import type { RealtimeEvent } from "@/types/realtimeEvents";

let activeChannel: RealtimeChannel | null = null;

// A dropped player keeps their seat: their turns run out on the turn clock
// (a strike each), and they can come back to the table at any point.
export function subscribeToGame(
  roomId: string,
  onEvent: (event: RealtimeEvent) => void,
  onStatusChange?: (connected: boolean) => void,
): Promise<void> {
  if (activeChannel) {
    supabase.removeChannel(activeChannel);
    activeChannel = null;
  }

  return new Promise((resolve) => {
    activeChannel = supabase
      .channel(`game:${roomId}`, {
        config: { broadcast: { self: true } },
      })
      .on("broadcast", { event: "*" }, ({ event, payload }) => {
        onEvent({ type: event, payload } as RealtimeEvent);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          onStatusChange?.(true);
          resolve();
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          onStatusChange?.(false);
        }
      });
  });
}

export async function broadcastGameEvent(event: RealtimeEvent): Promise<void> {
  if (!activeChannel) return;
  await activeChannel.send({
    type: "broadcast",
    event: event.type,
    payload: event.payload,
  });
}

export function unsubscribeFromGame(): void {
  if (activeChannel) {
    supabase.removeChannel(activeChannel);
    activeChannel = null;
  }
}
