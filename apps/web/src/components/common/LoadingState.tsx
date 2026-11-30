export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="card" role="status" aria-live="polite">
      <p style={{ margin: 0 }}>{message}</p>
    </div>
  );
}
