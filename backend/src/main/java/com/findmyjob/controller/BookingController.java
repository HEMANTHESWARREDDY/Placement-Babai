package com.findmyjob.controller;

import com.findmyjob.dto.CreateBookingRequest;
import com.findmyjob.model.Booking;
import com.findmyjob.repository.BookingRepository;
import com.findmyjob.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BookingService bookingService;

    @Autowired
    private com.findmyjob.repository.UserRepository userRepository;

    @PostMapping("/create")
    public ResponseEntity<Booking> createBooking(@Valid @RequestBody CreateBookingRequest request) {
        Booking created = bookingService.createBooking(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/mentor/{mentorId}/slots")
    public ResponseEntity<List<String>> getBookedSlotsForDate(
            @PathVariable String mentorId,
            @RequestParam String date) {
        return ResponseEntity.ok(bookingService.getBookedSlotTimes(mentorId, date));
    }

    @GetMapping("/mentor/{mentorId}")
    public ResponseEntity<?> getBookingsByMentor(@PathVariable String mentorId) {
        if (!isAdminOrOwningMentor(mentorId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Access denied"));
        }
        return ResponseEntity.ok(bookingRepository.findByMentorId(mentorId));
    }

    @GetMapping("/my")
    public ResponseEntity<?> getMyBookings() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getPrincipal() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Please log in to view your bookings"));
        }
        String principal = String.valueOf(auth.getPrincipal());
        if (!principal.startsWith("user_")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "User authentication required"));
        }
        String userId = principal.substring("user_".length());
        return userRepository.findById(userId)
                .<ResponseEntity<?>>map(user -> ResponseEntity.ok(
                        bookingRepository.findByUserIdOrGuestEmailNormalizedOrderByCreatedAtDesc(
                                user.getId(),
                                user.getEmailNormalized() != null ? user.getEmailNormalized() : (user.getEmail() != null ? user.getEmail().toLowerCase() : "")
                        )
                ))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found")));
    }
    
    @GetMapping("/all")
    public List<Booking> getAllBookings() {
        return bookingRepository.findAll();
    }

    @PutMapping("/{id}/status")
    public ResponseEntity<?> updateBookingStatus(
            @PathVariable String id,
            @RequestParam String status,
            @RequestParam(required = false) String meetLink) {
        var existingOpt = bookingRepository.findById(id);
        if (existingOpt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        if (!isAdminOrOwningMentor(existingOpt.get().getMentorId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Access denied"));
        }
        return bookingService.updateBookingStatus(id, status, meetLink)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteBooking(@PathVariable String id) {
        var existingOpt = bookingRepository.findById(id);
        if (existingOpt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        if (!isAdminOrOwningMentor(existingOpt.get().getMentorId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Access denied"));
        }
        bookingRepository.deleteById(id);
        return ResponseEntity.ok().build();
    }

    private boolean isAdminOrOwningMentor(String mentorId) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return false;
        }
        boolean isAdmin = auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        if (isAdmin) {
            return true;
        }
        boolean isMentor = auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_MENTOR".equals(a.getAuthority()));
        return isMentor && mentorId != null && ("mentor_" + mentorId).equals(String.valueOf(auth.getPrincipal()));
    }

    @ExceptionHandler(BookingService.BookingException.class)
    public ResponseEntity<?> handleBookingException(BookingService.BookingException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", ex.getMessage());
        if (ex.getField() != null) {
            body.put("errors", Map.of(ex.getField(), ex.getMessage()));
        }
        return ResponseEntity.status(ex.getStatus()).body(body);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<?> handleValidationErrors(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new HashMap<>();
        for (FieldError err : ex.getBindingResult().getFieldErrors()) {
            String field = err.getField();
            if ("guestNameLengthValid".equals(field)) {
                field = "guestName";
            }
            fieldErrors.putIfAbsent(field, err.getDefaultMessage());
        }
        String firstError = fieldErrors.values().stream().findFirst().orElse("Validation failed");
        return ResponseEntity.badRequest().body(Map.of(
                "error", firstError,
                "errors", fieldErrors
        ));
    }
}
