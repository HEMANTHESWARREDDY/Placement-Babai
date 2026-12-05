import React, { useState, useEffect, useRef, useMemo } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import './BookingModal.css';
import { API_BASE_URL } from './config';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FULL_NAME_REGEX = /^[\p{L}][\p{L}\s\-']*$/u;
const UNSAFE_HTML_REGEX = /<[^>]*>|javascript:|on\w+\s*=/i;

const generateIdempotencyKey = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const validateFullName = (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) return 'Full name is required.';
    if (trimmed.length < 3 || trimmed.length > 100) {
        return 'Full name must be between 3 and 100 characters.';
    }
    if (!FULL_NAME_REGEX.test(trimmed)) {
        return 'Only letters, spaces, hyphens, and apostrophes are allowed.';
    }
    return '';
};

const validateEmail = (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) return 'Email address is required.';
    if (trimmed.length > 254) return 'Email address must not exceed 254 characters.';
    if (!EMAIL_REGEX.test(trimmed)) return 'Please enter a valid email address.';
    return '';
};

const validateWhatsapp = (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) return 'WhatsApp number is required.';
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        return 'Enter a valid international number (7-15 digits).';
    }
    const defaultRegion = trimmed.startsWith('+') ? undefined : 'IN';
    const parsed = parsePhoneNumberFromString(trimmed, defaultRegion);
    if (!parsed || !parsed.isValid()) {
        return 'Please enter a valid international WhatsApp number (e.g. +91 9876543210).';
    }
    return '';
};

const normalizeWhatsappToE164 = (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) return '';
    const defaultRegion = trimmed.startsWith('+') ? undefined : 'IN';
    const parsed = parsePhoneNumberFromString(trimmed, defaultRegion);
    return parsed && parsed.isValid() ? parsed.number : trimmed;
};

const validateNotes = (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) return '';
    if (trimmed.length > 500) return 'Notes must not exceed 500 characters.';
    if (UNSAFE_HTML_REGEX.test(trimmed)) {
        return 'HTML tags and script content are not allowed.';
    }
    return '';
};

const getLocalDateString = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const getSmartInitialSchedule = () => {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    // Last AM slot is 11:30 AM (690m); last PM slot is 8:30 PM (1230m)
    if (currentMins < 11 * 60 + 30) {
        return { date: getLocalDateString(now), period: 'AM' };
    }
    if (currentMins < 20 * 60 + 30) {
        return { date: getLocalDateString(now), period: 'PM' };
    }
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { date: getLocalDateString(tomorrow), period: 'AM' };
};

