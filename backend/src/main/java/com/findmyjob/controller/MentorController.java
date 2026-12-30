package com.findmyjob.controller;

import com.findmyjob.dto.MentorApplicationRequest;
import com.findmyjob.model.Mentor;
import com.findmyjob.model.MentorApplicant;
import com.findmyjob.repository.MentorApplicantRepository;
import com.findmyjob.repository.MentorRepository;
import com.findmyjob.repository.BookingRepository;
import com.findmyjob.service.EmailService;
import com.findmyjob.util.JwtUtil;
import com.findmyjob.validation.PhoneValidator;
import com.findmyjob.validation.SkillsValidator;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/mentors")
public class MentorController {

    @Autowired
    private MentorRepository mentorRepository;

    @Autowired
    private MentorApplicantRepository mentorApplicantRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private volatile List<Mentor> cachedApprovedMentors;
    private volatile long cachedApprovedMentorsAt = 0L;
    private static final long MENTORS_CACHE_TTL_MS = 2L * 60 * 1000;

    @Autowired
    private JwtUtil jwtUtil;

    private static final String USERNAME_REGEX = "^[a-zA-Z0-9_]{3,20}$";

    private boolean isUsernameTaken(String username, String normalizedUsername) {
        return mentorRepository.existsByUsernameNormalized(normalizedUsername)
                || mentorRepository.existsByUsernameIgnoreCase(username)
                || mentorApplicantRepository.existsByUsernameNormalized(normalizedUsername)
                || mentorApplicantRepository.existsByUsernameIgnoreCase(username);
    }

    // Public API to check username availability (case-insensitive)
    @GetMapping("/check-username")
    public ResponseEntity<?> checkUsernameAvailability(@RequestParam(required = false) String username) {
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
        boolean taken = isUsernameTaken(trimmed, normalized);
        return ResponseEntity.ok(Map.of(
                "available", !taken,
                "valid", true,
                "username", trimmed,
                "message", taken ? "Username is already taken" : "Username is available"
        ));
    }

    private boolean isEmailTaken(String email, String normalizedEmail) {
        return mentorRepository.existsByEmailNormalized(normalizedEmail)
                || mentorRepository.existsByEmailIgnoreCase(email)
                || mentorApplicantRepository.existsByEmailNormalized(normalizedEmail)
                || mentorApplicantRepository.existsByEmailIgnoreCase(email);
    }

    private boolean isPhoneTaken(String rawPhone, String normalizedPhone) {
        return mentorRepository.existsByPhoneNormalized(normalizedPhone)
                || mentorRepository.existsByPhone(rawPhone)
                || mentorApplicantRepository.existsByPhoneNormalized(normalizedPhone)
                || mentorApplicantRepository.existsByPhone(rawPhone);
    }

    // Public API to check email availability (case-insensitive)
    @GetMapping("/check-email")
    public ResponseEntity<?> checkEmailAvailability(@RequestParam(required = false) String email) {
        String trimmed = email == null ? "" : email.trim();
        if (trimmed.isEmpty() || trimmed.length() > 254 || !trimmed.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return ResponseEntity.badRequest().body(Map.of(
                    "available", false,
                    "valid", false,
                    "message", "Invalid email format"
            ));
        }
        String normalized = trimmed.toLowerCase(Locale.ROOT);
        boolean taken = isEmailTaken(trimmed, normalized);
        return ResponseEntity.ok(Map.of(
                "available", !taken,
                "valid", true,
                "message", taken ? "Email is already registered" : "Email is available"
        ));
    }

