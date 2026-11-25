import { Button } from "@/components/ui";

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--muted)]" aria-label="Pagination">
      <p className="tabular-nums">
        {total} records · page {page} of {pages}
      </p>
      <div className="flex gap-2">
        <Button variant="line" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="line" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}
