package com.findmyjob.service;

import com.findmyjob.model.EmailOtp;
import com.findmyjob.repository.EmailOtpRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class OtpService {

    public static final int OTP_EXPIRY_MINUTES = 5;
    public static final int MAX_ATTEMPTS = 5;
    public static final long RESEND_COOLDOWN_SECONDS = 45;
    private static final long RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000L; // 15 minutes
    private static final int MAX_SENDS_PER_EMAIL_WINDOW = 5;
    private static final int MAX_SENDS_PER_IP_WINDOW = 15;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final Map<String, Deque<Long>> emailSendTimestamps = new ConcurrentHashMap<>();
    private final Map<String, Deque<Long>> ipSendTimestamps = new ConcurrentHashMap<>();

    @Autowired
    private EmailOtpRepository emailOtpRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private EmailService emailService;

    public static class OtpException extends RuntimeException {
        private final int status;
        private final long retryAfterSeconds;

        public OtpException(int status, String message, long retryAfterSeconds) {
            super(message);
            this.status = status;
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public int getStatus() {
            return status;
        }

        public long getRetryAfterSeconds() {
            return retryAfterSeconds;
        }
    }

    public String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    public String extractClientIp(HttpServletRequest request) {
        if (request == null) return "unknown";
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    private void checkRateLimit(Map<String, Deque<Long>> store, String key, int maxAllowed, String errorMsg) {
        long now = System.currentTimeMillis();
        Deque<Long> deque = store.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && now - deque.peekFirst() > RATE_LIMIT_WINDOW_MS) {
                deque.pollFirst();
            }
            if (deque.size() >= maxAllowed) {
                long oldest = deque.peekFirst();
                long retryAfter = Math.max(1, (RATE_LIMIT_WINDOW_MS - (now - oldest) + 999) / 1000);
                throw new OtpException(429, errorMsg, retryAfter);
            }
            deque.addLast(now);
        }
    }

    private String generateSixDigitOtp() {
        int code = 100000 + SECURE_RANDOM.nextInt(900000);
        return String.valueOf(code);
    }

    private String sha256Hex(String raw) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    /**
     * Generates a 6-digit OTP, stores only its BCrypt hash with 5-minute expiry,
     * enforces 45s resend cooldown and 15-min email/IP rate limits, and sends via Resend API.
     */
    public long sendOtp(String rawEmail, String purpose, String recipientName, String clientIp) {
        String email = normalizeEmail(rawEmail);
        if (email.isEmpty()) {
            throw new OtpException(400, "Valid email address is required.", 0);
        }

        Optional<EmailOtp> existingOpt = emailOtpRepository.findByEmailNormalizedAndPurpose(email, purpose);
        if (existingOpt.isPresent()) {
            EmailOtp existing = existingOpt.get();
            if (existing.getLastSentAt() != null) {
                long elapsed = Duration.between(existing.getLastSentAt(), LocalDateTime.now()).getSeconds();
                if (elapsed < RESEND_COOLDOWN_SECONDS) {
                    long wait = RESEND_COOLDOWN_SECONDS - elapsed;
                    throw new OtpException(429, "Please wait " + wait + " seconds before requesting another OTP.", wait);
                }
            }
        }

        checkRateLimit(
                emailSendTimestamps,
                purpose + ":" + email,
                MAX_SENDS_PER_EMAIL_WINDOW,
                "Too many OTP requests for this email. Please try again later."
        );
        checkRateLimit(
                ipSendTimestamps,
                clientIp,
                MAX_SENDS_PER_IP_WINDOW,
                "Too many OTP requests from your network. Please try again later."
        );

        String otp = generateSixDigitOtp();
        EmailOtp record = existingOpt.orElseGet(EmailOtp::new);
        record.setEmailNormalized(email);
        record.setPurpose(purpose);
        record.setOtpHash(passwordEncoder.encode(otp));
        record.setVerificationTokenHash(null);
        record.setVerified(false);
        record.setAttempts(0);
        record.setLastSentAt(LocalDateTime.now());
        record.setExpiresAt(LocalDateTime.now().plusMinutes(OTP_EXPIRY_MINUTES));
        record.setCreatedAt(LocalDateTime.now());

        emailOtpRepository.save(record);

        boolean isReset = purpose.endsWith("_RESET");
        emailService.sendOtpEmail(email, recipientName, otp, isReset, OTP_EXPIRY_MINUTES);
        return RESEND_COOLDOWN_SECONDS;
    }

    /**
     * Verifies the 6-digit OTP against the stored BCrypt hash.
     * Enforces 5-minute expiry and maximum 5 attempts.
     * Returns a one-time verificationToken for completing registration or password reset.
     */
    public String verifyOtp(String rawEmail, String purpose, String rawOtp) {
        String email = normalizeEmail(rawEmail);
        String otp = rawOtp == null ? "" : rawOtp.trim();
        if (!otp.matches("^\\d{6}$")) {
            throw new OtpException(400, "Please enter a valid 6-digit OTP code.", 0);
        }

        EmailOtp record = emailOtpRepository.findByEmailNormalizedAndPurpose(email, purpose)
                .orElseThrow(() -> new OtpException(400, "No active OTP found. Please request a new code.", 0));

        if (record.getExpiresAt() == null || LocalDateTime.now().isAfter(record.getExpiresAt())) {
            emailOtpRepository.delete(record);
            throw new OtpException(400, "OTP has expired after 5 minutes. Please request a new code.", 0);
        }

        if (record.getAttempts() >= MAX_ATTEMPTS) {
            emailOtpRepository.delete(record);
            throw new OtpException(429, "Maximum verification attempts exceeded. Please request a new OTP.", 0);
        }

        if (!passwordEncoder.matches(otp, record.getOtpHash())) {
            int nextAttempts = record.getAttempts() + 1;
            record.setAttempts(nextAttempts);
            if (nextAttempts >= MAX_ATTEMPTS) {
                emailOtpRepository.delete(record);
                throw new OtpException(429, "Too many invalid attempts. Please request a new OTP.", 0);
            }
            emailOtpRepository.save(record);
            int remaining = MAX_ATTEMPTS - nextAttempts;
            throw new OtpException(400, "Invalid OTP. " + remaining + (remaining == 1 ? " attempt" : " attempts") + " remaining.", 0);
        }

        String verificationToken = UUID.randomUUID().toString();
        record.setVerified(true);
        record.setVerificationTokenHash(sha256Hex(verificationToken));
        record.setExpiresAt(LocalDateTime.now().plusMinutes(10)); // 10 min window to submit final form
        emailOtpRepository.save(record);
        return verificationToken;
    }

    /**
     * Validates and consumes the one-time verification token before account creation or password reset.
     */
    public void consumeVerificationToken(String rawEmail, String purpose, String rawToken) {
        String email = normalizeEmail(rawEmail);
        String token = rawToken == null ? "" : rawToken.trim();
        if (token.isEmpty()) {
            throw new OtpException(400, "Email OTP verification is required before continuing.", 0);
        }

        EmailOtp record = emailOtpRepository.findByEmailNormalizedAndPurpose(email, purpose)
                .orElseThrow(() -> new OtpException(400, "Verification session not found or expired. Please verify your email again.", 0));

        if (!record.isVerified() || record.getVerificationTokenHash() == null) {
            throw new OtpException(400, "Please verify the 6-digit OTP sent to your email first.", 0);
        }

        if (record.getExpiresAt() == null || LocalDateTime.now().isAfter(record.getExpiresAt())) {
            emailOtpRepository.delete(record);
            throw new OtpException(400, "Verification session expired. Please request a new OTP.", 0);
        }

        if (!MessageDigest.isEqual(
                record.getVerificationTokenHash().getBytes(StandardCharsets.UTF_8),
                sha256Hex(token).getBytes(StandardCharsets.UTF_8))) {
            throw new OtpException(400, "Invalid verification token. Please verify your email again.", 0);
        }

        emailOtpRepository.delete(record);
    }
}
