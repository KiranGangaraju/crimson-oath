'use client';

import { BarChart3, History, ScrollText, Settings2 } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useAuth } from '@/features/auth/AuthProvider';
import { useQueryState } from '@/hooks/useQueryState';
import { AuditTrailPanel } from './AuditTrailPanel';
import { InsightsPanel } from './InsightsPanel';
import { LogSettingsPanel } from './LogSettingsPanel';
import { RequestsPanel } from './RequestsPanel';

type LogsTab = 'requests' | 'insights' | 'audit' | 'settings';

export function LogsView() {
  const { can } = useAuth();
  const [state, update] = useQueryState({ tab: 'requests' });

  const items: TabItem<LogsTab>[] = [
    { key: 'requests', label: 'Requests', icon: <ScrollText />, content: <RequestsPanel /> },
    { key: 'insights', label: 'Insights', icon: <BarChart3 />, content: <InsightsPanel /> },
    { key: 'audit', label: 'Audit trail', icon: <History />, content: <AuditTrailPanel /> },
    ...(can('logs.manage') ? [{ key: 'settings' as const, label: 'Settings', icon: <Settings2 />, content: <LogSettingsPanel /> }] : []),
  ];
  const tab = items.some((i) => i.key === state.tab) ? (state.tab as LogsTab) : 'requests';

  return (
    <PageContainer>
      <PageHeader
        kanji="記録"
        kanjiMeaning="Records"
        eyebrow="Observability"
        title="API & audit logs"
        description="Every API call with its status and latency, plus the trail of who changed what. Metadata only: bodies and query values are never stored."
      />
      {/* The active tab lives in the URL (?tab=), and each tab keeps its own filters there too. */}
      <Tabs label="Log views" items={items} value={tab} onChange={(key) => update({ tab: key }, false)} />
    </PageContainer>
  );
}
