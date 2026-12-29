package com.findmyjob.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * In-memory per-IP rate limiter for authentication, OTP, password-reset, and AI endpoints
 * to mitigate brute-force attacks, OTP flooding, and API quota abuse.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;
    private static final int AUTH_LIMIT_PER_MIN = 20;
    private static final int AI_LIMIT_PER_MIN = 25;
    private static final int MAX_TRACKED_KEYS = 10_000;

    private static final class WindowCounter {
        volatile long windowStartMs;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long now) {
            this.windowStartMs = now;
        }
    }

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        int limit = resolveLimit(path, request.getMethod());
        if (limit <= 0) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = extractClientIp(request);
        String bucket = (limit == AUTH_LIMIT_PER_MIN ? "auth:" : "ai:") + clientIp;
        long now = System.currentTimeMillis();

        if (counters.size() > MAX_TRACKED_KEYS) {
            counters.entrySet().removeIf(e -> now - e.getValue().windowStartMs > WINDOW_MS);
        }

        WindowCounter counter = counters.computeIfAbsent(bucket, k -> new WindowCounter(now));
        synchronized (counter) {
            if (now - counter.windowStartMs >= WINDOW_MS) {
                counter.windowStartMs = now;
                counter.count.set(0);
            }
            if (counter.count.incrementAndGet() > limit) {
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write("{\"error\":\"Too many requests. Please wait a minute and try again.\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private int resolveLimit(String path, String method) {
        if (!"POST".equalsIgnoreCase(method)) {
            return -1;
        }
        if (path.equals("/api/auth/login")
                || path.equals("/api/users/login")
                || path.equals("/api/users/register")
                || path.equals("/api/users/send-register-otp")
                || path.equals("/api/users/verify-register-otp")
                || path.equals("/api/users/verify-otp")
                || path.equals("/api/users/resend-otp")
                || path.equals("/api/users/forgot-password")
                || path.equals("/api/users/verify-reset-otp")
                || path.equals("/api/users/reset-password")
                || path.equals("/api/mentors/login")
                || path.equals("/api/mentors/send-register-otp")
                || path.equals("/api/mentors/verify-register-otp")
                || path.equals("/api/mentors/forgot-password")
                || path.equals("/api/mentors/verify-code")
                || path.equals("/api/mentors/reset-password")) {
            return AUTH_LIMIT_PER_MIN;
        }
        if (path.equals("/api/chat")
                || path.equals("/api/jobs/general-ats-check")
                || (path.startsWith("/api/jobs/") && path.endsWith("/ats-check"))) {
            return AI_LIMIT_PER_MIN;
        }
        if (path.equals("/api/bookings/create")
                || path.equals("/api/mentors/apply")
                || path.equals("/api/questions/record-search")
                || path.startsWith("/api/analytics/")) {
            return 30;
        }
        return -1;
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
