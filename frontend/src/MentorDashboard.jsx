import React, { useState, useEffect } from 'react';
import './MentorDashboard.css';
import './ProDetail.css';
import BookingModal from './BookingModal';
import { API_BASE_URL } from './config';

const formatTopicsOrSkills = (text) => {
    if (!text) return '';
    const items = text.split(',').map(item => item.trim()).filter(Boolean);
    if (items.length <= 4) {
        return items.join(', ');
    } else {
        return items.slice(0, 4).join(', ') + `, +${items.length - 4}`;
    }
};

const normalizeMentorProfile = (data) => {
    if (!data) return null;
    let parsedServices;
    try {
        parsedServices = (data.services && data.services !== '[]' && data.services !== 'null')
            ? (typeof data.services === 'string' ? JSON.parse(data.services) : data.services)
            : [
                { keywords: '1:1 Mentorship, Career Guidance, Mock Interview', title: '1:1 Mentorship', price: 'Free', tag: '✨ Popular' },
                { keywords: 'Resume Review, ATS Optimization, Profile Evaluation', title: 'Resume Review', price: 'Free', tag: '⭐ Best Seller' }
              ];
    } catch {
        parsedServices = [
            { keywords: '1:1 Mentorship, Career Guidance, Mock Interview', title: '1:1 Mentorship', price: 'Free', tag: '✨ Popular' },
            { keywords: 'Resume Review, ATS Optimization, Profile Evaluation', title: 'Resume Review', price: 'Free', tag: '⭐ Best Seller' }
        ];
    }
    const expNum = parseInt(data.experience, 10);
    const expSuffix = data.experience
        ? ` (${isNaN(expNum) ? data.experience : `${expNum} ${expNum === 1 ? 'Year' : 'Years'}`})`
        : '';
    const fallbackWorkExp = (data.role && data.company)
        ? `${data.role} at ${data.company}${expSuffix}`
        : (data.role || data.company || '');
    return {
        ...data,
        topics: data.topics || '',
        education: data.education || '',
        workExperience: data.workExperience || fallbackWorkExp,
        isAvailable: data.isAvailable === true,
        services: parsedServices
    };
};

const getCachedMentorProfile = (mentorAuth) => {
    const targetId = mentorAuth?.id || localStorage.getItem('mentorId');
    try {
        const raw = localStorage.getItem('mentorProfileCache');
        if (raw) {
            const cached = JSON.parse(raw);
            if (cached && (!targetId || cached.id === targetId)) {
                return normalizeMentorProfile(cached);
            }
        }
    } catch {
        // ignore cache parse errors
    }
    if (mentorAuth?.id && mentorAuth?.name) {
        return normalizeMentorProfile(mentorAuth);
    }
    return null;
};

