import React, { useState, useEffect } from 'react';
import './AdminLogin.css'; // Reusing the admin styling
import { API_BASE_URL } from './config';

function MentorLogin({ onLoginSuccess, onBack }) {
    const [view, setView] = useState('login'); // login, forgot, verify, reset
    const [credentials, setCredentials] = useState({ username: '', password: '' });
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // Reset Flow state
    const [forgotEmail, setForgotEmail] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [resetToken, setResetToken] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [cooldown, setCooldown] = useState(0);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setInterval(() => {
            setCooldown(prev => (prev > 1 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [cooldown]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setCredentials(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/mentors/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(credentials)
            });

            const data = await response.json();

            if (response.ok) {
                localStorage.removeItem('mentorProfileCache');
                localStorage.setItem('mentorToken', data.token);
                localStorage.setItem('mentorUsername', data.username);
                localStorage.setItem('mentorId', data.id);
                onLoginSuccess(data);
            } else {
                setError(data.error || 'Invalid credentials or application still pending.');
            }
        } catch (err) {
            setError('Server error. Please try again later.');
        } finally {
            setLoading(false);
        }
    };

    const handleSendCode = async (e) => {
        if (e) e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: forgotEmail })
            });
            const data = await res.json();
            if (res.ok) {
                setMessage(data.message);
                setCooldown(data.cooldownSeconds || 45);
                setResetCode('');
                setResetToken('');
                setView('verify');
            } else {
                if (data.retryAfterSeconds) {
                    setCooldown(data.retryAfterSeconds);
                }
                setError(data.error || 'Failed to send code.');
            }
        } catch (err) {
            setError('Failed to send code.');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyCode = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/verify-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: forgotEmail, code: resetCode })
            });
            const data = await res.json();
            if (res.ok) {
                setResetToken(data.resetToken || '');
                setMessage(data.message || 'OTP verified.');
                setView('reset');
            } else {
                setError(data.error || 'Verification failed.');
            }
        } catch (err) {
            setError('Verification failed.');
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/mentors/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: forgotEmail, resetToken, password: newPassword })
            });
            const data = await res.json();
            if (res.ok) {
                setMessage(data.message);
                setResetToken('');
                setResetCode('');
                setNewPassword('');
                setView('login');
                setCredentials({ username: forgotEmail, password: '' });
            } else {
                setError(data.error || 'Reset failed.');
            }
        } catch (err) {
            setError('Reset failed.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="admin-login-container mentor-portal-bg">
            <div className="admin-login-box">
                <button className="back-home-btn" onClick={onBack}>← Back to Home</button>
                
                {view === 'login' && (
                    <>
                        <h2>Mentor Portal Login</h2>
                        <form onSubmit={handleSubmit}>
                            {message && <div style={{color: '#16a34a', marginBottom: '1rem', fontWeight: '600'}}>{message}</div>}
                            {error && <div className="error-message">{error}</div>}

                            <div className="form-group">
                                <label>Username or Email</label>
                                <input
                                    type="text"
                                    name="username"
                                    value={credentials.username}
                                    onChange={handleChange}
                                    required
                                    placeholder="Enter username or email"
                                />
                            </div>

                            <div className="form-group" style={{ marginBottom: '5px' }}>
                                <label>Password</label>
                                <div className="password-input-wrapper">
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        name="password"
                                        value={credentials.password}
                                        onChange={handleChange}
                                        required
                                        placeholder="Enter password"
                                    />
                                    <button 
                                        type="button" 
                                        className="password-toggle"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                    >
                                        {showPassword ? (
                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                        ) : (
                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                                        )}
                                    </button>
                                </div>
                            </div>
                            
                            <div style={{ textAlign: 'right', marginBottom: '1.5rem' }}>
                                <button 
                                    type="button" 
                                    onClick={() => { setView('forgot'); setError(''); setMessage(''); }}
                                    style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer', padding: 0 }}
                                >
                                    Forgot Password?
                                </button>
                            </div>

                            <button type="submit" className="submit-btn" disabled={loading}>
                                {loading ? 'Logging in...' : 'Log In'}
                            </button>
                        </form>
                    </>
                )}

                {view === 'forgot' && (
                    <>
                        <h2>Forgot Password</h2>
                        <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Enter your email to receive a reset code.</p>
                        <form onSubmit={handleSendCode}>
                            {error && <div className="error-message">{error}</div>}
                            <div className="form-group">
                                <label>Registered Email</label>
                                <input
                                    type="email"
                                    value={forgotEmail}
                                    onChange={(e) => setForgotEmail(e.target.value)}
                                    required
                                    placeholder="Enter your email"
                                />
                            </div>
                            <button type="submit" className="submit-btn" disabled={loading}>
                                {loading ? 'Sending...' : 'Send Reset Code'}
                            </button>
                            <button type="button" onClick={() => setView('login')} style={{ width: '100%', marginTop: '1rem', background: 'none', border: 'none', color: '#64748b', fontWeight: '600', cursor: 'pointer' }}>
                                Back to Login
                            </button>
                        </form>
                    </>
                )}

                {view === 'verify' && (
                    <>
                        <h2>Enter Code</h2>
                        <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '1.5rem' }}>We sent a 6-digit code to {forgotEmail}</p>
                        <form onSubmit={handleVerifyCode}>
                            {message && <div style={{color: '#16a34a', marginBottom: '1rem'}}>{message}</div>}
                            {error && <div className="error-message">{error}</div>}
                            <div className="form-group">
                                <label>Reset Code (OTP)</label>
                                <input
                                    type="text"
                                    value={resetCode}
                                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    required
                                    placeholder="Enter 6-digit OTP"
                                    maxLength="6"
                                    style={{ letterSpacing: '4px', textAlign: 'center', fontWeight: '700' }}
                                />
                            </div>
                            <button type="submit" className="submit-btn" disabled={loading || resetCode.length !== 6}>
                                {loading ? 'Checking...' : 'Verify OTP'}
                            </button>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', gap: '8px' }}>
                                <button
                                    type="button"
                                    onClick={handleSendCode}
                                    disabled={loading || cooldown > 0}
                                    style={{ background: 'none', border: 'none', color: cooldown > 0 ? '#94a3b8' : '#2563eb', fontWeight: '600', cursor: cooldown > 0 ? 'not-allowed' : 'pointer' }}
                                >
                                    {cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}
                                </button>
                                <button type="button" onClick={() => setView('forgot')} style={{ background: 'none', border: 'none', color: '#64748b', fontWeight: '600', cursor: 'pointer' }}>
                                    Re-enter Email
                                </button>
                            </div>
                        </form>
                    </>
                )}

                {view === 'reset' && (
                    <>
                        <h2>Reset Password</h2>
                        <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '1.5rem' }}>Create a new strong password for your account.</p>
                        <form onSubmit={handleResetPassword}>
                            {error && <div className="error-message">{error}</div>}
                            <div className="form-group">
                                <label>New Password</label>
                                <div className="password-input-wrapper">
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        required
                                        placeholder="Enter new password"
                                    />
                                    <button 
                                        type="button" 
                                        className="password-toggle"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                    >
                                        {showPassword ? (
                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                        ) : (
                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                                        )}
                                    </button>
                                </div>
                            </div>
                            <button type="submit" className="submit-btn" disabled={loading}>
                                {loading ? 'Resetting...' : 'Change Password'}
                            </button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}

export default MentorLogin;
