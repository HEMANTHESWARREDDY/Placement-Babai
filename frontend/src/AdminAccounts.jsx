import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE_URL } from './config';
import './AdminAccounts.css';

function AdminAccounts() {
    const [data, setData] = useState(() => {
        try {
            const cached = sessionStorage.getItem('adminAccountsOverviewCache_v1');
            if (cached) {
                const parsed = JSON.parse(cached);
                return {
                    admins: Array.isArray(parsed.admins) ? parsed.admins : [],
                    mentors: Array.isArray(parsed.mentors) ? parsed.mentors : [],
                    users: Array.isArray(parsed.users) ? parsed.users : []
                };
            }
        } catch { /* ignore */ }
        return { admins: [], mentors: [], users: [] };
    });
    const [loading, setLoading] = useState(() => {
        try {
            return !sessionStorage.getItem('adminAccountsOverviewCache_v1');
        } catch {
            return true;
        }
    });
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [activeRole, setActiveRole] = useState(() => localStorage.getItem('adminAccountsRole') || 'users');
    const [searchQuery, setSearchQuery] = useState('');
    const [showAddAdminModal, setShowAddAdminModal] = useState(false);
    const [creatingAdmin, setCreatingAdmin] = useState(false);
    const [createAdminError, setCreateAdminError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [newAdmin, setNewAdmin] = useState({
        fullName: '',
        username: '',
        email: '',
        phoneNumber: '',
        password: '',
        confirmPassword: ''
    });

    const fetchAccounts = async (forceRefresh = false) => {
        if (forceRefresh || !sessionStorage.getItem('adminAccountsOverviewCache_v1')) {
            setLoading(true);
        }
        setError('');
        try {
            const token = localStorage.getItem('adminToken');
            const url = `${API_BASE_URL}/api/admin/accounts/overview${forceRefresh ? '?refresh=true' : ''}`;
            const res = await fetch(url, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            if (!res.ok) {
                throw new Error('Failed to load accounts directory');
            }
            const json = await res.json();
            const nextData = {
                admins: Array.isArray(json.admins) ? json.admins : [],
                mentors: Array.isArray(json.mentors) ? json.mentors : [],
                users: Array.isArray(json.users) ? json.users : []
            };
            setData(nextData);
            try {
                sessionStorage.setItem('adminAccountsOverviewCache_v1', JSON.stringify(nextData));
            } catch { /* ignore quota */ }
        } catch (err) {
            setError(err.message || 'Unable to load accounts');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAccounts(false);
    }, []);

    const handleCreateAdmin = async (e) => {
        e.preventDefault();
        setCreateAdminError('');
        if (newAdmin.password.length < 6) {
            setCreateAdminError('Password must be at least 6 characters.');
            return;
        }
        if (newAdmin.password !== newAdmin.confirmPassword) {
            setCreateAdminError('Passwords do not match.');
            return;
        }
        setCreatingAdmin(true);
        try {
            const token = localStorage.getItem('adminToken');
            const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    fullName: newAdmin.fullName.trim(),
                    username: newAdmin.username.trim(),
                    email: newAdmin.email.trim(),
                    phoneNumber: newAdmin.phoneNumber.trim(),
                    password: newAdmin.password
                })
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(body.error || 'Failed to create admin');
            }
            setShowAddAdminModal(false);
            setNewAdmin({ fullName: '', username: '', email: '', phoneNumber: '', password: '', confirmPassword: '' });
            setSuccessMsg(`Admin @${body.username || newAdmin.username.trim()} created successfully.`);
            setTimeout(() => setSuccessMsg(''), 4000);
            try {
                sessionStorage.removeItem('adminAccountsOverviewCache_v1');
            } catch { /* ignore */ }
            await fetchAccounts(true);
        } catch (err) {
            setCreateAdminError(err.message || 'Unable to create admin');
        } finally {
            setCreatingAdmin(false);
        }
    };

    const handleRoleChange = (role) => {
        setActiveRole(role);
        localStorage.setItem('adminAccountsRole', role);
    };

    const formatDate = (value) => {
        if (!value) return '—';
        const d = new Date(value);
        if (isNaN(d.getTime())) return '—';
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const filteredRows = useMemo(() => {
        const list = data[activeRole] || [];
        const q = searchQuery.trim().toLowerCase();
        if (!q) return list;
        return list.filter((item) =>
            Object.values(item).some((val) =>
                val !== null && val !== undefined && String(val).toLowerCase().includes(q)
            )
        );
    }, [data, activeRole, searchQuery]);

    if (loading) {
        return (
            <div className="admin-accounts-container">
                <div className="loading">Loading admins, mentors, and users...</div>
            </div>
        );
    }

    return (
        <div className="admin-accounts-container">
            <div className="aa-header">
                <div>
                    <h2>Accounts Directory</h2>
                    <p>View all registered Admins, Mentors, and Users across PlacementBabai</p>
                </div>
                <div className="aa-header-actions">
                    {activeRole === 'admins' && (
                        <button
                            type="button"
                            className="aa-add-admin-btn"
                            onClick={() => {
                                setCreateAdminError('');
                                setShowAddAdminModal(true);
                            }}
                        >
                            + Add Admin
                        </button>
                    )}
                    <button type="button" className="aa-refresh-btn" onClick={() => fetchAccounts(true)}>
                        ↻ Refresh
                    </button>
                </div>
            </div>

            {error && <div className="aa-error">{error}</div>}
            {successMsg && <div className="aa-success">{successMsg}</div>}

            <div className="aa-summary-grid">
                <button
                    type="button"
                    className={`aa-summary-card admins ${activeRole === 'admins' ? 'active' : ''}`}
                    onClick={() => handleRoleChange('admins')}
                >
                    <div className="aa-summary-icon">🛡️</div>
                    <div className="aa-summary-meta">
                        <span className="aa-summary-label">Admins</span>
                        <span className="aa-summary-count">{data.admins.length}</span>
                    </div>
                </button>

                <button
                    type="button"
                    className={`aa-summary-card mentors ${activeRole === 'mentors' ? 'active' : ''}`}
                    onClick={() => handleRoleChange('mentors')}
                >
                    <div className="aa-summary-icon">👨‍🏫</div>
                    <div className="aa-summary-meta">
                        <span className="aa-summary-label">Mentors</span>
                        <span className="aa-summary-count">{data.mentors.length}</span>
                    </div>
                </button>

                <button
                    type="button"
                    className={`aa-summary-card users ${activeRole === 'users' ? 'active' : ''}`}
                    onClick={() => handleRoleChange('users')}
                >
                    <div className="aa-summary-icon">👤</div>
                    <div className="aa-summary-meta">
                        <span className="aa-summary-label">Users</span>
                        <span className="aa-summary-count">{data.users.length}</span>
                    </div>
                </button>
            </div>

            <div className="aa-toolbar">
                <div className="aa-search-wrap">
                    <span className="aa-search-icon">🔍</span>
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Search ${activeRole} by name, username, email, phone...`}
                    />
                    {searchQuery && (
                        <button type="button" className="aa-clear-btn" onClick={() => setSearchQuery('')}>
                            ✕
                        </button>
                    )}
                </div>
                <span className="aa-count-pill">
                    Showing {filteredRows.length} {activeRole}
                </span>
            </div>

            <div className="aa-table-wrapper">
                {filteredRows.length === 0 ? (
                    <div className="aa-empty">No {activeRole} found matching your search.</div>
                ) : activeRole === 'admins' ? (
                    <table className="aa-table">
                        <thead>
                            <tr>
                                <th>Full Name</th>
                                <th>Username</th>
                                <th>Email</th>
                                <th>Phone</th>
                                <th>Joined</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRows.map((a) => (
                                <tr key={a.id}>
                                    <td className="aa-bold">{a.fullName || '—'}</td>
                                    <td>@{a.username || '—'}</td>
                                    <td>{a.email || '—'}</td>
                                    <td>{a.phoneNumber || '—'}</td>
                                    <td>{formatDate(a.createdAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : activeRole === 'mentors' ? (
                    <table className="aa-table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Username</th>
                                <th>Email</th>
                                <th>Phone</th>
                                <th>Role & Company</th>
                                <th>Experience</th>
                                <th>Joined</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRows.map((m) => (
                                <tr key={m.id}>
                                    <td className="aa-bold">{m.name || '—'}</td>
                                    <td>@{m.username || '—'}</td>
                                    <td>{m.email || '—'}</td>
                                    <td>{m.phone || '—'}</td>
                                    <td>{[m.role, m.company].filter(Boolean).join(' @ ') || '—'}</td>
                                    <td>{m.experience || '—'}</td>
                                    <td>{formatDate(m.createdAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <table className="aa-table">
                        <thead>
                            <tr>
                                <th>Full Name</th>
                                <th>Username</th>
                                <th>Email</th>
                                <th>Phone</th>
                                <th>XP / Streak</th>
                                <th>Joined</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRows.map((u) => (
                                <tr key={u.id}>
                                    <td className="aa-bold">{u.fullName || '—'}</td>
                                    <td>@{u.username || '—'}</td>
                                    <td>{u.email || '—'}</td>
                                    <td>{u.phoneNumber || '—'}</td>
                                    <td>{u.xp ?? 0} XP · {u.streakDays ?? 0}d</td>
                                    <td>{formatDate(u.createdAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {showAddAdminModal && (
                <div className="aa-modal-overlay" onClick={() => !creatingAdmin && setShowAddAdminModal(false)}>
                    <div className="aa-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="aa-modal-header">
                            <h3>Add New Admin</h3>
                            <button
                                type="button"
                                className="aa-modal-close"
                                onClick={() => !creatingAdmin && setShowAddAdminModal(false)}
                            >
                                ✕
                            </button>
                        </div>
                        <form className="aa-modal-form" onSubmit={handleCreateAdmin}>
                            {createAdminError && <div className="aa-error">{createAdminError}</div>}
                            <div className="aa-form-grid">
                                <label className="aa-field">
                                    <span>Full Name *</span>
                                    <input
                                        type="text"
                                        required
                                        placeholder="e.g. Rahul Sharma"
                                        value={newAdmin.fullName}
                                        onChange={(e) => setNewAdmin(prev => ({ ...prev, fullName: e.target.value }))}
                                    />
                                </label>
                                <label className="aa-field">
                                    <span>Username *</span>
                                    <input
                                        type="text"
                                        required
                                        placeholder="e.g. rahul_admin"
                                        value={newAdmin.username}
                                        onChange={(e) => setNewAdmin(prev => ({ ...prev, username: e.target.value }))}
                                    />
                                </label>
                                <label className="aa-field">
                                    <span>Email *</span>
                                    <input
                                        type="email"
                                        required
                                        placeholder="admin@placementbabai.com"
                                        value={newAdmin.email}
                                        onChange={(e) => setNewAdmin(prev => ({ ...prev, email: e.target.value }))}
                                    />
                                </label>
                                <label className="aa-field">
                                    <span>Phone Number *</span>
                                    <input
                                        type="tel"
                                        required
                                        placeholder="+91 9876543210"
                                        value={newAdmin.phoneNumber}
                                        onChange={(e) => setNewAdmin(prev => ({ ...prev, phoneNumber: e.target.value }))}
                                    />
                                </label>
                                <label className="aa-field">
                                    <span>Password *</span>
                                    <div className="aa-pw-wrap">
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            required
                                            minLength={6}
                                            placeholder="Min 6 characters"
                                            value={newAdmin.password}
                                            onChange={(e) => setNewAdmin(prev => ({ ...prev, password: e.target.value }))}
                                        />
                                        <button
                                            type="button"
                                            className="aa-pw-toggle"
                                            onClick={() => setShowPassword(p => !p)}
                                        >
                                            {showPassword ? 'Hide' : 'Show'}
                                        </button>
                                    </div>
                                </label>
                                <label className="aa-field">
                                    <span>Confirm Password *</span>
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        placeholder="Re-enter password"
                                        value={newAdmin.confirmPassword}
                                        onChange={(e) => setNewAdmin(prev => ({ ...prev, confirmPassword: e.target.value }))}
                                    />
                                </label>
                            </div>
                            <div className="aa-modal-actions">
                                <button
                                    type="button"
                                    className="aa-btn-cancel"
                                    onClick={() => setShowAddAdminModal(false)}
                                    disabled={creatingAdmin}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="aa-btn-submit" disabled={creatingAdmin}>
                                    {creatingAdmin ? 'Creating...' : 'Create Admin'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminAccounts;
