import React from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  AlertTriangle,
  XCircle,
  Archive,
} from 'lucide-react';

export function getStatusMeta(status?: string): {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const normalized = (status || 'pending').toLowerCase();
  switch (normalized) {
    case 'approved':
    case 'published':
    case 'valid':
    case 'active':
      return {
        label: normalized === 'published' ? 'Published' : normalized === 'valid' ? 'Valid' : 'Approved',
        classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        Icon: CheckCircle2,
      };
    case 'under_review':
      return {
        label: 'Under Review',
        classes: 'bg-sky-50 text-sky-800 border-sky-200',
        Icon: Eye,
      };
    case 'modification_required':
    case 'changes_requested':
      return {
        label: 'Modification Required',
        classes: 'bg-amber-50 text-amber-900 border-amber-300',
        Icon: AlertTriangle,
      };
    case 'rejected':
    case 'revoked':
      return {
        label: normalized === 'revoked' ? 'Revoked' : 'Rejected',
        classes: 'bg-red-50 text-red-800 border-red-200',
        Icon: XCircle,
      };
    case 'archived':
      return {
        label: 'Archived',
        classes: 'bg-slate-100 text-slate-700 border-slate-300',
        Icon: Archive,
      };
    case 'draft':
      return {
        label: 'Draft',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
        Icon: Clock,
      };
    default:
      return {
        label: 'Pending',
        classes: 'bg-amber-50/70 text-amber-800 border-amber-200',
        Icon: Clock,
      };
  }
}

export function StatusBadge({
  status,
  customLabel,
}: {
  status?: string;
  customLabel?: string;
}) {
  const { label, classes, Icon } = getStatusMeta(status);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{customLabel || label}</span>
    </span>
  );
}
