package com.findmyjob.controller;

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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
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
import java.util.concurrent.CompletableFuture;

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
        deletedAccountHistoryRepository.save(hist);

        adminRepository.delete(a);
        invalidateCache();
        return ResponseEntity.ok(Map.of("message", "Admin deleted and archived in history"));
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
