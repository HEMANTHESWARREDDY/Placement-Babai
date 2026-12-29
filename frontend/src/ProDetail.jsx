import React, { useState, useEffect } from 'react';
import './ProDetail.css';
import BookingModal from './BookingModal';

const formatTopicsOrSkills = (text) => {
    if (!text) return '';
    const items = text.split(',').map(item => item.trim()).filter(Boolean);
    if (items.length <= 4) {
        return items.join(', ');
    } else {
        return items.slice(0, 4).join(', ') + `, +${items.length - 4}`;
    }
};

function ProDetail({ pro, onClose }) {
    const [mainTab, setMainTab] = useState(() => (typeof window !== 'undefined' && window.innerWidth <= 768 ? 'About' : 'Services'));
    const [lightbox, setLightbox] = useState(null);
    const [serviceSearch, setServiceSearch] = useState('');
    const [serviceSort, setServiceSort] = useState('A-Z');
    const [activeTab, setActiveTab] = useState('All');
    const [sortOpen, setSortOpen] = useState(false);
    const [sortBtnRect, setSortBtnRect] = useState(null);
    const sortBtnRef = React.useRef(null);

    const [expandedSections, setExpandedSections] = useState({
        about: true,
        topics: false,
        education: false,
        work: false
    });

    const [bookingData, setBookingData] = useState(null); // {pro, service}
    const [showServicesPopup, setShowServicesPopup] = useState(false);

    const toggleSection = (section) => {
        setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    useEffect(() => {
        const handleKey = (e) => { if (e.key === 'Escape') { if (sortOpen) setSortOpen(false); else onClose(); } };
        const handleClickOutside = () => { if (sortOpen) setSortOpen(false); };
        document.addEventListener('keydown', handleKey);
        document.addEventListener('click', handleClickOutside);
        const isMobile = window.innerWidth <= 768;
        if (!isMobile) {
            document.body.style.overflow = 'hidden';
        } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return () => {
            document.removeEventListener('keydown', handleKey);
            document.removeEventListener('click', handleClickOutside);
            document.body.style.overflow = '';
        };
    }, [onClose, sortOpen]);

    useEffect(() => {
        if (pro.initialHighlightService) {
            if (window.innerWidth <= 768) {
                setShowServicesPopup(true);
            } else {
                setMainTab('Services');
            }
            setTimeout(() => {
                const element = document.querySelector(`[data-service-title="${pro.initialHighlightService}"]`);
                if (element) {
                    element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    element.classList.add('pulse-highlight');
                    setTimeout(() => {
                        element.classList.remove('pulse-highlight');
                    }, 2500);
                }
            }, 300);
        }
    }, [pro.initialHighlightService]);

    const avatarBgColor = pro.avatarBg || '#1e293b';
    const initials = pro.name ? pro.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) : 'M';

    const renderServicesContent = (isPopup = false) => (
        <div className="pd-services-box" style={{background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0'}}>
            <div className="pd-services-toolbar" style={{display: 'flex', background: '#e2e8f0', borderRadius: '12px', padding: '0.4rem', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '6px', alignItems: 'center', boxSizing: 'border-box', width: '100%', position: 'relative'}}>
                <div className="service-filter-tabs" style={{ display: 'flex', gap: '4px' }}>
                    {['All'].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            style={{
                                padding: '0.4rem 1.1rem',
                                borderRadius: '8px',
                                border: 'none',
                                fontSize: '0.82rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                background: activeTab === tab ? 'white' : 'transparent',
                                color: activeTab === tab ? '#1e293b' : '#64748b',
                                boxShadow: activeTab === tab ? '0 2px 4px rgba(0,0,0,0.05)' : 'none'
                            }}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
                <div style={{ flex: 1 }}></div>

                <div className="pd-service-filters-group" style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0, minWidth: 0 }}>
                    <div className="pd-service-search-wrapper" style={{ position: 'relative', flex: '1 1 auto', minWidth: '80px', maxWidth: '160px' }}>
                        <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.9rem' }}>🔍</span>
                        <input 
                            type="text" 
                            placeholder="Search services..." 
                            value={serviceSearch}
                            onChange={(e) => setServiceSearch(e.target.value)}
                            style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                padding: '0.5rem 0.5rem 0.5rem 2.2rem',
                                borderRadius: '10px',
                                border: '1px solid #cbd5e1',
                                background: 'white',
                                fontSize: '0.85rem',
                                outline: 'none',
                                color: '#1e293b'
                            }}
                        />
                    </div>

                    <div style={{ position: 'relative' }} onClick={e => e.stopPropagation()}>
                        <button
                            ref={isPopup ? null : sortBtnRef}
                            onClick={() => {
                                if (!isPopup && sortBtnRef.current) {
                                    setSortBtnRect(sortBtnRef.current.getBoundingClientRect());
                                }
                                setSortOpen(o => !o);
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '0.45rem 0.75rem',
                                borderRadius: '10px',
                                border: '1px solid #cbd5e1',
                                background: 'white',
                                fontSize: '0.82rem',
                                color: '#1e293b',
                                fontWeight: '700',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                boxShadow: sortOpen ? '0 0 0 2px #2563eb33' : '0 1px 3px rgba(0,0,0,0.07)',
                                outline: 'none',
                                transition: 'box-shadow 0.15s'
                            }}
                        >
                            {serviceSort}
                            <span style={{ fontSize: '0.65rem', color: '#94a3b8', marginLeft: '2px' }}>{sortOpen ? '▲' : '▼'}</span>
                        </button>

                        {sortOpen && (
                            <div style={{
                                position: 'absolute',
                                top: 'calc(100% + 6px)',
                                right: 0,
                                background: 'white',
                                borderRadius: '10px',
                                boxShadow: '0 6px 20px rgba(0,0,0,0.12)',
                                border: '1px solid #e2e8f0',
                                zIndex: 99999,
                                minWidth: '120px',
                                overflow: 'hidden'
                            }}>
                                {[
                                    { value: 'A-Z', label: 'A-Z' },
                                    { value: 'Z-A', label: 'Z-A' },
                                    { value: 'Newest', label: 'Newest' }
                                ].map(opt => (
                                    <button
                                        key={opt.value}
                                        onClick={() => { setServiceSort(opt.value); setSortOpen(false); }}
                                        style={{
                                            display: 'block',
                                            width: '100%',
                                            padding: '0.6rem 1rem',
                                            background: serviceSort === opt.value ? '#eff6ff' : 'transparent',
                                            border: 'none',
                                            cursor: 'pointer',
                                            fontSize: '0.85rem',
                                            fontWeight: serviceSort === opt.value ? '700' : '500',
                                            color: serviceSort === opt.value ? '#2563eb' : '#374151',
                                            textAlign: 'left',
                                            transition: 'background 0.15s',
                                        }}
                                        onMouseEnter={e => { if (serviceSort !== opt.value) e.currentTarget.style.background = '#f8fafc'; }}
                                        onMouseLeave={e => { if (serviceSort !== opt.value) e.currentTarget.style.background = 'transparent'; }}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="pd-services-scroll" style={{ maxHeight: isPopup ? '74vh' : '310px', overflowY: 'auto', overflowX: 'hidden', paddingRight: '4px' }}>
                {(() => {
                    let servicesToRender = [...(pro.services || [])];
                    if (servicesToRender.length === 0) {
                        servicesToRender = [
                            { keywords: '1:1 Mentorship, Career Guidance, Mock Interview', title: '1:1 Mentorship', price: 'Free', tag: '✨ Popular' },
                            { keywords: 'Resume Review, ATS Optimization, Profile Evaluation', title: 'Resume Review', price: 'Free', tag: '⭐ Best Seller' }
                        ];
                    }

                    const filtered = servicesToRender.filter(s => {
                        const matchesSearch = !serviceSearch.trim() || 
                            (s.title || '').toLowerCase().includes(serviceSearch.toLowerCase()) || 
                            (s.keywords || '').toLowerCase().includes(serviceSearch.toLowerCase());
                        
                        const isFree = (s.price === 'Free' || s.price === 0 || s.price === '0' || !s.price);
                        const matchesTab = activeTab === 'All' || (activeTab === 'Free' && isFree) || (activeTab === 'Paid' && !isFree);
                        
                        return matchesSearch && matchesTab;
                    }).sort((a, b) => {
                        if (serviceSort === 'A-Z') return (a.title || '').localeCompare(b.title || '');
                        if (serviceSort === 'Z-A') return (b.title || '').localeCompare(a.title || b.title || '');
                        return 0;
                    });

                    if (filtered.length === 0) {
                        return (
                            <div style={{textAlign: 'center', padding: '2rem', color: '#64748b', fontStyle: 'italic'}}>
                                No matching services found.
                            </div>
                        );
                    }

                    return filtered.map((service, index) => (
                        <div 
                            className="preview-service-card" 
                            key={index} 
                            style={{ marginBottom: '1rem' }}
                            data-service-title={service.title}
                        >
                            {service.tag && (
                                <div className="preview-service-tag" style={service.tag.toLowerCase().includes('feedback') ? {background: '#e0e7ff', color: '#4338ca'} : {}}>
                                    {service.tag}
                                </div>
                            )}
                            <div className="preview-service-title">{service.title || 'Untitled Service'}</div>
                            {service.keywords && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                    {service.keywords.split(',').map((k, i) => (
                                        <span key={i} style={{ fontSize: '0.65rem', color: '#64748b', background: '#f1f5f9', padding: '1px 6px', borderRadius: '4px' }}>
                                            #{k.trim()}
                                        </span>
                                    ))}
                                </div>
                            )}
                            <div className="preview-service-footer">
                                <div className="preview-service-price">{service.price === 'Free' ? 'Free' : (service.price && !service.price.toString().startsWith('₹') ? `₹${service.price}` : service.price || '₹0')}</div>
                                <button 
                                    className="preview-book-btn" 
                                    onClick={() => setBookingData({ pro, service })}
                                >
                                    Book Now
                                </button>
                            </div>
                        </div>
                    ));
                })()}
            </div>
        </div>
    );

    return (
        <div className="preview-modal-overlay" onClick={onClose}>
            <div className="preview-modal-content" onClick={(e) => e.stopPropagation()}>
                <button className="preview-modal-close" onClick={onClose}>X</button>
                <button className="pd-mobile-back-btn" onClick={onClose} aria-label="Back to mentors">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="19" y1="12" x2="5" y2="12" />
                        <polyline points="12 19 5 12 12 5" />
                    </svg>
                </button>
                <div className="preview-modal-scroll">
                    <div className="mentor-preview" style={{ width: '100%', margin: '0', boxShadow: 'none', borderRadius: '0' }}>
                        <div className="preview-header" 
                            style={{ 
                                background: pro.headerBg?.includes('gradient') ? pro.headerBg : 
                                           (pro.headerBg?.startsWith('http') || pro.headerBg?.startsWith('data:image')) ? `url(${pro.headerBg}) center/cover no-repeat` : 
                                           pro.headerBg || '#fbcfe8'
                            }}
                        >
                        </div>
                        <div className="preview-body">
                            <div className="preview-top-row" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', width: '100%', marginBottom: '1rem' }}>
                                <div className="preview-avatar-wrapper" style={{ marginBottom: 0 }}>
                                    <div className="preview-avatar" 
                                        style={{
                                            background: pro.image ? `url(${pro.image}) center/cover` : avatarBgColor
                                        }}
                                    >
                                        {!pro.image && initials}
                                    </div>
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
                                        fontSize: '0.9rem',
                                        fontWeight: '700',
                                        color: '#eab308',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0
                                    }}>
                                        ⭐ {pro.rating || '4.8'}
                                        <span className="pd-mobile-review-count">({pro.reviews ?? pro.bookingCount ?? 0})</span>
                                    </span>
                                    <div className="preview-socials" style={{ gap: '6px', display: 'flex', alignItems: 'center' }}>
                                        {pro.email && (
                                            <a href={`mailto:${pro.email}`} className="preview-social-icon-raw" title="Email">
                                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="26" height="26" style={{ display: 'block' }}>
                                                    <path d="M158 391v-142l-82-63V361q0 30 30 30" fill="#4285f4"/>
                                                    <path d="M154 248l102 77l102-77v-98l-102 77l-102-77" fill="#ea4335"/>
                                                    <path d="M354 391v-142l82-63V361q0 30-30 30" fill="#34a853"/>
                                                    <path d="M76 188l82 63v-98l-30-23c-27-21-52 0-52 26" fill="#c5221f"/>
                                                    <path d="M436 188l-82 63v-98l30-23c27-21 52 0 52 26" fill="#fbbc04"/>
                                                </svg>
                                            </a>
                                        )}
                                        {pro.linkedin && (
                                            <a href={pro.linkedin} target="_blank" rel="noopener noreferrer" className="preview-social-icon-raw" title="LinkedIn">
                                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="26" height="26" style={{ display: 'block' }}>
                                                    <defs>
                                                        <filter id="shadow-li" x="-15%" y="-15%" width="130%" height="130%">
                                                            <feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-opacity="0.15"/>
                                                        </filter>
                                                    </defs>
                                                    <circle cx="24" cy="24" r="22" fill="#0a66c2" filter="url(#shadow-li)"/>
                                                    <path fill="#FFF" d="M12 19h5v17h-5V19zm2.5-7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zm5.5 7h5v2.5c1-2 3.5-3.5 6-3.5 6 0 7 4 7 9V36h-5v-8.5c0-3-1.5-4.5-3.5-4.5-2 0-3.5 1.5-3.5 4.5V36h-5V19z"/>
                                                </svg>
                                            </a>
                                        )}
                                        <div className="preview-social-icon-raw pointer" title="Share" style={{ color: '#475569' }} onClick={() => {
                                            if (navigator.share) {
                                                navigator.share({ title: pro.name, text: pro.role, url: window.location.href }).catch(() => {});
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





                            <div className="preview-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                                <h3 style={{ margin: 0, fontSize: '2rem', flex: 1 }}>{pro.name}</h3>
                            </div>

                            <div className="preview-subtitle" style={{color: '#475569', marginBottom: '1rem', fontSize: '1rem'}}>
                                <span className="pd-subtitle-full">
                                    {pro.role} {pro.company ? `@ ${pro.company}` : ''}
                                </span>
                                <span className="pd-subtitle-mobile-only">
                                    {pro.role} {pro.company ? `@ ${pro.company}` : ''}
                                </span>
                            </div>

                            {(() => {
                                const rawTags = (pro.topics || pro.skills || '').split(',').map(t => t.trim()).filter(Boolean);
                                if (rawTags.length === 0) return null;
                                return (
                                    <div className="pd-mobile-expertise-tags">
                                        {rawTags.slice(0, 4).map((tag, idx) => (
                                            <span key={idx} className="pd-mobile-expertise-tag">{tag}</span>
                                        ))}
                                        {rawTags.length > 4 && (
                                            <button
                                                type="button"
                                                className="pd-mobile-expertise-tag pd-mobile-expertise-more"
                                                onClick={() => {
                                                    setMainTab('About');
                                                    setExpandedSections(prev => ({ ...prev, topics: true }));
                                                    setTimeout(() => {
                                                        document.getElementById('pd-topics-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                    }, 60);
                                                }}
                                            >
                                                +{rawTags.length - 4}
                                            </button>
                                        )}
                                    </div>
                                );
                            })()}

                            <div className="preview-badges">
                                <div className="preview-badge" style={{background: '#f1f5f9', color: '#334155', border: 'none'}}>
                                    💼 {(() => {
                                        const expVal = pro.experience || pro.exp || '';
                                        const num = parseInt(expVal);
                                        if (isNaN(num)) return expVal || '1 Year of experience';
                                        return `${num} ${num === 1 ? 'Year' : 'Years'} of experience`;
                                    })()}
                                </div>
                            </div>

                            {pro.services && pro.services.length > 0 && (
                                <button
                                    className="pd-mobile-quick-book-btn"
                                    onClick={() => {
                                        setMainTab('Services');
                                        setBookingData({ pro, service: pro.services[0] });
                                    }}
                                >
                                    📅 Book a Session ({pro.services[0].price === 'Free' ? 'Free' : `₹${pro.services[0].price?.toString().replace('₹', '')}`})
                                </button>
                            )}

                            {/* Mobile-only 3-column stats bar (matching dark profile reference) */}
                            <div className="pd-mobile-stats-bar">
                                <div className="pd-mobile-stat-item">
                                    <span className="pd-mobile-stat-val">
                                        {(() => {
                                            const expVal = pro.experience || pro.exp || '1';
                                            const num = parseInt(expVal, 10);
                                            return isNaN(num) ? expVal : `${num}+ Yrs`;
                                        })()}
                                    </span>
                                    <span className="pd-mobile-stat-lbl">Experience</span>
                                </div>
                                <div className="pd-mobile-stat-divider" />
                                <div className="pd-mobile-stat-item">
                                    <span className="pd-mobile-stat-val">{pro.rating || '4.8'} ★</span>
                                    <span className="pd-mobile-stat-lbl">{pro.reviews ?? pro.bookingCount ?? 0} Reviews</span>
                                </div>
                                <div className="pd-mobile-stat-divider" />
                                <div className="pd-mobile-stat-item">
                                    <span className="pd-mobile-stat-val">{(pro.services && pro.services.length) || 2}</span>
                                    <span className="pd-mobile-stat-lbl">Services</span>
                                </div>
                            </div>

                            {/* Main Tabs */}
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
                                    <h4>👤 About Mentor</h4>
                                    <div className="about-content-tab">
                                        {[
                                            {
                                                key: 'about',
                                                title: 'About',
                                                content: pro.about || pro.bio || 'No about added yet.'
                                            },
                                            {
                                                key: 'topics',
                                                title: 'Topics of Expertise',
                                                content: pro.topics || pro.skills || 'No topics added yet.'
                                            },
                                            {
                                                key: 'education',
                                                title: 'Education',
                                                content: pro.education || 'No education added yet.'
                                            },
                                            {
                                                key: 'work',
                                                title: 'Work Experience',
                                                content: pro.workExperience || (pro.role && pro.company ? `${pro.role} at ${pro.company} (${(() => {
                                                    const expVal = pro.experience || pro.exp || '';
                                                    const num = parseInt(expVal);
                                                    if (isNaN(num)) return expVal || '1 Year';
                                                    return `${num} ${num === 1 ? 'Year' : 'Years'}`;
                                                })()})` : (pro.role || pro.company || 'No work experience added yet.'))
                                            }
                                        ].map(sec => {
                                            const isOpen = !!expandedSections[sec.key];
                                            return (
                                                <div className={`preview-accordion ${isOpen ? 'open' : ''}`} key={sec.key} id={sec.key === 'topics' ? 'pd-topics-section' : undefined}>
                                                    <div className="preview-accordion-header" onClick={() => toggleSection(sec.key)} style={{cursor: 'pointer'}}>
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
                                </div>

                                <div className={`preview-section-right ${mainTab === 'Services' ? 'tab-visible' : 'tab-hidden'}`}>
                                    <h4>📅 Available Services</h4>
                                    <div className="services-content-tab">
                                        <div className="pd-services-box" style={{background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0'}}>
                                            <div className="pd-services-toolbar" style={{display: 'flex', background: '#e2e8f0', borderRadius: '12px', padding: '0.4rem', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '6px', alignItems: 'center', boxSizing: 'border-box', width: '100%', position: 'relative'}}>
                                                {/* Left-aligned Tab(s) */}
                                                <div className="service-filter-tabs" style={{ display: 'flex', gap: '4px' }}>
                                                    {['All'].map(tab => (
                                                        <button
                                                            key={tab}
                                                            onClick={() => setActiveTab(tab)}
                                                            style={{
                                                                padding: '0.4rem 1.1rem',
                                                                borderRadius: '8px',
                                                                border: 'none',
                                                                fontSize: '0.82rem',
                                                                fontWeight: '600',
                                                                cursor: 'pointer',
                                                                transition: 'all 0.2s',
                                                                background: activeTab === tab ? 'white' : 'transparent',
                                                                color: activeTab === tab ? '#1e293b' : '#64748b',
                                                                boxShadow: activeTab === tab ? '0 2px 4px rgba(0,0,0,0.05)' : 'none'
                                                            }}
                                                        >
                                                            {tab}
                                                        </button>
                                                    ))}
                                                </div>
                                                <div style={{ flex: 1 }}></div>

                                                {/* Right-aligned Group */}
                                                <div className="pd-service-filters-group" style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0, minWidth: 0 }}>
                                                    <div className="pd-service-search-wrapper" style={{ position: 'relative', flex: '1 1 auto', minWidth: '80px', maxWidth: '160px' }}>
                                                        <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.9rem' }}>🔍</span>
                                                        <input 
                                                            type="text" 
                                                            placeholder="Search services..." 
                                                            value={serviceSearch}
                                                            onChange={(e) => setServiceSearch(e.target.value)}
                                                            style={{
                                                                width: '100%',
                                                                boxSizing: 'border-box',
                                                                padding: '0.5rem 0.5rem 0.5rem 2.2rem',
                                                                borderRadius: '10px',
                                                                border: '1px solid #cbd5e1',
                                                                background: 'white',
                                                                fontSize: '0.85rem',
                                                                outline: 'none',
                                                                color: '#1e293b'
                                                            }}
                                                        />
                                                    </div>

                                                    {/* Custom Sort Dropdown */}
                                                    <div style={{ position: 'relative' }} onClick={e => e.stopPropagation()}>
                                                        <button
                                                            ref={sortBtnRef}
                                                            onClick={() => {
                                                                if (sortBtnRef.current) {
                                                                    setSortBtnRect(sortBtnRef.current.getBoundingClientRect());
                                                                }
                                                                setSortOpen(o => !o);
                                                            }}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: '6px',
                                                                padding: '0.45rem 0.75rem',
                                                                borderRadius: '10px',
                                                                border: '1px solid #cbd5e1',
                                                                background: 'white',
                                                                fontSize: '0.82rem',
                                                                color: '#1e293b',
                                                                fontWeight: '700',
                                                                cursor: 'pointer',
                                                                whiteSpace: 'nowrap',
                                                                boxShadow: sortOpen ? '0 0 0 2px #2563eb33' : '0 1px 3px rgba(0,0,0,0.07)',
                                                                outline: 'none',
                                                                transition: 'box-shadow 0.15s'
                                                            }}
                                                        >
                                                            {serviceSort}
                                                            <span style={{ fontSize: '0.65rem', color: '#94a3b8', marginLeft: '2px' }}>{sortOpen ? '▲' : '▼'}</span>
                                                        </button>

                                                        {sortOpen && (
                                                            <div style={{
                                                                position: 'absolute',
                                                                top: 'calc(100% + 6px)',
                                                                right: 0,
                                                                background: 'white',
                                                                borderRadius: '10px',
                                                                boxShadow: '0 6px 20px rgba(0,0,0,0.12)',
                                                                border: '1px solid #e2e8f0',
                                                                zIndex: 99999,
                                                                minWidth: '120px',
                                                                overflow: 'hidden'
                                                            }}>
                                                                {[
                                                                    { value: 'A-Z', label: 'A-Z' },
                                                                    { value: 'Z-A', label: 'Z-A' },
                                                                    { value: 'Newest', label: 'Newest' }
                                                                ].map(opt => (
                                                                    <button
                                                                        key={opt.value}
                                                                        onClick={() => { setServiceSort(opt.value); setSortOpen(false); }}
                                                                        style={{
                                                                            display: 'block',
                                                                            width: '100%',
                                                                            padding: '0.6rem 1rem',
                                                                            background: serviceSort === opt.value ? '#eff6ff' : 'transparent',
                                                                            border: 'none',
                                                                            cursor: 'pointer',
                                                                            fontSize: '0.85rem',
                                                                            fontWeight: serviceSort === opt.value ? '700' : '500',
                                                                            color: serviceSort === opt.value ? '#2563eb' : '#374151',
                                                                            textAlign: 'left',
                                                                            transition: 'background 0.15s',
                                                                            borderBottom: opt.value !== 'Newest' ? '1px solid #f1f5f9' : 'none'
                                                                        }}
                                                                        onMouseEnter={e => { if (serviceSort !== opt.value) e.currentTarget.style.background = '#f8fafc'; }}
                                                                        onMouseLeave={e => { if (serviceSort !== opt.value) e.currentTarget.style.background = 'transparent'; }}
                                                                    >
                                                                        {opt.label}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Dynamic Services Mapping */}
                                            <div className="pd-services-scroll" style={{ maxHeight: '310px', overflowY: 'auto', overflowX: 'hidden', paddingRight: '4px' }}>
                                                {(() => {
                                                    let servicesToRender = [...(pro.services || [])];
                                                    
                                                    // Emergency Fallback inside component
                                                    if (servicesToRender.length === 0) {
                                                        servicesToRender = [
                                                            { keywords: '1:1 Mentorship, Career Guidance, Mock Interview', title: '1:1 Mentorship', price: 'Free', tag: '✨ Popular' },
                                                            { keywords: 'Resume Review, ATS Optimization, Profile Evaluation', title: 'Resume Review', price: 'Free', tag: '⭐ Best Seller' }
                                                        ];
                                                    }

                                                    const filtered = servicesToRender.filter(s => {
                                                        const matchesSearch = !serviceSearch.trim() || 
                                                            (s.title || '').toLowerCase().includes(serviceSearch.toLowerCase()) || 
                                                            (s.keywords || '').toLowerCase().includes(serviceSearch.toLowerCase());
                                                        
                                                        const isFree = (s.price === 'Free' || s.price === 0 || s.price === '0' || !s.price);
                                                        const matchesTab = activeTab === 'All' || (activeTab === 'Free' && isFree) || (activeTab === 'Paid' && !isFree);
                                                        
                                                        return matchesSearch && matchesTab;
                                                    }).sort((a, b) => {
                                                        if (serviceSort === 'A-Z') return (a.title || '').localeCompare(b.title || '');
                                                        if (serviceSort === 'Z-A') return (b.title || '').localeCompare(a.title || b.title || '');
                                                        return 0;
                                                    });

                                                    if (filtered.length === 0) {
                                                        return (
                                                            <div style={{textAlign: 'center', padding: '2rem', color: '#64748b', fontStyle: 'italic'}}>
                                                                No matching services found.
                                                            </div>
                                                        );
                                                    }

                                                    return filtered.map((service, index) => (
                                                        <div 
                                                            className="preview-service-card" 
                                                            key={index} 
                                                            style={{ marginBottom: '1rem' }}
                                                            data-service-title={service.title}
                                                        >
                                                            {service.tag && (
                                                                <div className="preview-service-tag" style={service.tag.toLowerCase().includes('feedback') ? {background: '#e0e7ff', color: '#4338ca'} : {}}>
                                                                    {service.tag}
                                                                </div>
                                                            )}
                                                            <div className="preview-service-title">{service.title || 'Untitled Service'}</div>
                                                            {service.keywords && (
                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                                                                    {service.keywords.split(',').map((k, i) => (
                                                                        <span key={i} style={{ fontSize: '0.65rem', color: '#64748b', background: '#f1f5f9', padding: '1px 6px', borderRadius: '4px' }}>
                                                                            #{k.trim()}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                            <div className="preview-service-footer">
                                                                <div className="preview-service-price">{service.price === 'Free' ? 'Free' : (service.price && !service.price.toString().startsWith('₹') ? `₹${service.price}` : service.price || '₹0')}</div>
                                                                <button 
                                                                    className="preview-book-btn"
                                                                    onClick={() => setBookingData({ pro, service })}
                                                                    style={{}}
                                                                >
                                                                    Book Now
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ));
                                                })()}
                                            </div>

                                        </div>
                                    </div>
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
                </div>
            </div>
            {showServicesPopup && (
                <div className="pd-services-popup-overlay" onClick={() => setShowServicesPopup(false)}>
                    <div className="pd-services-popup-sheet" onClick={(e) => e.stopPropagation()}>
                        <div className="pd-services-popup-header">
                            <div>
                                <div className="pd-services-popup-title">📅 Available Services</div>
                                <div className="pd-services-popup-sub">with {pro.name}</div>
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
                            {renderServicesContent(true)}
                        </div>
                    </div>
                </div>
            )}
            {lightbox && (
                <div className="pd-lightbox-overlay" onClick={(e) => {
                    e.stopPropagation(); 
                    setLightbox(null);
                }}>
                    <button className="pd-lightbox-close" onClick={() => setLightbox(null)}>✕</button>
                    <div className="pd-lightbox-content" onClick={(e) => e.stopPropagation()}>
                        {lightbox.type === 'image' && (
                            <img src={lightbox.src} alt="Enlarged view" className="pd-lightbox-img" />
                        )}
                        {lightbox.type === 'gradient' && (
                            <div className="pd-lightbox-bg" style={{ background: lightbox.src }}></div>
                        )}
                        {lightbox.type === 'color' && (
                            <div className="pd-lightbox-bg" style={{ background: lightbox.src }}></div>
                        )}
                        {lightbox.type === 'initials' && (
                            <div className="pd-lightbox-initials" style={{ background: lightbox.src }}>
                                {lightbox.initials}
                            </div>
                        )}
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
        </div>
    );
}

export default ProDetail;
