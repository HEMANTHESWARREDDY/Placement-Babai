import { useState, useEffect } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { format, parseISO } from 'date-fns';
import { API_BASE_URL } from './config';
import { 
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
    Legend, BarChart, Bar 
} from 'recharts';
import './AnalyticsDashboard.css';

function AnalyticsDashboard() {
    const [websiteStats, setWebsiteStats] = useState(() => {
        try {
            const raw = sessionStorage.getItem('analyticsWebsiteCache');
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && typeof parsed.activeUsers === 'number' ? parsed : null;
        } catch {
            return null;
        }
    });
    const [historicalStats, setHistoricalStats] = useState(() => {
        try {
            const raw = sessionStorage.getItem('analyticsHistoricalCache');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });
    const [activeDayData, setActiveDayData] = useState(() => {
        try {
            const raw = sessionStorage.getItem('analyticsHistoricalCache');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) && parsed.length > 0 ? parsed[0] : null;
        } catch {
            return null;
        }
    });
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [selectedMetric, setSelectedMetric] = useState('views');
    const [viewType, setViewType] = useState('grid'); // 'grid' or 'graph'
    const [loading, setLoading] = useState(() => !sessionStorage.getItem('analyticsHistoricalCache'));

    useEffect(() => {
        let cancelled = false;
        const token = localStorage.getItem('adminToken');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        Promise.all([
            fetch(`${API_BASE_URL}/api/analytics/website`, { headers }).then(res => (res.ok ? res.json() : null)).catch(() => null),
            fetch(`${API_BASE_URL}/api/analytics/historical`, { headers }).then(res => (res.ok ? res.json() : null)).catch(() => null)
        ]).then(([wData, hData]) => {
            if (cancelled) return;
            if (wData) {
                setWebsiteStats(wData);
                try { sessionStorage.setItem('analyticsWebsiteCache', JSON.stringify(wData)); } catch {}
            }
            if (Array.isArray(hData)) {
                setHistoricalStats(hData);
                if (hData.length > 0) {
                    const selectedStr = format(selectedDate, 'yyyy-MM-dd');
                    setActiveDayData(hData.find(d => d.date === selectedStr) || hData[0]);
                }
                try { sessionStorage.setItem('analyticsHistoricalCache', JSON.stringify(hData)); } catch {}
            }
            setLoading(false);
        });
        return () => { cancelled = true; };
    }, []);

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    };

    const handleDateChange = (date) => {
        if (!date) return;
        setSelectedDate(date);
        const selectedDateStr = format(date, 'yyyy-MM-dd');
        const found = historicalStats.find(stat => stat.date === selectedDateStr);
        setActiveDayData(found || null);
    };

    const minDate = historicalStats.length > 0 ? parseISO(historicalStats[historicalStats.length - 1].date) : new Date();
    const maxDate = historicalStats.length > 0 ? parseISO(historicalStats[0].date) : new Date();

    const renderMetricGrid = () => {
        let last1Hour, today, last7Days;

        if (selectedMetric === 'views') {
            last1Hour = websiteStats.last1Hour;
            today = websiteStats.today;
            last7Days = websiteStats.last7Days;
        } else if (selectedMetric === 'applies') {
            last1Hour = websiteStats.last1HourApplies;
            today = websiteStats.todayApplies;
            last7Days = websiteStats.last7DaysApplies;
        } else if (selectedMetric === 'jobs') {
            last1Hour = websiteStats.last1HourJobs;
            today = websiteStats.todayJobs;
            last7Days = websiteStats.last7DaysJobs;
        } else if (selectedMetric === 'mentors') {
            last1Hour = websiteStats.last1HourMentors;
            today = websiteStats.todayMentors;
            last7Days = websiteStats.last7DaysMentors;
        } else if (selectedMetric === 'mentorApplicants') {
            last1Hour = websiteStats.last1HourMentorApplicants;
            today = websiteStats.todayMentorApplicants;
            last7Days = websiteStats.last7DaysMentorApplicants;
        } else if (selectedMetric === 'sessions') {
            last1Hour = websiteStats.last1HourSessions;
            today = websiteStats.todaySessions;
            last7Days = websiteStats.last7DaysSessions;
        } else if (selectedMetric === 'joins') {
            last1Hour = websiteStats.last1HourSessionJoins;
            today = websiteStats.todaySessionJoins;
            last7Days = websiteStats.last7DaysSessionJoins;
        } else if (selectedMetric === 'users') {
            last1Hour = websiteStats.last1HourUsers;
            today = websiteStats.todayUsers;
            last7Days = websiteStats.last7DaysUsers;
        }

        return (
            <div className="stats-grid breakdown-grid" style={{ marginBottom: '2rem' }}>
                <div className="stat-card">
                    <h3>Last 1 Hour</h3>
                    <p>{last1Hour || 0}</p>
                </div>
                <div className="stat-card">
                    <h3>Today</h3>
                    <p>{today || 0}</p>
                </div>
                <div className="stat-card">
                    <h3>Last 7 Days</h3>
                    <p>{last7Days || 0}</p>
                </div>
            </div>
        );
    };

    const renderGraph = () => {
        if (!historicalStats || historicalStats.length === 0) return null;

        const chartData = [...historicalStats].reverse().map(day => ({
            name: new Date(day.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            views: day.views,
            applies: day.applies,
            jobs: day.jobsCreated,
            mentors: day.mentorsJoined,
            applicants: day.mentorApplicants,
            sessions: day.freeSessionsCreated,
            joins: day.sessionJoins,
            users: day.usersJoined || 0
        }));

        const metricMap = {
            views: { key: 'views', color: '#1e3c72', label: 'Views' },
            applies: { key: 'applies', color: '#10b981', label: 'Applies' },
            jobs: { key: 'jobs', color: '#f59e0b', label: 'Jobs Created' },
            mentors: { key: 'mentors', color: '#8b5cf6', label: 'Mentors Joined' },
            mentorApplicants: { key: 'applicants', color: '#ec4899', label: 'Mentor Applicants' },
            sessions: { key: 'sessions', color: '#f97316', label: 'Sessions Created' },
            joins: { key: 'joins', color: '#3b82f6', label: 'Session Joins' },
            users: { key: 'users', color: '#0ea5e9', label: 'Users Joined' }
        };

        const activeMetric = metricMap[selectedMetric];

        return (
            <div className="graph-wrapper" style={{ padding: '1rem 0.5rem 0.5rem 0', height: '340px' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
                        <defs>
                            <linearGradient id="analyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={activeMetric.color} stopOpacity={0.38} />
                                <stop offset="95%" stopColor={activeMetric.color} stopOpacity={0.02} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                            dataKey="name"
                            tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                            axisLine={{ stroke: '#e2e8f0' }}
                            tickLine={false}
                        />
                        <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#64748b', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                        />
                        <Tooltip
                            contentStyle={{
                                background: '#0f172a',
                                border: 'none',
                                borderRadius: '10px',
                                color: '#f8fafc',
                                boxShadow: '0 10px 25px rgba(15, 23, 42, 0.2)',
                                fontSize: '0.88rem'
                            }}
                            itemStyle={{ color: '#f8fafc', fontWeight: 700 }}
                            labelStyle={{ color: '#94a3b8', marginBottom: '4px', fontWeight: 600 }}
                        />
                        <Area
                            type="monotone"
                            dataKey={activeMetric.key}
                            name={activeMetric.label}
                            stroke={activeMetric.color}
                            strokeWidth={2.75}
                            fillOpacity={1}
                            fill="url(#analyticsAreaGrad)"
                            activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: activeMetric.color }}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        );
    };

    const METRIC_OPTIONS = [
        { id: 'views', label: '👁️ Traffic' },
        { id: 'applies', label: '📝 Applies' },
        { id: 'jobs', label: '💼 Jobs' },
        { id: 'mentors', label: '🎓 Mentors' },
        { id: 'mentorApplicants', label: '📋 Applicants' },
        { id: 'sessions', label: '🎁 Sessions' },
        { id: 'joins', label: '🤝 Session Joins' },
        { id: 'users', label: '👤 Users' }
    ];

    const [expandedSections, setExpandedSections] = useState({
        lifetime: true,
        active: true,
        recent: false,
        daywise: true
    });

    const toggleSection = (section) => {
        setExpandedSections(prev => ({
            ...prev,
            [section]: !prev[section]
        }));
    };

    return (
        <div className="analytics-container">
            {websiteStats ? (
                <>
                    <div className="analytics-section expanded">
                        <div className="analytics-section-header" style={{ cursor: 'default' }}>
                            <h2><span className="analytics-title-icon">⚡</span> Active Stats</h2>
                        </div>
                        <div className="stats-grid">
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Active Jobs</h3>
                                <p style={{ color: 'white' }}>{websiteStats.activeJobs || 0}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Active Mentors</h3>
                                <p style={{ color: 'white' }}>{websiteStats.activeMentors || 0}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Active Sessions</h3>
                                <p style={{ color: 'white' }}>{websiteStats.activeSessions || 0}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Active Users</h3>
                                <p style={{ color: 'white' }}>{websiteStats.activeUsers || 0}</p>
                            </div>
                        </div>
                    </div>

                    <div className="analytics-section expanded">
                        <div className="analytics-section-header" style={{ cursor: 'default' }}>
                            <h2><span className="analytics-title-icon">📊</span> Lifetime Overview</h2>
                        </div>
                        <div className="stats-grid">
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Views</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetime}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Applies</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeApplies}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Jobs Created</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeJobs}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Mentors</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeMentors}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Mentor Applicants</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeMentorApplicants}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Sessions Created</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeSessions || 0}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Session Joins</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeSessionJoins || 0}</p>
                            </div>
                            <div className="stat-card" style={{ background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)', color: 'white' }}>
                                <h3 style={{ color: 'rgba(255,255,255,0.8)' }}>Total Users</h3>
                                <p style={{ color: 'white' }}>{websiteStats.lifetimeUsers || 0}</p>
                            </div>
                        </div>
                    </div>

                    <div className="analytics-section expanded">
                        <div className="analytics-section-header" style={{ cursor: 'default' }}>
                            <h2><span className="analytics-title-icon">⏱️</span> Recent Activity Breakdown</h2>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1rem' }}>
                            {METRIC_OPTIONS.map(opt => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setSelectedMetric(opt.id)}
                                    style={{
                                        padding: '0.42rem 0.85rem',
                                        borderRadius: '999px',
                                        border: selectedMetric === opt.id ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                                        background: selectedMetric === opt.id ? '#eff6ff' : '#f8fafc',
                                        color: selectedMetric === opt.id ? '#1d4ed8' : '#475569',
                                        fontWeight: 600,
                                        fontSize: '0.82rem',
                                        cursor: 'pointer'
                                    }}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                        {renderMetricGrid()}
                    </div>

                    <div className="analytics-section expanded">
                        <div className="analytics-section-header" style={{ cursor: 'default' }}>
                            <h2><span className="analytics-title-icon">📈</span> Day-wise Analytics</h2>
                        </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <div className="view-toggle-group" style={{ 
                                            display: 'flex', 
                                            background: '#f1f5f9', 
                                            padding: '4px', 
                                            borderRadius: '10px',
                                            border: '1px solid #e2e8f0'
                                        }}>
                                            <button 
                                                onClick={() => setViewType('grid')}
                                                style={{
                                                    padding: '6px 16px',
                                                    borderRadius: '8px',
                                                    border: 'none',
                                                    background: viewType === 'grid' ? 'white' : 'transparent',
                                                    boxShadow: viewType === 'grid' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none',
                                                    color: viewType === 'grid' ? '#1e3c72' : '#64748b',
                                                    fontWeight: '600',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s'
                                                }}
                                            >
                                                Grid View
                                            </button>
                                            <button 
                                                onClick={() => setViewType('graph')}
                                                style={{
                                                    padding: '6px 16px',
                                                    borderRadius: '8px',
                                                    border: 'none',
                                                    background: viewType === 'graph' ? 'white' : 'transparent',
                                                    boxShadow: viewType === 'graph' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none',
                                                    color: viewType === 'graph' ? '#1e3c72' : '#64748b',
                                                    fontWeight: '600',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s'
                                                }}
                                            >
                                                Graph View
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                                        {METRIC_OPTIONS.map(opt => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setSelectedMetric(opt.id)}
                                                style={{
                                                    padding: '0.45rem 0.85rem',
                                                    borderRadius: '999px',
                                                    border: selectedMetric === opt.id ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                                                    background: selectedMetric === opt.id ? '#eff6ff' : '#ffffff',
                                                    color: selectedMetric === opt.id ? '#1d4ed8' : '#475569',
                                                    fontWeight: 600,
                                                    fontSize: '0.82rem',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s ease'
                                                }}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {historicalStats.length > 0 ? (
                                    <div className="historical-container">
                                        {viewType === 'grid' && (
                                            <div className="calendar-picker-wrapper">
                                                <div className="calendar-picker-left">
                                                    <span className="calendar-label">Select Date:</span>
                                                    <DatePicker
                                                        selected={selectedDate}
                                                        onChange={handleDateChange}
                                                        minDate={minDate}
                                                        maxDate={maxDate}
                                                        dateFormat="dd MMM yyyy"
                                                        className="analytics-datepicker"
                                                    />
                                                </div>
                                                <span className="calendar-hint">
                                                    * Records are available for the past 15 days
                                                </span>
                                            </div>
                                        )}

                                        <div className="historical-content">
                                        {viewType === 'graph' ? (
                                            renderGraph()
                                        ) : activeDayData ? (
                                            <div className="historical-content" style={{ padding: 0 }}>
                                                <div className="day-views-container">
                                                    <div className="stat-card day-views">
                                                        <h3>Total Views</h3>
                                                        <p>{activeDayData.views}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Total Applies</h3>
                                                        <p>{activeDayData.applies}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Total Jobs Created</h3>
                                                        <p>{activeDayData.jobsCreated}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Mentors Joined</h3>
                                                        <p>{activeDayData.mentorsJoined}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Mentor Applicants</h3>
                                                        <p>{activeDayData.mentorApplicants}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Sessions Created</h3>
                                                        <p>{activeDayData.freeSessionsCreated || 0}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Session Joins</h3>
                                                        <p>{activeDayData.sessionJoins || 0}</p>
                                                    </div>
                                                    <div className="stat-card day-views">
                                                        <h3>Users Joined</h3>
                                                        <p>{activeDayData.usersJoined || 0}</p>
                                                    </div>
                                                </div>

                                                <div className="day-searches">
                                                    <h3>Top Searches ({formatDate(activeDayData.date)})</h3>
                                                    <div className="searches-container" style={{ marginTop: '1rem' }}>
                                                        {activeDayData.topSearches && activeDayData.topSearches.length > 0 ? (
                                                            <ul className="search-list">
                                                                {activeDayData.topSearches.map((search, idx) => (
                                                                    <li key={idx}>
                                                                        <span className="search-keyword">"{search.keyword}"</span>
                                                                        <span className="search-count">{search.count} searches</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        ) : (
                                                            <p className="no-data">No searches recorded on this day.</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="no-data-placeholder" style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                                                No analytics data available for the selected date.
                                            </div>
                                        )}
                                        </div>
                                    </div>
                                ) : <p>Loading historical stats...</p>}
                    </div>
                </>
            ) : (
                <div style={{ padding: '3rem 1.5rem', textAlign: 'center', background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)' }}>
                    <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>📊</div>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1.05rem' }}>Loading Analytics...</div>
                    <div style={{ color: '#64748b', fontSize: '0.88rem', marginTop: '0.25rem' }}>Fetching traffic, applications, and 15-day trends</div>
                </div>
            )}
        </div>
    );
}

export default AnalyticsDashboard;

