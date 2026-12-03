package com.findmyjob.controller;

import com.findmyjob.model.FreeSession;
import com.findmyjob.repository.FreeSessionRepository;
import com.findmyjob.repository.SessionJoinRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/sessions")
public class FreeSessionController {

    @Autowired
    private FreeSessionRepository repository;

    @Autowired
    private SessionJoinRepository sessionJoinRepository;

    @GetMapping
    public List<FreeSession> getAllSessions() {
        try {
            List<FreeSession> sessions = repository.findByDeletedFalseOrderByCreatedAtDesc();
            for (FreeSession s : sessions) {
                try {
                    s.setBookingCount(sessionJoinRepository.countBySessionId(s.getId()));
                } catch (Exception e) {
                    s.setBookingCount(0);
                }
            }
            return sessions;
        } catch (Exception e) {
            System.err.println("⚠️ MongoDB query failed in getAllSessions: " + e.getMessage() + ". Falling back to in-memory mock sessions.");
            return getMockSessions();
        }
    }

    @GetMapping("/active")
    public List<FreeSession> getActiveSessions() {
        try {
            List<FreeSession> sessions = repository.findByActiveTrueAndDeletedFalse();
            for (FreeSession s : sessions) {
                try {
                    s.setBookingCount(sessionJoinRepository.countBySessionId(s.getId()));
                } catch (Exception e) {
                    s.setBookingCount(0);
                }
            }
            return sessions;
        } catch (Exception e) {
            System.err.println("⚠️ MongoDB query failed in getActiveSessions: " + e.getMessage() + ". Falling back to in-memory mock sessions.");
            return getMockSessions();
        }
    }

    @GetMapping("/deleted")
    public List<FreeSession> getDeletedSessions() {
        try {
            List<FreeSession> sessions = repository.findByDeletedTrueOrderByDeletedAtDesc();
            for (FreeSession s : sessions) {
                try {
                    s.setBookingCount(sessionJoinRepository.countBySessionId(s.getId()));
                } catch (Exception e) {
                    s.setBookingCount(0);
                }
            }
            return sessions;
        } catch (Exception e) {
            System.err.println("⚠️ MongoDB query failed in getDeletedSessions: " + e.getMessage() + ". Returning empty list.");
            return new java.util.ArrayList<>();
        }
    }

