package com.findmyjob.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.findmyjob.dto.CreateBookingRequest;
import com.findmyjob.model.Booking;
import com.findmyjob.model.Mentor;
import com.findmyjob.model.User;
import com.findmyjob.repository.BookingRepository;
import com.findmyjob.repository.MentorRepository;
import com.findmyjob.repository.UserRepository;
import com.findmyjob.validation.PhoneValidator;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class BookingService {

    private static final List<String> INACTIVE_STATUSES = List.of("REJECTED", "CANCELLED");
    private static final int DEFAULT_DURATION_MINUTES = 30;
    private static final int MAX_BOOKING_DAYS_AHEAD = 15;
    private static final LocalTime EARLIEST_SLOT_TIME = LocalTime.of(9, 0);
    private static final LocalTime LATEST_SLOT_TIME = LocalTime.of(21, 0);
    private static final DateTimeFormatter TIME_PARSER = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);
    private static final DateTimeFormatter REF_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final String REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final ConcurrentHashMap<String, Object> slotLocks = new ConcurrentHashMap<>();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private MentorRepository mentorRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailService emailService;

    public static class BookingException extends RuntimeException {
        private final HttpStatus status;
        private final String field;

        public BookingException(HttpStatus status, String message) {
            this(status, null, message);
        }

        public BookingException(HttpStatus status, String field, String message) {
            super(message);
            this.status = status;
            this.field = field;
        }

        public HttpStatus getStatus() {
            return status;
        }

        public String getField() {
            return field;
        }
    }

    private record ServiceDetails(String title, double price, int durationMinutes) {}

    public Booking createBooking(CreateBookingRequest request) {
        String idempotencyKey = request.getIdempotencyKey() != null && !request.getIdempotencyKey().isBlank()
                ? request.getIdempotencyKey().trim()
                : null;

        if (idempotencyKey != null) {
            Optional<Booking> existingByKey = bookingRepository.findByIdempotencyKey(idempotencyKey);
            if (existingByKey.isPresent()) {
                return existingByKey.get();
            }
        }

        // 1. Verify mentor exists, is approved, and is active/available
        Mentor mentor = mentorRepository.findById(request.getMentorId().trim())
                .orElseThrow(() -> new BookingException(HttpStatus.NOT_FOUND, "Selected mentor was not found."));

        if (!"APPROVED".equalsIgnoreCase(mentor.getStatus())) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "Selected mentor is not currently approved for bookings.");
        }
        if (Boolean.FALSE.equals(mentor.getIsAvailable())) {
            throw new BookingException(HttpStatus.CONFLICT, "This mentor is currently unavailable for new bookings.");
        }

        // 2. Authoritative service, price, and duration lookup (never trust frontend price/duration)
        ServiceDetails serviceDetails = resolveServiceDetails(mentor, request.getServiceType());
        if (serviceDetails.durationMinutes() < 15 || serviceDetails.durationMinutes() > 180) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "Invalid session duration configured for this service.");
        }

        // 3. Associate authenticated user if logged in and verify account status
        String authenticatedUserId = resolveAuthenticatedUserId();

        // 4. Validate booking date and time (no past dates/times, max 15 days ahead, 9 AM - 9 PM)
        LocalDate parsedDate = parseBookingDate(request.getBookingDate());
        LocalTime parsedTime = parseBookingTime(request.getBookingTime());
        String canonicalTime = parsedTime.format(TIME_PARSER).toUpperCase(Locale.ENGLISH);

        LocalDate today = LocalDate.now();
        if (parsedDate.isBefore(today)) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "bookingDate", "Booking date cannot be in the past.");
        }
        if (parsedDate.isAfter(today.plusDays(MAX_BOOKING_DAYS_AHEAD))) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "bookingDate",
                    "Bookings can only be scheduled within the next " + MAX_BOOKING_DAYS_AHEAD + " days.");
        }

        LocalDateTime slotDateTime = LocalDateTime.of(parsedDate, parsedTime);
        if (!slotDateTime.isAfter(LocalDateTime.now())) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "bookingTime", "Selected booking time is in the past.");
        }
        if (parsedTime.isBefore(EARLIEST_SLOT_TIME) || parsedTime.isAfter(LATEST_SLOT_TIME)) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "bookingTime",
                    "Sessions can only be scheduled between 9:00 AM and 9:00 PM.");
        }

        // 5. Normalize contact details
        String trimmedName = request.getGuestName().trim().replaceAll("\\s+", " ");
        String normalizedEmail = request.getGuestEmail().trim().toLowerCase(Locale.ROOT);
        String normalizedPhone = PhoneValidator.normalizeToE164(request.getGuestWhatsapp());
        if (normalizedPhone == null || normalizedPhone.isBlank()) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "guestWhatsapp", "Invalid international WhatsApp number.");
        }
        String sanitizedNotes = request.getCustomRequest() != null ? request.getCustomRequest().trim() : "";

        // 6. Concurrency-safe slot check & booking creation
        String slotKey = mentor.getId() + "|" + parsedDate.toString() + "|" + canonicalTime;
        Object lock = slotLocks.computeIfAbsent(slotKey, k -> new Object());

        Booking savedBooking;
        synchronized (lock) {
            try {
                if (idempotencyKey != null) {
                    Optional<Booking> existingByKey = bookingRepository.findByIdempotencyKey(idempotencyKey);
                    if (existingByKey.isPresent()) {
                        return existingByKey.get();
                    }
                }

                if (bookingRepository.existsByMentorIdAndGuestEmailNormalizedAndBookingDateAndBookingTimeAndStatusNotIn(
                        mentor.getId(), normalizedEmail, parsedDate.toString(), canonicalTime, INACTIVE_STATUSES)) {
                    throw new BookingException(HttpStatus.CONFLICT,
                            "You already have an active booking for this mentor at the selected date and time.");
                }

                if (bookingRepository.existsByMentorIdAndBookingDateAndBookingTimeAndStatusNotIn(
                        mentor.getId(), parsedDate.toString(), canonicalTime, INACTIVE_STATUSES)) {
                    throw new BookingException(HttpStatus.CONFLICT,
                            "This time slot is no longer available. Please choose another slot.");
                }

                Booking booking = new Booking();
                booking.setBookingReference(generateBookingReference(parsedDate));
                booking.setUserId(authenticatedUserId);
                booking.setMentorId(mentor.getId());
                booking.setMentorName(mentor.getName());
                booking.setMentorEmail(mentor.getEmail());
                booking.setServiceType(serviceDetails.title());
                booking.setPrice(serviceDetails.price());
                booking.setDurationMinutes(serviceDetails.durationMinutes());
                booking.setGuestName(trimmedName);
                booking.setGuestEmail(normalizedEmail);
                booking.setGuestEmailNormalized(normalizedEmail);
                booking.setGuestWhatsapp(normalizedPhone);
                booking.setGuestWhatsappNormalized(normalizedPhone);
                booking.setBookingDate(parsedDate.toString());
                booking.setBookingTime(canonicalTime);
                booking.setActiveSlotKey(slotKey);
                booking.setIdempotencyKey(idempotencyKey);
                booking.setCustomRequest(sanitizedNotes);
                booking.setStatus("PENDING");
                booking.setCreatedAt(LocalDateTime.now());

                savedBooking = bookingRepository.save(booking);
            } catch (DuplicateKeyException ex) {
                throw new BookingException(HttpStatus.CONFLICT,
                        "This time slot was just booked by another user. Please select a different time.");
            } finally {
                slotLocks.remove(slotKey, lock);
            }
        }

        // 7. Send confirmation notifications to user and mentor
        emailService.sendBookingConfirmationToUser(savedBooking);
        emailService.sendBookingNotificationToMentor(savedBooking);

        return savedBooking;
    }

    public List<String> getBookedSlotTimes(String mentorId, String date) {
        return bookingRepository.findByMentorIdAndBookingDateAndStatusNotIn(mentorId, date, INACTIVE_STATUSES)
                .stream()
                .map(Booking::getBookingTime)
                .toList();
    }

    public Optional<Booking> updateBookingStatus(String id, String status, String meetLink) {
        return bookingRepository.findById(id).map(booking -> {
            String previousStatus = booking.getStatus() != null ? booking.getStatus().trim().toUpperCase(Locale.ROOT) : "";
            String normalizedStatus = status != null ? status.trim().toUpperCase(Locale.ROOT) : "PENDING";
            booking.setStatus(normalizedStatus);
            if (INACTIVE_STATUSES.contains(normalizedStatus)) {
                booking.setActiveSlotKey(null);
            } else if (booking.getActiveSlotKey() == null && booking.getMentorId() != null
                    && booking.getBookingDate() != null && booking.getBookingTime() != null) {
                booking.setActiveSlotKey(booking.getMentorId() + "|" + booking.getBookingDate() + "|" + booking.getBookingTime());
            }
            if (meetLink != null && !meetLink.isBlank()) {
                booking.setMeetLink(meetLink.trim());
            }
            Booking saved = bookingRepository.save(booking);

            if (("APPROVED".equals(normalizedStatus) || "SCHEDULED".equals(normalizedStatus))
                    && !normalizedStatus.equals(previousStatus)
                    && saved.getGuestEmail() != null && !saved.getGuestEmail().isBlank()) {
                try {
                    emailService.sendBookingStatusEmail(
                            saved.getGuestEmail(),
                            saved.getGuestName(),
                            saved.getMentorName(),
                            saved.getServiceType(),
                            saved.getBookingDate(),
                            saved.getBookingTime(),
                            normalizedStatus,
                            saved.getMeetLink()
                    );
                } catch (Exception e) {
                    System.err.println("Booking status email failed for " + saved.getGuestEmail() + ": " + e.getMessage());
                }
            }
            return saved;
        });
    }

    private String resolveAuthenticatedUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return null;
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return null;
        }
        String userId = principal.substring("user_".length());
        Optional<User> userOpt = userRepository.findById(userId);
        if (userOpt.isPresent()) {
            User user = userOpt.get();
            if (!user.isEmailVerified() || !user.isActive()) {
                throw new BookingException(HttpStatus.FORBIDDEN, "Please verify your email address before booking.");
            }
            return user.getId();
        }
        return null;
    }

    private ServiceDetails resolveServiceDetails(Mentor mentor, String requestedServiceTitle) {
        String targetTitle = requestedServiceTitle.trim();
        String servicesJson = mentor.getServices();

        if (servicesJson != null && !servicesJson.isBlank() && !servicesJson.trim().equals("[]")) {
            try {
                List<Map<String, Object>> services = objectMapper.readValue(
                        servicesJson, new TypeReference<List<Map<String, Object>>>() {});
                for (Map<String, Object> svc : services) {
                    String title = svc.get("title") != null ? String.valueOf(svc.get("title")).trim() : "";
                    if (title.equalsIgnoreCase(targetTitle)) {
                        double price = parsePrice(svc.get("price"));
                        int duration = parseDuration(svc.get("durationMinutes") != null ? svc.get("durationMinutes") : svc.get("duration"));
                        return new ServiceDetails(title, price, duration);
                    }
                }
            } catch (Exception e) {
                throw new BookingException(HttpStatus.INTERNAL_SERVER_ERROR, "Unable to verify mentor service details.");
            }
            throw new BookingException(HttpStatus.BAD_REQUEST, "serviceType",
                    "Selected service is not offered by this mentor.");
        }

        // Fallback default services when mentor has no custom services configured
        if ("1:1 Mentorship".equalsIgnoreCase(targetTitle) || "Resume Review".equalsIgnoreCase(targetTitle)) {
            String canonical = "1:1 Mentorship".equalsIgnoreCase(targetTitle) ? "1:1 Mentorship" : "Resume Review";
            return new ServiceDetails(canonical, 0.0, DEFAULT_DURATION_MINUTES);
        }

        throw new BookingException(HttpStatus.BAD_REQUEST, "serviceType", "Selected service is invalid.");
    }

    private double parsePrice(Object rawPrice) {
        if (rawPrice == null) return 0.0;
        String str = String.valueOf(rawPrice).trim();
        if (str.isEmpty() || "free".equalsIgnoreCase(str)) return 0.0;
        String numeric = str.replaceAll("[^0-9.]", "");
        if (numeric.isEmpty()) return 0.0;
        try {
            double val = Double.parseDouble(numeric);
            return Math.max(0.0, val);
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }

    private int parseDuration(Object rawDuration) {
        if (rawDuration == null) return DEFAULT_DURATION_MINUTES;
        String str = String.valueOf(rawDuration).replaceAll("[^0-9]", "");
        if (str.isEmpty()) return DEFAULT_DURATION_MINUTES;
        try {
            return Integer.parseInt(str);
        } catch (NumberFormatException e) {
            return DEFAULT_DURATION_MINUTES;
        }
    }

    private LocalDate parseBookingDate(String rawDate) {
        try {
            return LocalDate.parse(rawDate.trim());
        } catch (DateTimeParseException e) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "bookingDate", "Invalid booking date format.");
        }
    }

    private LocalTime parseBookingTime(String rawTime) {
        String normalized = rawTime.trim().toUpperCase(Locale.ENGLISH).replaceAll("\\s+", " ");
        if (!normalized.contains(" ")) {
            normalized = normalized.replaceAll("(AM|PM)$", " $1");
        }
        try {
            return LocalTime.parse(normalized, TIME_PARSER);
        } catch (DateTimeParseException e) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "bookingTime", "Invalid booking time format.");
        }
    }

    private String generateBookingReference(LocalDate date) {
        StringBuilder suffix = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            suffix.append(REF_CHARS.charAt(SECURE_RANDOM.nextInt(REF_CHARS.length())));
        }
        return "PB-" + date.format(REF_DATE_FORMAT) + "-" + suffix;
    }
}
