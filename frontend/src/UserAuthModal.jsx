import React, { useState, useEffect, useMemo, useRef } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { API_BASE_URL } from './config';
import './UserAuthModal.css';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[\p{L}\s\-']+$/u;

const getPasswordChecks = (password) => ({
    length: password.length >= 8 && password.length <= 64,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9\s]/.test(password),
    noWhitespace: password.length > 0 && !/\s/.test(password)
});

const isValidInternationalPhone = (raw) => {
    if (!raw || !raw.trim()) return false;
    const trimmed = raw.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return false;
    const parsed = parsePhoneNumberFromString(trimmed, trimmed.startsWith('+') ? undefined : 'IN');
    return Boolean(parsed && parsed.isValid());
};

const EyeIcon = ({ visible }) => visible ? (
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

function UserAuthModal({ onClose, onLoginSuccess, initialMode = 'login', promptMessage = '' }) {
    const [mode, setMode] = useState(initialMode); // 'login' | 'register'

    // Login state
    const [loginData, setLoginData] = useState({ usernameOrEmail: '', password: '' });
    const [showLoginPw, setShowLoginPw] = useState(false);

    // Register state
    const [regData, setRegData] = useState({
        fullName: '',
        username: '',
        email: '',
        phoneNumber: '',
        password: '',
        confirmPassword: ''
    });
    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});
    const [showRegPw, setShowRegPw] = useState(false);
    const [showRegConfirmPw, setShowRegConfirmPw] = useState(false);
    const [isPwFocused, setIsPwFocused] = useState(false);

    const [usernameStatus, setUsernameStatus] = useState('idle');
    const [usernameStatusMsg, setUsernameStatusMsg] = useState('');
    const usernameAbortRef = useRef(null);

    const [emailStatus, setEmailStatus] = useState('idle');
    const [emailStatusMsg, setEmailStatusMsg] = useState('');
    const emailAbortRef = useRef(null);

    // Registration Email OTP state
    const [regOtpSent, setRegOtpSent] = useState(false);
    const [regOtpCode, setRegOtpCode] = useState('');
    const [regOtpCooldown, setRegOtpCooldown] = useState(0);
    const [regOtpSending, setRegOtpSending] = useState(false);
    const [regOtpVerifying, setRegOtpVerifying] = useState(false);
    const [regOtpVerifiedEmail, setRegOtpVerifiedEmail] = useState('');
    const [verificationToken, setVerificationToken] = useState('');
    const [regOtpError, setRegOtpError] = useState('');
    const [regOtpMessage, setRegOtpMessage] = useState('');

    // Forgot / Reset Password state
    const [forgotEmail, setForgotEmail] = useState('');
    const [resetOtp, setResetOtp] = useState('');
    const [resetToken, setResetToken] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [showNewPw, setShowNewPw] = useState(false);
    const [forgotCooldown, setForgotCooldown] = useState(0);

    // Shared feedback
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [bannerError, setBannerError] = useState('');
    const [bannerSuccess, setBannerSuccess] = useState('');

    useEffect(() => {
        if (regOtpCooldown <= 0 && forgotCooldown <= 0) return;
        const timer = setInterval(() => {
            setRegOtpCooldown(prev => (prev > 1 ? prev - 1 : 0));
            setForgotCooldown(prev => (prev > 1 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [regOtpCooldown, forgotCooldown]);

    useEffect(() => {
        const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', handleKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handleKey);
            document.body.style.overflow = '';
        };
    }, [onClose]);

    const validateRegField = (name, value, currentData) => {
        const data = currentData || regData;
        const val = value !== undefined ? value : data[name];
        const trimmed = typeof val === 'string' ? val.trim() : '';

        switch (name) {
            case 'fullName':
                if (!trimmed) return 'Full name is required';
                if (trimmed.length < 3 || trimmed.length > 100) return 'Full name must be 3-100 characters';
                if (!NAME_REGEX.test(trimmed)) return 'Only letters, spaces, hyphens, and apostrophes are allowed';
                return '';
            case 'username':
                if (!trimmed) return 'Username is required';
                if (/\s/.test(val)) return 'Username cannot contain spaces';
                if (trimmed.length < 3 || trimmed.length > 20) return 'Username must be 3-20 characters';
                if (!USERNAME_REGEX.test(trimmed)) return 'Only letters, numbers, and underscores are allowed';
                return '';
            case 'email':
                if (!trimmed) return 'Email is required';
                if (trimmed.length > 254) return 'Email must not exceed 254 characters';
                if (!EMAIL_REGEX.test(trimmed)) return 'Invalid email format';
                return '';
            case 'phoneNumber':
                if (!trimmed) return 'Phone number is required';
                if (!isValidInternationalPhone(trimmed)) {
                    return 'Enter a valid 7-15 digit phone number (include country code e.g. +91)';
                }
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

    // Debounced username check
    useEffect(() => {
        if (mode !== 'register') return;
        const raw = regData.username;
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
        setUsernameStatusMsg('Checking availability...');
        const timer = setTimeout(async () => {
            if (usernameAbortRef.current) usernameAbortRef.current.abort();
            const controller = new AbortController();
            usernameAbortRef.current = controller;
            try {
                const res = await fetch(
                    `${API_BASE_URL}/api/users/check-username?username=${encodeURIComponent(trimmed)}`,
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
                setUsernameStatusMsg('Could not verify username');
            }
        }, 350);

        return () => {
            clearTimeout(timer);
            if (usernameAbortRef.current) usernameAbortRef.current.abort();
        };
    }, [regData.username, mode]);

    // Debounced email check
    useEffect(() => {
        if (mode !== 'register') return;
        const trimmed = regData.email.trim();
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
                    `${API_BASE_URL}/api/users/check-email?email=${encodeURIComponent(trimmed)}`,
                    { signal: controller.signal }
                );
                const data = await res.json();
                if (res.ok && data.available) {
                    setEmailStatus('available');
                    setEmailStatusMsg('Email is available');
                    setBannerError(prev => prev && prev.toLowerCase().includes('already in use') ? '' : prev);
                    setErrors(prev => {
                        if (!prev.email) return prev;
                        const next = { ...prev };
                        delete next.email;
                        return next;
                    });
                } else {
                    setEmailStatus('taken');
                    const msg = data.message || 'This email is already in use — an account is already created with this email.';
                    setEmailStatusMsg(msg);
                    setBannerError(msg);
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
    }, [regData.email, mode]);

    const passwordChecks = useMemo(() => getPasswordChecks(regData.password), [regData.password]);

    const isEmailOtpVerified = Boolean(
        verificationToken &&
        regData.email.trim().toLowerCase() === regOtpVerifiedEmail
    );

    const isRegisterValid = useMemo(() => {
        const fields = ['fullName', 'username', 'email', 'phoneNumber', 'password', 'confirmPassword'];
        const allPass = fields.every(f => !validateRegField(f, regData[f], regData));
        return allPass && usernameStatus === 'available' && emailStatus === 'available' && isEmailOtpVerified;
    }, [regData, usernameStatus, emailStatus, isEmailOtpVerified]);

    const handleRegChange = (e) => {
        const { name, value } = e.target;
        const updated = { ...regData, [name]: value };
        setRegData(updated);
        setBannerError('');
        setTouched(prev => ({ ...prev, [name]: true }));

        if (name === 'email' && value.trim().toLowerCase() !== regOtpVerifiedEmail) {
            setVerificationToken('');
            setRegOtpVerifiedEmail('');
            setRegOtpSent(false);
            setRegOtpCode('');
            setRegOtpError('');
            setRegOtpMessage('');
        }

        setErrors(prev => {
            const next = { ...prev };
            const err = validateRegField(name, value, updated);
            if (err) next[name] = err;
            else delete next[name];

            if (name === 'password' && (touched.confirmPassword || updated.confirmPassword)) {
                const cErr = validateRegField('confirmPassword', updated.confirmPassword, updated);
                if (cErr) next.confirmPassword = cErr;
                else delete next.confirmPassword;
            }
            return next;
        });
    };

    const handleRegBlur = (e) => {
        const { name, value } = e.target;
        setTouched(prev => ({ ...prev, [name]: true }));
        const err = validateRegField(name, value, regData);
        setErrors(prev => {
            const next = { ...prev };
            if (err) next[name] = err;
            else if (name === 'username' && usernameStatus === 'taken') next.username = 'Username is already taken';
            else if (name === 'email' && emailStatus === 'taken') next.email = 'Email is already registered';
            else delete next[name];
            return next;
        });
    };

    const handleSendRegisterOtp = async () => {
        const emailErr = validateRegField('email', regData.email, regData);
        if (emailErr) {
            setErrors(prev => ({ ...prev, email: emailErr }));
            setTouched(prev => ({ ...prev, email: true }));
            return;
        }
        if (emailStatus !== 'available') return;

        setRegOtpSending(true);
        setRegOtpError('');
        setRegOtpMessage('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/send-register-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: regData.email.trim().toLowerCase(),
                    fullName: regData.fullName.trim()
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setRegOtpSent(true);
                setRegOtpCode('');
                setRegOtpCooldown(data.cooldownSeconds || 45);
                setRegOtpMessage(data.message || 'Verification OTP sent to your email.');
            } else {
                if (data.retryAfterSeconds) setRegOtpCooldown(data.retryAfterSeconds);
                setRegOtpError(data.error || 'Failed to send OTP.');
            }
        } catch {
            setRegOtpError('Network error while sending OTP.');
        } finally {
            setRegOtpSending(false);
        }
    };

    const handleVerifyRegisterOtp = async () => {
        if (regOtpCode.length !== 6) {
            setRegOtpError('Please enter the 6-digit OTP.');
            return;
        }
        setRegOtpVerifying(true);
        setRegOtpError('');
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/verify-register-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: regData.email.trim().toLowerCase(),
                    otp: regOtpCode
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.verificationToken) {
                setVerificationToken(data.verificationToken);
                setRegOtpVerifiedEmail(regData.email.trim().toLowerCase());
                setRegOtpMessage(data.message || 'Email verified successfully.');
                setRegOtpError('');
            } else {
                setRegOtpError(data.error || 'Invalid or expired OTP.');
            }
        } catch {
            setRegOtpError('Network error while verifying OTP.');
        } finally {
            setRegOtpVerifying(false);
        }
    };

    const handleRegisterSubmit = async (e) => {
        e.preventDefault();
        setBannerError('');
        setBannerSuccess('');
        if (!isRegisterValid) return;

        setIsSubmitting(true);
        try {
            const payload = {
                fullName: regData.fullName.trim(),
                username: regData.username.trim(),
                email: regData.email.trim().toLowerCase(),
                phoneNumber: regData.phoneNumber.trim(),
                password: regData.password,
                confirmPassword: regData.confirmPassword,
                verificationToken
            };
            const res = await fetch(`${API_BASE_URL}/api/users/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                if (data.token && data.user) {
                    onLoginSuccess?.({ token: data.token, ...data.user });
                    return;
                }
                setBannerSuccess(data.message || 'Account created! You can now sign in with your password.');
                setMode('login');
            } else {
                if (data.errors) setErrors(prev => ({ ...prev, ...data.errors }));
                setBannerError(data.error || 'Registration failed');
            }
        } catch {
            setBannerError('Network error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSendForgotOtp = async (e) => {
        if (e) e.preventDefault();
        setBannerError('');
        setBannerSuccess('');
        const email = forgotEmail.trim().toLowerCase();
        if (!EMAIL_REGEX.test(email)) {
            setBannerError('Please enter a valid email address');
            return;
        }
        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setForgotCooldown(data.cooldownSeconds || 45);
                setResetOtp('');
                setResetToken('');
                setBannerSuccess(data.message || 'If an account exists, a 6-digit OTP has been sent.');
                setMode('verify-reset');
            } else {
                if (data.retryAfterSeconds) setForgotCooldown(data.retryAfterSeconds);
                setBannerError(data.error || 'Failed to send reset OTP.');
            }
        } catch {
            setBannerError('Network error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleVerifyResetOtp = async (e) => {
        e.preventDefault();
        setBannerError('');
        setBannerSuccess('');
        if (!/^\d{6}$/.test(resetOtp.trim())) {
            setBannerError('Please enter a valid 6-digit OTP code');
            return;
        }
        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/verify-reset-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: forgotEmail.trim().toLowerCase(), otp: resetOtp.trim() })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.resetToken) {
                setResetToken(data.resetToken);
                setBannerSuccess(data.message || 'OTP verified. Please set your new password.');
                setMode('reset-pw');
            } else {
                setBannerError(data.error || 'Invalid or expired OTP');
            }
        } catch {
            setBannerError('Network error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResetPasswordSubmit = async (e) => {
        e.preventDefault();
        setBannerError('');
        setBannerSuccess('');
        const checks = getPasswordChecks(newPassword);
        if (!Object.values(checks).every(Boolean)) {
            setBannerError('Password must be 8+ chars with uppercase, lowercase, number, special char, and no spaces');
            return;
        }
        if (newPassword !== confirmNewPassword) {
            setBannerError('Passwords do not match');
            return;
        }
        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: forgotEmail.trim().toLowerCase(),
                    resetToken,
                    password: newPassword
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setResetToken('');
                setResetOtp('');
                setNewPassword('');
                setConfirmNewPassword('');
                setLoginData(p => ({ ...p, usernameOrEmail: forgotEmail.trim().toLowerCase(), password: '' }));
                setBannerSuccess(data.message || 'Password reset successfully! Please sign in.');
                setMode('login');
            } else {
                setBannerError(data.error || 'Password reset failed');
            }
        } catch {
            setBannerError('Network error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleLoginSubmit = async (e) => {
        e.preventDefault();
        setBannerError('');
        setBannerSuccess('');
        if (!loginData.usernameOrEmail.trim() || !loginData.password) {
            setBannerError('Username/email and password are required');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    usernameOrEmail: loginData.usernameOrEmail.trim(),
                    password: loginData.password
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.token) {
                onLoginSuccess({ token: data.token, ...data.user });
            } else if (data.requiresVerification && data.email) {
                setVerifyEmail(data.email);
                setBannerError(data.error || 'Please verify your email before logging in.');
                setPreviousMode('login');
                setMode('verify');
            } else {
                setBannerError(data.error || 'Invalid username/email or password');
            }
        } catch {
            setBannerError('Network error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="ua-overlay" onClick={onClose}>
            <div className={`ua-modal ${mode !== 'register' ? 'ua-modal-compact' : ''}`} onClick={(e) => e.stopPropagation()}>
                <button className="ua-close-btn" onClick={onClose} aria-label="Close">✕</button>

                <div className="ua-header">
                    <h2>
                        {mode === 'login' && <>User <span className="ua-accent">Login</span></>}
                        {mode === 'register' && <>Create <span className="ua-accent">User Account</span></>}
                        {(mode === 'forgot' || mode === 'verify-reset' || mode === 'reset-pw') && <>Reset <span className="ua-accent">Password</span></>}
                    </h2>
                    <div className="ua-tabs">
                        <button
                            type="button"
                            className={`ua-tab ${mode === 'login' || mode === 'forgot' || mode === 'verify-reset' || mode === 'reset-pw' ? 'active' : ''}`}
                            onClick={() => { setMode('login'); setBannerError(''); setBannerSuccess(''); }}
                        >
                            Login
                        </button>
                        <button
                            type="button"
                            className={`ua-tab ${mode === 'register' ? 'active' : ''}`}
                            onClick={() => { setMode('register'); setBannerError(''); setBannerSuccess(''); }}
                        >
                            Create Account
                        </button>
                    </div>
                </div>

                {promptMessage && (
                    <div className="ua-banner info" role="status">
                        🔒 {promptMessage}
                    </div>
                )}
                {bannerError && <div className="ua-banner error" role="alert">⚠ {bannerError}</div>}
                {bannerSuccess && <div className="ua-banner success" role="status">✓ {bannerSuccess}</div>}

                {mode === 'login' && (
                    <form className="ua-form" onSubmit={handleLoginSubmit} noValidate>
                        <div className="ua-field">
                            <label>Username or Email *</label>
                            <input
                                type="text"
                                placeholder="e.g. john_123 or john@example.com"
                                value={loginData.usernameOrEmail}
                                onChange={(e) => { setLoginData(p => ({ ...p, usernameOrEmail: e.target.value })); setBannerError(''); }}
                                autoComplete="username"
                            />
                        </div>
                        <div className="ua-field">
                            <label>Password *</label>
                            <div className="ua-pw-wrap">
                                <input
                                    type={showLoginPw ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    value={loginData.password}
                                    onChange={(e) => { setLoginData(p => ({ ...p, password: e.target.value })); setBannerError(''); }}
                                    autoComplete="current-password"
                                />
                                <button
                                    type="button"
                                    className="ua-pw-toggle"
                                    onClick={() => setShowLoginPw(v => !v)}
                                    aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                                >
                                    <EyeIcon visible={showLoginPw} />
                                </button>
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-6px', marginBottom: '6px' }}>
                            <button
                                type="button"
                                onClick={() => { setMode('forgot'); setBannerError(''); setBannerSuccess(''); }}
                                style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                            >
                                Forgot Password?
                            </button>
                        </div>
                        <button
                            type="submit"
                            className="ua-primary-btn"
                            disabled={isSubmitting || !loginData.usernameOrEmail.trim() || !loginData.password}
                        >
                            {isSubmitting ? 'Signing in...' : 'Sign In'}
                        </button>
                        {!promptMessage && (
                            <button
                                type="button"
                                className="ua-guest-btn"
                                onClick={onClose}
                            >
                                Continue as Guest
                            </button>
                        )}
                    </form>
                )}

                {mode === 'forgot' && (
                    <form className="ua-form" onSubmit={handleSendForgotOtp} noValidate>
                        <div className="ua-field">
                            <label>Registered Email Address *</label>
                            <input
                                type="email"
                                placeholder="john@example.com"
                                value={forgotEmail}
                                onChange={(e) => { setForgotEmail(e.target.value); setBannerError(''); }}
                                required
                            />
                        </div>
                        <button type="submit" className="ua-primary-btn" disabled={isSubmitting || !forgotEmail.trim()}>
                            {isSubmitting ? 'Sending OTP...' : 'Send Reset OTP'}
                        </button>
                        <button
                            type="button"
                            className="ua-guest-btn"
                            onClick={() => { setMode('login'); setBannerError(''); setBannerSuccess(''); }}
                        >
                            Back to Login
                        </button>
                    </form>
                )}

                {mode === 'verify-reset' && (
                    <form className="ua-form" onSubmit={handleVerifyResetOtp} noValidate>
                        <div className="ua-field">
                            <label>6-Digit OTP sent to {forgotEmail}</label>
                            <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                placeholder="Enter 6-digit OTP"
                                value={resetOtp}
                                onChange={(e) => { setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setBannerError(''); }}
                                style={{ letterSpacing: '4px', textAlign: 'center', fontWeight: 700, fontSize: '1.1rem' }}
                                required
                            />
                        </div>
                        <button type="submit" className="ua-primary-btn" disabled={isSubmitting || resetOtp.length !== 6}>
                            {isSubmitting ? 'Verifying...' : 'Verify OTP'}
                        </button>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                            <button
                                type="button"
                                onClick={handleSendForgotOtp}
                                disabled={isSubmitting || forgotCooldown > 0}
                                style={{ background: 'none', border: 'none', color: forgotCooldown > 0 ? '#94a3b8' : '#2563eb', fontWeight: 600, fontSize: '0.85rem', cursor: forgotCooldown > 0 ? 'not-allowed' : 'pointer' }}
                            >
                                {forgotCooldown > 0 ? `Resend OTP (${forgotCooldown}s)` : 'Resend OTP'}
                            </button>
                            <button
                                type="button"
                                onClick={() => { setMode('forgot'); setBannerError(''); setBannerSuccess(''); }}
                                style={{ background: 'none', border: 'none', color: '#64748b', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
                            >
                                Change Email
                            </button>
                        </div>
                    </form>
                )}

                {mode === 'reset-pw' && (
                    <form className="ua-form" onSubmit={handleResetPasswordSubmit} noValidate>
                        <div className="ua-field">
                            <label>New Password *</label>
                            <div className="ua-pw-wrap">
                                <input
                                    type={showNewPw ? 'text' : 'password'}
                                    placeholder="8+ chars, upper, lower, number, special"
                                    value={newPassword}
                                    onChange={(e) => { setNewPassword(e.target.value); setBannerError(''); }}
                                    required
                                />
                                <button
                                    type="button"
                                    className="ua-pw-toggle"
                                    onClick={() => setShowNewPw(v => !v)}
                                    aria-label={showNewPw ? 'Hide password' : 'Show password'}
                                >
                                    <EyeIcon visible={showNewPw} />
                                </button>
                            </div>
                        </div>
                        <div className="ua-field">
                            <label>Confirm New Password *</label>
                            <input
                                type={showNewPw ? 'text' : 'password'}
                                placeholder="Re-enter new password"
                                value={confirmNewPassword}
                                onChange={(e) => { setConfirmNewPassword(e.target.value); setBannerError(''); }}
                                required
                            />
                        </div>
                        <button type="submit" className="ua-primary-btn" disabled={isSubmitting || !newPassword || !confirmNewPassword}>
                            {isSubmitting ? 'Resetting...' : 'Reset Password'}
                        </button>
                    </form>
                )}

                {mode === 'register' && (
                    <form className="ua-form" onSubmit={handleRegisterSubmit} noValidate>
                        <div className="ua-grid">
                            <div className="ua-field">
                                <label>Full Name *</label>
                                <input
                                    type="text"
                                    name="fullName"
                                    placeholder="John Doe"
                                    value={regData.fullName}
                                    onChange={handleRegChange}
                                    onBlur={handleRegBlur}
                                    className={errors.fullName ? 'input-error' : ''}
                                />
                                {errors.fullName && <div className="ua-error-msg">⚠ {errors.fullName}</div>}
                            </div>

                            <div className="ua-field">
                                <label>Username *</label>
                                <input
                                    type="text"
                                    name="username"
                                    placeholder="e.g. john_123"
                                    value={regData.username}
                                    onChange={handleRegChange}
                                    onBlur={handleRegBlur}
                                    autoComplete="username"
                                    className={errors.username ? 'input-error' : (usernameStatus === 'available' ? 'input-success' : '')}
                                />
                                {errors.username ? (
                                    <div className="ua-error-msg">⚠ {errors.username}</div>
                                ) : usernameStatus === 'checking' ? (
                                    <div className="ua-status-msg checking">⏳ {usernameStatusMsg}</div>
                                ) : usernameStatus === 'available' ? (
                                    <div className="ua-status-msg available">✓ {usernameStatusMsg}</div>
                                ) : null}
                            </div>

                            <div className="ua-field">
                                <label>Email Address *</label>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                    <input
                                        type="email"
                                        name="email"
                                        placeholder="john@example.com"
                                        value={regData.email}
                                        onChange={handleRegChange}
                                        onBlur={handleRegBlur}
                                        autoComplete="email"
                                        className={errors.email ? 'input-error' : (isEmailOtpVerified ? 'input-success' : (emailStatus === 'available' ? 'input-success' : ''))}
                                        style={{ flex: 1, minWidth: 0 }}
                                    />
                                    {!isEmailOtpVerified && (
                                        <button
                                            type="button"
                                            onClick={handleSendRegisterOtp}
                                            disabled={regOtpSending || regOtpCooldown > 0 || emailStatus !== 'available'}
                                            style={{
                                                padding: '0 12px',
                                                height: '42px',
                                                borderRadius: '10px',
                                                border: 'none',
                                                background: (regOtpSending || regOtpCooldown > 0 || emailStatus !== 'available') ? '#cbd5e1' : '#2563eb',
                                                color: '#fff',
                                                fontWeight: 600,
                                                fontSize: '0.8rem',
                                                whiteSpace: 'nowrap',
                                                cursor: (regOtpSending || regOtpCooldown > 0 || emailStatus !== 'available') ? 'not-allowed' : 'pointer'
                                            }}
                                        >
                                            {regOtpSending ? 'Sending...' : regOtpCooldown > 0 ? `Resend (${regOtpCooldown}s)` : regOtpSent ? 'Resend OTP' : 'Send OTP'}
                                        </button>
                                    )}
                                </div>
                                {errors.email ? (
                                    <div className="ua-error-msg">
                                        ⚠ {errors.email}
                                        {emailStatus === 'taken' && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setLoginData(p => ({ ...p, usernameOrEmail: regData.email.trim() }));
                                                    setMode('login');
                                                    setBannerError('');
                                                    setBannerSuccess('This email already has an account. Please sign in below.');
                                                }}
                                                style={{
                                                    marginLeft: '8px',
                                                    background: 'none',
                                                    border: 'none',
                                                    color: '#2563eb',
                                                    fontWeight: 700,
                                                    textDecoration: 'underline',
                                                    cursor: 'pointer',
                                                    padding: 0
                                                }}
                                            >
                                                Login instead →
                                            </button>
                                        )}
                                    </div>
                                ) : emailStatus === 'checking' ? (
                                    <div className="ua-status-msg checking">⏳ {emailStatusMsg}</div>
                                ) : isEmailOtpVerified ? (
                                    <div className="ua-status-msg available">✓ Email verified via OTP</div>
                                ) : emailStatus === 'available' ? (
                                    <div className="ua-status-msg available">✓ {emailStatusMsg} — verify with OTP</div>
                                ) : null}

                                {regOtpSent && !isEmailOtpVerified && (
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px' }}>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={6}
                                            placeholder="6-digit OTP"
                                            value={regOtpCode}
                                            onChange={(e) => {
                                                setRegOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                                                setRegOtpError('');
                                            }}
                                            style={{ flex: 1, letterSpacing: '3px', textAlign: 'center', fontWeight: 700 }}
                                        />
                                        <button
                                            type="button"
                                            onClick={handleVerifyRegisterOtp}
                                            disabled={regOtpVerifying || regOtpCode.length !== 6}
                                            style={{
                                                padding: '0 12px',
                                                height: '42px',
                                                borderRadius: '10px',
                                                border: 'none',
                                                background: (regOtpVerifying || regOtpCode.length !== 6) ? '#cbd5e1' : '#10b981',
                                                color: '#fff',
                                                fontWeight: 600,
                                                fontSize: '0.8rem',
                                                whiteSpace: 'nowrap',
                                                cursor: (regOtpVerifying || regOtpCode.length !== 6) ? 'not-allowed' : 'pointer'
                                            }}
                                        >
                                            {regOtpVerifying ? 'Verifying...' : 'Verify OTP'}
                                        </button>
                                    </div>
                                )}
                                {regOtpMessage && !isEmailOtpVerified && !regOtpError && (
                                    <div style={{ color: '#2563eb', fontSize: '0.78rem', marginTop: '4px', fontWeight: 500 }}>{regOtpMessage}</div>
                                )}
                                {regOtpError && (
                                    <div className="ua-error-msg">⚠ {regOtpError}</div>
                                )}
                            </div>

                            <div className="ua-field">
                                <label>Phone Number *</label>
                                <input
                                    type="tel"
                                    name="phoneNumber"
                                    placeholder="+91 9876543210"
                                    value={regData.phoneNumber}
                                    onChange={handleRegChange}
                                    onBlur={handleRegBlur}
                                    autoComplete="tel"
                                    className={errors.phoneNumber ? 'input-error' : ''}
                                />
                                {errors.phoneNumber && <div className="ua-error-msg">⚠ {errors.phoneNumber}</div>}
                            </div>

                            <div className="ua-field">
                                <label>Password *</label>
                                <div className="ua-pw-wrap">
                                    <input
                                        type={showRegPw ? 'text' : 'password'}
                                        name="password"
                                        placeholder="Enter a strong password"
                                        value={regData.password}
                                        onChange={handleRegChange}
                                        onFocus={() => setIsPwFocused(true)}
                                        onBlur={(e) => { setIsPwFocused(false); handleRegBlur(e); }}
                                        autoComplete="new-password"
                                        className={errors.password ? 'input-error' : ''}
                                    />
                                    <button
                                        type="button"
                                        className="ua-pw-toggle"
                                        onClick={() => setShowRegPw(v => !v)}
                                        aria-label={showRegPw ? 'Hide password' : 'Show password'}
                                    >
                                        <EyeIcon visible={showRegPw} />
                                    </button>
                                </div>
                                {errors.password && <div className="ua-error-msg">⚠ {errors.password}</div>}
                            </div>

                            <div className="ua-field">
                                <label>Confirm Password *</label>
                                <div className="ua-pw-wrap">
                                    <input
                                        type={showRegConfirmPw ? 'text' : 'password'}
                                        name="confirmPassword"
                                        placeholder="Re-enter password"
                                        value={regData.confirmPassword}
                                        onChange={handleRegChange}
                                        onBlur={handleRegBlur}
                                        autoComplete="new-password"
                                        className={errors.confirmPassword ? 'input-error' : (regData.confirmPassword && regData.confirmPassword === regData.password ? 'input-success' : '')}
                                    />
                                    <button
                                        type="button"
                                        className="ua-pw-toggle"
                                        onClick={() => setShowRegConfirmPw(v => !v)}
                                        aria-label={showRegConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                                    >
                                        <EyeIcon visible={showRegConfirmPw} />
                                    </button>
                                </div>
                                {errors.confirmPassword ? (
                                    <div className="ua-error-msg">⚠ {errors.confirmPassword}</div>
                                ) : regData.confirmPassword && regData.confirmPassword === regData.password ? (
                                    <div className="ua-status-msg available">✓ Passwords match</div>
                                ) : null}
                            </div>
                        </div>

                        {(isPwFocused || regData.password.length > 0) && (
                            <div className="ua-pw-checklist">
                                <span className={`ua-pw-rule ${passwordChecks.length ? 'met' : ''}`}>
                                    {passwordChecks.length ? '✓' : '○'} 8+ characters
                                </span>
                                <span className={`ua-pw-rule ${passwordChecks.uppercase ? 'met' : ''}`}>
                                    {passwordChecks.uppercase ? '✓' : '○'} 1 uppercase (A-Z)
                                </span>
                                <span className={`ua-pw-rule ${passwordChecks.lowercase ? 'met' : ''}`}>
                                    {passwordChecks.lowercase ? '✓' : '○'} 1 lowercase (a-z)
                                </span>
                                <span className={`ua-pw-rule ${passwordChecks.number ? 'met' : ''}`}>
                                    {passwordChecks.number ? '✓' : '○'} 1 number (0-9)
                                </span>
                                <span className={`ua-pw-rule ${passwordChecks.special ? 'met' : ''}`}>
                                    {passwordChecks.special ? '✓' : '○'} 1 special character
                                </span>
                                <span className={`ua-pw-rule ${passwordChecks.noWhitespace ? 'met' : ''}`}>
                                    {passwordChecks.noWhitespace ? '✓' : '○'} No spaces
                                </span>
                            </div>
                        )}

                        <button
                            type="submit"
                            className="ua-primary-btn"
                            disabled={isSubmitting || !isRegisterValid}
                        >
                            {isSubmitting ? 'Creating Account...' : 'Create Account'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}

export default UserAuthModal;
