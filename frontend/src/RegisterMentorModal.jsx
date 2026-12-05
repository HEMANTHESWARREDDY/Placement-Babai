import React, { useState, useEffect, useMemo, useRef } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { API_BASE_URL } from './config';
import './RegisterMentorModal.css';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[\p{L}\s\-']+$/u;
const COMPANY_REGEX = /^[\p{L}0-9\s.,&\-'()/ +]+$/u;
const ROLE_REGEX = /^[\p{L}0-9\s.,&\-'()/+#]+$/u;
const EDUCATION_REGEX = /^[\p{L}0-9\s.,&\-'()/ +]+$/u;
const EXPERIENCE_REGEX = /^\d+(\.\d+)?$/;
const UNSAFE_HTML_REGEX = /<[^>]*>|javascript:|on\w+\s*=/i;

const normalizeSkillsList = (raw) => {
    if (!raw || !raw.trim()) return [];
    const seen = new Set();
    const result = [];
    for (const part of raw.split(',')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            result.push(trimmed);
        }
    }
    return result;
};

const isValidLinkedInUrl = (raw) => {
    if (!raw || !raw.trim()) return false;
    try {
        const url = new URL(raw.trim());
        if (url.protocol !== 'https:') return false;
        const host = url.hostname.toLowerCase();
        if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return false;
        return /^\/in\/[A-Za-z0-9\-_%]+\/?$/.test(url.pathname);
    } catch {
        return false;
    }
};

const isValidInternationalPhone = (raw) => {
    if (!raw || !raw.trim()) return false;
    const trimmed = raw.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return false;
    const parsed = parsePhoneNumberFromString(trimmed, trimmed.startsWith('+') ? undefined : 'IN');
    return Boolean(parsed && parsed.isValid());
};

const getPasswordChecks = (password) => ({
    length: password.length >= 8 && password.length <= 64,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9\s]/.test(password),
    noWhitespace: password.length > 0 && !/\s/.test(password)
});

const PasswordEyeIcon = ({ visible }) => visible ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
        <line x1="1" y1="1" x2="23" y2="23"/>
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/>
    </svg>
) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>
);

