import React, { useState, useEffect, useMemo } from 'react';
import { API_BASE_URL } from './config';
import './AdminAccounts.css';

function AdminAccounts() {
    const [data, setData] = useState({ admins: [], mentors: [], users: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [activeRole, setActiveRole] = useState(() => localStorage.getItem('adminAccountsRole') || 'users');
    const [searchQuery, setSearchQuery] = useState('');

    const fetchAccounts = async () => {
        setLoading(true);
        setError('');
        try {
            const token = localStorage.getItem('adminToken');
            const res = await fetch(`${API_BASE_URL}/api/admin/accounts/overview`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            if (!res.ok) {
                throw new Error('Failed to load accounts directory');
            }
            const json = await res.json();
            setData({
                admins: Array.isArray(json.admins) ? json.admins : [],
                mentors: Array.isArray(json.mentors) ? json.mentors : [],
                users: Array.isArray(json.users) ? json.users : []
            });
        } catch (err) {
            setError(err.message || 'Unable to load accounts');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAccounts();
    }, []);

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
                <button type="button" className="aa-refresh-btn" onClick={fetchAccounts}>
                    ↻ Refresh
                </button>
            </div>

            {error && <div className="aa-error">{error}</div>}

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
                                <th>Status</th>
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
                                    <td>
                                        <span className={`aa-badge ${(m.status || 'PENDING').toLowerCase()}`}>
                                            {m.status || 'PENDING'}
                                        </span>
                                    </td>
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
                                <th>Status</th>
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
                                    <td>
                                        <span className={`aa-badge ${u.active && u.emailVerified ? 'approved' : 'pending'}`}>
                                            {u.active && u.emailVerified ? 'VERIFIED' : 'UNVERIFIED'}
                                        </span>
                                    </td>
                                    <td>{formatDate(u.createdAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}

export default AdminAccounts;
