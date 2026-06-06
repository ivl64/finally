import type { ConnectionStatus } from '@/lib/types';

const CONFIG: Record<ConnectionStatus, { color: string; label: string }> = {
  connected: { color: 'bg-up', label: 'live' },
  reconnecting: { color: 'bg-accent-yellow', label: 'reconnecting' },
  disconnected: { color: 'bg-down', label: 'offline' },
};

export default function ConnectionDot({ status }: { status: ConnectionStatus }) {
  const { color, label } = CONFIG[status];
  return (
    <div className="flex items-center gap-2" title={`Connection: ${label}`}>
      <span
        data-testid="connection-status"
        data-status={status}
        className={`h-2.5 w-2.5 rounded-full ${color}`}
      />
      <span className="text-[11px] text-gray-500">{label}</span>
    </div>
  );
}