const BookingModal = ({ pro, service, onClose }) => {
    const initialSchedule = useMemo(() => getSmartInitialSchedule(), []);
    const [step, setStep] = useState(1); // 1: Date/Time, 2: Details
    const [selectedDate, setSelectedDate] = useState(initialSchedule.date);
    const [selectedTime, setSelectedTime] = useState(null);
    const [timePeriod, setTimePeriod] = useState(initialSchedule.period); // 'AM' or 'PM'
    const [customTime, setCustomTime] = useState('');
    const [useCustomTime, setUseCustomTime] = useState(false);

    const [formData, setFormData] = useState(() => ({
        guestName: localStorage.getItem('userFullName') || '',
        guestEmail: (localStorage.getItem('userEmail') || '').trim().toLowerCase(),
        guestWhatsapp: localStorage.getItem('userPhoneNumber') || '',
        customRequest: ''
    }));

    const [touched, setTouched] = useState({
        guestName: false,
        guestEmail: false,
        guestWhatsapp: false,
        customRequest: false
    });

    const [bookedSlots, setBookedSlots] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [createdBooking, setCreatedBooking] = useState(null);

    const submittingRef = useRef(false);
    const idempotencyKeyRef = useRef(generateIdempotencyKey());

    useEffect(() => {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, []);

    // Auto-fill logged-in student details from profile API if token is present
    useEffect(() => {
        const token = localStorage.getItem('userToken');
        if (!token) return;

        let cancelled = false;
        const loadUserProfile = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/api/users/me`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (!res.ok) return;
                const data = await res.json();
                const u = data?.user;
                if (!u || cancelled) return;

                if (u.fullName) localStorage.setItem('userFullName', u.fullName);
                if (u.email) localStorage.setItem('userEmail', u.email);
                if (u.phoneNumber) localStorage.setItem('userPhoneNumber', u.phoneNumber);

                setFormData(prev => ({
                    ...prev,
                    guestName: prev.guestName || u.fullName || '',
                    guestEmail: prev.guestEmail || (u.email || '').trim().toLowerCase(),
                    guestWhatsapp: prev.guestWhatsapp || u.phoneNumber || ''
                }));
            } catch {
                // Silent fallback to localStorage values
            }
        };

        loadUserProfile();
        return () => {
            cancelled = true;
        };
    }, []);

    const parseTimeToMinutes = (timeStr) => {
        if (!timeStr || !timeStr.includes(' ')) return 0;
        const [time, ampm] = timeStr.split(' ');
        let [hrs, mins] = time.split(':').map(Number);
        if (ampm === 'PM' && hrs !== 12) hrs += 12;
        if (ampm === 'AM' && hrs === 12) hrs = 0;
        return hrs * 60 + mins;
    };

    const getSlots = (period) => {
        const slots = [];
        let start = period === 'AM' ? 9 * 60 : 12 * 60;
        const end = period === 'AM' ? 12 * 60 : 21 * 60;
        while (start < end) {
            const hours = Math.floor(start / 60);
            const mins = start % 60;
            const displayHours = hours > 12 ? hours - 12 : (hours === 0 ? 12 : hours);
            const ampm = hours >= 12 ? 'PM' : 'AM';
            const timeStr = `${displayHours}:${mins === 0 ? '00' : '30'} ${ampm}`;
            slots.push(timeStr);
            start += 30;
        }
        return slots;
    };

    const amSlots = getSlots('AM');
    const pmSlots = getSlots('PM');

    const todayStr = getLocalDateString(new Date());
    const maxDay = new Date();
    maxDay.setDate(maxDay.getDate() + 15);
    const fifteenDaysMax = getLocalDateString(maxDay);

    const validateStep1 = () => {
        setError('');

        if (!selectedDate) {
            setError('Please select a date.');
            return false;
        }
        if (selectedDate < todayStr) {
            setError('You cannot book a date in the past.');
            return false;
        }
        if (selectedDate > fifteenDaysMax) {
            setError(`Booking is only allowed within the next 15 days (until ${fifteenDaysMax}).`);
            return false;
        }

        if (useCustomTime) {
            if (!customTime || !customTime.trim()) {
                setError('Please provide a specific custom time.');
                return false;
            }
            const timeRegex = /^(0?[1-9]|1[0-2]):[0-5][0-9]\s(AM|PM)$/i;
            if (!timeRegex.test(customTime.trim())) {
                setError('Invalid time format. Please use HH:MM AM/PM (e.g. 10:30 AM).');
                return false;
            }

            const [time, ampm] = customTime.trim().toUpperCase().split(' ');
            const [hrs, mins] = time.split(':').map(Number);
            if (ampm === 'AM' && (hrs < 9 || hrs === 12)) {
                setError('Meetings can only be scheduled between 9:00 AM and 9:00 PM.');
                return false;
            }
            if (ampm === 'PM' && hrs >= 9 && hrs !== 12 && (hrs > 9 || mins > 0)) {
                setError('Meetings can only be scheduled between 9:00 AM and 9:00 PM.');
                return false;
            }
            if (selectedDate === todayStr) {
                const now = new Date();
                const currentMins = now.getHours() * 60 + now.getMinutes();
                if (parseTimeToMinutes(customTime.trim().toUpperCase()) <= currentMins) {
                    setError('Selected time is already in the past.');
                    return false;
                }
            }
        } else if (!selectedTime) {
            setError('Please pick a convenient time slot.');
            return false;
        } else if (isSlotDisabled(selectedTime)) {
            setError('This time slot is no longer available. Please pick another slot.');
            return false;
        }

        return true;
    };

    useEffect(() => {
        if (pro && pro.id && selectedDate) {
            fetchBookedSlots();
        }
    }, [pro?.id, selectedDate]);

    useEffect(() => {
        const modalContent = document.querySelector('.booking-modal-content');
        if (modalContent) {
            modalContent.scrollTop = 0;
        }
    }, [step]);

    const fetchBookedSlots = async () => {
        try {
            const res = await fetch(
                `${API_BASE_URL}/api/bookings/mentor/${encodeURIComponent(pro.id)}/slots?date=${encodeURIComponent(selectedDate)}`
            );
            if (res.ok) {
                const data = await res.json();
                setBookedSlots(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Error fetching booked slots:', err);
        }
    };

    const isSlotDisabled = (timeStr) => {
        if (bookedSlots.includes(timeStr)) return true;

        if (selectedDate === todayStr) {
            const now = new Date();
            const currentMins = now.getHours() * 60 + now.getMinutes();
            const slotMins = parseTimeToMinutes(timeStr);
            if (slotMins <= currentMins) return true;
        }
        return false;
    };

    const fieldErrors = useMemo(() => ({
        guestName: validateFullName(formData.guestName),
        guestEmail: validateEmail(formData.guestEmail),
        guestWhatsapp: validateWhatsapp(formData.guestWhatsapp),
        customRequest: validateNotes(formData.customRequest)
    }), [formData]);

    const isStep2Valid = !fieldErrors.guestName && !fieldErrors.guestEmail && !fieldErrors.guestWhatsapp && !fieldErrors.customRequest;

    const handleInputChange = (e) => {
        if (error) setError('');
        const { name, value } = e.target;
        setTouched(prev => ({ ...prev, [name]: true }));
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleBlur = (e) => {
        const { name } = e.target;
        setTouched(prev => ({ ...prev, [name]: true }));
        if (name === 'guestEmail') {
            setFormData(prev => ({ ...prev, guestEmail: prev.guestEmail.trim().toLowerCase() }));
        }
    };

    const displayDuration = service?.durationMinutes || service?.duration || 30;
    const displayPrice = useMemo(() => {
        if (!service?.price || String(service.price).toLowerCase() === 'free' || Number(service.price) === 0) {
            return 'Free';
        }
        const numeric = String(service.price).replace(/[^0-9.]/g, '');
        return numeric ? `₹${numeric}` : String(service.price);
    }, [service]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setTouched({
            guestName: true,
            guestEmail: true,
            guestWhatsapp: true,
            customRequest: true
        });

        if (!isStep2Valid || loading || submittingRef.current) {
            return;
        }

        submittingRef.current = true;
        setLoading(true);
        setError('');

        const finalTime = useCustomTime ? customTime.trim().toUpperCase() : selectedTime;
        const normalizedWhatsapp = normalizeWhatsappToE164(formData.guestWhatsapp);

        const payload = {
            mentorId: String(pro.id),
            serviceType: service.title,
            guestName: formData.guestName.trim(),
            guestEmail: formData.guestEmail.trim().toLowerCase(),
            guestWhatsapp: normalizedWhatsapp,
            customRequest: formData.customRequest.trim(),
            bookingDate: selectedDate,
            bookingTime: finalTime,
            idempotencyKey: idempotencyKeyRef.current
        };

        try {
            const headers = { 'Content-Type': 'application/json' };
            const token = localStorage.getItem('userToken');
            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }

            const res = await fetch(`${API_BASE_URL}/api/bookings/create`, {
                method: 'POST',
                headers,
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const data = await res.json();
                setCreatedBooking(data);
            } else {
                const errData = await res.json().catch(() => ({}));
                const message = errData.error || errData.message || 'Unable to complete booking. Please review your details.';
                setError(message);

                if (res.status === 409) {
                    await fetchBookedSlots();
                    setSelectedTime(null);
                    idempotencyKeyRef.current = generateIdempotencyKey();
                }
            }
        } catch (err) {
            console.error('Booking error:', err);
            setError('Network error. Please check your connection and try again.');
        } finally {
            setLoading(false);
            submittingRef.current = false;
        }
    };

    if (createdBooking) {
        const confirmedAmount = createdBooking.price && createdBooking.price > 0
            ? `₹${Math.round(createdBooking.price)}`
            : 'Free';
        return (
            <div className="booking-modal-overlay">
                <div className="booking-modal-content success-view">
                    <div className="success-icon-wrap">✓</div>
                    <h2 style={{ color: '#0f172a', fontWeight: '800', marginBottom: '0.5rem' }}>Booking Received</h2>
                    {createdBooking.bookingReference && (
                        <div className="booking-ref-badge">
                            Ref: {createdBooking.bookingReference}
                        </div>
                    )}
                    <p style={{ color: '#64748b', marginBottom: '1.5rem' }}>
                        We've received your request for <strong>{createdBooking.serviceType || service.title}</strong> with <strong>{createdBooking.mentorName || pro.name}</strong>.
                    </p>
                    <div className="booking-summary-fancy">
                        <div className="booking-summary-grid">
                            <div className="summary-cell">
                                <span className="summary-cell-label">Date</span>
                                <span className="summary-cell-value">{createdBooking.bookingDate}</span>
                            </div>
                            <div className="summary-cell">
                                <span className="summary-cell-label">Time</span>
                                <span className="summary-cell-value">{createdBooking.bookingTime}</span>
                            </div>
                            <div className="summary-cell">
                                <span className="summary-cell-label">Duration</span>
                                <span className="summary-cell-value">{createdBooking.durationMinutes || displayDuration} mins</span>
                            </div>
                            <div className="summary-cell">
                                <span className="summary-cell-label">Amount</span>
                                <span className="summary-cell-value price-highlight">{confirmedAmount}</span>
                            </div>
                        </div>
                    </div>
                    <hr />
                    <p style={{ fontSize: '0.9rem', color: '#64748b' }}>
                        A confirmation email has been sent to <strong>{createdBooking.guestEmail}</strong>. Once the mentor accepts your request, we will reach out via WhatsApp ({createdBooking.guestWhatsapp}) or Email with the meeting link.
                    </p>
                    <button onClick={onClose} className="booking-next-btn-simple" style={{ marginTop: '20px', width: '100%' }}>CLOSE</button>
                </div>
            </div>
        );
    }

    return (
        <div
            className="booking-modal-overlay"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="booking-modal-content large" onClick={e => e.stopPropagation()}>
                <button className="booking-modal-close" onClick={onClose}>✕</button>

                <div className="booking-modal-header">
                    <h3>Book {service.title}</h3>
                    <div className="header-meta-row">
                        <div className="mentor-mini-profile">
                            <span>with</span>
                            {pro.image && <img src={pro.image} alt={pro.name} className="mentor-header-avatar" />}
                            <p>{pro.name}</p>
                        </div>

                        <div className="booking-steps-indicator">
                            <div className="step-item">
                                <div className={`step-dot ${step >= 1 ? 'active' : ''}`}>1</div>
                            </div>
                            <div className="step-line"></div>
                            <div className="step-item">
                                <div className={`step-dot ${step >= 2 ? 'active' : ''}`}>2</div>
                            </div>
                        </div>
                    </div>
                </div>

                {error && <div className="booking-error-msg">{error}</div>}

                {step === 1 ? (
                    <div className="booking-step">
                        <section className="booking-section">
                            <div className="form-row-side">
                                <div className="form-group-simple">
                                    <label>1. Date of Meeting</label>
                                    <input
                                        type="date"
                                        min={todayStr}
                                        max={fifteenDaysMax}
                                        value={selectedDate || ''}
                                        onChange={(e) => {
                                            setSelectedDate(e.target.value);
                                            setSelectedTime(null);
                                            if (error) setError('');
                                        }}
                                        className="simple-input"
                                    />
                                </div>

                                <div className="form-group-simple">
                                    <label>2. Time Period</label>
                                    <div className="period-toggle-modern">
                                        <button
                                            type="button"
                                            className={timePeriod === 'AM' && !useCustomTime ? 'active' : ''}
                                            onClick={() => { setTimePeriod('AM'); setUseCustomTime(false); setSelectedTime(null); }}
                                        >
                                            AM (Morning)
                                        </button>
                                        <button
                                            type="button"
                                            className={timePeriod === 'PM' && !useCustomTime ? 'active' : ''}
                                            onClick={() => { setTimePeriod('PM'); setUseCustomTime(false); setSelectedTime(null); }}
                                        >
                                            PM (Afternoon)
                                        </button>
                                        <button
                                            type="button"
                                            className={useCustomTime ? 'active' : ''}
                                            onClick={() => { setUseCustomTime(true); setSelectedTime(null); }}
                                        >
                                            Custom
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="time-slots-section-modern">
                                {!useCustomTime ? (
                                    <>
                                        <label className="section-small-label">Select Available Slot:</label>
                                        <div className="time-slots-grid-modern">
                                            {(timePeriod === 'AM' ? amSlots : pmSlots).map(time => {
                                                const disabled = isSlotDisabled(time);
                                                return (
                                                    <button
                                                        type="button"
                                                        key={time}
                                                        className={`time-slot-pill-modern ${selectedTime === time ? 'selected' : ''} ${disabled ? 'disabled' : ''}`}
                                                        onClick={() => !disabled && setSelectedTime(time)}
                                                        disabled={disabled}
                                                        title={disabled ? 'Slot unavailable' : ''}
                                                    >
                                                        {time}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </>
                                ) : (
                                    <div className="form-group-simple">
                                        <label>Specify Your Custom Time</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. 10:45 AM"
                                            value={customTime}
                                            onChange={(e) => setCustomTime(e.target.value)}
                                            className="simple-input"
                                        />
                                    </div>
                                )}
                            </div>
                        </section>

                        <div className="booking-footer">
                            <button
                                type="button"
                                className="booking-next-btn-simple"
                                onClick={() => {
                                    if (validateStep1()) setStep(2);
                                }}
                            >
                                Continue to Details →
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="booking-step">
                        <form onSubmit={handleSubmit} className="booking-form-simple" noValidate>
                            <div className="form-row-side">
                                <div className="form-group-simple">
                                    <label>Full Name *</label>
                                    <input
                                        type="text"
                                        name="guestName"
                                        required
                                        maxLength={100}
                                        value={formData.guestName}
                                        onChange={handleInputChange}
                                        onBlur={handleBlur}
                                        placeholder="Enter your name"
                                        className={`simple-input ${touched.guestName && fieldErrors.guestName ? 'input-invalid' : ''}`}
                                    />
                                    {touched.guestName && fieldErrors.guestName && (
                                        <span className="field-error-text">{fieldErrors.guestName}</span>
                                    )}
                                </div>
                                <div className="form-group-simple">
                                    <label>Email Address *</label>
                                    <input
                                        type="email"
                                        name="guestEmail"
                                        required
                                        maxLength={254}
                                        value={formData.guestEmail}
                                        onChange={handleInputChange}
                                        onBlur={handleBlur}
                                        placeholder="yourname@example.com"
                                        className={`simple-input ${touched.guestEmail && fieldErrors.guestEmail ? 'input-invalid' : ''}`}
                                    />
                                    {touched.guestEmail && fieldErrors.guestEmail && (
                                        <span className="field-error-text">{fieldErrors.guestEmail}</span>
                                    )}
                                </div>
                                <div className="form-group-simple">
                                    <label>WhatsApp Number *</label>
                                    <input
                                        type="tel"
                                        name="guestWhatsapp"
                                        required
                                        value={formData.guestWhatsapp}
                                        onChange={handleInputChange}
                                        onBlur={handleBlur}
                                        placeholder="+91 9876543210"
                                        className={`simple-input ${touched.guestWhatsapp && fieldErrors.guestWhatsapp ? 'input-invalid' : ''}`}
                                        style={{ pointerEvents: 'auto' }}
                                    />
                                    {touched.guestWhatsapp && fieldErrors.guestWhatsapp && (
                                        <span className="field-error-text">{fieldErrors.guestWhatsapp}</span>
                                    )}
                                </div>
                            </div>

                            <div className="form-group-simple">
                                <div className="notes-label-row">
                                    <label>Specific Request / Notes</label>
                                    <span className={`notes-char-count ${formData.customRequest.trim().length > 500 ? 'over-limit' : ''}`}>
                                        {formData.customRequest.trim().length}/500
                                    </span>
                                </div>
                                <textarea
                                    name="customRequest"
                                    rows="2"
                                    maxLength={520}
                                    value={formData.customRequest}
                                    onChange={handleInputChange}
                                    onBlur={handleBlur}
                                    placeholder="Share your goals or topics to cover (optional)..."
                                    className={`simple-input ${touched.customRequest && fieldErrors.customRequest ? 'input-invalid' : ''}`}
                                ></textarea>
                                {touched.customRequest && fieldErrors.customRequest && (
                                    <span className="field-error-text">{fieldErrors.customRequest}</span>
                                )}
                            </div>

                            <div className="booking-summary-fancy">
                                <div className="booking-summary-grid">
                                    <div className="summary-cell">
                                        <span className="summary-cell-label">Mentor</span>
                                        <span className="summary-cell-value">{pro.name}</span>
                                    </div>
                                    <div className="summary-cell">
                                        <span className="summary-cell-label">Duration</span>
                                        <span className="summary-cell-value">{displayDuration} mins</span>
                                    </div>
                                    <div className="summary-cell">
                                        <span className="summary-cell-label">Date</span>
                                        <span className="summary-cell-value">{selectedDate}</span>
                                    </div>
                                    <div className="summary-cell">
                                        <span className="summary-cell-label">Time</span>
                                        <span className="summary-cell-value">{useCustomTime ? customTime.trim().toUpperCase() : selectedTime}</span>
                                    </div>
                                    <div className="summary-cell">
                                        <span className="summary-cell-label">Total Amount</span>
                                        <span className="summary-cell-value price-highlight">{displayPrice}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="booking-policy-box">
                                <strong>Cancellation &amp; Rescheduling Policy</strong>
                                Free cancellation or rescheduling up to 12 hours before your scheduled session. Late cancellations or no-shows may forfeit the booking slot.
                            </div>

                            <div className="booking-footer">
                                <button type="button" className="booking-back-btn" onClick={() => setStep(1)} disabled={loading}>Back</button>
                                <button
                                    type="submit"
                                    className="booking-next-btn-simple"
                                    disabled={!isStep2Valid || loading}
                                >
                                    {loading ? 'Confirming...' : 'Confirm My Session'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
};

export default BookingModal;
