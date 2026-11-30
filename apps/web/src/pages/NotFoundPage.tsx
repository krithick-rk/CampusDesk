import { useAuth } from '../context/AuthContext.js';
import { getDefaultRouteForRole } from '../router/useRoute.js';

export function NotFoundPage({
  path,
  onNavigate,
}: {
  path: string;
  onNavigate: (to: string) => void;
}) {
  const { user } = useAuth();
  const target = user ? getDefaultRouteForRole(user.role) : '/login';

  return (
    <section className="card stack-md" aria-labelledby="not-found-heading">
      <h1 id="not-found-heading" className="page-title">
        Page Not Found
      </h1>
      <p className="text-muted" style={{ margin: 0 }}>
        No CampusDesk route matches <code>{path}</code>.
      </p>
      <div>
        <button type="button" className="btn btn-primary" onClick={() => onNavigate(target)}>
          Return to Dashboard
        </button>
      </div>
    </section>
  );
}
