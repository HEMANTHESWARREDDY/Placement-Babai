package com.findmyjob.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.findmyjob.model.Admin;
import com.findmyjob.model.DeletedAccountHistory;
import com.findmyjob.model.Mentor;
import com.findmyjob.model.User;
import com.findmyjob.repository.AdminRepository;
import com.findmyjob.repository.DeletedAccountHistoryRepository;
import com.findmyjob.repository.MentorRepository;
import com.findmyjob.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/admin/accounts")
public class AdminAccountsController {

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private MentorRepository mentorRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DeletedAccountHistoryRepository deletedAccountHistoryRepository;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private volatile Map<String, Object> cachedOverview;
    private volatile long cachedAt = 0L;
    private static final long CACHE_TTL_MS = 60L * 1000;

    @GetMapping("/overview")
    public ResponseEntity<Map<String, Object>> getAccountsOverview(
            @RequestParam(required = false, defaultValue = "false") boolean refresh) {
        long now = System.currentTimeMillis();
        Map<String, Object> cached = cachedOverview;
        if (!refresh && cached != null && (now - cachedAt) < CACHE_TTL_MS) {
            return ResponseEntity.ok(cached);
        }

        CompletableFuture<List<Map<String, Object>>> adminsFuture = CompletableFuture.supplyAsync(() ->
                adminRepository.findAll().stream()
                        .sorted(Comparator.comparing(Admin::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                        .map(this::mapAdmin)
                        .toList());

        CompletableFuture<List<Map<String, Object>>> mentorsFuture = CompletableFuture.supplyAsync(() ->
                mentorRepository.findByStatusOrderByCreatedAtDesc("APPROVED").stream()
                        .map(this::mapMentor)
                        .toList());

        CompletableFuture<List<Map<String, Object>>> usersFuture = CompletableFuture.supplyAsync(() ->
                userRepository.findAll().stream()
                        .filter(u -> u.isActive() && u.isEmailVerified())
                        .sorted(Comparator.comparing(User::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                        .map(this::mapUser)
                        .toList());

        CompletableFuture<List<Map<String, Object>>> deletedFuture = CompletableFuture.supplyAsync(() ->
                deletedAccountHistoryRepository.findAllByOrderByDeletedAtDesc().stream()
                        .map(this::mapDeletedHistory)
                        .toList());

        CompletableFuture.allOf(adminsFuture, mentorsFuture, usersFuture, deletedFuture).join();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("admins", adminsFuture.join());
        response.put("mentors", mentorsFuture.join());
        response.put("users", usersFuture.join());
        response.put("deletedHistory", deletedFuture.join());
        cachedOverview = response;
        cachedAt = System.currentTimeMillis();
        return ResponseEntity.ok(response);
    }

    private String getCurrentAdminActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return (auth != null && auth.getName() != null) ? auth.getName() : "admin";
    }

    private void invalidateCache() {
        cachedOverview = null;
        cachedAt = 0L;
    }

    private String toSnapshotJson(Object entity) {
        try {
            return objectMapper.writeValueAsString(entity);
        } catch (Exception e) {
            return null;
        }
    }

    private static String normalizeText(String value) {
        if (value == null) return null;
        String trimmed = value.trim().toLowerCase();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String normalizePhone(String value) {
        if (value == null) return null;
        String digits = value.replaceAll("\\D", "");
        if (digits.length() > 10) {
            digits = digits.substring(digits.length() - 10);
        }
        return digits.isEmpty() ? null : digits;
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable String id) {
        Optional<User> opt = userRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "User not found"));
        }
        User u = opt.get();
        DeletedAccountHistory hist = new DeletedAccountHistory();
        hist.setOriginalId(u.getId());
        hist.setAccountType("USER");
        hist.setFullName(u.getFullName());
        hist.setUsername(u.getUsername());
        hist.setEmail(u.getEmail());
        hist.setPhoneNumber(u.getPhoneNumber());
        hist.setDetails(u.getXp() + " XP · " + u.getStreakDays() + "d");
        hist.setDeletedBy(getCurrentAdminActor());
        hist.setOriginalCreatedAt(u.getCreatedAt());
        hist.setDeletedAt(LocalDateTime.now(ZoneId.of("Asia/Kolkata")));
        hist.setSnapshotJson(toSnapshotJson(u));
        deletedAccountHistoryRepository.save(hist);

        userRepository.delete(u);
        invalidateCache();
        return ResponseEntity.ok(Map.of("message", "User deleted and archived in history"));
    }

    @DeleteMapping("/mentors/{id}")
    public ResponseEntity<?> deleteMentorAccount(@PathVariable String id) {
        Optional<Mentor> opt = mentorRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Mentor not found"));
        }
        Mentor m = opt.get();
        DeletedAccountHistory hist = new DeletedAccountHistory();
        hist.setOriginalId(m.getId());
        hist.setAccountType("MENTOR");
        hist.setFullName(m.getName());
        hist.setUsername(m.getUsername());
        hist.setEmail(m.getEmail());
        hist.setPhoneNumber(m.getPhone());
        String roleCompany = (m.getRole() != null ? m.getRole() : "") + (m.getCompany() != null ? " @ " + m.getCompany() : "");
        hist.setDetails(roleCompany.trim().isEmpty() ? "Mentor" : roleCompany.trim());
        hist.setDeletedBy(getCurrentAdminActor());
        hist.setOriginalCreatedAt(m.getCreatedAt());
        hist.setDeletedAt(LocalDateTime.now(ZoneId.of("Asia/Kolkata")));
        hist.setSnapshotJson(toSnapshotJson(m));
        deletedAccountHistoryRepository.save(hist);

        mentorRepository.delete(m);
        invalidateCache();
        return ResponseEntity.ok(Map.of("message", "Mentor deleted and archived in history"));
    }