function RegisterMentorModal({ onClose, onLoginClick }) {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        company: '',
        role: '',
        experience: '',
        linkedin: '',
        skills: '',
        bio: '',
        education: '',
        username: '',
        password: '',
        confirmPassword: '',
        isAvailable: false
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});
    const [submitError, setSubmitError] = useState('');

    const [step, setStep] = useState(1);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isPasswordFocused, setIsPasswordFocused] = useState(false);

    // 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'error'
    const [usernameStatus, setUsernameStatus] = useState('idle');
    const [usernameStatusMsg, setUsernameStatusMsg] = useState('');
    const usernameAbortRef = useRef(null);

    const [emailStatus, setEmailStatus] = useState('idle');
    const [emailStatusMsg, setEmailStatusMsg] = useState('');
    const emailAbortRef = useRef(null);

    // Email OTP Verification State
    const [otpSent, setOtpSent] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [otpCooldown, setOtpCooldown] = useState(0);
    const [otpSending, setOtpSending] = useState(false);
    const [otpVerifying, setOtpVerifying] = useState(false);
    const [otpVerifiedEmail, setOtpVerifiedEmail] = useState('');
    const [verificationToken, setVerificationToken] = useState('');
    const [otpError, setOtpError] = useState('');
    const [otpMessage, setOtpMessage] = useState('');

    useEffect(() => {
        if (otpCooldown <= 0) return;
        const timer = setInterval(() => {
            setOtpCooldown(prev => (prev > 1 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [otpCooldown]);

    useEffect(() => {
        const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', handleKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handleKey);
            document.body.style.overflow = '';
        };
    }, [onClose]);

    const validateField = (name, value, currentData) => {
        const data = currentData || formData;
        const val = value !== undefined ? value : data[name];
        const trimmed = typeof val === 'string' ? val.trim() : '';

        switch (name) {
            case 'name':
                if (!trimmed) return 'Full name is required';
                if (trimmed.length < 3 || trimmed.length > 100) return 'Full name must be 3-100 characters';
                if (!NAME_REGEX.test(trimmed)) return 'Only letters, spaces, hyphens, and apostrophes are allowed';
                return '';
            case 'email':
                if (!trimmed) return 'Email address is required';
                if (trimmed.length > 254) return 'Email address must not exceed 254 characters';
                if (!EMAIL_REGEX.test(trimmed)) return 'Invalid email format';
                return '';
            case 'phone':
                if (!trimmed) return 'Phone number is required';
                if (!isValidInternationalPhone(trimmed)) {
                    return 'Enter a valid 7-15 digit phone number (include country code e.g. +91)';
                }
                return '';
            case 'linkedin':
                if (!trimmed) return 'LinkedIn profile URL is required';
                if (!isValidLinkedInUrl(trimmed)) {
                    return 'Must be an HTTPS linkedin.com/in/<username> profile URL';
                }
                return '';
            case 'company':
                if (!trimmed) return 'Current company is required';
                if (trimmed.length < 2 || trimmed.length > 100) return 'Current company must be 2-100 characters';
                if (!COMPANY_REGEX.test(trimmed)) return 'Current company contains unsupported characters';
                return '';
            case 'role':
                if (!trimmed) return 'Job title/role is required';
                if (trimmed.length < 2 || trimmed.length > 100) return 'Job title/role must be 2-100 characters';
                if (!ROLE_REGEX.test(trimmed)) return 'Job title/role contains unsupported characters';
                return '';
            case 'experience': {
                if (!trimmed) return 'Years of experience is required';
                if (!EXPERIENCE_REGEX.test(trimmed)) return 'Experience must be a non-negative number (e.g. 5 or 2.5)';
                const num = Number(trimmed);
                if (Number.isNaN(num) || num < 0 || num > 60) return 'Years of experience must be between 0 and 60';
                return '';
            }
            case 'skills': {
                if (!trimmed) return 'Expertise/skills are required';
                const skillsList = normalizeSkillsList(val);
                if (skillsList.length < 1 || skillsList.length > 20) {
                    return 'Provide 1 to 20 comma-separated skills';
                }
                const invalidSkill = skillsList.find(s => s.length < 2 || s.length > 50);
                if (invalidSkill) return 'Each skill must be 2-50 characters';
                return '';
            }
            case 'education':
                if (!trimmed) return 'Education/degree is required';
                if (trimmed.length < 2 || trimmed.length > 150) return 'Education/degree must be 2-150 characters';
                if (!EDUCATION_REGEX.test(trimmed)) return 'Education/degree contains unsupported characters';
                return '';
            case 'bio':
                if (!trimmed) return 'Short bio is required';
                if (UNSAFE_HTML_REGEX.test(trimmed)) return 'HTML tags and scripts are not allowed in bio';
                if (trimmed.length < 50 || trimmed.length > 500) return 'Short bio must be 50-500 characters';
                return '';
            case 'username':
                if (!trimmed) return 'Username is required';
                if (/\s/.test(val)) return 'Username cannot contain spaces';
                if (trimmed.length < 3 || trimmed.length > 20) return 'Username must be 3-20 characters';
                if (!USERNAME_REGEX.test(trimmed)) return 'Only letters, numbers, and underscores are allowed';
                return '';
            case 'password': {
                if (!val) return 'Password is required';
                if (/\s/.test(val)) return 'Password cannot contain whitespace';
                if (val.length < 8 || val.length > 64) return 'Password must be 8-64 characters';
                const checks = getPasswordChecks(val);
                if (!checks.uppercase || !checks.lowercase || !checks.number || !checks.special) {
                    return 'Password must meet all requirements below';
                }
                return '';
            }
            case 'confirmPassword':
                if (!val) return 'Confirm password is required';
                if (val !== data.password) return 'Passwords do not match';
                return '';
        default:
            return '';
        }
    };

    // Debounced backend email uniqueness check
    useEffect(() => {
        const trimmed = formData.email.trim();
        if (!trimmed) {
            setEmailStatus('idle');
            setEmailStatusMsg('');
            return;
        }
        if (trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) {
            setEmailStatus('invalid');
            setEmailStatusMsg('');
            return;
        }

        setEmailStatus('checking');
        setEmailStatusMsg('Checking email...');

        const timer = setTimeout(async () => {
            if (emailAbortRef.current) emailAbortRef.current.abort();
            const controller = new AbortController();
            emailAbortRef.current = controller;

            try {
                const res = await fetch(
                    `${API_BASE_URL}/api/mentors/check-email?email=${encodeURIComponent(trimmed)}`,
                    { signal: controller.signal }
                );
                const data = await res.json();
                if (res.ok && data.available) {
                    setEmailStatus('available');
                    setEmailStatusMsg('');
                    setErrors(prev => {
                        if (!prev.email || prev.email.toLowerCase().includes('registered')) {
                            const next = { ...prev };
                            delete next.email;
                            return next;
                        }
                        return prev;
                    });
                } else {
                    setEmailStatus('taken');
                    const msg = data.message || 'Email is already registered';
                    setEmailStatusMsg(msg);
                    setErrors(prev => ({ ...prev, email: msg }));
                }
            } catch (err) {
                if (err.name === 'AbortError') return;
                setEmailStatus('error');
                setEmailStatusMsg('');
            }
        }, 350);

        return () => {
            clearTimeout(timer);
            if (emailAbortRef.current) emailAbortRef.current.abort();
        };
    }, [formData.email]);

    // Debounced backend username availability check
    useEffect(() => {
        const raw = formData.username;
        const trimmed = raw.trim();

        if (!trimmed) {
            setUsernameStatus('idle');
            setUsernameStatusMsg('');
            return;
        }

        if (/\s/.test(raw) || !USERNAME_REGEX.test(trimmed)) {
            setUsernameStatus('invalid');
            setUsernameStatusMsg('');
            return;
        }

        setUsernameStatus('checking');
        setUsernameStatusMsg('Checking username availability...');

        const timer = setTimeout(async () => {
            if (usernameAbortRef.current) {
                usernameAbortRef.current.abort();
            }
            const controller = new AbortController();
            usernameAbortRef.current = controller;

            try {
                const res = await fetch(
                    `${API_BASE_URL}/api/mentors/check-username?username=${encodeURIComponent(trimmed)}`,
                    { signal: controller.signal }
                );
                const data = await res.json();
                if (res.ok && data.available) {
                    setUsernameStatus('available');
                    setUsernameStatusMsg(data.message || 'Username is available');
                    setErrors(prev => {
                        if (!prev.username) return prev;
                        const next = { ...prev };
                        delete next.username;
                        return next;
                    });
                } else {
                    setUsernameStatus('taken');
                    const msg = data.message || 'Username is already taken';
                    setUsernameStatusMsg(msg);
                    setErrors(prev => ({ ...prev, username: msg }));
                }
            } catch (err) {
                if (err.name === 'AbortError') return;
                setUsernameStatus('error');
                setUsernameStatusMsg('Could not verify username availability');
            }
        }, 350);

        return () => {
            clearTimeout(timer);
            if (usernameAbortRef.current) {
                usernameAbortRef.current.abort();
            }
        };
    }, [formData.username]);

    const passwordChecks = useMemo(() => getPasswordChecks(formData.password), [formData.password]);

    const STEP1_FIELDS = [
        'name', 'email', 'phone', 'linkedin', 'company',
        'role', 'experience', 'skills', 'education', 'bio'
    ];
    const STEP2_FIELDS = ['username', 'password', 'confirmPassword'];

    const isEmailOtpVerified = Boolean(
        verificationToken &&
        formData.email.trim().toLowerCase() === otpVerifiedEmail
    );

    const isStep1Valid = useMemo(() => {
        const fieldsPass = STEP1_FIELDS.every(field => !validateField(field, formData[field], formData));
        return fieldsPass && emailStatus !== 'taken' && emailStatus !== 'checking' && isEmailOtpVerified;
    }, [formData, emailStatus, isEmailOtpVerified]);

    const isStep2Valid = useMemo(() => {
        const credsPass = STEP2_FIELDS.every(field => !validateField(field, formData[field], formData));
        return credsPass && usernameStatus === 'available';
    }, [formData, usernameStatus]);

    const isFormValid = isStep1Valid && isStep2Valid;

    const handleSendRegisterOtp = async () => {
        const emailErr = validateField('email', formData.email, formData);
        if (emailErr) {
            setErrors(prev => ({ ...prev, email: emailErr }));
            setTouched(prev => ({ ...prev, email: true }));
            return;
        }
        if (emailStatus === 'taken' || emailStatus === 'checking') return;

        setOtpSending(true);
        setOtpError('');
        setOtpMessage('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/send-register-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: formData.email.trim(),
                    name: formData.name.trim()
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setOtpSent(true);
                setOtpCode('');
                setOtpCooldown(data.cooldownSeconds || 45);
                setOtpMessage(data.message || 'Verification OTP sent to your email.');
            } else {
                if (data.retryAfterSeconds) setOtpCooldown(data.retryAfterSeconds);
                setOtpError(data.error || 'Failed to send OTP.');
            }
        } catch {
            setOtpError('Network error while sending OTP. Please try again.');
        } finally {
            setOtpSending(false);
        }
    };

    const handleVerifyRegisterOtp = async () => {
        if (otpCode.length !== 6) {
            setOtpError('Please enter the 6-digit OTP.');
            return;
        }
        setOtpVerifying(true);
        setOtpError('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/verify-register-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: formData.email.trim(),
                    otp: otpCode
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.verificationToken) {
                setVerificationToken(data.verificationToken);
                setOtpVerifiedEmail(formData.email.trim().toLowerCase());
                setOtpMessage(data.message || 'Email verified successfully.');
                setOtpError('');
            } else {
                setOtpError(data.error || 'Invalid or expired OTP.');
            }
        } catch {
            setOtpError('Network error while verifying OTP.');
        } finally {
            setOtpVerifying(false);
        }
    };

    const handleNextStep = () => {
        const newErrors = {};
        const newTouched = {};
        STEP1_FIELDS.forEach(field => {
            newTouched[field] = true;
            const err = validateField(field, formData[field], formData);
            if (err) newErrors[field] = err;
        });
        if (!isEmailOtpVerified) {
            setOtpError('Please verify your email with the 6-digit OTP before continuing.');
        }
        setTouched(prev => ({ ...prev, ...newTouched }));
        setErrors(prev => ({ ...prev, ...newErrors }));
        if (Object.keys(newErrors).length === 0 && isEmailOtpVerified) {
            setSubmitError('');
            setStep(2);
        }
    };

    const validateForm = () => {
        const allFields = [
            'name', 'email', 'phone', 'linkedin', 'company',
            'role', 'experience', 'skills', 'education', 'bio',
            'username', 'password', 'confirmPassword'
        ];
        const newErrors = {};
        const newTouched = {};
        allFields.forEach(field => {
            newTouched[field] = true;
            const err = validateField(field, formData[field], formData);
            if (err) newErrors[field] = err;
        });
        if (!newErrors.username && usernameStatus !== 'available') {
            newErrors.username = usernameStatus === 'taken'
                ? 'Username is already taken'
                : 'Please wait for username availability check';
        }
        setTouched(prev => ({ ...prev, ...newTouched }));
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        const updatedData = { ...formData, [name]: value };
        setFormData(updatedData);
        setSubmitError('');
        setTouched(prev => ({ ...prev, [name]: true }));

        if (name === 'email' && value.trim().toLowerCase() !== otpVerifiedEmail) {
            setVerificationToken('');
            setOtpVerifiedEmail('');
            setOtpSent(false);
            setOtpCode('');
            setOtpError('');
            setOtpMessage('');
        }

        setErrors(prev => {
            const next = { ...prev };
            const fieldErr = validateField(name, value, updatedData);
            if (fieldErr) next[name] = fieldErr;
            else delete next[name];

            // Revalidate confirmPassword whenever original password changes
            if (name === 'password' && (touched.confirmPassword || updatedData.confirmPassword)) {
                const confirmErr = validateField('confirmPassword', updatedData.confirmPassword, updatedData);
                if (confirmErr) next.confirmPassword = confirmErr;
                else delete next.confirmPassword;
            }
            return next;
        });
    };

    const handleBlur = (e) => {
        const { name, value } = e.target;
        setTouched(prev => ({ ...prev, [name]: true }));
        const fieldErr = validateField(name, value, formData);
        setErrors(prev => {
            const next = { ...prev };
            if (fieldErr) next[name] = fieldErr;
            else if (name === 'username' && usernameStatus === 'taken') next.username = 'Username is already taken';
            else delete next[name];
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError('');

        if (!validateForm()) return;

        setIsSubmitting(true);
        try {
            const payload = {
                ...formData,
                name: formData.name.trim(),
                email: formData.email.trim(),
                phone: formData.phone.trim(),
                company: formData.company.trim(),
                role: formData.role.trim(),
                experience: formData.experience.trim(),
                linkedin: formData.linkedin.trim(),
                skills: normalizeSkillsList(formData.skills).join(', '),
                bio: formData.bio.trim(),
                education: formData.education.trim(),
                username: formData.username.trim(),
                verificationToken
            };
            const response = await fetch(`${API_BASE_URL}/api/mentors/apply`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            });

            if (response.ok) {
                setIsSuccess(true);
                setTimeout(() => {
                    onClose();
                }, 2500);
            } else {
                const errorData = await response.json().catch(() => ({}));
                if (errorData.errors && typeof errorData.errors === 'object') {
                    setErrors(prev => ({ ...prev, ...errorData.errors }));
                }
                const backendError = errorData.error || 'There was an issue submitting your application.';

                if (backendError.toLowerCase().includes('username')) {
                    setUsernameStatus('taken');
                    setUsernameStatusMsg(backendError);
                    setErrors(prev => ({ ...prev, username: backendError }));
                } else if (backendError.toLowerCase().includes('email')) {
                    setErrors(prev => ({ ...prev, email: backendError }));
                } else if (backendError.toLowerCase().includes('phone')) {
                    setErrors(prev => ({ ...prev, phone: backendError }));
                } else if (backendError.toLowerCase().includes('password')) {
                    setErrors(prev => ({ ...prev, password: backendError }));
                }
                setSubmitError(backendError);
            }
        } catch (error) {
            console.error('Error applying as mentor:', error);
            setSubmitError('A network error occurred. Please check your connection and try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="rm-overlay" onClick={onClose}>
            <div className="rm-modal-unified" onClick={e => e.stopPropagation()}>
                <button className="rm-close-btn-unified" onClick={onClose}>✕</button>

                {isSuccess ? (
                    <div className="rm-success-state">
                        <div className="rm-success-icon">🎉</div>
                        <h2>Application Received!</h2>
                        <p>Thank you for your interest in becoming a mentor. Our team will review your profile and reach out to you shortly.</p>
                    </div>
                ) : (
                    <>
                        <div className="rm-header">
                            <h2>Join as a <span style={{ color: '#0ea5e9' }}>Mentor</span></h2>
                            <div className="rm-step-indicator">
                                <span className={`rm-step-pill ${step === 1 ? 'active' : 'completed'}`}>
                                    {step > 1 ? '✓' : '1'} Profile Details
                                </span>
                                <span className="rm-step-divider"></span>
                                <span className={`rm-step-pill ${step === 2 ? 'active' : ''}`}>
                                    2 Login Credentials
                                </span>
                            </div>
                        </div>

                        {step === 1 && (
                            <div className="rm-already-mentor-banner">
                                <div className="rm-already-mentor-left">
                                    <div>
                                        <div className="rm-already-mentor-title">
                                            <span className="rm-already-mentor-emoji">⚡</span> Already a Mentor?
                                        </div>
                                        <div className="rm-already-mentor-sub">Log in to your mentor dashboard</div>
                                    </div>
                                </div>
                                <button type="button" onClick={() => { onClose(); if(onLoginClick) onLoginClick(); }} className="rm-mentor-login-btn" style={{border: 'none', cursor: 'pointer'}}>
                                    Login Here →
                                </button>
                            </div>
                        )}

                        <form className="rm-form" onSubmit={handleSubmit} noValidate>
                            {step === 1 && (
                                <>
                                            <div className="rm-form-grid">
                                        <div className="rm-form-group">
                                            <label>Full Name *</label>
                                            <input type="text" name="name" required placeholder="John Doe" value={formData.name} onChange={handleChange} onBlur={handleBlur} className={errors.name ? 'input-error' : ''} />
                                            {errors.name && <div className="rm-error-msg">{errors.name}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Email Address *</label>
                                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                                <input
                                                    type="email"
                                                    name="email"
                                                    required
                                                    placeholder="john@example.com"
                                                    value={formData.email}
                                                    onChange={handleChange}
                                                    onBlur={handleBlur}
                                                    className={errors.email ? 'input-error' : (isEmailOtpVerified ? 'input-success' : '')}
                                                    style={{ flex: 1, minWidth: 0 }}
                                                />
                                                {!isEmailOtpVerified && (
                                                    <button
                                                        type="button"
                                                        onClick={handleSendRegisterOtp}
                                                        disabled={otpSending || otpCooldown > 0 || !formData.email.trim() || Boolean(validateField('email', formData.email, formData)) || emailStatus === 'taken' || emailStatus === 'checking'}
                                                        style={{
                                                            padding: '0 12px',
                                                            height: '42px',
                                                            borderRadius: '10px',
                                                            border: 'none',
                                                            background: (otpSending || otpCooldown > 0 || Boolean(validateField('email', formData.email, formData)) || emailStatus === 'taken' || emailStatus === 'checking') ? '#cbd5e1' : '#0ea5e9',
                                                            color: '#fff',
                                                            fontWeight: 600,
                                                            fontSize: '0.82rem',
                                                            whiteSpace: 'nowrap',
                                                            cursor: (otpSending || otpCooldown > 0) ? 'not-allowed' : 'pointer'
                                                        }}
                                                    >
                                                        {otpSending ? 'Sending...' : otpCooldown > 0 ? `Resend (${otpCooldown}s)` : otpSent ? 'Resend OTP' : 'Send OTP'}
                                                    </button>
                                                )}
                                            </div>
                                            {errors.email ? (
                                                <div className="rm-error-msg">{errors.email}</div>
                                            ) : emailStatus === 'checking' ? (
                                                <div className="rm-status-msg checking">⏳ {emailStatusMsg}</div>
                                            ) : isEmailOtpVerified ? (
                                                <div className="rm-status-msg available" style={{ color: '#059669', fontSize: '0.82rem', fontWeight: 600, marginTop: '4px' }}>✓ Email verified via OTP</div>
                                            ) : null}

                                            {otpSent && !isEmailOtpVerified && (
                                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px' }}>
                                                    <input
                                                        type="text"
                                                        inputMode="numeric"
                                                        maxLength={6}
                                                        placeholder="Enter 6-digit OTP"
                                                        value={otpCode}
                                                        onChange={(e) => {
                                                            setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                                                            setOtpError('');
                                                        }}
                                                        style={{ flex: 1, letterSpacing: '3px', textAlign: 'center', fontWeight: 700 }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleVerifyRegisterOtp}
                                                        disabled={otpVerifying || otpCode.length !== 6}
                                                        style={{
                                                            padding: '0 14px',
                                                            height: '42px',
                                                            borderRadius: '10px',
                                                            border: 'none',
                                                            background: (otpVerifying || otpCode.length !== 6) ? '#cbd5e1' : '#10b981',
                                                            color: '#fff',
                                                            fontWeight: 600,
                                                            fontSize: '0.82rem',
                                                            whiteSpace: 'nowrap',
                                                            cursor: (otpVerifying || otpCode.length !== 6) ? 'not-allowed' : 'pointer'
                                                        }}
                                                    >
                                                        {otpVerifying ? 'Verifying...' : 'Verify OTP'}
                                                    </button>
                                                </div>
                                            )}
                                            {otpMessage && !isEmailOtpVerified && !otpError && (
                                                <div style={{ color: '#0284c7', fontSize: '0.78rem', marginTop: '4px', fontWeight: 500 }}>{otpMessage}</div>
                                            )}
                                            {otpError && (
                                                <div className="rm-error-msg">{otpError}</div>
                                            )}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Phone Number *</label>
                                            <input type="tel" name="phone" required placeholder="+91 9876543210" value={formData.phone} onChange={handleChange} onBlur={handleBlur} className={errors.phone ? 'input-error' : ''} />
                                            {errors.phone && <div className="rm-error-msg">{errors.phone}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>LinkedIn Profile URL *</label>
                                            <input type="url" name="linkedin" required placeholder="https://linkedin.com/in/johndoe" value={formData.linkedin} onChange={handleChange} onBlur={handleBlur} className={errors.linkedin ? 'input-error' : ''} />
                                            {errors.linkedin && <div className="rm-error-msg">{errors.linkedin}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Current Company *</label>
                                            <input type="text" name="company" required placeholder="Google, Microsoft, etc." value={formData.company} onChange={handleChange} onBlur={handleBlur} className={errors.company ? 'input-error' : ''} />
                                            {errors.company && <div className="rm-error-msg">{errors.company}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Job Title/Role *</label>
                                            <input type="text" name="role" required placeholder="Senior Software Engineer" value={formData.role} onChange={handleChange} onBlur={handleBlur} className={errors.role ? 'input-error' : ''} />
                                            {errors.role && <div className="rm-error-msg">{errors.role}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Years of Experience *</label>
                                            <input type="text" inputMode="decimal" name="experience" required placeholder="e.g. 5 or 2.5" value={formData.experience} onChange={handleChange} onBlur={handleBlur} className={errors.experience ? 'input-error' : ''} />
                                            {errors.experience && <div className="rm-error-msg">{errors.experience}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Expertise/Skills (comma separated) *</label>
                                            <input type="text" name="skills" required placeholder="React, Node.js, System Design" value={formData.skills} onChange={handleChange} onBlur={handleBlur} className={errors.skills ? 'input-error' : ''} />
                                            {errors.skills && <div className="rm-error-msg">{errors.skills}</div>}
                                        </div>
                                        <div className="rm-form-group">
                                            <label>Education / Degree *</label>
                                            <input type="text" name="education" required placeholder="B.Tech in Computer Science / MBA, etc." value={formData.education} onChange={handleChange} onBlur={handleBlur} className={errors.education ? 'input-error' : ''} />
                                            {errors.education && <div className="rm-error-msg">{errors.education}</div>}
                                        </div>
                                    </div>

                            <div className="rm-form-group rm-full-width">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <label>Short Bio *</label>
                                    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: formData.bio.trim().length >= 50 && formData.bio.trim().length <= 500 ? '#059669' : '#64748b' }}>
                                        {formData.bio.trim().length} / 500 (min 50)
                                    </span>
                                </div>
                                <textarea name="bio" required placeholder="Tell us a bit about your journey and what you can help mentees with..." rows="3" value={formData.bio} onChange={handleChange} onBlur={handleBlur} className={errors.bio ? 'input-error' : ''}></textarea>
                                {errors.bio && <div className="rm-error-msg">{errors.bio}</div>}
                            </div>

                            <div className="rm-form-actions">
                                <button type="button" className="rm-cancel-btn" onClick={onClose}>Cancel</button>
                                <button type="button" className="rm-submit-btn" onClick={handleNextStep} disabled={!isStep1Valid}>
                                    Next →
                                </button>
                            </div>
                                </>
                            )}

                            {step === 2 && (
                                <>
                            <div className="rm-credentials-section">
                                <div className="rm-credentials-title">🔐 Create Login Credentials</div>
                                <div className="rm-credentials-sub">You'll use these to log in once your application is approved</div>
                                <div className="rm-form-grid">
                                    <div className="rm-form-group">
                                        <label>Username *</label>
                                        <input
                                            type="text"
                                            name="username"
                                            required
                                            placeholder="e.g. john_123"
                                            value={formData.username}
                                            onChange={handleChange}
                                            onBlur={handleBlur}
                                            autoComplete="username"
                                            className={errors.username ? 'input-error' : (usernameStatus === 'available' ? 'input-success' : '')}
                                        />
                                        {errors.username ? (
                                            <div className="rm-error-msg">{errors.username}</div>
                                        ) : usernameStatus === 'checking' ? (
                                            <div className="rm-status-msg checking">⏳ {usernameStatusMsg}</div>
                                        ) : usernameStatus === 'available' ? (
                                            <div className="rm-status-msg available">✓ {usernameStatusMsg}</div>
                                        ) : usernameStatus === 'error' ? (
                                            <div className="rm-status-msg error">⚠ {usernameStatusMsg}</div>
                                        ) : null}
                                    </div>
                                    <div className="rm-form-group hide-on-mobile"></div>
                                    <div className="rm-form-group">
                                        <label>Password *</label>
                                        <div className="rm-password-wrapper">
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                name="password"
                                                required
                                                placeholder="Enter a strong password"
                                                value={formData.password}
                                                onChange={handleChange}
                                                onFocus={() => setIsPasswordFocused(true)}
                                                onBlur={(e) => {
                                                    setIsPasswordFocused(false);
                                                    handleBlur(e);
                                                }}
                                                autoComplete="new-password"
                                                className={errors.password ? 'input-error' : ''}
                                            />
                                            <button
                                                type="button"
                                                className="rm-toggle-pw-btn"
                                                onClick={() => setShowPassword(v => !v)}
                                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                title={showPassword ? 'Hide password' : 'Show password'}
                                            >
                                                <PasswordEyeIcon visible={showPassword} />
                                            </button>
                                        </div>
                                        {errors.password && <div className="rm-error-msg">{errors.password}</div>}
                                    </div>
                                    <div className="rm-form-group">
                                        <label>Confirm Password *</label>
                                        <div className="rm-password-wrapper">
                                            <input
                                                type={showConfirmPassword ? 'text' : 'password'}
                                                name="confirmPassword"
                                                required
                                                placeholder="Re-enter password"
                                                value={formData.confirmPassword}
                                                onChange={handleChange}
                                                onBlur={handleBlur}
                                                autoComplete="new-password"
                                                className={errors.confirmPassword ? 'input-error' : (formData.confirmPassword && formData.confirmPassword === formData.password ? 'input-success' : '')}
                                            />
                                            <button
                                                type="button"
                                                className="rm-toggle-pw-btn"
                                                onClick={() => setShowConfirmPassword(v => !v)}
                                                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                                                title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                                            >
                                                <PasswordEyeIcon visible={showConfirmPassword} />
                                            </button>
                                        </div>
                                        {errors.confirmPassword ? (
                                            <div className="rm-error-msg">{errors.confirmPassword}</div>
                                        ) : formData.confirmPassword && formData.confirmPassword === formData.password ? (
                                            <div className="rm-status-msg available">✓ Passwords match</div>
                                        ) : null}
                                    </div>
                                </div>

                                {(isPasswordFocused || formData.password.length > 0) && (
                                    <div className="rm-pw-checklist">
                                        <span className={`rm-pw-rule ${passwordChecks.length ? 'met' : ''}`}>
                                            {passwordChecks.length ? '✓' : '○'} 8+ characters
                                        </span>
                                        <span className={`rm-pw-rule ${passwordChecks.uppercase ? 'met' : ''}`}>
                                            {passwordChecks.uppercase ? '✓' : '○'} 1 uppercase (A-Z)
                                        </span>
                                        <span className={`rm-pw-rule ${passwordChecks.lowercase ? 'met' : ''}`}>
                                            {passwordChecks.lowercase ? '✓' : '○'} 1 lowercase (a-z)
                                        </span>
                                        <span className={`rm-pw-rule ${passwordChecks.number ? 'met' : ''}`}>
                                            {passwordChecks.number ? '✓' : '○'} 1 number (0-9)
                                        </span>
                                        <span className={`rm-pw-rule ${passwordChecks.special ? 'met' : ''}`}>
                                            {passwordChecks.special ? '✓' : '○'} 1 special character
                                        </span>
                                        <span className={`rm-pw-rule ${passwordChecks.noWhitespace ? 'met' : ''}`}>
                                            {passwordChecks.noWhitespace ? '✓' : '○'} No spaces
                                        </span>
                                    </div>
                                )}
                            </div>

                            {submitError && (
                                <div className="rm-submit-error-banner" role="alert">
                                    ⚠ {submitError}
                                </div>
                            )}

                            <div className="rm-form-actions">
                                <button type="button" className="rm-cancel-btn" onClick={() => { setSubmitError(''); setStep(1); }} disabled={isSubmitting}>← Back</button>
                                <button type="submit" className="rm-submit-btn" disabled={isSubmitting || !isFormValid}>
                                    {isSubmitting ? 'Submitting...' : 'Submit Application'}
                                </button>
                            </div>
                                </>
                            )}
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}

export default RegisterMentorModal;
