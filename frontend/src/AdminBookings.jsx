import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from './config';
import './AdminBookings.css';

function AdminBookings() {
    const [bookings, setBookings] = useState(() => {
        try {
            const cached = sessionStorage.getItem('adminBookingsCache_v1');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch { /* ignore */ }
        return [];
    });
    const [loading, setLoading] = useState(() => {
        try {
            return !sessionStorage.getItem('adminBookingsCache_v1');
        } catch {
            return true;
        }
    });
    const [activeTab, setActiveTab] = useState(() => localStorage.getItem('adminBookingsTab') || 'PENDING'); // 'PENDING', 'APPROVED', 'SCHEDULED', 'REJECTED' or 'ALL'
    const [counts, setCounts] = useState({ PENDING: 0, APPROVED: 0, SCHEDULED: 0, REJECTED: 0, ALL: 0 });
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'user-az' | 'mentor-az'
    const [dateFilter, setDateFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    const BookingDetailModal = ({ booking, onClose }) => {
        if (!booking) return null;
        return (
            <div className="mentor-modal-overlay" onClick={onClose}>
                <div className="mentor-modal-content" onClick={e => e.stopPropagation()}>
                    <div className="mentor-modal-header">
                        <h3>Booking Details</h3>
                        <button className="close-modal" onClick={onClose}>×</button>
                    </div>
                    <div className="mentor-modal-body">
                        <div className="modal-section">
                            <label>User Details</label>
                            <p className="modal-name">{booking.guestName}</p>
                            <p>📧 {booking.guestEmail}</p>
                            <p>📱 {booking.guestWhatsapp}</p>
                        </div>
                        <div className="modal-section">
                            <label>Mentor & Service</label>
                            <p>{booking.mentorName}</p>
                            <span className="service-type">{booking.serviceType}</span>
                        </div>
                        <div className="modal-section">
                            <label>Schedule</label>
                            <p>📅 {booking.bookingDate}</p>
                            <p>⏰ {booking.bookingTime}</p>
                        </div>
                        <div className="modal-section">
                            <label>Status</label>
                            <span className={`booking-status-pill status-${booking.status.toLowerCase()}`}>
                                {booking.status}
                            </span>
                        </div>
                        <div className="modal-section">
                            <label>Notes</label>
                            <p className="modal-bio">{booking.customRequest || "No notes provided."}</p>
                        </div>
                    </div>
                    <div className="mentor-modal-footer">
                        <div className="admin-booking-actions">
                            <button className="btn-delete-hard" onClick={() => { handleDelete(booking.id); onClose(); }}>
                                Delete Permanently
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    useEffect(() => {
        fetchBookings();
    }, []);

    useEffect(() => {
        calculateCounts(bookings);
    }, [bookings]);

    useEffect(() => {
        localStorage.setItem('adminBookingsTab', activeTab);
    }, [activeTab]);

    const fetchBookings = async () => {
        if (!sessionStorage.getItem('adminBookingsCache_v1')) {
            setLoading(true);
        }
        try {
            const token = localStorage.getItem('adminToken');
            const res = await fetch(`${API_BASE_URL}/api/bookings/all`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setBookings(data);
                try {
                    sessionStorage.setItem('adminBookingsCache_v1', JSON.stringify(data));
                } catch { /* ignore quota */ }
            }
        } catch (error) {
            console.error('Error fetching bookings:', error);
        } finally {
            setLoading(false);
        }
    };

    const calculateCounts = (list) => {
        const c = { PENDING: 0, APPROVED: 0, SCHEDULED: 0, REJECTED: 0, ALL: list.length };
        list.forEach(b => {
            if (c[b.status] !== undefined) c[b.status]++;
        });
        setCounts(c);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this booking request permanently?')) return;
        try {
            const token = localStorage.getItem('adminToken');
            const res = await fetch(`${API_BASE_URL}/api/bookings/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                setBookings(prev => prev.filter(b => b.id !== id));
            }
        } catch (error) {
            console.error('Error deleting booking:', error);
        }
    };

    const filteredBookings = bookings
        .filter(b => {
            if (activeTab !== 'ALL' && b.status !== activeTab) return false;
            if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
            if (dateFilter && b.bookingDate !== dateFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const haystack = [
                    b.guestName,
                    b.guestEmail,
                    b.guestWhatsapp,
                    b.mentorName,
                    b.mentorEmail,
                    b.serviceType,
                    b.customRequest,
                    b.bookingReference,
                    b.bookingDate,
                    b.bookingTime,
                    b.status
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        })
        .sort((a, b) => {
            if (sortBy === 'oldest') {
                return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
            }
            if (sortBy === 'user-az') {
                return (a.guestName || '').localeCompare(b.guestName || '');
            }
            if (sortBy === 'mentor-az') {
                return (a.mentorName || '').localeCompare(b.mentorName || '');
            }
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

    if (loading) return (
        <div className="admin-bookings-container">
            <div className="loading">Loading session requests...</div>
        </div>
    );

    return (
        <div className="admin-bookings-container">
            <div className="admin-bookings-header">
                <h2>Session Bookings</h2>
                <div className="bookings-tabs">
                    <button className={`booking-tab ${activeTab === 'ALL' ? 'active' : ''}`} onClick={() => setActiveTab('ALL')}>
                        All ({counts.ALL})
                    </button>
                    <button className={`booking-tab ${activeTab === 'PENDING' ? 'active' : ''}`} onClick={() => setActiveTab('PENDING')}>
                        Requests ({counts.PENDING})
                    </button>
                    <button className={`booking-tab ${activeTab === 'APPROVED' ? 'active' : ''}`} onClick={() => setActiveTab('APPROVED')}>
                        Approved ({counts.APPROVED})
                    </button>
                    <button className={`booking-tab ${activeTab === 'SCHEDULED' ? 'active' : ''}`} onClick={() => setActiveTab('SCHEDULED')}>
                        Scheduled ({counts.SCHEDULED})
                    </button>
                </div>
            </div>

            <div className="bookings-stats">
                <div className="stat-card-mini">
                    <label>Upcoming Sessions</label>
                    <span>{counts.APPROVED + counts.SCHEDULED}</span>
                </div>
                <div className="stat-card-mini">
                    <label>Pending Response</label>
                    <span>{counts.PENDING}</span>
                </div>
                <div className="stat-card-mini">
                    <label>Total Value (Est.)</label>
                    <span>₹{bookings.length * 499}</span>
                </div>
            </div>

            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.75rem',
                alignItems: 'center',
                background: '#ffffff',
                padding: '0.9rem 1rem',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                marginBottom: '1.15rem',
                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
            }}>
                <div style={{ flex: '1 1 260px', minWidth: '220px', position: 'relative' }}>
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="🔍 Search by user, email, phone, mentor, service, notes..."
                        style={{
                            width: '100%',
                            padding: '0.6rem 0.9rem',
                            borderRadius: '10px',
                            border: '1.5px solid #cbd5e1',
                            fontSize: '0.9rem',
                            boxSizing: 'border-box',
                            outline: 'none'
                        }}
                    />
                </div>

                <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort bookings"
                    style={{
                        padding: '0.6rem 0.85rem',
                        borderRadius: '10px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.88rem',
                        fontWeight: 600,
                        color: '#334155',
                        background: '#f8fafc',
                        cursor: 'pointer'
                    }}
                >
                    <option value="newest">Sort: Latest First</option>
                    <option value="oldest">Sort: Oldest First</option>
                    <option value="user-az">Sort: User (A–Z)</option>
                    <option value="mentor-az">Sort: Mentor (A–Z)</option>
                </select>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <input
                        type="date"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        aria-label="Filter by date"
                        style={{
                            padding: '0.54rem 0.75rem',
                            borderRadius: '10px',
                            border: '1.5px solid #cbd5e1',
                            fontSize: '0.88rem',
                            color: '#334155',
                            background: '#f8fafc'
                        }}
                    />
                    {dateFilter && (
                        <button
                            type="button"
                            onClick={() => setDateFilter('')}
                            title="Clear date filter"
                            style={{
                                border: 'none',
                                background: '#fee2e2',
                                color: '#b91c1c',
                                borderRadius: '8px',
                                padding: '0.45rem 0.6rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                            }}
                        >
                            ✕
                        </button>
                    )}
                </div>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by status"
                    style={{
                        padding: '0.6rem 0.85rem',
                        borderRadius: '10px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.88rem',
                        fontWeight: 600,
                        color: '#334155',
                        background: '#f8fafc',
                        cursor: 'pointer'
                    }}
                >
                    <option value="ALL">Status: All</option>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="CANCELLED">Cancelled</option>
                </select>

                {(searchQuery || dateFilter || statusFilter !== 'ALL' || sortBy !== 'newest') && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery('');
                            setDateFilter('');
                            setStatusFilter('ALL');
                            setSortBy('newest');
                        }}
                        style={{
                            padding: '0.58rem 0.85rem',
                            borderRadius: '10px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#475569',
                            fontWeight: 600,
                            fontSize: '0.84rem',
                            cursor: 'pointer'
                        }}
                    >
                        Reset
                    </button>
                )}
            </div>

            <div className="bookings-table-wrapper">
                <table className="bookings-table">
                    <thead>
                        <tr>
                            <th>User Details</th>
                            <th>Mentor & Service</th>
                            <th>Schedule</th>
                            <th>Notes</th>
                            <th>Status</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredBookings.map(booking => (
                            <tr key={booking.id} onClick={() => window.innerWidth <= 768 && setSelectedBooking(booking)} className="mentor-row-clickable">
                                <td data-label="User">
                                    <div className="guest-cell">
                                        <div className="guest-name">{booking.guestName}</div>
                                        {booking.guestEmail && <div style={{ fontSize: '0.78rem', color: '#64748b' }}>✉️ {booking.guestEmail}</div>}
                                        {booking.guestWhatsapp && <div style={{ fontSize: '0.78rem', color: '#64748b' }}>📱 {booking.guestWhatsapp}</div>}
                                        <div className="mobile-only-hint">📅 {booking.bookingDate} | ⏰ {booking.bookingTime}</div>
                                        <div className="mobile-only-hint" style={{ color: '#0ea5e9', fontWeight: '600' }}>Click for details</div>
                                    </div>
                                </td>
                                <td data-label="Mentor & Service">
                                    <div className="mentor-cell">{booking.mentorName}</div>
                                    <div className="service-type">{booking.serviceType}</div>
                                </td>
                                <td data-label="Schedule">
                                    <div style={{ fontWeight: '700' }}>📅 {booking.bookingDate}</div>
                                    <div style={{ color: '#64748b' }}>⏰ {booking.bookingTime}</div>
                                </td>
                                <td data-label="Notes">
                                    <div className="booking-notes" title={booking.customRequest}>
                                        {booking.customRequest || "No notes provided."}
                                    </div>
                                </td>
                                <td data-label="Status">
                                    <span className={`booking-status-pill status-${booking.status.toLowerCase()}`}>
                                        {booking.status}
                                    </span>
                                </td>
                                <td data-label="Action">
                                    <div className="admin-booking-actions">
                                        <button className="btn-delete-small" onClick={(e) => { e.stopPropagation(); handleDelete(booking.id); }} title="Delete permanently">
                                            🗑️
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {filteredBookings.length === 0 && (
                            <tr>
                                <td colSpan="6" className="empty-row-bookings">
                                    No booking requests found for this tab.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {selectedBooking && <BookingDetailModal booking={selectedBooking} onClose={() => setSelectedBooking(null)} />}
        </div>
    );
}

export default AdminBookings;
