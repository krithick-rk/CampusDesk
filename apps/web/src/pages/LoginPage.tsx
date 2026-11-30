import { useState, type FormEvent } from 'react';
import { loginSchema } from '@campusdesk/shared';
import { formatApiError } from '../api/errors.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import { describedByIds, FormField } from '../components/common/FormField.js';
import { extractZodFieldErrors } from '../components/common/formatters.js';
import { useAuth } from '../context/AuthContext.js';
import { getDefaultRouteForRole } from '../router/useRoute.js';

export function LoginPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    clearSessionNotice();

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error.issues));
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login(parsed.data);
      onNavigate(getDefaultRouteForRole(signedInUser.role));
    } catch (err) {
      setSubmitError(formatApiError(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card login-card stack-md" aria-labelledby="login-heading">
      <div>
        <span className="badge badge-info" style={{ marginBottom: '0.5rem' }}>
          Secure Mode
        </span>
        <h1 id="login-heading" className="page-title">
          Sign in to CampusDesk
        </h1>
        <p className="page-subtitle">
          University Student Services &amp; Grievance Management System
        </p>
      </div>

      {sessionNotice ? <AlertBanner variant="warning" message={sessionNotice} /> : null}
      {submitError ? <AlertBanner variant="error" message={submitError} /> : null}

      <form className="stack-md" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <FormField
          id="login-email"
          label="Institutional Email"
          required
          error={fieldErrors['email']}
        >
          <input
            id="login-email"
            type="email"
            className="input"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors['email'])}
            aria-describedby={describedByIds('login-email', false, Boolean(fieldErrors['email']))}
            disabled={submitting}
          />
        </FormField>

        <FormField
          id="login-password"
          label="Password"
          required
          hint="Minimum 8 characters."
          error={fieldErrors['password']}
        >
          <input
            id="login-password"
            type="password"
            className="input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors['password'])}
            aria-describedby={describedByIds(
              'login-password',
              true,
              Boolean(fieldErrors['password']),
            )}
            disabled={submitting}
          />
        </FormField>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </section>
  );
}
