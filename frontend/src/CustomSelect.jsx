import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import './CustomSelect.css';

const CustomSelect = ({ options, value, onChange, placeholder, theme = 'light' }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 768 : false));
    const [dropdownStyle, setDropdownStyle] = useState({});
    const containerRef = useRef(null);

    const handleSelect = (optionValue) => {
        onChange(optionValue);
        setIsOpen(false);
    };

    const selectedOption = options.find(opt => opt.value === value);

    const openDropdown = () => {
        const mobileNow = typeof window !== 'undefined' && window.innerWidth <= 768;
        setIsMobile(mobileNow);
        if (!mobileNow && containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            setDropdownStyle({
                position: 'fixed',
                top: rect.bottom + 6,
                left: rect.left,
                width: Math.max(rect.width, 160),
                zIndex: 99999,
            });
        }
        setIsOpen(prev => !prev);
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                // Also check if click was inside the portal dropdown
                const portal = document.getElementById('custom-select-portal');
                if (portal && portal.contains(event.target)) return;
                setIsOpen(false);
            }
        };

        const handleScroll = (event) => {
            if (typeof window !== 'undefined' && window.innerWidth <= 768) return;
            const portal = document.getElementById('custom-select-portal');
            // If the user is scrolling the dropdown itself, don't close it
            if (portal && portal.contains(event.target)) return;
            setIsOpen(false);
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('touchstart', handleClickOutside);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, []);

    const dropdownPortal = isOpen ? ReactDOM.createPortal(
        <>
            {isMobile && (
                <div
                    className="custom-select-mobile-backdrop"
                    onClick={() => setIsOpen(false)}
                />
            )}
            <div
                id="custom-select-portal"
                className={`custom-select-options theme-${theme} ${isMobile ? 'mobile-sheet' : ''}`}
                style={isMobile ? undefined : dropdownStyle}
            >
                {isMobile && (
                    <div className="custom-select-mobile-header">
                        <span className="custom-select-mobile-title">{placeholder}</span>
                        <button
                            type="button"
                            className="custom-select-mobile-close"
                            onClick={() => setIsOpen(false)}
                            aria-label="Close filter"
                        >
                            ✕
                        </button>
                    </div>
                )}
                <div className="custom-select-options-list">
                    {options.map((option) => (
                        <div
                            key={option.value}
                            className={`custom-option ${value === option.value ? 'selected' : ''}`}
                            onClick={() => handleSelect(option.value)}
                        >
                            <span>{option.label}</span>
                            {isMobile && value === option.value && <span className="custom-option-check">✓</span>}
                        </div>
                    ))}
                </div>
            </div>
        </>,
        document.body
    ) : null;

    return (
        <div
            className={`custom-select-container theme-${theme} ${isOpen ? 'open' : ''} ${value ? 'active' : ''}`}
            ref={containerRef}
        >
            <div className="custom-select-trigger" onClick={openDropdown}>
                <span className="select-value">
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <span className="select-arrow">▼</span>
            </div>
            {dropdownPortal}
        </div>
    );
};

export default CustomSelect;