    @DeleteMapping("/admins/{id}")
    public ResponseEntity<?> deleteAdminAccount(@PathVariable String id) {
        Optional<Admin> opt = adminRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Admin not found"));
        }
        Admin a = opt.get();
        String actor = getCurrentAdminActor();
        if (actor.equalsIgnoreCase(a.getUsername()) || actor.equalsIgnoreCase(a.getEmail())) {
            return ResponseEntity.badRequest().body(Map.of("error", "You cannot delete your own admin account"));
        }
        DeletedAccountHistory hist = new DeletedAccountHistory();
        hist.setOriginalId(a.getId());
        hist.setAccountType("ADMIN");
        hist.setFullName(a.getFullName());
        hist.setUsername(a.getUsername());
        hist.setEmail(a.getEmail());
        hist.setPhoneNumber(a.getPhoneNumber());
        hist.setDetails("Admin");
        hist.setDeletedBy(actor);
        hist.setOriginalCreatedAt(a.getCreatedAt());
        hist.setDeletedAt(LocalDateTime.now(ZoneId.of("Asia/Kolkata")));
        hist.setSnapshotJson(toSnapshotJson(a));
        deletedAccountHistoryRepository.save(hist);

        adminRepository.delete(a);
        invalidateCache();
        return ResponseEntity.ok(Map.of("message", "Admin deleted and archived in history"));
    }

    @PostMapping("/deleted/{historyId}/restore")
    public ResponseEntity<?> restoreDeletedAccount(@PathVariable String historyId) {
        Optional<DeletedAccountHistory> opt = deletedAccountHistoryRepository.findById(historyId);
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Deleted account record not found"));
        }

        DeletedAccountHistory hist = opt.get();
        String type = hist.getAccountType() != null ? hist.getAccountType().toUpperCase() : "USER";
        String emailNorm = normalizeText(hist.getEmail());
        String usernameNorm = normalizeText(hist.getUsername());
        String phoneNorm = normalizePhone(hist.getPhoneNumber());

        try {
            if ("USER".equals(type)) {
                if ((emailNorm != null && (userRepository.existsByEmailNormalized(emailNorm) || userRepository.existsByEmailIgnoreCase(hist.getEmail())))
                        || (usernameNorm != null && (userRepository.existsByUsernameNormalized(usernameNorm) || userRepository.existsByUsernameIgnoreCase(hist.getUsername())))
                        || (phoneNorm != null && userRepository.existsByPhoneNormalized(phoneNorm))) {
                    return ResponseEntity.status(409).body(Map.of("error", "A user with this email, username, or phone already exists"));
                }

                User user;
                if (hist.getSnapshotJson() != null && !hist.getSnapshotJson().isBlank()) {
                    user = objectMapper.readValue(hist.getSnapshotJson(), User.class);
                } else {
                    user = new User();
                    if (hist.getOriginalId() != null && !hist.getOriginalId().isBlank() && !userRepository.existsById(hist.getOriginalId())) {
                        user.setId(hist.getOriginalId());
                    }
                    user.setFullName(hist.getFullName());
                    user.setUsername(hist.getUsername());
                    user.setEmail(hist.getEmail());
                    user.setPhoneNumber(hist.getPhoneNumber());
                    user.setActive(true);
                    user.setEmailVerified(true);
                    user.setCreatedAt(hist.getOriginalCreatedAt() != null ? hist.getOriginalCreatedAt() : LocalDateTime.now());
                    user.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
                    if (hist.getDetails() != null) {
                        Matcher xpMatcher = Pattern.compile("(\\d+)\\s*XP").matcher(hist.getDetails());
                        if (xpMatcher.find()) {
                            user.setXp(Integer.parseInt(xpMatcher.group(1)));
                        }
                        Matcher streakMatcher = Pattern.compile("(\\d+)d").matcher(hist.getDetails());
                        if (streakMatcher.find()) {
                            user.setStreakDays(Integer.parseInt(streakMatcher.group(1)));
                        }
                    }
                }
                if (user.getUsernameNormalized() == null) user.setUsernameNormalized(usernameNorm);
                if (user.getEmailNormalized() == null) user.setEmailNormalized(emailNorm);
                if (user.getPhoneNormalized() == null) user.setPhoneNormalized(phoneNorm);
                user.setActive(true);
                user.setEmailVerified(true);
                if (user.getId() != null && userRepository.existsById(user.getId())) {
                    user.setId(null);
                }
                User saved = userRepository.save(user);
                deletedAccountHistoryRepository.delete(hist);
                invalidateCache();
                return ResponseEntity.ok(Map.of(
                        "message", "User restored successfully",
                        "restoredType", "users",
                        "account", mapUser(saved)
                ));
            } else if ("MENTOR".equals(type)) {
                if ((emailNorm != null && (mentorRepository.existsByEmailNormalized(emailNorm) || mentorRepository.existsByEmailIgnoreCase(hist.getEmail())))
                        || (usernameNorm != null && (mentorRepository.existsByUsernameNormalized(usernameNorm) || mentorRepository.existsByUsernameIgnoreCase(hist.getUsername())))
                        || (phoneNorm != null && mentorRepository.existsByPhoneNormalized(phoneNorm))) {
                    return ResponseEntity.status(409).body(Map.of("error", "A mentor with this email, username, or phone already exists"));
                }

                Mentor mentor;
                if (hist.getSnapshotJson() != null && !hist.getSnapshotJson().isBlank()) {
                    mentor = objectMapper.readValue(hist.getSnapshotJson(), Mentor.class);
                } else {
                    mentor = new Mentor();
                    if (hist.getOriginalId() != null && !hist.getOriginalId().isBlank() && !mentorRepository.existsById(hist.getOriginalId())) {
                        mentor.setId(hist.getOriginalId());
                    }
                    mentor.setName(hist.getFullName());
                    mentor.setUsername(hist.getUsername());
                    mentor.setEmail(hist.getEmail());
                    mentor.setPhone(hist.getPhoneNumber());
                    mentor.setStatus("APPROVED");
                    mentor.setEmailVerified(true);
                    mentor.setIsAvailable(true);
                    mentor.setCreatedAt(hist.getOriginalCreatedAt() != null ? hist.getOriginalCreatedAt() : LocalDateTime.now());
                    mentor.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
                    if (hist.getDetails() != null && hist.getDetails().contains(" @ ")) {
                        String[] parts = hist.getDetails().split(" @ ", 2);
                        mentor.setRole(parts[0].trim());
                        mentor.setCompany(parts[1].trim());
                    }
                }
                if (mentor.getUsernameNormalized() == null) mentor.setUsernameNormalized(usernameNorm);
                if (mentor.getEmailNormalized() == null) mentor.setEmailNormalized(emailNorm);
                if (mentor.getPhoneNormalized() == null) mentor.setPhoneNormalized(phoneNorm);
                if (mentor.getStatus() == null || mentor.getStatus().isBlank()) mentor.setStatus("APPROVED");
                if (mentor.getId() != null && mentorRepository.existsById(mentor.getId())) {
                    mentor.setId(null);
                }
                Mentor saved = mentorRepository.save(mentor);
                deletedAccountHistoryRepository.delete(hist);
                invalidateCache();
                return ResponseEntity.ok(Map.of(
                        "message", "Mentor restored successfully",
                        "restoredType", "mentors",
                        "account", mapMentor(saved)
                ));
            } else if ("ADMIN".equals(type)) {
                if ((hist.getEmail() != null && adminRepository.existsByEmail(hist.getEmail()))
                        || (hist.getUsername() != null && adminRepository.existsByUsername(hist.getUsername()))
                        || (hist.getPhoneNumber() != null && adminRepository.existsByPhoneNumber(hist.getPhoneNumber()))) {
                    return ResponseEntity.status(409).body(Map.of("error", "An admin with this email, username, or phone already exists"));
                }

                Admin admin;
                if (hist.getSnapshotJson() != null && !hist.getSnapshotJson().isBlank()) {
                    admin = objectMapper.readValue(hist.getSnapshotJson(), Admin.class);
                } else {
                    admin = new Admin();
                    if (hist.getOriginalId() != null && !hist.getOriginalId().isBlank() && !adminRepository.existsById(hist.getOriginalId())) {
                        admin.setId(hist.getOriginalId());
                    }
                    admin.setFullName(hist.getFullName());
                    admin.setUsername(hist.getUsername());
                    admin.setEmail(hist.getEmail());
                    admin.setPhoneNumber(hist.getPhoneNumber());
                    admin.setCreatedAt(hist.getOriginalCreatedAt() != null ? hist.getOriginalCreatedAt() : LocalDateTime.now());
                    admin.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
                }
                if (admin.getId() != null && adminRepository.existsById(admin.getId())) {
                    admin.setId(null);
                }
                Admin saved = adminRepository.save(admin);
                deletedAccountHistoryRepository.delete(hist);
                invalidateCache();
                return ResponseEntity.ok(Map.of(
                        "message", "Admin restored successfully",
                        "restoredType", "admins",
                        "account", mapAdmin(saved)
                ));
            }
            return ResponseEntity.badRequest().body(Map.of("error", "Unsupported account type: " + type));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", "Failed to restore account: " + e.getMessage()));
        }
    }

    private Map<String, Object> mapDeletedHistory(DeletedAccountHistory h) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", h.getId());
        map.put("originalId", h.getOriginalId());
        map.put("accountType", h.getAccountType());
        map.put("fullName", h.getFullName());
        map.put("username", h.getUsername());
        map.put("email", h.getEmail());
        map.put("phoneNumber", h.getPhoneNumber());
        map.put("details", h.getDetails());
        map.put("deletedBy", h.getDeletedBy());
        map.put("originalCreatedAt", h.getOriginalCreatedAt());
        map.put("deletedAt", h.getDeletedAt());
        return map;
    }

    private Map<String, Object> mapAdmin(Admin a) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", a.getId());
        map.put("username", a.getUsername());
        map.put("fullName", a.getFullName());
        map.put("email", a.getEmail());
        map.put("phoneNumber", a.getPhoneNumber());
        map.put("createdAt", a.getCreatedAt());
        return map;
    }

    private Map<String, Object> mapMentor(Mentor m) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", m.getId());
        map.put("name", m.getName());
        map.put("username", m.getUsername());
        map.put("email", m.getEmail());
        map.put("phone", m.getPhone());
        map.put("company", m.getCompany());
        map.put("role", m.getRole());
        map.put("experience", m.getExperience());
        map.put("status", m.getStatus());
        map.put("emailVerified", m.isEmailVerified());
        map.put("isAvailable", m.getIsAvailable());
        map.put("rating", m.getRating());
        map.put("reviews", m.getReviews());
        map.put("createdAt", m.getCreatedAt());
        return map;
    }

    private Map<String, Object> mapUser(User u) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", u.getId());
        map.put("fullName", u.getFullName());
        map.put("username", u.getUsername());
        map.put("email", u.getEmail());
        map.put("phoneNumber", u.getPhoneNumber());
        map.put("emailVerified", u.isEmailVerified());
        map.put("active", u.isActive());
        map.put("xp", u.getXp());
        map.put("dailyXp", u.getDailyXp());
        map.put("streakDays", u.getStreakDays());
        map.put("headline", u.getHeadline());
        map.put("location", u.getLocation());
        map.put("createdAt", u.getCreatedAt());
        return map;
    }
}
