package com.findmyjob.controller;

import com.findmyjob.model.JobView;
import com.findmyjob.model.SearchQueryLog;
import com.findmyjob.model.WebsiteView;
import com.findmyjob.model.JobApply;
import com.findmyjob.repository.JobApplyRepository;
import com.findmyjob.repository.JobViewRepository;
import com.findmyjob.repository.SearchQueryLogRepository;
import com.findmyjob.repository.WebsiteViewRepository;
import com.findmyjob.repository.JobRepository;
import com.findmyjob.repository.MentorRepository;
import com.findmyjob.repository.MentorApplicantRepository;
import com.findmyjob.repository.FreeSessionRepository;
import com.findmyjob.repository.SessionJoinRepository;
import com.findmyjob.repository.UserRepository;
import com.findmyjob.model.SessionJoin;
import com.findmyjob.model.SearchQueryResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    private static final long ANALYTICS_CACHE_TTL_MS = 60_000L;
    private volatile Map<String, Long> cachedWebsiteStats = null;
    private volatile long websiteCacheExpiresAt = 0L;
    private volatile List<Map<String, Object>> cachedHistoricalStats = null;
    private volatile long historicalCacheExpiresAt = 0L;

    @Scheduled(fixedDelay = 60_000, initialDelay = 3_000)
    public void warmAnalyticsCache() {
        try {
            getWebsiteAnalytics();
            getHistoricalStats();
        } catch (Exception e) {
            System.err.println("Analytics cache warm-up failed: " + e.getMessage());
        }
    }

    @Autowired
    private WebsiteViewRepository websiteViewRepository;

    @Autowired
    private JobViewRepository jobViewRepository;

    @Autowired
    private SearchQueryLogRepository searchQueryLogRepository;

    @Autowired
    private JobApplyRepository jobApplyRepository;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private MentorRepository mentorRepository;

    @Autowired
    private MentorApplicantRepository mentorApplicantRepository;

    @Autowired
    private FreeSessionRepository freeSessionRepository;

    @Autowired
    private SessionJoinRepository sessionJoinRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private com.findmyjob.service.SequenceGeneratorService sequenceGenerator;

    @PostMapping("/view/website")
    public ResponseEntity<?> recordWebsiteView() {
        websiteViewRepository.save(new WebsiteView(LocalDateTime.now()));
        return ResponseEntity.ok().build();
    }

    @PostMapping("/view/job/{jobId}")
    public ResponseEntity<?> recordJobView(@PathVariable String jobId) {
        jobViewRepository.save(new JobView(jobId, LocalDateTime.now()));
        return ResponseEntity.ok().build();
    }

    @PostMapping("/apply/job/{jobId}")
    public ResponseEntity<?> recordJobApply(@PathVariable String jobId) {
        String userId = null;
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() != null) {
            String principal = String.valueOf(auth.getPrincipal());
            if (principal.startsWith("user_")) {
                userId = principal.substring("user_".length());
            }
        }

        String jobTitle = null;
        String companyName = null;
        String location = null;
        String applyLink = null;
        var jobOpt = jobRepository.findById(jobId);
        if (jobOpt.isPresent()) {
            var job = jobOpt.get();
            jobTitle = job.getTitle();
            companyName = job.getCompany();
            location = job.getLocation();
            applyLink = job.getApplyLink();
        }

        jobApplyRepository.save(new JobApply(jobId, userId, jobTitle, companyName, location, applyLink, LocalDateTime.now()));
        return ResponseEntity.ok().build();
    }

    @GetMapping("/my-applied-jobs")
    public ResponseEntity<?> getMyAppliedJobs() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Authentication required"));
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return ResponseEntity.status(401).body(Map.of("error", "User authentication required"));
        }
        String userId = principal.substring("user_".length());
        List<JobApply> applies = jobApplyRepository.findByUserIdOrderByAppliedAtDesc(userId);

        java.util.Map<String, Map<String, Object>> unique = new java.util.LinkedHashMap<>();
        for (JobApply ja : applies) {
            if (ja.getJobId() == null || unique.containsKey(ja.getJobId())) continue;
            Map<String, Object> item = new HashMap<>();
            item.put("id", ja.getId());
            item.put("jobId", ja.getJobId());
            item.put("appliedAt", ja.getAppliedAt());
            var jobOpt = jobRepository.findById(ja.getJobId());
            if (jobOpt.isPresent()) {
                var j = jobOpt.get();
                item.put("title", j.getTitle());
                item.put("company", j.getCompany());
                item.put("location", j.getLocation());
                item.put("applyLink", j.getApplyLink());
            } else {
                item.put("title", ja.getJobTitle() != null ? ja.getJobTitle() : "Job Opportunity");
                item.put("company", ja.getCompanyName());
                item.put("location", ja.getLocation());
                item.put("applyLink", ja.getApplyLink());
            }
            unique.put(ja.getJobId(), item);
        }
        return ResponseEntity.ok(new java.util.ArrayList<>(unique.values()));
    }

    @PostMapping("/join/session/{sessionId}")
    public ResponseEntity<?> recordSessionJoin(@PathVariable String sessionId) {
        String userId = null;
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() != null) {
            String principal = String.valueOf(auth.getPrincipal());
            if (principal.startsWith("user_")) {
                userId = principal.substring("user_".length());
            }
        }

        String title = null;
        String schedule = null;
        String sessionDate = null;
        var sessionOpt = freeSessionRepository.findById(sessionId);
        if (sessionOpt.isPresent()) {
            var fs = sessionOpt.get();
            title = fs.getTitle();
            schedule = fs.getSchedule();
            sessionDate = fs.getSessionDate() != null ? fs.getSessionDate().toString() : null;
        }

        sessionJoinRepository.save(new SessionJoin(sessionId, userId, title, schedule, sessionDate, LocalDateTime.now()));
        return ResponseEntity.ok().build();
    }

    @GetMapping("/applies/grouped")
    public ResponseEntity<Map<String, Long>> getGroupedApplies() {
        Map<String, Long> groupedApplies = new HashMap<>();
        try {
            List<Map<String, Object>> results = jobApplyRepository.countAppliesGroupedByJob();
            if (results != null) {
                for (Map<String, Object> row : results) {
                    if (row != null && row.get("_id") != null && row.get("count") != null) {
                        try {
                            String id = row.get("_id").toString();
                            Number countNum = (Number) row.get("count");
                            groupedApplies.put(id, countNum.longValue());
                        } catch (Exception e) {
                            // ignore mapping errors
                        }
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("Aggregation query failed: " + e.getMessage());
        }
        return ResponseEntity.ok(groupedApplies);
    }

    @PostMapping("/search")
    public ResponseEntity<?> recordSearch(@RequestParam String keyword) {
        if (keyword != null && !keyword.trim().isEmpty()) {
            String trimmed = keyword.trim().toLowerCase();
            if (trimmed.length() > 100) {
                trimmed = trimmed.substring(0, 100);
            }
            searchQueryLogRepository.save(new SearchQueryLog(trimmed, LocalDateTime.now()));
        }
        return ResponseEntity.ok().build();
    }

    @GetMapping("/website")
    public ResponseEntity<Map<String, Long>> getWebsiteAnalytics() {
        long nowMs = Instant.now().toEpochMilli();
        if (cachedWebsiteStats != null && nowMs < websiteCacheExpiresAt) {
            return ResponseEntity.ok(cachedWebsiteStats);
        }
        Map<String, Long> stats = new HashMap<>();
        LocalDateTime now = LocalDateTime.now();
        stats.put("lifetime", websiteViewRepository.count());
        stats.put("last7Days", websiteViewRepository.countByViewedAtAfter(now.minusDays(7)));
        stats.put("today", websiteViewRepository.countByViewedAtAfter(now.toLocalDate().atStartOfDay()));
        stats.put("last1Hour", websiteViewRepository.countByViewedAtAfter(now.minusHours(1)));

        // Add apply stats
        stats.put("lifetimeApplies", jobApplyRepository.count());
        stats.put("last7DaysApplies", jobApplyRepository.countByAppliedAtAfter(now.minusDays(7)));
        stats.put("todayApplies", jobApplyRepository.countByAppliedAtAfter(now.toLocalDate().atStartOfDay()));
        stats.put("last1HourApplies", jobApplyRepository.countByAppliedAtAfter(now.minusHours(1)));

        // Add jobs created stats
        stats.put("lifetimeJobs", sequenceGenerator.getLifetimeCount("lifetime_jobs_created", jobRepository.count()));
        stats.put("last7DaysJobs", jobRepository.countByPostedDateAfter(now.minusDays(7)));
        stats.put("todayJobs", jobRepository.countByPostedDateAfter(now.toLocalDate().atStartOfDay()));
        stats.put("last1HourJobs", jobRepository.countByPostedDateAfter(now.minusHours(1)));

        // Add mentor stats
        stats.put("lifetimeMentors", sequenceGenerator.getLifetimeCount("lifetime_mentors_approved", mentorRepository.countByStatus("APPROVED")));
        stats.put("last7DaysMentors", mentorRepository.countByStatusAndCreatedAtAfter("APPROVED", now.minusDays(7)));
        stats.put("todayMentors", mentorRepository.countByStatusAndCreatedAtAfter("APPROVED", now.toLocalDate().atStartOfDay()));
        stats.put("last1HourMentors", mentorRepository.countByStatusAndCreatedAtAfter("APPROVED", now.minusHours(1)));

        // Add mentor applicant stats (Pending applications)
        stats.put("lifetimeMentorApplicants", mentorApplicantRepository.countByStatus("PENDING"));
        stats.put("last7DaysMentorApplicants", mentorApplicantRepository.countByStatusAndCreatedAtAfter("PENDING", now.minusDays(7)));
        stats.put("todayMentorApplicants", mentorApplicantRepository.countByStatusAndCreatedAtAfter("PENDING", now.toLocalDate().atStartOfDay()));
        stats.put("last1HourMentorApplicants", mentorApplicantRepository.countByStatusAndCreatedAtAfter("PENDING", now.minusHours(1)));

        // Add free session stats
        stats.put("lifetimeSessions", sequenceGenerator.getLifetimeCount("lifetime_sessions_created", freeSessionRepository.count()));
        stats.put("last7DaysSessions", freeSessionRepository.countByCreatedAtAfter(now.minusDays(7)));
        stats.put("todaySessions", freeSessionRepository.countByCreatedAtAfter(now.toLocalDate().atStartOfDay()));
        stats.put("last1HourSessions", freeSessionRepository.countByCreatedAtAfter(now.minusHours(1)));

        // Add session join stats
        stats.put("lifetimeSessionJoins", sessionJoinRepository.count());
        stats.put("last7DaysSessionJoins", sessionJoinRepository.countByJoinedAtAfter(now.minusDays(7)));
        stats.put("todaySessionJoins", sessionJoinRepository.countByJoinedAtAfter(now.toLocalDate().atStartOfDay()));
        stats.put("last1HourSessionJoins", sessionJoinRepository.countByJoinedAtAfter(now.minusHours(1)));

        // Add current active counts
        stats.put("activeJobs", jobRepository.countByIsDeletedFalse());
        stats.put("activeMentors", mentorRepository.countByStatus("APPROVED"));
        stats.put("activeSessions", freeSessionRepository.countByDeletedFalse());
        long activeUsersCount = userRepository.countByActiveTrueAndEmailVerifiedTrue();
        stats.put("activeUsers", activeUsersCount);

        // Add verified user stats
        stats.put("lifetimeUsers", sequenceGenerator.getLifetimeCount("lifetime_users_joined", activeUsersCount));
        stats.put("last7DaysUsers", userRepository.countByActiveTrueAndEmailVerifiedTrueAndCreatedAtAfter(now.minusDays(7)));
        stats.put("todayUsers", userRepository.countByActiveTrueAndEmailVerifiedTrueAndCreatedAtAfter(now.toLocalDate().atStartOfDay()));
        stats.put("last1HourUsers", userRepository.countByActiveTrueAndEmailVerifiedTrueAndCreatedAtAfter(now.minusHours(1)));

        cachedWebsiteStats = stats;
        websiteCacheExpiresAt = Instant.now().toEpochMilli() + ANALYTICS_CACHE_TTL_MS;
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/job/{jobId}")
    public ResponseEntity<Map<String, Long>> getJobAnalytics(@PathVariable String jobId) {
        Map<String, Long> stats = new HashMap<>();
        LocalDateTime now = LocalDateTime.now();
        stats.put("lifetime", jobViewRepository.countByJobId(jobId));
        stats.put("last7Days", jobViewRepository.countByJobIdAndViewedAtAfter(jobId, now.minusDays(7)));
        stats.put("today", jobViewRepository.countByJobIdAndViewedAtAfter(jobId, now.toLocalDate().atStartOfDay()));
        stats.put("last1Hour", jobViewRepository.countByJobIdAndViewedAtAfter(jobId, now.minusHours(1)));

        stats.put("lifetimeApplies", jobApplyRepository.countByJobId(jobId));
        stats.put("last7DaysApplies", jobApplyRepository.countByJobIdAndAppliedAtAfter(jobId, now.minusDays(7)));
        stats.put("todayApplies",
                jobApplyRepository.countByJobIdAndAppliedAtAfter(jobId, now.toLocalDate().atStartOfDay()));
        stats.put("last1HourApplies", jobApplyRepository.countByJobIdAndAppliedAtAfter(jobId, now.minusHours(1)));
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/searches/top")
    public ResponseEntity<List<Map<String, Object>>> getTopSearchesDaily() {
        LocalDateTime startOfDay = LocalDateTime.now().toLocalDate().atStartOfDay();
        List<SearchQueryResult> results = searchQueryLogRepository.findTopSearchesSince(startOfDay);

        List<Map<String, Object>> formattedResults = results.stream().limit(5).map(row -> {
            Map<String, Object> map = new HashMap<>();
            map.put("keyword", row.getId());
            map.put("count", row.getCount());
            return map;
        }).collect(Collectors.toList());

        return ResponseEntity.ok(formattedResults);
    }

    @GetMapping("/historical")
    public ResponseEntity<List<Map<String, Object>>> getHistoricalStats() {
        long nowMs = Instant.now().toEpochMilli();
        if (cachedHistoricalStats != null && nowMs < historicalCacheExpiresAt) {
            return ResponseEntity.ok(cachedHistoricalStats);
        }
        LocalDate today = LocalDate.now();

        List<Map<String, Object>> history = IntStream.range(0, 15).parallel().mapToObj(i -> {
            LocalDate targetDate = today.minusDays(i);
            LocalDateTime startOfDay = targetDate.atStartOfDay();
            LocalDateTime endOfDay = targetDate.plusDays(1).atStartOfDay();

            long views = 0;
            long applies = 0;
            long jobsCreated = 0;
            long mentorsJoined = 0;
            long mentorApplicants = 0;
            long freeSessionsCreated = 0;
            long sessionJoins = 0;
            long usersJoined = 0;
            List<Map<String, Object>> topSearches = new ArrayList<>();

            try {
                views = websiteViewRepository.countByViewedAtBetween(startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching website views for " + targetDate + ": " + e.getMessage());
            }

            try {
                applies = jobApplyRepository.countByAppliedAtBetween(startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching job applies for " + targetDate + ": " + e.getMessage());
            }

            try {
                jobsCreated = jobRepository.countByPostedDateBetween(startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching jobs created for " + targetDate + ": " + e.getMessage());
            }

            try {
                mentorsJoined = mentorRepository.countByStatusAndCreatedAtBetween("APPROVED", startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching mentors joined for " + targetDate + ": " + e.getMessage());
            }

            try {
                mentorApplicants = mentorApplicantRepository.countByStatusAndCreatedAtBetween("PENDING", startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching mentor applicants for " + targetDate + ": " + e.getMessage());
            }

            try {
                freeSessionsCreated = freeSessionRepository.countByCreatedAtBetween(startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching sessions created for " + targetDate + ": " + e.getMessage());
            }

            try {
                sessionJoins = sessionJoinRepository.countByJoinedAtBetween(startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching session joins for " + targetDate + ": " + e.getMessage());
            }

            try {
                usersJoined = userRepository.countByActiveTrueAndEmailVerifiedTrueAndCreatedAtBetween(startOfDay, endOfDay);
            } catch (Exception e) {
                System.err.println("Error fetching users joined for " + targetDate + ": " + e.getMessage());
            }

            try {
                List<SearchQueryResult> searches = searchQueryLogRepository.findTopSearchesBetween(startOfDay, endOfDay);
                if (searches != null) {
                    topSearches = searches.stream().limit(5).map(row -> {
                        Map<String, Object> m = new HashMap<>();
                        m.put("keyword", row.getId());
                        m.put("count", row.getCount());
                        return m;
                    }).collect(Collectors.toList());
                }
            } catch (Exception e) {
                System.err.println("Error fetching top searches for " + targetDate + ": " + e.getMessage());
            }

            Map<String, Object> dayStat = new HashMap<>();
            dayStat.put("date", targetDate.toString());
            dayStat.put("views", views);
            dayStat.put("applies", applies);
            dayStat.put("jobsCreated", jobsCreated);
            dayStat.put("mentorsJoined", mentorsJoined);
            dayStat.put("mentorApplicants", mentorApplicants);
            dayStat.put("freeSessionsCreated", freeSessionsCreated);
            dayStat.put("sessionJoins", sessionJoins);
            dayStat.put("usersJoined", usersJoined);
            dayStat.put("topSearches", topSearches);
            return dayStat;
        }).collect(Collectors.toList());

        cachedHistoricalStats = history;
        historicalCacheExpiresAt = Instant.now().toEpochMilli() + ANALYTICS_CACHE_TTL_MS;
        return ResponseEntity.ok(history);
    }
}
