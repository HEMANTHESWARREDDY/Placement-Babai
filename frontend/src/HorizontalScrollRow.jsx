import React, { useRef, useState, useEffect, useCallback } from 'react';
import './HorizontalScrollRow.css';

function HorizontalScrollRow({ className = '', theme = 'light', children }) {
    const scrollRef = useRef(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const updateScrollState = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        const { scrollLeft, scrollWidth, clientWidth } = el;
        setCanScrollLeft(scrollLeft > 4);
        setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
    }, []);

    useEffect(() => {
        updateScrollState();
        const el = scrollRef.current;
        window.addEventListener('resize', updateScrollState);
        let ro;
        if (typeof ResizeObserver !== 'undefined' && el) {
            ro = new ResizeObserver(updateScrollState);
            ro.observe(el);
        }
        return () => {
            window.removeEventListener('resize', updateScrollState);
            if (ro) ro.disconnect();
        };
    }, [updateScrollState, children]);

    const scrollByAmount = (delta) => {
        const el = scrollRef.current;
        if (!el) return;
        el.scrollBy({ left: delta, behavior: 'smooth' });
    };

    return (
        <div className={`hsr-wrap hsr-theme-${theme}`}>
            {canScrollLeft && (
                <button
                    type="button"
                    className="hsr-arrow hsr-arrow-left"
                    onClick={() => scrollByAmount(-160)}
                    aria-label="Scroll left"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 18 9 12 15 6" />
                    </svg>
                </button>
            )}
            <div
                ref={scrollRef}
                className={className}
                onScroll={updateScrollState}
            >
                {children}
            </div>
            {canScrollRight && (
                <button
                    type="button"
                    className="hsr-arrow hsr-arrow-right"
                    onClick={() => scrollByAmount(160)}
                    aria-label="Scroll right"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                    </svg>
                </button>
            )}
        </div>
    );
}

export default HorizontalScrollRow;
