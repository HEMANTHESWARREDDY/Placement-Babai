package com.findmyjob.controller;

import com.findmyjob.model.Admin;
import com.findmyjob.repository.AdminRepository;
import com.findmyjob.service.EmailService;
import com.findmyjob.service.OtpService;
import com.findmyjob.util.JwtUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String TEMP_PW_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$!";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final AdminRepository adminRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    @Autowired
    private OtpService otpService;

    @Autowired
    private EmailService emailService;

    public AuthController(AdminRepository adminRepository, PasswordEncoder passwordEncoder, JwtUtil jwtUtil) {
        this.adminRepository = adminRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Admin admin) {
        try {
            String username = admin.getUsername() == null ? "" : admin.getUsername().trim();
            String email = admin.getEmail() == null ? "" : admin.getEmail().trim().toLowerCase(java.util.Locale.ROOT);
            String fullName = admin.getFullName() == null ? "" : admin.getFullName().trim();
            String phone = admin.getPhoneNumber() == null ? "" : admin.getPhoneNumber().trim();
            String rawPassword = admin.getPassword() == null ? "" : admin.getPassword().trim();
            boolean generatedTempPassword = false;
            if (rawPassword.isEmpty()) {
                StringBuilder sb = new StringBuilder(12);
                for (int i = 0; i < 12; i++) {
                    sb.append(TEMP_PW_CHARS.charAt(SECURE_RANDOM.nextInt(TEMP_PW_CHARS.length())));
                }
                rawPassword = sb.toString();
                generatedTempPassword = true;
            }

            if (fullName.isEmpty() || username.isEmpty() || email.isEmpty() || phone.isEmpty() || rawPassword.length() < 6) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Full name, username, email, and phone number are required"));
            }

            // Check if username already exists
            if (adminRepository.existsByUsername(username)) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Username already exists"));
            }

            // Check if email already exists
            if (adminRepository.existsByEmail(email)) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Email already exists"));
            }

            if (adminRepository.existsByPhoneNumber(phone)) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Phone number already exists"));
            }

            admin.setFullName(fullName);
            admin.setUsername(username);
            admin.setEmail(email);
            admin.setPhoneNumber(phone);
            admin.setCreatedAt(java.time.LocalDateTime.now());
            // Encrypt password
            admin.setPassword(passwordEncoder.encode(rawPassword));

            // Save admin
            Admin savedAdmin = adminRepository.save(admin);

            if (generatedTempPassword) {
                emailService.sendAdminWelcomeEmail(savedAdmin.getEmail(), savedAdmin.getFullName(), savedAdmin.getUsername(), rawPassword);
            }

            // Generate token
            String token = jwtUtil.generateToken(savedAdmin.getUsername());

            Map<String, Object> response = new HashMap<>();
            response.put("message", "Admin registered successfully");
            response.put("token", token);
            response.put("username", savedAdmin.getUsername());
            response.put("email", savedAdmin.getEmail());

            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Registration failed"));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> credentials) {
        try {
            String username = credentials.get("username");
            String password = credentials.get("password");

            // Find admin by username OR email
            Admin admin = adminRepository.findByUsername(username).orElse(null);
            if (admin == null) {
                admin = adminRepository.findByEmail(username).orElse(null);
            }

            if (admin == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Invalid username/email or password"));
            }

            // Verify password
            if (!passwordEncoder.matches(password, admin.getPassword())) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Invalid username or password"));
            }

            // Generate token
            String token = jwtUtil.generateToken(admin.getUsername());

            Map<String, Object> response = new HashMap<>();
            response.put("message", "Login successful");
            response.put("token", token);
            response.put("username", admin.getUsername());
            response.put("email", admin.getEmail());

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Login failed"));
        }
    }

    @PostMapping("/validate")
    public ResponseEntity<?> validateToken(@RequestHeader("Authorization") String authHeader) {
        try {
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("valid", false, "error", "Invalid token format"));
            }

            String token = authHeader.substring(7);
            String username = jwtUtil.extractUsername(token);

            if (jwtUtil.validateToken(token, username)) {
                Admin admin = adminRepository.findByUsername(username).orElse(null);
                if (admin != null) {
                    Map<String, Object> response = new HashMap<>();
                    response.put("valid", true);
                    response.put("username", admin.getUsername());
                    response.put("email", admin.getEmail());
                    return ResponseEntity.ok(response);
                }
            }

            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("valid", false, "error", "Invalid or expired token"));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("valid", false, "error", "Token validation failed"));
        }
    }

    @PostMapping("/update-profile")
    public ResponseEntity<?> updateProfile(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody Map<String, String> request) {
        try {
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Unauthorized"));
            }

            String token = authHeader.substring(7);
            String currentUsername = jwtUtil.extractUsername(token);

            if (!jwtUtil.validateToken(token, currentUsername)) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Invalid or expired token"));
            }

            Admin admin = adminRepository.findByUsername(currentUsername).orElse(null);
            if (admin == null) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "Admin not found"));
            }

            String newUsername = request.get("username");
            String newEmail = request.get("email");
            String newFullName = request.get("fullName");
            String newPhoneNumber = request.get("phoneNumber");

            // Full Name Validation
            if (newFullName == null || newFullName.trim().length() < 2 || !newFullName.trim().matches("^[a-zA-Z\\s]+$")) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Full Name must be at least 2 characters and contain only letters"));
            }

            // Username Validation
            if (newUsername == null || !newUsername.matches("^[a-zA-Z0-9_]{3,20}$")) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Username must be 3-20 alphanumeric characters or underscores"));
            }
            Optional<Admin> existingUsernameAdmin = adminRepository.findByUsername(newUsername);
            if (existingUsernameAdmin.isPresent() && !existingUsernameAdmin.get().getId().equals(admin.getId())) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Username already exists"));
            }

            // Email Validation
            if (newEmail == null || !newEmail.matches("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Invalid email format"));
            }
            Optional<Admin> existingEmailAdmin = adminRepository.findByEmail(newEmail);
            if (existingEmailAdmin.isPresent() && !existingEmailAdmin.get().getId().equals(admin.getId())) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Email already exists"));
            }

            // Phone Number Validation
            if (newPhoneNumber == null || !newPhoneNumber.matches("^\\+?[0-9\\s\\-X]{10,20}$")) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Invalid phone number format (at least 10 digits)"));
            }
            Optional<Admin> existingPhoneAdmin = adminRepository.findByPhoneNumber(newPhoneNumber);
            if (existingPhoneAdmin.isPresent() && !existingPhoneAdmin.get().getId().equals(admin.getId())) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Phone Number already exists"));
            }

            admin.setUsername(newUsername);
            admin.setEmail(newEmail);
            admin.setFullName(newFullName);
            admin.setPhoneNumber(newPhoneNumber);
            adminRepository.save(admin);

            // Re-generate token since username might have changed
            String newToken = jwtUtil.generateToken(admin.getUsername());

            Map<String, Object> response = new HashMap<>();
            response.put("message", "Profile updated successfully");
            response.put("token", newToken);
            response.put("username", admin.getUsername());
            response.put("email", admin.getEmail());
            response.put("fullName", admin.getFullName());
            response.put("phoneNumber", admin.getPhoneNumber());

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to update profile: " + e.getMessage()));
        }
    }

    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody Map<String, String> request) {
        try {
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Unauthorized"));
            }

            String token = authHeader.substring(7);
            String username = jwtUtil.extractUsername(token);

            if (!jwtUtil.validateToken(token, username)) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Invalid or expired token"));
            }

            Admin admin = adminRepository.findByUsername(username).orElse(null);
            if (admin == null) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "Admin not found"));
            }

            String currentPassword = request.get("currentPassword");
            String newPassword = request.get("newPassword");
            String verificationToken = request.get("verificationToken");

            if (!passwordEncoder.matches(currentPassword, admin.getPassword())) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(Map.of("error", "Incorrect current password"));
            }

            String adminEmail = admin.getEmail() != null ? admin.getEmail().trim().toLowerCase(Locale.ROOT) : "";
            if (adminEmail.isEmpty()) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(Map.of("error", "Admin email is not configured"));
            }
            otpService.consumeVerificationToken(adminEmail, "ADMIN_CHANGE_PASSWORD", verificationToken);

            admin.setPassword(passwordEncoder.encode(newPassword));
            adminRepository.save(admin);

            return ResponseEntity.ok(Map.of("message", "Password changed successfully"));
        } catch (OtpService.OtpException e) {
            throw e;
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Failed to change password: " + e.getMessage()));
        }
    }

    @PostMapping("/send-password-otp")
    public ResponseEntity<?> sendPasswordOtp(
            @RequestHeader("Authorization") String authHeader,
            jakarta.servlet.http.HttpServletRequest httpRequest) {
        Admin admin = resolveAdminFromHeader(authHeader);
        if (admin == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        String email = admin.getEmail() != null ? admin.getEmail().trim().toLowerCase(Locale.ROOT) : "";
        if (email.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Admin email is not configured."));
        }
        long cooldown = otpService.sendOtp(email, "ADMIN_CHANGE_PASSWORD", admin.getFullName(), otpService.extractClientIp(httpRequest));
        return ResponseEntity.ok(Map.of(
                "message", "A 6-digit OTP has been sent to " + email,
                "cooldownSeconds", cooldown
        ));
    }

    @PostMapping("/verify-password-otp")
    public ResponseEntity<?> verifyPasswordOtp(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody Map<String, String> request) {
        Admin admin = resolveAdminFromHeader(authHeader);
        if (admin == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized"));
        }
        String email = admin.getEmail() != null ? admin.getEmail().trim().toLowerCase(Locale.ROOT) : "";
        String otp = request.get("otp") == null ? "" : request.get("otp").trim();
        String verificationToken = otpService.verifyOtp(email, "ADMIN_CHANGE_PASSWORD", otp);
        return ResponseEntity.ok(Map.of(
                "message", "Email verified via OTP.",
                "verificationToken", verificationToken
        ));
    }

    private Admin resolveAdminFromHeader(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return null;
        }
        String token = authHeader.substring(7);
        String username = jwtUtil.extractUsername(token);
        if (!jwtUtil.validateToken(token, username)) {
            return null;
        }
        return adminRepository.findByUsername(username).orElse(null);
    }

    @ExceptionHandler(OtpService.OtpException.class)
    public ResponseEntity<?> handleOtpException(OtpService.OtpException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", ex.getMessage());
        if (ex.getRetryAfterSeconds() > 0) {
            body.put("retryAfterSeconds", ex.getRetryAfterSeconds());
        }
        return ResponseEntity.status(ex.getStatus()).body(body);
    }

    @PostMapping("/verify-password")
    public ResponseEntity<?> verifyPassword(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody Map<String, String> request) {
        try {
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Unauthorized"));
            }

            String token = authHeader.substring(7);
            String username = jwtUtil.extractUsername(token);

            if (!jwtUtil.validateToken(token, username)) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Invalid or expired token"));
            }

            Admin admin = adminRepository.findByUsername(username).orElse(null);
            if (admin == null) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "Admin not found"));
            }

            String currentPassword = request.get("currentPassword");
            boolean matches = passwordEncoder.matches(currentPassword, admin.getPassword());

            return ResponseEntity.ok(Map.of("valid", matches));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Verification failed: " + e.getMessage()));
        }
    }
}