function MentorDashboard({ mentorAuth, onLogout }) {
    const formatDateTime = (dateVal) => {
        if (!dateVal) return '—';
        let str = dateVal;
        if (typeof str === 'string' && !str.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(str)) {
            str = str + 'Z';
        }
        try {
            return new Date(str).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });
        } catch (e) {
            return dateVal;
        }
    };

    const [profile, setProfile] = useState(() => getCachedMentorProfile(mentorAuth));
    const [loading, setLoading] = useState(() => !getCachedMentorProfile(mentorAuth));
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [initialProfile, setInitialProfile] = useState(null);
    const [hasChanges, setHasChanges] = useState(false);
    const [bookings, setBookings] = useState([]);
    // Restore stable dashboard logic - removing broken persistence

    const [showBookings, setShowBookings] = useState(() => localStorage.getItem('mentorActiveView') === 'bookings');
    const [bookingTab, setBookingTab] = useState(() => localStorage.getItem('mentorBookingTab') || 'Pending'); // 'Pending', 'Approved', 'Scheduled', 'History'
    const [sortBy, setSortBy] = useState('Newest'); // 'Newest', 'Oldest', 'A-Z'
    const [meetLinks, setMeetLinks] = useState({}); // { bookingId: 'url' }
    const [showAnalytics, setShowAnalytics] = useState(() => localStorage.getItem('mentorActiveView') === 'analytics');
    const [dailyViews, setDailyViews] = useState({});
    const [viewFilter, setViewFilter] = useState('today'); 
    const [selectedDate, setSelectedDate] = useState('');
    const [recordSearchDate, setRecordSearchDate] = useState('');
    const [serviceSearchQuery, setServiceSearchQuery] = useState('');
    const [serviceSortOrder, setServiceSortOrder] = useState('newest'); // 'a-z', 'z-a', 'newest', 'oldest'
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isSortOpen, setIsSortOpen] = useState(false);
    const [isAnalyticsFilterOpen, setIsAnalyticsFilterOpen] = useState(false);
    const [editModal, setEditModal] = useState({ isOpen: false, field: '', label: '', value: '', value2: '', type: 'text' });
    const [isEditingProfile, setIsEditingProfile] = useState(() => localStorage.getItem('mentorActiveView') === 'edit-profile');
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [activeServiceTab, setActiveServiceTab] = useState('All');

    // Inline Reset Password via Email OTP
    const [pwStep, setPwStep] = useState('idle'); // 'idle' | 'otp' | 'new-pw'
    const [pwOtp, setPwOtp] = useState('');
    const [pwResetToken, setPwResetToken] = useState('');
    const [pwNew, setPwNew] = useState('');
    const [pwConfirm, setPwConfirm] = useState('');
    const [pwShow, setPwShow] = useState(false);
    const [pwCooldown, setPwCooldown] = useState(0);
    const [pwLoading, setPwLoading] = useState(false);
    const [pwMsg, setPwMsg] = useState('');
    const [pwErr, setPwErr] = useState('');

    useEffect(() => {
        if (pwCooldown <= 0) return;
        const timer = setInterval(() => {
            setPwCooldown(prev => (prev > 1 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [pwCooldown]);

    const resetPwFlow = () => {
        setPwStep('idle');
        setPwOtp('');
        setPwResetToken('');
        setPwNew('');
        setPwConfirm('');
        setPwErr('');
        setPwMsg('');
    };

    const handleSendMentorResetOtp = async () => {
        const targetEmail = (profile?.email || '').trim().toLowerCase();
        if (!targetEmail) {
            setPwErr('Please add your email address in Social Links first.');
            return;
        }
        setPwLoading(true);
        setPwErr('');
        setPwMsg('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: targetEmail })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setPwCooldown(data.cooldownSeconds || 45);
                setPwOtp('');
                setPwResetToken('');
                setPwMsg(`6-digit OTP sent to ${targetEmail}`);
                setPwStep('otp');
            } else {
                if (data.retryAfterSeconds) setPwCooldown(data.retryAfterSeconds);
                setPwErr(data.error || 'Failed to send reset OTP.');
            }
        } catch {
            setPwErr('Network error while sending OTP.');
        } finally {
            setPwLoading(false);
        }
    };

    const handleVerifyMentorResetOtp = async () => {
        const targetEmail = (profile?.email || '').trim().toLowerCase();
        if (pwOtp.length !== 6) {
            setPwErr('Please enter the 6-digit OTP.');
            return;
        }
        setPwLoading(true);
        setPwErr('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/verify-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: targetEmail, code: pwOtp })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.resetToken) {
                setPwResetToken(data.resetToken);
                setPwMsg('OTP verified. Enter your new password.');
                setPwStep('new-pw');
            } else {
                setPwErr(data.error || 'Invalid or expired OTP.');
            }
        } catch {
            setPwErr('Network error while verifying OTP.');
        } finally {
            setPwLoading(false);
        }
    };

    const handleCompleteMentorResetPw = async () => {
        const targetEmail = (profile?.email || '').trim().toLowerCase();
        const strong =
            pwNew.length >= 8 &&
            pwNew.length <= 64 &&
            /[A-Z]/.test(pwNew) &&
            /[a-z]/.test(pwNew) &&
            /\d/.test(pwNew) &&
            /[^A-Za-z0-9\s]/.test(pwNew) &&
            !/\s/.test(pwNew);
        if (!strong) {
            setPwErr('Password must be 8+ chars with uppercase, lowercase, number, special char, and no spaces.');
            return;
        }
        if (pwNew !== pwConfirm) {
            setPwErr('Passwords do not match.');
            return;
        }
        setPwLoading(true);
        setPwErr('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: targetEmail, resetToken: pwResetToken, password: pwNew })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                resetPwFlow();
                setMessage(data.message || 'Password updated successfully!');
                setTimeout(() => setMessage(''), 4000);
            } else {
                setPwErr(data.error || 'Failed to reset password.');
            }
        } catch {
            setPwErr('Network error while resetting password.');
        } finally {
            setPwLoading(false);
        }
    };
    const [serviceSearch, setServiceSearch] = useState('');
    const [serviceSort, setServiceSort] = useState('A-Z'); // 'A-Z', 'Z-A', 'Newest', 'Oldest'
    const [mainTab, setMainTab] = useState('About');
    const [expandedSections, setExpandedSections] = useState({
        about: true,
        topics: false,
        education: false,
        work: false
    });
    const [bookingData, setBookingData] = useState(null); // {pro, service}
    const [showServicesPopup, setShowServicesPopup] = useState(false);
    const [showEditServicesPopup, setShowEditServicesPopup] = useState(false);
    const [newTopicInput, setNewTopicInput] = useState('');
    
    // Custom UI States
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
    const [confirmDialog, setConfirmDialog] = useState({ 
        isOpen: false, title: '', message: '', onConfirm: null, onCancel: null, onClose: null, confirmText: '', cancelText: '', type: 'danger' 
    });

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 4000);
    };

    const closeDialog = () => setConfirmDialog(prev => ({ ...prev, isOpen: false }));

    useEffect(() => {
        if (showBookings) {
            localStorage.setItem('mentorActiveView', 'bookings');
        } else if (showAnalytics) {
            localStorage.setItem('mentorActiveView', 'analytics');
        } else if (isEditingProfile) {
            localStorage.setItem('mentorActiveView', 'edit-profile');
        } else {
            localStorage.setItem('mentorActiveView', 'profile');
        }
    }, [showBookings, showAnalytics, isEditingProfile]);

    useEffect(() => {
        localStorage.setItem('mentorBookingTab', bookingTab);
    }, [bookingTab]);

    useEffect(() => {
        const initialId = mentorAuth?.id || localStorage.getItem('mentorId');
        fetchProfile();
        if (initialId) {
            fetchBookings(initialId);
        }
    }, []);

    useEffect(() => {
        if (profile?.id && bookings.length === 0) {
            fetchBookings(profile.id);
        }
    }, [profile?.id]);

    useEffect(() => {
        if (profile?.id && showAnalytics) {
            fetch(`${API_BASE_URL}/api/mentors/${profile.id}/analytics/views`)
                .then(res => res.json())
                .then(data => setDailyViews(data))
                .catch(err => console.error("Error fetching views:", err));
        }
    }, [profile?.id, showAnalytics]);
    

    useEffect(() => {
        if (profile && initialProfile) {
            // Compare relevant fields for changes
            const profileStr = JSON.stringify({ ...profile, services: JSON.stringify(profile.services) });
            const initialStr = JSON.stringify({ ...initialProfile, services: JSON.stringify(initialProfile.services) });
            setHasChanges(profileStr !== initialStr);
        }
    }, [profile, initialProfile]);

    const fetchBookings = async (overrideMentorId) => {
        const targetId = overrideMentorId || profile?.id || mentorAuth?.id || localStorage.getItem('mentorId');
        if (!targetId) return;
        try {
            const token = mentorAuth?.token || localStorage.getItem('mentorToken');
            const res = await fetch(`${API_BASE_URL}/api/bookings/mentor/${targetId}`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            });
            if (res.ok) {
                const data = await res.json();
                setBookings(data);
            }
        } catch (e) {
            console.error("Error fetching bookings:", e);
        }
    };

    const getFilteredViews = (overrideDate) => {
        const activeDate = overrideDate || selectedDate;
        const sortedDates = Object.keys(dailyViews).sort((a,b) => new Date(b) - new Date(a));
        const now = new Date();
        
        return sortedDates.filter(date => {
            if (activeDate) {
                const target = new Date(activeDate);
                const current = new Date(date);
                return target.getFullYear() === current.getFullYear() && 
                       target.getMonth() === current.getMonth() && 
                       target.getDate() === current.getDate();
            }

            const d = new Date(date);
            const diffMs = now - d.getTime();
            const diffHours = diffMs / (1000 * 60 * 60);
            const diffDays = diffHours / 24;
            
            if (viewFilter === 'hourly') return diffHours <= 1;
            if (viewFilter === '6hours') return diffHours <= 6;
            if (viewFilter === '12hours') return diffHours <= 12;
            if (viewFilter === 'today') return d.toDateString() === now.toDateString();
            if (viewFilter === '7days') return diffDays <= 7;
            if (viewFilter === '30days') return diffDays <= 30;
            return true;
        });
    };

    const getFilteredBookings = (overrideDate) => {
        const activeDate = overrideDate || selectedDate;
        if (!activeDate) {
            if (viewFilter === 'all') return bookings;
            const now = new Date();
            return bookings.filter(b => {
                const bDatePart = b.bookingDate ? b.bookingDate.split('T')[0] : '';
                const d = new Date(bDatePart || b.createdAt);
                
                const diffMs = now - d.getTime();
                const diffHours = diffMs / (1000 * 60 * 60);
                const diffDays = diffHours / 24;
                
                if (viewFilter === 'hourly') return diffHours <= 1;
                if (viewFilter === '6hours') return diffHours <= 6;
                if (viewFilter === '12hours') return diffHours <= 12;
                if (viewFilter === 'today') return d.toDateString() === now.toDateString();
                if (viewFilter === '7days') return diffDays <= 7;
                if (viewFilter === '30days') return diffDays <= 30;
                return true;
            });
        }
        const target = new Date(activeDate).toDateString();
        return bookings.filter(b => {
            const bDatePart = b.bookingDate ? b.bookingDate.split('T')[0] : '';
            if (!bDatePart) return false;
            const d = new Date(bDatePart);
            return d.toDateString() === target;
        });
    };

    const getTotalViews = () => {
        const filteredDates = getFilteredViews();
        return filteredDates.reduce((acc, date) => acc + (dailyViews[date] || 0), 0);
    };

    const updateBookingStatus = async (id, status) => {
        const previousBookings = bookings;
        const link = meetLinks[id] || '';
        // Optimistic update for instant UI feedback
        setBookings(prev => prev.map(b => (
            b.id === id
                ? { ...b, status, meetLink: link ? link.trim() : b.meetLink }
                : b
        )));
        try {
            const token = mentorAuth?.token || localStorage.getItem('mentorToken');
            const res = await fetch(`${API_BASE_URL}/api/bookings/${id}/status?status=${status}&meetLink=${encodeURIComponent(link)}`, {
                method: 'PUT',
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            });
            if (res.ok) {
                const updated = await res.json().catch(() => null);
                if (updated && updated.id) {
                    setBookings(prev => prev.map(b => (b.id === id ? updated : b)));
                } else {
                    fetchBookings();
                }
            } else {
                setBookings(previousBookings);
                showToast('Could not update booking status.', 'error');
            }
        } catch (e) {
            setBookings(previousBookings);
            console.error("Error updating status:", e);
            showToast('Network error updating booking status.', 'error');
        }
    };

    const deleteBooking = async (id) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Delete Request',
            message: 'Are you sure you want to reject and delete this request? This action cannot be undone.',
            confirmText: 'Yes, Delete',
            cancelText: 'Keep Request',
            type: 'danger',
            onConfirm: async () => {
                try {
                    const token = mentorAuth?.token || localStorage.getItem('mentorToken');
                    const res = await fetch(`${API_BASE_URL}/api/bookings/${id}`, {
                        method: 'DELETE',
                        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
                    });
                    if (res.ok) {
                        fetchBookings();
                        showToast('Request deleted successfully');
                    }
                } catch (e) {
                    showToast('Error deleting request', 'error');
                }
                closeDialog();
            },
            onCancel: closeDialog,
            onClose: closeDialog
        });
    };

    const isSessionReadyToComplete = (bookingDate, bookingTime) => {
        try {
            if (!bookingDate || !bookingTime || bookingTime === 'Custom Time') return true; // allow manual if unparseable
            
            const [time, ampm] = bookingTime.split(' ');
            let [hrs, mins] = time.split(':').map(Number);
            if (ampm === 'PM' && hrs !== 12) hrs += 12;
            if (ampm === 'AM' && hrs === 12) hrs = 0;

            const sessionDate = new Date(`${bookingDate}T${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:00`);
            const now = new Date();
            
            // Enabled 25 mins after session start
            const enableTime = new Date(sessionDate.getTime() + 25 * 60 * 1000);
            return now >= enableTime;
        } catch (e) {
            return true; 
        }
    };

    const canRevoke = (bookingDate, bookingTime) => {
        try {
            if (!bookingDate || !bookingTime || bookingTime === 'Custom Time') return false;
            
            const [time, ampm] = bookingTime.split(' ');
            let [hrs, mins] = time.split(':').map(Number);
            if (ampm === 'PM' && hrs !== 12) hrs += 12;
            if (ampm === 'AM' && hrs === 12) hrs = 0;

            const sessionDate = new Date(`${bookingDate}T${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:00`);
            const now = new Date();
            
            // Can revoke if current time is at least 20 mins before session start
            const revokeDeadline = new Date(sessionDate.getTime() - 20 * 60 * 1000);
            return now < revokeDeadline;
        } catch (e) {
            return false;
        }
    };

    const sortBookings = (list) => {
        return [...list].sort((a, b) => {
            if (sortBy === 'A-Z') return a.guestName.localeCompare(b.guestName);
            if (sortBy === 'Newest') return new Date(b.createdAt) - new Date(a.createdAt);
            if (sortBy === 'Oldest') return new Date(a.createdAt) - new Date(b.createdAt);
            return 0;
        });
    };

    const handleSaveProfile = async () => {
        setSaving(true);
        setMessage('');
        try {
            const payload = {
                ...profile,
                services: JSON.stringify(profile.services || [])
            };
            const res = await fetch(`${API_BASE_URL}/api/mentors/me`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${mentorAuth.token}`
                },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                showToast('Success! Your profile has been updated.', 'success');
                setInitialProfile(JSON.parse(JSON.stringify(profile)));
                setHasChanges(false);
                setIsEditingProfile(false);
            } else {
                showToast('Error updating profile. Please try again.', 'error');
            }
        } catch (e) {
            showToast('Network error updating profile.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const fetchProfile = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/me`, {
                headers: { 'Authorization': `Bearer ${mentorAuth.token}` }
            });
            if (res.ok) {
                const data = await res.json();
                const profileData = normalizeMentorProfile(data);
                setProfile(profileData);
                setInitialProfile(JSON.parse(JSON.stringify(profileData)));
                try {
                    localStorage.setItem('mentorProfileCache', JSON.stringify(data));
                    if (data.id) localStorage.setItem('mentorId', data.id);
                } catch {
                    // ignore storage quota errors
                }
            } else {
                setMessage('Error loading profile. Session might have expired.');
            }
        } catch (e) {
            setMessage('Network error loading profile.');
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setProfile(prev => ({ ...prev, [name]: value }));
    };

    const handleImageUpload = (e, field) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) { // 2MB limit
                setMessage('Image size must be less than 2MB');
                return;
            }
            const reader = new FileReader();
            reader.onloadend = () => {
                setProfile(prev => ({ ...prev, [field]: reader.result }));
            };
            reader.readAsDataURL(file);
        }
    };

    const [confirmModal, setConfirmModal] = useState({ isOpen: false, onConfirm: null, message: '', title: '' });
    const [serviceModal, setServiceModal] = useState({ 
        isOpen: false, 
        isNew: false, 
        service: { title: '', price: '', keywords: '', tag: '' }, 
        index: -1 
    });

    const showConfirm = (title, message, onConfirm) => {
        setConfirmModal({
            isOpen: true,
            title,
            message,
            onConfirm: () => {
                onConfirm();
                setConfirmModal({ ...confirmModal, isOpen: false });
            }
        });
    };

    const openAddService = () => {
        setServiceModal({
            isOpen: true,
            isNew: true,
            service: { keywords: '', title: '', price: '0', tag: '' },
            index: -1
        });
    };

    const openEditService = (service, index) => {
        setServiceModal({
            isOpen: true,
            isNew: false,
            service: { ...service },
            index: index
        });
    };

    const handleServiceModalSave = () => {
        if (!serviceModal.service.title) {
            alert('Please enter a service title');
            return;
        }
        
        setProfile(prev => {
            const newServices = [...(prev.services || [])];
            if (serviceModal.isNew) {
                newServices.push(serviceModal.service);
            } else {
                newServices[serviceModal.index] = serviceModal.service;
            }
            return { ...prev, services: newServices };
        });
        setServiceModal({ 
            isOpen: false, 
            isNew: false, 
            service: { title: '', price: '', keywords: '', tag: '' }, 
            index: -1 
        });
    };

    const removeService = (index) => {
        showConfirm(
            '🗑️ Remove Service?',
            'Are you sure you want to remove this service from your profile? This action cannot be undone.',
            () => {
                setProfile(prev => ({
                    ...prev,
                    services: prev.services.filter((_, i) => i !== index)
                }));
            }
        );
    };



    const toggleAccordion = (section) => {
        setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    const openEdit = (field, label, type = 'text') => {
        setEditModal({ 
            isOpen: true, 
            field, 
            label, 
            value: field === 'socials' ? (profile.email || '') : (profile[field] || ''), 
            value2: field === 'socials' ? (profile.linkedin || '') : '',
            type 
        });
    };

    const closeEdit = () => {
        setEditModal({ isOpen: false, field: '', label: '', value: '', value2: '', type: 'text' });
    };

    const confirmEdit = () => {
        if (editModal.field === 'socials') {
            setProfile(prev => ({ ...prev, email: editModal.value, linkedin: editModal.value2 }));
        } else {
            let val = editModal.value;
            if (editModal.type === 'checkbox') val = editModal.value === 'true' || editModal.value === true;
            setProfile(prev => ({ ...prev, [editModal.field]: val }));
        }
        closeEdit();
    };

    if (loading) return (
        <div className="mentor-dashboard-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '70vh' }}>
            <div style={{ textAlign: 'center', padding: '2rem', background: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,0.06)' }}>
                <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>⏳</div>
                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1.05rem' }}>Opening Mentor Portal...</div>
                <div style={{ color: '#64748b', fontSize: '0.88rem', marginTop: '0.25rem' }}>Syncing your profile and session requests</div>
            </div>
        </div>
    );
    if (!profile) return <div className="mentor-dashboard-container error-message">{message}</div>;

    const initials = profile.name ? profile.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) : '??';
    
    // Fallbacks for preview UI
    const headerBgColor = profile.headerBg || '#fbcfe8';
    const avatarBgColor = profile.avatarBg || '#0ea5e9';

    const todayPending = bookings.filter(b => {
        if (b.status !== 'PENDING') return false;
        const createdDate = new Date(b.createdAt).toDateString();
        const todayDate = new Date().toDateString();
        return createdDate === todayDate;
    }).length;

    const renderPreviewServicesContent = (isPopup = false) => (
        <div style={{
            background: 'rgba(248, 250, 252, 0.5)', 
            backdropFilter: 'blur(8px)', 
            padding: isPopup ? '0.9rem' : '1.25rem', 
            borderRadius: '16px', 
            border: '1px solid rgba(226, 232, 240, 0.8)', 
            boxShadow: '0 4px 15px rgba(0,0,0,0.03)'
        }}>
            <div className="services-manage-header">
                <div className="service-tabs-pc-only" style={{ display: 'flex', gap: '8px' }}>
                    {['All'].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveServiceTab(tab)}
                            style={{
                                padding: '0.4rem 1rem',
                                borderRadius: '8px',
                                fontSize: '0.85rem',
                                fontWeight: '600',
                                border: '1px solid',
                                borderColor: activeServiceTab === tab ? '#4f46e5' : '#e2e8f0',
                                background: activeServiceTab === tab ? '#eef2ff' : 'white',
                                color: activeServiceTab === tab ? '#4f46e5' : '#64748b',
                                cursor: 'pointer',
                                transition: '0.2s',
                                whiteSpace: 'nowrap'
                            }}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
                <div className="services-search-container">
                    <div className="service-search-field-wrap">
                        <span className="search-icon">🔍</span>
                        <input 
                            type="text" 
                            placeholder="Search services..." 
                            value={serviceSearch}
                            onChange={(e) => setServiceSearch(e.target.value)}
                        />
                    </div>
                    {serviceSearch.trim() && (
                        <div className="search-suggestions-popup">
                            {(profile.services || [])
                                .filter(s => 
                                    (s.title?.toLowerCase().includes(serviceSearch.toLowerCase()) || 
                                     s.keywords?.toLowerCase().includes(serviceSearch.toLowerCase())) &&
                                    s.title?.toLowerCase() !== serviceSearch.toLowerCase()
                                )
                                .slice(0, 3)
                                .map((s, i) => (
                                    <div 
                                        key={i}
                                        onClick={() => setServiceSearch(s.title)}
                                        className="suggestion-item"
                                    >
                                        {s.title}
                                    </div>
                                ))
                            }
                        </div>
                    )}
                </div>

                <div className="services-sort-container">
                    <select 
                        value={serviceSort}
                        onChange={(e) => setServiceSort(e.target.value)}
                    >
                        <option value="A-Z">A-Z</option>
                        <option value="Z-A">Z-A</option>
                    </select>
                    <span className="sort-arrow">▼</span>
                </div>
            </div>

            <div className="pd-services-scroll" style={{ maxHeight: isPopup ? '74vh' : '310px', overflowY: 'auto', overflowX: 'hidden', padding: '10px 15px 10px 10px' }}>
                {(profile.services || [])
                    .filter(s => {
                        const matchesSearch = !serviceSearch.trim() || 
                            (s.title || '').toLowerCase().includes(serviceSearch.toLowerCase()) || 
                            (s.keywords || '').toLowerCase().includes(serviceSearch.toLowerCase());
                        return matchesSearch;
                    })
                    .sort((a, b) => {
                        if (serviceSort === 'A-Z') return (a.title || '').localeCompare(b.title || '');
                        if (serviceSort === 'Z-A') return (b.title || '').localeCompare(a.title || '');
                        return 0;
                    })
                    .map((service, index) => (
                        <div className="preview-service-card" key={index} style={{ 
                            position: 'relative', 
                            marginBottom: '1rem',
                            background: 'rgba(255, 255, 255, 0.9)',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 8px 20px -5px rgba(0,0,0,0.05)',
                            padding: '1.25rem',
                            borderRadius: '12px',
                            cursor: 'default'
                        }}>
                            {service.tag && <div className="preview-service-tag" style={{
                                background: service.tag.toLowerCase().includes('feedback') ? 'linear-gradient(135deg, #e0e7ff, #c7d2fe)' : 'linear-gradient(135deg, #fef9c3, #fde68a)',
                                color: service.tag.toLowerCase().includes('feedback') ? '#4338ca' : '#854d0e',
                                borderRadius: '8px',
                                letterSpacing: '0.02em',
                                position: 'relative',
                                zIndex: 2
                            }}>{service.tag}</div>}

                            <div className="preview-service-title" style={{fontSize: '1rem', color: '#1e1b4b', position: 'relative', zIndex: 2}}>{service.title || "Untitled Service"}</div>
                            
                            {service.keywords && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px', position: 'relative', zIndex: 2 }}>
                                    {service.keywords.split(',').map((k, i) => (
                                        <span key={i} style={{ fontSize: '0.7rem', color: '#64748b', background: '#f1f5f9', padding: '2px 8px', borderRadius: '4px' }}>
                                            #{k.trim()}
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div className="preview-service-footer" style={{marginTop: '1rem', borderTop: '1px solid rgba(226, 232, 240, 0.6)', paddingWeight: '5px', position: 'relative', zIndex: 2}}>
                                <div className="preview-service-price" style={{
                                    fontSize: '1.2rem',
                                    background: 'linear-gradient(135deg, #0f172a, #334155)',
                                    WebkitBackgroundClip: 'text',
                                    WebkitTextFillColor: 'transparent',
                                    letterSpacing: '-0.02em'
                                }}>{service.price === 'Free' ? 'Free' : (service.price && !service.price.toString().startsWith('₹') ? `₹${service.price}` : service.price || '₹0')}</div>
                                
                                <button 
                                    className="preview-book-btn"
                                    onClick={(e) => { e.stopPropagation(); setBookingData({ pro: profile, service: service }); }}
                                    style={{ 
                                        background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                                        padding: '0.6rem 1.4rem',
                                        borderRadius: '10px',
                                        boxShadow: '0 10px 20px -5px rgba(79, 70, 229, 0.4)',
                                        border: 'none',
                                        transition: '0.3s',
                                        fontSize: '0.85rem'
                                    }}
                                >
                                    Book Now
                                </button>
                            </div>
                        </div>
                    ))
                }
                
                {(profile.services || []).length === 0 && (
                    <div style={{
                        textAlign: 'center', 
                        padding: '3rem 1rem', 
                        color: '#94a3b8', 
                        background: 'rgba(255,255,255,0.4)',
                        borderRadius: '16px',
                        border: '1px dashed #e2e8f0'
                    }}>
                        <div style={{fontSize: '2rem', marginBottom: '0.5rem'}}>✨</div>
                        <p style={{fontWeight: '600', fontSize: '0.95rem'}}>No available services from this mentor.</p>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className={`mentor-dashboard-container`} style={{padding: 0}}>
            <header className="header mentor-dashboard-header">
                <div className="header-content">
                    <div className="logo" style={{cursor: 'default'}}>
                        <img src="/logos/logo.png" alt="PlacementBabai" className="logo-img" />
                        <span className="mentor-nav-tagline">Mentor Dashboard</span>
                    </div>

                    <div className="header-badge-inline" onClick={(e) => { 
                        e.preventDefault(); 
                        setShowBookings(true); 
                        setIsEditingProfile(false); 
                        setShowAnalytics(false);
                    }}>
                        🔥 {todayPending} Requests Today
                    </div>

                    <nav className={isMobileMenuOpen ? "nav-open" : ""}>
                        <ul className="nav-links">
                            <li>
                                <a href="#" 
                                   className={(!showBookings && !isEditingProfile && !showAnalytics) ? 'active-nav' : ''} 
                                   onClick={(e) => { 
                                       e.preventDefault(); 
                                       setShowBookings(false); 
                                       setIsEditingProfile(false); 
                                       setShowAnalytics(false);
                                       setIsMobileMenuOpen(false);
                                   }}
                                   style={{ display: 'flex', alignItems: 'center' }}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginRight: '8px' }}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                    Profile
                                </a>
                            </li>
                            <li>
                                <a href="#" className={showBookings ? 'active-nav' : ''} onClick={(e) => { 
                                    e.preventDefault(); 
                                    setShowBookings(true); 
                                    setIsEditingProfile(false); 
                                    setShowAnalytics(false);
                                    setIsMobileMenuOpen(false);
                                }}
                                style={{ display: 'flex', alignItems: 'center' }}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginRight: '8px' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                                    Requests ({bookings.filter(b => b.status === 'PENDING').length})
                                </a>
                            </li>
                            <li>
                                <a href="#" className={showAnalytics ? 'active-nav' : ''} onClick={(e) => { 
                                    e.preventDefault(); 
                                    setShowAnalytics(true); 
                                    setShowBookings(false); 
                                    setIsEditingProfile(false); 
                                    setIsMobileMenuOpen(false);
                                }}
                                style={{ display: 'flex', alignItems: 'center' }}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginRight: '8px' }}><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
                                    Analytics
                                </a>
                            </li>
                            <li className="logout-li">
                                <button className="admin-nav-btn" onClick={() => { localStorage.removeItem('mentorProfileCache'); onLogout(); }} style={{ width: '100%', background: '#ef4444', justifyContent: 'center', display: 'flex', alignItems: 'center' }}>
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginRight: '8px' }}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                                    Logout
                                </button>
                            </li>
                        </ul>
                    </nav>

                    <div 
                        className="requests-notification-icon"
                        onClick={(e) => { 
                            e.preventDefault(); 
                            setShowBookings(true); 
                            setIsEditingProfile(false); 
                            setShowAnalytics(false);
                            setIsMobileMenuOpen(false);
                        }}
                    >
                        <div className="icon-wrapper">
                            <span className="request-bell">🔔</span>
                            {bookings.filter(b => b.status === 'PENDING').length > 0 && (
                                <span className="notification-badge">
                                    {bookings.filter(b => b.status === 'PENDING').length}
                                </span>
                            )}
                        </div>
                    </div>

                    <button 
                        className="mobile-menu-btn" 
                        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    >
                        {isMobileMenuOpen ? '✕' : '☰'}
                    </button>
                </div>
            </header>

            <div className={`mentor-main-content ${isEditingProfile ? 'editing-mode' : ''}`}>
                {(!showBookings && !isEditingProfile && !showAnalytics) && (

                    <div className="mentor-welcome-wrap">
                        <div className="welcome-text-new">
                            <div className="welcome-username-row">
                                <span className="welcome-greeting-text">Welcome back, Mentor</span>{' '}
                                <span className="welcome-user-name">{profile?.username || mentorAuth?.username}</span>{' '}
                                <span>👋</span>
                            </div>
                        </div>
                        <button 
                            className="md-edit-profile-btn"
                            onClick={(e) => { e.preventDefault(); setIsEditingProfile(true); }}
                            style={{
                                background: 'white',
                                color: '#4f46e5',
                                padding: '10px 24px',
                                borderRadius: '12px',
                                border: '1px solid #e2e8f0',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                                transition: '0.2s'
                            }}
                        >
                            ✏️ Edit Profile
                        </button>
                    </div>
                )}
                {isEditingProfile && (() => {
                    const handleExitEditMode = (e) => {
                        e.preventDefault();
                        if (hasChanges) {
                            setConfirmDialog({
                                isOpen: true,
                                title: 'Unsaved Changes',
                                message: "You have unsaved changes. Would you like to save them now?",
                                confirmText: 'Save & Exit',
                                cancelText: 'Discard Changes',
                                type: 'success',
                                onConfirm: () => { handleSaveProfile(); closeDialog(); },
                                onCancel: () => { setProfile(JSON.parse(JSON.stringify(initialProfile))); setIsEditingProfile(false); closeDialog(); },
                                onClose: closeDialog
                            });
                            return;
                        }
                        setIsEditingProfile(false);
                    };
                    return (
                    <div className="mentor-edit-actions-bar">
                        <div className="mentor-edit-actions-left">
                            <button 
                                onClick={handleExitEditMode}
                                className="mentor-action-btn back-btn"
                                title="Go Back"
                            >
                                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="19" y1="12" x2="5" y2="12" />
                                    <polyline points="12 19 5 12 12 5" />
                                </svg>
                            </button>
                            <div className="edit-mode-badge" style={{ background: '#fff1f2', border: '1px solid #fecdd3', color: '#be123c' }}>
                                <span className="m-icon">✏️</span> <span className="m-text" style={{ fontSize: '0.7rem' }}>EDIT MODE</span>
                            </div>
                        </div>
                        
                        <div className="mentor-edit-actions-right" style={{ marginLeft: '10px' }}>
                            <button 
                                onClick={(e) => { e.preventDefault(); setShowPreviewModal(true); }}
                                className="mentor-action-btn preview-btn"
                                title="View Preview"
                            >
                                <span className="m-icon">👁️</span> <span className="m-text">Preview</span>
                            </button>
                            
                            <button 
                                className={`mentor-action-btn save-btn ${hasChanges ? 'has-changes' : ''}`}
                                disabled={saving}
                                onClick={(e) => { e.preventDefault(); handleSaveProfile(); }}
                                style={{
                                    flex: '0 0 auto',
                                    padding: '8px 16px',
                                    background: hasChanges ? '#16a34a' : '#22c55e',
                                    color: '#ffffff',
                                    border: 'none',
                                    cursor: saving ? 'not-allowed' : 'pointer',
                                    opacity: saving ? 0.75 : 1
                                }}
                            >
                                <span className="m-icon" style={{ fontSize: '1.05rem' }}>{saving ? '⏳' : '💾'}</span>
                                <span className="m-text">{saving ? 'Saving...' : 'Save'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleExitEditMode}
                                className="mentor-action-btn close-edit-btn"
                                title="Close Edit Mode"
                                style={{
                                    background: '#ef4444',
                                    color: '#ffffff',
                                    border: 'none',
                                    padding: '8px 16px'
                                }}
                            >
                                <span className="m-icon">✕</span> <span className="m-text">Close</span>
                            </button>
                        </div>
                    </div>
                    );
                })()}
                
                {/* Custom Dialogue Modal */}
                {confirmDialog.isOpen && (
                    <div className="mentor-dialog-overlay" onClick={confirmDialog.onClose}>
                        <div className="mentor-dialog" onClick={e => e.stopPropagation()}>
                            <div className="mentor-dialog-content">
                                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: '1.5rem'}}>
                                    <h3 style={{margin: 0, fontSize: '1.5rem'}}>{confirmDialog.title}</h3>
                                    <button onClick={confirmDialog.onClose} style={{background:'transparent', border:'none', fontSize:'1.5rem', cursor:'pointer', color:'#94a3b8', padding: '5px'}}>&times;</button>
                                </div>
                                <div style={{display:'flex', gap: '1rem', alignItems: 'flex-start'}}>
                                    <div style={{
                                        background: confirmDialog.type === 'danger' ? '#fee2e2' : '#dcfce3',
                                        color: confirmDialog.type === 'danger' ? '#ef4444' : '#10b981',
                                        padding: '12px',
                                        borderRadius: '12px',
                                        fontSize: '1.25rem'
                                    }}>
                                        {confirmDialog.type === 'danger' ? '⚠️' : '✨'}
                                    </div>
                                    <p style={{margin: 0, fontSize: '1.05rem', color: '#475569', fontWeight: '500'}}>{confirmDialog.message}</p>
                                </div>
                            </div>
                            <div className="mentor-dialog-actions">
                                <button className="dialog-cancel" onClick={confirmDialog.onCancel}>{confirmDialog.cancelText || 'Cancel'}</button>
                                <button className={`dialog-confirm ${confirmDialog.type}`} onClick={confirmDialog.onConfirm}>{confirmDialog.confirmText || 'Confirm'}</button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Professional Toast Notification */}
                {toast.show && (
                    <div className={`mentor-toast-container ${toast.show ? 'show' : ''}`}>
                        <div className={`mentor-toast ${toast.type}`}>
                            <div className="toast-icon">
                                {toast.type === 'success' ? (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                )}
                            </div>
                            <div className="toast-content">
                                <span className="toast-message">{toast.message}</span>
                            </div>
                        </div>
                    </div>
                )}

            {/* Hidden File Inputs for quick image setting */}
            <input type="file" id="bannerUpload" style={{display: 'none'}} accept="image/*" onChange={(e) => handleImageUpload(e, 'headerBg')} />
            <input type="file" id="avatarUpload" style={{display: 'none'}} accept="image/*" onChange={(e) => handleImageUpload(e, 'image')} />

            {editModal.isOpen && (
                <div className="edit-modal-overlay">
                    <div className="edit-modal">
                        <h3>Edit {editModal.label}</h3>
                        {editModal.field === 'socials' ? (
                            <div className="social-edit-fields">
                                <div className="rm-form-group" style={{marginBottom: '1rem'}}>
                                    <label style={{display:'block', marginBottom:'5px', fontSize:'0.9rem', color:'#64748b'}}>Email Address</label>
                                    <input type="email" value={editModal.value} onChange={(e) => setEditModal({...editModal, value: e.target.value})} placeholder="email@example.com" />
                                </div>
                                <div className="rm-form-group">
                                    <label style={{display:'block', marginBottom:'5px', fontSize:'0.9rem', color:'#64748b'}}>LinkedIn URL</label>
                                    <input type="url" value={editModal.value2} onChange={(e) => setEditModal({...editModal, value2: e.target.value})} placeholder="https://linkedin.com/in/..." />
                                </div>
                            </div>
                        ) : editModal.type === 'textarea' ? (
                            <textarea rows="5" value={editModal.value} onChange={(e) => setEditModal({...editModal, value: e.target.value})} />
                        ) : editModal.type === 'checkbox' ? (
                            <div style={{display:'flex', alignItems:'center', gap:'10px', marginBottom:'1.5rem'}}>
                                <input 
                                    type="checkbox" 
                                    checked={editModal.value === 'true' || editModal.value === true} 
                                    style={{width:'auto', margin:'0'}}
                                    onChange={(e) => setEditModal({...editModal, value: e.target.checked})} 
                                />
                                <label style={{margin:'0'}}>I am available for mentorship</label>
                            </div>
                        ) : (
                            <input type={editModal.type} value={editModal.value} onChange={(e) => setEditModal({...editModal, value: e.target.value})} />
                        )}
                        <div className="edit-modal-actions">
                            <button className="mentor-logout-btn" onClick={closeEdit}>Cancel</button>
                            <button className="mentor-save-btn" onClick={confirmEdit}>Done</button>
                        </div>
                    </div>
                </div>
            )}

            {showBookings && (
                <div className="bookings-section">
                    <div className="bookings-header">
                        <div className="bookings-tabs">
                            <button className={`b-tab ${bookingTab === 'Pending' ? 'active' : ''}`} onClick={() => setBookingTab('Pending')}>
                                Requests ({bookings.filter(b => b.status === 'PENDING').length})
                            </button>
                            <button className={`b-tab ${bookingTab === 'Approved' ? 'active' : ''}`} onClick={() => setBookingTab('Approved')}>
                                Approved ({bookings.filter(b => b.status === 'APPROVED').length})
                            </button>
                            <button className={`b-tab ${bookingTab === 'Scheduled' ? 'active' : ''}`} onClick={() => setBookingTab('Scheduled')}>
                                Scheduled ({bookings.filter(b => b.status === 'SCHEDULED').length})
                            </button>
                            <button className={`b-tab ${bookingTab === 'History' ? 'active' : ''}`} onClick={() => setBookingTab('History')}>
                                History ({bookings.filter(b => ['COMPLETED', 'REJECTED'].includes(b.status)).length})
                            </button>
                        </div>
                        <div className="bookings-sort">
                            <span>Sort by:</span>
                            <div className="custom-sort-dropdown">
                                <button className="sort-trigger" onClick={() => setIsSortOpen(!isSortOpen)}>
                                    {sortBy === 'Newest' ? 'Newest First' : sortBy === 'Oldest' ? 'Oldest First' : 'Guest Name (A-Z)'}
                                    <span className={`trigger-arrow ${isSortOpen ? 'open' : ''}`}>▼</span>
                                </button>
                                {isSortOpen && (
                                    <div className="sort-options-menu">
                                        <div className={`sort-option ${sortBy === 'Newest' ? 'active' : ''}`} onClick={() => { setSortBy('Newest'); setIsSortOpen(false); }}>Newest First</div>
                                        <div className={`sort-option ${sortBy === 'Oldest' ? 'active' : ''}`} onClick={() => { setSortBy('Oldest'); setIsSortOpen(false); }}>Oldest First</div>
                                        <div className={`sort-option ${sortBy === 'A-Z' ? 'active' : ''}`} onClick={() => { setSortBy('A-Z'); setIsSortOpen(false); }}>Guest Name (A-Z)</div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="bookings-list">
                        {sortBookings(
                            bookings.filter(b => {
                                if (bookingTab === 'Pending') return b.status === 'PENDING';
                                if (bookingTab === 'Approved') return b.status === 'APPROVED';
                                if (bookingTab === 'Scheduled') return b.status === 'SCHEDULED';
                                if (bookingTab === 'History') return ['COMPLETED', 'REJECTED'].includes(b.status);
                                return false;
                            })
                        )
                            .map(booking => (
                                <div key={booking.id} className={`booking-card status-${booking.status.toLowerCase()}`}>
                                    <div className="booking-card-top">
                                        <div className="guest-info">
                                            <h4>{booking.guestName}</h4>
                                            <div className="guest-meta">
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                                                    {booking.guestEmail}
                                                </span>
                                                <span>📱 {booking.guestWhatsapp}</span>
                                            </div>
                                        </div>
                                        <div className="booking-status-badge">
                                            {booking.status}
                                        </div>
                                    </div>
                                    
                                    <div className="booking-details-grid">
                                        <div className="b-detail">
                                            <label>Service</label>
                                            <p>{booking.serviceType}</p>
                                        </div>
                                        <div className="b-detail">
                                            <label>Preferred Date</label>
                                            <p>📅 {booking.bookingDate}</p>
                                        </div>
                                        <div className="b-detail">
                                            <label>Preferred Time</label>
                                            <p>⏰ {booking.bookingTime}</p>
                                        </div>
                                        <div className="b-detail">
                                            <label>Requested At</label>
                                            <p>⏲️ {formatDateTime(booking.createdAt)}</p>
                                        </div>
                                        {booking.meetLink && (
                                            <div className="b-detail" style={{gridColumn: 'span 2'}}>
                                                <label>Meeting Link</label>
                                                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                                                    <p style={{margin: 0, color: '#7c3aed', fontWeight: '600', textDecoration: 'underline'}}>{booking.meetLink}</p>
                                                    <a href={booking.meetLink} target="_blank" rel="noreferrer" className="btn-approve" style={{padding: '4px 10px', fontSize: '0.75rem', textDecoration: 'none'}}>Join</a>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {booking.customRequest && (
                                        <div className="booking-request-msg">
                                            <label>Additional Message</label>
                                            <p>{booking.customRequest}</p>
                                        </div>
                                    )}

                                    <div className="booking-card-actions">
                                        {booking.status === 'PENDING' && (
                                            <>
                                                <button className="btn-approve" onClick={() => updateBookingStatus(booking.id, 'APPROVED')}>
                                                    ✅ Approve Request
                                                </button>
                                                <button className="btn-reject" onClick={() => updateBookingStatus(booking.id, 'REJECTED')}>
                                                    ❌ Reject
                                                </button>
                                            </>
                                        )}

                                        {booking.status === 'APPROVED' && (
                                            <>
                                                <div className="meet-link-input-wrap" style={{marginBottom: '1rem', width: '100%'}}>
                                                    <label style={{fontSize: '0.8rem', fontWeight: '800', color: '#64748b', display: 'block', marginBottom: '4px'}}>Paste Google Meet / Zoom Link:</label>
                                                    <input 
                                                        type="text" 
                                                        className="simple-input" 
                                                        placeholder="https://meet.google.com/..." 
                                                        value={meetLinks[booking.id] || ''}
                                                        onChange={(e) => setMeetLinks({...meetLinks, [booking.id]: e.target.value})}
                                                        style={{padding: '10px 14px'}}
                                                    />
                                                </div>
                                                <button 
                                                    className="btn-schedule" 
                                                    disabled={!meetLinks[booking.id]}
                                                    onClick={() => updateBookingStatus(booking.id, 'SCHEDULED')}
                                                    style={{ opacity: !meetLinks[booking.id] ? 0.5 : 1 }}
                                                >
                                                    📅 Mark Scheduled
                                                </button>
                                                <button className="btn-reject" onClick={() => updateBookingStatus(booking.id, 'REJECTED')}>
                                                    ❌ Cancel Request
                                                </button>
                                            </>
                                        )}

                                        {booking.status === 'SCHEDULED' && (
                                            <button 
                                                className="btn-approve" 
                                                disabled={!isSessionReadyToComplete(booking.bookingDate, booking.bookingTime)}
                                                onClick={() => updateBookingStatus(booking.id, 'COMPLETED')}
                                                style={{ opacity: !isSessionReadyToComplete(booking.bookingDate, booking.bookingTime) ? 0.5 : 1 }}
                                                title={!isSessionReadyToComplete(booking.bookingDate, booking.bookingTime) ? "Session can be marked completed 25 mins after start time" : ""}
                                            >
                                                🏆 Session Completed
                                            </button>
                                        )}

                                        {(booking.status === 'COMPLETED' || booking.status === 'REJECTED') && (
                                            <div style={{display: 'flex', gap: '10px'}}>
                                                {booking.status === 'REJECTED' && canRevoke(booking.bookingDate, booking.bookingTime) && (
                                                    <button className="btn-approve" onClick={() => updateBookingStatus(booking.id, 'PENDING')}>
                                                        🔄 Revoke Rejection
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        
                        {bookings.filter(b => {
                            if (bookingTab === 'Pending') return b.status === 'PENDING';
                            if (bookingTab === 'Approved') return b.status === 'APPROVED';
                            if (bookingTab === 'Scheduled') return b.status === 'SCHEDULED';
                            if (bookingTab === 'History') return ['COMPLETED', 'REJECTED'].includes(b.status);
                            return false;
                        }).length === 0 && (
                            <div className="empty-bookings">
                                <p>No {bookingTab.toLowerCase()} items found.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}
                     {!showBookings && !showAnalytics && (
                isEditingProfile ? (
                    <div className="mentor-layout">
                        <div className="mentor-preview" style={{ margin: '0 auto', maxWidth: '1440px', width: '100%' }}>
                            {/* Banner Section */}
                            <div className="preview-header" style={{ 
                                background: profile.headerBg?.includes('gradient') ? profile.headerBg : 
                                           (profile.headerBg?.startsWith('http') || profile.headerBg?.startsWith('data:image')) ? `url(${profile.headerBg}) center/cover no-repeat` : 
                                           profile.headerBg || '#fbcfe8',
                                position: 'relative',
                                height: '220px',
                                borderRadius: '12px 12px 0 0'
                            }}>
                                <button className="inline-edit-btn" style={{top:'20px', right:'20px', background:'white', color:'#0f172a', border:'none', boxShadow:'0 2px 10px rgba(0,0,0,0.1)'}} onClick={() => document.getElementById('bannerUpload').click()}>
                                    📷 Change Banner
                                </button>
                            </div>

                            {/* Intro Section Card */}
                            <div className="lk-section" style={{ position: 'relative', marginTop: '-50px', borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingBottom: '2rem' }}>
                                <div className="lk-avatar-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '-80px', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                                    <div className="preview-avatar-wrapper" style={{ margin: 0, position: 'relative' }}>
                                        <div className="preview-avatar editable-avatar" style={{background: profile.image ? `url(${profile.image}) center/cover` : avatarBgColor, border: '4px solid white', boxShadow: '0 4px 10px rgba(0,0,0,0.1)'}}>
                                            {!profile.image && initials}
                                            <div
                                                className="mentor-avatar-upload-overlay"
                                                onClick={() => document.getElementById('avatarUpload').click()}
                                                title="Upload Profile Photo"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                                <span>Upload</span>
                                            </div>
                                        </div>
                                        <button 
                                            className="availability-badge" 
                                            style={{
                                                cursor: 'pointer',
                                                background: profile.isAvailable ? '#10b981' : '#ef4444',
                                                transition: '0.2s',
                                                zIndex: 20,
                                                position: 'absolute',
                                                bottom: '-10px',
                                                left: '50%',
                                                transform: 'translateX(-50%)',
                                                whiteSpace: 'nowrap'
                                            }}
                                            onClick={() => setProfile(prev => ({...prev, isAvailable: !prev.isAvailable}))}
                                            title={profile.isAvailable ? "Click to mark as Unavailable" : "Click to mark as Available"}
                                        >
                                            {profile.isAvailable ? '⚡ Available' : '🚫 Unavailable'}
                                        </button>
                                    </div>

                                    <div className="header-actions-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingBottom: '10px' }}>
                                        <span className="preview-rating" style={{ 
                                            background: 'white', 
                                            padding: '0 12px', 
                                            borderRadius: '20px', 
                                            border: '1px solid #e2e8f0',
                                            height: '36px',
                                            fontSize: '0.85rem',
                                            fontWeight: '700',
                                            color: '#eab308',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                                        }}>
                                            ⭐ {profile.rating || 'New'}
                                        </span>
                                        <button className="lk-edit-btn" onClick={() => openEdit('socials', 'Social Links')}>
                                            🔗 Edit Socials
                                        </button>
                                    </div>
                                </div>

                                <div className="lk-section-row" style={{ alignItems: 'flex-start' }}>
                                    <div style={{ width: '100%' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <h1 className="lk-name">{profile.name}</h1>
                                            <button className="lk-inline-edit" onClick={() => openEdit('name', 'Display Name', 'text')}>✏️</button>
                                        </div>
                                        
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '1.1rem', color: '#475569', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                                            <span>{profile.role || "Role"} @ {profile.company || "Company"}</span>
                                            <button className="lk-inline-edit" onClick={() => openEdit('role', 'Job Role', 'text')}>✏️ Role</button>
                                            <button className="lk-inline-edit" onClick={() => openEdit('company', 'Company Name', 'text')}>✏️ Company</button>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '0.75rem' }}>
                                            <span className="lk-tag">
                                                💼 {profile.experience ? (profile.experience.toLowerCase().includes('year') ? profile.experience : `${profile.experience} ${parseInt(profile.experience, 10) === 1 ? 'Year' : 'Years'} of experience`) : 'Experience'}
                                            </span>
                                            <button className="lk-inline-edit" onClick={() => openEdit('experience', 'Experience', 'text')}>✏️</button>
                                        </div>

                                        {/* Mobile-only clean quick edit bar */}
                                        <div className="md-mobile-quick-edit-bar">
                                            <button className="md-quick-edit-chip" onClick={() => openEdit('name', 'Display Name', 'text')}>Edit Name</button>
                                            <button className="md-quick-edit-chip" onClick={() => openEdit('role', 'Job Role', 'text')}>Role</button>
                                            <button className="md-quick-edit-chip" onClick={() => openEdit('company', 'Company Name', 'text')}>Company</button>
                                            <button className="md-quick-edit-chip" onClick={() => openEdit('experience', 'Experience', 'text')}>Experience</button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Mobile Tabs Switcher */}
                            <div className="main-tabs-container">
                                <button 
                                    className={`main-tab-btn ${mainTab === 'About' ? 'active' : ''}`}
                                    onClick={() => setMainTab('About')}
                                >
                                    👤 About Profile
                                </button>
                                <button 
                                    className={`main-tab-btn ${mainTab === 'Services' ? 'active' : ''}`}
                                    onClick={() => {
                                        if (window.innerWidth <= 768) {
                                            setShowEditServicesPopup(true);
                                        } else {
                                            setMainTab('Services');
                                        }
                                    }}
                                >
                                    📅 Available Services
                                </button>
                            </div>

                            {/* Main Two-Column Layout Grid */}
                            <div className="lk-profile-layout">
                                {/* Left Main Column */}
                                <div className={`lk-main-column ${mainTab === 'About' ? 'tab-visible' : 'tab-hidden'}`}>
                                    {/* About/Bio Section Card */}
                                    <div className="lk-section">
                                        <div className="lk-section-header">
                                            <h3 className="lk-section-title">👤 About Mentor</h3>
                                            <span className="lk-editable-pill">Editable</span>
                                        </div>
                                        <textarea
                                            className="lk-inline-bio-textarea"
                                            value={profile.bio || ''}
                                            onChange={(e) => setProfile(prev => ({ ...prev, bio: e.target.value }))}
                                            placeholder="Write about your experience, skills, and how you can help mentees..."
                                            rows={4}
                                        />
                                    </div>

                                    {/* Topics Section Card */}
                                    <div className="lk-section">
                                        <div className="lk-section-header lk-topics-header">
                                            <h3 className="lk-section-title">🎯 Topics of Expertise</h3>
                                            <div className="lk-topic-add-row">
                                                <input
                                                    type="text"
                                                    className="lk-topic-add-input"
                                                    value={newTopicInput}
                                                    onChange={(e) => setNewTopicInput(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            const raw = newTopicInput.trim();
                                                            if (!raw) return;
                                                            const current = (profile.topics || profile.skills || '').split(',').map(t => t.trim()).filter(Boolean);
                                                            const incoming = raw.split(',').map(t => t.trim()).filter(Boolean);
                                                            const merged = [...current];
                                                            incoming.forEach(item => {
                                                                if (!merged.some(m => m.toLowerCase() === item.toLowerCase())) {
                                                                    merged.push(item);
                                                                }
                                                            });
                                                            const nextStr = merged.join(', ');
                                                            setProfile(prev => ({ ...prev, topics: nextStr, skills: nextStr }));
                                                            setNewTopicInput('');
                                                        }
                                                    }}
                                                    placeholder="Add a topic..."
                                                />
                                                <button
                                                    type="button"
                                                    className="lk-topic-add-btn"
                                                    onClick={() => {
                                                        const raw = newTopicInput.trim();
                                                        if (!raw) return;
                                                        const current = (profile.topics || profile.skills || '').split(',').map(t => t.trim()).filter(Boolean);
                                                        const incoming = raw.split(',').map(t => t.trim()).filter(Boolean);
                                                        const merged = [...current];
                                                        incoming.forEach(item => {
                                                            if (!merged.some(m => m.toLowerCase() === item.toLowerCase())) {
                                                                merged.push(item);
                                                            }
                                                        });
                                                        const nextStr = merged.join(', ');
                                                        setProfile(prev => ({ ...prev, topics: nextStr, skills: nextStr }));
                                                        setNewTopicInput('');
                                                    }}
                                                >
                                                    + Add Topic
                                                </button>
                                            </div>
                                        </div>
                                        <div className="lk-tags-row">
                                            <div className="lk-tags-wrap">
                                                {((profile.topics || profile.skills || '').split(',').map(t => t.trim()).filter(Boolean)).length > 0 ? (
                                                    (profile.topics || profile.skills || '').split(',').map(t => t.trim()).filter(Boolean).map((topic, idx, arr) => (
                                                        <span key={`${topic}-${idx}`} className="lk-tag lk-tag-removable">
                                                            <span>{topic}</span>
                                                            <button
                                                                type="button"
                                                                className="lk-tag-remove-btn"
                                                                title={`Remove ${topic}`}
                                                                aria-label={`Remove ${topic}`}
                                                                onClick={() => {
                                                                    const nextStr = arr.filter((_, i) => i !== idx).join(', ');
                                                                    setProfile(prev => ({ ...prev, topics: nextStr, skills: nextStr }));
                                                                }}
                                                            >
                                                                ×
                                                            </button>
                                                        </span>
                                                    ))
                                                ) : (
                                                    <span className="lk-empty">No expertise topics listed yet. Type one above and click + Add Topic.</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Education Section Card */}
                                    <div className="lk-section">
                                        <div className="lk-section-header">
                                            <h3 className="lk-section-title">🎓 Education</h3>
                                            <span className="lk-editable-pill">Editable</span>
                                        </div>
                                        <textarea
                                            className="lk-inline-bio-textarea"
                                            value={profile.education || ''}
                                            onChange={(e) => setProfile(prev => ({ ...prev, education: e.target.value }))}
                                            placeholder="e.g. BTech - Vignan University (2021 - 2025)"
                                            rows={2}
                                        />
                                    </div>

                                    {/* Work Experience Section Card */}
                                    <div className="lk-section">
                                        <div className="lk-section-header">
                                            <h3 className="lk-section-title">💼 Work Experience</h3>
                                            <span className="lk-editable-pill">Editable</span>
                                        </div>
                                        <textarea
                                            className="lk-inline-bio-textarea"
                                            value={profile.workExperience ?? (profile.role && profile.company ? `${profile.role} at ${profile.company}` : '')}
                                            onChange={(e) => setProfile(prev => ({ ...prev, workExperience: e.target.value }))}
                                            placeholder="e.g. Digital Specialist Engineer at Infosys"
                                            rows={2}
                                        />
                                    </div>

                                    {/* Social Details Card */}
                                    <div className="lk-section">
                                        <div className="lk-section-header">
                                            <h3 className="lk-section-title">🔗 Social Links</h3>
                                            <button className="lk-edit-btn" onClick={() => openEdit('socials', 'Social Links')}>✏️ Edit Links</button>
                                        </div>
                                        <div className="lk-info-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                                            {profile.email && (
                                                <div className="lk-social-chip">
                                                    <div className="lk-social-icon" style={{ background: '#e2e8f0', color: '#475569' }}>✉️</div>
                                                    <div>
                                                        <div className="lk-social-chip-label">Email</div>
                                                        <div className="lk-social-chip-url">{profile.email}</div>
                                                    </div>
                                                </div>
                                            )}
                                            {profile.linkedin && (
                                                <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className="lk-social-chip">
                                                    <div className="lk-social-icon lk-linkedin-icon">in</div>
                                                    <div>
                                                        <div className="lk-social-chip-label">LinkedIn</div>
                                                        <div className="lk-social-chip-url">View Profile</div>
                                                    </div>
                                                </a>
                                            )}
                                            {!profile.email && !profile.linkedin && (
                                                <span className="lk-empty">No social links configured yet.</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Password & Security Card */}
                                    <div className="lk-section">
                                        <div className="lk-section-header">
                                            <h3 className="lk-section-title">🔐 Password & Security</h3>
                                            {pwStep === 'idle' && (
                                                <button
                                                    type="button"
                                                    className="lk-edit-btn"
                                                    onClick={handleSendMentorResetOtp}
                                                    disabled={pwLoading}
                                                >
                                                    {pwLoading ? 'Sending OTP...' : '🔑 Reset Password'}
                                                </button>
                                            )}
                                        </div>

                                        {pwStep === 'idle' && !pwMsg && !pwErr && (
                                            <div className="lk-text-block" style={{ fontSize: '0.88rem', color: '#64748b' }}>
                                                Reset your mentor login password via a 6-digit OTP sent to {profile.email || 'your registered email'}.
                                            </div>
                                        )}

                                        {pwMsg && <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#15803d', fontWeight: 600 }}>✓ {pwMsg}</div>}
                                        {pwErr && <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#dc2626', fontWeight: 600 }}>⚠ {pwErr}</div>}

                                        {pwStep === 'otp' && (
                                            <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                                    <input
                                                        type="text"
                                                        inputMode="numeric"
                                                        maxLength={6}
                                                        placeholder="Enter 6-digit OTP"
                                                        value={pwOtp}
                                                        onChange={(e) => { setPwOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setPwErr(''); }}
                                                        style={{ flex: 1, padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', letterSpacing: '3px', textAlign: 'center', fontWeight: 700 }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleVerifyMentorResetOtp}
                                                        disabled={pwLoading || pwOtp.length !== 6}
                                                        style={{ padding: '0.55rem 1rem', borderRadius: '10px', border: 'none', background: (pwLoading || pwOtp.length !== 6) ? '#cbd5e1' : '#2563eb', color: '#fff', fontWeight: 600, cursor: (pwLoading || pwOtp.length !== 6) ? 'not-allowed' : 'pointer' }}
                                                    >
                                                        {pwLoading ? 'Verifying...' : 'Verify OTP'}
                                                    </button>
                                                </div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <button
                                                        type="button"
                                                        onClick={handleSendMentorResetOtp}
                                                        disabled={pwLoading || pwCooldown > 0}
                                                        style={{ background: 'none', border: 'none', color: pwCooldown > 0 ? '#94a3b8' : '#2563eb', fontWeight: 600, fontSize: '0.82rem', cursor: pwCooldown > 0 ? 'not-allowed' : 'pointer', padding: 0 }}
                                                    >
                                                        {pwCooldown > 0 ? `Resend OTP (${pwCooldown}s)` : 'Resend OTP'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={resetPwFlow}
                                                        style={{ background: 'none', border: 'none', color: '#64748b', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', padding: 0 }}
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {pwStep === 'new-pw' && (
                                            <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    <input
                                                        type={pwShow ? 'text' : 'password'}
                                                        placeholder="New password (8+ chars, upper, lower, number, special)"
                                                        value={pwNew}
                                                        onChange={(e) => { setPwNew(e.target.value); setPwErr(''); }}
                                                        style={{ flex: 1, padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setPwShow(v => !v)}
                                                        style={{ padding: '0 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: 600, cursor: 'pointer' }}
                                                    >
                                                        {pwShow ? 'Hide' : 'Show'}
                                                    </button>
                                                </div>
                                                <input
                                                    type={pwShow ? 'text' : 'password'}
                                                    placeholder="Confirm new password"
                                                    value={pwConfirm}
                                                    onChange={(e) => { setPwConfirm(e.target.value); setPwErr(''); }}
                                                    style={{ padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                                                />
                                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                                    <button
                                                        type="button"
                                                        onClick={resetPwFlow}
                                                        disabled={pwLoading}
                                                        style={{ padding: '0.5rem 0.9rem', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: 600, cursor: 'pointer' }}
                                                    >
                                                        Cancel
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={handleCompleteMentorResetPw}
                                                        disabled={pwLoading || !pwNew || !pwConfirm}
                                                        style={{ padding: '0.5rem 1rem', borderRadius: '10px', border: 'none', background: (pwLoading || !pwNew || !pwConfirm) ? '#cbd5e1' : '#2563eb', color: '#fff', fontWeight: 600, cursor: (pwLoading || !pwNew || !pwConfirm) ? 'not-allowed' : 'pointer' }}
                                                    >
                                                        {pwLoading ? 'Updating...' : 'Update Password'}
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Right Sidebar Column (Services) */}
                                <div
                                    className={`lk-profile-sidebar ${mainTab === 'Services' ? 'tab-visible' : 'tab-hidden'} ${showEditServicesPopup ? 'edit-services-popup-open' : ''}`}
                                    onClick={() => {
                                        if (window.innerWidth <= 768 && showEditServicesPopup) {
                                            setShowEditServicesPopup(false);
                                        }
                                    }}
                                >
                                    <div className="lk-section" style={{ height: '100%', minHeight: '400px' }} onClick={(e) => e.stopPropagation()}>
                                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', gap: '8px'}}>
                                            <h3 className="lk-section-title">📅 Available Services</h3>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <button 
                                                    onClick={openAddService}
                                                    style={{
                                                        background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
                                                        color: 'white',
                                                        border: 'none',
                                                        borderRadius: '30px',
                                                        padding: '0.4rem 1rem',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '6px',
                                                        cursor: 'pointer',
                                                        fontSize: '0.85rem',
                                                        fontWeight: '700',
                                                        boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)',
                                                        height: '34px'
                                                    }}
                                                >
                                                    <span>+ Add</span>
                                                </button>
                                                <button
                                                    className="edit-services-popup-close"
                                                    onClick={() => setShowEditServicesPopup(false)}
                                                    aria-label="Close services popup"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        </div>

                                        <div style={{
                                            background: '#f8fafc', 
                                            padding: '1rem', 
                                            borderRadius: '12px', 
                                            border: '1px solid #e2e8f0', 
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                                        }}>
                                            <div className="services-manage-header" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                                                <div className="services-search-container" style={{ width: '100%' }}>
                                                    <div className="service-search-field-wrap">
                                                        <span className="search-icon">🔍</span>
                                                        <input 
                                                            type="text" 
                                                            placeholder="Search services..." 
                                                            value={serviceSearch}
                                                            onChange={(e) => setServiceSearch(e.target.value)}
                                                        />
                                                    </div>
                                                    {serviceSearch.trim() && (
                                                        <div className="search-suggestions-popup">
                                                            {(profile.services || [])
                                                                .filter(s => 
                                                                    (s.title?.toLowerCase().includes(serviceSearch.toLowerCase()) || 
                                                                     s.keywords?.toLowerCase().includes(serviceSearch.toLowerCase())) &&
                                                                    s.title?.toLowerCase() !== serviceSearch.toLowerCase()
                                                                )
                                                                .slice(0, 3)
                                                                .map((s, i) => (
                                                                    <div 
                                                                        key={i}
                                                                        onClick={() => setServiceSearch(s.title)}
                                                                        className="suggestion-item"
                                                                    >
                                                                        {s.title}
                                                                    </div>
                                                                ))
                                                            }
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="services-sort-container">
                                                    <select 
                                                        value={serviceSort}
                                                        onChange={(e) => setServiceSort(e.target.value)}
                                                    >
                                                        <option value="A-Z">A-Z</option>
                                                        <option value="Z-A">Z-A</option>
                                                    </select>
                                                    <span className="sort-arrow">▼</span>
                                                </div>
                                            </div>

                                            {/* Scrollable Services List */}
                                            <div style={{ maxHeight: 'min(680px, calc(100vh - 220px))', overflowY: 'auto', overflowX: 'hidden', padding: '14px 8px 6px', marginTop: '0.85rem' }}>
                                                {(profile.services || [])
                                                    .filter(s => {
                                                        const matchesSearch = !serviceSearch.trim() || 
                                                            (s.title || '').toLowerCase().includes(serviceSearch.toLowerCase()) || 
                                                            (s.keywords || '').toLowerCase().includes(serviceSearch.toLowerCase());
                                                        return matchesSearch;
                                                    })
                                                    .sort((a, b) => {
                                                        if (serviceSort === 'A-Z') return (a.title || '').localeCompare(b.title || '');
                                                        if (serviceSort === 'Z-A') return (b.title || '').localeCompare(a.title || '');
                                                        return 0;
                                                    })
                                                    .map((service, index) => (
                                                        <div className="preview-service-card" key={index} style={{ 
                                                            position: 'relative', 
                                                            marginBottom: '1rem',
                                                            background: 'white',
                                                            border: '1px solid #e2e8f0',
                                                            padding: '1rem',
                                                            borderRadius: '10px',
                                                            cursor: 'pointer'
                                                        }}
                                                        onClick={() => openEditService(service, index)}
                                                        >
                                                            <div className="service-edit-icon" style={{
                                                                position: 'absolute',
                                                                top: '8px',
                                                                right: '42px',
                                                                background: 'white',
                                                                color: '#4f46e5',
                                                                width: '24px',
                                                                height: '24px',
                                                                borderRadius: '50%',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                fontSize: '11px',
                                                                zIndex: 5,
                                                                boxShadow: '0 1px 4px rgba(0,0,0,0.1)',
                                                                border: '1px solid #e2e8f0'
                                                            }}>
                                                                ✏️
                                                            </div>
                                                            
                                                            <button 
                                                                onClick={(e) => { e.stopPropagation(); removeService(index); }}
                                                                style={{
                                                                    position: 'absolute',
                                                                    top: '8px',
                                                                    right: '8px',
                                                                    background: 'linear-gradient(135deg, #f87171, #ef4444)',
                                                                    color: 'white',
                                                                    border: 'none',
                                                                    borderRadius: '50%',
                                                                    width: '24px',
                                                                    height: '24px',
                                                                    fontSize: '10px',
                                                                    cursor: 'pointer',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    zIndex: 10,
                                                                    boxShadow: '0 2px 6px rgba(239, 68, 68, 0.2)'
                                                                }}
                                                            >
                                                                ✕
                                                            </button>
                                                            
                                                            {service.tag && <div className="preview-service-tag" style={{
                                                                background: service.tag.toLowerCase().includes('feedback') ? '#e0e7ff' : '#fef9c3',
                                                                color: service.tag.toLowerCase().includes('feedback') ? '#4338ca' : '#854d0e',
                                                                borderRadius: '6px',
                                                                fontSize: '0.7rem',
                                                                padding: '2px 6px',
                                                                display: 'inline-block',
                                                                marginBottom: '6px'
                                                            }}>{service.tag}</div>}

                                                            <div className="preview-service-title" style={{fontSize: '0.95rem', fontWeight: '700', color: '#1e1b4b'}}>{service.title || "Untitled Service"}</div>
                                                            
                                                            {service.keywords && (
                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                                                    {service.keywords.split(',').map((k, i) => (
                                                                        <span key={i} style={{ fontSize: '0.65rem', color: '#64748b', background: '#f1f5f9', padding: '1px 6px', borderRadius: '4px' }}>
                                                                            #{k.trim()}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}

                                                            <div className="preview-service-footer" style={{marginTop: '0.75rem', borderTop: '1px solid #f1f5f9', paddingTop: '6px'}}>
                                                                <div className="preview-service-price" style={{ fontSize: '1.05rem', fontWeight: '800' }}>
                                                                    {service.price === 'Free' ? 'Free' : (service.price && !service.price.toString().startsWith('₹') ? `₹${service.price}` : service.price || '₹0')}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))
                                                }
                                                
                                                {(profile.services || []).length === 0 && (
                                                    <div style={{
                                                        textAlign: 'center', 
                                                        padding: '2rem 1rem', 
                                                        color: '#94a3b8', 
                                                        background: 'white',
                                                        borderRadius: '10px',
                                                        border: '1px dashed #e2e8f0'
                                                    }}>
                                                        <p style={{fontWeight: '600', fontSize: '0.85rem'}}>No services. Click "+ Add" to create one!</p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="mentor-layout">
                        <div className="mentor-preview" style={{ margin: '0 auto', maxWidth: '1440px', width: '100%' }}>
                            <div className="preview-header" style={{ 
                                background: profile.headerBg?.includes('gradient') ? profile.headerBg : 
                                           (profile.headerBg?.startsWith('http') || profile.headerBg?.startsWith('data:image')) ? `url(${profile.headerBg}) center/cover no-repeat` : 
                                           profile.headerBg || '#fbcfe8'
                            }}>
                            </div>
                            <div className="preview-body">
                                <div className="preview-top-row" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', width: '100%', marginBottom: '1rem' }}>
                                    <div className="preview-avatar-wrapper" style={{ marginBottom: 0 }}>
                                        <div className="preview-avatar" style={{background: profile.image ? `url(${profile.image}) center/cover` : avatarBgColor}}>
                                            {!profile.image && initials}
                                        </div>
                                        {profile.isAvailable && <div className="availability-badge">⚡ Available</div>}
                                    </div>

                                    <div className="preview-header-meta" style={{ 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        gap: '6px',
                                        paddingBottom: '10px'
                                    }}>
                                        <span className="preview-rating" style={{ 
                                            background: 'white', 
                                            padding: '0 12px', 
                                            borderRadius: '20px', 
                                            border: '1px solid #e2e8f0',
                                            height: '36px',
                                            fontSize: '0.85rem',
                                            fontWeight: '700',
                                            color: '#eab308',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                                        }}>
                                            ⭐ {profile.rating || 'New'}
                                        </span>
                                        <div className="preview-socials" style={{ gap: '6px', display: 'flex', alignItems: 'center' }}>
                                            {profile.email && (
                                                <a href={`mailto:${profile.email}`} className="preview-social-icon-raw" title="Email">
                                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="26" height="26" style={{ display: 'block' }}>
                                                        <path d="M158 391v-142l-82-63V361q0 30 30 30" fill="#4285f4"/>
                                                        <path d="M154 248l102 77l102-77v-98l-102 77l-102-77" fill="#ea4335"/>
                                                        <path d="M354 391v-142l82-63V361q0 30-30 30" fill="#34a853"/>
                                                        <path d="M76 188l82 63v-98l-30-23c-27-21-52 0-52 26" fill="#c5221f"/>
                                                        <path d="M436 188l-82 63v-98l30-23c27-21 52 0 52 26" fill="#fbbc04"/>
                                                    </svg>
                                                </a>
                                            )}
                                            {profile.linkedin && (
                                                <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className="preview-social-icon-raw" title="LinkedIn">
                                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="26" height="26" style={{ display: 'block' }}>
                                                        <defs>
                                                            <filter id="shadow-li-db1" x="-15%" y="-15%" width="130%" height="130%">
                                                                <feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-opacity="0.15"/>
                                                            </filter>
                                                        </defs>
                                                        <circle cx="24" cy="24" r="22" fill="#0a66c2" filter="url(#shadow-li-db1)"/>
                                                        <path fill="#FFF" d="M12 19h5v17h-5V19zm2.5-7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zm5.5 7h5v2.5c1-2 3.5-3.5 6-3.5 6 0 7 4 7 9V36h-5v-8.5c0-3-1.5-4.5-3.5-4.5-2 0-3.5 1.5-3.5 4.5V36h-5V19z"/>
                                                    </svg>
                                                </a>
                                            )}
                                            <div className="preview-social-icon-raw cursor-pointer" title="Share" style={{ color: '#475569' }}>
                                                <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="preview-title-row">
                                    <h3>
                                        {profile.name}
                                    </h3>
                                </div>

                                <div className="preview-subtitle">
                                    <span className="md-subtitle-full">
                                        {profile.role} @ {profile.company} {(profile.topics || profile.skills) ? `| ${formatTopicsOrSkills(profile.topics || profile.skills)}` : ''}
                                    </span>
                                    <span className="md-subtitle-mobile-only">
                                        {profile.role} {profile.company ? `@ ${profile.company}` : ''}
                                    </span>
                                </div>

                                {(() => {
                                    const rawTags = (profile.topics || profile.skills || '').split(',').map(t => t.trim()).filter(Boolean);
                                    if (rawTags.length === 0) return null;
    return (
                                        <div className="md-mobile-expertise-tags">
                                            {rawTags.slice(0, 4).map((tag, idx) => (
                                                <span key={idx} className="md-mobile-expertise-tag">{tag}</span>
                                            ))}
                                            {rawTags.length > 4 && (
                                                <span className="md-mobile-expertise-tag md-mobile-expertise-more">+{rawTags.length - 4}</span>
                                            )}
                                        </div>
                                    );
                                })()}

                                <div className="preview-badges">
                                    <div className="preview-badge" style={{background: '#f8fafc', border: '1px solid #e2e8f0', color: '#64748b'}}>💼 {profile.experience ? (profile.experience.toLowerCase().includes('year') ? profile.experience : `${profile.experience} ${parseInt(profile.experience, 10) === 1 ? 'Year' : 'Years'} of experience`) : 'Experience'}</div>
                                </div>

                                <div className="md-mobile-stats-bar">
                                    <div className="md-mobile-stat-item">
                                        <span className="md-mobile-stat-val">
                                            {(() => {
                                                const expVal = profile.experience || '1';
                                                const num = parseInt(expVal, 10);
                                                return isNaN(num) ? expVal : `${num}+ Yrs`;
                                            })()}
                                        </span>
                                        <span className="md-mobile-stat-lbl">Experience</span>
                                    </div>
                                    <div className="md-mobile-stat-divider" />
                                    <div className="md-mobile-stat-item">
                                        <span className="md-mobile-stat-val">{profile.rating || 'New'} ★</span>
                                        <span className="md-mobile-stat-lbl">Rating</span>
                                    </div>
                                    <div className="md-mobile-stat-divider" />
                                    <div className="md-mobile-stat-item">
                                        <span className="md-mobile-stat-val">{(profile.services && profile.services.length) || 0}</span>
                                        <span className="md-mobile-stat-lbl">Services</span>
                                    </div>
                                </div>

                                {/* Main Tabs (Visible on Mobile) */}
                                <div className="main-tabs-container">
                                    <button 
                                        className={`main-tab-btn ${mainTab === 'About' ? 'active' : ''}`}
                                        onClick={() => setMainTab('About')}
                                    >
                                        👤 About Mentor
                                    </button>
                                    <button 
                                        className={`main-tab-btn ${mainTab === 'Services' ? 'active' : ''}`}
                                        onClick={() => {
                                            if (window.innerWidth <= 768) {
                                                setShowServicesPopup(true);
                                            } else {
                                                setMainTab('Services');
                                            }
                                        }}
                                    >
                                        📅 Available Services
                                    </button>
                                </div>

                                <div className="preview-content-grid">
                                    <div className={`preview-section-left ${mainTab === 'About' ? 'tab-visible' : 'tab-hidden'}`}>
                                        <h4 style={{color: '#1e1b4b'}}>👤 About Mentor</h4>
                                        {[
                                            {
                                                key: 'about',
                                                title: 'About',
                                                content: profile.bio || 'No about added yet.'
                                            },
                                            {
                                                key: 'topics',
                                                title: 'Topics of Expertise',
                                                content: profile.topics || profile.skills || 'No topics added yet.'
                                            },
                                            {
                                                key: 'education',
                                                title: 'Education',
                                                content: profile.education || 'No education added yet.'
                                            },
                                            {
                                                key: 'work',
                                                title: 'Work Experience',
                                                content: profile.workExperience || (profile.role && profile.company ? `${profile.role} at ${profile.company} (${(() => {
                                                    const expVal = profile.experience || '';
                                                    const num = parseInt(expVal);
                                                    if (isNaN(num)) return expVal || '1 Year';
                                                    return `${num} ${num === 1 ? 'Year' : 'Years'}`;
                                                })()})` : (profile.role || profile.company || 'No work experience added yet.'))
                                            }
                                        ].map(sec => {
                                            const isOpen = !!expandedSections[sec.key];
    return (
                                                <div className={`preview-accordion ${isOpen ? 'open' : ''}`} key={sec.key}>
                                                    <div className="preview-accordion-header" onClick={() => toggleAccordion(sec.key)} style={{cursor: 'pointer'}}>
                                                        <span>{sec.title}</span>
                                                        <svg
                                                            className={`pd-accordion-chevron ${isOpen ? 'rotated' : ''}`}
                                                            width="18"
                                                            height="18"
                                                            viewBox="0 0 24 24"
                                                            fill="none"
                                                            stroke="currentColor"
                                                            strokeWidth="2.2"
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                        >
                                                            <polyline points="6 9 12 15 18 9"></polyline>
                                                        </svg>
                                                    </div>
                                                    <div className={`pd-accordion-collapse ${isOpen ? 'open' : ''}`}>
                                                        <div className="pd-accordion-inner">
                                                            <div className="pd-accordion-body">
                                                                {sec.content}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div className={`preview-section-right ${mainTab === 'Services' ? 'tab-visible' : 'tab-hidden'}`}>
                                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem'}}>
                                            <h4 style={{color: '#1e1b4b', margin: 0}}>📅 Available Services</h4>
                                        </div>
                                        {renderPreviewServicesContent(false)}
                                    </div>
                                </div>
                            </div>
                        </div>
                        {mainTab !== 'Services' && (
                            <div className="pd-mobile-floating-cta-wrap">
                                <button
                                    className="pd-mobile-floating-cta"
                                    onClick={() => setShowServicesPopup(true)}
                                >
                                    📅 Book a Session
                                </button>
                            </div>
                        )}
                        {showServicesPopup && (
                            <div className="pd-services-popup-overlay" onClick={() => setShowServicesPopup(false)}>
                                <div className="pd-services-popup-sheet" onClick={(e) => e.stopPropagation()}>
                                    <div className="pd-services-popup-header">
                                        <div>
                                            <div className="pd-services-popup-title">📅 Available Services</div>
                                            <div className="pd-services-popup-sub">with {profile.name}</div>
                                        </div>
                                        <button
                                            className="pd-services-popup-close"
                                            onClick={() => setShowServicesPopup(false)}
                                            aria-label="Close services popup"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                    <div className="pd-services-popup-body">
                                        {renderPreviewServicesContent(true)}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )
            )}
            {showAnalytics && (
                <div className="analytics-section">
                    <div className="analytics-header-new">
                        <div className="analytics-titles">
                            <h2 className="analytics-title-main">Dashboard Analytics</h2>
                        </div>
                        <div className="analytics-filter-wrap">
                            <span className="filter-label">Time Period:</span>
                            <div className="custom-sort-dropdown" style={{ minWidth: '180px' }}>
                                <button className="sort-trigger" onClick={() => setIsAnalyticsFilterOpen(!isAnalyticsFilterOpen)}>
                                    {viewFilter === 'all' ? 'All Time (Default)' : 
                                     viewFilter === 'today' ? 'Today' : 
                                     viewFilter === '7days' ? 'Last 7 Days' : 
                                     viewFilter === '30days' ? 'Last 30 Days' : 
                                     viewFilter === '6hours' ? 'Last 6 Hours' :
                                     viewFilter === '12hours' ? 'Last 12 Hours' :
                                     viewFilter === 'hourly' ? 'Hourly' : 'Specific Date'}
                                    <span className={`trigger-arrow ${isAnalyticsFilterOpen ? 'open' : ''}`}>▼</span>
                                </button>
                                {isAnalyticsFilterOpen && (
                                    <div className="sort-options-menu">
                                        {[
                                            {v: 'all', l: 'All Time (Default)'},
                                            {v: 'today', l: 'Today'},
                                            {v: '7days', l: 'Last 7 Days'},
                                            {v: '30days', l: 'Last 30 Days'},
                                            {v: '6hours', l: 'Last 6 Hours'},
                                            {v: '12hours', l: 'Last 12 Hours'},
                                            {v: 'hourly', l: 'Hourly'}
                                        ].map(opt => (
                                            <div 
                                                key={opt.v}
                                                className={`sort-option ${viewFilter === opt.v ? 'active' : ''}`} 
                                                onClick={() => { 
                                                    setViewFilter(opt.v); 
                                                    setSelectedDate('');
                                                    setIsAnalyticsFilterOpen(false); 
                                                }}
                                            >
                                                {opt.l}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="stats-grid">
                        <div className="stat-card-custom stat-accent-indigo">
                            <div className="stat-card-top">
                                <span className="stat-card-icon">👁️</span>
                                <p>Profile Views</p>
                            </div>
                            <h3>{viewFilter === 'all' && !selectedDate ? (profile.profileViews || 0) : getTotalViews()}</h3>
                        </div>
                        <div className="stat-card-custom stat-accent-blue">
                            <div className="stat-card-top">
                                <span className="stat-card-icon">📅</span>
                                <p>Total Bookings</p>
                            </div>
                            <h3>{getFilteredBookings().length}</h3>
                        </div>
                        <div className="stat-card-custom stat-accent-emerald">
                            <div className="stat-card-top">
                                <span className="stat-card-icon">✅</span>
                                <p>Sessions Completed</p>
                            </div>
                            <h3>{getFilteredBookings().filter(b => b.status === 'COMPLETED').length}</h3>
                        </div>
                        <div className="stat-card-custom stat-accent-amber">
                            <div className="stat-card-top">
                                <span className="stat-card-icon">💰</span>
                                <p>Total Earnings</p>
                            </div>
                            <h3>₹{(getFilteredBookings().filter(b => b.status === 'COMPLETED').length * 499).toLocaleString()}</h3>
                        </div>
                    </div>


                    <div className="lifetime-record-card">
                        <div className="record-header">
                            <div className="record-info">
                                <h3 className="record-title">
                                    {recordSearchDate ? `Impact on ${new Date(recordSearchDate).toLocaleDateString('en-GB')}` : "Lifetime Mentor Record"}
                                </h3>
                                <p className="record-subtitle">
                                    {recordSearchDate ? `Detailed performance for the selected date.` : "Your overall professional impact since joining."}
                                </p>
                            </div>
                            
                            <div className="record-search-box">
                                <label className="search-label">🔍 SEARCH DATE:</label>
                                <div className="input-with-reset">
                                    <input 
                                        type="date"
                                        className="record-date-input"
                                        value={recordSearchDate}
                                        max={new Date().toISOString().split('T')[0]}
                                        onChange={(e) => setRecordSearchDate(e.target.value)}
                                    />
                                    {recordSearchDate && (
                                        <button className="reset-view-btn" onClick={() => setRecordSearchDate('')}>
                                            RESET
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="record-stats-grid">
                            <div className="record-stat-item">
                                <div className="stat-value">
                                    {recordSearchDate ? 
                                        getFilteredViews(recordSearchDate).reduce((acc, date) => acc + (dailyViews[date] || 0), 0) : 
                                        (profile.profileViews || 0)
                                    }
                                </div>
                                <div className="stat-label">Total Views</div>
                            </div>
                            <div className="record-stat-item">
                                <div className="stat-value">
                                    {recordSearchDate ? getFilteredBookings(recordSearchDate).length : bookings.length}
                                </div>
                                <div className="stat-label">Total Bookings</div>
                            </div>
                            <div className="record-stat-item">
                                <div className="stat-value">
                                    {recordSearchDate ? 
                                        getFilteredBookings(recordSearchDate).filter(b => b.status === 'COMPLETED').length : 
                                        bookings.filter(b => b.status === 'COMPLETED').length
                                    }
                                </div>
                                <div className="stat-label">Completed</div>
                            </div>
                            <div className="record-stat-item highlighted">
                                <div className="stat-value">
                                    ₹{(recordSearchDate ? 
                                        getFilteredBookings(recordSearchDate).filter(b => b.status === 'COMPLETED').length * 499 : 
                                        bookings.filter(b => b.status === 'COMPLETED').length * 499
                                    ).toLocaleString()}
                                </div>
                                <div className="stat-label">Earnings</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Profile Preview Modal */}
            {showPreviewModal && (
                <div className="preview-modal-overlay" onClick={() => setShowPreviewModal(false)}>
                    <div className="preview-modal-content" onClick={(e) => e.stopPropagation()}>
                        <button className="preview-modal-close" onClick={() => setShowPreviewModal(false)}>X</button>
                        <div className="preview-modal-scroll">
                        <div className="mentor-preview" style={{ width: '100%', margin: '0', boxShadow: 'none', borderRadius: '0' }}>
                        <div className="preview-header" style={{ 
                            background: profile.headerBg?.includes('gradient') ? profile.headerBg : 
                                       (profile.headerBg?.startsWith('http') || profile.headerBg?.startsWith('data:image')) ? `url(${profile.headerBg}) center/cover no-repeat` : 
                                       profile.headerBg || '#fbcfe8'
                        }}>
                        </div>
                        <div className="preview-body">
                            <div className="preview-top-row" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', width: '100%', marginBottom: '1rem' }}>
                                <div className="preview-avatar-wrapper" style={{ marginBottom: 0 }}>
                                    <div className="preview-avatar" style={{background: profile.image ? `url(${profile.image}) center/cover` : avatarBgColor}}>
                                        {!profile.image && initials}
                                    </div>
                                    {profile.isAvailable && <div className="availability-badge">⚡ Available</div>}
                                </div>
                                <div className="preview-header-meta" style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '6px',
                                    paddingBottom: '10px'
                                }}>
                                    <span className="preview-rating" style={{ 
                                        background: 'white', 
                                        padding: '0 12px', 
                                        borderRadius: '20px', 
                                        border: '1px solid #e2e8f0',
                                        height: '36px',
                                        fontSize: '0.85rem',
                                        fontWeight: '700',
                                        color: '#eab308',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                                    }}>
                                        ⭐ {profile.rating || '4.8'}
                                    </span>
                                    <div className="preview-socials" style={{ gap: '6px', display: 'flex', alignItems: 'center' }}>
                                        {profile.email && (
                                            <a href={`mailto:${profile.email}`} className="preview-social-icon-raw" title="Email">
                                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="26" height="26" style={{ display: 'block' }}>
                                                    <path d="M158 391v-142l-82-63V361q0 30 30 30" fill="#4285f4"/>
                                                    <path d="M154 248l102 77l102-77v-98l-102 77l-102-77" fill="#ea4335"/>
                                                    <path d="M354 391v-142l82-63V361q0 30-30 30" fill="#34a853"/>
                                                    <path d="M76 188l82 63v-98l-30-23c-27-21-52 0-52 26" fill="#c5221f"/>
                                                    <path d="M436 188l-82 63v-98l30-23c27-21 52 0 52 26" fill="#fbbc04"/>
                                                </svg>
                                            </a>
                                        )}
                                        {profile.linkedin && (
                                            <a href={profile.linkedin} target="_blank" rel="noopener noreferrer" className="preview-social-icon-raw" title="LinkedIn">
                                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="26" height="26" style={{ display: 'block' }}>
                                                    <defs>
                                                        <filter id="shadow-li-db2" x="-15%" y="-15%" width="130%" height="130%">
                                                            <feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-opacity="0.15"/>
                                                        </filter>
                                                    </defs>
                                                    <circle cx="24" cy="24" r="22" fill="#0a66c2" filter="url(#shadow-li-db2)"/>
                                                    <path fill="#FFF" d="M12 19h5v17h-5V19zm2.5-7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zm5.5 7h5v2.5c1-2 3.5-3.5 6-3.5 6 0 7 4 7 9V36h-5v-8.5c0-3-1.5-4.5-3.5-4.5-2 0-3.5 1.5-3.5 4.5V36h-5V19z"/>
                                                </svg>
                                            </a>
                                        )}
                                        <div className="preview-social-icon-raw pointer" title="Share" style={{ color: '#475569' }} onClick={() => {
                                            if (navigator.share) {
                                                navigator.share({ title: profile.name, text: profile.role, url: window.location.href }).catch(() => {});
                                            } else {
                                                navigator.clipboard.writeText(window.location.href);
                                                alert('Link copied to clipboard!');
                                            }
                                        }}>
                                            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="preview-title-row" style={{marginBottom: '0.2rem'}}>
                                <h3 style={{fontSize: '2rem'}}>{profile.name}</h3>
                            </div>

                                <div className="preview-subtitle" style={{color: '#64748b', marginBottom: '1.5rem', fontSize: '1.05rem'}}>
                                    {profile.role} @ {profile.company} {(profile.topics || profile.skills) ? `| ${formatTopicsOrSkills(profile.topics || profile.skills)}` : ''}
                                </div>

                                <div className="preview-badges">
                                <div className="preview-badge" style={{background: 'white', border: '1px solid #e2e8f0', color: '#64748b', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}>💼 {profile.experience ? (profile.experience.toLowerCase().includes('year') ? profile.experience : `${profile.experience} ${parseInt(profile.experience, 10) === 1 ? 'Year' : 'Years'} of experience`) : '4 Years of experience'}</div>
                                </div>

                                {/* Main Tabs (Visible on Mobile) */}
                                <div className="main-tabs-container">
                                    <button 
                                        className={`main-tab-btn ${mainTab === 'About' ? 'active' : ''}`}
                                        onClick={() => setMainTab('About')}
                                    >
                                        👤 About Mentor
                                    </button>
                                    <button 
                                        className={`main-tab-btn ${mainTab === 'Services' ? 'active' : ''}`}
                                        onClick={() => {
                                            if (window.innerWidth <= 768) {
                                                setShowServicesPopup(true);
                                            } else {
                                                setMainTab('Services');
                                            }
                                        }}
                                    >
                                        📅 Available Services
                                    </button>
                                </div>

                                <div className="preview-content-grid">
                                    <div className={`preview-section-left ${mainTab === 'About' ? 'tab-visible' : 'tab-hidden'}`}>
                                        <h4 style={{color: '#1e1b4b'}}>👤 About Mentor</h4>
                                        <div className="preview-accordion">
                                            <div className="preview-accordion-header" onClick={() => toggleAccordion('about')} style={{cursor: 'pointer'}}>About <span>{expandedSections.about ? '^' : 'v'}</span></div>
                                            {expandedSections.about && (
                                                <div style={{fontSize: '0.9rem', color: '#475569', marginTop: '0.5rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word'}}>
                                                    {profile.bio || "No about added yet."}
                                                </div>
                                            )}
                                        </div>
                                        <div className="preview-accordion">
                                            <div className="preview-accordion-header" onClick={() => toggleAccordion('topics')} style={{cursor: 'pointer'}}>Topics of Expertise <span>{expandedSections.topics ? '^' : 'v'}</span></div>
                                            {expandedSections.topics && (
                                                <div style={{fontSize: '0.9rem', color: '#475569', marginTop: '0.5rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word'}}>
                                                    {profile.topics || profile.skills || "No topics added yet."}
                                                </div>
                                            )}
                                        </div>
                                        <div className="preview-accordion">
                                            <div className="preview-accordion-header" onClick={() => toggleAccordion('education')} style={{cursor: 'pointer'}}>Education <span>{expandedSections.education ? '^' : 'v'}</span></div>
                                            {expandedSections.education && (
                                                <div style={{fontSize: '0.9rem', color: '#475569', marginTop: '0.5rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word'}}>
                                                    {profile.education || "No education added yet."}
                                                </div>
                                            )}
                                        </div>
                                        <div className="preview-accordion">
                                            <div className="preview-accordion-header" onClick={() => toggleAccordion('work')} style={{cursor: 'pointer'}}>Work Experience <span>{expandedSections.work ? '^' : 'v'}</span></div>
                                            {expandedSections.work && (
                                                <div style={{fontSize: '0.9rem', color: '#475569', marginTop: '0.5rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-word'}}>
                                                    {profile.workExperience || (profile.role && profile.company ? `${profile.role} at ${profile.company} (${(() => {
                                                         const expVal = profile.experience || '';
                                                         const num = parseInt(expVal);
                                                         if (isNaN(num)) return expVal || '1 Year';
                                                         return `${num} ${num === 1 ? 'Year' : 'Years'}`;
                                                     })()})` : (profile.role || profile.company || "No work experience added yet."))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className={`preview-section-right ${mainTab === 'Services' ? 'tab-visible' : 'tab-hidden'}`}>
                                        <h4 style={{color: '#1e1b4b', marginBottom: '1rem'}}>📅 Available Services</h4>
                                        <div style={{
                                            background: '#f8fafc', 
                                            padding: '1rem', 
                                            borderRadius: '12px', 
                                            border: '1px solid #e2e8f0'
                                        }}>
                                            <div className="services-manage-header">
                                                <div className="services-search-container">
                                                    <div className="service-search-field-wrap">
                                                        <span className="search-icon">🔍</span>
                                                        <input 
                                                            type="text" 
                                                            placeholder="Search services..." 
                                                            value={serviceSearch}
                                                            onChange={(e) => setServiceSearch(e.target.value)}
                                                        />
                                                    </div>
                                                    {serviceSearch.trim() && (
                                                        <div className="search-suggestions-popup">
                                                            {(profile.services || [])
                                                                .filter(s => 
                                                                    (s.title?.toLowerCase().includes(serviceSearch.toLowerCase()) || 
                                                                     s.keywords?.toLowerCase().includes(serviceSearch.toLowerCase())) &&
                                                                    s.title?.toLowerCase() !== serviceSearch.toLowerCase()
                                                                )
                                                                .slice(0, 3)
                                                                .map((s, i) => (
                                                                    <div 
                                                                        key={i}
                                                                        onClick={() => setServiceSearch(s.title)}
                                                                        className="suggestion-item"
                                                                    >
                                                                        {s.title}
                                                                    </div>
                                                                ))
                                                            }
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="services-sort-container">
                                                    <select 
                                                        value={serviceSort}
                                                        onChange={(e) => setServiceSort(e.target.value)}
                                                    >
                                                        <option value="A-Z">A-Z</option>
                                                        <option value="Z-A">Z-A</option>
                                                        <option value="Newest">Newest</option>
                                                    </select>
                                                    <span className="sort-arrow">▼</span>
                                                </div>
                                            </div>

                                              {/* Dynamic Services Mapping */}
                                              <div style={{ maxHeight: '310px', overflowY: 'auto', overflowX: 'hidden', padding: '10px 15px 10px 10px' }}>
                                                {(profile.services || [])
                                                    .filter(s => {
                                                        const matchesSearch = !serviceSearch.trim() || 
                                                            (s.title || '').toLowerCase().includes(serviceSearch.toLowerCase()) || 
                                                            (s.keywords || '').toLowerCase().includes(serviceSearch.toLowerCase());
                                                        return matchesSearch;
                                                    })
                                                    .sort((a, b) => {
                                                        if (serviceSort === 'A-Z') return (a.title || '').localeCompare(b.title || '');
                                                        if (serviceSort === 'Z-A') return (b.title || '').localeCompare(a.title || '');
                                                        // Note: We don't have a formal createdAt for services yet, so we use index as fallback for newest/oldest
                                                        // In a real app, you'd use a timestamp.
                                                        return 0; 
                                                    })
                                                    .map((service, index) => (
                                                        <div className="preview-service-card" key={index} style={{ marginBottom: '1rem' }}>
                                                            {service.tag && (
                                                                <div className="preview-service-tag" style={service.tag.toLowerCase().includes('feedback') ? {background: '#e0e7ff', color: '#4338ca'} : {}}>
                                                                    {service.tag}
                                                                </div>
                                                            )}
                                                            <div className="preview-service-title" style={{fontSize: '1rem'}}>{service.title}</div>
                                                            <div className="preview-service-footer">
                                                                <div className="preview-service-price" style={{fontSize: '1.1rem'}}>{service.price === 'Free' ? 'Free' : (service.price && !service.price.toString().startsWith('₹') ? `₹${service.price}` : service.price || '₹0')}</div>
                                                                <button 
                                                                    className="preview-book-btn"
                                                                    onClick={() => setBookingData({ pro: profile, service: service })}
                                                                    style={{}}
                                                                >
                                                                    Book Now
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                              </div>

                                            {(profile.services || []).length === 0 && (
                                                <div style={{textAlign: 'center', padding: '1rem', color: '#64748b', fontStyle: 'italic'}}>
                                                    No services available at the moment.
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        </div>{/* end preview-modal-scroll */}
                    </div>
                </div>
            )}
            
            {bookingData && (
                <BookingModal 
                    pro={bookingData.pro} 
                    service={bookingData.service} 
                    onClose={() => setBookingData(null)} 
                />
            )}

            {/* Futuristic Service Management Modal */}
            {serviceModal.isOpen && (
                <div
                    className="preview-modal-overlay service-modal-overlay"
                    style={{ zIndex: 10000, background: 'rgba(15, 23, 42, 0.65)', overscrollBehavior: 'contain' }}
                    onClick={() => setServiceModal({ ...serviceModal, isOpen: false })}
                >
                    <div
                        className="preview-modal-content"
                        style={{ maxWidth: '460px', width: '92%', maxHeight: '90vh', overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', scrollBehavior: 'auto', background: 'transparent', boxShadow: 'none' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="service-edit-modal-card" style={{ 
                            background: 'white', 
                            border: '1px solid #e2e8f0', 
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', 
                            padding: '2rem', 
                            borderRadius: '24px',
                            position: 'relative',
                            animation: 'dialogSlideUp 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
                        }}>
                            <button 
                                onClick={() => setServiceModal({ ...serviceModal, isOpen: false })}
                                style={{
                                    position: 'absolute',
                                    top: '15px',
                                    right: '15px',
                                    background: '#f1f5f9',
                                    border: 'none',
                                    borderRadius: '50%',
                                    width: '32px',
                                    height: '32px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '1rem',
                                    color: '#64748b'
                                }}
                            >✕</button>

                            <h3 style={{ marginTop: 0, marginBottom: '1.5rem', color: '#1e1b4b', fontSize: '1.5rem' }}>
                                {serviceModal.isNew ? '🚀 Add New Service' : '📝 Edit Service'}
                            </h3>

                            <div style={{display: 'flex', flexDirection: 'column', gap: '1.25rem'}}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', color: '#64748b', marginBottom: '8px' }}>Service Tag</label>
                                    <input 
                                        type="text" 
                                        value={serviceModal.service?.tag || ''} 
                                        onChange={(e) => setServiceModal({ ...serviceModal, service: { ...serviceModal.service, tag: e.target.value } })}
                                        placeholder="e.g. ⭐ Best Seller"
                                        style={{
                                            width: '100%',
                                            padding: '12px 16px',
                                            borderRadius: '12px',
                                            border: '2px solid #f1f5f9',
                                            background: '#f8fafc',
                                            outline: 'none',
                                            fontSize: '1rem',
                                            fontWeight: '600'
                                        }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', color: '#64748b', marginBottom: '8px' }}>Service Title *</label>
                                    <input 
                                        type="text" 
                                        value={serviceModal.service?.title || ''} 
                                        onChange={(e) => setServiceModal({ ...serviceModal, service: { ...serviceModal.service, title: e.target.value } })}
                                        placeholder="e.g. 1:1 Career Mentorship"
                                        style={{
                                            width: '100%',
                                            padding: '12px 16px',
                                            borderRadius: '12px',
                                            border: '2px solid #f1f5f9',
                                            background: '#f8fafc',
                                            outline: 'none',
                                            fontSize: '1.1rem',
                                            fontWeight: '700'
                                        }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', color: '#64748b', marginBottom: '8px' }}>Keywords / Topics (comma separated)</label>
                                    <input 
                                        type="text" 
                                        value={serviceModal.service?.keywords || ''} 
                                        onChange={(e) => setServiceModal({ ...serviceModal, service: { ...serviceModal.service, keywords: e.target.value } })}
                                        placeholder="e.g. Mentorship, Career Path Guidance, Interview Clearance Path"
                                        style={{
                                            width: '100%',
                                            padding: '12px 16px',
                                            borderRadius: '12px',
                                            border: '2px solid #f1f5f9',
                                            background: '#f8fafc',
                                            outline: 'none',
                                            fontSize: '1rem',
                                            fontWeight: '600'
                                        }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '700', color: '#64748b', marginBottom: '8px' }}>Price (in ₹)</label>
                                    <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', fontWeight: '800', color: '#10b981' }}>₹</span>
                                        <input 
                                            type="text" 
                                            value={serviceModal.service?.price || ''} 
                                            onChange={(e) => setServiceModal({ ...serviceModal, service: { ...serviceModal.service, price: e.target.value } })}
                                            placeholder="e.g. 499"
                                            style={{
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                padding: '12px 100px 12px 35px',
                                                borderRadius: '12px',
                                                border: '2px solid #f1f5f9',
                                                background: '#f8fafc',
                                                outline: 'none',
                                                fontSize: '1.1rem',
                                                fontWeight: '700',
                                                color: serviceModal.service?.price === 'Free' ? '#10b981' : 'inherit'
                                            }}
                                        />
                                        <button 
                                            onClick={() => setServiceModal({ ...serviceModal, service: { ...serviceModal.service, price: serviceModal.service?.price === 'Free' ? '0' : 'Free' } })}
                                            style={{
                                                position: 'absolute',
                                                right: '8px',
                                                top: '50%',
                                                transform: 'translateY(-50%)',
                                                background: serviceModal.service?.price === 'Free' ? '#10b981' : '#f1f5f9',
                                                color: serviceModal.service?.price === 'Free' ? 'white' : '#64748b',
                                                border: 'none',
                                                padding: '6px 12px',
                                                borderRadius: '8px',
                                                fontSize: '0.8rem',
                                                fontWeight: '700',
                                                cursor: 'pointer',
                                                transition: '0.2s'
                                            }}
                                        >
                                            {serviceModal.service?.price === 'Free' ? '✓ Free' : 'Mark Free'}
                                        </button>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                                    <button 
                                        onClick={() => setServiceModal({ ...serviceModal, isOpen: false })}
                                        style={{
                                            flex: 1,
                                            padding: '1rem',
                                            borderRadius: '14px',
                                            border: '2px solid #f1f5f9',
                                            background: 'white',
                                            fontWeight: '700',
                                            color: '#64748b',
                                            cursor: 'pointer'
                                        }}
                                    >Cancel</button>
                                    <button 
                                        onClick={handleServiceModalSave}
                                        style={{
                                            flex: 2,
                                            padding: '1rem',
                                            borderRadius: '14px',
                                            border: 'none',
                                            background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                                            fontWeight: '700',
                                            color: 'white',
                                            cursor: 'pointer',
                                            boxShadow: '0 10px 20px -5px rgba(124, 58, 237, 0.4)'
                                        }}
                                    >Save Service</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Professional Custom Confirmation Modal */}
            {confirmModal.isOpen && (
                <div className="preview-modal-overlay" style={{ zIndex: 11000, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(8px)' }}>
                    <div className="preview-modal-content" style={{ maxWidth: '400px', padding: 0, overflow: 'visible', background: 'transparent' }}>
                        <div style={{
                            background: 'white',
                            borderRadius: '24px',
                            overflow: 'hidden',
                            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
                            textAlign: 'center'
                        }}>
                            <div style={{
                                background: '#fef2f2',
                                padding: '2rem 1.5rem 1.5rem',
                                color: '#991b1b'
                            }}>
                                <div style={{ 
                                    width: '64px', 
                                    height: '64px', 
                                    background: '#fee2e2', 
                                    borderRadius: '50%', 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'center', 
                                    margin: '0 auto 1rem',
                                    fontSize: '1.75rem'
                                }}>⚠️</div>
                                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '800' }}>{confirmModal.title}</h3>
                            </div>
                            
                            <div style={{ padding: '1.5rem 1.75rem' }}>
                                <p style={{ margin: 0, color: '#475569', fontSize: '0.95rem', lineHeight: '1.6', fontWeight: '500' }}>
                                    {confirmModal.message}
                                </p>
                            </div>

                            <div style={{ 
                                padding: '1.25rem 1.5rem', 
                                display: 'flex', 
                                gap: '0.75rem', 
                                background: '#f8fafc',
                                borderTop: '1px solid #f1f5f9'
                            }}>
                                <button 
                                    onClick={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                                    style={{
                                        flex: 1,
                                        padding: '0.85rem',
                                        borderRadius: '12px',
                                        border: '1px solid #e2e8f0',
                                        background: 'white',
                                        color: '#64748b',
                                        fontWeight: '700',
                                        cursor: 'pointer',
                                        transition: '0.2s'
                                    }}
                                    onMouseOver={(e) => e.target.style.background = '#f1f5f9'}
                                    onMouseOut={(e) => e.target.style.background = 'white'}
                                >No, Cancel</button>
                                <button 
                                    onClick={confirmModal.onConfirm}
                                    style={{
                                        flex: 1.5,
                                        padding: '0.85rem',
                                        borderRadius: '12px',
                                        border: 'none',
                                        background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                                        color: 'white',
                                        fontWeight: '700',
                                        cursor: 'pointer',
                                        boxShadow: '0 4px 12px rgba(220, 38, 38, 0.2)',
                                        transition: '0.2s'
                                    }}
                                    onMouseOver={(e) => e.target.style.transform = 'translateY(-2px)'}
                                    onMouseOut={(e) => e.target.style.transform = 'translateY(0)'}
                                >Yes, Remove</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            
        </div>
    </div>
    );
}

export default MentorDashboard;
