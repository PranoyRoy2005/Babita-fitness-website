import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-[#EAE4D7] bg-[#FAF8F3]/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-[#5D6B61] tabular-nums">
        Showing <span className="font-medium text-[#1C261F]">{start}</span>–
        <span className="font-medium text-[#1C261F]">{end}</span> of{' '}
        <span className="font-medium text-[#1C261F]">{totalItems}</span>
      </p>
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex items-center gap-1 rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-2.5 py-1.5 text-xs font-medium text-[#3A473E] transition-colors hover:bg-[#EFEAE0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="px-2 font-mono text-xs text-[#5D6B61] tabular-nums">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="inline-flex items-center gap-1 rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-2.5 py-1.5 text-xs font-medium text-[#3A473E] transition-colors hover:bg-[#EFEAE0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
