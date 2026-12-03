import React, { useEffect, useRef, useState } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { API_BASE_URL } from './config';
import './UserProfilePage.css';

const FULL_NAME_REGEX = /^[\p{L}][\p{L}\s\-']*$/u;

function UserProfilePage({ userData, onUserUpdated, onLogout, onNavigateTab }) {
    const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'bookings' | 'practice' | 'sessions' | 'jobs'
    const [mobileTabMenuOpen, setMobileTabMenuOpen] = useState(false);
    const [profile, setProfile] = useState(userData || {});
    const [bookings, setBookings] = useState([]);
    const [attendedSessions, setAttendedSessions] = useState([]);
    const [appliedJobs, setAppliedJobs] = useState([]);
    const [loading, setLoading] = useState(true);

    const [isEditing, setIsEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

    const [editForm, setEditForm] = useState({
        fullName: userData?.fullName || '',
        username: userData?.username || '',
        email: userData?.email || '',
        phoneNumber: userData?.phoneNumber || '',
        headline: userData?.headline || '',
        location: userData?.location || '',
        linkedinUrl: userData?.linkedinUrl || '',
        bio: userData?.bio || ''
    });
    const [formErrors, setFormErrors] = useState({});
    const fileInputRef = useRef(null);

    const syncEditFormFromUser = (u) => {
        setEditForm({
            fullName: u.fullName || '',
            username: u.username || '',
            email: u.email || '',
            phoneNumber: u.phoneNumber || '',
            headline: u.headline || '',
            location: u.location || '',
            linkedinUrl: u.linkedinUrl || '',
            bio: u.bio || ''
        });
    };

    useEffect(() => {
        const token = localStorage.getItem('userToken');
        if (!token) {
            setLoading(false);
            return;
        }

        let cancelled = false;
        const loadAll = async () => {
            try {
                const headers = { Authorization: `Bearer ${token}` };
                const [meRes, bookingsRes, sessionsRes, jobsRes] = await Promise.all([
                    fetch(`${API_BASE_URL}/api/users/me`, { headers }),
                    fetch(`${API_BASE_URL}/api/bookings/my`, { headers }),
                    fetch(`${API_BASE_URL}/api/sessions/my-attended`, { headers }),
                    fetch(`${API_BASE_URL}/api/analytics/my-applied-jobs`, { headers })
                ]);

                if (!cancelled && meRes.ok) {
                    const meData = await meRes.json();
                    if (meData?.user) {
                        setProfile(meData.user);
                        syncEditFormFromUser(meData.user);
                        onUserUpdated?.(meData.user);
                    }
                }
                if (!cancelled && bookingsRes.ok) {
                    const bookingsData = await bookingsRes.json();
                    if (Array.isArray(bookingsData)) {
                        setBookings(bookingsData);
                    }
                }
                if (!cancelled && sessionsRes.ok) {
                    const sessionsData = await sessionsRes.json();
                    if (Array.isArray(sessionsData)) {
                        setAttendedSessions(sessionsData);
                    }
                }
                if (!cancelled && jobsRes.ok) {
                    const jobsData = await jobsRes.json();
                    if (Array.isArray(jobsData)) {
                        setAppliedJobs(jobsData);
                    }
                }
            } catch (err) {
                console.error('Failed to load profile page data:', err);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        loadAll();
        return () => {
            cancelled = true;
        };
    }, []);

    const validateEditForm = () => {
        const errs = {};
        const name = (editForm.fullName || '').trim();
        if (!name || name.length < 3 || name.length > 100 || !FULL_NAME_REGEX.test(name)) {
            errs.fullName = 'Full name must be 3-100 characters (letters, spaces, hyphens, apostrophes).';
        }

        const username = (editForm.username || '').trim();
        if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
            errs.username = 'Username must be 3-20 characters using letters, numbers, or underscores.';
        }

        const email = (editForm.email || '').trim().toLowerCase();
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errs.email = 'Please enter a valid email address (max 254 characters).';
        }

        const phone = (editForm.phoneNumber || '').trim();
        const digits = phone.replace(/\D/g, '');
        const parsed = parsePhoneNumberFromString(phone, phone.startsWith('+') ? undefined : 'IN');
        if (!phone || digits.length < 7 || digits.length > 15 || !parsed || !parsed.isValid()) {
            errs.phoneNumber = 'Enter a valid international phone number (e.g. +91 9876543210).';
        }

        if ((editForm.headline || '').trim().length > 120) {
            errs.headline = 'Headline must not exceed 120 characters.';
        }
        if ((editForm.location || '').trim().length > 80) {
            errs.location = 'Location must not exceed 80 characters.';
        }
        const linkedin = (editForm.linkedinUrl || '').trim();
        if (linkedin && !/^https?:\/\/(www\.)?linkedin\.com\/.+$/i.test(linkedin)) {
            errs.linkedinUrl = 'Enter a valid LinkedIn URL (https://linkedin.com/in/...).';
        }
        if ((editForm.bio || '').trim().length > 500) {
            errs.bio = 'Bio must not exceed 500 characters.';
        }

        setFormErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const saveProfilePatch = async (patchPayload, successMessage) => {
        const token = localStorage.getItem('userToken');
        if (!token) return false;
        setSaving(true);
        setStatusMsg({ type: '', text: '' });

        try {
            const res = await fetch(`${API_BASE_URL}/api/users/me`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(patchPayload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.user) {
                setProfile(data.user);
                syncEditFormFromUser(data.user);
                onUserUpdated?.(data.user);
                setStatusMsg({ type: 'success', text: successMessage || data.message || 'Profile updated!' });
                return true;
            }
            setStatusMsg({ type: 'error', text: data.error || 'Could not update profile.' });
            return false;
        } catch {
            setStatusMsg({ type: 'error', text: 'Network error while updating profile.' });
            return false;
        } finally {
            setSaving(false);
        }
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!validateEditForm()) return;
        const ok = await saveProfilePatch({
            fullName: editForm.fullName.trim(),
            username: editForm.username.trim(),
            email: editForm.email.trim().toLowerCase(),
            phoneNumber: editForm.phoneNumber.trim(),
            headline: editForm.headline.trim(),
            location: editForm.location.trim(),
            linkedinUrl: editForm.linkedinUrl.trim(),
            bio: editForm.bio.trim()
        }, 'Profile details updated successfully!');
        if (ok) setIsEditing(false);
    };

    const handlePhotoSelected = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setStatusMsg({ type: 'error', text: 'Please select a valid image file (PNG, JPG, WebP).' });
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setStatusMsg({ type: 'error', text: 'Image must be smaller than 5 MB.' });
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = async () => {
                const maxDim = 360;
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                await saveProfilePatch({ profileImage: dataUrl }, 'Profile photo updated!');
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const handleRemovePhoto = async () => {
        await saveProfilePatch({ profileImage: '' }, 'Profile photo removed.');
    };

    const displayName = profile.fullName || profile.username || 'User';
    const initial = displayName.charAt(0).toUpperCase();
    const joinedDate = profile.createdAt
        ? new Date(profile.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        : '—';
    const playedGames = Object.entries(profile.dailyGameRecords || {});

    return (
        <div className="upp-container">
            <div className="upp-hero">
                <div className="upp-hero-left">
                    <div className="upp-avatar-col">
                        <div className="upp-avatar-wrap">
                            {profile.profileImage ? (
                                <img src={profile.profileImage} alt={displayName} className="upp-avatar-img" />
                            ) : (
                                <div className="upp-avatar-fallback">{initial}</div>
                            )}
                            {isEditing && (
                                <>
                                    <button
                                        type="button"
                                        className="upp-avatar-upload-btn"
                                        onClick={() => fileInputRef.current?.click()}
                                        title="Upload Profile Photo"
                                        disabled={saving}
                                    >
                                        📷
                                    </button>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        style={{ display: 'none' }}
                                        onChange={handlePhotoSelected}
                                    />
                                </>
                            )}
                        </div>
                        <div className="upp-mobile-avatar-actions">
                            <button type="button" className="upp-hero-btn danger" onClick={onLogout}>
                                Logout
                            </button>
                            {isEditing && profile.profileImage && (
                                <button
                                    type="button"
                                    className="upp-hero-btn"
                                    onClick={handleRemovePhoto}
                                    disabled={saving}
                                >
                                    Remove Photo
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="upp-hero-meta">
                        <h1>{displayName}</h1>
                        <div className="upp-hero-badges">
                            {profile.username && <span className="upp-handle-pill">@{profile.username}</span>}
                            {profile.location && <span>📍 {profile.location}</span>}
                            <span>Joined {joinedDate}</span>
                        </div>
                        {profile.headline && <p className="upp-hero-headline">{profile.headline}</p>}
                        <div className="upp-hero-actions-row">
                            {isEditing && profile.profileImage && (
                                <button
                                    type="button"
                                    className="upp-hero-btn"
                                    onClick={handleRemovePhoto}
                                    disabled={saving}
                                >
                                    Remove Photo
                                </button>
                            )}
                            <button type="button" className="upp-hero-btn danger" onClick={onLogout}>
                                Logout
                            </button>
                        </div>
                    </div>
                </div>

                <div className="upp-hero-stats">
                    <div className="upp-stat-box">
                        <span className="upp-stat-label">Today&apos;s XP</span>
                        <span className="upp-stat-val" style={{ color: '#38bdf8' }}>⚡ {profile.dailyXp ?? 0}</span>
                    </div>
                    <div className="upp-stat-divider" />
                    <div className="upp-stat-box">
                        <span className="upp-stat-label">Total XP</span>
                        <span className="upp-stat-val">🏆 {profile.xp ?? 0}</span>
                    </div>
                    <div className="upp-stat-divider" />
                    <div className="upp-stat-box">
                        <span className="upp-stat-label">Daily Streak</span>
                        <span className="upp-stat-val streak">🔥 {profile.streakDays ?? 0}d</span>
                    </div>
                    <div className="upp-stat-divider" />
                    <div className="upp-stat-box">
                        <span className="upp-stat-label">Mentorships</span>
                        <span className="upp-stat-val sessions">📅 {bookings.length}</span>
                    </div>
                    <div className="upp-stat-divider" />
                    <div className="upp-stat-box">
                        <span className="upp-stat-label">Sessions</span>
                        <span className="upp-stat-val" style={{ color: '#c4b5fd' }}>🎓 {attendedSessions.length}</span>
                    </div>
                    <div className="upp-stat-divider" />
                    <div className="upp-stat-box">
                        <span className="upp-stat-label">Jobs Applied</span>
                        <span className="upp-stat-val" style={{ color: '#86efac' }}>💼 {appliedJobs.length}</span>
                    </div>
                </div>
            </div>

            {statusMsg.text && (
                <div className={`upp-alert ${statusMsg.type}`}>
                    {statusMsg.type === 'success' ? '✓ ' : '⚠ '}
                    {statusMsg.text}
                </div>
            )}

            <div className="upp-mobile-tab-menu">
                <button
                    type="button"
                    className="upp-mobile-tab-trigger"
                    onClick={() => setMobileTabMenuOpen(o => !o)}
                >
                    <span>
                        {activeTab === 'profile' && '👤 Account & Profile'}
                        {activeTab === 'bookings' && `📅 Booked Mentorships (${bookings.length})`}
                        {activeTab === 'practice' && '🏆 PracticeHub Activity'}
                        {activeTab === 'sessions' && `🎓 Sessions Attended (${attendedSessions.length})`}
                        {activeTab === 'jobs' && `💼 Jobs Applied (${appliedJobs.length})`}
                    </span>
                    <span className="upp-mobile-tab-chevron">{mobileTabMenuOpen ? '▲' : '▼'}</span>
                </button>
                {mobileTabMenuOpen && (
                    <div className="upp-mobile-tab-dropdown">
                        {[
                            { id: 'profile', label: '👤 Account & Profile' },
                            { id: 'bookings', label: `📅 Booked Mentorships (${bookings.length})` },
                            { id: 'practice', label: '🏆 PracticeHub Activity' },
                            { id: 'sessions', label: `🎓 Sessions Attended (${attendedSessions.length})` },
                            { id: 'jobs', label: `💼 Jobs Applied (${appliedJobs.length})` }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                className={`upp-mobile-tab-option ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    setMobileTabMenuOpen(false);
                                }}
                            >
                                <span>{tab.label}</span>
                                {activeTab === tab.id && <span>✓</span>}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="upp-tabs">
                <button
                    type="button"
                    className={`upp-tab ${activeTab === 'profile' ? 'active' : ''}`}
                    onClick={() => setActiveTab('profile')}
                >
                    👤 Account &amp; Profile
                </button>
                <button
                    type="button"
                    className={`upp-tab ${activeTab === 'bookings' ? 'active' : ''}`}
                    onClick={() => setActiveTab('bookings')}
                >
                    📅 Booked Mentorships ({bookings.length})
                </button>
                <button
                    type="button"
                    className={`upp-tab ${activeTab === 'practice' ? 'active' : ''}`}
                    onClick={() => setActiveTab('practice')}
                >
                    🏆 PracticeHub Activity
                </button>
                <button
                    type="button"
                    className={`upp-tab ${activeTab === 'sessions' ? 'active' : ''}`}
                    onClick={() => setActiveTab('sessions')}
                >
                    🎓 Sessions Attended ({attendedSessions.length})
                </button>
                <button
                    type="button"
                    className={`upp-tab ${activeTab === 'jobs' ? 'active' : ''}`}
                    onClick={() => setActiveTab('jobs')}
                >
                    💼 Jobs Applied ({appliedJobs.length})
                </button>
            </div>

            {activeTab === 'profile' && (
                <div className="upp-panel">
                    <div className="upp-panel-header">
                        <h2>{isEditing ? 'Edit Your Details' : 'Account Information'}</h2>
                        {!isEditing ? (
                            <button
                                type="button"
                                className="upp-btn-save"
                                onClick={() => setIsEditing(true)}
                            >
                                ✏️ Edit Profile
                            </button>
                        ) : (
                            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                                <button
                                    type="button"
                                    className="upp-btn-cancel"
                                    onClick={() => {
                                        syncEditFormFromUser(profile);
                                        setFormErrors({});
                                        setIsEditing(false);
                                    }}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>
                                <button type="submit" form="upp-edit-form" className="upp-btn-save" disabled={saving}>
                                    {saving ? 'Saving...' : 'Save Changes'}
                                </button>
                            </div>
                        )}
                    </div>

                    {!isEditing ? (
                        <>
                            <div className="upp-grid">
                                <div className="upp-info-card">
                                    <div className="upp-info-label">Full Name</div>
                                    <div className="upp-info-val">{profile.fullName || '—'}</div>
                                </div>
                                <div className="upp-info-card">
                                    <div className="upp-info-label">Username</div>
                                    <div className="upp-info-val">@{profile.username || '—'}</div>
                                </div>
                                <div className="upp-info-card">
                                    <div className="upp-info-label">Email Address</div>
                                    <div className="upp-info-val">{profile.email || '—'}</div>
                                </div>
                                <div className="upp-info-card">
                                    <div className="upp-info-label">Phone / WhatsApp</div>
                                    <div className="upp-info-val">{profile.phoneNumber || '—'}</div>
                                </div>
                                <div className="upp-info-card">
                                    <div className="upp-info-label">Headline / Role</div>
                                    <div className="upp-info-val">{profile.headline || 'Not added yet'}</div>
                                </div>
                                <div className="upp-info-card">
                                    <div className="upp-info-label">Location</div>
                                    <div className="upp-info-val">{profile.location || 'Not added yet'}</div>
                                </div>
                                <div className="upp-info-card">
                                    <div className="upp-info-label">LinkedIn Profile</div>
                                    <div className="upp-info-val">
                                        {profile.linkedinUrl ? (
                                            <a href={profile.linkedinUrl} target="_blank" rel="noopener noreferrer" className="upp-meet-link">
                                                {profile.linkedinUrl}
                                            </a>
                                        ) : 'Not added yet'}
                                    </div>
                                </div>
                            </div>

                            <div className="upp-bio-card">
                                <div className="upp-info-label">About / Bio</div>
                                <div className="upp-info-val" style={{ fontWeight: 500, color: '#334155', marginTop: '4px' }}>
                                    {profile.bio || 'No bio added yet. Click "Edit Details" to tell mentors about your goals and skills.'}
                                </div>
                            </div>
                        </>
                    ) : (
                        <form id="upp-edit-form" onSubmit={handleSaveEdit} noValidate>
                            <div className="upp-form-grid">
                                <div className="upp-field">
                                    <label>Full Name *</label>
                                    <input
                                        type="text"
                                        value={editForm.fullName}
                                        onChange={(e) => setEditForm(p => ({ ...p, fullName: e.target.value }))}
                                        maxLength={100}
                                    />
                                    {formErrors.fullName && <span className="upp-field-err">{formErrors.fullName}</span>}
                                </div>
                                <div className="upp-field">
                                    <label>Username *</label>
                                    <input
                                        type="text"
                                        value={editForm.username}
                                        onChange={(e) => setEditForm(p => ({ ...p, username: e.target.value }))}
                                        maxLength={20}
                                    />
                                    {formErrors.username && <span className="upp-field-err">{formErrors.username}</span>}
                                </div>
                                <div className="upp-field">
                                    <label>Email Address *</label>
                                    <input
                                        type="email"
                                        value={editForm.email}
                                        onChange={(e) => setEditForm(p => ({ ...p, email: e.target.value }))}
                                        maxLength={254}
                                    />
                                    {formErrors.email && <span className="upp-field-err">{formErrors.email}</span>}
                                </div>
                                <div className="upp-field">
                                    <label>Phone / WhatsApp *</label>
                                    <input
                                        type="tel"
                                        value={editForm.phoneNumber}
                                        onChange={(e) => setEditForm(p => ({ ...p, phoneNumber: e.target.value }))}
                                        placeholder="+91 9876543210"
                                    />
                                    {formErrors.phoneNumber && <span className="upp-field-err">{formErrors.phoneNumber}</span>}
                                </div>
                                <div className="upp-field">
                                    <label>Headline / Target Role</label>
                                    <input
                                        type="text"
                                        value={editForm.headline}
                                        onChange={(e) => setEditForm(p => ({ ...p, headline: e.target.value }))}
                                        placeholder="e.g. Final Year CSE | Java & React Developer"
                                        maxLength={120}
                                    />
                                    {formErrors.headline && <span className="upp-field-err">{formErrors.headline}</span>}
                                </div>
                                <div className="upp-field">
                                    <label>Location</label>
                                    <input
                                        type="text"
                                        value={editForm.location}
                                        onChange={(e) => setEditForm(p => ({ ...p, location: e.target.value }))}
                                        placeholder="e.g. Hyderabad, India"
                                        maxLength={80}
                                    />
                                    {formErrors.location && <span className="upp-field-err">{formErrors.location}</span>}
                                </div>
                                <div className="upp-field full-width">
                                    <label>LinkedIn URL</label>
                                    <input
                                        type="url"
                                        value={editForm.linkedinUrl}
                                        onChange={(e) => setEditForm(p => ({ ...p, linkedinUrl: e.target.value }))}
                                        placeholder="https://linkedin.com/in/your-profile"
                                    />
                                    {formErrors.linkedinUrl && <span className="upp-field-err">{formErrors.linkedinUrl}</span>}
                                </div>
                                <div className="upp-field full-width">
                                    <label>About / Bio ({editForm.bio.trim().length}/500)</label>
                                    <textarea
                                        rows={3}
                                        value={editForm.bio}
                                        onChange={(e) => setEditForm(p => ({ ...p, bio: e.target.value }))}
                                        placeholder="Share your background, skills, or career goals..."
                                        maxLength={500}
                                    />
                                    {formErrors.bio && <span className="upp-field-err">{formErrors.bio}</span>}
                                </div>
                            </div>
                        </form>
                    )}
                </div>
            )}

            {activeTab === 'bookings' && (
                <div className="upp-panel">
                    <div className="upp-panel-header">
                        <h2>Booked 1:1 Mentorships</h2>
                        <button
                            type="button"
                            className="upp-btn-save"
                            onClick={() => onNavigateTab?.('pro-connect')}
                        >
                            Explore Mentors →
                        </button>
                    </div>

                    {loading ? (
                        <div className="upp-empty">Loading your mentorship bookings...</div>
                    ) : bookings.length === 0 ? (
                        <div className="upp-empty">
                            You haven&apos;t booked any 1:1 mentorships yet. Head over to ProConnect to book a session!
                        </div>
                    ) : (
                        <div className="upp-bookings-grid">
                            {bookings.map((b) => {
                                const statusLower = (b.status || 'PENDING').toLowerCase();
                                const amountText = b.price && b.price > 0 ? `₹${Math.round(b.price)}` : 'Free';
                                return (
                                    <div key={b.id || b.bookingReference} className="upp-booking-card">
                                        <div className="upp-booking-top">
                                            <div>
                                                <div className="upp-booking-title">{b.serviceType || '1:1 Mentorship'}</div>
                                                <div className="upp-booking-mentor">with {b.mentorName || 'Mentor'}</div>
                                            </div>
                                            <span className={`upp-status-badge ${statusLower}`}>
                                                {b.status || 'PENDING'}
                                            </span>
                                        </div>
                                        <div className="upp-booking-meta">
                                            <span>📆 {b.bookingDate}</span>
                                            <span>⏰ {b.bookingTime}</span>
                                            <span>⏱ {b.durationMinutes || 30} mins</span>
                                            <span>💳 {amountText}</span>
                                        </div>
                                        {b.bookingReference && (
                                            <div className="upp-booking-ref">Ref: {b.bookingReference}</div>
                                        )}
                                        {b.customRequest && (
                                            <div className="upp-booking-notes">Notes: {b.customRequest}</div>
                                        )}
                                        {b.meetLink && (
                                            <a
                                                href={b.meetLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="upp-meet-link"
                                            >
                                                🔗 Join Meeting Link
                                            </a>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'practice' && (
                <div className="upp-panel">
                    <div className="upp-panel-header">
                        <h2>PracticeHub Daily Progress</h2>
                        <button
                            type="button"
                            className="upp-btn-save"
                            onClick={() => onNavigateTab?.('practice-hub')}
                        >
                            Go to PracticeHub →
                        </button>
                    </div>
                    <div className="upp-grid" style={{ marginBottom: '1.25rem' }}>
                        <div className="upp-info-card">
                            <div className="upp-info-label">Today&apos;s XP</div>
                            <div className="upp-info-val" style={{ color: '#0284c7' }}>⚡ {profile.dailyXp ?? 0} XP</div>
                        </div>
                        <div className="upp-info-card">
                            <div className="upp-info-label">Total XP Earned</div>
                            <div className="upp-info-val">🏆 {profile.xp ?? 0} XP</div>
                        </div>
                        <div className="upp-info-card">
                            <div className="upp-info-label">Current Daily Streak</div>
                            <div className="upp-info-val">🔥 {profile.streakDays ?? 0} Days</div>
                        </div>
                        <div className="upp-info-card">
                            <div className="upp-info-label">Games Completed Today</div>
                            <div className="upp-info-val">🎮 {playedGames.length}</div>
                        </div>
                    </div>

                    {playedGames.length === 0 ? (
                        <div className="upp-empty">
                            You haven&apos;t completed any PracticeHub games today. Play a game to earn XP and build your streak!
                        </div>
                    ) : (
                        <div className="upp-bookings-grid">
                            {playedGames.map(([gameKey, record]) => (
                                <div key={gameKey} className="upp-booking-card">
                                    <div className="upp-booking-top">
                                        <div className="upp-booking-title" style={{ textTransform: 'capitalize' }}>
                                            {gameKey.replace(/-/g, ' ')}
                                        </div>
                                        <span className="upp-status-badge confirmed">+{record?.score ?? 0} XP</span>
                                    </div>
                                    <div className="upp-booking-meta">
                                        <span>✅ Played Today</span>
                                        <span>🔓 Unlocks after 1:00 AM</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'sessions' && (
                <div className="upp-panel">
                    <div className="upp-panel-header">
                        <h2>Sessions Attended</h2>
                        <button
                            type="button"
                            className="upp-btn-save"
                            onClick={() => onNavigateTab?.('interview-prep')}
                        >
                            Explore PrepZo Sessions →
                        </button>
                    </div>

                    {loading ? (
                        <div className="upp-empty">Loading attended sessions...</div>
                    ) : attendedSessions.length === 0 ? (
                        <div className="upp-empty">
                            You haven&apos;t joined any free PrepZo sessions yet. Click &quot;Join Session Now&quot; on any session to record it here!
                        </div>
                    ) : (
                        <div className="upp-bookings-grid">
                            {attendedSessions.map((s) => {
                                const joinedText = s.joinedAt
                                    ? new Date(s.joinedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                                    : '—';
                                return (
                                    <div key={s.sessionId || s.id} className="upp-booking-card">
                                        <div className="upp-booking-top">
                                            <div>
                                                <div className="upp-booking-title">{s.title || 'Free Mentorship Session'}</div>
                                                {s.schedule && <div className="upp-booking-mentor">⏰ {s.schedule}</div>}
                                            </div>
                                            <span className="upp-status-badge confirmed">Joined</span>
                                        </div>
                                        <div className="upp-booking-meta">
                                            {s.sessionDate && <span>📆 Session: {s.sessionDate}</span>}
                                            <span>✅ Joined: {joinedText}</span>
                                        </div>
                                        {s.link && (
                                            <a
                                                href={s.link}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="upp-meet-link"
                                            >
                                                🔗 Open Session Link
                                            </a>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'jobs' && (
                <div className="upp-panel">
                    <div className="upp-panel-header">
                        <h2>Jobs Applied</h2>
                        <button
                            type="button"
                            className="upp-btn-save"
                            onClick={() => onNavigateTab?.('jobs')}
                        >
                            Explore Jobs →
                        </button>
                    </div>

                    {loading ? (
                        <div className="upp-empty">Loading applied jobs...</div>
                    ) : appliedJobs.length === 0 ? (
                        <div className="upp-empty">
                            You haven&apos;t applied to any jobs yet. Click &quot;Apply Now&quot; on any job listing to track it here!
                        </div>
                    ) : (
                        <div className="upp-bookings-grid">
                            {appliedJobs.map((j) => {
                                const appliedText = j.appliedAt
                                    ? new Date(j.appliedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                                    : '—';
                                return (
                                    <div key={j.jobId || j.id} className="upp-booking-card">
                                        <div className="upp-booking-top">
                                            <div>
                                                <div className="upp-booking-title">{j.title || 'Job Opportunity'}</div>
                                                {j.company && <div className="upp-booking-mentor">🏢 {j.company}</div>}
                                            </div>
                                            <span className="upp-status-badge confirmed">Applied</span>
                                        </div>
                                        <div className="upp-booking-meta">
                                            {j.location && <span>📍 {j.location}</span>}
                                            <span>✅ Applied: {appliedText}</span>
                                        </div>
                                        {j.applyLink && (
                                            <a
                                                href={j.applyLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="upp-meet-link"
                                            >
                                                🔗 View Application Link
                                            </a>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default UserProfilePage;