    @GetMapping("/my-attended")
    public ResponseEntity<?> getMyAttendedSessions() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return ResponseEntity.status(401).body(java.util.Map.of("error", "Authentication required"));
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return ResponseEntity.status(401).body(java.util.Map.of("error", "User authentication required"));
        }
        String userId = principal.substring("user_".length());
        List<com.findmyjob.model.SessionJoin> joins = sessionJoinRepository.findByUserIdOrderByJoinedAtDesc(userId);

        // Deduplicate by sessionId keeping the most recent join, and enrich with live session link/title if available
        java.util.Map<String, java.util.Map<String, Object>> unique = new java.util.LinkedHashMap<>();
        for (com.findmyjob.model.SessionJoin j : joins) {
            if (j.getSessionId() == null || unique.containsKey(j.getSessionId())) continue;
            java.util.Map<String, Object> item = new java.util.HashMap<>();
            item.put("id", j.getId());
            item.put("sessionId", j.getSessionId());
            item.put("joinedAt", j.getJoinedAt());
            var fsOpt = repository.findById(j.getSessionId());
            if (fsOpt.isPresent()) {
                FreeSession fs = fsOpt.get();
                item.put("title", fs.getTitle());
                item.put("schedule", fs.getSchedule());
                item.put("sessionDate", fs.getSessionDate() != null ? fs.getSessionDate().toString() : j.getSessionDate());
                item.put("link", fs.getLink());
            } else {
                item.put("title", j.getSessionTitle() != null ? j.getSessionTitle() : "Free Mentorship Session");
                item.put("schedule", j.getSessionSchedule());
                item.put("sessionDate", j.getSessionDate());
                item.put("link", null);
            }
            unique.put(j.getSessionId(), item);
        }
        return ResponseEntity.ok(new java.util.ArrayList<>(unique.values()));
    }

    @PostMapping
    public ResponseEntity<?> createSession(@RequestBody FreeSession session) {
        try {
            // Check if sessionDate is today or in future
            java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata"));
            if (session.getSessionDate() != null) {
                if (!session.getSessionDate().isBefore(today)) {
                    session.setActive(true);
                }
                session.setDeleted(false);
                session.setDeletedAt(null);
            }
            FreeSession saved = repository.save(session);
            return ResponseEntity.ok(saved);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().body(java.util.Map.of("message", "Database Error: " + e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<FreeSession> updateSession(@PathVariable String id, @RequestBody FreeSession details) {
        return repository.findById(id).map(session -> {
            session.setTitle(details.getTitle());
            session.setDescription(details.getDescription());
            session.setLink(details.getLink());
            session.setSchedule(details.getSchedule());
            session.setSkills(details.getSkills());
            session.setSessionDate(details.getSessionDate());
            
            // Check if sessionDate is today or in future
            java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata"));
            if (details.getSessionDate() != null) {
                if (!details.getSessionDate().isBefore(today)) {
                    session.setActive(true);
                }
                session.setDeleted(false);
                session.setDeletedAt(null);
            } else {
                session.setDeleted(false);
                session.setDeletedAt(null);
            }
            
            return ResponseEntity.ok(repository.save(session));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/restore/{id}")
    public ResponseEntity<FreeSession> restoreSession(@PathVariable String id) {
        return repository.findById(id).map(session -> {
            session.setDeleted(false);
            session.setDeletedAt(null);
            
            // Check if sessionDate is today or in future
            java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata"));
            if (session.getSessionDate() != null && !session.getSessionDate().isBefore(today)) {
                session.setActive(true);
            }
            
            return ResponseEntity.ok(repository.save(session));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSession(@PathVariable String id) {
        return repository.findById(id).map(session -> {
            session.setDeleted(true);
            session.setDeletedAt(java.time.LocalDateTime.now());
            repository.save(session);
            return ResponseEntity.ok().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/permanent/{id}")
    public ResponseEntity<Void> permanentDelete(@PathVariable String id) {
        return repository.findById(id).map(session -> {
            repository.delete(session);
            return ResponseEntity.ok().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }
    
    @GetMapping("/today-count")
    public long getTodayCount() {
        try {
            return repository.countBySessionDateAndActiveTrueAndDeletedFalse(java.time.LocalDate.now());
        } catch (Exception e) {
            System.err.println("⚠️ MongoDB query failed in getTodayCount: " + e.getMessage() + ". Returning default count.");
            return 1;
        }
    }

    private List<FreeSession> getMockSessions() {
        java.util.List<FreeSession> mockSessions = new java.util.ArrayList<>();
        
        FreeSession s1 = new FreeSession();
        s1.setId("mock-session-1");
        s1.setTitle("Daily Mock Interview Call");
        s1.setDescription("Live technical & HR mock rounds with real-time feedback.");
        s1.setSchedule("7 PM IST");
        s1.setLink("https://meet.google.com/lookup/placementbabai");
        s1.setActive(true);
        s1.setSessionDate(java.time.LocalDate.now());
        mockSessions.add(s1);

        FreeSession s2 = new FreeSession();
        s2.setId("mock-session-2");
        s2.setTitle("Resume Review Workshop");
        s2.setDescription("Weekly group session for profile optimization and ATS checking.");
        s2.setSchedule("Every Saturday 11 AM IST");
        s2.setLink("https://meet.google.com/lookup/placementbabai-resume");
        s2.setActive(true);
        s2.setSessionDate(java.time.LocalDate.now().plusDays(2));
        mockSessions.add(s2);

        FreeSession s3 = new FreeSession();
        s3.setId("mock-session-3");
        s3.setTitle("Q&A with Industry Mentors");
        s3.setDescription("Interactive session on career growth and placement strategies.");
        s3.setSchedule("Bi-weekly Sundays 4 PM IST");
        s3.setLink("https://meet.google.com/lookup/placementbabai-qa");
        s3.setActive(true);
        s3.setSessionDate(java.time.LocalDate.now().plusDays(5));
        mockSessions.add(s3);
        
        return mockSessions;
    }
}
