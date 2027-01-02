'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import type { JorvisMessageRow, JorvisTone } from '@/lib/life/ai/types';
import { JorvisChatPane } from './JorvisChatPane';

type Props = {
  open: boolean;
  onClose: () => void;
  contextRoute: string;
  defaultTone?: JorvisTone;
};

export function JorvisQuickDrawer({
  open,
  onClose,
  contextRoute,
  defaultTone = 'brother',
}: Props) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<JorvisMessageRow[]>([]);

  return (
    <DrawerSheet
      open={open}
      onClose={onClose}
      title="Джорвіс"
      subtitle={`Контекст: ${contextRoute} · 100% доступ до Life OS`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[#5A5F68]">
            Створити план, витрату чи отримати прожарку
          </span>
          <Link
            href="/life/jorvis"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F3] px-3 py-1.5 text-[12px] font-semibold text-[#141518] hover:bg-[#EAEAE6]"
          >
            Студія
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <JorvisChatPane
          threadId={threadId}
          initialMessages={messages}
          tone={defaultTone}
          contextRoute={contextRoute}
          compact
          onThreadResolved={setThreadId}
          onMessagesChange={setMessages}
        />
      </div>
    </DrawerSheet>
  );
}
