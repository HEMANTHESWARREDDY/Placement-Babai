import React, { useEffect, useState, useMemo } from 'react';
import CustomSelect from './CustomSelect';
import './AllJobsModal.css';

function AllJobsModal({ jobs, title = 'All Jobs', onClose, openJob, filterConfig, initialSearch = '' }) {
    const [modalSearch, setModalSearch] = useState(initialSearch || '');
    const filtersScrollRef = React.useRef(null);

    const displayedJobs = useMemo(() => {
        const q = modalSearch.trim().toLowerCase();
        if (!q) return jobs;
        return jobs.filter((job) => {
            const haystack = [
                job.title,
                job.company,
                job.location,
                job.skills,
                job.role,
                job.category,
                job.experienceLevel,
                job.jobType
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [jobs, modalSearch]);
    // Close on Escape key
    useEffect(() => {
        const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', handleKey);
        if (window.innerWidth > 768) {
            window.scrollTo(0, 0);
            document.body.style.overflow = 'hidden';
        } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return () => {
            document.removeEventListener('keydown', handleKey);
            document.body.style.overflow = '';
        };
    }, [onClose]);

    const getCompanyInitials = (company) => {
        if (!company) return 'C';
        return company
            .split(' ')
            .map((word) => word[0])
            .join('')
            .toUpperCase()
            .substring(0, 2);
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return 'Recently posted';
        const date = new Date(dateStr);
        return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    };

    return (
        <div className="aj-overlay" onClick={onClose}>
            <div className="aj-modal" onClick={e => e.stopPropagation()}>
                <div className="aj-header">
                    <button
                        type="button"
                        className="aj-desktop-back-btn"
                        onClick={onClose}
                        aria-label="Back to Jobs"
                        title="Back"
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="19" y1="12" x2="5" y2="12" />
                            <polyline points="12 19 5 12 12 5" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        className="aj-filter-scroll-btn left"
                        aria-label="Scroll filters left"
                        onClick={() => filtersScrollRef.current?.scrollBy({ left: -150, behavior: 'smooth' })}
                    >
                        ‹
                    </button>
                    {filterConfig && (
                        <div className="aj-header-filters" ref={filtersScrollRef}>
                            <span className="aj-filters-label">Filters</span>
                            <CustomSelect
                                options={filterConfig.FILTERS.passoutYear}
                                value={filterConfig.activeFilters.passoutYear}
                                onChange={(val) => filterConfig.toggleFilter('passoutYear', val)}
                                placeholder="🎓 Passout Year"
                            />
                            <CustomSelect
                                options={filterConfig.FILTERS.salary}
                                value={filterConfig.activeFilters.salary}
                                onChange={(val) => filterConfig.toggleFilter('salary', val)}
                                placeholder="💰 Package"
                            />
                            <CustomSelect
                                options={filterConfig.FILTERS.role}
                                value={filterConfig.activeFilters.role}
                                onChange={(val) => filterConfig.toggleFilter('role', val)}
                                placeholder="👤 Role"
                            />
                            <CustomSelect
                                options={filterConfig.FILTERS.experience}
                                value={filterConfig.activeFilters.experience}
                                onChange={(val) => filterConfig.toggleFilter('experience', val)}
                                placeholder="🎓 Experience"
                            />
                            <CustomSelect
                                options={filterConfig.FILTERS.companyType}
                                value={filterConfig.activeFilters.companyType}
                                onChange={(val) => filterConfig.toggleFilter('companyType', val)}
                                placeholder="🏢 Company"
                            />
                            <CustomSelect
                                options={filterConfig.FILTERS.jobType}
                                value={filterConfig.activeFilters.jobType}
                                onChange={(val) => filterConfig.toggleFilter('jobType', val)}
                                placeholder="💼 Job Type"
                            />
                            <CustomSelect
                                options={filterConfig.FILTERS.datePosted}
                                value={filterConfig.activeFilters.datePosted}
                                onChange={(val) => filterConfig.toggleFilter('datePosted', val)}
                                placeholder="🗓️ Date Posted"
                            />
                            <CustomSelect
                                options={[
                                    { label: 'Newest First', value: 'newest' },
                                    { label: 'Oldest First', value: 'oldest' },
                                    { label: 'A-Z', value: 'az' },
                                    { label: 'Z-A', value: 'za' }
                                ]}
                                value={filterConfig.sortType}
                                onChange={(val) => filterConfig.setSortType(val)}
                                placeholder="Sort By"
                            />
                            {(filterConfig.hasActiveFilters || modalSearch) && (
                                <button
                                    type="button"
                                    className="aj-filter-clear-btn"
                                    onClick={() => {
                                        setModalSearch('');
                                        filterConfig.onClearFilters();
                                    }}
                                    title="Remove all filters"
                                >
                                    ✕ Remove Filters
                                </button>
                            )}
                        </div>
                    )}
                    <button
                        type="button"
                        className="aj-filter-scroll-btn right"
                        aria-label="Scroll filters right"
                        onClick={() => filtersScrollRef.current?.scrollBy({ left: 150, behavior: 'smooth' })}
                    >
                        ›
                    </button>
                    <button className="aj-close" onClick={onClose}>✕</button>
                </div>
                <div className="aj-search-row">
                    <button className="aj-mobile-back-btn" onClick={onClose} aria-label="Back to Jobs">
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="19" y1="12" x2="5" y2="12" />
                            <polyline points="12 19 5 12 12 5" />
                        </svg>
                    </button>
                    <h2 className="aj-modal-title">{title} ({displayedJobs.length})</h2>
                    <div className="aj-header-search">
                        <span className="aj-header-search-icon">🔍</span>
                        <input
                            type="text"
                            value={modalSearch}
                            onChange={(e) => {
                                const val = e.target.value;
                                setModalSearch(val);
                                if (!val && initialSearch) {
                                    filterConfig?.onClearSearch?.();
                                }
                            }}
                            placeholder="Search jobs by title, company, skills, or location..."
                            aria-label="Search jobs in modal"
                        />
                        {modalSearch && (
                            <button
                                type="button"
                                className="aj-header-search-clear"
                                onClick={() => {
                                    setModalSearch('');
                                    filterConfig?.onClearSearch?.();
                                }}
                                aria-label="Clear search"
                            >
                                ×
                            </button>
                        )}
                    </div>
                </div>
                <div className="aj-content">
                    {displayedJobs.map(job => (
                        <div key={job.id} className="aj-job-card" onClick={() => openJob(job)}>
                            <div className="aj-card-top">
                                <div className="aj-company-logo">
                                    {getCompanyInitials(job.company)}
                                </div>
                                <div className="aj-card-header-info">
                                    <h3 className="aj-job-title">{job.title}</h3>
                                    <div className="aj-company-meta-row">
                                        <p className="aj-company-name">{job.company}</p>
                                        <span className="aj-card-posted-inline">
                                            🗓️ Posted on {formatDate(job.postedDate)}
                                        </span>
                                    </div>
                                </div>
                                <div className="aj-card-actions aj-desktop-actions">
                                    <span className="aj-view-details-txt">View Details &rarr;</span>
                                </div>
                            </div>

                            <div className="aj-card-badges">
                                {job.salary && (
                                    <span className="aj-badge aj-badge-green">
                                        💰 {job.salary}
                                    </span>
                                )}
                                {job.experienceLevel && (
                                    <span className="aj-badge aj-badge-teal">
                                        📅 {job.experienceLevel}
                                    </span>
                                )}
                                <span className="aj-badge aj-badge-blue">
                                    📍 {job.location || 'Multiple Locations'}
                                </span>
                                {job.jobType && (
                                    <span className="aj-badge aj-badge-purple">
                                        💼 {job.jobType}
                                    </span>
                                )}
                                {job.category && (
                                    <span className="aj-badge aj-badge-orange">
                                        🏷️ {job.category}
                                    </span>
                                )}
                            </div>

                            {job.skills && (
                                <div className="aj-card-skills-section">
                                    <div className="aj-skills-header">
                                        <h4>🛠️ Required Skills</h4>
                                    </div>
                                    <div className="aj-skills-list">
                                        {job.skills.split(',').slice(0, 8).map((skill, index) => (
                                            <span key={index} className="aj-skill-tag">{skill.trim()}</span>
                                        ))}
                                        {job.skills.split(',').length > 8 && (
                                            <span className="aj-skill-tag" style={{ background: '#f1f5f9', color: '#64748b' }}>
                                                +{job.skills.split(',').length - 8} more
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Mobile specific view details at the very bottom */}
                            <div className="aj-card-actions aj-mobile-actions">
                                <span className="aj-card-posted-bottom">
                                    🗓️ Posted on {formatDate(job.postedDate)}
                                </span>
                                <span className="aj-view-details-txt">View Details &rarr;</span>
                            </div>
                        </div>
                    ))}
                    {displayedJobs.length === 0 && (
                        <div className="aj-empty">
                            No jobs found. Try adjusting your search or filters.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default AllJobsModal;
