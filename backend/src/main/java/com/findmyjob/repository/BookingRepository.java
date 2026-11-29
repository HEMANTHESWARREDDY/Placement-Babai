package com.findmyjob.repository;

import com.findmyjob.model.Booking;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface BookingRepository extends MongoRepository<Booking, String> {
    List<Booking> findByMentorId(String mentorId);
    long countByMentorId(String mentorId);
    List<Booking> findByMentorIdAndBookingDateAndStatusNotIn(String mentorId, String bookingDate, Collection<String> excludedStatuses);
    boolean existsByMentorIdAndBookingDateAndBookingTimeAndStatusNotIn(String mentorId, String bookingDate, String bookingTime, Collection<String> excludedStatuses);
    boolean existsByMentorIdAndGuestEmailNormalizedAndBookingDateAndBookingTimeAndStatusNotIn(
            String mentorId, String guestEmailNormalized, String bookingDate, String bookingTime, Collection<String> excludedStatuses);
    Optional<Booking> findByBookingReference(String bookingReference);
    Optional<Booking> findByIdempotencyKey(String idempotencyKey);
    List<Booking> findByUserIdOrGuestEmailNormalizedOrderByCreatedAtDesc(String userId, String guestEmailNormalized);
}
