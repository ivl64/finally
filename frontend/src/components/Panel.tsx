interface PanelProps {
  title?: string;
  className?: string;
  children?: React.ReactNode;
}

/** A bordered terminal panel with an optional uppercase title bar. */
export default function Panel({ title, className = '', children }: PanelProps) {
  return (
    <section
      className={`flex flex-col overflow-hidden rounded-md border border-border bg-bg-panel ${className}`}
    >
      {title && (
        <header className="border-b border-border-muted px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          {title}
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </section>
  );
}
