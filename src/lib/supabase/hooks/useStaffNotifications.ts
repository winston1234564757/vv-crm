"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import type { StaffNotificationType } from "@/lib/services/notifications";

export type StaffNotificationRow =
  Database["public"]["Tables"]["staff_notifications"]["Row"];

export interface StaffNotificationItem extends StaffNotificationRow {
  isRead: boolean;
  typedType: StaffNotificationType;
}

const QUERY_KEY = ["staff-notifications"] as const;
const FEED_LIMIT = 40;

interface NotificationsPayload {
  items: StaffNotificationItem[];
  userId: string | null;
}

const KNOWN_TYPES: ReadonlySet<string> = new Set([
  "shop_order",
  "trade_in",
  "shop_repair",
  "care_request",
  "new_repair",
  "low_stock",
]);

function normalizeType(raw: string): StaffNotificationType {
  return KNOWN_TYPES.has(raw) ? (raw as StaffNotificationType) : "shop_order";
}

export function useStaffNotifications(options?: {
  onIncoming?: (item: StaffNotificationItem) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const queryClient = useQueryClient();
  const onIncomingRef = useRef(options?.onIncoming);

  useEffect(() => {
    onIncomingRef.current = options?.onIncoming;
  }, [options?.onIncoming]);

  const query = useQuery<NotificationsPayload>({
    queryKey: QUERY_KEY,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return { items: [], userId: null };
      }

      const [notifRes, readsRes] = await Promise.all([
        supabase
          .from("staff_notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(FEED_LIMIT),
        supabase
          .from("staff_notification_reads")
          .select("notification_id")
          .eq("user_id", user.id),
      ]);

      if (notifRes.error) {
        throw new Error(notifRes.error.message);
      }

      const readSet = new Set(
        (readsRes.data ?? []).map((r) => r.notification_id)
      );

      const items: StaffNotificationItem[] = (notifRes.data ?? []).map(
        (row) => ({
          ...row,
          isRead: readSet.has(row.id),
          typedType: normalizeType(row.type),
        })
      );

      return { items, userId: user.id };
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("staff-notifications-realtime")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "staff_notifications",
        },
        (payload) => {
          const row = payload.new as StaffNotificationRow | undefined;
          if (!row?.id) return;

          const incoming: StaffNotificationItem = {
            ...row,
            isRead: false,
            typedType: normalizeType(row.type),
          };

          queryClient.setQueryData<NotificationsPayload>(QUERY_KEY, (prev) => {
            if (!prev) {
              return { items: [incoming], userId: null };
            }
            if (prev.items.some((item) => item.id === incoming.id)) {
              return prev;
            }
            return {
              ...prev,
              items: [incoming, ...prev.items].slice(0, FEED_LIMIT),
            };
          });

          onIncomingRef.current?.(incoming);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, queryClient]);

  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase.from("staff_notification_reads").upsert(
        {
          notification_id: notificationId,
          user_id: user.id,
        },
        { onConflict: "notification_id,user_id", ignoreDuplicates: true }
      );

      if (error) {
        throw new Error(error.message);
      }
    },
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previous = queryClient.getQueryData<NotificationsPayload>(QUERY_KEY);
      queryClient.setQueryData<NotificationsPayload>(QUERY_KEY, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((item) =>
            item.id === notificationId ? { ...item, isRead: true } : item
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(QUERY_KEY, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("mark_all_staff_notifications_read");
      if (error) {
        throw new Error(error.message);
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previous = queryClient.getQueryData<NotificationsPayload>(QUERY_KEY);
      queryClient.setQueryData<NotificationsPayload>(QUERY_KEY, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((item) => ({ ...item, isRead: true })),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(QUERY_KEY, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const items = useMemo(
    () => query.data?.items ?? [],
    [query.data?.items]
  );
  const unreadCount = useMemo(
    () => items.reduce((acc, item) => acc + (item.isRead ? 0 : 1), 0),
    [items]
  );

  return {
    items,
    unreadCount,
    isLoading: query.isLoading,
    markAsRead: markAsReadMutation.mutate,
    markAllAsRead: markAllAsReadMutation.mutate,
    isMarkingAll: markAllAsReadMutation.isPending,
  };
}
