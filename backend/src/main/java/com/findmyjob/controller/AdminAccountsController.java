package com.findmyjob.controller;

import com.findmyjob.model.Admin;
import com.findmyjob.model.Mentor;
import com.findmyjob.model.User;
import com.findmyjob.repository.AdminRepository;
import com.findmyjob.repository.MentorRepository;
import com.findmyjob.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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

        CompletableFuture.allOf(adminsFuture, mentorsFuture, usersFuture).join();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("admins", adminsFuture.join());
        response.put("mentors", mentorsFuture.join());
        response.put("users", usersFuture.join());
        cachedOverview = response;
        cachedAt = System.currentTimeMillis();
        return ResponseEntity.ok(response);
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
