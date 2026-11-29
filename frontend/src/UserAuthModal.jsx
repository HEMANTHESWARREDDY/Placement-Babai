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

    // OTP state
    const [verifyEmail, setVerifyEmail] = useState('');
    const [otp, setOtp] = useState('');

    // Shared feedback
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [bannerError, setBannerError] = useState('');
    const [bannerSuccess, setBannerSuccess] = useState('');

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
                    setErrors(prev => {
                        if (!prev.email) return prev;
                        const next = { ...prev };
                        delete next.email;
                        return next;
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
    }, [regData.email, mode]);

    const passwordChecks = useMemo(() => getPasswordChecks(regData.password), [regData.password]);

    const isRegisterValid = useMemo(() => {
        const fields = ['fullName', 'username', 'email', 'phoneNumber', 'password', 'confirmPassword'];
        const allPass = fields.every(f => !validateRegField(f, regData[f], regData));
        return allPass && usernameStatus === 'available' && emailStatus === 'available';
    }, [regData, usernameStatus, emailStatus]);

    const handleRegChange = (e) => {
        const { name, value } = e.target;
        const updated = { ...regData, [name]: value };
        setRegData(updated);
        setBannerError('');
        setTouched(prev => ({ ...prev, [name]: true }));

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
                confirmPassword: regData.confirmPassword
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

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setBannerError('');
        setBannerSuccess('');
        if (!/^\d{6}$/.test(otp.trim())) {
            setBannerError('Please enter a valid 6-digit OTP code');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: verifyEmail, otp: otp.trim() })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.token) {
                onLoginSuccess({ token: data.token, ...data.user });
            } else {
                setBannerError(data.error || 'Invalid or expired OTP');
            }
        } catch {
            setBannerError('Network error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResendOtp = async () => {
        setBannerError('');
        setBannerSuccess('');
        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/users/resend-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: verifyEmail })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setBannerSuccess(data.message || 'A new OTP has been sent to your email.');
            } else {
                setBannerError(data.error || 'Could not resend OTP');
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
                    </h2>
                    <div className="ua-tabs">
                        <button
                            type="button"
                            className={`ua-tab ${mode === 'login' ? 'active' : ''}`}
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
                                <input
                                    type="email"
                                    name="email"
                                    placeholder="john@example.com"
                                    value={regData.email}
                                    onChange={handleRegChange}
                                    onBlur={handleRegBlur}
                                    autoComplete="email"
                                    className={errors.email ? 'input-error' : (emailStatus === 'available' ? 'input-success' : '')}
                                />
                                {errors.email ? (
                                    <div className="ua-error-msg">⚠ {errors.email}</div>
                                ) : emailStatus === 'checking' ? (
                                    <div className="ua-status-msg checking">⏳ {emailStatusMsg}</div>
                                ) : emailStatus === 'available' ? (
                                    <div className="ua-status-msg available">✓ {emailStatusMsg}</div>
                                ) : null}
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