    @PostMapping("/send-register-otp")
    public ResponseEntity<?> sendMentorRegisterOtp(@RequestBody Map<String, String> payload,
                                                   jakarta.servlet.http.HttpServletRequest httpRequest) {
        String email = payload.get("email") == null ? "" : payload.get("email").trim();
        String name = payload.get("name") == null ? "" : payload.get("name").trim();
        if (email.isEmpty() || email.length() > 254 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid email address."));
        }
        String normalizedEmail = email.toLowerCase(Locale.ROOT);
        if (isEmailTaken(email, normalizedEmail)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Email is already registered"));
        }
        long cooldown = otpService.sendOtp(normalizedEmail, "MENTOR_REGISTER", name, otpService.extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of(
                "message", "A 6-digit verification OTP has been sent to your email. It expires in 5 minutes.",
                "cooldownSeconds", cooldown
        ));
    }

    @PostMapping("/verify-register-otp")
    public ResponseEntity<?> verifyMentorRegisterOtp(@RequestBody Map<String, String> payload) {
        String email = payload.get("email") == null ? "" : payload.get("email").trim();
        String otp = payload.get("otp") == null ? "" : payload.get("otp").trim();
        String verificationToken = otpService.verifyOtp(email, "MENTOR_REGISTER", otp);
        return ResponseEntity.ok(Map.of(
                "message", "Email verified successfully.",
                "verificationToken", verificationToken
        ));
    }

    // Public API to verify mentor email token (legacy link support)
    @GetMapping("/verify-email")
    public ResponseEntity<?> verifyMentorEmail(@RequestParam String token) {
        if (token == null || token.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Verification token is required"));
        }
        Optional<MentorApplicant> applicantOpt = mentorApplicantRepository.findByEmailVerificationToken(token.trim());
        if (applicantOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Invalid or expired verification token"));
        }
        MentorApplicant applicant = applicantOpt.get();
        applicant.setEmailVerified(true);
        applicant.setEmailVerificationToken(null);
        mentorApplicantRepository.save(applicant);
        return ResponseEntity.ok(Map.of("message", "Email verified successfully", "emailVerified", true));
    }

