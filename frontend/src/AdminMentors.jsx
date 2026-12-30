import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from './config';
import CustomSelect from './CustomSelect';
import HorizontalScrollRow from './HorizontalScrollRow';
import './AdminMentors.css';

const formatExperience = (exp) => {
    if (!exp) return '';
    const expStr = exp.toString().trim();
    if (expStr.toLowerCase().includes('year')) {
        return expStr;
    }
    const num = parseInt(expStr, 10);
    if (num === 1) {
        return `${expStr} Year`;
    }
    return `${expStr} Years`;
};

const MentorAvatar = ({ mentor, size = 48 }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const initials = (mentor?.name || 'M')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map(p => p[0].toUpperCase())
        .join('');
    const hasImg = Boolean(mentor?.image && mentor.image.trim() && !imgFailed);
    return (
        <div
            className="am-avatar"
            style={{ width: size, height: size, fontSize: size >= 64 ? '1.35rem' : '1rem', overflow: 'hidden' }}
        >
            {hasImg ? (
                <img
                    src={mentor.image}
                    alt={mentor.name || 'Mentor'}
                    onError={() => setImgFailed(true)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
            ) : (
                initials
            )}
        </div>
    );
};

function AdminMentors() {
    const [mentorsByTab, setMentorsByTab] = useState(() => {
        try {
            const cached = sessionStorage.getItem('adminMentorsOverviewCache');
            if (cached) {
                const parsed = JSON.parse(cached);
                return {
                    PENDING: Array.isArray(parsed.pending) ? parsed.pending : [],
                    APPROVED: Array.isArray(parsed.approved) ? parsed.approved : [],
                    REJECTED: Array.isArray(parsed.rejected) ? parsed.rejected : []
                };
            }
        } catch { /* ignore */ }
        return { PENDING: [], APPROVED: [], REJECTED: [] };
    });
    const [loading, setLoading] = useState(() => {
        try {
            return !sessionStorage.getItem('adminMentorsOverviewCache');
        } catch {
            return true;
        }
    });
    const [isUpdating, setIsUpdating] = useState(false);
    const [activeSubTab, setActiveSubTab] = useState(() => localStorage.getItem('adminMentorsTab') || 'PENDING');
    const [counts, setCounts] = useState(() => {
        try {
            const cached = sessionStorage.getItem('adminMentorsOverviewCache');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed?.counts) return parsed.counts;
            }
        } catch { /* ignore */ }
        return { PENDING: 0, APPROVED: 0, REJECTED: 0 };
    });
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'name-az'

    const mentors = mentorsByTab[activeSubTab] || [];

    useEffect(() => {
        fetchOverview();
    }, []);

    const fetchOverview = async (silent = false) => {
        if (!silent && !sessionStorage.getItem('adminMentorsOverviewCache')) {
            setLoading(true);
        }
        try {
            const token = localStorage.getItem('adminToken');
            const res = await fetch(`${API_BASE_URL}/api/admin/mentors/overview`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                const nextByTab = {
                    PENDING: Array.isArray(data.pending) ? data.pending : [],
                    APPROVED: Array.isArray(data.approved) ? data.approved : [],
                    REJECTED: Array.isArray(data.rejected) ? data.rejected : []
                };
                setMentorsByTab(nextByTab);
                if (data.counts) setCounts(data.counts);
                try {
                    sessionStorage.setItem('adminMentorsOverviewCache', JSON.stringify(data));
                } catch { /* ignore quota */ }
            }
        } catch (error) {
            console.error('Error fetching mentors overview:', error);
        } finally {
            setLoading(false);
        }
    };

    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: null
    });

    const handleUpdateStatus = async (id, newStatus) => {
        setIsUpdating(true);
        try {
            const token = localStorage.getItem('adminToken');
            const response = await fetch(`${API_BASE_URL}/api/admin/mentors/${id}/status`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ status: newStatus })
            });

            if (response.ok) {
                setMentorsByTab(prev => ({
                    ...prev,
                    [activeSubTab]: (prev[activeSubTab] || []).filter(m => m.id !== id)
                }));
                fetchOverview(true);
            } else {
                alert('Failed to update status.');
            }
        } catch (error) {
            console.error('Error updating status:', error);
            alert('An error occurred.');
        } finally {
            setIsUpdating(false);
        }
    };

    const handleDelete = async (id) => {
        setIsUpdating(true);
        try {
            const token = localStorage.getItem('adminToken');
            const response = await fetch(`${API_BASE_URL}/api/admin/mentors/${id}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                setMentorsByTab(prev => ({
                    ...prev,
                    [activeSubTab]: (prev[activeSubTab] || []).filter(m => m.id !== id)
                }));
                fetchOverview(true);
            } else {
                alert('Failed to delete mentor.');
            }
        } catch (error) {
            console.error('Error deleting mentor:', error);
            alert('An error occurred.');
        } finally {
            setIsUpdating(false);
        }
    };

    const triggerUpdateStatus = (id, newStatus) => {
        setConfirmModal({
            isOpen: true,
            title: 'Confirm Status Change',
            message: `Are you sure you want to mark this application as ${newStatus}?`,
            onConfirm: () => handleUpdateStatus(id, newStatus)
        });
    };

    const triggerDelete = (id) => {
        setConfirmModal({
            isOpen: true,
            title: 'Confirm Deletion',
            message: 'Are you sure you want to fully delete this mentor? This cannot be undone.',
            onConfirm: () => handleDelete(id)
        });
    };

    const [selectedMentor, setSelectedMentor] = useState(null);

    useEffect(() => {
        if (!selectedMentor) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [selectedMentor]);

    const MentorDetailModal = ({ mentor, onClose }) => {
        if (!mentor) return null;
        return (
            <div className="mentor-modal-overlay" onClick={onClose}>
                <div className="mentor-modal-content am-modal-wide" onClick={e => e.stopPropagation()}>
                    <div className="mentor-modal-header">
                        <h3>Mentor Profile Details</h3>
                        <button className="close-modal" onClick={onClose}>×</button>
                    </div>
                    <div className="mentor-modal-body">
                        <div className="am-modal-hero">
                            <MentorAvatar mentor={mentor} size={68} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                    <h4 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>{mentor.name}</h4>
                                    <span className={`am-status-pill status-${activeSubTab.toLowerCase()}`}>{activeSubTab}</span>
                                </div>
                                <div style={{ fontSize: '0.92rem', color: '#475569', marginTop: '3px', fontWeight: 500 }}>
                                    {mentor.role}{mentor.company ? ` @ ${mentor.company}` : ''}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.6rem' }}>
                                    {mentor.experience && <span className="am-meta-chip">💼 {formatExperience(mentor.experience)}</span>}
                                    {mentor.createdAt && <span className="am-meta-chip">📅 Joined {new Date(mentor.createdAt).toLocaleDateString()}</span>}
                                    {mentor.username && <span className="am-meta-chip">@{mentor.username}</span>}
                                </div>
                            </div>
                        </div>

                        <div className="am-modal-grid">
                            <div className="am-modal-box">
                                <label>Contact & Links</label>
                                <p style={{ margin: '0 0 6px', fontSize: '0.9rem', color: '#0f172a' }}>✉️ {mentor.email || '—'}</p>
                                {mentor.phone && <p style={{ margin: '0 0 8px', fontSize: '0.9rem', color: '#334155' }}>📱 {mentor.phone}</p>}
                                {mentor.linkedin && (
                                    <a href={mentor.linkedin} target="_blank" rel="noreferrer" className="mentor-link" style={{ fontWeight: 600 }}>
                                        🔗 LinkedIn Profile ↗
                                    </a>
                                )}
                            </div>
                            <div className="am-modal-box">
                                <label>Education</label>
                                <p style={{ margin: 0, fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                                    {mentor.education || 'No education details added.'}
                                </p>
                            </div>
                        </div>

                        <div className="am-modal-box" style={{ marginTop: '1rem' }}>
                            <label>About / Bio</label>
                            <p className="modal-bio" style={{ margin: 0, background: 'transparent', padding: 0 }}>{mentor.bio || 'No bio provided.'}</p>
                        </div>

                        {mentor.skills && (
                            <div className="am-modal-box" style={{ marginTop: '1rem' }}>
                                <label>Expertise & Skills</label>
                                <div className="mentor-skills-tags" style={{ marginTop: '0.4rem' }}>
                                    {mentor.skills.split(',').map((s, i) => (
                                        <span key={i} className="mentor-skill-tag">{s.trim()}</span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {mentor.services && (
                            <div className="am-modal-box" style={{ marginTop: '1rem' }}>
                                <label>Services Offered</label>
                                <div className="modal-services-list" style={{ marginTop: '0.5rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.65rem' }}>
                                    {(() => {
                                        let servicesList = [];
                                        try {
                                            servicesList = typeof mentor.services === 'string' ? JSON.parse(mentor.services) : mentor.services;
                                        } catch (e) {
                                            console.error("Failed to parse services:", e);
                                        }
                                        if (!Array.isArray(servicesList) || servicesList.length === 0) {
                                            return <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>No services configured.</p>;
                                        }
                                        return servicesList.map((srv, idx) => (
                                            <div key={idx} style={{ background: '#ffffff', border: '1px solid #e2e8f0', padding: '0.8rem 1rem', borderRadius: '10px' }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                                                    <span style={{ fontWeight: '700', color: '#1e293b', fontSize: '0.9rem' }}>{srv.title || srv.name}</span>
                                                    <span style={{ fontWeight: '700', color: '#f97316', fontSize: '0.9rem' }}>{srv.price === 0 || srv.price === '0' || srv.price === 'Free' ? 'Free' : `₹${srv.price}`}</span>
                                                </div>
                                                {srv.description && <p style={{ margin: 0, fontSize: '0.8rem', color: '#475569', lineHeight: '1.4' }}>{srv.description}</p>}
                                                {srv.duration && <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.4rem' }}>⏱ Duration: {srv.duration} mins</div>}
                                            </div>
                                        ));
                                    })()}
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="mentor-modal-footer">
                        <div className="am-modal-actions">
                            {activeSubTab === 'PENDING' && (
                                <>
                                    <button className="am-btn am-btn-approve" onClick={() => { triggerUpdateStatus(mentor.id, 'APPROVED'); onClose(); }} disabled={isUpdating}>Approve</button>
                                    <button className="am-btn am-btn-reject" onClick={() => { triggerUpdateStatus(mentor.id, 'REJECTED'); onClose(); }} disabled={isUpdating}>Reject</button>
                                </>
                            )}
                            {activeSubTab === 'APPROVED' && (
                                <button className="am-btn am-btn-reject" onClick={() => { triggerUpdateStatus(mentor.id, 'REJECTED'); onClose(); }} disabled={isUpdating}>Revoke Approval</button>
                            )}
                            {activeSubTab === 'REJECTED' && (
                                <button className="am-btn am-btn-approve" onClick={() => { triggerUpdateStatus(mentor.id, 'APPROVED'); onClose(); }} disabled={isUpdating}>Re-Approve</button>
                            )}
                            <button className="am-btn am-btn-delete" onClick={() => { triggerDelete(mentor.id); onClose(); }} disabled={isUpdating}>Delete Permanently</button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const CustomConfirmModal = () => {
        if (!confirmModal.isOpen) return null;
        return (
            <div className="custom-confirm-overlay" onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}>
                <div className="custom-confirm-modal" onClick={e => e.stopPropagation()}>
                    <div className="custom-confirm-header">
                        <h4>{confirmModal.title}</h4>
                        <button className="confirm-close-btn" onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}>✕</button>
                    </div>
                    <div className="custom-confirm-body">
                        <p>{confirmModal.message}</p>
                    </div>
                    <div className="custom-confirm-footer">
                        <button className="confirm-btn-cancel" onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}>Cancel</button>
                        <button className="confirm-btn-ok" onClick={() => {
                            if (confirmModal.onConfirm) confirmModal.onConfirm();
                            setConfirmModal(prev => ({ ...prev, isOpen: false }));
                        }}>Confirm</button>
                    </div>
                </div>
            </div>
        );
    };

    const filteredMentors = mentors
        .filter(m => {
            if (!searchQuery.trim()) return true;
            const q = searchQuery.trim().toLowerCase();
            const haystack = [m.name, m.email, m.phone, m.company, m.role, m.skills, m.bio, m.education, m.username]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(q);
        })
        .sort((a, b) => {
            if (sortBy === 'oldest') return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
            if (sortBy === 'name-az') return (a.name || '').localeCompare(b.name || '');
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

    return (
        <div className="admin-mentors-container">
            <div className="admin-mentors-header">
                <h2>Mentor Management</h2>
                <HorizontalScrollRow className="mentor-subtabs">
                    <button
                        className={`mentor-subtab ${activeSubTab === 'PENDING' ? 'active' : ''}`}
                        onClick={() => { setActiveSubTab('PENDING'); localStorage.setItem('adminMentorsTab', 'PENDING'); }}
                    >
                        Pending Applications ({counts.PENDING})
                    </button>
                    <button
                        className={`mentor-subtab ${activeSubTab === 'APPROVED' ? 'active' : ''}`}
                        onClick={() => { setActiveSubTab('APPROVED'); localStorage.setItem('adminMentorsTab', 'APPROVED'); }}
                    >
                        Approved Mentors ({counts.APPROVED})
                    </button>
                    <button
                        className={`mentor-subtab ${activeSubTab === 'REJECTED' ? 'active' : ''}`}
                        onClick={() => { setActiveSubTab('REJECTED'); localStorage.setItem('adminMentorsTab', 'REJECTED'); }}
                    >
                        Rejected ({counts.REJECTED})
                    </button>
                </HorizontalScrollRow>
            </div>

            <div className="am-toolbar">
                <input
                    type="text"
                    className="am-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="🔍 Search mentors by name, role, company, email, phone, skills..."
                />
                <CustomSelect
                    options={[
                        { value: 'newest', label: '🕒 Latest First' },
                        { value: 'oldest', label: '📅 Oldest First' },
                        { value: 'name-az', label: '🔤 Name (A–Z)' }
                    ]}
                    value={sortBy}
                    onChange={(val) => setSortBy(val)}
                    placeholder="Sort mentors"
                    theme="light"
                />
            </div>

            {loading ? (
                <div className="loading">Loading mentors...</div>
            ) : filteredMentors.length === 0 ? (
                <div className="no-mentors">
                    No mentors found{searchQuery ? ` matching "${searchQuery}"` : ` in ${activeSubTab} state`}.
                </div>
            ) : (
                <div className="am-cards-grid">
                    {filteredMentors.map(mentor => {
                        const initials = (mentor.name || 'M')
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map(p => p[0].toUpperCase())
                            .join('');
                        const skillsArr = mentor.skills
                            ? mentor.skills.split(',').map(s => s.trim()).filter(Boolean)
                            : [];
                        return (
                            <div
                                key={mentor.id}
                                className="am-card"
                                onClick={() => setSelectedMentor(mentor)}
                            >
                                <div className="am-card-top">
                                    <MentorAvatar mentor={mentor} size={48} />
                                    <div className="am-title-block">
                                        <div className="am-name-row">
                                            <h3 className="am-name">{mentor.name}</h3>
                                            <span className={`am-status-pill status-${activeSubTab.toLowerCase()}`}>
                                                {activeSubTab}
                                            </span>
                                        </div>
                                        <div className="am-role">
                                            {mentor.role}{mentor.company ? ` @ ${mentor.company}` : ''}
                                        </div>
                                    </div>
                                </div>

                                <div className="am-meta-row">
                                    {mentor.experience && (
                                        <span className="am-meta-chip">💼 {formatExperience(mentor.experience)}</span>
                                    )}
                                    {mentor.createdAt && (
                                        <span className="am-meta-chip">📅 {new Date(mentor.createdAt).toLocaleDateString()}</span>
                                    )}
                                    {mentor.linkedin && (
                                        <a
                                            href={mentor.linkedin}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="am-meta-link"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            🔗 LinkedIn ↗
                                        </a>
                                    )}
                                </div>

                                <div className="am-contact-row">
                                    {mentor.email && <span>✉️ {mentor.email}</span>}
                                    {mentor.phone && <span>📱 {mentor.phone}</span>}
                                </div>

                                {mentor.bio && (
                                    <p className="am-bio" title={mentor.bio}>{mentor.bio}</p>
                                )}

                                {skillsArr.length > 0 && (
                                    <div className="mentor-skills-tags">
                                        {skillsArr.slice(0, 4).map((s, i) => (
                                            <span key={i} className="mentor-skill-tag">{s}</span>
                                        ))}
                                        {skillsArr.length > 4 && (
                                            <span className="mentor-skill-tag">+{skillsArr.length - 4}</span>
                                        )}
                                    </div>
                                )}

                                <div className="am-card-actions" onClick={(e) => e.stopPropagation()}>
                                    <button
                                        className="am-btn am-btn-details"
                                        onClick={() => setSelectedMentor(mentor)}
                                    >
                                        See Details
                                    </button>
                                    {activeSubTab === 'PENDING' && (
                                        <>
                                            <button
                                                className="am-btn am-btn-approve"
                                                onClick={() => triggerUpdateStatus(mentor.id, 'APPROVED')}
                                                disabled={isUpdating}
                                            >
                                                Approve
                                            </button>
                                            <button
                                                className="am-btn am-btn-reject"
                                                onClick={() => triggerUpdateStatus(mentor.id, 'REJECTED')}
                                                disabled={isUpdating}
                                            >
                                                Reject
                                            </button>
                                        </>
                                    )}
                                    {activeSubTab === 'APPROVED' && (
                                        <button
                                            className="am-btn am-btn-reject"
                                            onClick={() => triggerUpdateStatus(mentor.id, 'REJECTED')}
                                            disabled={isUpdating}
                                        >
                                            Revoke
                                        </button>
                                    )}
                                    {activeSubTab === 'REJECTED' && (
                                        <button
                                            className="am-btn am-btn-approve"
                                            onClick={() => triggerUpdateStatus(mentor.id, 'APPROVED')}
                                            disabled={isUpdating}
                                        >
                                            Re-Approve
                                        </button>
                                    )}
                                    <button
                                        className="am-btn am-btn-delete"
                                        onClick={() => triggerDelete(mentor.id)}
                                        disabled={isUpdating}
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            {selectedMentor && <MentorDetailModal mentor={selectedMentor} onClose={() => setSelectedMentor(null)} />}
            <CustomConfirmModal />
        </div>
    );
}


export default AdminMentors;
