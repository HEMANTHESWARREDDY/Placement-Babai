package com.findmyjob.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import lombok.Data;
import java.time.LocalDateTime;

@Document(collection = "bookings")
@Data
public class Booking {
    @Id
    private String id;

    @Indexed(unique = true, sparse = true)
    private String bookingReference;

    private String userId;

    private String mentorId;
    private String mentorName;
    private String mentorEmail;
    private String serviceType;
    private Double price;
    private Integer durationMinutes = 30;
    private String guestName;
    private String guestEmail;
    private String guestEmailNormalized;
    private String guestWhatsapp;
    private String guestWhatsappNormalized;
    private String bookingDate; // YYYY-MM-DD
    private String bookingTime; // Time slot like "10:30 AM"

    @Indexed(unique = true, sparse = true)
    private String activeSlotKey; // mentorId|bookingDate|bookingTime for active bookings

    @Indexed(unique = true, sparse = true)
    private String idempotencyKey;

    private String customRequest;

    private String meetLink;

    private String status = "PENDING";
    private LocalDateTime createdAt = LocalDateTime.now();
}
