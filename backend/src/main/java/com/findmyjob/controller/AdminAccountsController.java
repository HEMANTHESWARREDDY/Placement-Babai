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
import org.springframework.web.bind.annotation.RestController;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/accounts")
public class AdminAccountsController {

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private MentorRepository mentorRepository;

    @Autowired
    private UserRepository userRepository;

    @GetMapping("/overview")
    public ResponseEntity<Map<String, Object>> getAccountsOverview() {
        List<Map<String, Object>> admins = adminRepository.findAll().stream()
                .sorted(Comparator.comparing(Admin::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapAdmin)
                .toList();

        List<Map<String, Object>> mentors = mentorRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::mapMentor)
                .toList();

        List<Map<String, Object>> users = userRepository.findAll().stream()
                .sorted(Comparator.comparing(User::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapUser)
                .toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("admins", admins);
        response.put("mentors", mentors);
        response.put("users", users);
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
