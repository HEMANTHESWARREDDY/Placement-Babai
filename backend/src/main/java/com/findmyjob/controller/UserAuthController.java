package com.findmyjob.controller;

import com.findmyjob.dto.UserLoginRequest;
import com.findmyjob.dto.UserRegisterRequest;
import com.findmyjob.dto.UserVerifyOtpRequest;
import com.findmyjob.model.User;
import com.findmyjob.repository.UserRepository;
import com.findmyjob.service.EmailService;
import com.findmyjob.util.JwtUtil;
import com.findmyjob.validation.PhoneValidator;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/users")
public class UserAuthController {

    private static final String USERNAME_REGEX = "^[a-zA-Z0-9_]{3,20}$";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private EmailService emailService;

    @Autowired
    private com.findmyjob.service.OtpService otpService;

    @ExceptionHandler(com.findmyjob.service.OtpService.OtpException.class)
    public ResponseEntity<?> handleOtpException(com.findmyjob.service.OtpService.OtpException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", ex.getMessage());
        if (ex.getRetryAfterSeconds() > 0) {
            body.put("retryAfterSeconds", ex.getRetryAfterSeconds());
        }
        return ResponseEntity.status(ex.getStatus()).body(body);
    }

    private String generateSixDigitOtp() {
        int code = 100000 + SECURE_RANDOM.nextInt(900000);
        return String.valueOf(code);
    }

    private java.time.LocalDate getCurrentPracticeDay() {
        return LocalDateTime.now().minusHours(1).toLocalDate();
    }

    private Map<String, Map<String, Object>> getTodaysPlayedGames(User user, java.time.LocalDate practiceDay) {
        Map<String, Map<String, Object>> activeRecords = new HashMap<>();
        if (user.getDailyGameRecords() == null) return activeRecords;
        String todayStr = practiceDay.toString();
        user.getDailyGameRecords().forEach((key, val) -> {
            if (val != null && todayStr.equals(String.valueOf(val.get("date")))) {
                activeRecords.put(key, val);
            }
        });
        return activeRecords;
    }

    private int getEffectiveStreakDays(User user, java.time.LocalDate practiceDay) {
        if (user.getLastPracticeDate() == null) return 0;
        if (user.getLastPracticeDate().isBefore(practiceDay.minusDays(1))) {
            return 0;
        }
        return user.getStreakDays();
    }

    private int getEffectiveDailyXp(User user, java.time.LocalDate practiceDay) {
        if (user.getDailyXpDate() == null || !practiceDay.toString().equals(user.getDailyXpDate())) {
            return 0;
        }
        return user.getDailyXp();
    }

    private Map<String, Object> toSafeUserMap(User user) {
        java.time.LocalDate practiceDay = getCurrentPracticeDay();
        Map<String, Object> map = new HashMap<>();
        map.put("id", user.getId());
        map.put("fullName", user.getFullName());
        map.put("username", user.getUsername());
        map.put("email", user.getEmail());
        map.put("phoneNumber", user.getPhoneNumber());
        map.put("emailVerified", user.isEmailVerified());
        map.put("active", user.isActive());
        map.put("xp", user.getXp());
        map.put("dailyXp", getEffectiveDailyXp(user, practiceDay));
        map.put("streakDays", getEffectiveStreakDays(user, practiceDay));
        map.put("dailyGameRecords", getTodaysPlayedGames(user, practiceDay));
        map.put("nextResetAt", practiceDay.plusDays(1).atTime(1, 0).toString());
        map.put("profileImage", user.getProfileImage());
        map.put("headline", user.getHeadline());
        map.put("location", user.getLocation());
        map.put("bio", user.getBio());
        map.put("linkedinUrl", user.getLinkedinUrl());
        map.put("createdAt", user.getCreatedAt());
        return map;
    }

