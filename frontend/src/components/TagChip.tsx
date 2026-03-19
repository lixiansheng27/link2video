interface TagChipProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
}

export function TagChip({ label, active, onClick }: TagChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
        active
          ? "bg-cyan text-slate-900 border-cyan"
          : "bg-slate-950/30 text-dim border-neon/10 hover:border-neon/25 hover:text-slate-300"
      }`}
    >
      {label}
    </button>
  );
}

interface TagMiniProps {
  label: string;
  onRemove?: () => void;
}

export function TagMini({ label, onRemove }: TagMiniProps) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl text-[11px] font-semibold bg-blue-500/15 text-blue-400 whitespace-nowrap">
      {label}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="opacity-60 hover:opacity-100 text-[13px] leading-none"
        >
          &times;
        </button>
      )}
    </span>
  );
}
