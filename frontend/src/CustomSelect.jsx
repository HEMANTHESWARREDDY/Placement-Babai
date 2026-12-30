import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import './CustomSelect.css';

const CustomSelect = ({ options, value, onChange, placeholder, theme = 'light' }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [dropdownStyle, setDropdownStyle] = useState({});
    const containerRef = useRef(null);

    const handleSelect = (optionValue) => {
        onChange(optionValue);
        setIsOpen(false);
    };

    const selectedOption = options.find(opt => opt.value === value);

    const openDropdown = () => {
        if (containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
            const width = Math.max(rect.width, 160);
            const maxLeft = isMobile ? Math.max(8, window.innerWidth - width - 8) : rect.left;
            setDropdownStyle({
                position: 'fixed',
                top: rect.bottom + 6,
                left: isMobile ? Math.min(rect.left, maxLeft) : rect.left,
                width,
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
        <div
            id="custom-select-portal"
            className={`custom-select-options theme-${theme}`}
            style={dropdownStyle}
        >
            {options.map((option) => (
                <div
                    key={option.value}
                    className={`custom-option ${value === option.value ? 'selected' : ''}`}
                    onClick={() => handleSelect(option.value)}
                >
                    {option.label}
                </div>
            ))}
        </div>,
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