    @GetMapping("/check-username")
    public ResponseEntity<?> checkUsername(@RequestParam(required = false) String username) {
        String trimmed = username == null ? "" : username.trim();
        if (trimmed.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "available", false,
                    "valid", false,
                    "message", "Username is required"
            ));
        }
        if (!trimmed.matches(USERNAME_REGEX)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "available", false,
                    "valid", false,
                    "message", "Username must be 3-20 characters using only letters, numbers, and underscores"
            ));
        }

        String normalized = trimmed.toLowerCase(Locale.ROOT);
        boolean taken = userRepository.existsByUsernameNormalized(normalized)
                || userRepository.existsByUsernameIgnoreCase(trimmed);
        return ResponseEntity.ok(Map.of(
                "available", !taken,
                "valid", true,
                "message", taken ? "Username is already taken" : "Username is available"
        ));
    }

    @GetMapping("/check-email")
    public ResponseEntity<?> checkEmail(@RequestParam(required = false) String email) {
        String trimmed = email == null ? "" : email.trim();
        if (trimmed.isEmpty() || trimmed.length() > 254 || !trimmed.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return ResponseEntity.badRequest().body(Map.of(
                    "available", false,
                    "valid", false,
                    "message", "Invalid email format"
            ));
        }
        String normalized = trimmed.toLowerCase(Locale.ROOT);
        boolean taken = userRepository.existsByEmailNormalized(normalized)
                || userRepository.existsByEmailIgnoreCase(trimmed);
        return ResponseEntity.ok(Map.of(
                "available", !taken,
                "valid", true,
                "message", taken ? "This email is already in use — an account is already created with this email." : "Email is available"
        ));
    }

    @PostMapping("/send-register-otp")
    public ResponseEntity<?> sendRegisterOtp(@RequestBody Map<String, String> payload,
                                             jakarta.servlet.http.HttpServletRequest httpRequest) {
        String email = payload.get("email") == null ? "" : payload.get("email").trim();
        String fullName = payload.get("fullName") == null ? "" : payload.get("fullName").trim();
        if (email.isEmpty() || email.length() > 254 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid email address."));
        }
        String normalizedEmail = email.toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailNormalized(normalizedEmail)
                || userRepository.existsByEmailIgnoreCase(email)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "This email is already in use — an account is already created with this email."));
        }
        long cooldown = otpService.sendOtp(normalizedEmail, "USER_REGISTER", fullName, otpService.extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of(
                "message", "A 6-digit verification OTP has been sent to your email. It expires in 5 minutes.",
                "cooldownSeconds", cooldown
        ));
    }

    @PostMapping("/verify-register-otp")
    public ResponseEntity<?> verifyRegisterOtp(@RequestBody Map<String, String> payload) {
        String email = payload.get("email") == null ? "" : payload.get("email").trim();
        String otp = payload.get("otp") == null ? "" : payload.get("otp").trim();
        String verificationToken = otpService.verifyOtp(email, "USER_REGISTER", otp);
        return ResponseEntity.ok(Map.of(
                "message", "Email verified successfully.",
                "verificationToken", verificationToken
        ));
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody UserRegisterRequest request) {
        String fullName = request.getFullName().trim();
        String username = request.getUsername().trim();
        String normalizedUsername = username.toLowerCase(Locale.ROOT);
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);
        String phone = request.getPhoneNumber().trim();
        String normalizedPhone = PhoneValidator.normalizeToE164(phone);

        if (userRepository.existsByUsernameNormalized(normalizedUsername)
                || userRepository.existsByUsernameIgnoreCase(username)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Username is already taken",
                    "errors", Map.of("username", "Username is already taken")
            ));
        }
        if (userRepository.existsByEmailNormalized(email)
                || userRepository.existsByEmailIgnoreCase(email)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Email is already registered",
                    "errors", Map.of("email", "Email is already registered")
            ));
        }
        if (userRepository.existsByPhoneNormalized(normalizedPhone)
                || userRepository.existsByPhoneNumber(phone)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Phone number is already registered",
                    "errors", Map.of("phoneNumber", "Phone number is already registered")
            ));
        }

        // Enforce email OTP verification before creating user account
        otpService.consumeVerificationToken(email, "USER_REGISTER", request.getVerificationToken());

        User user = new User();
        user.setFullName(fullName);
        user.setUsername(username);
        user.setUsernameNormalized(normalizedUsername);
        user.setEmail(email);
        user.setEmailNormalized(email);
        user.setPhoneNumber(phone);
        user.setPhoneNormalized(normalizedPhone);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setEmailVerified(true);
        user.setActive(true);

        try {
            User saved = userRepository.save(user);
            try {
                emailService.sendUserWelcomeEmail(saved.getEmail(), saved.getFullName(), saved.getUsername());
            } catch (Exception e) {
                System.err.println("Welcome email failed for " + saved.getEmail() + ": " + e.getMessage());
            }
            String token = jwtUtil.generateToken("user_" + saved.getId());
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "message", "Account created successfully!",
                    "token", token,
                    "user", toSafeUserMap(saved)
            ));
        } catch (DuplicateKeyException ex) {
            String msg = ex.getMessage() != null ? ex.getMessage().toLowerCase(Locale.ROOT) : "";
            if (msg.contains("email")) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                        "error", "Email is already registered",
                        "errors", Map.of("email", "Email is already registered")
                ));
            }
            if (msg.contains("phone")) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                        "error", "Phone number is already registered",
                        "errors", Map.of("phoneNumber", "Phone number is already registered")
                ));
            }
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Username is already taken",
                    "errors", Map.of("username", "Username is already taken")
            ));
        }
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<?> verifyOtp(@Valid @RequestBody UserVerifyOtpRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
        Optional<User> userOpt = userRepository.findFirstByEmailNormalized(normalizedEmail);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByEmailIgnoreCase(normalizedEmail);
        }
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User account not found"));
        }

        User user = userOpt.get();
        if (user.isEmailVerified() && user.isActive()) {
            String token = jwtUtil.generateToken("user_" + user.getId());
            return ResponseEntity.ok(Map.of(
                    "message", "Account is already verified",
                    "token", token,
                    "user", toSafeUserMap(user)
            ));
        }

        if (user.getEmailOtp() == null || user.getEmailOtpExpiry() == null
                || LocalDateTime.now().isAfter(user.getEmailOtpExpiry())) {
            return ResponseEntity.badRequest().body(Map.of("error", "OTP has expired. Please request a new OTP."));
        }

        if (!user.getEmailOtp().equals(request.getOtp().trim())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid OTP code"));
        }

        user.setEmailVerified(true);
        user.setActive(true);
        user.setEmailOtp(null);
        user.setEmailOtpExpiry(null);
        User saved = userRepository.save(user);

        String token = jwtUtil.generateToken("user_" + saved.getId());
        return ResponseEntity.ok(Map.of(
                "message", "Email verified and account activated successfully!",
                "token", token,
                "user", toSafeUserMap(saved)
        ));
    }

    @PostMapping("/resend-otp")
    public ResponseEntity<?> resendOtp(@RequestBody Map<String, String> payload) {
        String email = payload.get("email");
        if (email == null || email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email is required"));
        }
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        Optional<User> userOpt = userRepository.findFirstByEmailNormalized(normalizedEmail);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByEmailIgnoreCase(normalizedEmail);
        }
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User account not found"));
        }

        User user = userOpt.get();
        if (user.isEmailVerified() && user.isActive()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Account is already verified"));
        }

        String otp = generateSixDigitOtp();
        user.setEmailOtp(passwordEncoder.encode(otp));
        user.setEmailOtpExpiry(LocalDateTime.now().plusMinutes(5));
        userRepository.save(user);
        emailService.sendOtpEmail(user.getEmail(), user.getFullName(), otp, false, 5);

        return ResponseEntity.ok(Map.of("message", "A new 6-digit verification OTP has been sent to your email."));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> payload,
                                            jakarta.servlet.http.HttpServletRequest httpRequest) {
        String rawEmail = payload.get("email");
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        if (email.isEmpty() || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid email address."));
        }

        Optional<User> userOpt = userRepository.findFirstByEmailNormalized(email);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByEmailIgnoreCase(email);
        }
        if (userOpt.isEmpty()) {
            // Decoy success to prevent email enumeration
            return ResponseEntity.ok(Map.of(
                    "message", "If this email is registered, a 6-digit OTP has been sent.",
                    "cooldownSeconds", com.findmyjob.service.OtpService.RESEND_COOLDOWN_SECONDS
            ));
        }

        long cooldown = otpService.sendOtp(email, "USER_RESET", userOpt.get().getFullName(), otpService.extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of(
                "message", "Password reset OTP sent to your email. It expires in 5 minutes.",
                "cooldownSeconds", cooldown
        ));
    }

    @PostMapping("/verify-reset-otp")
    public ResponseEntity<?> verifyResetOtp(@RequestBody Map<String, String> payload) {
        String email = payload.get("email");
        String otp = payload.get("otp");
        String resetToken = otpService.verifyOtp(email, "USER_RESET", otp);
        return ResponseEntity.ok(Map.of(
                "message", "OTP verified.",
                "resetToken", resetToken
        ));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> payload) {
        String email = payload.get("email") == null ? "" : payload.get("email").trim().toLowerCase(Locale.ROOT);
        String resetToken = payload.get("resetToken");
        String newPassword = payload.get("password");

        if (newPassword == null || !newPassword.matches("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s])\\S{8,64}$")) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Password must be 8-64 chars with uppercase, lowercase, number, special character, and no whitespace."
            ));
        }

        otpService.consumeVerificationToken(email, "USER_RESET", resetToken);

        Optional<User> userOpt = userRepository.findFirstByEmailNormalized(email);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByEmailIgnoreCase(email);
        }
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User account not found."));
        }

        User user = userOpt.get();
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        return ResponseEntity.ok(Map.of("message", "Password reset successfully. Please log in with your new password."));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody UserLoginRequest request) {
        String raw = request.getUsernameOrEmail().trim();
        String normalized = raw.toLowerCase(Locale.ROOT);

        Optional<User> userOpt = userRepository.findFirstByUsernameNormalized(normalized);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByEmailNormalized(normalized);
        }
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByUsernameIgnoreCase(raw);
        }
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findFirstByEmailIgnoreCase(raw);
        }

        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid username/email or password"));
        }

        User user = userOpt.get();
        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid username/email or password"));
        }

        if (!user.isEmailVerified() || !user.isActive()) {
            user.setEmailVerified(true);
            user.setActive(true);
            user.setEmailOtp(null);
            user.setEmailOtpExpiry(null);
            user = userRepository.save(user);
        }

        String token = jwtUtil.generateToken("user_" + user.getId());
        return ResponseEntity.ok(Map.of(
                "message", "Login successful",
                "token", token,
                "user", toSafeUserMap(user)
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Not authenticated"));
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Not a user account"));
        }
        String userId = principal.substring("user_".length());
        return userRepository.findById(userId)
                .<ResponseEntity<?>>map(user -> ResponseEntity.ok(Map.of("user", toSafeUserMap(user))))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found")));
    }

    @PutMapping("/me")
    public ResponseEntity<?> updateCurrentUser(@RequestBody Map<String, Object> payload) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Not authenticated"));
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Not a user account"));
        }
        String userId = principal.substring("user_".length());
        Optional<User> userOpt = userRepository.findById(userId);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        User user = userOpt.get();

        if (payload.containsKey("fullName")) {
            String fullName = payload.get("fullName") != null ? String.valueOf(payload.get("fullName")).trim() : "";
            if (fullName.length() < 3 || fullName.length() > 100 || !fullName.matches("^[\\p{L}][\\p{L}\\s\\-']+$")) {
                return ResponseEntity.badRequest().body(Map.of("error", "Full name must be 3-100 characters using letters, spaces, hyphens, or apostrophes."));
            }
            user.setFullName(fullName.replaceAll("\\s+", " "));
        }

        if (payload.containsKey("username")) {
            String username = payload.get("username") != null ? String.valueOf(payload.get("username")).trim() : "";
            if (!username.matches(USERNAME_REGEX)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Username must be 3-20 characters using only letters, numbers, and underscores."));
            }
            String normalizedUsername = username.toLowerCase(Locale.ROOT);
            if (!normalizedUsername.equals(user.getUsernameNormalized())
                    && (userRepository.existsByUsernameNormalized(normalizedUsername)
                        || userRepository.existsByUsernameIgnoreCase(username))) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Username is already taken."));
            }
            user.setUsername(username);
            user.setUsernameNormalized(normalizedUsername);
        }

        if (payload.containsKey("email")) {
            String email = payload.get("email") != null ? String.valueOf(payload.get("email")).trim().toLowerCase(Locale.ROOT) : "";
            if (email.isEmpty() || email.length() > 254 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
                return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid email address (max 254 characters)."));
            }
            if (!email.equals(user.getEmailNormalized())
                    && (userRepository.existsByEmailNormalized(email)
                        || userRepository.existsByEmailIgnoreCase(email))) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Email address is already registered to another account."));
            }
            user.setEmail(email);
            user.setEmailNormalized(email);
        }

        if (payload.containsKey("phoneNumber")) {
            String phone = payload.get("phoneNumber") != null ? String.valueOf(payload.get("phoneNumber")).trim() : "";
            PhoneValidator validator = new PhoneValidator();
            if (phone.isEmpty() || !validator.isValid(phone, null)) {
                return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid international phone number (7-15 digits)."));
            }
            String normalizedPhone = PhoneValidator.normalizeToE164(phone);
            if (normalizedPhone != null && !normalizedPhone.equals(user.getPhoneNormalized())
                    && userRepository.existsByPhoneNormalized(normalizedPhone)) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "This phone number is already linked to another account."));
            }
            user.setPhoneNumber(phone);
            user.setPhoneNormalized(normalizedPhone);
        }

        if (payload.containsKey("headline")) {
            String headline = payload.get("headline") != null ? String.valueOf(payload.get("headline")).trim() : "";
            if (headline.length() > 120 || headline.matches("(?i).*<[^>]*>.*")) {
                return ResponseEntity.badRequest().body(Map.of("error", "Headline must be under 120 characters without HTML tags."));
            }
            user.setHeadline(headline);
        }

        if (payload.containsKey("location")) {
            String location = payload.get("location") != null ? String.valueOf(payload.get("location")).trim() : "";
            if (location.length() > 80 || location.matches("(?i).*<[^>]*>.*")) {
                return ResponseEntity.badRequest().body(Map.of("error", "Location must be under 80 characters without HTML tags."));
            }
            user.setLocation(location);
        }

        if (payload.containsKey("bio")) {
            String bio = payload.get("bio") != null ? String.valueOf(payload.get("bio")).trim() : "";
            if (bio.length() > 500 || bio.matches("(?i).*(<[^>]*>|javascript:|on\\w+\\s*=).*")) {
                return ResponseEntity.badRequest().body(Map.of("error", "Bio must not exceed 500 characters or contain HTML/scripts."));
            }
            user.setBio(bio);
        }

        if (payload.containsKey("linkedinUrl")) {
            String linkedin = payload.get("linkedinUrl") != null ? String.valueOf(payload.get("linkedinUrl")).trim() : "";
            if (!linkedin.isEmpty() && !linkedin.matches("^https?://(www\\.)?linkedin\\.com/.*$")) {
                return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid LinkedIn URL (https://linkedin.com/...)."));
            }
            user.setLinkedinUrl(linkedin);
        }

        if (payload.containsKey("profileImage")) {
            String img = payload.get("profileImage") != null ? String.valueOf(payload.get("profileImage")).trim() : "";
            if (!img.isEmpty()) {
                if (!img.startsWith("data:image/") || img.length() > 2_800_000) {
                    return ResponseEntity.badRequest().body(Map.of("error", "Profile image must be a valid image under 2 MB."));
                }
            }
            user.setProfileImage(img.isEmpty() ? null : img);
        }

        User saved = userRepository.save(user);
        return ResponseEntity.ok(Map.of(
                "message", "Profile updated successfully!",
                "user", toSafeUserMap(saved)
        ));
    }

    private List<Map<String, Object>> buildTop3Leaderboard() {
        String practiceDayStr = getCurrentPracticeDay().toString();
        List<User> topUsers = userRepository
                .findTop3ByActiveTrueAndEmailVerifiedTrueAndDailyXpDateOrderByDailyXpDescXpDescCreatedAtAsc(practiceDayStr);
        java.util.List<Map<String, Object>> result = new java.util.ArrayList<>();
        for (int i = 0; i < topUsers.size(); i++) {
            User u = topUsers.get(i);
            Map<String, Object> row = new HashMap<>();
            row.put("id", u.getId());
            row.put("name", (u.getFullName() != null && !u.getFullName().isBlank()) ? u.getFullName() : u.getUsername());
            row.put("username", u.getUsername());
            row.put("xp", u.getDailyXp());
            row.put("totalXp", u.getXp());
            row.put("rank", i + 1);
            result.add(row);
        }
        return result;
    }

    @GetMapping("/leaderboard")
    public ResponseEntity<?> getTop3Leaderboard() {
        return ResponseEntity.ok(buildTop3Leaderboard());
    }

    @PostMapping("/practice-xp")
    public ResponseEntity<?> addPracticeXp(@RequestBody Map<String, Object> payload) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Please log in to earn PracticeHub XP"));
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only user accounts can earn PracticeHub XP"));
        }
        String gameKey = payload != null && payload.get("gameKey") != null
                ? String.valueOf(payload.get("gameKey")).trim()
                : "";
        if (gameKey.isEmpty() || gameKey.length() > 50) {
            return ResponseEntity.badRequest().body(Map.of("error", "Valid gameKey is required"));
        }

        int amount = 0;
        if (payload.get("amount") != null) {
            try {
                amount = Integer.parseInt(String.valueOf(payload.get("amount")));
            } catch (NumberFormatException ignored) {}
        }
        if (amount < 0 || amount > 300) {
            return ResponseEntity.badRequest().body(Map.of("error", "XP amount must be between 0 and 300"));
        }

        String userId = principal.substring("user_".length());
        Optional<User> userOpt = userRepository.findById(userId);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        User user = userOpt.get();
        if (!user.isActive() || !user.isEmailVerified()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Please verify your email to earn XP"));
        }

        java.time.LocalDate practiceDay = getCurrentPracticeDay();
        String practiceDayStr = practiceDay.toString();
        if (user.getDailyGameRecords() == null) {
            user.setDailyGameRecords(new HashMap<>());
        }
        Map<String, Object> existingPlay = user.getDailyGameRecords().get(gameKey);
        if (existingPlay != null && practiceDayStr.equals(String.valueOf(existingPlay.get("date")))) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "You have already played this game today. Come back after 1:00 AM tomorrow!",
                    "dailyGameRecords", getTodaysPlayedGames(user, practiceDay)
            ));
        }

        Map<String, Object> record = new HashMap<>();
        record.put("date", practiceDayStr);
        record.put("score", amount);
        record.put("playedAt", LocalDateTime.now().toString());
        user.getDailyGameRecords().put(gameKey, record);

        int currentDailyXp = getEffectiveDailyXp(user, practiceDay);
        user.setDailyXp(currentDailyXp + amount);
        user.setDailyXpDate(practiceDayStr);
        user.setXp(user.getXp() + amount);
        if (user.getLastPracticeDate() == null) {
            user.setStreakDays(1);
        } else if (user.getLastPracticeDate().equals(practiceDay.minusDays(1))) {
            user.setStreakDays(user.getStreakDays() + 1);
        } else if (!user.getLastPracticeDate().equals(practiceDay)) {
            user.setStreakDays(1);
        }
        user.setLastPracticeDate(practiceDay);

        User saved = userRepository.save(user);
        return ResponseEntity.ok(Map.of(
                "xp", saved.getXp(),
                "dailyXp", saved.getDailyXp(),
                "streakDays", saved.getStreakDays(),
                "dailyGameRecords", getTodaysPlayedGames(saved, practiceDay),
                "leaderboard", buildTop3Leaderboard()
        ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<?> handleValidationErrors(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new HashMap<>();
        for (FieldError err : ex.getBindingResult().getFieldErrors()) {
            String field = err.getField();
            if ("passwordsMatching".equals(field)) field = "confirmPassword";
            else if ("fullNameLengthValid".equals(field)) field = "fullName";
            fieldErrors.putIfAbsent(field, err.getDefaultMessage());
        }
        String firstError = fieldErrors.values().stream().findFirst().orElse("Validation failed");
        return ResponseEntity.badRequest().body(Map.of(
                "error", firstError,
                "errors", fieldErrors
        ));
    }
}
