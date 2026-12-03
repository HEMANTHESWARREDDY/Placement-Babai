import { API_BASE_URL } from './config';

export const recordSessionJoin = async (sessionId) => {
    if (!sessionId) return;
    try {
        const headers = {};
        const token = localStorage.getItem('userToken');
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
        await fetch(`${API_BASE_URL}/api/analytics/join/session/${sessionId}`, {
            method: 'POST',
            headers
        });
    } catch (error) {
        console.error('Error recording session join:', error);
    }
};
