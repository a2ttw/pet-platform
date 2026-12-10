import { STATUS_LABEL, statusClass } from '../lib/status';

export function Badge({ status }: { status: string | null }) {
  return <span className={statusClass(status)}>{STATUS_LABEL[status || ''] || status}</span>;
}