    // Public API to submit a new mentor application
    @PostMapping("/apply")
    public ResponseEntity<?> applyAsMentor(@Valid @RequestBody MentorApplicationRequest request) {
        String username = request.getUsername().trim();
        String normalizedUsername = username.toLowerCase(Locale.ROOT);
        String email = request.getEmail().trim();
        String normalizedEmail = email.toLowerCase(Locale.ROOT);
        String phone = request.getPhone().trim();
        String normalizedPhone = PhoneValidator.normalizeToE164(phone);
        String normalizedSkills = String.join(", ", SkillsValidator.normalizeSkills(request.getSkills()));

        if (isUsernameTaken(username, normalizedUsername)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Username is already taken",
                    "errors", Map.of("username", "Username is already taken")
            ));
        }
        if (isEmailTaken(email, normalizedEmail)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Email is already registered",
                    "errors", Map.of("email", "Email is already registered")
            ));
        }
        if (isPhoneTaken(phone, normalizedPhone)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Phone number is already registered",
                    "errors", Map.of("phone", "Phone number is already registered")
            ));
        }

        // Enforce email OTP verification before creating mentor application
        otpService.consumeVerificationToken(normalizedEmail, "MENTOR_REGISTER", request.getVerificationToken());

        MentorApplicant applicant = new MentorApplicant();
        applicant.setName(request.getName().trim());
        applicant.setEmail(email);
        applicant.setEmailNormalized(normalizedEmail);
        applicant.setPhone(phone);
        applicant.setPhoneNormalized(normalizedPhone);
        applicant.setCompany(request.getCompany().trim());
        applicant.setRole(request.getRole().trim());
        applicant.setExperience(request.getExperience().trim());
        applicant.setLinkedin(request.getLinkedin().trim());
        applicant.setSkills(normalizedSkills);
        applicant.setBio(request.getBio().trim());
        applicant.setEducation(request.getEducation().trim());
        applicant.setUsername(username);
        applicant.setUsernameNormalized(normalizedUsername);
        applicant.setPassword(passwordEncoder.encode(request.getPassword()));
        applicant.setEmailVerified(true);
        applicant.setEmailVerificationToken(null);
        applicant.setStatus("PENDING");

        try {
            MentorApplicant saved = mentorApplicantRepository.save(applicant);
            try {
                emailService.sendMentorApplicationReceivedEmail(saved.getEmail(), saved.getName(), saved.getUsername());
            } catch (Exception e) {
                System.err.println("Mentor application email failed for " + saved.getEmail() + ": " + e.getMessage());
            }
            saved.setPassword(null);
            saved.setEmailVerificationToken(null);
            return ResponseEntity.status(HttpStatus.CREATED).body(saved);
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
                        "errors", Map.of("phone", "Phone number is already registered")
                ));
            }
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Username is already taken",
                    "errors", Map.of("username", "Username is already taken")
            ));
        }
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<?> handleValidationErrors(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new HashMap<>();
        for (FieldError err : ex.getBindingResult().getFieldErrors()) {
            String field = err.getField();
            if ("passwordsMatching".equals(field)) field = "confirmPassword";
            else if ("nameLengthValid".equals(field)) field = "name";
            fieldErrors.putIfAbsent(field, err.getDefaultMessage());
        }
        String firstError = fieldErrors.values().stream().findFirst().orElse("Validation failed");
        return ResponseEntity.badRequest().body(Map.of(
                "error", firstError,
                "errors", fieldErrors
        ));
    }

    // Public API for mentor login (only APPROVED mentors can log in)
    @PostMapping("/login")
    public ResponseEntity<?> mentorLogin(@RequestBody Map<String, String> credentials) {
        String username = credentials.get("username");
        String password = credentials.get("password");

        String trimmedUsername = username == null ? "" : username.trim();
        String normalizedUsername = trimmedUsername.toLowerCase(Locale.ROOT);

        Optional<Mentor> mentorOpt = mentorRepository.findFirstByUsernameNormalizedOrderByCreatedAtDesc(normalizedUsername);
        if (mentorOpt.isEmpty()) {
            mentorOpt = mentorRepository.findFirstByUsernameIgnoreCaseOrderByCreatedAtDesc(trimmedUsername);
        }
        if (mentorOpt.isEmpty()) {
            // Try by email
            mentorOpt = mentorRepository.findFirstByEmailOrderByCreatedAtDesc(trimmedUsername);
        }

        if (mentorOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid username or password"));
        }

        Mentor mentor = mentorOpt.get();

        if (mentor.getPassword() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Your account doesn't have a password set. Please contact support."));
        }

        if (!passwordEncoder.matches(password, mentor.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid username or password"));
        }

        if (!"APPROVED".equals(mentor.getStatus())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error",
                            "Your application is still under review. You will be notified once approved."));
        }

        String token = jwtUtil.generateToken("mentor_" + mentor.getId());
        Map<String, Object> response = new HashMap<>();
        response.put("token", token);
        response.put("name", mentor.getName());
        response.put("email", mentor.getEmail());
        response.put("username", mentor.getUsername());
        response.put("id", mentor.getId());
        return ResponseEntity.ok(response);
    }

    // Public API to fetch all approved mentors
    @GetMapping("")
    public ResponseEntity<List<Mentor>> getApprovedMentors() {
        try {
            long now = System.currentTimeMillis();
            List<Mentor> cached = cachedApprovedMentors;
            if (cached != null && (now - cachedApprovedMentorsAt) < MENTORS_CACHE_TTL_MS) {
                return ResponseEntity.ok(cached);
            }
            List<Mentor> approved = mentorRepository.findByStatusOrderByCreatedAtDesc("APPROVED");
            for (Mentor m : approved) {
                try {
                    m.setBookingCount(bookingRepository.countByMentorId(m.getId()));
                } catch (Exception e) {
                    m.setBookingCount(0);
                }
            }
            // Remove passwords and private fields from response
            approved.forEach(m -> {
                m.setPassword(null);
                m.setIsAvailable(null);
            });
            cachedApprovedMentors = approved;
            cachedApprovedMentorsAt = now;
            return ResponseEntity.ok(approved);
        } catch (Exception e) {
            System.err.println("⚠️ MongoDB query failed in getApprovedMentors: " + e.getMessage() + ". Falling back to in-memory mock mentors.");
            List<Mentor> mock = getMockMentors();
            for (Mentor m : mock) {
                m.setBookingCount(0);
                m.setIsAvailable(null);
            }
            return ResponseEntity.ok(mock);
        }
    }

    // Protected API to get logged-in mentor profile
    @GetMapping("/me")
    public ResponseEntity<?> getMyProfile() {
        String authUser = SecurityContextHolder.getContext().getAuthentication().getName();
        if (authUser == null || !authUser.startsWith("mentor_")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        
        String id = authUser.substring(7);

        Optional<Mentor> mentorOpt = mentorRepository.findById(id);
        if (mentorOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }

        Mentor mentor = mentorOpt.get();
        mentor.setPassword(null);
        return ResponseEntity.ok(mentor);
    }
    // Protected API to update logged-in mentor profile
    @PutMapping("/me")
    public ResponseEntity<?> updateMyProfile(@RequestBody Mentor updatedInfo) {
        String authUser = SecurityContextHolder.getContext().getAuthentication().getName();
        if (authUser == null || !authUser.startsWith("mentor_")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        
        String id = authUser.substring(7);

        Optional<Mentor> mentorOpt = mentorRepository.findById(id);
        if (mentorOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }

        Mentor mentor = mentorOpt.get();
        
        // Update all editable profile details
        mentor.setName(updatedInfo.getName() != null ? updatedInfo.getName() : mentor.getName());
        mentor.setBio(updatedInfo.getBio() != null ? updatedInfo.getBio() : mentor.getBio());
        mentor.setImage(updatedInfo.getImage() != null ? updatedInfo.getImage() : mentor.getImage());
        mentor.setHeaderBg(updatedInfo.getHeaderBg() != null ? updatedInfo.getHeaderBg() : mentor.getHeaderBg());
        mentor.setRole(updatedInfo.getRole() != null ? updatedInfo.getRole() : mentor.getRole());
        mentor.setCompany(updatedInfo.getCompany() != null ? updatedInfo.getCompany() : mentor.getCompany());
        mentor.setExperience(updatedInfo.getExperience() != null ? updatedInfo.getExperience() : mentor.getExperience());
        mentor.setLinkedin(updatedInfo.getLinkedin() != null ? updatedInfo.getLinkedin() : mentor.getLinkedin());
        mentor.setInstagram(updatedInfo.getInstagram() != null ? updatedInfo.getInstagram() : mentor.getInstagram());
        mentor.setTopics(updatedInfo.getTopics() != null ? updatedInfo.getTopics() : mentor.getTopics());
        mentor.setEducation(updatedInfo.getEducation() != null ? updatedInfo.getEducation() : mentor.getEducation());
        mentor.setWorkExperience(updatedInfo.getWorkExperience() != null ? updatedInfo.getWorkExperience() : mentor.getWorkExperience());
        mentor.setServices(updatedInfo.getServices() != null ? updatedInfo.getServices() : mentor.getServices());
        mentor.setIsAvailable(updatedInfo.getIsAvailable() != null ? updatedInfo.getIsAvailable() : mentor.getIsAvailable());
        
        Mentor saved = mentorRepository.save(mentor);
        saved.setPassword(null);
        
        return ResponseEntity.ok(saved);
    }

    @Autowired
    private com.findmyjob.repository.PasswordResetTokenRepository resetTokenRepository;

    @Autowired
    private com.findmyjob.service.EmailService emailService;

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

    // Forgot Password - Send 6-digit OTP via Resend API
    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> payload,
                                            jakarta.servlet.http.HttpServletRequest httpRequest) {
        String rawEmail = payload.get("email");
        String email = rawEmail == null ? "" : rawEmail.toLowerCase(Locale.ROOT).trim();
        if (email.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email is required."));
        }

        Optional<Mentor> mentorOpt = mentorRepository.findFirstByEmailOrderByCreatedAtDesc(email);
        if (mentorOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "No mentor account exists with this email address."));
        }

        long cooldown = otpService.sendOtp(email, "MENTOR_RESET", mentorOpt.get().getName(), otpService.extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of(
                "message", "Reset OTP sent to your email. It expires in 5 minutes.",
                "cooldownSeconds", cooldown
        ));
    }

    // Verify Reset OTP (max 5 attempts, 5-minute expiry)
    @PostMapping("/verify-code")
    public ResponseEntity<?> verifyCode(@RequestBody Map<String, String> payload) {
        String email = payload.get("email");
        String code = payload.get("code");
        String resetToken = otpService.verifyOtp(email, "MENTOR_RESET", code);
        return ResponseEntity.ok(Map.of(
                "message", "OTP verified.",
                "resetToken", resetToken
        ));
    }

    // Reset Password
    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> payload) {
        String email = payload.get("email") == null ? "" : payload.get("email").trim().toLowerCase(Locale.ROOT);
        String resetToken = payload.get("resetToken");
        String newPassword = payload.get("password");

        if (newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 6 characters."));
        }

        otpService.consumeVerificationToken(email, "MENTOR_RESET", resetToken);

        Optional<Mentor> mentorOpt = mentorRepository.findFirstByEmailOrderByCreatedAtDesc(email);
        if (mentorOpt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).build();

        Mentor mentor = mentorOpt.get();
        mentor.setPassword(passwordEncoder.encode(newPassword));
        mentorRepository.save(mentor);

        return ResponseEntity.ok(Map.of("message", "Password reset successfully. Please log in with your new password."));
    }

    private List<Mentor> getMockMentors() {
        java.util.List<Mentor> mockMentors = new java.util.ArrayList<>();
        
        Mentor m1 = new Mentor();
        m1.setId("mock-mentor-1");
        m1.setName("Hemanth Kumar");
        m1.setEmail("hemanth@placementbabai.com");
        m1.setPhone("+91 98765 43210");
        m1.setCompany("Placement Babai");
        m1.setRole("Founder & Lead Mentor");
        m1.setExperience("5+ years");
        m1.setLinkedin("https://www.linkedin.com/in/moilla-hemantheswar-reddy-549373247/");
        m1.setSkills("Career Guidance, Resume Building, Java, System Design");
        m1.setBio("Helping students land their dream software engineering roles through structured mentorship and placement preparation.");
        m1.setStatus("APPROVED");
        m1.setUsername("hemanth");
        m1.setRating(4.9);
        m1.setReviews(142);
        m1.setAvatarBg("#7c3aed");
        m1.setIsAvailable(true);
        mockMentors.add(m1);

        Mentor m2 = new Mentor();
        m2.setId("mock-mentor-2");
        m2.setName("Bobby");
        m2.setEmail("bobby@placementbabai.com");
        m2.setPhone("+91 99999 88888");
        m2.setCompany("Google");
        m2.setRole("Senior Software Engineer");
        m2.setExperience("8+ years");
        m2.setLinkedin("https://linkedin.com");
        m2.setSkills("Algorithms, Machine Learning, Python, Scaling Systems");
        m2.setBio("Ex-Amazon, ex-Microsoft engineer passionate about coaching aspiring devs to break into MAANG companies.");
        m2.setStatus("APPROVED");
        m2.setUsername("bobby");
        m2.setRating(5.0);
        m2.setReviews(98);
        m2.setAvatarBg("#ec4899");
        m2.setIsAvailable(true);
        mockMentors.add(m2);

        return mockMentors;
    }
}
