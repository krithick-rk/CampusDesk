import { useEffect, useState, type FormEvent } from 'react';
import type {
  AdminMetricsDto,
  AuditEventDto,
  CategoryDto,
  ComplaintDetailDto,
  DepartmentDto,
  UserDto,
  UserRole,
} from '@campusdesk/shared';
import {
  createAdminCategory,
  createAdminDepartment,
  createAdminUser,
  getAdminMetrics,
  getSupportComplaintDetail,
  listAuditEvents,
  listAdminCategories,
  listAdminDepartments,
  listSupportComplaints,
  listAdminUsers,
  updateAdminDepartment,
  updateAdminUser,
} from '../api/admin.js';
import { formatApiError } from '../api/errors.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import { formatDateTime, formatRoleLabel, formatStatusLabel } from '../components/common/formatters.js';
import { LoadingState } from '../components/common/LoadingState.js';
import { StatusBadge } from '../components/common/StatusBadge.js';

export function AdminDashboardPage({
  initialTab = 'metrics',
  onNavigate,
}: {
  initialTab?: 'metrics' | 'users' | 'directories' | 'audit' | 'support';
  onNavigate: (to: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<'metrics' | 'users' | 'directories' | 'audit' | 'support'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [metrics, setMetrics] = useState<AdminMetricsDto | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  // Users tab state
  const [users, setUsers] = useState<UserDto[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserDisplayName, setNewUserDisplayName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('student');
  const [newUserDeptId, setNewUserDeptId] = useState('');
  const [userActionSuccess, setUserActionSuccess] = useState<string | null>(null);

  // Directories tab state
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);

  // Audit tab state
  const [auditLogs, setAuditLogs] = useState<AuditEventDto[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Support access tab state
  const [supportReason, setSupportReason] = useState('');
  const [supportComplaints, setSupportComplaints] = useState<any[]>([]);
  const [supportSelectedComplaint, setSupportSelectedComplaint] = useState<ComplaintDetailDto | null>(null);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportError, setSupportError] = useState<string | null>(null);

  // Load metrics
  useEffect(() => {
    setMetricsLoading(true);
    getAdminMetrics()
      .then((data) => setMetrics(data))
      .catch((err) => setMetricsError(formatApiError(err, 'Failed to load admin metrics.')))
      .finally(() => setMetricsLoading(false));
  }, []);

  // Tab switcher effect
  useEffect(() => {
    if (activeTab === 'users') {
      loadUsers();
      loadDepartments();
    } else if (activeTab === 'directories') {
      loadDirectories();
    } else if (activeTab === 'audit') {
      loadAuditLogs();
    }
  }, [activeTab]);

  const loadUsers = async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await listAdminUsers({ limit: 50 });
      setUsers(res.items);
    } catch (err) {
      setUsersError(formatApiError(err, 'Failed to load users list.'));
    } finally {
      setUsersLoading(false);
    }
  };

  const loadDepartments = async () => {
    try {
      const depts = await listAdminDepartments();
      setDepartments(depts);
      if (depts[0] && !newUserDeptId) {
        setNewUserDeptId(depts[0].id);
      }
    } catch {
      // ignore
    }
  };

  const loadDirectories = async () => {
    setDirLoading(true);
    setDirError(null);
    try {
      const [depts, cats] = await Promise.all([listAdminDepartments(), listAdminCategories()]);
      setDepartments(depts);
      setCategories(cats);
    } catch (err) {
      setDirError(formatApiError(err, 'Failed to load directory items.'));
    } finally {
      setDirLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await listAuditEvents({ limit: 50 });
      setAuditLogs(res.items);
    } catch (err) {
      setAuditError(formatApiError(err, 'Failed to load security audit events.'));
    } finally {
      setAuditLoading(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserActionSuccess(null);
    setUsersError(null);
    try {
      await createAdminUser({
        email: newUserEmail,
        displayName: newUserDisplayName,
        password: newUserPassword,
        role: newUserRole,
        departmentId: newUserRole === 'admin' ? null : newUserDeptId || null,
        supportAccessEnabled: false,
      });
      setUserActionSuccess(`User ${newUserEmail} created successfully.`);
      setNewUserEmail('');
      setNewUserDisplayName('');
      setNewUserPassword('');
      await loadUsers();
    } catch (err) {
      setUsersError(formatApiError(err, 'Failed to create user.'));
    }
  };

  const handleToggleUserActive = async (user: UserDto) => {
    setUserActionSuccess(null);
    setUsersError(null);
    try {
      await updateAdminUser(user.id, { isActive: !user.isActive });
      setUserActionSuccess(`User ${user.email} updated successfully.`);
      await loadUsers();
    } catch (err) {
      setUsersError(formatApiError(err, 'Failed to update user status.'));
    }
  };

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setDirError(null);
    try {
      await createAdminDepartment({
        code: newDeptCode.trim().toUpperCase(),
        name: newDeptName.trim(),
      });
      setNewDeptCode('');
      setNewDeptName('');
      await loadDirectories();
    } catch (err) {
      setDirError(formatApiError(err, 'Failed to create department.'));
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setDirError(null);
    try {
      await createAdminCategory({ name: newCatName.trim() });
      setNewCatName('');
      await loadDirectories();
    } catch (err) {
      setDirError(formatApiError(err, 'Failed to create category.'));
    }
  };

  const handleLoadSupportComplaints = async (e: FormEvent) => {
    e.preventDefault();
    if (supportReason.trim().length < 10) {
      setSupportError('A justification of at least 10 characters is required for support access.');
      return;
    }
    setSupportLoading(true);
    setSupportError(null);
    setSupportSelectedComplaint(null);
    try {
      const res = await listSupportComplaints({ reason: supportReason, limit: 50 });
      setSupportComplaints(res.items);
    } catch (err) {
      setSupportError(formatApiError(err, 'Failed to access support queue. Verify support access is enabled on your account.'));
    } finally {
      setSupportLoading(false);
    }
  };

  const handleViewSupportComplaint = async (id: string) => {
    setSupportLoading(true);
    setSupportError(null);
    try {
      const detail = await getSupportComplaintDetail(id, supportReason);
      setSupportSelectedComplaint(detail);
    } catch (err) {
      setSupportError(formatApiError(err, 'Failed to retrieve complaint detail for support.'));
    } finally {
      setSupportLoading(false);
    }
  };

  return (
    <div className="admin-dashboard stack">
      <header className="page-header">
        <div>
          <h1 className="page-title">System Administration &amp; Governance</h1>
          <p className="page-subtitle">Manage accounts, departments, grievance categories, security audit logs, and audited support.</p>
        </div>
      </header>

      <nav className="tab-nav" aria-label="Administration sections">
        <button
          type="button"
          className={`tab-button ${activeTab === 'metrics' ? 'active' : ''}`}
          onClick={() => setActiveTab('metrics')}
          aria-selected={activeTab === 'metrics'}
        >
          Overview &amp; Metrics
        </button>
        <button
          type="button"
          className={`tab-button ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
          aria-selected={activeTab === 'users'}
        >
          Users Management
        </button>
        <button
          type="button"
          className={`tab-button ${activeTab === 'directories' ? 'active' : ''}`}
          onClick={() => setActiveTab('directories')}
          aria-selected={activeTab === 'directories'}
        >
          Departments &amp; Categories
        </button>
        <button
          type="button"
          className={`tab-button ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
          aria-selected={activeTab === 'audit'}
        >
          Security Audit Logs
        </button>
        <button
          type="button"
          className={`tab-button ${activeTab === 'support' ? 'active' : ''}`}
          onClick={() => setActiveTab('support')}
          aria-selected={activeTab === 'support'}
        >
          Audited Support Access
        </button>
      </nav>

      {/* Overview & Metrics Tab */}
      {activeTab === 'metrics' && (
        <section aria-labelledby="metrics-heading" className="stack">
          <h2 id="metrics-heading" className="sr-only">System Overview Metrics</h2>
          {metricsLoading && <LoadingState message="Loading system metrics..." />}
          {metricsError && <AlertBanner variant="error" message={metricsError} />}
          {metrics && (
            <div className="metrics-grid">
              <div className="metric-card">
                <span className="metric-label">Total Accounts</span>
                <span className="metric-value">
                  {Object.values(metrics.usersByRole).reduce((a, b) => a + b, 0)}
                </span>
                <span className="metric-subtext">
                  {metrics.usersByRole.student} Students · {metrics.usersByRole.faculty} Faculty
                </span>
              </div>
              <div className="metric-card">
                <span className="metric-label">Departments</span>
                <span className="metric-value">{metrics.totalDepartments}</span>
                <span className="metric-subtext">{metrics.activeDepartments} Active</span>
              </div>
              <div className="metric-card">
                <span className="metric-label">Total Complaints</span>
                <span className="metric-value">{metrics.totalComplaints}</span>
                <span className="metric-subtext">Across All Departments</span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Users Management Tab */}
      {activeTab === 'users' && (
        <section className="stack">
          <h2>User Provisioning &amp; Account Governance</h2>
          {userActionSuccess && <AlertBanner variant="success" message={userActionSuccess} />}
          {usersError && <AlertBanner variant="error" message={usersError} />}

          <div className="card">
            <h3>Provision New Account</h3>
            <form onSubmit={handleCreateUser} className="form-grid">
              <div className="form-group">
                <label htmlFor="new-user-email">Email Address</label>
                <input
                  id="new-user-email"
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="name@campus.edu"
                />
              </div>
              <div className="form-group">
                <label htmlFor="new-user-name">Display Name</label>
                <input
                  id="new-user-name"
                  type="text"
                  required
                  value={newUserDisplayName}
                  onChange={(e) => setNewUserDisplayName(e.target.value)}
                  placeholder="Prof. Jane Doe"
                />
              </div>
              <div className="form-group">
                <label htmlFor="new-user-password">Initial Password</label>
                <input
                  id="new-user-password"
                  type="password"
                  required
                  minLength={12}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Min 12 characters"
                />
              </div>
              <div className="form-group">
                <label htmlFor="new-user-role">Role</label>
                <select
                  id="new-user-role"
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="hod">Head of Department (HOD)</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              {newUserRole !== 'admin' && (
                <div className="form-group">
                  <label htmlFor="new-user-dept">Department</label>
                  <select
                    id="new-user-dept"
                    value={newUserDeptId}
                    onChange={(e) => setNewUserDeptId(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="form-actions" style={{ gridColumn: '1 / -1' }}>
                <button type="submit" className="button button-primary">
                  Create User Account
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3>Registered Users ({users.length})</h3>
            {usersLoading ? (
              <LoadingState message="Loading users list..." />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name / Email</th>
                      <th>Role</th>
                      <th>Department</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <strong>{u.displayName}</strong>
                          <br />
                          <small className="muted">{u.email}</small>
                        </td>
                        <td>
                          <span className="badge badge-outline">{formatRoleLabel(u.role)}</span>
                        </td>
                        <td>{u.department ? `${u.department.code}` : '—'}</td>
                        <td>
                          {u.isActive ? (
                            <span className="status-badge status-resolved">Active</span>
                          ) : (
                            <span className="status-badge status-closed">Suspended</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            onClick={() => handleToggleUserActive(u)}
                          >
                            {u.isActive ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Departments & Categories Tab */}
      {activeTab === 'directories' && (
        <section aria-labelledby="directories-heading" className="stack">
          <h2 id="directories-heading">Departments &amp; Grievance Categories</h2>
          {dirError && <AlertBanner variant="error" message={dirError} />}

          <div className="grid grid-2">
            <div className="card">
              <h3>Add Department</h3>
              <form onSubmit={handleCreateDepartment} className="stack-sm">
                <div className="form-group">
                  <label htmlFor="dept-code">Department Code</label>
                  <input
                    id="dept-code"
                    type="text"
                    required
                    maxLength={16}
                    value={newDeptCode}
                    onChange={(e) => setNewDeptCode(e.target.value)}
                    placeholder="e.g. IT, CSE, FAC"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="dept-name">Department Name</label>
                  <input
                    id="dept-name"
                    type="text"
                    required
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="e.g. Campus Facilities"
                  />
                </div>
                <button type="submit" className="button button-primary">
                  Create Department
                </button>
              </form>

              <h4 style={{ marginTop: '1.5rem' }}>Active Departments</h4>
              <ul className="list">
                {departments.map((d) => (
                  <li key={d.id} className="list-item">
                    <strong>{d.code}</strong> — {d.name}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card">
              <h3>Add Grievance Category</h3>
              <form onSubmit={handleCreateCategory} className="stack-sm">
                <div className="form-group">
                  <label htmlFor="cat-name">Category Name</label>
                  <input
                    id="cat-name"
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="e.g. Network Connectivity"
                  />
                </div>
                <button type="submit" className="button button-primary">
                  Create Category
                </button>
              </form>

              <h4 style={{ marginTop: '1.5rem' }}>Configured Categories</h4>
              <ul className="list">
                {categories.map((c) => (
                  <li key={c.id} className="list-item">
                    {c.name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Security Audit Logs Tab */}
      {activeTab === 'audit' && (
        <section aria-labelledby="audit-heading" className="stack">
          <h2 id="audit-heading">Immutable Security Audit Events</h2>
          <p className="muted">
            All authentication, privilege transitions, and support inspections are recorded in an append-only audit journal.
          </p>
          {auditError && <AlertBanner variant="error" message={auditError} />}
          {auditLoading ? (
            <LoadingState message="Loading security audit records..." />
          ) : (
            <div className="card table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Outcome</th>
                    <th>Actor ID</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td><small>{formatDateTime(log.createdAt)}</small></td>
                      <td><code>{log.action}</code></td>
                      <td>{log.targetType}:{log.targetId ? log.targetId.slice(0, 8) + '…' : '—'}</td>
                      <td>
                        <span className={`badge ${log.outcome === 'SUCCESS' ? 'badge-resolved' : 'badge-closed'}`}>
                          {log.outcome}
                        </span>
                      </td>
                      <td><code>{log.actorUserId ? log.actorUserId.slice(0, 8) + '…' : 'Anonymous'}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Audited Support Access Tab */}
      {activeTab === 'support' && (
        <section aria-labelledby="support-heading" className="stack">
          <h2 id="support-heading">Audited Administrator Support Access</h2>
          <p className="alert alert-warning">
            <strong>Mandatory Policy:</strong> Routine complaint inspection is blocked for administrators. 
            Accessing student grievance contents requires an explicit, audited business justification (minimum 10 characters).
          </p>
          {supportError && <AlertBanner variant="error" message={supportError} />}

          <div className="card">
            <form onSubmit={handleLoadSupportComplaints} className="stack-sm">
              <div className="form-group">
                <label htmlFor="support-reason">Support Investigation Justification</label>
                <textarea
                  id="support-reason"
                  required
                  minLength={10}
                  maxLength={250}
                  rows={2}
                  value={supportReason}
                  onChange={(e) => setSupportReason(e.target.value)}
                  placeholder="e.g. Official escalation request ref INC-2026-99"
                />
              </div>
              <button type="submit" className="button button-primary">
                Authenticate &amp; Load Support Queue
              </button>
            </form>
          </div>

          {supportLoading && <LoadingState message="Accessing audited support records..." />}

          {supportComplaints.length > 0 && !supportSelectedComplaint && (
            <div className="card table-responsive">
              <h3>Support Queue ({supportComplaints.length})</h3>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ticket Ref</th>
                    <th>Subject</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {supportComplaints.map((c) => (
                    <tr key={c.id}>
                      <td><code>{c.ticketRef}</code></td>
                      <td>{c.subject}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>
                        <button
                          type="button"
                          className="button button-secondary button-sm"
                          onClick={() => handleViewSupportComplaint(c.id)}
                        >
                          Inspect (Audited)
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {supportSelectedComplaint && (
            <div className="card stack">
              <div className="cluster" style={{ justifyContent: 'space-between' }}>
                <h3>Ticket: {supportSelectedComplaint.ticketRef}</h3>
                <button
                  type="button"
                  className="button button-outline button-sm"
                  onClick={() => setSupportSelectedComplaint(null)}
                >
                  Close Inspection
                </button>
              </div>
              <p><strong>Subject:</strong> {supportSelectedComplaint.subject}</p>
              <p><strong>Description:</strong> {supportSelectedComplaint.description}</p>
              <p><strong>Status:</strong> <StatusBadge status={supportSelectedComplaint.status} /></p>
              <p className="muted"><small>Note: Staff internal notes are excluded from support access.</small></p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
