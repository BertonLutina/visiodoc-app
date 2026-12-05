import React from 'react';
import { Badge } from '@/components/ui';
import type { PrescriptionStatus } from '@/services/prescriptions';
import { useT } from '@/i18n';

const META: Record<PrescriptionStatus, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  draft: { label: 'Brouillon', tone: 'amber' },
  signed: { label: 'Signée', tone: 'green' },
  issued: { label: 'Émise', tone: 'green' },
  partially_dispensed: { label: 'Partiellement délivrée', tone: 'amber' },
  dispensed: { label: 'Délivrée', tone: 'green' },
  cancelled: { label: 'Annulée', tone: 'red' },
  expired: { label: 'Expirée', tone: 'red' },
};

export function PrescriptionStatusBadge({ status }: { status: PrescriptionStatus }) {
  const t = useT();
  return <Badge label={t(META[status].label)} tone={META[status].tone} />;
}
