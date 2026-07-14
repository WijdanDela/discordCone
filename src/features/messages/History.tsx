/** "Load older messages" control for on-demand history pagination (FR-023). */
export function History({
  canLoadMore,
  loading,
  onLoadMore,
}: {
  canLoadMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
}) {
  if (!canLoadMore && !loading) return null;
  return (
    <div className="history">
      <button className="link" disabled={loading} onClick={onLoadMore}>
        {loading ? "Loading…" : "Load older messages"}
      </button>
    </div>
  );
}
