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
      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border transition-all duration-200 cursor-pointer ${
        active
          ? "bg-gradient-to-r from-cyan to-aurora-blue text-slate-900 border-transparent shadow-[0_0_12px_rgba(34,211,238,0.25)]"
          : "bg-white/[0.03] text-dim border-white/[0.06] hover:border-cyan/20 hover:text-slate-300 hover:bg-white/[0.05]"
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
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-aurora-indigo/15 text-aurora-indigo whitespace-nowrap">
      {label}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="opacity-50 hover:opacity-100 text-[13px] leading-none transition-opacity cursor-pointer"
        >
          &times;
        </button>
      )}
    </span>
  );
}
